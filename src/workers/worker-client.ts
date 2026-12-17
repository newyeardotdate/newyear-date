import type { ComputeRequest, ComputeResult } from '@/workers/compute.worker';

interface RackWorkerLane {
  id: number;
  worker: Worker;
  activeCount: number;
  completedCount: number;
  lastJobMs: number;
}

export interface CpuRackSnapshot {
  logicalCores: number;
  configuredLanes: number;
  activeLanes: number;
  activeJobs: number;
  completedJobs: number;
  lastJobDurationMs: number;
  totalBytesProcessed: number;
  crossOriginIsolated: boolean;
}

const lanes: RackWorkerLane[] = [];
let idleTimer: ReturnType<typeof setTimeout> | null = null;
const IDLE_TERMINATE_MS = 90_000;
let nextLaneIndex = 0;
let totalCompletedJobs = 0;
let lastJobDurationMs = 0;
let totalBytesProcessed = 0;

function getTargetLaneCount(): number {
  const cores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  return Math.max(2, Math.min(cores - 1, 4));
}

function resetIdleTimer() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    const busy = lanes.some((l) => l.activeCount > 0);
    if (!busy) terminateComputeWorker();
    else resetIdleTimer();
  }, IDLE_TERMINATE_MS);
}

/** Terminates all pooled CPU Rack compute workers cleanly. */
export function terminateComputeWorker(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  while (lanes.length > 0) {
    const lane = lanes.pop();
    lane?.worker.terminate();
  }
}

/** Returns live telemetry for the multi-worker CPU Rack. */
export function getCpuRackSnapshot(): CpuRackSnapshot {
  const logicalCores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4;
  const activeJobs = lanes.reduce((sum, l) => sum + l.activeCount, 0);
  return {
    logicalCores,
    configuredLanes: getTargetLaneCount(),
    activeLanes: lanes.length,
    activeJobs,
    completedJobs: totalCompletedJobs,
    lastJobDurationMs,
    totalBytesProcessed,
    crossOriginIsolated: typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated),
  };
}

function acquireRackLane(): RackWorkerLane | null {
  if (typeof Worker === 'undefined') return null;
  const maxLanes = getTargetLaneCount();

  // Reuse an idle lane if available
  const idleLane = lanes.find((l) => l.activeCount === 0);
  if (idleLane) {
    resetIdleTimer();
    return idleLane;
  }

  // Spawn another parallel worker lane up to hardware limit
  if (lanes.length < maxLanes) {
    try {
      const worker = new Worker(new URL('./compute.worker.ts', import.meta.url), {
        type: 'module',
      });
      const lane: RackWorkerLane = {
        id: lanes.length,
        worker,
        activeCount: 0,
        completedCount: 0,
        lastJobMs: 0,
      };
      lanes.push(lane);
      resetIdleTimer();
      return lane;
    } catch {
      if (lanes.length === 0) return null;
    }
  }

  // Round-robin dispatch across active lanes
  const chosen = lanes[nextLaneIndex % lanes.length];
  nextLaneIndex = (nextLaneIndex + 1) % lanes.length;
  resetIdleTimer();
  return chosen;
}

/**
 * Dispatches binary file transforms across an adaptive CPU Rack of Web Workers using
 * zero-copy Transferable ArrayBuffer ownership, falling back cleanly if Workers are blocked.
 */
export async function runInComputeWorker(
  toolId: string,
  files: File[],
  params: Record<string, string | number | boolean>,
  signal?: AbortSignal,
): Promise<ComputeResult> {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const inBytes = files.reduce((sum, f) => sum + f.size, 0);

  const workerFiles = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      mime: f.type || 'application/octet-stream',
      buffer: await f.arrayBuffer(),
    })),
  );

  const req: ComputeRequest = { id, toolId, files: workerFiles, params };
  const lane = acquireRackLane();

  if (!lane) {
    const { executeComputeTask } = await import('./compute.worker');
    const res = await executeComputeTask(req);
    lastJobDurationMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
    totalCompletedJobs += 1;
    totalBytesProcessed += inBytes;
    return res;
  }

  lane.activeCount += 1;

  return new Promise<ComputeResult>((resolve) => {
    const cleanup = () => {
      lane.worker.removeEventListener('message', onMsg);
      lane.worker.removeEventListener('error', onErr);
      signal?.removeEventListener('abort', onAbort);
    };

    const finishSuccess = (result: ComputeResult) => {
      cleanup();
      lane.activeCount = Math.max(0, lane.activeCount - 1);
      lane.completedCount += 1;
      const elapsed = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
      lane.lastJobMs = elapsed;
      lastJobDurationMs = elapsed;
      totalCompletedJobs += 1;
      totalBytesProcessed += inBytes;
      resetIdleTimer();
      resolve(result);
    };

    const onMsg = (ev: MessageEvent<ComputeResult>) => {
      if (ev.data?.id !== id) return;
      finishSuccess(ev.data);
    };

    const onErr = async () => {
      cleanup();
      lane.activeCount = Math.max(0, lane.activeCount - 1);
      const idx = lanes.indexOf(lane);
      if (idx !== -1) {
        lanes.splice(idx, 1);
      }
      try {
        lane.worker.terminate();
      } catch {
        // ignore
      }
      const freshBuffers = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          mime: f.type || 'application/octet-stream',
          buffer: await f.arrayBuffer(),
        })),
      );
      const { executeComputeTask } = await import('./compute.worker');
      const res = await executeComputeTask({ id, toolId, files: freshBuffers, params });
      totalCompletedJobs += 1;
      totalBytesProcessed += inBytes;
      resolve(res);
    };

    const onAbort = () => {
      cleanup();
      lane.activeCount = Math.max(0, lane.activeCount - 1);
      const idx = lanes.indexOf(lane);
      if (idx !== -1) {
        lanes.splice(idx, 1);
      }
      try {
        lane.worker.terminate();
      } catch {
        // ignore
      }
      resolve({ id, ok: false, error: 'Cancelled by user.' });
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }

    lane.worker.addEventListener('message', onMsg);
    lane.worker.addEventListener('error', onErr);
    signal?.addEventListener('abort', onAbort, { once: true });

    const transfers: Transferable[] = workerFiles.map((f) => f.buffer);
    lane.worker.postMessage(req, transfers);
  });
}
