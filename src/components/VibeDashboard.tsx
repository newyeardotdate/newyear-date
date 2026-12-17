import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRightNavIcon,
  CloseCrossIcon,
  DownloadTrayIcon,
  PasteClipboardIcon,
  PipelineBridgeIcon,
  PlusAddIcon,
  TrashBinIcon,
  UploadTrayIcon,
  VibeFlowIcon,
} from '@/components/icons/AtelierIcons';
import {
  MAX_VIBE_STEPS,
  clampToolParams,
  getToolPortSpec,
  resolvePipelineBridges,
  type ResolvedPipelineStep,
} from '@/ai/tool-ports';
import {
  encodeVibeShareHash,
  planVibeWorkflow,
  retrieveVibeCandidates,
  serializeDashboardJson,
} from '@/ai/vibe-planner';
import { runVibePipelineSequentially, type StepExecutionReport } from '@/engine/pipeline-runner';
import { createSampleFileForKind } from '@/engines/sample-generator';
import { ensureOnline } from '@/hooks/useOnlineStatus';
import { useWorkspaceStore } from '@/state/workspace.store';

const VIBE_EXAMPLES = [
  'Strip GPS from my iPhone photos, convert to JPG, compress under 500KB, and zip them',
  'Clean CSV rows and export JSON',
  'Compress video and extract audio',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function shortMime(mime: string): string {
  return mime
    .replace('application/', '')
    .replace('image/', '')
    .replace('text/', '')
    .replace('/*', '');
}

export const VibeDashboard: React.FC = () => {
  const plan = useWorkspaceStore((s) => s.activeVibeDashboard);
  const setVibeDashboard = useWorkspaceStore((s) => s.setVibeDashboard);
  const saveCurrentVibeDashboard = useWorkspaceStore((s) => s.saveCurrentVibeDashboard);
  const setActiveStudioView = useWorkspaceStore((s) => s.setActiveStudioView);
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const announce = useWorkspaceStore((s) => s.announce);
  const awardVerifiedCompletion = useWorkspaceStore((s) => s.awardVerifiedCompletion);
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [promptDraft, setPromptDraft] = useState(plan?.prompt || '');
  const [planning, setPlanning] = useState(false);

  const [inputFiles, setInputFiles] = useState<File[]>([]);
  const [rawText, setRawText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [showAddPicker, setShowAddPicker] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState('');

  const [running, setRunning] = useState(false);
  const [stepReports, setStepReports] = useState<Record<string, StepExecutionReport>>({});
  const [runError, setRunError] = useState('');
  const [finalDownloadUrl, setFinalDownloadUrl] = useState<string | null>(null);
  const [finalFileName, setFinalFileName] = useState('');
  const [finalPreviewText, setFinalPreviewText] = useState('');
  const [byteSummary, setByteSummary] = useState<{ before: number; after: number } | null>(null);

  const addCandidates = useMemo(
    () => retrieveVibeCandidates(addSearchQuery, 8),
    [addSearchQuery],
  );

  const updatePlanSteps = (nextRaw: { toolId: string; label?: string; params?: Record<string, unknown> }[]) => {
    if (!plan) return;
    const resolved = resolvePipelineBridges(nextRaw);
    setVibeDashboard(
      {
        ...plan,
        steps: resolved,
        updatedAt: Date.now(),
      },
      false,
    );
  };

  const handleGenerateFromPrompt = async (overridePrompt?: string) => {
    const q = (overridePrompt ?? promptDraft).trim();
    if (!q || planning) return;
    setPlanning(true);
    setRunError('');
    setStepReports({});
    setFinalDownloadUrl(null);
    setFinalPreviewText('');
    try {
      const { getLoadedLlmTier, synthesizeVibeWithLocalLlm } = await import('@/ai/orchestrator/forgeai-client');
      const llmTier = getLoadedLlmTier();
      const generated = await planVibeWorkflow(q, {
        llmSynthesizer: llmTier
          ? async (p, cands) => await synthesizeVibeWithLocalLlm(p, cands)
          : undefined,
      });
      setPromptDraft(q);
      setVibeDashboard(generated, true);
      window.location.hash = encodeVibeShareHash(generated);
      announce(`Built "${generated.title}" with ${generated.steps.length} steps.`);
    } finally {
      setPlanning(false);
    }
  };

  const handleStepParamChange = (uid: string, key: string, value: string | number | boolean) => {
    if (!plan) return;
    const updatedSteps: ResolvedPipelineStep[] = plan.steps.map((s) => {
      if (s.uid !== uid) return s;
      return {
        ...s,
        params: clampToolParams(s.toolId, { ...s.params, [key]: value }),
      };
    });
    setVibeDashboard({ ...plan, steps: updatedSteps, updatedAt: Date.now() }, false);
  };

  const handleMoveStep = (index: number, delta: -1 | 1) => {
    if (!plan) return;
    const target = index + delta;
    if (target < 0 || target >= plan.steps.length) return;
    const manualSteps = plan.steps.filter((s) => !s.autoBridged || s.uid === plan.steps[index].uid);
    const reordered = [...plan.steps];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    // Keep non-bridged order or reorder cleanly and let bridge resolver re-verify ports
    const payload = reordered
      .filter((s) => s.uid === moved.uid || manualSteps.includes(s))
      .map((s) => ({ toolId: s.toolId, label: s.label, params: s.params }));
    updatePlanSteps(payload.length > 0 ? payload : reordered.map((s) => ({ toolId: s.toolId, label: s.label, params: s.params })));
  };

  const handleRemoveStep = (uid: string) => {
    if (!plan) return;
    const remaining = plan.steps
      .filter((s) => s.uid !== uid)
      .map((s) => ({ toolId: s.toolId, label: s.label, params: s.params }));
    updatePlanSteps(remaining);
  };

  const handleAddStep = (toolId: string) => {
    if (!plan || plan.steps.length >= MAX_VIBE_STEPS) return;
    const spec = getToolPortSpec(toolId);
    if (!spec) return;
    const nextRaw = [
      ...plan.steps.map((s) => ({ toolId: s.toolId, label: s.label, params: s.params })),
      { toolId: spec.id, label: spec.name, params: spec.defaultParams },
    ];
    updatePlanSteps(nextRaw);
    setShowAddPicker(false);
    setAddSearchQuery('');
  };

  const handleCopyShareLink = async () => {
    if (!plan) return;
    const hash = encodeVibeShareHash(plan);
    window.location.hash = hash;
    const shareUrl = `${window.location.origin}/studio${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      pushToast('Share link copied', 'Zero-login #r= workflow URL ready to share');
    } catch {
      pushToast('Share URL updated', 'Copy the #r= link from your browser address bar');
    }
  };

  const handleExportJson = () => {
    if (!plan) return;
    const json = serializeDashboardJson(plan);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const slug =
      plan.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'workflow';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.newyear-dashboard.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported .json', `${slug}.newyear-dashboard.json`);
  };

  const handleLoadSampleForWorkflow = async (kind: 'photo' | 'pdf' | 'csv' | 'video') => {
    if (kind === 'photo') {
      const f = await createSampleFileForKind('image');
      setInputFiles([f]);
      setRawText('');
    } else if (kind === 'pdf') {
      const f = await createSampleFileForKind('pdf');
      setInputFiles([f]);
      setRawText('');
    } else if (kind === 'csv') {
      const f = await createSampleFileForKind('csv');
      setInputFiles([f]);
      setRawText(await f.text());
    } else {
      // Minimal valid silent WebM / binary media sample container for local video+audio testing
      const bytes = new Uint8Array([
        0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81, 0x01, 0x42, 0xf2, 0x81,
        0x04, 0x42, 0xf3, 0x81, 0x08, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0x42, 0x87, 0x81, 0x02,
      ]);
      const f = new File([bytes], 'sample-clip.mp4', { type: 'video/mp4' });
      setInputFiles([f]);
      setRawText('');
    }
  };

  const handleRunAll = async () => {
    if (!plan || running) return;
    const net = ensureOnline();
    if (!net.online) {
      setRunError(net.message);
      announce(net.message);
      return;
    }

    setRunning(true);
    setRunError('');
    setFinalDownloadUrl(null);
    setFinalPreviewText('');
    setByteSummary(null);
    setStepReports({});

    try {
      const res = await runVibePipelineSequentially({
        steps: plan.steps,
        files: inputFiles,
        rawText,
        onStepUpdate: (rep) => {
          setStepReports((prev) => ({ ...prev, [rep.uid]: rep }));
        },
      });

      if (!res.ok) {
        setRunError(res.error || 'Workflow did not complete.');
        return;
      }

      const finalFile = res.finalFiles[0];
      if (finalFile) {
        const url = recordSessionResult({
          name: finalFile.name,
          mime: finalFile.type || 'application/octet-stream',
          blob: finalFile,
          toolId: plan.steps[0]?.toolId || 'vibe-workflow',
        });
        setFinalDownloadUrl(url);
        setFinalFileName(finalFile.name);
      }
      if (res.previewText) setFinalPreviewText(res.previewText);
      setByteSummary({ before: res.totalInputBytes, after: res.totalOutputBytes });
      announce(`Completed ${plan.steps.length} workflow step(s).`);

      if (plan.steps[0]) {
        void awardVerifiedCompletion({
          toolId: plan.steps[0].toolId,
          inputBytes: res.totalInputBytes,
          outputBytes: res.totalOutputBytes,
          fileHash: `vibe-${plan.steps.map((s) => s.toolId).join('>')}-${res.totalOutputBytes}`,
          isPipeline: true,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  if (!plan) {
    return (
      <section className="vibe-dashboard-wrap" aria-label="Vibe Workflow builder">
        <div className="vibe-header-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <VibeFlowIcon size={18} />
              <h1 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, letterSpacing: '-0.025em' }}>
                Vibe Workflow
              </h1>
            </div>
            <button type="button" className="pill-btn" onClick={() => setActiveStudioView('studio')}>
              Back to Studio
            </button>
          </div>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Describe any multi-step task in plain English. newyear.date wires a custom client-side mini-dashboard across 609 local tools with zero login or API credits.
          </p>

          <form
            className="vibe-prompt-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerateFromPrompt();
            }}
          >
            <input
              type="text"
              className="vibe-prompt-input"
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              placeholder="e.g. Strip GPS, convert HEIC to JPG, compress & zip..."
              aria-label="Describe your workflow prompt"
            />
            <button type="submit" className="pill-btn-primary" style={{ height: 34 }} disabled={planning}>
              <VibeFlowIcon size={14} />
              {planning ? 'Building...' : 'Build Dashboard'}
            </button>
          </form>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {VIBE_EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="pill-btn"
                style={{
                  height: 'auto',
                  minHeight: 30,
                  fontSize: '0.73rem',
                  whiteSpace: 'normal',
                  textAlign: 'left',
                  padding: '5px 11px',
                  lineHeight: 1.35,
                  maxWidth: '100%',
                }}
                onClick={() => void handleGenerateFromPrompt(ex)}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const autoBridgedCount = plan.steps.filter((s) => s.autoBridged).length;
  const savedPct =
    byteSummary && byteSummary.before > 0
      ? Math.round(((byteSummary.before - byteSummary.after) / byteSummary.before) * 100)
      : null;

  return (
    <section className="vibe-dashboard-wrap" aria-label="Custom Vibe Dashboard">
      {/* Top Prompt Re-Builder */}
      <form
        className="vibe-prompt-form"
        onSubmit={(e) => {
          e.preventDefault();
          void handleGenerateFromPrompt();
        }}
      >
        <VibeFlowIcon size={15} />
        <input
          type="text"
          className="vibe-prompt-input"
          value={promptDraft}
          onChange={(e) => setPromptDraft(e.target.value)}
          placeholder="Type another workflow prompt to rebuild this dashboard..."
          aria-label="Vibe prompt"
        />
        <button type="submit" className="pill-btn-primary" style={{ height: 32, fontSize: '0.78rem' }} disabled={planning}>
          {planning ? 'Building...' : 'Build Dashboard'}
        </button>
      </form>

      {/* Dashboard Header */}
      <div className="vibe-header-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 220 }}>
            <input
              type="text"
              className="vibe-title-input"
              value={plan.title}
              aria-label="Dashboard title"
              onChange={(e) => setVibeDashboard({ ...plan, title: e.target.value, updatedAt: Date.now() }, false)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="format-chip">{plan.steps.length} / {MAX_VIBE_STEPS} steps</span>
            {autoBridgedCount > 0 && (
              <span className="vibe-bridged-badge">{autoBridgedCount} Auto-bridged</span>
            )}
            <span className="format-chip">
              {plan.engineMode === 'local-webgpu-llm' ? 'Local WebGPU LLM' : `Instant CPU (${plan.latencyMs}ms)`}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              className="pill-btn-primary"
              style={{ height: 32, fontSize: '0.77rem' }}
              onClick={() => void saveCurrentVibeDashboard(plan)}
            >
              Save to Local Vault
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 32, fontSize: '0.77rem' }}
              onClick={() => void handleCopyShareLink()}
            >
              Copy Share Link (#r=)
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ height: 32, fontSize: '0.77rem' }}
              onClick={handleExportJson}
            >
              Export .json
            </button>
          </div>

          <button
            type="button"
            className="pill-btn"
            style={{ height: 32, fontSize: '0.77rem' }}
            onClick={() => setActiveStudioView('studio')}
          >
            Back to Studio
          </button>
        </div>
      </div>

      {/* Unified Top Input Zone */}
      <div
        className={`vibe-input-zone ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            setInputFiles(Array.from(e.dataTransfer.files));
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) setInputFiles(Array.from(e.target.files));
            e.target.value = '';
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="pill-btn-primary" style={{ height: 34 }} onClick={() => fileInputRef.current?.click()}>
              <UploadTrayIcon size={15} />
              Feed Step 1 Files
            </button>
            <button type="button" className="pill-btn" style={{ height: 34 }} onClick={() => setShowPasteBox((v) => !v)}>
              <PasteClipboardIcon size={14} />
              Paste CSV / JSON / Text
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            <span>Quick sample:</span>
            <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.71rem' }} onClick={() => void handleLoadSampleForWorkflow('photo')}>Photo</button>
            <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.71rem' }} onClick={() => void handleLoadSampleForWorkflow('pdf')}>PDF</button>
            <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.71rem' }} onClick={() => void handleLoadSampleForWorkflow('csv')}>CSV</button>
            <button type="button" className="pill-btn" style={{ height: 26, fontSize: '0.71rem' }} onClick={() => void handleLoadSampleForWorkflow('video')}>Video</button>
          </div>
        </div>

        {(inputFiles.length > 0 || rawText.trim().length > 0) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {inputFiles.map((f, idx) => (
              <span key={`${f.name}-${idx}`} className="format-chip">
                {f.name} ({formatBytes(f.size)})
              </span>
            ))}
            {rawText.trim().length > 0 && inputFiles.length === 0 && (
              <span className="format-chip">Pasted text ({rawText.length} chars)</span>
            )}
            <button
              type="button"
              className="pill-btn"
              style={{ height: 24, fontSize: '0.7rem', padding: '0 8px' }}
              onClick={() => {
                setInputFiles([]);
                setRawText('');
              }}
            >
              Clear Input
            </button>
          </div>
        )}

        {showPasteBox && (
          <textarea
            rows={3}
            className="vibe-param-control"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste CSV rows, JSON, or text to pass into Step 1..."
          />
        )}
      </div>

      {/* Interactive Multi-Tool Grid */}
      <div className="vibe-steps-grid">
        {plan.steps.map((step, index) => {
          const rep = stepReports[step.uid];
          const statusClass =
            rep?.status === 'running'
              ? 'is-running'
              : rep?.status === 'done'
                ? 'is-done'
                : rep?.status === 'error'
                  ? 'is-error'
                  : '';
          const bounds = Object.values(step.paramBounds);

          return (
            <div key={step.uid} className={`vibe-step-card ${statusClass}`}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span className="format-chip" style={{ fontWeight: 700 }}>
                  Step {index + 1}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {step.autoBridged && (
                    <span className="vibe-bridged-badge" title={step.bridgeReason || 'Inserted for format compatibility'}>
                      Auto-bridged
                    </span>
                  )}
                  <button
                    type="button"
                    className="icon-circle-btn"
                    style={{ width: 24, height: 24, fontSize: '0.72rem' }}
                    disabled={index === 0}
                    title="Move earlier"
                    onClick={() => handleMoveStep(index, -1)}
                    aria-label={`Move step ${index + 1} earlier`}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="icon-circle-btn"
                    style={{ width: 24, height: 24, fontSize: '0.72rem' }}
                    disabled={index === plan.steps.length - 1}
                    title="Move later"
                    onClick={() => handleMoveStep(index, 1)}
                    aria-label={`Move step ${index + 1} later`}
                  >
                    →
                  </button>
                  <button
                    type="button"
                    className="icon-circle-btn"
                    style={{ width: 24, height: 24 }}
                    title="Remove step"
                    onClick={() => handleRemoveStep(step.uid)}
                    aria-label={`Remove ${step.label}`}
                  >
                    <TrashBinIcon size={12} />
                  </button>
                </div>
              </div>

              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>{step.label}</div>
                <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{step.toolId}</div>
              </div>

              <div className="vibe-port-pill" title={`Accepts ${step.acceptedInputs.join(', ')} -> Outputs ${step.outputType}`}>
                <span>{shortMime(step.acceptedInputs[0] || 'file')}</span>
                <span aria-hidden="true">→</span>
                <span>{shortMime(step.outputType)}</span>
              </div>

              {bounds.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
                  {bounds.slice(0, 3).map((b) => {
                    const currentVal = step.params[b.key] ?? b.defaultValue;
                    if (b.type === 'select' && b.options) {
                      return (
                        <label key={b.key} className="vibe-param-row">
                          <span>{b.label}</span>
                          <select
                            className="vibe-param-control"
                            value={String(currentVal)}
                            onChange={(e) => handleStepParamChange(step.uid, b.key, e.target.value)}
                          >
                            {b.options.map((o) => (
                              <option key={String(o.value)} value={String(o.value)}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }
                    if (b.type === 'number') {
                      const numVal = Number(currentVal);
                      const min = b.min ?? 0;
                      const max = b.max ?? 100;
                      return (
                        <label key={b.key} className="vibe-param-row">
                          <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>{b.label}</span>
                            <strong className="mono">{numVal}{b.unit || ''}</strong>
                          </span>
                          <input
                            type="range"
                            min={min}
                            max={max}
                            value={numVal}
                            onChange={(e) => handleStepParamChange(step.uid, b.key, Number(e.target.value))}
                          />
                        </label>
                      );
                    }
                    if (b.type === 'boolean') {
                      return (
                        <label key={b.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                          <span>{b.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(currentVal)}
                            onChange={(e) => handleStepParamChange(step.uid, b.key, e.target.checked)}
                          />
                        </label>
                      );
                    }
                    return (
                      <label key={b.key} className="vibe-param-row">
                        <span>{b.label}</span>
                        <input
                          type="text"
                          className="vibe-param-control"
                          value={String(currentVal)}
                          onChange={(e) => handleStepParamChange(step.uid, b.key, e.target.value)}
                        />
                      </label>
                    );
                  })}
                </div>
              )}

              {rep && (
                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 6,
                    borderTop: '1px solid var(--border-subtle)',
                    fontSize: '0.71rem',
                    color: rep.status === 'error' ? 'var(--danger)' : 'var(--text-secondary)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <span>
                    {rep.status === 'running'
                      ? 'Running locally...'
                      : rep.status === 'done'
                        ? `${formatBytes(rep.inputBytes)} -> ${formatBytes(rep.outputBytes)}`
                        : rep.error || 'Error'}
                  </span>
                  {rep.status === 'done' && <span className="mono">{rep.durationMs}ms</span>}
                </div>
              )}
            </div>
          );
        })}

        {plan.steps.length < MAX_VIBE_STEPS && (
          <div className="vibe-step-card" style={{ justifyContent: 'center', alignItems: 'center', minHeight: 160 }}>
            {!showAddPicker ? (
              <button type="button" className="pill-btn" onClick={() => setShowAddPicker(true)}>
                <PlusAddIcon size={14} />
                Add Step ({plan.steps.length}/{MAX_VIBE_STEPS})
              </button>
            ) : (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    className="vibe-param-control"
                    value={addSearchQuery}
                    onChange={(e) => setAddSearchQuery(e.target.value)}
                    placeholder="Find a tool to add..."
                    autoFocus
                  />
                  <button type="button" className="icon-circle-btn" style={{ width: 28, height: 28 }} onClick={() => setShowAddPicker(false)}>
                    <CloseCrossIcon size={12} />
                  </button>
                </div>
                <div style={{ maxHeight: 140, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {addCandidates.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="pill-btn"
                      style={{ height: 28, justifyContent: 'space-between', fontSize: '0.73rem' }}
                      onClick={() => handleAddStep(c.id)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                      <span className="mono" style={{ fontSize: '0.65rem', opacity: 0.7 }}>{shortMime(c.outputType)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Run All Steps Footer & Output */}
      <div className="vibe-run-footer">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PipelineBridgeIcon size={16} />
            <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Sequential In-Memory Runner ({plan.steps.length} step{plan.steps.length === 1 ? '' : 's'})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="pill-btn-primary"
              disabled={running || plan.steps.length === 0}
              onClick={() => void handleRunAll()}
            >
              <ArrowRightNavIcon size={14} />
              {running ? 'Running Steps...' : 'Run All Steps'}
            </button>

            {finalDownloadUrl && (
              <a
                href={finalDownloadUrl}
                download={finalFileName}
                className="pill-btn"
                style={{ textDecoration: 'none', borderColor: 'var(--accent)', fontWeight: 700 }}
              >
                <DownloadTrayIcon size={14} />
                Download Final Output
              </a>
            )}
          </div>
        </div>

        {runError && (
          <div style={{ fontSize: '0.8rem', color: 'var(--danger)', fontWeight: 600 }}>{runError}</div>
        )}

        {byteSummary && (
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Input: <strong>{formatBytes(byteSummary.before)}</strong> {' -> '} Final Output:{' '}
            <strong>{formatBytes(byteSummary.after)}</strong>
            {savedPct !== null && savedPct > 0 ? ` (${savedPct}% smaller)` : ''}
          </div>
        )}

        {finalPreviewText && (
          <pre
            className="mono"
            style={{
              margin: 0,
              maxHeight: 190,
              overflowY: 'auto',
              padding: 10,
              borderRadius: 10,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.74rem',
              whiteSpace: 'pre-wrap',
            }}
          >
            {finalPreviewText.slice(0, 4000)}
          </pre>
        )}
      </div>
    </section>
  );
};
