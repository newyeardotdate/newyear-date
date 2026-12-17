import Dexie, { type Table } from 'dexie';
import { stripUnsafeKeys } from '../utils/sanitize';

export interface WorkspaceProfileRecord {
  id: 'default';
  xp: number;
  level: number;
  totalBytesKeptPrivate: number;
  estimatedMinutesSaved: number;
  streakDays: number;
  freezeShieldsRemaining: number;
  lastFreezeResetWeek: string | null;
  lastActiveDate: string | null;
  discoveredTools: string[];
  unlockedBadges: string[];
  unlockedThemes: string[];
  exifScrubCount: number;
  dataBytesProcessed: number;
  pipelinesSharedCount: number;
  completedQuestIdsByDate: Record<string, string[]>;
}

export interface CustomRecipeRecord {
  id: string;
  name: string;
  slug: string;
  stepsJson: string;
  createdAt: number;
}

export interface ToolRunHistoryRecord {
  id?: number;
  toolId: string;
  inputBytes: number;
  outputBytes: number;
  fileHash: string;
  xpAwarded: number;
  timestamp: number;
}

export interface DailyQuestDef {
  id: string;
  title: string;
  hint: string;
  xpBonus: number;
  match: (ctx: { toolId: string; category: string; isPipeline: boolean; outputBytes: number }) => boolean;
}

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
}

export const BADGE_CATALOG: BadgeDef[] = [
  { id: 'first-spark', name: 'First Local Run', description: 'Complete your first verified zero-upload task' },
  { id: 'exif-ninja', name: 'EXIF Ninja', description: 'Scrub or optimize 10 images locally' },
  { id: 'zero-server-hero', name: 'Zero-Server Hero', description: 'Keep 1 GB+ of files off cloud servers' },
  { id: 'sheet-tamer', name: 'Sheet Tamer', description: 'Process 50 MB+ of CSV/JSON/data locally' },
  { id: 'pipeline-architect', name: 'Pipeline Architect', description: 'Share or run 5 multi-step workflows' },
];

export const DAILY_QUEST_POOL: DailyQuestDef[] = [
  {
    id: 'q-pdf',
    title: 'Process any PDF document',
    hint: 'Merge, split, rotate, inspect, or create a PDF',
    xpBonus: 30,
    match: ({ category, toolId }) => category === 'pdf' || toolId.includes('pdf'),
  },
  {
    id: 'q-image',
    title: 'Optimize or scrub a photo',
    hint: 'Convert, resize, crop, or strip EXIF metadata',
    xpBonus: 30,
    match: ({ category, toolId }) => category === 'images' || toolId.includes('image') || toolId.includes('exif'),
  },
  {
    id: 'q-pipeline',
    title: 'Run a multi-step Pipeline',
    hint: 'Chain 2+ steps in the Pipeline tab',
    xpBonus: 40,
    match: ({ isPipeline }) => isPipeline,
  },
  {
    id: 'q-dev',
    title: 'Format or inspect code/tokens',
    hint: 'Run JSON, YAML, JWT, Regex, or Hash tools',
    xpBonus: 30,
    match: ({ category }) => category === 'developer' || category === 'data',
  },
  {
    id: 'q-privacy',
    title: 'Lock or hash a private file',
    hint: 'Encrypt with AES-256 or compute SHA-256 checksums',
    xpBonus: 35,
    match: ({ category, toolId }) => category === 'security' || toolId.includes('encrypt') || toolId.includes('hash'),
  },
];

class ForgeProgressionDB extends Dexie {
  profile!: Table<WorkspaceProfileRecord, string>;
  recipes!: Table<CustomRecipeRecord, string>;
  history!: Table<ToolRunHistoryRecord, number>;

  constructor() {
    super('forge_workspace_db');
    this.version(2).stores({
      profile: 'id',
      recipes: 'id, slug, createdAt',
      history: '++id, toolId, fileHash, timestamp',
    });
  }
}

export const progressionDb = new ForgeProgressionDB();

