export type ForgeLlmTier = 'lite' | 'balanced' | 'pro' | 'llama' | 'llama3b';

export interface ForgeModelTierSpec {
  id: string;
  f32Id: string;
  label: string;
  family: 'Qwen 2.5' | 'Llama 3.2';
  approxSize: string;
  minRamGb: number;
}

export const FORGE_MODEL_TIERS: Record<ForgeLlmTier, ForgeModelTierSpec> = {
  lite: {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC',
    label: 'Lite · Qwen 2.5 0.5B Quant (Fast / Low VRAM)',
    family: 'Qwen 2.5',
    approxSize: '~380 MB',
    minRamGb: 2,
  },
  balanced: {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
    label: 'Balanced · Qwen 2.5 1.5B Quant (Desktop)',
    family: 'Qwen 2.5',
    approxSize: '~950 MB',
    minRamGb: 4,
  },
  pro: {
    id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-3B-Instruct-q4f32_1-MLC',
    label: 'Pro · Qwen 2.5 3B Quant (High VRAM)',
    family: 'Qwen 2.5',
    approxSize: '~1.9 GB',
    minRamGb: 8,
  },
  llama: {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    f32Id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC',
    label: 'Llama 3.2 1B Instruct Quant',
    family: 'Llama 3.2',
    approxSize: '~720 MB',
    minRamGb: 4,
  },
  llama3b: {
    id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
    f32Id: 'Llama-3.2-3B-Instruct-q4f32_1-MLC',
    label: 'Llama 3.2 3B Instruct Quant (Workstation)',
    family: 'Llama 3.2',
    approxSize: '~1.9 GB',
    minRamGb: 8,
  },
};
