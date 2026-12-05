/**
 * Built-in recommendations shown before a live /models catalog is available.
 * The live catalog always wins. IDs are intentionally limited to models that
 * Flux Art documents publicly; users can switch to whatever /models returns.
 */
export const FALLBACK_MODELS = [
  {
    id: 'gpt-image-2.6-flare',
    label: 'GPT Image 2.6 Flare',
    noteZh: '商业质感与中英文字排版更稳，适合促销主图与详情页。',
    noteEn: 'Strong commercial finish and Latin/Chinese type; good for campaign heroes and PDP.',
    type: 'image',
    sizes: ['1K', '2K', '4K'],
    aspectRatios: ['1:1', '3:4', '4:3', '16:9', '9:16'],
    badge: '文字更稳'
  },
  {
    id: 'gpt-image-2.5-flare',
    label: 'GPT Image 2.5 Flare',
    noteZh: '上一代 GPT Image，适合做成本更低的草稿与风格对比。',
    noteEn: 'Previous GPT Image generation; useful for lower-cost drafts and style comparisons.',
    type: 'image',
    sizes: ['1K', '2K', '4K'],
    aspectRatios: ['1:1', '3:4', '4:3', '16:9', '9:16']
  },
  {
    id: 'gpt-image-2',
    label: 'GPT Image 2',
    noteZh: '通用商业出图，版式与产品质感稳定。',
    noteEn: 'General commercial image model with stable layout and product finish.',
    type: 'image',
    sizes: ['1K', '2K', '4K'],
    aspectRatios: ['1:1', '3:4', '4:3', '16:9', '9:16']
  },
  {
    id: 'gemini-2.5-flash-image',
    label: 'Nano Banana',
    noteZh: '多比例、参考图编辑与场景融合灵活，适合系列延展。',
    noteEn: 'Flexible ratios and reference editing; good for series extensions.',
    type: 'image',
    aspectRatios: ['1:1', '3:4', '4:3', '16:9', '9:16']
  },
  {
    id: 'doubao-seedream-5-0-pro-260628',
    label: 'Seedream 5.0 Pro',
    noteZh: '豆包系模型，中文语义理解好；适合与豆包提示词逐字对照测试。',
    noteEn: 'ByteDance Seedream family with strong Chinese understanding; useful for Doubao prompt A/B tests.',
    type: 'image'
  },
  {
    id: 'doubao-seedream-5-0-260128',
    label: 'Seedream 5.0',
    noteZh: '豆包系通用图像模型，适合成本敏感的批量草稿。',
    noteEn: 'General Seedream model for cost-sensitive batches and drafts.',
    type: 'image'
  },
  {
    id: 'doubao-seedream-4-5-251128',
    label: 'Seedream 4.5',
    noteZh: '参考图编辑能力较稳，适合白底与背景替换测试。',
    noteEn: 'Stable reference editing; useful for white-background and background-replacement tests.',
    type: 'image'
  }
];
