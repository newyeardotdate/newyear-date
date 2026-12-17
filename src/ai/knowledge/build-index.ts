export interface KnowledgeCard {
  id: string;
  toolSlug: string;
  category: string;
  categoryId: string;
  title: string;
  triggers: string[];
  paramsSchema: Record<string, unknown>[];
  pipelineExamples: string[][];
  content: string;
}

export interface ToolsKbFile {
  version: string;
  totalTools: number;
  starterPacks: {
    id: string;
    title: string;
    subtitle: string;
    category: string;
    toolIds: string[];
  }[];
  tools: {
    id: string;
    toolSlug: string;
    category: string;
    categoryId: string;
    title: string;
    tagline: string;
    shortActionLabel: string;
    supportedFormats: string[];
    acceptedInputs?: string[];
    outputType?: string;
    triggers: string[];
    paramsSchema: Record<string, unknown>[];
    defaultParams: Record<string, unknown>;
    paramBounds?: Record<string, unknown>;
    privacyNote: string;
    troubleshootingTip: string;
    pipelineExamples: string[][];
  }[];
}

/**
 * Dynamically imports the structured KB JSON and builds normalized semantic cards
 * so Vite keeps tools-kb.json out of the main initial app bundle.
 */
export async function buildKnowledgeCards(): Promise<{
  version: string;
  cards: KnowledgeCard[];
}> {
  const mod = (await import('./tools-kb.json')) as { default?: ToolsKbFile } & ToolsKbFile;
  const kb: ToolsKbFile = mod.default ?? mod;

  const cards: KnowledgeCard[] = kb.tools.map((entry) => {
    const paramNames = entry.paramsSchema
      .map((p) => String(p.label ?? p.key ?? ''))
      .filter(Boolean)
      .join(', ');

    const content = [
      `${entry.title} (${entry.toolSlug})`,
      `Category: ${entry.category}.`,
      entry.tagline,
      `Formats: ${entry.supportedFormats.join(', ')}.`,
      paramNames ? `Options: ${paramNames}.` : '',
      entry.troubleshootingTip,
      entry.privacyNote,
    ]
      .filter(Boolean)
      .join(' ');

    return {
      id: entry.id,
      toolSlug: entry.toolSlug,
      category: entry.category,
      categoryId: entry.categoryId,
      title: entry.title,
      triggers: entry.triggers,
      paramsSchema: entry.paramsSchema,
      pipelineExamples: entry.pipelineExamples,
      content,
    };
  });

  return {
    version: kb.version,
    cards,
  };
}
