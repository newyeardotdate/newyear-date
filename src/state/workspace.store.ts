import { create } from 'zustand';
import { sniffFileMagicBytes, type MagicSniffResult } from '@/engines/magic-bytes';
import type { CategoryId, ToolSubGroup } from '@/registry/tools.manifest';
import { getToolById, getToolsForDetectedKind } from '@/registry/tools.manifest';
import type { VibeDashboardPlan } from '@/ai/vibe-planner';
import {
  DEFAULT_PROFILE,
  recordVerifiedToolCompletion,
  type WorkspaceProfileRecord,
} from '@/state/progression.db';
import {
  deleteSavedVibeDashboard,
  listSavedVibeDashboards,
  saveVibeDashboardToVault,
  type SavedVibeDashboardRecord,
} from '@/state/vibe.db';
import type { HardwareCapabilities } from '@/utils/hardware-probe';
import type { AuditedNetworkEntry } from '@/utils/network-audit';

export type WorkspaceTheme = 'frost-light' | 'slate-dark';
export type DrawerType = 'none' | 'pipeline' | 'ai' | 'rewards';
export type StudioView = 'studio' | 'vibe' | 'tools' | 'folders' | 'favorites' | 'recent';
export type DashboardSectionId =
  | 'vibe_prompt'
  | 'hero_features'
  | 'dropzone'
  | 'popular_moves'
  | 'starter_packs';

export interface DashboardLayoutPrefs {
  sectionOrder: DashboardSectionId[];
  hiddenSections: DashboardSectionId[];
}

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutPrefs = {
  sectionOrder: ['vibe_prompt', 'dropzone', 'popular_moves', 'starter_packs', 'hero_features'],
  hiddenSections: [],
};

const DASHBOARD_PREFS_KEY = 'newyear_dashboard_prefs_v1';

function readDashboardPrefs(): DashboardLayoutPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_DASHBOARD_LAYOUT;
  try {
    const raw = localStorage.getItem(DASHBOARD_PREFS_KEY);
    if (!raw) return DEFAULT_DASHBOARD_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<DashboardLayoutPrefs>;
    const validIds = new Set<DashboardSectionId>(DEFAULT_DASHBOARD_LAYOUT.sectionOrder);
    const order = Array.isArray(parsed.sectionOrder)
      ? parsed.sectionOrder.filter((id): id is DashboardSectionId => validIds.has(id as DashboardSectionId))
      : [];
    for (const reqId of DEFAULT_DASHBOARD_LAYOUT.sectionOrder) {
      if (!order.includes(reqId)) order.push(reqId);
    }
    const hidden = Array.isArray(parsed.hiddenSections)
      ? parsed.hiddenSections.filter((id): id is DashboardSectionId => validIds.has(id as DashboardSectionId))
      : [];
    return { sectionOrder: order, hiddenSections: hidden };
  } catch {
    return DEFAULT_DASHBOARD_LAYOUT;
  }
}

