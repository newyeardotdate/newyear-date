import type { ComputeRequest, ComputeResult } from '@/workers/compute.worker';

let activeWorker: Worker | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
const IDLE_TERMINATE_MS = 60_000;

function resetIdleTimer() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    terminateComputeWorker();
  }, IDLE_TERMINATE_MS);
}

export function terminateComputeWorker(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
}

function getOrCreateWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!activeWorker) {
    try {
      activeWorker = new Worker(new URL('./compute.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      return null;
    }
  }
  resetIdleTimer();
  return activeWorker;
}

/**
 * Runs a binary file transformation in an isolated Web Worker using zero-copy
 * Transferable ArrayBuffer ownership, dynamically importing fallback only when needed.
 */
export async function runInComputeWorker(
  toolId: string,
  files: File[],
  params: Record<string, string | number | boolean>,
  signal?: AbortSignal,
): Promise<ComputeResult> {
  const id = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const workerFiles = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      mime: f.type || 'application/octet-stream',
      buffer: await f.arrayBuffer(),
    })),
  );

  const req: ComputeRequest = { id, toolId, files: workerFiles, params };
  const worker = getOrCreateWorker();

  if (!worker) {
    const { executeComputeTask } = await import('./compute.worker');
    return executeComputeTask(req);
  }

  return new Promise<ComputeResult>((resolve) => {
    const cleanup = () => {
      worker.removeEventListener('message', onMsg);
      worker.removeEventListener('error', onErr);
      signal?.removeEventListener('abort', onAbort);
    };

    const onMsg = (ev: MessageEvent<ComputeResult>) => {
      if (ev.data?.id !== id) return;
      cleanup();
      resetIdleTimer();
      resolve(ev.data);
    };

    const onErr = async () => {
      cleanup();
      terminateComputeWorker();
      const freshBuffers = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          mime: f.type || 'application/octet-stream',
          buffer: await f.arrayBuffer(),
        })),
      );
      const { executeComputeTask } = await import('./compute.worker');
      resolve(await executeComputeTask({ id, toolId, files: freshBuffers, params }));
    };

    const onAbort = () => {
      cleanup();
      terminateComputeWorker();
      resolve({ id, ok: false, error: 'Cancelled by user.' });
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }

    worker.addEventListener('message', onMsg);
    worker.addEventListener('error', onErr);
    signal?.addEventListener('abort', onAbort, { once: true });

    const transfers: Transferable[] = workerFiles.map((f) => f.buffer);
    worker.postMessage(req, transfers);
  });
}
