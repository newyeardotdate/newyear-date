import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ToolManifest } from '@/registry/tools.manifest';
import { useWorkspaceStore } from '@/state/workspace.store';
import { UploadTrayIcon } from '@/components/icons/AtelierIcons';
import { runFfmpegWasmTask } from '@/engines/heavy-wasm-engine';

type MediaMode = 'editor' | 'synth' | 'recorder' | 'tts';
type WaveType = 'sine' | 'square' | 'sawtooth' | 'triangle';

interface MediaTimelineStudioProps {
  tool: ToolManifest;
  loadedFiles: File[];
  onSuccess: (info: { msg: string; inputBytes: number; outputBytes: number; fileHash: string }) => void;
}

function encodeWavPcm16(audioBuffer: AudioBuffer): Blob {
  const numCh = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const len = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataBytes = len * blockAlign;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  const channels = Array.from({ length: numCh }, (_, c) => audioBuffer.getChannelData(c));
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function createSampleChimeWavFile(): File {
  const sampleRate = 22050;
  const durSec = 2.4;
  const len = Math.floor(sampleRate * durSec);
  const buf = new ArrayBuffer(44 + len * 2);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + len * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  writeStr(36, 'data');
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, len * 2, true);

  const notes = [261.63, 329.63, 392.0, 523.25];
  let off = 44;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.min(notes.length - 1, Math.floor(t / 0.55));
    const localT = t - noteIdx * 0.55;
    const env = Math.exp(-localT * 3.4) * Math.min(1, t * 24) * Math.min(1, (durSec - t) * 8);
    const sig =
      (Math.sin(2 * Math.PI * notes[noteIdx] * t) + 0.35 * Math.sin(4 * Math.PI * notes[noteIdx] * t)) *
      0.38 *
      env;
    const sample = Math.max(-1, Math.min(1, sig));
    view.setInt16(off, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    off += 2;
  }
  return new File([buf], 'sample-chime.wav', { type: 'audio/wav' });
}

function getInitialMediaMode(slug: string): MediaMode {
  if (
    slug.includes('tone') ||
    slug.includes('noise') ||
    slug.includes('sweep') ||
    slug.includes('binaural') ||
    slug.includes('dtmf') ||
    slug.includes('metronome')
  ) {
    return 'synth';
  }
  if (slug.includes('recorder') || slug === 'webcam-photo') return 'recorder';
  if (slug.includes('text-to-speech') || slug.includes('speech')) return 'tts';
  return 'editor';
}

