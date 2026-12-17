import type { CategoryId } from '@/registry/tools.manifest';

export type HostLandingView = 'omni-dropzone' | 'studio' | 'tools' | 'ai' | 'recipes';

export interface HostRouteConfig {
  hostname: string;
  role: string;
  defaultView: HostLandingView;
  canonicalRoot: string;
  noindex: boolean;
  redirectTo?: string;
  initialCategory?: CategoryId;
}

export const PRIMARY_ORIGIN = 'https://newyear.date';

export const HOST_PROFILES: Record<string, HostRouteConfig> = {
  'newyear.date': {
    hostname: 'newyear.date',
    role: 'Primary brand & main product entry',
    defaultView: 'omni-dropzone',
    canonicalRoot: PRIMARY_ORIGIN,
    noindex: false,
  },
  'www.newyear.date': {
    hostname: 'www.newyear.date',
    role: 'Standard web alias (301 redirect to root)',
    defaultView: 'omni-dropzone',
    canonicalRoot: PRIMARY_ORIGIN,
    noindex: true,
    redirectTo: PRIMARY_ORIGIN,
  },
  'studio.newyear.date': {
    hostname: 'studio.newyear.date',
    role: 'Direct interactive workspace shell',
    defaultView: 'studio',
    canonicalRoot: `${PRIMARY_ORIGIN}/studio`,
    noindex: true,
  },
  'tools.newyear.date': {
    hostname: 'tools.newyear.date',
    role: 'Full 609-tool directory catalog',
    defaultView: 'tools',
    canonicalRoot: `${PRIMARY_ORIGIN}/studio#view=tools`,
    noindex: true,
  },
  'ai.newyear.date': {
    hostname: 'ai.newyear.date',
    role: 'Direct NewYear AI client-side RAG drawer',
    defaultView: 'ai',
    canonicalRoot: `${PRIMARY_ORIGIN}/studio#tab=ai`,
    noindex: true,
  },
  'recipes.newyear.date': {
    hostname: 'recipes.newyear.date',
    role: 'Shareable Fresh Recipes workflow hub',
    defaultView: 'recipes',
    canonicalRoot: `${PRIMARY_ORIGIN}/recipes`,
    noindex: true,
    initialCategory: 'recipes',
  },
  'r.newyear.date': {
    hostname: 'r.newyear.date',
    role: 'Stateless shared Vibe Workflow hash redirector',
    defaultView: 'recipes',
    canonicalRoot: `${PRIMARY_ORIGIN}/studio`,
    noindex: true,
  },
};

export function resolveHostConfig(hostname?: string): HostRouteConfig {
  if (!hostname) return HOST_PROFILES['newyear.date'];
  const clean = hostname.toLowerCase().split(':')[0];
  return HOST_PROFILES[clean] ?? HOST_PROFILES['newyear.date'];
}

export function getCanonicalUrl(pathname: string, hostname?: string): string {
  const cfg = resolveHostConfig(hostname);
  const normalizedPath = pathname === '/' ? '' : pathname.replace(/\/+$/, '');
  if (cfg.hostname === 'newyear.date' || cfg.hostname === 'www.newyear.date') {
    return `${PRIMARY_ORIGIN}${normalizedPath || '/'}`;
  }
  return cfg.canonicalRoot;
}

/** Local client-side storage sheet keys (respecting existing saved user preferences) */
export const STORAGE_KEYS = {
  theme: 'newyear_theme_v1',
  legacyTheme: 'forge_theme_v6',
  favorites: 'newyear_favorites_v1',
  legacyFavorites: 'forge_favorites',
  history: 'newyear_history_v1',
  ragVectorsDb: 'newyear-ai-vectors-v1',
} as const;
