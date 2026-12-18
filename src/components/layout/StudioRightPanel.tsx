import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightNavIcon,
  CategoryGlyph,
  CheckSealIcon,
  CloseCrossIcon,
  FreezeShieldIcon,
  GuideCompassIcon,
  MilestoneBadgeIcon,
  PipelineBridgeIcon,
  PlusAddIcon,
  PrivacyLockIcon,
  TogglePillIcon,
  TrashBinIcon,
  VaultSealIcon,
} from '@/components/icons/AtelierIcons';
import { getToolById, TOOLS_MANIFEST } from '@/registry/tools.manifest';
import {
  extractReadableTextFromFile,
  type LocalRagDocument,
} from '@/engines/local-rag-engine';
import type { ForgeAIAction, ValidatedForgeAIResponse } from '@/ai/orchestrator/action-router';
import type {
  ForgeAiBenchmarkResult,
  ForgeAiHardwareReport,
  ForgeAiTurnResult,
} from '@/ai/orchestrator/forgeai-client';
import { FORGE_MODEL_TIERS, type ForgeLlmTier } from '@/ai/workers/llm.worker';
import { smartSearchForBeginners } from '@/registry/problem-matcher';
import {
  BADGE_CATALOG,
  exportSignedSaveKey,
  getDailyQuestsForDate,
  getLocalDateKey,
  importSignedSaveKey,
  incrementSharedPipelineBadge,
  xpForLevel,
} from '@/state/progression.db';
import { ensureOnline } from '@/hooks/useOnlineStatus';
import { hydratePlanFromRecord } from '@/state/vibe.db';
import { useWorkspaceStore } from '@/state/workspace.store';
import { AdSlotFrame } from '@/components/workspace/AdSlotFrame';
import { getCpuRackSnapshot, runInComputeWorker, type CpuRackSnapshot } from '@/workers/worker-client';

function formatPrivateSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const StudioRightPanel: React.FC = () => {
  const activeDrawer = useWorkspaceStore((s) => s.activeDrawer);
  const setActiveDrawer = useWorkspaceStore((s) => s.setActiveDrawer);
  const hardware = useWorkspaceStore((s) => s.hardware);
  const privacyStats = useWorkspaceStore((s) => s.privacyStats);
  const profile = useWorkspaceStore((s) => s.profile);
  const telemetry = useWorkspaceStore((s) => s.telemetry);
  const favoriteIds = useWorkspaceStore((s) => s.favoriteIds);
  const steps = useWorkspaceStore((s) => s.pipelineSteps);
  const toggleStep = useWorkspaceStore((s) => s.togglePipelineStep);
  const removeStep = useWorkspaceStore((s) => s.removePipelineStep);
  const selectTool = useWorkspaceStore((s) => s.selectTool);
  const setPrefillInputText = useWorkspaceStore((s) => s.setPrefillInputText);
  const addPipelineStep = useWorkspaceStore((s) => s.addPipelineStep);
  const setProfileRecord = useWorkspaceStore((s) => s.setProfileRecord);
  const savedDashboards = useWorkspaceStore((s) => s.savedDashboards);
  const setVibeDashboard = useWorkspaceStore((s) => s.setVibeDashboard);
  const deleteVibeDashboard = useWorkspaceStore((s) => s.deleteVibeDashboard);
  const awardVerifiedCompletion = useWorkspaceStore((s) => s.awardVerifiedCompletion);
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);
  const pushToast = useWorkspaceStore((s) => s.pushToast);
  const announce = useWorkspaceStore((s) => s.announce);

  const importKeyRef = useRef<HTMLInputElement | null>(null);
  const [backupStatus, setBackupStatus] = useState('');
  const [promptInput, setPromptInput] = useState('');
  const [ragDocs, setRagDocs] = useState<LocalRagDocument[]>([]);
  const [aiTurns, setAiTurns] = useState<
    { id: string; query: string; result?: ForgeAiTurnResult; streamingText?: string }[]
  >([]);
  const [aiHardware, setAiHardware] = useState<ForgeAiHardwareReport | null>(null);
  const [cpuRack, setCpuRack] = useState<CpuRackSnapshot | null>(null);
  const [cachedTiers, setCachedTiers] = useState<Record<ForgeLlmTier, boolean>>({
    lite: false,
    balanced: false,
    pro: false,
    llama: false,
    llama3b: false,
  });
  const [capacitorBench, setCapacitorBench] = useState<ForgeAiBenchmarkResult | null>(null);
  const [liveStreamMetrics, setLiveStreamMetrics] = useState<{ tokenCount: number; tokensPerSec: number } | null>(null);
  const [showModelDrawer, setShowModelDrawer] = useState(false);
  const [selectedTier, setSelectedTier] = useState<ForgeLlmTier>('lite');
  const [modelLoadingText, setModelLoadingText] = useState('');
  const [modelProgress, setModelProgress] = useState(0);
  const [loadedModelId, setLoadedModelId] = useState<string | null>(null);
  const [loadedPrecision, setLoadedPrecision] = useState<string | null>(null);
  const [vectorsStatus, setVectorsStatus] = useState<string>('');
  const [aiBusy, setAiBusy] = useState(false);
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineOutUrl, setPipelineOutUrl] = useState<string | null>(null);
  const [pipelineOutName, setPipelineOutName] = useState('');
  const [pipelineError, setPipelineError] = useState('');
  const items = useWorkspaceStore((s) => s.items);

  useEffect(() => {
    let cancelled = false;
    const indexItems = async () => {
      const nextDocs: LocalRagDocument[] = [];
      for (const item of items) {
        if (item.rawText) {
          nextDocs.push({ id: item.id, name: item.name, text: item.rawText });
        } else if (item.file) {
          const text = await extractReadableTextFromFile(item.file);
          if (text) nextDocs.push({ id: item.id, name: item.name, text });
        }
      }
      if (!cancelled) setRagDocs(nextDocs);
    };
    void indexItems();
    return () => {
      cancelled = true;
    };
  }, [items]);

  // Lazy-probe WebGPU AI Capacitor, CPU Rack, + RAG vector index when opening Local AI drawer
  useEffect(() => {
    if (activeDrawer !== 'ai') return;
    setCpuRack(getCpuRackSnapshot());
    if (aiHardware) return;
    let cancelled = false;
    void import('@/ai/orchestrator/forgeai-client').then(async (client) => {
      const [hw, idx, cap] = await Promise.all([
        client.detectForgeAiCapabilities(),
        client.initForgeRagIndex(),
        client.probeAiCapacitorCache(),
      ]);
      if (!cancelled) {
        setAiHardware(hw);
        setCachedTiers(cap.cachedTiers);
        if (cap.loadedModelId) {
          setLoadedModelId(cap.loadedModelId);
          setLoadedPrecision(cap.precision);
        }
        if (hw.recommendedTier !== 'deterministic-fallback') {
          setSelectedTier(hw.recommendedTier);
        }
        setVectorsStatus(
          idx.cachedVectors > 0
            ? `${idx.cachedVectors} vectors cached in IndexedDB`
            : `${idx.cardCount} tools indexed (MiniSearch)`,
        );
        setCpuRack(getCpuRackSnapshot());
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDrawer, aiHardware]);

  const totalIndexedChunks = useMemo(
    () =>
      ragDocs.reduce((acc, d) => acc + Math.max(1, Math.ceil(d.text.trim().length / 210)), 0),
    [ragDocs],
  );

  const quickMatches = useMemo(
    () => (promptInput.trim() ? smartSearchForBeginners(promptInput).slice(0, 3) : []),
    [promptInput],
  );

  if (activeDrawer === 'none') return null;

  const shareRecipe = async () => {
    const compact = steps
      .filter((s) => s.enabled)
      .map((s) => ({ t: s.toolId, p: s.params }));
    const bytes = new TextEncoder().encode(JSON.stringify(compact));
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const url = `${window.location.origin}/studio#r=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      announce('Copied shareable #r= recipe link.');
    } catch {
      announce('Generated workflow link in address bar.');
    }
    window.location.hash = `r=${encoded}`;
    const updated = await incrementSharedPipelineBadge();
    setProfileRecord(updated);
  };

  const runPipelineNow = async () => {
    setPipelineError('');
    setPipelineOutUrl(null);
    const net = ensureOnline();
    if (!net.online) {
      setPipelineError(net.message);
      announce(net.message);
      pushToast('Internet required', net.message);
      return;
    }
    const activeSteps = steps.filter((s) => s.enabled);
    const initialFiles = items.map((i) => i.file).filter((f): f is File => Boolean(f));
    if (activeSteps.length === 0) return;
    if (initialFiles.length === 0) {
      setPipelineError('Drop or choose a file on the left first.');
      return;
    }

    setPipelineRunning(true);
    try {
      let currentFiles = initialFiles;
      let lastName = initialFiles[0].name;
      for (const step of activeSteps) {
        const res = await runInComputeWorker(step.toolId, currentFiles, step.params);
        if (!res.ok) throw new Error(res.error || `Step "${step.toolId}" could not finish.`);
        if (res.outputBuffer && res.outputName) {
          lastName = res.outputName;
          currentFiles = [
            new File([res.outputBuffer], res.outputName, {
              type: res.outputMime || 'application/octet-stream',
            }),
          ];
        }
      }
      const finalFile = currentFiles[0];
      const url = recordSessionResult({
        name: lastName,
        mime: finalFile.type || 'application/octet-stream',
        blob: finalFile,
        toolId: activeSteps[0].toolId,
      });
      setPipelineOutUrl(url);
      setPipelineOutName(lastName);
      announce(`Finished ${lastName}`);
      const inBytes = initialFiles.reduce((s, f) => s + f.size, 0);
      await awardVerifiedCompletion({
        toolId: activeSteps[0].toolId,
        inputBytes: inBytes,
        outputBytes: finalFile.size,
        fileHash: `pipe-${activeSteps.map((s) => s.toolId).join('>')}-${inBytes}-${finalFile.size}`,
        isPipeline: true,
      });
    } catch (err) {
      setPipelineError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setPipelineRunning(false);
    }
  };

  const executeValidatedAction = async (action: ForgeAIAction) => {
    if (action.type === 'OPEN_TOOL') {
      const tool = getToolById(action.toolSlug);
      const safeParams = Object.fromEntries(
        Object.entries(action.prefillParams ?? {}).filter(
          ([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
        ),
      ) as Record<string, string | number | boolean>;
      selectTool(tool?.id ?? action.toolSlug, safeParams);
      announce(`Opened ${tool?.name ?? action.toolSlug}`);
      return;
    }

    if (action.type === 'BUILD_PIPELINE') {
      for (const s of action.steps) {
        const safeParams = Object.fromEntries(
          Object.entries(s.params ?? {}).filter(
            ([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
          ),
        ) as Record<string, string | number | boolean>;
        addPipelineStep(s.toolSlug, safeParams);
      }
      if (action.shareHash) {
        window.location.hash = action.shareHash;
        try {
          await navigator.clipboard.writeText(`${window.location.origin}/studio${action.shareHash}`);
        } catch {
          // ignore clipboard denial
        }
      }
      pushToast(action.recipeName, `Added ${action.steps.length} step(s) + copied #r= link.`);
      return;
    }

    if (action.type === 'GENERATE_SQL') {
      selectTool('natural-language-sql-studio', { sql: action.sqlQuery });
      setPrefillInputText(action.sqlQuery);
      announce('Loaded generated SQL query into SQL Studio.');
      return;
    }

    if (action.type === 'GENERATE_FFMPEG_PLAN') {
      const planText = JSON.stringify(action.operations, null, 2);
      selectTool('prompt-to-ffmpeg-clip-planner');
      setPrefillInputText(planText);
      announce('Loaded FFmpeg plan locally.');
    }
  };

  const askLocalRag = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q || aiBusy) return;
    const turnId = `rag-${Date.now()}`;
    setPromptInput('');
    setAiBusy(true);
    setLiveStreamMetrics(null);
    setAiTurns((prev) => [
      ...prev.slice(-6),
      {
        id: turnId,
        query: q,
        streamingText: loadedModelId ? 'Running WebGPU AI Capacitor...' : 'Searching CPU Rack local KB...',
      },
    ]);

    try {
      const client = await import('@/ai/orchestrator/forgeai-client');
      const droppedExts = items
        .map((i) => i.name.split('.').pop()?.toLowerCase() ?? '')
        .filter(Boolean);

      const turnResult = await client.askForgeAi({
        query: q,
        documents: ragDocs,
        droppedExtensions: droppedExts,
        onTokenStream: (partial, metrics) => {
          if (metrics) setLiveStreamMetrics(metrics);
          setAiTurns((prev) =>
            prev.map((t) => (t.id === turnId ? { ...t, streamingText: partial } : t)),
          );
        },
      });

      setAiTurns((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, result: turnResult, streamingText: undefined } : t)),
      );
      setCpuRack(getCpuRackSnapshot());
    } finally {
      setLiveStreamMetrics(null);
      setAiBusy(false);
    }
  };

  const handleEnableWebGpuModel = async () => {
    if (aiBusy) return;
    if (!cachedTiers[selectedTier]) {
      const net = ensureOnline();
      if (!net.online) {
        setModelLoadingText('Offline: choose an already-cached Capacitor model or CPU Rack RAG.');
        pushToast('Internet needed once', 'Initial uncached weight download requires internet once.');
        return;
      }
    }
    setAiBusy(true);
    setModelProgress(0);
    setCapacitorBench(null);
    setModelLoadingText('Initializing WebGPU AI Capacitor...');
    try {
      const client = await import('@/ai/orchestrator/forgeai-client');
      const preferF16 = aiHardware ? aiHardware.supportsF16 : undefined;
      const id = await client.enableWebGpuLlm(
        selectedTier,
        (rep) => {
          setModelProgress(rep.progress);
          setModelLoadingText(rep.text);
        },
        preferF16,
      );
      const info = client.getLoadedLlmInfo();
      const cap = await client.probeAiCapacitorCache();
      setCachedTiers(cap.cachedTiers);
      setLoadedModelId(id);
      setLoadedPrecision(info.precision);
      setModelLoadingText('');
      setAiHardware(await client.detectForgeAiCapabilities());
      pushToast('AI Capacitor Charged', `${id} (${info.precision}) ready locally in VRAM.`);
    } catch (err) {
      setModelLoadingText(err instanceof Error ? err.message : 'WebGPU unavailable, CPU Rack RAG active.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleBenchmarkCapacitor = async () => {
    if (aiBusy || !aiHardware?.hasWebGpu) return;
    if (!loadedModelId && !cachedTiers[selectedTier]) {
      const net = ensureOnline();
      if (!net.online) {
        setModelLoadingText('Charge a model once while online before offline GPU benchmarking.');
        return;
      }
    }
    setAiBusy(true);
    setModelLoadingText('Running WebGPU quant tensor benchmark...');
    try {
      const client = await import('@/ai/orchestrator/forgeai-client');
      const bench = await client.benchmarkWebGpuCapacitor(
        selectedTier,
        aiHardware.supportsF16,
        (rep) => {
          setModelProgress(rep.progress);
          setModelLoadingText(rep.text);
        },
      );
      setCapacitorBench(bench);
      setLoadedModelId(bench.modelId);
      setLoadedPrecision(bench.precision);
      setModelLoadingText('');
      const cap = await client.probeAiCapacitorCache();
      setCachedTiers(cap.cachedTiers);
      pushToast('Capacitor Verified', `${bench.tokensPerSec} tok/s · First token ${bench.firstTokenMs}ms`);
    } catch (err) {
      setModelLoadingText(err instanceof Error ? err.message : 'GPU benchmark aborted.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleEnableEmbeddings = async () => {
    if (aiBusy) return;
    const net = ensureOnline();
    if (!net.online) {
      setModelLoadingText(net.message);
      return;
    }
    setAiBusy(true);
    setModelLoadingText('Loading q8 embeddings into IndexedDB...');
    try {
      const client = await import('@/ai/orchestrator/forgeai-client');
      const res = await client.enableNeuralRagEmbeddings((rep) => {
        if (typeof rep.progress === 'number') setModelProgress(rep.progress);
        if (rep.text) setModelLoadingText(rep.text);
      });
      setVectorsStatus(`${res.cachedVectors} neural vectors cached in IndexedDB`);
      setModelLoadingText('');
      pushToast('Neural RAG Ready', `${res.cachedVectors} vectors cached locally.`);
    } catch (err) {
      setModelLoadingText(err instanceof Error ? err.message : 'Embedding download skipped.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleUnloadGpu = async () => {
    const client = await import('@/ai/orchestrator/forgeai-client');
    await client.unloadWebGpuLlm();
    setLoadedModelId(null);
    setLoadedPrecision(null);
    setCapacitorBench(null);
    announce('Unloaded WebGPU model from VRAM.');
  };

  const handlePurgeTierCache = async () => {
    if (aiBusy) return;
    const client = await import('@/ai/orchestrator/forgeai-client');
    const updated = await client.purgeWebGpuModelCache(selectedTier);
    setCachedTiers(updated);
    if (loadedModelId && !updated[selectedTier]) {
      setLoadedModelId(null);
      setLoadedPrecision(null);
      setCapacitorBench(null);
    }
    setAiHardware(await client.detectForgeAiCapabilities());
    announce(`Cleared cached weights for ${selectedTier}.`);
  };

  const handleInterruptGeneration = async () => {
    const client = await import('@/ai/orchestrator/forgeai-client');
    await client.interruptForgeAi();
    announce('Stopped WebGPU generation.');
  };

  const handleResetKvCache = async () => {
    const client = await import('@/ai/orchestrator/forgeai-client');
    await client.resetForgeAiKvCache();
    setAiTurns([]);
    announce('Reset WebGPU KV cache.');
  };

  const handlePromptSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    void askLocalRag(promptInput);
  };

  return (
    <>
      <div
        className="mobile-drawer-backdrop"
        aria-hidden="true"
        onClick={() => setActiveDrawer('none')}
      />
      <aside className="studio-right-panel" aria-label="Offline AI & Workflow Panel">
      <div className="panel-header">
        <div className="panel-seg-tabs" role="tablist" aria-label="Panel tabs">
          <button
            type="button"
            role="tab"
            className="panel-seg-tab"
            aria-selected={activeDrawer === 'ai'}
            onClick={() => activeDrawer !== 'ai' && setActiveDrawer('ai')}
          >
            <GuideCompassIcon size={14} />
            NewYear AI
          </button>
          <button
            type="button"
            role="tab"
            className="panel-seg-tab"
            aria-selected={activeDrawer === 'pipeline'}
            onClick={() => activeDrawer !== 'pipeline' && setActiveDrawer('pipeline')}
          >
            <PipelineBridgeIcon size={14} />
            Fresh Recipes{steps.length > 0 ? ` (${steps.length})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            className="panel-seg-tab"
            aria-selected={activeDrawer === 'rewards'}
            onClick={() => activeDrawer !== 'rewards' && setActiveDrawer('rewards')}
          >
            <VaultSealIcon size={14} />
            Vault
          </button>
        </div>

        <button
          type="button"
          className="icon-circle-btn"
          aria-label="Minimize panel"
          title="Minimize to bottom bar"
          onClick={() => setActiveDrawer('none')}
        >
          <CloseCrossIcon size={15} />
        </button>
      </div>

      <div className="panel-body">
        {activeDrawer === 'ai' && (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--hint)', fontWeight: 700 }}>
                  NewYear AI · {loadedModelId ? `Capacitor (${loadedPrecision || 'q4'})` : 'CPU Rack RAG'}
                </div>
                <div style={{ fontSize: '1.03rem', fontWeight: 800, marginTop: 2 }}>
                  Ask NewYear AI{' '}
                  <span className="font-cursive" style={{ fontSize: '1.14rem' }}>
                    offline
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 26, fontSize: '0.7rem', padding: '0 8px' }}
                  onClick={() => setShowModelDrawer((v) => !v)}
                >
                  {showModelDrawer ? 'Hide Rack' : 'CPU / GPU Rack'}
                </button>
                {aiBusy && loadedModelId && (
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ height: 26, fontSize: '0.7rem', padding: '0 8px', color: 'var(--danger)' }}
                    onClick={() => void handleInterruptGeneration()}
                  >
                    Stop
                  </button>
                )}
                {aiTurns.length > 0 && !aiBusy && (
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ height: 26, fontSize: '0.7rem', padding: '0 8px' }}
                    onClick={() => void handleResetKvCache()}
                  >
                    Clear KV
                  </button>
                )}
              </div>
            </div>

            {showModelDrawer && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 12,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  fontSize: '0.73rem',
                }}
              >
                <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                  {aiHardware?.reason || 'Probing WebGPU GPU adapter & CPU Rack...'}
                </div>

                {aiHardware && (
                  <div
                    className="mono"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr',
                      gap: 4,
                      padding: 8,
                      borderRadius: 8,
                      background: 'var(--glass-90)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.67rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <div>
                      CPU Rack: {aiHardware.cpuCores} threads · {cpuRack?.configuredLanes ?? 2} worker lanes ·{' '}
                      {aiHardware.crossOriginIsolated ? 'SAB-MT' : 'WASM-ST'}
                    </div>
                    <div>
                      WebGPU: {aiHardware.gpuVendor} · {aiHardware.precisionMode} ·{' '}
                      {aiHardware.maxBufferMB ? `${aiHardware.maxBufferMB} MB buf` : 'adapter ready'}
                    </div>
                    <div>
                      Capacitor:{' '}
                      {aiHardware.capacitorUsageMB !== null
                        ? `${aiHardware.capacitorUsageMB} MB used / ${aiHardware.capacitorQuotaMB ?? '?'} MB quota`
                        : 'Browser Cache + IndexedDB active'}
                    </div>
                  </div>
                )}

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontWeight: 600 }}>Quantized Model Capacitor (Qwen 2.5 / Llama 3.2)</span>
                  <select
                    value={selectedTier}
                    onChange={(e) => setSelectedTier(e.target.value as ForgeLlmTier)}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: 'var(--glass-90)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {(Object.keys(FORGE_MODEL_TIERS) as ForgeLlmTier[]).map((tierKey) => {
                      const spec = FORGE_MODEL_TIERS[tierKey];
                      const cached = cachedTiers[tierKey];
                      return (
                        <option key={tierKey} value={tierKey}>
                          {spec.label} ({spec.approxSize}
                          {cached ? ' · Cached Offline' : ''})
                        </option>
                      );
                    })}
                  </select>
                  <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                    {cachedTiers[selectedTier]
                      ? 'Weights are cached in local browser storage — ready completely offline.'
                      : `Requires ${FORGE_MODEL_TIERS[selectedTier].approxSize} free storage (${FORGE_MODEL_TIERS[selectedTier].minRamGb} GB+ RAM). Wi-Fi recommended on mobile before first charge.`}
                  </span>
                </label>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="pill-btn-primary"
                    style={{ height: 29, fontSize: '0.72rem', flex: 1 }}
                    disabled={aiBusy || !aiHardware?.hasWebGpu}
                    onClick={() => void handleEnableWebGpuModel()}
                  >
                    {loadedModelId
                      ? 'Switch Capacitor Model'
                      : cachedTiers[selectedTier]
                        ? 'Boot Cached Model (Offline)'
                        : 'Charge WebGPU Capacitor'}
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ height: 29, fontSize: '0.71rem' }}
                    disabled={aiBusy || !aiHardware?.hasWebGpu}
                    onClick={() => void handleBenchmarkCapacitor()}
                  >
                    Verify GPU
                  </button>
                  {loadedModelId && (
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ height: 29, fontSize: '0.71rem' }}
                      onClick={() => void handleUnloadGpu()}
                    >
                      Unload VRAM
                    </button>
                  )}
                  {cachedTiers[selectedTier] && (
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ height: 29, fontSize: '0.71rem' }}
                      disabled={aiBusy}
                      onClick={() => void handlePurgeTierCache()}
                    >
                      Purge Cache
                    </button>
                  )}
                </div>

                {capacitorBench && (
                  <div
                    className="mono"
                    style={{
                      padding: 7,
                      borderRadius: 8,
                      background: 'var(--accent-soft)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.67rem',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Verified {capacitorBench.modelId} ({capacitorBench.precision}): {capacitorBench.tokensPerSec}{' '}
                    tok/s · First token {capacitorBench.firstTokenMs}ms · {capacitorBench.tokenCount} tokens
                  </div>
                )}

                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 28, fontSize: '0.71rem', justifyContent: 'center' }}
                  disabled={aiBusy}
                  onClick={() => void handleEnableEmbeddings()}
                >
                  Index Neural Embeddings (q8 · MiniLM-L6-v2)
                </button>

                {modelLoadingText && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modelLoadingText}</div>
                    <div style={{ height: 5, borderRadius: 999, background: 'var(--glass-90)', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.round(modelProgress * 100)}%`, height: '100%', background: 'var(--accent)' }} />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div
              style={{
                padding: '7px 10px',
                borderRadius: 10,
                background: 'var(--accent-soft)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.72rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>
                {ragDocs.length > 0
                  ? `${ragDocs.length} file(s) · ${totalIndexedChunks} chunks · ${vectorsStatus || 'MiniSearch ready'}`
                  : vectorsStatus || `${TOOLS_MANIFEST.length} tools indexed · Drop a file to search`}
              </span>
              <span className="mono" style={{ fontSize: '0.67rem', color: 'var(--hint)', fontWeight: 600 }}>
                0 B API
              </span>
            </div>

            {aiTurns.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {[
                    ragDocs.length > 0 ? 'Summarize my dropped file' : 'Build iPhone photo + GPS cleanup pipeline',
                    'Write SQL to summarize CSV categories',
                    'Create FFmpeg plan to compress MP4 & extract MP3',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="pill-btn"
                      style={{
                        height: 'auto',
                        minHeight: 27,
                        fontSize: '0.71rem',
                        padding: '4px 10px',
                        whiteSpace: 'normal',
                        textAlign: 'left',
                        lineHeight: 1.3,
                      }}
                      onClick={() => void askLocalRag(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="suggestion-card"
                  onClick={() => selectTool('heic-to-jpg')}
                >
                  <div className="suggestion-icon">
                    <CategoryGlyph category="images" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>iPhone Photo to JPG</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      Convert HEIC pics so they open anywhere
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="suggestion-card"
                  onClick={() => selectTool('pdf-target-size-shrink')}
                >
                  <div className="suggestion-icon">
                    <CategoryGlyph category="pdf" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>Shrink a Chonky PDF</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      Fit email limits &amp; strict upload portals
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className="suggestion-card"
                  onClick={() => selectTool('qr-generator')}
                >
                  <div className="suggestion-icon">
                    <CategoryGlyph category="utilities" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>Make a Clean QR</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      Wi-Fi logins, links &amp; digital cards
                    </div>
                  </div>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {aiTurns.map((turn) => {
                  const validated: ValidatedForgeAIResponse | undefined = turn.result?.validated;
                  const act = validated?.action;
                  return (
                    <React.Fragment key={turn.id}>
                      <div className="rag-bubble-user">{turn.query}</div>
                      <div className="rag-bubble-ai">
                        <div style={{ lineHeight: 1.45 }}>
                          {turn.streamingText
                            ? turn.streamingText
                            : (validated?.explanation || '').replace(/\*\*/g, '')}
                        </div>

                        {turn.result && turn.result.docCitations.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {turn.result.docCitations.map((cit, i) => (
                              <div
                                key={i}
                                style={{
                                  padding: '6px 8px',
                                  borderRadius: 8,
                                  background: 'var(--glass-90)',
                                  border: '1px solid var(--border-subtle)',
                                  fontSize: '0.71rem',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                <strong style={{ color: 'var(--accent)' }}>
                                  [{cit.docName} · Chunk {cit.index}]
                                </strong>{' '}
                                {cit.excerpt}
                              </div>
                            ))}
                          </div>
                        )}

                        {act && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {act.type === 'OPEN_TOOL' && (
                              <button
                                type="button"
                                className="pill-btn-primary"
                                style={{ height: 30, fontSize: '0.73rem', alignSelf: 'flex-start' }}
                                onClick={() => void executeValidatedAction(act)}
                              >
                                Execute: Open {act.toolSlug} →
                              </button>
                            )}

                            {act.type === 'BUILD_PIPELINE' && (
                              <button
                                type="button"
                                className="pill-btn-primary"
                                style={{ height: 30, fontSize: '0.73rem', alignSelf: 'flex-start' }}
                                onClick={() => void executeValidatedAction(act)}
                              >
                                Apply &amp; Copy #r= ({act.steps.length} Steps) →
                              </button>
                            )}

                            {act.type === 'GENERATE_SQL' && (
                              <>
                                <pre
                                  className="mono"
                                  style={{
                                    margin: 0,
                                    padding: 8,
                                    borderRadius: 8,
                                    background: 'var(--glass-90)',
                                    border: '1px solid var(--border-subtle)',
                                    fontSize: '0.7rem',
                                    overflowX: 'auto',
                                  }}
                                >
                                  {act.sqlQuery}
                                </pre>
                                <button
                                  type="button"
                                  className="pill-btn-primary"
                                  style={{ height: 29, fontSize: '0.72rem', alignSelf: 'flex-start' }}
                                  onClick={() => void executeValidatedAction(act)}
                                >
                                  Load into SQL Studio →
                                </button>
                              </>
                            )}

                            {act.type === 'GENERATE_FFMPEG_PLAN' && (
                              <>
                                <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                  FFmpeg Ops: {act.previewSummary}
                                </div>
                                <button
                                  type="button"
                                  className="pill-btn-primary"
                                  style={{ height: 29, fontSize: '0.72rem', alignSelf: 'flex-start' }}
                                  onClick={() => void executeValidatedAction(act)}
                                >
                                  Open in FFmpeg Planner →
                                </button>
                              </>
                            )}

                            {act.type === 'ANSWER_ONLY' && act.citations.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                {act.citations.slice(0, 4).map((cid) => (
                                  <span key={cid} className="format-chip" style={{ fontSize: '0.67rem' }}>
                                    {cid}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {turn.result && turn.result.ragHits.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {turn.result.ragHits.slice(0, 3).map((hit) => (
                              <button
                                key={hit.card.id}
                                type="button"
                                className="pill-btn"
                                style={{ height: 26, padding: '0 8px', fontSize: '0.7rem' }}
                                onClick={() => selectTool(hit.card.toolSlug)}
                              >
                                {hit.card.title}
                              </button>
                            ))}
                          </div>
                        )}

                        {turn.result && (
                          <div className="mono" style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                            {turn.result.latencyMs}ms · {turn.result.ragMode}
                            {turn.result.tokensPerSec ? ` · ${turn.result.tokensPerSec} tok/s` : ''} ·{' '}
                            {turn.result.llmUsed ? `WebGPU (${turn.result.precision || 'q4'})` : 'CPU Rack'} · Zod{' '}
                            {validated?.validatedByZod ? '✓' : 'fallback'} · 0 B sent
                          </div>
                        )}
                        {!turn.result && liveStreamMetrics && (
                          <div className="mono" style={{ fontSize: '0.66rem', color: 'var(--hint)' }}>
                            Streaming {liveStreamMetrics.tokenCount} tokens · {liveStreamMetrics.tokensPerSec} tok/s
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            <div
              style={{
                marginTop: 'auto',
                padding: 11,
                borderRadius: 12,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.73rem',
                color: 'var(--text-secondary)',
              }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Machine Privacy:</strong> Workers &amp; weights stay strictly on your device
              {hardware ? ` (${hardware.recommendedBackend}, ${hardware.hardwareConcurrency} threads).` : '.'}
            </div>
          </>
        )}

        {activeDrawer === 'pipeline' && (
          <>
            <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
              Chain steps together so your file runs through Step 1, Step 2, and downloads once at the end.
            </p>

            {steps.length === 0 ? (
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: '1px dashed var(--border-strong)',
                  color: 'var(--text-muted)',
                  fontSize: '0.79rem',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <span>Start with a ready-made multi-step workflow:</span>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ justifyContent: 'center', fontSize: '0.75rem' }}
                  onClick={() => {
                    addPipelineStep('image-resize');
                    addPipelineStep('remove-metadata');
                    addPipelineStep('image-compress');
                  }}
                >
                  + Web-Ready Photo Pack (3 steps)
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ justifyContent: 'center', fontSize: '0.75rem' }}
                  onClick={() => {
                    addPipelineStep('pdf-remove-metadata');
                    addPipelineStep('pdf-page-numbers');
                  }}
                >
                  + Clean &amp; Number PDF (2 steps)
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {steps.map((step, idx) => {
                  const tool = getToolById(step.toolId);
                  return (
                    <div
                      key={step.uid}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                        opacity: step.enabled ? 1 : 0.55,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: '0.81rem' }}>
                        Step {idx + 1}: {tool?.shortActionLabel ?? step.toolId}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          className="icon-circle-btn"
                          style={{ width: 28, height: 28 }}
                          aria-label={step.enabled ? 'Disable step' : 'Enable step'}
                          onClick={() => toggleStep(step.uid)}
                        >
                          <TogglePillIcon enabled={step.enabled} size={18} />
                        </button>
                        <button
                          type="button"
                          className="icon-circle-btn"
                          style={{ width: 28, height: 28, color: 'var(--danger)' }}
                          aria-label="Remove step"
                          onClick={() => removeStep(step.uid)}
                        >
                          <TrashBinIcon size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {steps.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="pill-btn-primary"
                  style={{ width: '100%' }}
                  disabled={pipelineRunning}
                  onClick={() => void runPipelineNow()}
                >
                  {pipelineRunning ? 'Processing...' : 'Run All Steps'}
                </button>
                {pipelineError && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>{pipelineError}</div>
                )}
                {pipelineOutUrl && (
                  <a
                    href={pipelineOutUrl}
                    download={pipelineOutName}
                    className="pill-btn-primary"
                    style={{ background: 'var(--accent)', color: 'var(--accent-fg)', textDecoration: 'none', width: '100%' }}
                  >
                    Download {pipelineOutName}
                  </a>
                )}
                <button
                  type="button"
                  className="pill-btn"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={shareRecipe}
                >
                  Copy Shareable Link
                </button>
              </div>
            )}
          </>
        )}

        {activeDrawer === 'rewards' && (() => {
          const todayKey = getLocalDateKey();
          const quests = getDailyQuestsForDate(todayKey);
          const completedToday = new Set(profile.completedQuestIdsByDate[todayKey] ?? []);
          const currentLevelFloor = xpForLevel(profile.level);
          const nextLevelTarget = xpForLevel(Math.min(20, profile.level + 1));
          const levelPct =
            profile.level >= 20
              ? 100
              : Math.min(
                  100,
                  Math.round(
                    ((profile.xp - currentLevelFloor) / Math.max(1, nextLevelTarget - currentLevelFloor)) * 100,
                  ),
                );

          const handleExportKey = async () => {
            const backup = await exportSignedSaveKey(favoriteIds);
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `newyear-savekey-${todayKey}.json`;
            a.click();
            URL.revokeObjectURL(url);
            setBackupStatus('Saved backup file.');
            pushToast('Backup Saved', 'Your progress key downloaded locally');
          };

          const handleImportKey = async (file: File) => {
            try {
              const txt = await file.text();
              const restored = await importSignedSaveKey(txt);
              setProfileRecord(restored.profile);
              if (restored.favorites.length > 0) {
                localStorage.setItem('forge_favorites', JSON.stringify(restored.favorites));
                useWorkspaceStore.getState().hydrateLocalPrefs();
              }
              setBackupStatus(`Restored Level ${restored.profile.level}.`);
              pushToast('Progress Restored', `Level ${restored.profile.level} verified`);
            } catch (err) {
              setBackupStatus(err instanceof Error ? err.message : 'Invalid backup file.');
            }
          };

          return (
            <>
              <div
                style={{
                  padding: 13,
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                    Level {privacyStats.level}
                  </span>
                  <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent)' }}>
                    {privacyStats.xp} / {nextLevelTarget} XP
                  </span>
                </div>
                <div
                  style={{
                    height: 6,
                    borderRadius: 999,
                    background: 'var(--bg-elevated)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${levelPct}%`,
                      height: '100%',
                      background: 'var(--accent)',
                    }}
                  />
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {formatPrivateSize(privacyStats.bytesKeptPrivate)} kept private · ~{privacyStats.minutesSaved} min saved
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 6,
                    borderTop: '1px solid var(--border-subtle)',
                    fontSize: '0.75rem',
                  }}
                >
                  <span>Streak: <strong>{profile.streakDays}</strong> day(s)</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} title="Automatic weekend freeze shields">
                    <FreezeShieldIcon active={profile.freezeShieldsRemaining >= 1} size={15} />
                    <FreezeShieldIcon active={profile.freezeShieldsRemaining >= 2} size={15} />
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {profile.freezeShieldsRemaining}/2 shields
                    </span>
                  </span>
                </div>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                }}
              >
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Daily Tasks
                </div>
                {quests.map((q) => {
                  const done = completedToday.has(q.id);
                  return (
                    <div
                      key={q.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: '0.77rem',
                        opacity: done ? 0.72 : 1,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {done ? <CheckSealIcon size={14} /> : <span style={{ width: 14, height: 14, borderRadius: 999, border: '1.5px solid var(--border-strong)', display: 'inline-block' }} />}
                        <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{q.title}</span>
                      </span>
                      <span className="mono" style={{ fontSize: '0.7rem', color: done ? 'var(--success)' : 'var(--accent)' }}>
                        +{q.xpBonus}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Badges ({profile.unlockedBadges.length}/{BADGE_CATALOG.length})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(56px, 1fr))', gap: 6 }}>
                  {BADGE_CATALOG.map((b) => {
                    const unlocked = profile.unlockedBadges.includes(b.id);
                    return (
                      <div
                        key={b.id}
                        title={`${b.name}: ${b.description}`}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 3,
                          padding: 6,
                          borderRadius: 8,
                          background: 'var(--bg-elevated)',
                          opacity: unlocked ? 1 : 0.45,
                        }}
                      >
                        <MilestoneBadgeIcon badgeId={b.id} unlocked={unlocked} size={20} />
                        <span style={{ fontSize: '0.62rem', textAlign: 'center', lineHeight: 1.15 }}>
                          {b.name.split(' ')[0]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 600 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <PrivacyLockIcon size={13} color="var(--success)" /> Privacy Check
                  </span>
                  <span className="mono" style={{ color: 'var(--success)', fontSize: '0.72rem' }}>
                    {telemetry.outboundBytes} B Sent
                  </span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  {telemetry.externalRequests} external file uploads this session.
                </div>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 600 }}>Save or Transfer Progress</div>
                <input
                  ref={importKeyRef}
                  type="file"
                  accept="application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportKey(f);
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ flex: 1, justifyContent: 'center', height: 30, fontSize: '0.73rem' }}
                    onClick={() => void handleExportKey()}
                  >
                    Save Backup
                  </button>
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ flex: 1, justifyContent: 'center', height: 30, fontSize: '0.73rem' }}
                    onClick={() => importKeyRef.current?.click()}
                  >
                    Restore Backup
                  </button>
                </div>
                {backupStatus && (
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>{backupStatus}</div>
                )}
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    My Custom Dashboards
                  </div>
                  <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {savedDashboards.length}
                  </span>
                </div>

                {savedDashboards.length === 0 ? (
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Save any Vibe Workflow dashboard locally in IndexedDB (`newyear_date_vault_v1`) with zero sign-in.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {savedDashboards.map((rec) => (
                      <div
                        key={rec.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {rec.title}
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="pill-btn-primary"
                            style={{ height: 24, padding: '0 9px', fontSize: '0.7rem' }}
                            onClick={() => setVibeDashboard(hydratePlanFromRecord(rec), true)}
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            className="pill-btn"
                            style={{ height: 24, padding: '0 9px', fontSize: '0.7rem' }}
                            onClick={() => {
                              const url = `${window.location.origin}/studio${rec.shareHash}`;
                              void navigator.clipboard?.writeText(url).catch(() => undefined);
                              pushToast('Copied #r= link', rec.title);
                            }}
                          >
                            Copy #r=
                          </button>
                          <button
                            type="button"
                            className="pill-btn"
                            style={{ height: 24, padding: '0 9px', fontSize: '0.7rem' }}
                            onClick={() => void deleteVibeDashboard(rec.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="free-assurance-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: '0.82rem' }}>100% Free Forever</strong>
                  <PrivacyLockIcon size={14} color="var(--hint)" />
                </div>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                  Every one of the {TOOLS_MANIFEST.length} tools on newyear.date runs unlocked on your device. No subscriptions or uploads. © 2026 VMS Productions.
                </span>
              </div>

              <AdSlotFrame />
            </>
          );
        })()}
      </div>

      {activeDrawer === 'ai' && (
        <form className="panel-footer-composer" onSubmit={handlePromptSubmit}>
          {quickMatches.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {quickMatches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="pill-btn"
                  style={{ height: 26, padding: '0 9px', fontSize: '0.72rem' }}
                  onClick={() => {
                    selectTool(m.id, m.defaultParams);
                    setPromptInput('');
                  }}
                >
                  {m.shortActionLabel}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="icon-circle-btn"
              style={{ width: 28, height: 28 }}
              aria-label="Open file"
              onClick={() => document.getElementById('forge-file-input')?.click()}
            >
              <PlusAddIcon size={14} />
            </button>
            <input
              type="text"
              className="panel-footer-input"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={ragDocs.length > 0 ? 'Ask NewYear AI about your file...' : 'Ask NewYear AI...'}
              aria-label="Find a tool"
            />
            <button
              type="submit"
              className="icon-circle-btn"
              style={{
                width: 28,
                height: 28,
                background: promptInput.trim() ? 'var(--accent)' : 'var(--bg-surface)',
                color: promptInput.trim() ? 'var(--accent-fg)' : 'var(--text-muted)',
              }}
              aria-label="Go"
            >
              <ArrowRightNavIcon size={13} />
            </button>
          </div>
        </form>
      )}
      </aside>
    </>
  );
};
