import Dexie, { type Table } from 'dexie';
import {
  encodeVibeShareHash,
  type VibeDashboardPlan,
} from '@/ai/vibe-planner';
import { resolvePipelineBridges } from '@/ai/tool-ports';

export interface SavedVibeDashboardRecord {
  id: string;
  title: string;
  prompt: string;
  stepsJson: string;
  shareHash: string;
  createdAt: number;
  updatedAt: number;
}

class NewYearVaultDB extends Dexie {
  saved_recipes!: Table<SavedVibeDashboardRecord, string>;

  constructor() {
    super('newyear_date_vault_v1');
    this.version(1).stores({
      saved_recipes: 'id, title, updatedAt, createdAt',
    });
  }
}

export const newYearVaultDb = new NewYearVaultDB();

const LS_FALLBACK_KEY = 'newyear_date_saved_dashboards_v1';

function readLsFallback(): SavedVibeDashboardRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLsFallback(rows: SavedVibeDashboardRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(rows));
  } catch {
    // ignore quota errors
  }
}

export async function listSavedVibeDashboards(): Promise<SavedVibeDashboardRecord[]> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const rows = await newYearVaultDb.saved_recipes.orderBy('updatedAt').reverse().toArray();
      if (rows.length > 0) return rows;
    } catch {
      // fall back to localStorage mirror if IndexedDB is blocked in private mode
    }
  }
  return readLsFallback().sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveVibeDashboardToVault(
  plan: VibeDashboardPlan,
): Promise<SavedVibeDashboardRecord[]> {
  const now = Date.now();
  const shareHash = encodeVibeShareHash({
    title: plan.title,
    prompt: plan.prompt,
    steps: plan.steps,
  });

  const record: SavedVibeDashboardRecord = {
    id: plan.id,
    title: plan.title.trim() || 'Custom Vibe Workflow',
    prompt: plan.prompt,
    stepsJson: JSON.stringify(
      plan.steps.map((s) => ({
        toolId: s.toolId,
        label: s.label,
        params: s.params,
      })),
    ),
    shareHash,
    createdAt: plan.createdAt || now,
    updatedAt: now,
  };

  if (typeof indexedDB !== 'undefined') {
    try {
      await newYearVaultDb.saved_recipes.put(record);
    } catch {
      // fallback handled below
    }
  }

  const nextLs = [record, ...readLsFallback().filter((r) => r.id !== record.id)].slice(0, 50);
  writeLsFallback(nextLs);
  return await listSavedVibeDashboards();
}

export async function deleteSavedVibeDashboard(id: string): Promise<SavedVibeDashboardRecord[]> {
  if (typeof indexedDB !== 'undefined') {
    try {
      await newYearVaultDb.saved_recipes.delete(id);
    } catch {
      // ignore
    }
  }
  writeLsFallback(readLsFallback().filter((r) => r.id !== id));
  return await listSavedVibeDashboards();
}

export function hydratePlanFromRecord(rec: SavedVibeDashboardRecord): VibeDashboardPlan {
  let rawSteps: Array<{ toolId: string; label?: string; params?: Record<string, unknown> }> = [];
  try {
    const parsed = JSON.parse(rec.stepsJson);
    if (Array.isArray(parsed)) rawSteps = parsed;
  } catch {
    rawSteps = [];
  }
  const steps = resolvePipelineBridges(rawSteps);
  return {
    id: rec.id,
    title: rec.title,
    prompt: rec.prompt,
    steps,
    engineMode: 'deterministic-cpu',
    latencyMs: 1,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}