export const DEFAULT_PROFILE: WorkspaceProfileRecord = {
  id: 'default',
  xp: 0,
  level: 1,
  totalBytesKeptPrivate: 0,
  estimatedMinutesSaved: 0,
  streakDays: 0,
  freezeShieldsRemaining: 2,
  lastFreezeResetWeek: null,
  lastActiveDate: null,
  discoveredTools: [],
  unlockedBadges: [],
  unlockedThemes: ['oled-dark', 'eink-daylight', 'terminal-amber'],
  exifScrubCount: 0,
  dataBytesProcessed: 0,
  pipelinesSharedCount: 0,
  completedQuestIdsByDate: {},
};

// Quadratic level curve (Lv. 1..20): Lv 2 = 30 XP, Lv 3 = 90 XP, Lv 5 = 300 XP, Lv 10 = 1350 XP
export function xpForLevel(level: number): number {
  const lv = Math.max(1, Math.min(20, level));
  return 15 * lv * (lv - 1);
}

export function levelFromXp(xp: number): number {
  let lv = 1;
  while (lv < 20 && xp >= xpForLevel(lv + 1)) {
    lv += 1;
  }
  return lv;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function daysBetweenDateKeys(prevKey: string, nextKey: string): number {
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const [ny, nm, nd] = nextKey.split('-').map(Number);
  const t1 = Date.UTC(py, pm - 1, pd);
  const t2 = Date.UTC(ny, nm - 1, nd);
  return Math.round((t2 - t1) / 86400000);
}

/** Deterministic 3 daily micro-quests seeded by local YYYY-MM-DD (Blueprint Point 41) */
export function getDailyQuestsForDate(dateKey = getLocalDateKey()): DailyQuestDef[] {
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = (seed * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const pool = [...DAILY_QUEST_POOL];
  const chosen: DailyQuestDef[] = [];
  while (chosen.length < 3 && pool.length > 0) {
    const idx = seed % pool.length;
    chosen.push(pool.splice(idx, 1)[0]);
    seed = (seed * 1664525 + 1013904223) >>> 0;
  }
  return chosen;
}

export function updateStreakWithFreezeShields(
  profile: WorkspaceProfileRecord,
  todayKey = getLocalDateKey(),
  weekKey = getIsoWeekKey(),
): WorkspaceProfileRecord {
  let shields = profile.freezeShieldsRemaining;
  let lastWeek = profile.lastFreezeResetWeek;
  if (lastWeek !== weekKey) {
    shields = 2;
    lastWeek = weekKey;
  }

  let streak = profile.streakDays;
  const prev = profile.lastActiveDate;
  if (!prev) {
    streak = 1;
  } else if (prev !== todayKey) {
    const gap = daysBetweenDateKeys(prev, todayKey);
    if (gap === 1) {
      streak += 1;
    } else if (gap > 1) {
      const missedDays = gap - 1;
      if (shields >= missedDays) {
        shields -= missedDays;
        streak += 1;
      } else {
        streak = 1;
      }
    }
  }

  return {
    ...profile,
    streakDays: streak,
    freezeShieldsRemaining: shields,
    lastFreezeResetWeek: lastWeek,
    lastActiveDate: todayKey,
  };
}

// Output-Verified XP Guard cooldown map (3-second cooldown per identical tool+hash)
const recentXpCooldown = new Map<string, number>();

export interface CompletionRewardEvent {
  profile: WorkspaceProfileRecord;
  xpAwarded: number;
  leveledUpTo: number | null;
  newBadges: BadgeDef[];
  completedQuests: DailyQuestDef[];
  guardBlocked: boolean;
}

export async function getOrInitProfile(): Promise<WorkspaceProfileRecord> {
  if (typeof indexedDB === 'undefined') return DEFAULT_PROFILE;
  try {
    const existing = await progressionDb.profile.get('default');
    if (existing) return { ...DEFAULT_PROFILE, ...existing };
    await progressionDb.profile.put(DEFAULT_PROFILE);
    return DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function computeCompletionUpdate(
  current: WorkspaceProfileRecord,
  input: {
    toolId: string;
    category: string;
    inputBytes: number;
    outputBytes: number;
    fileHash: string;
    estimatedMinutesSaved: number;
    isPipeline?: boolean;
    nowMs?: number;
    todayKey?: string;
    weekKey?: string;
  },
): CompletionRewardEvent {
  const now = input.nowMs ?? Date.now();
  const todayKey = input.todayKey ?? getLocalDateKey(new Date(now));
  const weekKey = input.weekKey ?? getIsoWeekKey(new Date(now));

  // Output-Verified XP Guard (Blueprint Point 45): output > 0 and 3s cooldown per identical hash
  if (input.outputBytes <= 0) {
    return {
      profile: current,
      xpAwarded: 0,
      leveledUpTo: null,
      newBadges: [],
      completedQuests: [],
      guardBlocked: true,
    };
  }

  const guardKey = `${input.toolId}:${input.fileHash}`;
  const lastAt = recentXpCooldown.get(guardKey) ?? 0;
  if (now - lastAt < 3000) {
    return {
      profile: current,
      xpAwarded: 0,
      leveledUpTo: null,
      newBadges: [],
      completedQuests: [],
      guardBlocked: true,
    };
  }
  recentXpCooldown.set(guardKey, now);

  let next = updateStreakWithFreezeShields(current, todayKey, weekKey);
  const isFirstDiscovery = !next.discoveredTools.includes(input.toolId);
  const baseXp = input.isPipeline ? 50 : 15;
  const discoveryXp = isFirstDiscovery ? 25 : 0;

  // Daily Quests evaluation
  const todaysQuests = getDailyQuestsForDate(todayKey);
  const alreadyCompleted = new Set(next.completedQuestIdsByDate[todayKey] ?? []);
  const newlyCompletedQuests: DailyQuestDef[] = [];
  let questXp = 0;

  for (const q of todaysQuests) {
    if (!alreadyCompleted.has(q.id) && q.match({
      toolId: input.toolId,
      category: input.category,
      isPipeline: Boolean(input.isPipeline),
      outputBytes: input.outputBytes,
    })) {
      alreadyCompleted.add(q.id);
      newlyCompletedQuests.push(q);
      questXp += q.xpBonus;
    }
  }

  const totalXpAwarded = baseXp + discoveryXp + questXp;
  const nextXp = next.xp + totalXpAwarded;
  const prevLevel = next.level;
  const nextLevel = levelFromXp(nextXp);

  const nextBytesPrivate = next.totalBytesKeptPrivate + Math.max(input.inputBytes, input.outputBytes);
  const nextExifCount =
    next.exifScrubCount +
    (input.category === 'images' || input.toolId.includes('exif') || input.toolId.includes('remove-metadata') ? 1 : 0);
  const nextDataBytes =
    next.dataBytesProcessed + (input.category === 'data' ? Math.max(input.inputBytes, input.outputBytes) : 0);
  const nextPipelines = next.pipelinesSharedCount + (input.isPipeline ? 1 : 0);

  // Badge checks (Blueprint Point 42)
  const unlocked = new Set(next.unlockedBadges);
  const newBadges: BadgeDef[] = [];
  const grantBadge = (id: string) => {
    if (!unlocked.has(id)) {
      unlocked.add(id);
      const def = BADGE_CATALOG.find((b) => b.id === id);
      if (def) newBadges.push(def);
    }
  };

  grantBadge('first-spark');
  if (nextExifCount >= 10) grantBadge('exif-ninja');
  if (nextBytesPrivate >= 1024 * 1024 * 1024) grantBadge('zero-server-hero');
  if (nextDataBytes >= 50 * 1024 * 1024) grantBadge('sheet-tamer');
  if (nextPipelines >= 5) grantBadge('pipeline-architect');

  next = {
    ...next,
    xp: nextXp,
    level: nextLevel,
    totalBytesKeptPrivate: nextBytesPrivate,
    estimatedMinutesSaved: next.estimatedMinutesSaved + Math.max(1, input.estimatedMinutesSaved),
    discoveredTools: isFirstDiscovery ? [...next.discoveredTools, input.toolId] : next.discoveredTools,
    unlockedBadges: Array.from(unlocked),
    exifScrubCount: nextExifCount,
    dataBytesProcessed: nextDataBytes,
    pipelinesSharedCount: nextPipelines,
    completedQuestIdsByDate: {
      ...next.completedQuestIdsByDate,
      [todayKey]: Array.from(alreadyCompleted),
    },
  };

  return {
    profile: next,
    xpAwarded: totalXpAwarded,
    leveledUpTo: nextLevel > prevLevel ? nextLevel : null,
    newBadges,
    completedQuests: newlyCompletedQuests,
    guardBlocked: false,
  };
}

export async function recordVerifiedToolCompletion(input: {
  toolId: string;
  category: string;
  inputBytes: number;
  outputBytes: number;
  fileHash: string;
  estimatedMinutesSaved: number;
  isPipeline?: boolean;
}): Promise<CompletionRewardEvent> {
  const current = await getOrInitProfile();
  const result = computeCompletionUpdate(current, input);
  if (result.guardBlocked) return result;

  if (typeof indexedDB !== 'undefined') {
    try {
      await progressionDb.profile.put(result.profile);
      await progressionDb.history.add({
        toolId: input.toolId,
        inputBytes: input.inputBytes,
        outputBytes: input.outputBytes,
        fileHash: input.fileHash,
        xpAwarded: result.xpAwarded,
        timestamp: Date.now(),
      });
    } catch {
      // ignore IndexedDB failures in private mode
    }
  }
  return result;
}

export async function incrementSharedPipelineBadge(): Promise<WorkspaceProfileRecord> {
  const current = await getOrInitProfile();
  const nextCount = current.pipelinesSharedCount + 1;
  const unlocked = new Set(current.unlockedBadges);
  if (nextCount >= 5) unlocked.add('pipeline-architect');
  const next: WorkspaceProfileRecord = {
    ...current,
    pipelinesSharedCount: nextCount,
    unlockedBadges: Array.from(unlocked),
  };
  if (typeof indexedDB !== 'undefined') {
    try {
      await progressionDb.profile.put(next);
    } catch {
      // ignore
    }
  }
  return next;
}

// Portable HMAC-SHA256 Signed JSON Save Key Backup (Blueprint Point 44)
const SAVE_KEY_SECRET = 'forge-local-atelier-savekey-v1';

async function computeHmacHex(payloadJson: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SAVE_KEY_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadJson));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface SignedSaveKeyBackup {
  version: 1;
  exportedAt: string;
  payload: {
    profile: WorkspaceProfileRecord;
    favorites: string[];
  };
  hmacSha256: string;
}

export async function exportSignedSaveKey(favorites: string[]): Promise<SignedSaveKeyBackup> {
  const profile = await getOrInitProfile();
  const payload = { profile, favorites };
  const hmacSha256 = await computeHmacHex(JSON.stringify(payload));
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    payload,
    hmacSha256,
  };
}

export async function importSignedSaveKey(
  rawJson: string,
): Promise<{ profile: WorkspaceProfileRecord; favorites: string[] }> {
  if (!rawJson || rawJson.length > 512_000) {
    throw new Error('Save Key payload exceeds safe client limit.');
  }
  const parsed = stripUnsafeKeys(JSON.parse(rawJson)) as SignedSaveKeyBackup;
  if (!parsed || parsed.version !== 1 || !parsed.payload || !parsed.hmacSha256) {
    throw new Error('Invalid FORGE Save Key format.');
  }
  const expected = await computeHmacHex(JSON.stringify(parsed.payload));
  if (expected !== parsed.hmacSha256) {
    throw new Error('Save Key signature mismatch (file was modified or corrupted).');
  }
  const rawProf = stripUnsafeKeys(parsed.payload.profile || ({} as WorkspaceProfileRecord));
  const safeProfile: WorkspaceProfileRecord = {
    ...DEFAULT_PROFILE,
    ...rawProf,
    id: 'default',
    xp: typeof rawProf.xp === 'number' && Number.isFinite(rawProf.xp) ? Math.max(0, rawProf.xp) : 0,
    level: typeof rawProf.level === 'number' && Number.isFinite(rawProf.level) ? Math.max(1, rawProf.level) : 1,
  };
  if (typeof indexedDB !== 'undefined') {
    try {
      await progressionDb.profile.put(safeProfile);
    } catch {
      // ignore
    }
  }
  return {
    profile: safeProfile,
    favorites: Array.isArray(parsed.payload.favorites)
      ? parsed.payload.favorites.filter((f): f is string => typeof f === 'string' && f.length > 0 && f.length <= 80).slice(0, 200)
      : [],
  };
}