export const MediaTimelineStudio: React.FC<MediaTimelineStudioProps> = ({
  tool,
  loadedFiles,
  onSuccess,
}) => {
  const recordSessionResult = useWorkspaceStore((s) => s.recordSessionResult);
  const toolParams = useWorkspaceStore((s) => s.toolParams);

  const loadedMediaFile = useMemo(
    () =>
      loadedFiles.find(
        (f) =>
          f.type.startsWith('video/') ||
          f.type.startsWith('audio/') ||
          /\.(mp4|webm|mov|mkv|mp3|wav|ogg|m4a|flac|gif)$/i.test(f.name),
      ) ?? null,
    [loadedFiles],
  );
  const [sampleMediaFile, setSampleMediaFile] = useState<File | null>(null);
  const mediaFile = loadedMediaFile ?? sampleMediaFile;

  const [mode, setMode] = useState<MediaMode>(() => getInitialMediaMode(tool.slug));
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [speedRate, setSpeedRate] = useState(tool.slug.includes('speed') ? 1.25 : 1);
  const [gainPct, setGainPct] = useState(tool.slug.includes('mute') ? 0 : 100);
  const [fadeSec, setFadeSec] = useState(tool.slug.includes('fade') ? 1.5 : 0);
  const [reverseAudio, setReverseAudio] = useState(tool.slug.includes('reverse'));
  const [monoAudio, setMonoAudio] = useState(tool.slug.includes('mono'));
  const [eqBassDb, setEqBassDb] = useState(0);
  const [eqPresenceDb, setEqPresenceDb] = useState(0);
  const [eqAirDb, setEqAirDb] = useState(0);
  const [voiceCompress, setVoiceCompress] = useState(false);
  const [stripSilence, setStripSilence] = useState(false);
  const [waveView, setWaveView] = useState<'waveform' | 'spectrum'>('waveform');
  const [videoGrade, setVideoGrade] = useState<'none' | 'cinema' | 'noir' | 'warm'>('none');
  const [overlayText, setOverlayText] = useState(
    tool.slug.includes('birthday') ? 'Happy Birthday!' : 'newyear.date Clip',
  );
  const [videoRotate, setVideoRotate] = useState<0 | 90 | 180 | 270>(0);

  // Waveform / status
  const waveformRef = useRef<HTMLCanvasElement | null>(null);
  const decodedAudioRef = useRef<AudioBuffer | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [mediaSummary, setMediaSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportName, setExportName] = useState('');
  const [exportBytes, setExportBytes] = useState(0);
  const [ffmpegStatus, setFfmpegStatus] = useState('');

  // Synthesizer / Metronome state
  const [freqHz, setFreqHz] = useState(440);
  const [beatHz, setBeatHz] = useState(10);
  const [waveType, setWaveType] = useState<WaveType>('sine');
  const [synthDurSec, setSynthDurSec] = useState(3);
  const [bpm, setBpm] = useState(120);
  const [metroOn, setMetroOn] = useState(false);
  const [beatPulse, setBeatPulse] = useState(false);
  const [dtmfLog, setDtmfLog] = useState('');
  const synthOscRef = useRef<AudioContext | null>(null);

  // Recorder state
  const [recording, setRecording] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const previewStreamRef = useRef<MediaStream | null>(null);
  const camPreviewRef = useRef<HTMLVideoElement | null>(null);
  const metroCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      void synthOscRef.current?.close().catch(() => {});
      void metroCtxRef.current?.close().catch(() => {});
      previewStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Local TTS state
  const [ttsText, setTtsText] = useState('Welcome to newyear.date. Everything runs locally inside your browser with zero uploads.');
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsPitch, setTtsPitch] = useState(1);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setMode(getInitialMediaMode(tool.slug));
  }, [tool.slug]);

  useEffect(() => {
    if (toolParams?.tplPreset === 'podcast') {
      setMode('editor');
      setSampleMediaFile(createSampleChimeWavFile());
      setEqBassDb(-2);
      setEqPresenceDb(5);
      setEqAirDb(4);
      setVoiceCompress(true);
      setWaveView('spectrum');
    }
  }, [toolParams]);

  const redrawWaveformCanvas = (decoded: AudioBuffer | null, viewMode: 'waveform' | 'spectrum') => {
    const canvas = waveformRef.current;
    if (!canvas || !decoded) return;
    const c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, canvas.width, canvas.height);
    const data = decoded.getChannelData(0);
    if (viewMode === 'waveform') {
      const step = Math.max(1, Math.floor(data.length / canvas.width));
      const mid = canvas.height / 2;
      c.fillStyle = '#B91C2B';
      for (let x = 0; x < canvas.width; x++) {
        let peak = 0;
        const base = x * step;
        for (let j = 0; j < step && base + j < data.length; j += Math.max(1, Math.floor(step / 8))) {
          const v = Math.abs(data[base + j]);
          if (v > peak) peak = v;
        }
        const barH = Math.max(2, peak * canvas.height * 0.9);
        c.fillRect(x, mid - barH / 2, 1.5, barH);
      }
      return;
    }
    // 48-Band Energy Spectrum Visualizer across sub-bands
    const bands = 48;
    const barW = canvas.width / bands;
    const sliceLen = Math.min(8192, data.length);
    const step = Math.max(1, Math.floor(data.length / sliceLen));
    for (let b = 0; b < bands; b++) {
      const freqNorm = (b + 1) / bands;
      let acc = 0;
      const win = Math.max(8, Math.floor(sliceLen / bands));
      const start = Math.floor((b / bands) * Math.max(1, data.length - win * step));
      for (let k = 1; k < win; k++) {
        const cur = data[start + k * step] ?? 0;
        const prev = data[start + (k - 1) * step] ?? 0;
        const diff = Math.abs(cur - prev * (1 - freqNorm * 0.85));
        acc += diff;
      }
      const mag = Math.min(1, (acc / win) * (1.8 + freqNorm * 2.2));
      const h = Math.max(4, mag * (canvas.height - 8));
      c.fillStyle = b > 30 ? '#F25F6C' : '#B91C2B';
      c.fillRect(b * barW + 2, canvas.height - h, Math.max(3, barW - 4), h);
    }
  };

  useEffect(() => {
    redrawWaveformCanvas(decodedAudioRef.current, waveView);
  }, [waveView]);

  useEffect(() => {
    if (!mediaFile) {
      decodedAudioRef.current = null;
      setMediaUrl(null);
      setMediaSummary('');
      return;
    }
    let cancelled = false;
    const u = URL.createObjectURL(mediaFile);
    setMediaUrl(u);
    setExportUrl(null);
    setErrorMsg('');

    // Decode audio waveform locally cleanly if readable by WebAudio
    void mediaFile
      .arrayBuffer()
      .then(async (buf) => {
        if (cancelled) return;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(buf.slice(0));
          if (cancelled) return;
          decodedAudioRef.current = decoded;
          setDurationSec(decoded.duration);
          setTrimStart(0);
          setTrimEnd(Number(decoded.duration.toFixed(2)));
          setMediaSummary(
            `${mediaFile.name} · ${decoded.duration.toFixed(2)}s · ${decoded.sampleRate} Hz · ${decoded.numberOfChannels} ch`,
          );
          redrawWaveformCanvas(decoded, waveView);
        } catch {
          if (!cancelled) setMediaSummary(`${mediaFile.name} · ${(mediaFile.size / 1024).toFixed(1)} KB`);
        } finally {
          await ctx.close().catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      URL.revokeObjectURL(u);
    };
  }, [mediaFile]);

  // Metronome loop (shared AudioContext)
  useEffect(() => {
    if (!metroOn) return;
    const intervalMs = Math.max(180, Math.round(60000 / Math.max(30, Math.min(260, bpm))));
    const timer = setInterval(() => {
      setBeatPulse((p) => !p);
      try {
        if (!metroCtxRef.current || metroCtxRef.current.state === 'closed') {
          metroCtxRef.current = new AudioContext();
        }
        const ctx = metroCtxRef.current;
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = 920;
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.07);
      } catch {
        // ignore audio autoplay restriction
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [metroOn, bpm]);

  const processAudioLocally = async () => {
    if (!mediaFile) return;
    setBusy(true);
    setErrorMsg('');
    try {
      let decoded = decodedAudioRef.current;
      if (!decoded) {
        const buf = await mediaFile.arrayBuffer();
        const ctx = new AudioContext();
        try {
          decoded = await ctx.decodeAudioData(buf);
        } finally {
          await ctx.close().catch(() => {});
        }
      }

      const startSample = Math.max(0, Math.floor(trimStart * decoded.sampleRate));
      const endSample = Math.min(
        decoded.length,
        Math.max(startSample + 100, Math.floor((trimEnd || decoded.duration) * decoded.sampleRate)),
      );
      const srcLen = endSample - startSample;
      const outChannels = monoAudio ? 1 : decoded.numberOfChannels;

      // Optional dead-air silence trim pass (>160ms under -38dB threshold)
      const rawChans: Float32Array[] = Array.from({ length: outChannels }, (_, c) => {
        const arr = new Float32Array(srcLen);
        const src = decoded.getChannelData(Math.min(c, decoded.numberOfChannels - 1));
        const other = monoAudio && decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
        for (let i = 0; i < srcLen; i++) {
          const readIdx = reverseAudio ? endSample - 1 - i : startSample + i;
          let s = src[readIdx] ?? 0;
          if (other) s = (s + (other[readIdx] ?? 0)) * 0.5;
          arr[i] = s;
        }
        return arr;
      });

      let activeLen = srcLen;
      let finalChans = rawChans;
      if (stripSilence) {
        const winSamples = Math.max(1, Math.floor(decoded.sampleRate * 0.05));
        const keepFlags = new Uint8Array(srcLen);
        for (let w = 0; w < srcLen; w += winSamples) {
          let peak = 0;
          const lim = Math.min(srcLen, w + winSamples);
          for (let c = 0; c < rawChans.length; c++) {
            const chData = rawChans[c];
            for (let i = w; i < lim; i++) {
              const v = Math.abs(chData[i]);
              if (v > peak) peak = v;
            }
          }
          if (peak >= 0.015) {
            keepFlags.fill(1, Math.max(0, w - winSamples), Math.min(srcLen, lim + winSamples));
          }
        }
        let keptCount = 0;
        for (let i = 0; i < srcLen; i++) if (keepFlags[i]) keptCount++;
        if (keptCount > Math.min(srcLen, decoded.sampleRate * 0.2)) {
          activeLen = keptCount;
          const fadeSamples = Math.max(1, Math.floor(decoded.sampleRate * 0.006));
          finalChans = rawChans.map((ch) => {
            const compacted = new Float32Array(keptCount);
            let p = 0;
            for (let i = 0; i < srcLen; i++) {
              if (keepFlags[i]) {
                let sample = ch[i];
                if (i > 0 && !keepFlags[i - 1]) {
                  sample *= 0.25;
                } else if (i + 1 < srcLen && !keepFlags[i + 1]) {
                  sample *= 0.25;
                }
                compacted[p++] = sample;
              }
            }
            for (let k = 0; k < Math.min(fadeSamples, keptCount); k++) {
              compacted[k] *= k / fadeSamples;
            }
            return compacted;
          });
        }
      }

      const outLen = Math.max(100, Math.floor(activeLen / Math.max(0.25, speedRate)));
      const offline = new OfflineAudioContext(outChannels, outLen, decoded.sampleRate);
      const sliceBuf = offline.createBuffer(outChannels, activeLen, decoded.sampleRate);
      for (let c = 0; c < outChannels; c++) {
        sliceBuf.copyToChannel(new Float32Array(finalChans[c]), c);
      }

      // Normalize if requested
      if (tool.slug.includes('normalize')) {
        let peak = 0.001;
        for (let c = 0; c < outChannels; c++) {
          const d = sliceBuf.getChannelData(c);
          for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
        }
        const scale = 0.95 / peak;
        for (let c = 0; c < outChannels; c++) {
          const d = sliceBuf.getChannelData(c);
          for (let i = 0; i < d.length; i++) d[i] *= scale;
        }
      }

      const source = offline.createBufferSource();
      source.buffer = sliceBuf;
      source.playbackRate.value = speedRate;

      const gainNode = offline.createGain();
      const targetGain = gainPct / 100;
      const outSec = outLen / decoded.sampleRate;
      if (fadeSec > 0 && outSec > fadeSec * 2) {
        gainNode.gain.setValueAtTime(0.001, 0);
        gainNode.gain.linearRampToValueAtTime(targetGain, fadeSec);
        gainNode.gain.setValueAtTime(targetGain, Math.max(fadeSec, outSec - fadeSec));
        gainNode.gain.linearRampToValueAtTime(0.001, outSec);
      } else {
        gainNode.gain.value = targetGain;
      }

      const bassEq = offline.createBiquadFilter();
      bassEq.type = 'lowshelf';
      bassEq.frequency.value = 120;
      bassEq.gain.value = eqBassDb;

      const presEq = offline.createBiquadFilter();
      presEq.type = 'peaking';
      presEq.frequency.value = 2500;
      presEq.Q.value = 1.1;
      presEq.gain.value = eqPresenceDb;

      const airEq = offline.createBiquadFilter();
      airEq.type = 'highshelf';
      airEq.frequency.value = 8000;
      airEq.gain.value = eqAirDb;

      let tail: AudioNode = source.connect(bassEq).connect(presEq).connect(airEq);
      if (voiceCompress) {
        const comp = offline.createDynamicsCompressor();
        comp.threshold.value = -24;
        comp.knee.value = 18;
        comp.ratio.value = 5;
        comp.attack.value = 0.005;
        comp.release.value = 0.16;
        tail = tail.connect(comp);
      }
      tail.connect(gainNode).connect(offline.destination);
      source.start();
      const rendered = await offline.startRendering();
      const wavBlob = encodeWavPcm16(rendered);
      const name = `${mediaFile.name.replace(/\.[^.]+$/, '')}-edited.wav`;
      const url = recordSessionResult({ name, mime: 'audio/wav', blob: wavBlob, toolId: tool.id });
      setExportUrl(url);
      setExportName(name);
      setExportBytes(wavBlob.size);
      onSuccess({
        msg: `Exported ${name} (${Math.round(wavBlob.size / 1024)} KB) strictly offline.`,
        inputBytes: mediaFile.size,
        outputBytes: wavBlob.size,
        fileHash: `${tool.id}-${wavBlob.size}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to decode audio track from this file.');
    } finally {
      setBusy(false);
    }
  };

  const runOptionalFfmpegExport = async (format: 'mp3' | 'mp4') => {
    if (!mediaFile) return;
    setBusy(true);
    setErrorMsg('');
    setFfmpegStatus('Loading optional FFmpeg WASM core (~25 MB cached after first run)...');
    try {
      const instruction =
        format === 'mp3'
          ? `convert audio to mp3 bitrate 192k trim ${trimStart.toFixed(1)} to ${Math.max(trimStart + 0.5, trimEnd).toFixed(1)}`
          : `convert video to mp4 h264 trim ${trimStart.toFixed(1)} to ${Math.max(trimStart + 0.5, trimEnd).toFixed(1)}`;
      const res = await runFfmpegWasmTask(mediaFile, instruction, (p) => {
        setFfmpegStatus(p.progress !== undefined ? `${p.stage} (${Math.round(p.progress)}%)` : p.stage);
      });
      const url = recordSessionResult({
        name: res.file.name,
        mime: res.file.type || (format === 'mp3' ? 'audio/mpeg' : 'video/mp4'),
        blob: res.file,
        toolId: tool.id,
      });
      setExportUrl(url);
      setExportName(res.file.name);
      setExportBytes(res.file.size);
      setFfmpegStatus(res.summary);
      onSuccess({
        msg: `${res.summary} (${Math.round(res.file.size / 1024)} KB) via FFmpeg WASM.`,
        inputBytes: mediaFile.size,
        outputBytes: res.file.size,
        fileHash: `${tool.id}-ffmpeg-${res.file.size}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'FFmpeg WASM export unavailable in this browser session.');
      setFfmpegStatus('');
    } finally {
      setBusy(false);
    }
  };

  const captureVideoFrame = () => {
    const v = videoElRef.current;
    if (!v || v.videoWidth === 0) return;
    const c = document.createElement('canvas');
    const swapped = videoRotate === 90 || videoRotate === 270;
    c.width = swapped ? v.videoHeight : v.videoWidth;
    c.height = swapped ? v.videoWidth : v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((videoRotate * Math.PI) / 180);
    if (videoGrade !== 'none') {
      ctx.filter =
        videoGrade === 'cinema'
          ? 'contrast(122%) saturate(112%) brightness(96%)'
          : videoGrade === 'noir'
            ? 'grayscale(100%) contrast(128%)'
            : 'sepia(32%) saturate(118%) brightness(104%)';
    }
    ctx.drawImage(v, -v.videoWidth / 2, -v.videoHeight / 2);
    ctx.filter = 'none';
    if (overlayText.trim()) {
      ctx.rotate((-videoRotate * Math.PI) / 180);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 8;
      ctx.fillText(overlayText.trim(), 0, c.height / 2 - 42);
    }
    c.toBlob((blob) => {
      if (!blob) return;
      const name = `frame-${Math.round(v.currentTime * 10) / 10}s.png`;
      const url = recordSessionResult({ name, mime: 'image/png', blob, toolId: tool.id });
      setExportUrl(url);
      setExportName(name);
      setExportBytes(blob.size);
      onSuccess({
        msg: `Captured video frame ${name}.`,
        inputBytes: mediaFile?.size || 1024,
        outputBytes: blob.size,
        fileHash: `${tool.id}-frame-${blob.size}`,
      });
    }, 'image/png');
  };

  const generateSynthesizedWav = async (kind: 'tone' | 'noise' | 'sweep' | 'binaural') => {
    setBusy(true);
    setErrorMsg('');
    try {
      const sr = 44100;
      const len = Math.max(sr, Math.floor(synthDurSec * sr));
      const numCh = kind === 'binaural' ? 2 : 1;
      const dataBytes = len * numCh * 2;
      const buf = new ArrayBuffer(44 + dataBytes);
      const view = new DataView(buf);
      const writeStr = (off: number, s: string) => {
        for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataBytes, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, numCh, true);
      view.setUint32(24, sr, true);
      view.setUint32(28, sr * numCh * 2, true);
      view.setUint16(32, numCh * 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataBytes, true);

      const sampleWave = (phase: number): number => {
        const cyc = phase - Math.floor(phase);
        if (waveType === 'square') return cyc < 0.5 ? 1 : -1;
        if (waveType === 'sawtooth') return 2 * cyc - 1;
        if (waveType === 'triangle') return 1 - 4 * Math.abs(cyc - 0.5);
        return Math.sin(2 * Math.PI * cyc);
      };

      let off = 44;
      let sweepPhase = 0;
      const fEnd = Math.max(240, freqHz * 2);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.02, (synthDurSec - t) / 0.02);
        if (kind === 'binaural') {
          const sL = Math.max(-1, Math.min(1, Math.sin(2 * Math.PI * freqHz * t) * 0.28 * env));
          const sR = Math.max(-1, Math.min(1, Math.sin(2 * Math.PI * (freqHz + beatHz) * t) * 0.28 * env));
          view.setInt16(off, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
          view.setInt16(off + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
          off += 4;
        } else {
          let val = 0;
          if (kind === 'noise') {
            val = (Math.random() * 2 - 1) * 0.28;
          } else if (kind === 'sweep') {
            const fInst = 120 * Math.pow(fEnd / 120, Math.min(1, t / synthDurSec));
            sweepPhase += fInst / sr;
            val = sampleWave(sweepPhase) * 0.3;
          } else {
            val = sampleWave(freqHz * t) * 0.3;
          }
          const clamped = Math.max(-1, Math.min(1, val * env));
          view.setInt16(off, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
          off += 2;
        }
      }

      const wavBlob = new Blob([buf], { type: 'audio/wav' });
      const name = `${kind}-${freqHz}hz.wav`;
      const url = recordSessionResult({ name, mime: 'audio/wav', blob: wavBlob, toolId: tool.id });
      setExportUrl(url);
      setExportName(name);
      setExportBytes(wavBlob.size);
      onSuccess({
        msg: `Generated ${name} locally (${Math.round(wavBlob.size / 1024)} KB) in browser RAM.`,
        inputBytes: 256,
        outputBytes: wavBlob.size,
        fileHash: `${tool.id}-${name}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate WAV audio.');
    } finally {
      setBusy(false);
    }
  };

  const playDtmfKey = (key: string) => {
    const map: Record<string, [number, number]> = {
      '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
      '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
      '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
      '*': [941, 1209], '0': [941, 1336], '#': [941, 1477],
    };
    const pair = map[key];
    if (!pair) return;
    setDtmfLog((s) => `${s}${key}`.slice(-24));
    try {
      const ctx = synthOscRef.current ?? new AudioContext();
      synthOscRef.current = ctx;
      const g = ctx.createGain();
      g.gain.value = 0.18;
      g.connect(ctx.destination);
      pair.forEach((f) => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        o.connect(g);
        o.start();
        o.stop(ctx.currentTime + 0.18);
      });
    } catch {
      // ignore
    }
  };

  const startLocalRecording = async (source: 'mic' | 'cam' | 'screen') => {
    setErrorMsg('');
    try {
      const stream =
        source === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          : source === 'cam'
            ? await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
            : await navigator.mediaDevices.getUserMedia({ audio: true });
      previewStreamRef.current = stream;
      if (camPreviewRef.current && source !== 'mic') {
        camPreviewRef.current.srcObject = stream;
      }
      recChunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const mime = source === 'mic' ? 'audio/webm' : 'video/webm';
        const blob = new Blob(recChunksRef.current, { type: mime });
        const name = `${source}-recording.webm`;
        const url = recordSessionResult({ name, mime, blob, toolId: tool.id });
        setExportUrl(url);
        setExportName(name);
        setExportBytes(blob.size);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        onSuccess({
          msg: `Saved ${name} locally (${Math.round(blob.size / 1024)} KB).`,
          inputBytes: 512,
          outputBytes: blob.size,
          fileHash: `${tool.id}-rec-${blob.size}`,
        });
      };
      rec.start();
      mediaRecRef.current = rec;
      setRecording(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Permission declined or capture device unavailable.');
    }
  };

  const stopRecording = () => {
    mediaRecRef.current?.stop();
  };

  const speakTts = () => {
    if (!('speechSynthesis' in window) || !ttsText.trim()) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(ttsText);
    u.rate = ttsRate;
    u.pitch = ttsPitch;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="visual-studio-root">
      <div className="visual-mode-bar" role="tablist" aria-label="Media studio modes">
        {(
          [
            ['editor', 'Timeline & Audio Editor'],
            ['synth', 'Tone, Noise & Metronome'],
            ['recorder', 'Recorder'],
            ['tts', 'Voice TTS'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            className={mode === id ? 'pill-btn-primary' : 'pill-btn'}
            style={{ height: 32, fontSize: '0.75rem', padding: '0 11px', flexShrink: 0 }}
            onClick={() => setMode(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'editor' && (
        <div className="visual-subtool-panel">
          {!mediaUrl ? (
            <div className="visual-empty-funnel">
              <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', maxWidth: 440 }}>
                Load any MP4, WebM, MOV, MP3, or WAV file locally to inspect waveforms, trim timelines, change speed/volume/fade, reverse audio, or capture video frames.
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                <button
                  type="button"
                  className="pill-btn-primary"
                  onClick={() => document.getElementById('forge-file-input')?.click()}
                >
                  <UploadTrayIcon size={15} /> Choose Audio or Video File
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => setSampleMediaFile(createSampleChimeWavFile())}
                >
                  Try Sample Audio (Chime)
                </button>
              </div>
            </div>
          ) : (
            <>
              {mediaFile?.type.startsWith('video/') ? (
                <video
                  ref={videoElRef}
                  src={mediaUrl}
                  controls
                  style={{
                    width: '100%',
                    maxHeight: 300,
                    borderRadius: 10,
                    background: '#000',
                    transform: `rotate(${videoRotate}deg)`,
                    filter:
                      videoGrade === 'cinema'
                        ? 'contrast(122%) saturate(112%) brightness(96%)'
                        : videoGrade === 'noir'
                          ? 'grayscale(100%) contrast(128%)'
                          : videoGrade === 'warm'
                            ? 'sepia(32%) saturate(118%) brightness(104%)'
                            : 'none',
                  }}
                />
              ) : (
                <audio src={mediaUrl} controls style={{ width: '100%' }} />
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Audio Analyzer
                </span>
                <div style={{ display: 'inline-flex', gap: 4 }}>
                  <button
                    type="button"
                    className={waveView === 'waveform' ? 'pill-btn-primary' : 'pill-btn'}
                    style={{ height: 24, fontSize: '0.69rem', padding: '0 8px' }}
                    onClick={() => setWaveView('waveform')}
                  >
                    Waveform
                  </button>
                  <button
                    type="button"
                    className={waveView === 'spectrum' ? 'pill-btn-primary' : 'pill-btn'}
                    style={{ height: 24, fontSize: '0.69rem', padding: '0 8px' }}
                    onClick={() => setWaveView('spectrum')}
                  >
                    Frequency Spectrum
                  </button>
                </div>
              </div>

              <canvas
                ref={waveformRef}
                width={640}
                height={76}
                style={{ width: '100%', height: 68, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
              />

              {mediaSummary && <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{mediaSummary}</div>}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
                <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  Trim Start ({trimStart.toFixed(1)}s)
                  <input type="range" min={0} max={Math.max(1, durationSec)} step={0.1} value={trimStart} onChange={(e) => setTrimStart(Number(e.target.value))} />
                </label>
                <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  Trim End ({trimEnd.toFixed(1)}s)
                  <input type="range" min={0.1} max={Math.max(1, durationSec)} step={0.1} value={trimEnd} onChange={(e) => setTrimEnd(Number(e.target.value))} />
                </label>
                <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  Speed ({speedRate}x)
                  <input type="range" min={0.5} max={2} step={0.05} value={speedRate} onChange={(e) => setSpeedRate(Number(e.target.value))} />
                </label>
                <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  Volume ({gainPct}%)
                  <input type="range" min={0} max={200} value={gainPct} onChange={(e) => setGainPct(Number(e.target.value))} />
                </label>
                <label style={{ fontSize: '0.73rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                  Fade In/Out ({fadeSec}s)
                  <input type="range" min={0} max={5} step={0.25} value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} />
                </label>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input type="checkbox" checked={reverseAudio} onChange={(e) => setReverseAudio(e.target.checked)} />
                  Reverse Audio
                </label>
                <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input type="checkbox" checked={monoAudio} onChange={(e) => setMonoAudio(e.target.checked)} />
                  Mono Mixdown
                </label>
                <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input type="checkbox" checked={voiceCompress} onChange={(e) => setVoiceCompress(e.target.checked)} />
                  Studio Voice Compressor
                </label>
                <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input type="checkbox" checked={stripSilence} onChange={(e) => setStripSilence(e.target.checked)} />
                  Auto-Trim Silence
                </label>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 26, fontSize: '0.71rem' }}
                  onClick={() => {
                    setEqBassDb(-2);
                    setEqPresenceDb(5);
                    setEqAirDb(4);
                    setVoiceCompress(true);
                  }}
                >
                  Podcast Voice Enhance
                </button>
                {mediaFile?.type.startsWith('video/') && (
                  <>
                    <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={() => setVideoRotate((r) => ((r + 90) % 360) as 0 | 90 | 180 | 270)}>
                      Rotate 90°
                    </button>
                    <select
                      aria-label="Video color grade"
                      value={videoGrade}
                      onChange={(e) => setVideoGrade(e.target.value as 'none' | 'cinema' | 'noir' | 'warm')}
                      style={{ padding: '4px 7px', borderRadius: 6, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.72rem' }}
                    >
                      <option value="none">Grade: Normal</option>
                      <option value="cinema">Grade: Cinema</option>
                      <option value="noir">Grade: B&amp;W Noir</option>
                      <option value="warm">Grade: Warm Film</option>
                    </select>
                    <input
                      type="text"
                      value={overlayText}
                      onChange={(e) => setOverlayText(e.target.value)}
                      placeholder="Frame caption..."
                      style={{ padding: '4px 8px', borderRadius: 6, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.74rem' }}
                    />
                    <button type="button" className="pill-btn" style={{ height: 28, fontSize: '0.72rem' }} onClick={captureVideoFrame}>
                      Capture Frame PNG
                    </button>
                  </>
                )}
              </div>

              {/* 3-Band Parametric Voice EQ */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, padding: 8, borderRadius: 8, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                <label style={{ fontSize: '0.72rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  EQ Bass 120Hz ({eqBassDb > 0 ? `+${eqBassDb}` : eqBassDb} dB)
                  <input type="range" min={-12} max={12} value={eqBassDb} onChange={(e) => setEqBassDb(Number(e.target.value))} />
                </label>
                <label style={{ fontSize: '0.72rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  EQ Presence 2.5kHz ({eqPresenceDb > 0 ? `+${eqPresenceDb}` : eqPresenceDb} dB)
                  <input type="range" min={-12} max={12} value={eqPresenceDb} onChange={(e) => setEqPresenceDb(Number(e.target.value))} />
                </label>
                <label style={{ fontSize: '0.72rem', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  EQ Air 8kHz ({eqAirDb > 0 ? `+${eqAirDb}` : eqAirDb} dB)
                  <input type="range" min={-12} max={12} value={eqAirDb} onChange={(e) => setEqAirDb(Number(e.target.value))} />
                </label>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void processAudioLocally()}>
                  {busy ? 'Rendering Audio...' : 'Render & Export Audio (.wav)'}
                </button>
                <button type="button" className="pill-btn" disabled={busy} onClick={() => void runOptionalFfmpegExport('mp3')}>
                  Export MP3 (FFmpeg WASM)
                </button>
                {mediaFile?.type.startsWith('video/') && (
                  <button type="button" className="pill-btn" disabled={busy} onClick={() => void runOptionalFfmpegExport('mp4')}>
                    Export MP4 (FFmpeg WASM)
                  </button>
                )}
              </div>
              {ffmpegStatus && (
                <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>{ffmpegStatus}</div>
              )}
            </>
          )}
        </div>
      )}

      {mode === 'synth' && (
        <div className="visual-subtool-panel">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Pitch Frequency ({freqHz} Hz)
              <input type="range" min={80} max={2000} value={freqHz} onChange={(e) => setFreqHz(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Binaural Offset ({beatHz} Hz)
              <input type="range" min={1} max={40} value={beatHz} onChange={(e) => setBeatHz(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Clip Length ({synthDurSec}s)
              <input type="range" min={1} max={15} value={synthDurSec} onChange={(e) => setSynthDurSec(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
              Metronome ({bpm} BPM)
              <input type="range" min={40} max={220} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {(['sine', 'square', 'sawtooth', 'triangle'] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={waveType === w ? 'pill-btn-primary' : 'pill-btn'}
                style={{ height: 28, fontSize: '0.72rem', textTransform: 'capitalize' }}
                onClick={() => setWaveType(w)}
              >
                {w}
              </button>
            ))}
            <button
              type="button"
              className={metroOn ? 'pill-btn-primary' : 'pill-btn'}
              style={{ height: 28, fontSize: '0.72rem', marginLeft: 'auto' }}
              onClick={() => setMetroOn((v) => !v)}
            >
              {metroOn ? `Stop Metronome (${beatPulse ? '●' : '○'})` : 'Start Metronome'}
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className="pill-btn-primary" disabled={busy} onClick={() => void generateSynthesizedWav('tone')}>
              Export Tone WAV
            </button>
            <button type="button" className="pill-btn" disabled={busy} onClick={() => void generateSynthesizedWav('sweep')}>
              Export Frequency Sweep WAV
            </button>
            <button type="button" className="pill-btn" disabled={busy} onClick={() => void generateSynthesizedWav('binaural')}>
              Export Binaural Beats WAV
            </button>
            <button type="button" className="pill-btn" disabled={busy} onClick={() => void generateSynthesizedWav('noise')}>
              Export White Noise WAV
            </button>
          </div>

          {tool.slug.includes('dtmf') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 6 }}>
              <div className="mono" style={{ fontSize: '0.76rem' }}>DTMF Dialed: {dtmfLog || 'Tap keypad'}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 52px)', gap: 6 }}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => (
                  <button key={k} type="button" className="pill-btn" style={{ justifyContent: 'center' }} onClick={() => playDtmfKey(k)}>
                    {k}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'recorder' && (
        <div className="visual-subtool-panel">
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Capture screen, camera, or voice locally via browser MediaRecorder (0 bytes leave your machine).
          </div>
          <video ref={camPreviewRef} autoPlay muted playsInline style={{ width: '100%', maxHeight: 220, borderRadius: 10, background: '#111', display: recording ? 'block' : 'none' }} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {!recording ? (
              <>
                <button type="button" className="pill-btn-primary" onClick={() => void startLocalRecording('mic')}>Record Microphone</button>
                <button type="button" className="pill-btn" onClick={() => void startLocalRecording('cam')}>Record Webcam</button>
                <button type="button" className="pill-btn" onClick={() => void startLocalRecording('screen')}>Record Screen</button>
              </>
            ) : (
              <button type="button" className="pill-btn-primary" onClick={stopRecording}>Stop &amp; Save Recording</button>
            )}
          </div>
        </div>
      )}

      {mode === 'tts' && (
        <div className="visual-subtool-panel">
          <textarea
            rows={4}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            style={{ width: '100%', padding: 10, borderRadius: 9, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', fontSize: '0.82rem' }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Speed ({ttsRate}x)
              <input type="range" min={0.6} max={1.8} step={0.1} value={ttsRate} onChange={(e) => setTtsRate(Number(e.target.value))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Pitch ({ttsPitch})
              <input type="range" min={0.5} max={1.6} step={0.1} value={ttsPitch} onChange={(e) => setTtsPitch(Number(e.target.value))} />
            </label>
            <button type="button" className="pill-btn-primary" onClick={speakTts}>
              {speaking ? 'Speaking...' : 'Speak Locally'}
            </button>
            {speaking && (
              <button type="button" className="pill-btn" onClick={() => { window.speechSynthesis?.cancel(); setSpeaking(false); }}>
                Stop
              </button>
            )}
          </div>
        </div>
      )}

      {exportUrl && (
        <a href={exportUrl} download={exportName} className="pill-btn" style={{ alignSelf: 'flex-start', borderColor: 'var(--success-border)', color: 'var(--success)', textDecoration: 'none' }}>
          Download {exportName} ({Math.round(exportBytes / 1024)} KB)
        </a>
      )}
      {errorMsg && <div style={{ fontSize: '0.76rem', color: 'var(--danger)' }}>{errorMsg}</div>}
    </div>
  );
};