function writeDashboardPrefs(prefs: DashboardLayoutPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DASHBOARD_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export interface WorkspaceFolder {
  id: string;
  name: string;
  description: string;
  toolIds: string[];
  createdAt: number;
}

export interface WorkspaceInputItem {
  id: string;
  name: string;
  source: 'file' | 'paste';
  file?: File;
  rawText?: string;
  objectUrl?: string;
  sniff: MagicSniffResult;
  status: 'ready' | 'processing' | 'done' | 'error';
  progress: number;
  errorMessage?: string;
}

export interface SessionResultItem {
  id: string;
  name: string;
  mime: string;
  size: number;
  blob: Blob;
  blobUrl: string;
  toolId: string;
  createdAt: number;
}

export interface PipelineStepItem {
  uid: string;
  toolId: string;
  enabled: boolean;
  params: Record<string, string | number | boolean>;
}

export interface NetworkTelemetryState {
  outboundBytes: number;
  externalRequests: number;
  verifiedZeroUpload: boolean;
  recentEntries: AuditedNetworkEntry[];
}

export interface StudioToast {
  id: string;
  title: string;
  detail?: string;
}

const DEFAULT_FOLDERS: WorkspaceFolder[] = [
  {
    id: 'folder-daily-pdf',
    name: 'Daily PDFs',
    description: 'Merge, shrink, sign, and protect everyday PDF documents.',
    toolIds: ['pdf-merge', 'pdf-compress', 'pdf-sign', 'pdf-redact', 'images-to-pdf'],
    createdAt: 1700000000000,
  },
  {
    id: 'folder-photo-social',
    name: 'Photos & Social',
    description: 'Convert iPhone photos, remove GPS info, and crop for posts.',
    toolIds: ['heic-to-jpg', 'image-compress', 'remove-metadata', 'webgpu-bg-remover', 'instagram-post-image'],
    createdAt: 1700000001000,
  },
  {
    id: 'folder-dev-data',
    name: 'Dev & Spreadsheets',
    description: 'Format JSON, inspect tokens, clean CSVs, and build QR codes.',
    toolIds: ['json-formatter', 'jwt-decoder', 'csv-studio', 'regex-tester', 'qr-generator'],
    createdAt: 1700000002000,
  },
];

function readStoredIds(key: string): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredIds(key: string, ids: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function readStoredFolders(): WorkspaceFolder[] {
  if (typeof localStorage === 'undefined') return DEFAULT_FOLDERS;
  try {
    const raw = localStorage.getItem('forge_folders');
    if (!raw) return DEFAULT_FOLDERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_FOLDERS;
  } catch {
    return DEFAULT_FOLDERS;
  }
}

function writeStoredFolders(folders: WorkspaceFolder[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem('forge_folders', JSON.stringify(folders));
  } catch {
    // ignore
  }
}

interface WorkspaceState {
  items: WorkspaceInputItem[];
  sessionResults: SessionResultItem[];
  selectedIntent: CategoryId | null;
  activeSubGroup: ToolSubGroup | 'all';
  selectedToolId: string | null;
  didLeaveInitialTool: boolean;
  toolParams: Record<string, string | number | boolean>;
  prefillInputText: string | null;
  pipelineSteps: PipelineStepItem[];
  activeVibeDashboard: VibeDashboardPlan | null;
  savedDashboards: SavedVibeDashboardRecord[];
  dashboardPrefs: DashboardLayoutPrefs;
  activeDrawer: DrawerType;
  lastPanelTab: Exclude<DrawerType, 'none'>;
  activeStudioView: StudioView;
  activeFolderId: string | null;
  folders: WorkspaceFolder[];
  railExpanded: boolean;
  commandPaletteOpen: boolean;
  tourOpen: boolean;
  theme: WorkspaceTheme;
  hardware: HardwareCapabilities | null;
  favoriteIds: string[];
  recentToolIds: string[];
  telemetry: NetworkTelemetryState;
  profile: WorkspaceProfileRecord;
  toasts: StudioToast[];
  privacyStats: {
    bytesKeptPrivate: number;
    minutesSaved: number;
    xp: number;
    level: number;
    streakDays: number;
  };
  announcement: string;

  hydrateLocalPrefs: () => void;
  setProfileRecord: (profile: WorkspaceProfileRecord) => void;
  pushToast: (title: string, detail?: string) => void;
  dismissToast: (id: string) => void;
  recordSessionResult: (entry: { name: string; mime: string; blob: Blob; toolId: string }) => string;
  reuseSessionResult: (resultId: string) => Promise<void>;
  awardVerifiedCompletion: (input: {
    toolId: string;
    inputBytes: number;
    outputBytes: number;
    fileHash: string;
    isPipeline?: boolean;
  }) => Promise<void>;
  addInputItems: (newItems: WorkspaceInputItem[]) => void;
  clearWorkspace: () => void;
  goHome: () => void;
  removeItem: (id: string) => void;
  setSelectedIntent: (intent: CategoryId | null) => void;
  setActiveSubGroup: (subGroup: ToolSubGroup | 'all') => void;
  setActiveStudioView: (view: StudioView) => void;
  setActiveFolderId: (folderId: string | null) => void;
  createFolder: (name: string, description?: string) => string;
  deleteFolder: (folderId: string) => void;
  toggleToolInFolder: (folderId: string, toolId: string) => void;
  toggleRail: () => void;
  selectTool: (toolId: string | null, defaultParams?: Record<string, string | number | boolean>) => void;
  setPrefillInputText: (text: string | null) => void;
  updateToolParam: (key: string, value: string | number | boolean) => void;
  toggleFavorite: (toolId: string) => void;
  addPipelineStep: (toolId: string, params?: Record<string, string | number | boolean>) => void;
  togglePipelineStep: (uid: string) => void;
  removePipelineStep: (uid: string) => void;
  setVibeDashboard: (plan: VibeDashboardPlan | null, openView?: boolean) => void;
  hydrateSavedDashboards: () => Promise<void>;
  saveCurrentVibeDashboard: (plan?: VibeDashboardPlan) => Promise<void>;
  deleteVibeDashboard: (id: string) => Promise<void>;
  moveDashboardSection: (id: DashboardSectionId, direction: -1 | 1) => void;
  toggleDashboardSection: (id: DashboardSectionId) => void;
  resetDashboardLayout: () => void;
  setActiveDrawer: (drawer: DrawerType) => void;
  openSidePanel: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setTourOpen: (open: boolean) => void;
  setTheme: (theme: WorkspaceTheme) => void;
  setHardware: (caps: HardwareCapabilities) => void;
  recordOutboundTraffic: (bytes: number, entry?: AuditedNetworkEntry) => void;
  setPrivacyStats: (stats: Partial<WorkspaceState['privacyStats']>) => void;
  announce: (msg: string) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  items: [],
  sessionResults: [],
  selectedIntent: null,
  activeSubGroup: 'all',
  selectedToolId: null,
  didLeaveInitialTool: false,
  toolParams: {},
  prefillInputText: null,
  pipelineSteps: [],
  activeVibeDashboard: null,
  savedDashboards: [],
  dashboardPrefs: DEFAULT_DASHBOARD_LAYOUT,
  activeDrawer: 'none',
  lastPanelTab: 'ai',
  activeStudioView: 'studio',
  activeFolderId: DEFAULT_FOLDERS[0].id,
  folders: DEFAULT_FOLDERS,
  railExpanded: false,
  commandPaletteOpen: false,
  tourOpen: false,
  theme: 'frost-light',
  hardware: null,
  favoriteIds: [],
  recentToolIds: [],
  telemetry: {
    outboundBytes: 0,
    externalRequests: 0,
    verifiedZeroUpload: true,
    recentEntries: [],
  },
  profile: DEFAULT_PROFILE,
  toasts: [],
  privacyStats: {
    bytesKeptPrivate: 0,
    minutesSaved: 0,
    xp: 0,
    level: 1,
    streakDays: 0,
  },
  announcement: '',

  hydrateLocalPrefs: () => {
    const folders = readStoredFolders();
    let savedTheme: WorkspaceTheme = 'frost-light';
    if (typeof localStorage !== 'undefined') {
      try {
        const t = localStorage.getItem('newyear_theme_v1') || localStorage.getItem('forge_theme_v6');
        if (t === 'frost-light' || t === 'slate-dark') savedTheme = t;
      } catch {
        // ignore
      }
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = savedTheme;
    }
    set({
      favoriteIds: readStoredIds('forge_favorites'),
      recentToolIds: readStoredIds('forge_recent'),
      folders,
      activeFolderId: folders[0]?.id ?? null,
      theme: savedTheme,
      dashboardPrefs: readDashboardPrefs(),
    });
  },

  setProfileRecord: (profile) =>
    set({
      profile,
      privacyStats: {
        bytesKeptPrivate: profile.totalBytesKeptPrivate,
        minutesSaved: profile.estimatedMinutesSaved,
        xp: profile.xp,
        level: profile.level,
        streakDays: profile.streakDays,
      },
    }),

  pushToast: (title, detail) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-2), { id, title, detail }],
    }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  recordSessionResult: ({ name, mime, blob, toolId }) => {
    const blobUrl = URL.createObjectURL(blob);
    const id = `res-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextItem: SessionResultItem = {
      id,
      name,
      mime,
      size: blob.size,
      blob,
      blobUrl,
      toolId,
      createdAt: Date.now(),
    };
    const prev = get().sessionResults;
    const trimmed = [nextItem, ...prev].slice(0, 5);
    // Revoke any evicted blob URLs outside the 5-item tray
    for (const old of prev) {
      if (!trimmed.some((t) => t.id === old.id)) {
        URL.revokeObjectURL(old.blobUrl);
      }
    }
    set({ sessionResults: trimmed });
    return blobUrl;
  },

  reuseSessionResult: async (resultId) => {
    const target = get().sessionResults.find((r) => r.id === resultId);
    if (!target) return;
    const file = new File([target.blob], target.name, { type: target.mime });
    const sniff = await sniffFileMagicBytes(file);
    get().clearWorkspace();
    get().addInputItems([
      {
        id: `reused-${Date.now()}`,
        name: file.name,
        source: 'file',
        file,
        sniff,
        status: 'ready',
        progress: 0,
      },
    ]);
  },

  awardVerifiedCompletion: async ({ toolId, inputBytes, outputBytes, fileHash, isPipeline }) => {
    const tool = getToolById(toolId);
    const res = await recordVerifiedToolCompletion({
      toolId,
      category: tool?.intentCategory ?? 'utilities',
      inputBytes,
      outputBytes,
      fileHash,
      estimatedMinutesSaved: tool?.estimatedMinutesSaved ?? 3,
      isPipeline,
    });
    if (res.guardBlocked) return;

    get().setProfileRecord(res.profile);

    if (res.leveledUpTo) {
      get().pushToast(`Level ${res.leveledUpTo} Unlocked`, `+${res.xpAwarded} XP earned`);
    } else if (res.newBadges.length > 0) {
      get().pushToast(`Badge Earned: ${res.newBadges[0].name}`, res.newBadges[0].description);
    } else if (res.completedQuests.length > 0) {
      get().pushToast(`Daily Task Done`, `${res.completedQuests[0].title} (+${res.xpAwarded} XP)`);
    }
  },

  addInputItems: (newItems) => {
    const firstSniff = newItems[0]?.sniff;
    const suggested = firstSniff ? getToolsForDetectedKind(firstSniff.kind)[0] : undefined;
    set((state) => ({
      items: [...state.items, ...newItems],
      activeStudioView: 'studio',
      selectedToolId: state.selectedToolId ?? suggested?.id ?? null,
      toolParams: state.selectedToolId ? state.toolParams : { ...(suggested?.defaultParams ?? {}) },
      announcement: `Loaded ${newItems.length} file(s). Ready to process on your device.`,
    }));
  },

  clearWorkspace: () => {
    for (const item of get().items) {
      if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
    }
    set({
      items: [],
      selectedToolId: null,
      didLeaveInitialTool: true,
      toolParams: {},
      announcement: 'Workspace cleared.',
    });
  },

  goHome: () => {
    for (const item of get().items) {
      if (item.objectUrl) URL.revokeObjectURL(item.objectUrl);
    }
    set({
      items: [],
      selectedToolId: null,
      didLeaveInitialTool: true,
      toolParams: {},
      prefillInputText: null,
      selectedIntent: null,
      activeSubGroup: 'all',
      activeStudioView: 'studio',
      announcement: 'Returned to Studio Home.',
    });
  },

  removeItem: (id) => {
    const target = get().items.find((item) => item.id === id);
    if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
    set((state) => ({
      items: state.items.filter((item) => item.id !== id),
    }));
  },

  setSelectedIntent: (intent) => set({ selectedIntent: intent, activeSubGroup: 'all' }),

  setActiveSubGroup: (activeSubGroup) => set({ activeSubGroup }),

  setActiveStudioView: (activeStudioView) => set({ activeStudioView }),

  setActiveFolderId: (activeFolderId) => set({ activeFolderId }),

  createFolder: (name, description = 'Custom tool collection.') => {
    const clean = name.trim();
    const id = `folder-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const next: WorkspaceFolder[] = [
      ...get().folders,
      { id, name: clean || 'Untitled Folder', description, toolIds: [], createdAt: Date.now() },
    ];
    writeStoredFolders(next);
    set({ folders: next, activeFolderId: id, announcement: `Created folder "${clean}".` });
    return id;
  },

  deleteFolder: (folderId) => {
    const next = get().folders.filter((f) => f.id !== folderId);
    writeStoredFolders(next);
    set((state) => ({
      folders: next,
      activeFolderId: state.activeFolderId === folderId ? (next[0]?.id ?? null) : state.activeFolderId,
    }));
  },

  toggleToolInFolder: (folderId, toolId) => {
    const next = get().folders.map((folder) => {
      if (folder.id !== folderId) return folder;
      const exists = folder.toolIds.includes(toolId);
      return {
        ...folder,
        toolIds: exists
          ? folder.toolIds.filter((id) => id !== toolId)
          : [toolId, ...folder.toolIds],
      };
    });
    writeStoredFolders(next);
    set({ folders: next, announcement: 'Updated folder.' });
  },

  toggleRail: () => set((state) => ({ railExpanded: !state.railExpanded })),

  selectTool: (toolId, defaultParams) => {
    const fallbackParams = toolId ? getToolById(toolId)?.defaultParams : undefined;
    let nextRecent = get().recentToolIds;
    if (toolId) {
      nextRecent = [toolId, ...nextRecent.filter((id) => id !== toolId)].slice(0, 24);
      writeStoredIds('forge_recent', nextRecent);
    }
    set((state) => ({
      selectedToolId: toolId,
      didLeaveInitialTool: toolId === null ? true : state.didLeaveInitialTool,
      activeStudioView: 'studio',
      recentToolIds: nextRecent,
      toolParams: defaultParams ? { ...defaultParams } : { ...(fallbackParams ?? {}) },
    }));
  },

  setPrefillInputText: (prefillInputText) => set({ prefillInputText }),

  updateToolParam: (key, value) =>
    set((state) => ({
      toolParams: { ...state.toolParams, [key]: value },
    })),

  toggleFavorite: (toolId) => {
    const current = get().favoriteIds;
    const exists = current.includes(toolId);
    const next = exists ? current.filter((id) => id !== toolId) : [toolId, ...current];
    writeStoredIds('forge_favorites', next);
    set({
      favoriteIds: next,
      announcement: exists ? 'Removed from saved tools.' : 'Saved to your tools.',
    });
  },

  addPipelineStep: (toolId, params = {}) =>
    set((state) => ({
      pipelineSteps: [
        ...state.pipelineSteps,
        {
          uid: `${toolId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolId,
          enabled: true,
          params,
        },
      ],
      activeDrawer: 'pipeline',
      lastPanelTab: 'pipeline',
    })),

  togglePipelineStep: (uid) =>
    set((state) => ({
      pipelineSteps: state.pipelineSteps.map((s) =>
        s.uid === uid ? { ...s, enabled: !s.enabled } : s,
      ),
    })),

  removePipelineStep: (uid) =>
    set((state) => ({
      pipelineSteps: state.pipelineSteps.filter((s) => s.uid !== uid),
    })),

  setVibeDashboard: (plan, openView = true) =>
    set((state) => ({
      activeVibeDashboard: plan,
      activeStudioView: plan && openView ? 'vibe' : state.activeStudioView,
      announcement: plan ? `Opened Vibe Dashboard "${plan.title}" (${plan.steps.length} steps).` : state.announcement,
    })),

  hydrateSavedDashboards: async () => {
    const rows = await listSavedVibeDashboards();
    set({ savedDashboards: rows });
  },

  saveCurrentVibeDashboard: async (planOverride) => {
    const target = planOverride ?? get().activeVibeDashboard;
    if (!target) return;
    const rows = await saveVibeDashboardToVault(target);
    set({
      savedDashboards: rows,
      announcement: `Saved "${target.title}" to Local Vault.`,
    });
    get().pushToast('Saved to Local Vault', `${target.title} (${target.steps.length} steps)`);
  },

  deleteVibeDashboard: async (id) => {
    const rows = await deleteSavedVibeDashboard(id);
    set({ savedDashboards: rows, announcement: 'Removed saved dashboard from Vault.' });
  },

  moveDashboardSection: (id, direction) =>
    set((state) => {
      const order = [...state.dashboardPrefs.sectionOrder];
      const idx = order.indexOf(id);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= order.length) return state;
      const [moved] = order.splice(idx, 1);
      order.splice(target, 0, moved);
      const nextPrefs: DashboardLayoutPrefs = { ...state.dashboardPrefs, sectionOrder: order };
      writeDashboardPrefs(nextPrefs);
      return { dashboardPrefs: nextPrefs };
    }),

  toggleDashboardSection: (id) =>
    set((state) => {
      const hidden = new Set(state.dashboardPrefs.hiddenSections);
      if (hidden.has(id)) hidden.delete(id);
      else hidden.add(id);
      const nextPrefs: DashboardLayoutPrefs = {
        ...state.dashboardPrefs,
        hiddenSections: Array.from(hidden),
      };
      writeDashboardPrefs(nextPrefs);
      return { dashboardPrefs: nextPrefs };
    }),

  resetDashboardLayout: () => {
    writeDashboardPrefs(DEFAULT_DASHBOARD_LAYOUT);
    set({ dashboardPrefs: DEFAULT_DASHBOARD_LAYOUT, announcement: 'Dashboard layout reset to default.' });
  },

  setActiveDrawer: (drawer) =>
    set((state) => {
      const next = state.activeDrawer === drawer ? 'none' : drawer;
      return {
        activeDrawer: next,
        lastPanelTab: next === 'none' ? state.lastPanelTab : next,
      };
    }),

  openSidePanel: () =>
    set((state) => ({
      activeDrawer: state.lastPanelTab,
    })),

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  setTourOpen: (open) => set({ tourOpen: open }),

  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
      try {
        localStorage.setItem('newyear_theme_v1', theme);
      } catch {
        // ignore
      }
    }
    set({ theme });
  },

  setHardware: (hardware) => set({ hardware }),

  recordOutboundTraffic: (bytes, entry) =>
    set((state) => ({
      telemetry: {
        outboundBytes: state.telemetry.outboundBytes + bytes,
        externalRequests: state.telemetry.externalRequests + 1,
        verifiedZeroUpload: state.telemetry.outboundBytes + bytes === 0,
        recentEntries: entry
          ? [entry, ...state.telemetry.recentEntries].slice(0, 10)
          : state.telemetry.recentEntries,
      },
    })),

  setPrivacyStats: (stats) =>
    set((state) => ({
      privacyStats: { ...state.privacyStats, ...stats },
    })),

  announce: (msg) => set({ announcement: msg }),
}));
