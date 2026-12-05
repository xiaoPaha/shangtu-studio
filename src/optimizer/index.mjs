import { CATEGORIES, CATEGORY_LIST } from './data/categories.mjs';
import { STYLES, STYLE_LIST } from './data/styles.mjs';
import { PLATFORMS, PLATFORM_LIST } from './data/platforms.mjs';
import { WORKFLOWS, WORKFLOW_LIST } from './data/workflows.mjs';
import {
  BENEFIT_LEXICON,
  COPY_LINES,
  OFFER_LINES,
  CTA_LINES
} from './data/lexicon.mjs';
import { reviewCompliance } from './compliance.mjs';

export const ASPECTS = ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '4:5'];
export const TEXT_MODES = ['overlay', 'in-image', 'none'];
export const MODEL_PRESENCE = ['none', 'hand', 'model'];
export const SIZES = ['1K', '2K', '4K'];
export const DEFAULT_MODEL = 'gpt-image-2.6-flare';

const ASPECT_DESC = {
  '1:1': { zh: '正方形，适合主图与信息流', en: 'square, for listings and feeds' },
  '4:3': { zh: '横向 4:3，适合场景图与横幅', en: 'landscape 4:3, for scenes and banners' },
  '3:4': { zh: '竖向 3:4，适合详情页与移动端', en: 'portrait 3:4, for PDP and mobile' },
  '16:9': { zh: '横向 16:9，适合首图横幅', en: 'landscape 16:9, for hero banners' },
  '9:16': { zh: '竖向 9:16，适合短视频封面', en: 'portrait 9:16, for short-video covers' },
  '3:2': { zh: '横向 3:2，适合编辑感场景', en: 'landscape 3:2, for editorial scenes' },
  '2:3': { zh: '竖向 2:3，适合服饰与海报', en: 'portrait 2:3, for fashion and posters' },
  '4:5': { zh: '竖向 4:5，适合社媒与独立站', en: 'portrait 4:5, for social and DTC' }
};

const NEGATIVE_BASE = [
  ['低清晰度', 'low resolution'],
  ['模糊', 'blurry'],
  ['过曝', 'overexposed'],
  ['欠曝', 'underexposed'],
  ['几何畸变', 'distorted geometry'],
  ['商品变形', 'warped product'],
  ['错误 logo', 'wrong logo'],
  ['错误包装文字', 'incorrect packaging copy'],
  ['多余配件', 'extra accessories'],
  ['多余人物', 'extra people'],
  ['畸形手指', 'deformed hands'],
  ['塑料感', 'plastic-looking'],
  ['廉价感', 'cheap look'],
  ['过饱和', 'oversaturated'],
  ['水印', 'watermark'],
  ['拼贴感', 'collage feel'],
  ['杂乱背景', 'cluttered background']
];

const COPY_ZONE = {
  white: {
    zh: '画面四周均匀留白，不生成任何文字',
    en: 'even margins on all sides, no generated text'
  },
  promo: {
    zh: '左侧或上方约 35% 的干净文案区',
    en: 'a clean 35% copy field on the left or above'
  },
  scene: {
    zh: '左上角品牌区与左下角标题区',
    en: 'a brand zone top-left and a headline zone bottom-left'
  },
  series: {
    zh: '左上角标区与左下角标题区，三帧位置完全一致',
    en: 'the same badge zone top-left and headline zone bottom-left in all three frames'
  },
  detail: {
    zh: '顶部或底部约 28% 的文案安全区',
    en: 'a 28% copy-safe zone at the top or bottom'
  }
};

const SYSTEM_RULES = [
  '你是资深电商视觉总监与提示词工程师，熟悉豆包图片生成、Flux Art、Seedream、GPT Image 与 Nano Banana 的能力边界。',
  '先保证商品结构、颜色、材质、logo 与包装文字真实，再谈风格；绝不虚构商品功能、认证、价格或赠品。',
  '把卖点转译为可见的画面线索，例如材质微距、使用动作、尺度对比、光线和场景，而不是堆叠形容词。',
  '中文提示词使用自然、具体、可执行的现代汉语；英文提示词使用母语级商业摄影语言，不逐字直译。',
  '画面文字由用户提供，逐字准确；如果模型不擅长中文，优先建议后期叠加，而不是让模型即兴写字。',
  '遵守平台与广告合规要求；不生成虚假证书、奖章、检测报告、销量数据或医疗化承诺。',
  '系列与详情页必须锁定视觉 DNA：同一光向、色温、背景材质、镜头高度、色彩系统与版式锚点。'
];

export class OptimizeError extends Error {
  constructor(message, details = [], code = 'invalid_brief') {
    super(message);
    this.name = 'OptimizeError';
    this.code = code;
    this.details = details;
    this.statusCode = 400;
  }
}

function asText(value, maxLength = 2000) {
  if (value === null || value === undefined) return '';
  const text = String(value).replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  return text.length > maxLength ? text.slice(0, maxLength).trim() : text;
}

function asLine(value, maxLength = 120) {
  return asText(value, maxLength).replace(/\s*\n+\s*/g, ' ').trim();
}

function asList(value, maxItems = 6) {
  const source = Array.isArray(value)
    ? value
    : String(value ?? '')
        .split(/\n|；|;/)
        .map((item) => item.trim());
  const seen = new Set();
  const result = [];
  for (const item of source) {
    const text = asLine(item, 160).replace(/^[-*•·]\s*/, '');
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
    if (result.length >= maxItems) break;
  }
  return result;
}

function hasCJK(text) {
  return /[\u3400-\u9fff]/.test(String(text || ''));
}

function unique(list) {
  const seen = new Set();
  return list.filter((item) => {
    const key = String(item).trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function shorten(text, max = 18) {
  const clean = asLine(text, 200);
  if (!clean) return '';
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/[，,。.\s/]+$/u, '')}…`;
}

function extractHex(text) {
  const matches = String(text || '').match(/#[0-9a-f]{3,8}/gi);
  return matches ? unique(matches.map((hex) => hex.toUpperCase())) : [];
}

function isAsciiMostly(text) {
  const clean = String(text || '').replace(/\s/g, '');
  if (!clean) return true;
  const ascii = (clean.match(/[\x20-\x7E]/g) || []).length;
  return ascii / clean.length > 0.7;
}

function normalizeBrief(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new OptimizeError('请求体必须是一个 JSON 对象。');
  }

  const productName = asLine(input.productName, 80);
  if (!productName) {
    throw new OptimizeError('请填写商品名称。', [{ field: 'productName', message: '商品名称不能为空' }]);
  }

  const workflowId = asLine(input.workflow, 30) || 'white';
  const workflow = WORKFLOWS[workflowId];
  if (!workflow) {
    throw new OptimizeError('未知的 worklow。', [
      { field: 'workflow', message: `可选值：${Object.keys(WORKFLOWS).join(', ')}` }
    ]);
  }

  const categoryId = asLine(input.category, 30) || 'general';
  const category = CATEGORIES[categoryId];
  if (!category) {
    throw new OptimizeError('未知的商品品类。', [
      { field: 'category', message: `可选值：${Object.keys(CATEGORIES).join(', ')}` }
    ]);
  }

  const platformId = asLine(input.platform, 30) || 'taobao';
  const platform = PLATFORMS[platformId] || PLATFORMS.taobao;

  const styleId = asLine(input.style, 40) || workflow.defaultStyle;
  const style = STYLES[styleId] || STYLES[workflow.defaultStyle];

  const sellingPoints = asList(input.sellingPoints, 5);
  const sellingPointsEn = asList(input.sellingPointsEn, 5);
  const copyLanguage = input.copyLanguage === 'en' ? 'en' : 'zh';
  const requestedAspect = asLine(input.aspect, 10);
  const autoAspect =
    workflow.id === 'detail'
      ? platform.detailAspect || workflow.defaultAspect
      : platform.aspect || workflow.defaultAspect;
  const aspect = ASPECTS.includes(requestedAspect) ? requestedAspect : autoAspect;

  const referenceUrl = asText(input.referenceUrl, 600);
  if (referenceUrl && !/^https:\/\//i.test(referenceUrl)) {
    throw new OptimizeError('参考图必须是公网 HTTPS 地址。', [
      { field: 'referenceUrl', message: '仅支持 https:// 开头的公网可访问图片地址' }
    ]);
  }

  const textMode = TEXT_MODES.includes(input.textMode)
    ? input.textMode
    : workflow.id === 'white'
      ? 'none'
      : 'overlay';

  const modelPresence = MODEL_PRESENCE.includes(input.modelPresence)
    ? input.modelPresence
    : workflow.defaultModelPresence;

  return {
    productName,
    productNameEn: asLine(input.productNameEn, 100),
    brandName: asLine(input.brandName, 60),
    category: category.id,
    workflow: workflow.id,
    platform: platform.id,
    style: style.id,
    sellingPoints,
    sellingPointsEn,
    audience: asLine(input.audience, 140),
    audienceEn: asLine(input.audienceEn, 160),
    offer: asLine(input.offer, 160),
    offerEn: asLine(input.offerEn, 180),
    brandColors: asLine(input.brandColors, 120),
    scene: asText(input.scene, 400),
    sceneEn: asText(input.sceneEn, 500),
    props: asText(input.props, 300),
    propsEn: asText(input.propsEn, 400),
    lighting: asText(input.lighting, 260),
    lightingEn: asText(input.lightingEn, 320),
    composition: asText(input.composition, 260),
    compositionEn: asText(input.compositionEn, 320),
    headline: asLine(input.headline, 60),
    subheadline: asLine(input.subheadline, 100),
    badge: asLine(input.badge, 30),
    cta: asLine(input.cta, 30),
    modelPresence,
    aspect,
    aspectExplicit: ASPECTS.includes(requestedAspect),
    size: SIZES.includes(input.size) ? input.size : '2K',
    textMode,
    copyLanguage,
    negativeCustom: asText(input.negativeCustom, 500),
    referenceUrl,
    editInstruction: asText(input.editInstruction, 700),
    editInstructionEn: asText(input.editInstructionEn, 800),
    model: /^[A-Za-z0-9._:-]{2,100}$/.test(asLine(input.model, 100))
      ? asLine(input.model, 100)
      : DEFAULT_MODEL
  };
}

function translateBenefits(brief, category) {
  if (brief.sellingPointsEn.length) {
    return { points: brief.sellingPointsEn, translated: true, fallback: false };
  }

  const translated = [];
  for (const point of brief.sellingPoints) {
    const hits = BENEFIT_LEXICON.filter((entry) => entry.re.test(point)).map((entry) => entry.en);
    if (hits.length) {
      translated.push(...hits);
    } else if (isAsciiMostly(point)) {
      translated.push(point);
    }
  }

  const points = unique(translated);
  if (points.length) {
    return { points: points.slice(0, 5), translated: true, fallback: false };
  }

  return {
    points: [category.fallbackBenefitEn],
    translated: false,
    fallback: true
  };
}

function findCampaign(brief) {
  const source = `${brief.offer} ${brief.headline} ${brief.badge}`;
  const ordered = ['double11', 'double12', 'six18', 'bogo', 'discount', 'price', 'live', 'new'];
  for (const id of ordered) {
    const item = OFFER_LINES[id];
    if (item.re.test(source)) return { ...item, id };
  }
  return null;
}

function buildCopyForLanguage({
  brief,
  workflow,
  category,
  style,
  language,
  translatedBenefits,
  campaign
}) {
  const isEn = language === 'en';
  const productName = isEn ? brief.productNameEn || brief.productName : brief.productName;
  const brandName = brief.brandName;
  const lines = COPY_LINES[category.id] || COPY_LINES.general;
  const defaultCta = isEn ? CTA_LINES.en : CTA_LINES.zh;
  const firstBenefit = isEn
    ? translatedBenefits.points[0] || category.fallbackBenefitEn
    : brief.sellingPoints[0] || category.fallbackBenefitZh;
  const secondBenefit = isEn
    ? translatedBenefits.points[1] || category.fallbackBenefitEn
    : brief.sellingPoints[1] || category.fallbackBenefitZh;
  const offer = isEn ? brief.offerEn || campaign?.en || '' : brief.offer;
  const categoryLine = isEn ? lines.sceneEn : lines.sceneZh;

  let headline = isEn ? brief.headline : brief.headline;
  if (!headline) {
    if (workflow.id === 'white') {
      headline = productName;
    } else if (workflow.id === 'promo') {
      if (campaign) {
        headline = isEn ? campaign.en : campaign.zh;
      } else {
        headline = firstBenefit ? shorten(firstBenefit, isEn ? 32 : 12) : categoryLine;
      }
    } else if (workflow.id === 'scene') {
      headline = categoryLine;
    } else if (workflow.id === 'series') {
      headline = isEn ? lines.seriesEn : lines.seriesZh;
    } else {
      headline = isEn ? lines.detailEn : lines.detailZh;
    }
  }

  let subheadline = isEn ? brief.subheadline : brief.subheadline;
  if (!subheadline) {
    if (workflow.id === 'white') {
      subheadline = brandName;
    } else if (workflow.id === 'promo') {
      subheadline = offer ? shorten(offer, isEn ? 36 : 22) : secondBenefit;
    } else if (workflow.id === 'scene') {
      subheadline = firstBenefit;
    } else if (workflow.id === 'series') {
      subheadline = firstBenefit;
    } else {
      subheadline = secondBenefit;
    }
  }

  let badge = isEn ? brief.badge : brief.badge;
  if (!badge) {
    badge = isEn ? campaign?.en || '' : campaign?.zh || '';
  }

  let cta = asLine(brief.cta, 30);
  if (!cta) cta = workflow.id === 'white' ? '' : defaultCta;
  if (workflow.id === 'white') {
    badge = '';
    cta = '';
  }
  if (badge && headline && badge.toLowerCase() === headline.toLowerCase()) {
    badge = '';
  }

  return {
    eyebrow: `${workflow.index} / ${isEn ? workflow.shortEn.toUpperCase() : workflow.shortZh}`,
    headline: headline || productName,
    subheadline: subheadline || '',
    badge: badge || '',
    cta: cta || '',
    brand: brandName || '',
    offer: offer || '',
    styleDirection: isEn ? style.typeEn : style.typeZh
  };
}

function buildCopy(brief, workflow, category, style, translatedBenefits, campaign) {
  const zh = buildCopyForLanguage({
    brief,
    workflow,
    category,
    style,
    language: 'zh',
    translatedBenefits,
    campaign
  });
  const en = buildCopyForLanguage({
    brief,
    workflow,
    category,
    style,
    language: 'en',
    translatedBenefits,
    campaign
  });
  return { zh, en, active: brief.copyLanguage === 'en' ? en : zh };
}

function offerCampaignNote(brief, campaign) {
  if (!campaign) return '';
  if (brief.copyLanguage === 'en') {
    return brief.offerEn || `${campaign.en} — verify dates and terms before publishing.`;
  }
  return brief.offer || `${campaign.zh}，发布前核对活动时间、范围与价格依据。`;
}

function buildVisualCues(pointsZh) {
  const cues = [];
  const rules = [
    { re: /保湿|补水|水润|锁水/, zh: '细密水珠、饱满反光、水润质地', en: 'fine droplets, plump highlights, dewy texture' },
    { re: /修护|修复|屏障/, zh: '完整纹理、柔和光泽、稳定结构', en: 'intact texture, soft sheen, stable structure' },
    { re: /轻盈|便携|轻量|轻便/, zh: '单手可握的尺度、悬空、干净背景', en: 'one-hand scale, levitation, clean field' },
    { re: /长续航|续航|电量/, zh: '一条克制的能量光带，不出现虚假数据', en: 'one restrained energy band, no invented data' },
    { re: /快充|闪充/, zh: '短促光带与充能指示灯，不夸张', en: 'a brief light trail and charging indicator, never exaggerated' },
    { re: /降噪|静音/, zh: '安静的空间、被柔化的环境、留白', en: 'a quieter field, softened surroundings, negative space' },
    { re: /香气|香氛|留香/, zh: '若有若无的香雾、花瓣或木质调道具', en: 'a faint scent trail, petals or woody props' },
    { re: /新鲜|冷链|当季/, zh: '露珠、切面、蒸汽、真实食材纹理', en: 'dew, cut surfaces, steam, honest ingredient texture' },
    { re: /手工|手作|工艺/, zh: '微距手工痕迹、工具与材料', en: 'macro craft marks, tools and materials' },
    { re: /舒适|柔软|亲肤/, zh: '放松的接触、柔软褶皱、贴合动作', en: 'relaxed contact, soft folds, a natural fit' },
    { re: /防水|防泼|防雨/, zh: '凝在表面的水珠，不出现夸张溅射', en: 'beaded water on the surface, no exaggerated splash' },
    { re: /显瘦|修身|版型/, zh: '利落轮廓、自然垂坠、真实身体比例', en: 'clean silhouette, natural drape, real proportions' },
    { re: /环保|可降解|可持续/, zh: '再生纸、原色材料、可追溯的质感', en: 'recycled paper, raw material, traceable texture' },
    { re: /智能|自动|联动/, zh: '简洁的交互暗示，不生成虚假 UI 文字', en: 'a minimal interaction cue, no invented UI copy' }
  ];

  for (const point of pointsZh) {
    for (const rule of rules) {
      if (rule.re.test(point) && !cues.some((cue) => cue.zh === rule.zh)) {
        cues.push({ zh: rule.zh, en: rule.en });
      }
    }
    if (cues.length >= 3) break;
  }

  return cues.length
    ? cues
    : [
        { zh: '真实材质微距、克制的使用动作与清晰尺度', en: 'real material macro, restrained gesture, clear scale' }
      ];
}

function normalizeArtDirection(brief, workflow, category, style) {
  const hex = extractHex(brief.brandColors);
  const brandPaletteZh = brief.brandColors
    ? `品牌色 ${brief.brandColors}${hex.length ? '' : '（按品牌规范执行）'}`
    : '';
  const brandPaletteEn = hex.length
    ? `the brand palette ${hex.join(' / ')}`
    : '';

  const paletteZh = brandPaletteZh
    ? `${brandPaletteZh}，辅以${style.paletteZh}`
    : style.paletteZh;
  const paletteEn = brandPaletteEn
    ? `${brandPaletteEn}, balanced with ${style.paletteEn}`
    : style.paletteEn;

  let sceneZh;
  let sceneEn;
  if (brief.scene) {
    sceneZh = brief.scene;
    sceneEn = brief.sceneEn || (hasCJK(brief.scene) ? null : brief.scene);
  }
  if (!sceneZh) {
    if (workflow.id === 'white') {
      sceneZh = workflow.sceneZh;
      sceneEn = workflow.sceneEn;
    } else if (workflow.id === 'scene') {
      sceneZh = `${category.sceneZh}；${workflow.sceneZh}`;
      sceneEn = `${category.sceneEn}; ${workflow.sceneEn}`;
    } else {
      sceneZh = `${workflow.sceneZh}；整体气质参考${category.sceneZh}`;
      sceneEn = `${workflow.sceneEn}; the mood is informed by ${category.sceneEn}`;
    }
  }
  sceneEn = sceneEn || `${category.sceneEn}; ${workflow.sceneEn}`;

  const propsZh =
    brief.props ||
    (workflow.id === 'white' ? workflow.propsZh : `${category.propsZh}；${workflow.propsZh}`);
  const propsEn =
    brief.propsEn ||
    (brief.props && !hasCJK(brief.props) ? brief.props : null) ||
    (workflow.id === 'white'
      ? workflow.propsEn
      : `${category.propsEn}; ${workflow.propsEn}`);

  const lightingZh =
    brief.lighting ||
    (workflow.id === 'scene'
      ? `${category.lightingZh}；${style.lightingZh}`
      : `${workflow.lightingZh}；${style.lightingZh}`);
  const lightingEn =
    brief.lightingEn ||
    (brief.lighting && !hasCJK(brief.lighting) ? brief.lighting : null) ||
    (workflow.id === 'scene'
      ? `${category.lightingEn}; ${style.lightingEn}`
      : `${workflow.lightingEn}; ${style.lightingEn}`);

  const compositionZh = brief.composition || '';
  const compositionEn =
    brief.compositionEn ||
    (brief.composition && !hasCJK(brief.composition) ? brief.composition : '');
  const cameraZh = workflow.cameraZh;
  const cameraEn = workflow.cameraEn;
  const cameraCategoryZh = category.cameraZh;
  const cameraCategoryEn = category.cameraEn;

  return {
    paletteZh,
    paletteEn,
    hex,
    sceneZh,
    sceneEn,
    propsZh,
    propsEn,
    lightingZh,
    lightingEn,
    compositionZh,
    compositionEn,
    cameraZh,
    cameraEn,
    cameraCategoryZh,
    cameraCategoryEn
  };
}

function modelPresencePhrase(mode) {
  if (mode === 'model') {
    return {
      zh: '一位与目标人群气质相符的真人模特自然使用商品；面部、手部与身体结构准确，人物不抢商品焦点',
      en: 'one real model who fits the target audience, using the product naturally; accurate face, hands and body, never upstaging the product'
    };
  }
  if (mode === 'hand') {
    return {
      zh: '一只干净自然的手入镜，轻触或使用商品；手指结构准确，不遮挡 logo 与关键卖点',
      en: 'one clean, natural hand entering frame to touch or use the product; accurate fingers, never covering the logo or key detail'
    };
  }
  return {
    zh: '画面不出现人物或手部，商品是唯一主角',
    en: 'no people or hands; the product is the sole protagonist'
  };
}

function resolveCopyZone(workflowId) {
  return COPY_ZONE[workflowId] || COPY_ZONE.promo;
}

function buildTextBlock({ brief, planCopy, workflow, isEn }) {
  const zone = resolveCopyZone(workflow.id);
  if (brief.textMode === 'none' || workflow.id === 'white') {
    return isEn
      ? 'TYPE & COPY: Generate no text, letters, numbers, watermark, badge or added logo. Keep only the real printing that exists on the product packaging.'
      : '【文字与版式】画面中不生成任何文字、字母、数字、水印、徽章或额外 logo；只保留商品包装上真实存在的印刷内容。';
  }

  if (brief.textMode === 'overlay') {
    return isEn
      ? `TYPE & COPY: Generate no text, letters, numbers, watermark or badge. Reserve ${zone.en} for post-production typography; keep it clean and uncluttered.`
      : `【文字与版式】画面中不生成任何文字、字母、数字、水印或徽章；在${zone.zh}保留干净负空间，供后期叠加文案，区域内不要出现杂物。`;
  }

  const copy = planCopy;
  const lines = [];
  if (copy.badge) lines.push(isEn ? `badge: "${copy.badge}"` : `角标「${copy.badge}」`);
  if (copy.headline) lines.push(isEn ? `headline: "${copy.headline}"` : `主标题「${copy.headline}」`);
  if (copy.subheadline) lines.push(isEn ? `subheadline: "${copy.subheadline}"` : `副标题「${copy.subheadline}」`);
  if (copy.cta) lines.push(isEn ? `button: "${copy.cta}"` : `按钮「${copy.cta}」`);

  const copyIsEn = brief.copyLanguage === 'en';
  if (isEn) {
    return copyIsEn
      ? `TYPE & COPY: Render only this exact English copy: ${lines.join('; ')}. No Chinese characters, no extra words, no misspellings, no lorem ipsum. Use a modern, high-contrast commercial sans with clear hierarchy.`
      : `TYPE & COPY: Render only this exact Chinese copy, character for character: ${lines.join('; ')}. No extra English, no misspellings, no garbled glyphs and no watermark. Use a modern high-contrast Chinese sans with a clear hierarchy.`;
  }
  return copyIsEn
    ? `【文字与版式】画面中只出现以下英文文字，逐字准确：${lines.join('；')}。使用现代高对比商业无衬线字体，字重层级清晰；不要出现中文、错拼、额外单词、伪文字或水印。`
    : `【文字与版式】画面中只出现以下中文文字，逐字准确：${lines.join('；')}。使用现代高对比商业字体，字重层级清晰；不要出现错字、乱码、繁体简体混用、额外英文、伪文字或水印。`;
}

function planCopyForRole(script, index, workflow, copyVariants, brief, category) {
  const isEn = brief.copyLanguage === 'en';
  const base = isEn ? copyVariants.en : copyVariants.zh;
  const fallback = isEn ? COPY_LINES[category.id]?.sceneEn : COPY_LINES[category.id]?.sceneZh;

  if (workflow.id !== 'series' && workflow.id !== 'detail') {
    return { ...base, eyebrow: `${String(index + 1).padStart(2, '0')} / ${isEn ? 'MAIN' : '主画面'}` };
  }

  if (workflow.id === 'series') {
    const zh = [
      { headline: COPY_LINES[category.id].seriesZh, subheadline: brief.sellingPoints[0] || '', badge: 'SERIES 01' },
      { headline: '细节，值得放大', subheadline: brief.sellingPoints[1] || brief.sellingPoints[0] || '', badge: 'SERIES 02' },
      { headline: COPY_LINES[category.id].sceneZh, subheadline: brief.sellingPoints[2] || brief.sellingPoints[0] || '', badge: 'SERIES 03' }
    ][index] || {};
    const en = [
      { headline: COPY_LINES[category.id].seriesEn, subheadline: copyVariants.en.offer || '', badge: 'SERIES 01' },
      { headline: 'Detail, up close.', subheadline: copyVariants.en.subheadline || '', badge: 'SERIES 02' },
      { headline: COPY_LINES[category.id].sceneEn, subheadline: copyVariants.en.subheadline || '', badge: 'SERIES 03' }
    ][index] || {};
    const chosen = isEn ? en : zh;
    return {
      eyebrow: `SERIES 0${index + 1} / ${isEn ? ['HERO', 'DETAIL', 'LIFE'][index] : ['主视觉', '细节', '生活'][index]}`,
      headline: chosen.headline || fallback,
      subheadline: chosen.subheadline || '',
      badge: chosen.badge || '',
      cta: '',
      brand: base.brand,
      offer: base.offer,
      styleDirection: base.styleDirection
    };
  }

  const zh = [
    { headline: base.headline, subheadline: base.subheadline, badge: '01 / 06' },
    { headline: '把卖点，变成看得见', subheadline: brief.sellingPoints[0] || '', badge: '02 / 06' },
    { headline: '放大，才见真章', subheadline: brief.sellingPoints[1] || brief.sellingPoints[0] || '', badge: '03 / 06' },
    { headline: '它这样进入日常', subheadline: brief.audience || '真实使用时刻', badge: '04 / 06' },
    { headline: '品质，有迹可循', subheadline: brief.sellingPoints[2] || brief.sellingPoints[1] || '', badge: '05 / 06' },
    { headline: '选对，就够了', subheadline: brief.offer ? shorten(brief.offer, 22) : base.cta || '', badge: '06 / 06' }
  ][index] || {};
  const en = [
    { headline: base.headline, subheadline: base.subheadline, badge: '01 / 06' },
    { headline: 'Make the benefit visible.', subheadline: copyVariants.en.subheadline || '', badge: '02 / 06' },
    { headline: 'Proof, in the detail.', subheadline: copyVariants.en.subheadline || '', badge: '03 / 06' },
    { headline: 'Part of your day.', subheadline: brief.audienceEn || 'A real moment of use.', badge: '04 / 06' },
    { headline: 'Craft you can see.', subheadline: copyVariants.en.subheadline || '', badge: '05 / 06' },
    { headline: 'Choose with confidence.', subheadline: brief.offerEn || base.cta || '', badge: '06 / 06' }
  ][index] || {};
  const chosen = isEn ? en : zh;
  return {
    eyebrow: `MODULE 0${index + 1} / 06`,
    headline: chosen.headline || fallback,
    subheadline: chosen.subheadline || '',
    badge: chosen.badge || '',
    cta: index === 5 ? base.cta : '',
    brand: base.brand,
    offer: base.offer,
    styleDirection: base.styleDirection
  };
}

function buildPlan({
  script,
  index,
  brief,
  workflow,
  category,
  style,
  art,
  copyVariants,
  translatedBenefits,
  planCopy,
  visualCues,
  negativeZh,
  negativeEn,
  size
}) {
  const isMulti = workflow.id === 'series' || workflow.id === 'detail';
  const roleLineZh = isMulti
    ? `这是${workflow.id === 'series' ? ' 3 帧系列' : ' 6 屏详情页'}中的第 ${index + 1} ${workflow.id === 'series' ? '帧' : '屏'}，角色是「${script.roleZh}」。`
    : `这是一张用于${workflow.nameZh}的单幅商业画面。`;
  const roleLineEn = isMulti
    ? `This is frame ${index + 1} of ${workflow.id === 'series' ? 'a three-frame series' : 'a six-screen PDP suite'} — ${script.roleEn}.`
    : `Deliver a single commercial frame for ${workflow.nameEn}.`;

  const sceneZh =
    workflow.id === 'scene'
      ? `${art.sceneZh}；${script.sceneZh}`
      : `${script.sceneZh}${workflow.id === 'detail' || workflow.id === 'series' ? `；整体场景气质参考${category.sceneZh}` : ''}`;
  const sceneEn =
    workflow.id === 'scene'
      ? `${art.sceneEn}; ${script.sceneEn}`
      : `${script.sceneEn}${workflow.id === 'detail' || workflow.id === 'series' ? `; the overall mood is informed by ${category.sceneEn}` : ''}`;

  const compositionZh = brief.composition || script.compositionZh || workflow.compositionZh;
  const compositionEn =
    brief.compositionEn ||
    (!hasCJK(brief.composition) ? brief.composition : '') ||
    script.compositionEn ||
    workflow.compositionEn;

  const cameraZh = workflow.cameraZh;
  const cameraEn = workflow.cameraEn;

  const textBlockZh = buildTextBlock({ brief, planCopy, workflow, isEn: false });
  const textBlockEn = buildTextBlock({ brief, planCopy, workflow, isEn: true });
  const editRequested = Boolean(
    brief.editInstruction || brief.editInstructionEn || brief.referenceUrl
  );
  const editInstructionZh =
    brief.editInstruction ||
    (brief.referenceUrl
      ? '保持原图商品、构图、拍摄角度和已有文字不变，只优化背景、光线与整体质感，生成干净的商业成片。'
      : '');
  const editInstructionEn =
    brief.editInstructionEn ||
    (brief.referenceUrl
      ? 'Keep the product, composition, camera angle and existing copy unchanged; improve only the background, lighting and overall finish into a clean commercial image.'
      : '');
  const editBlockZh =
    editRequested && editInstructionZh
      ? `【原图修改】以用户提供的原图为唯一依据，严格保留原图中的商品结构、比例、颜色、材质、logo、包装文字、拍摄角度、主体位置和已有文字。只执行以下修改：${editInstructionZh}。未提到的区域保持不变，不重新设计商品，不添加不存在的配件。${brief.referenceUrl ? '参考图优先级高于文字描述。' : ''}`
      : '';
  const editBlockEn =
    editRequested && editInstructionEn
      ? `IMAGE EDIT: Use the supplied reference image as the only source of truth. Preserve its product structure, scale, colour, material, logo, packaging copy, camera angle, subject position and any existing typography. Apply only this change: ${editInstructionEn} Leave everything else untouched. Do not redesign the product or add parts that do not exist.${brief.referenceUrl ? ' The reference image takes priority over the written description.' : ''}`
      : '';
  const aspect = brief.aspect;
  const aspectInfo = ASPECT_DESC[aspect] || ASPECT_DESC['1:1'];
  const benefitZh = brief.sellingPoints.length
    ? brief.sellingPoints.join('；')
    : category.fallbackBenefitZh;
  const benefitEn = translatedBenefits.points.join('; ');

  const dnaZh =
    workflow.id === 'series' || workflow.id === 'detail'
      ? `【视觉 DNA · 每一帧必须一致】固定色彩系统：${art.paletteZh}；固定光向与色温：${art.lightingZh}；固定镜头高度与透视：${cameraZh}；固定背景材质与道具家族：${art.propsZh}；固定排版锚点：${workflow.layoutZh}。商品结构、logo 位置与包装文字在所有帧中保持完全一致。`
      : '';
  const dnaEn =
    workflow.id === 'series' || workflow.id === 'detail'
      ? `VISUAL DNA (must match in every frame): fixed palette ${art.paletteEn}; fixed light direction and colour temperature ${art.lightingEn}; fixed camera height and perspective ${cameraEn}; fixed backdrop material and prop family ${art.propsEn}; fixed layout anchors ${workflow.layoutEn}. Keep the product structure, logo placement and packaging copy identical across all frames.`
      : '';

  const qualityZh = `${workflow.qualityZh}；高清商业成片，真实材质，边缘干净，细节锐利，无水印。`;
  const qualityEn = `${workflow.qualityEn}; high-resolution commercial finish, honest materials, clean edges, crisp detail, no watermark.`;

  const platformNoteZh =
    workflow.id === 'promo' ? PLATFORMS[brief.platform].textRuleZh : PLATFORMS[brief.platform].noteZh;
  const platformNoteEn =
    workflow.id === 'promo' ? PLATFORMS[brief.platform].textRuleEn : PLATFORMS[brief.platform].noteEn;

  const promptZh = [
    `【画面任务】${roleLineZh}为${brief.brandName ? `「${brief.brandName}」` : ''}「${brief.productName}」制作一张面向${PLATFORMS[brief.platform].nameZh}的${script.titleZh}。`,
    `【商品锁定】严格保持「${brief.productName}」的真实外形、比例、颜色、材质、logo 位置与包装文字；不改变结构，不增加不存在的配件、赠品或版本。${brief.referenceUrl ? '以用户提供的参考图为唯一商品依据，任何细节冲突时以参考图为准。' : ''}`,
    editBlockZh,
    `【卖点转译】用可见的画面线索表达这些卖点：${benefitZh}。重点线索：${visualCues.map((cue) => cue.zh).join('；')}。不要凭空添加数据、认证、奖章或效果对比。`,
    `【场景与叙事】${sceneZh}。${platformNoteZh}${brief.audience ? `整体气质面向${brief.audience}。` : ''}`,
    `【构图与镜头】${compositionZh}。${cameraZh}。${modelPresencePhrase(brief.modelPresence).zh}。`,
    `【光线与色彩】${art.lightingZh}。色彩以${art.paletteZh}为主，材质反射真实，阴影方向统一。`,
    `【材质与风格】${category.materialZh}的质感必须准确；整体是${style.nameZh}方向：${style.descZh}。`,
    textBlockZh,
    dnaZh,
    `【输出规格】画幅 ${aspect}（${aspectInfo.zh}），建议输出 ${size}；${qualityZh}`
  ]
    .filter(Boolean)
    .join('\n\n');

  const promptEn = [
    `TASK: ${roleLineEn} Brand: ${brief.brandName || 'not specified'}. Product: ${brief.productNameEn || brief.productName}. Platform: ${PLATFORMS[brief.platform].nameEn}.`,
    `PRODUCT LOCK: Preserve the exact shape, scale, colour, material, logo placement and packaging copy of ${brief.productNameEn || brief.productName}. Do not redesign it or add parts, gifts or variants that do not exist.${brief.referenceUrl ? ' Use the supplied reference image as the only source of product truth; the reference wins over any conflict.' : ''}`,
    editBlockEn,
    `SUBJECT & BENEFITS: Make these benefits visible: ${benefitEn}. Visual cues: ${visualCues.map((cue) => cue.en).join('; ')}. Never invent data, certificates, medals or before/after claims.`,
    `SCENE: ${sceneEn}.${brief.audienceEn || brief.audience ? ` The mood is for ${brief.audienceEn || 'the target audience'}.` : ''} ${platformNoteEn}`,
    `COMPOSITION & CAMERA: ${compositionEn}. ${cameraEn}. ${modelPresencePhrase(brief.modelPresence).en}.`,
    `LIGHT & COLOUR: ${art.lightingEn}. Build the frame around ${art.paletteEn}; keep reflections believable and the shadow direction consistent.`,
    `MATERIAL & ART DIRECTION: Render ${category.materialEn} with honest detail. Art direction: ${style.nameEn} — ${style.descEn}.`,
    textBlockEn,
    dnaEn,
    `OUTPUT: ${aspect} (${aspectInfo.en}), ${size} recommended. ${qualityEn}`
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    id: script.id,
    index: index + 1,
    roleZh: script.roleZh,
    roleEn: script.roleEn,
    titleZh: script.titleZh,
    titleEn: script.titleEn,
    purposeZh: script.purposeZh,
    purposeEn: script.purposeEn,
    aspect,
    copy: planCopy,
    eyebrow: planCopy.eyebrow,
    promptZh,
    promptEn,
    negativeZh: negativeZh.join('，'),
    negativeEn: negativeEn.join(', '),
    visualFocusZh: visualCues.map((cue) => cue.zh).join('；'),
    textMode: brief.textMode,
    generation: {
      mode: editRequested ? 'edit' : 'generate',
      aspectRatio: aspect,
      size,
      model: brief.model,
      promptZh,
      promptEn,
      imageUrls: brief.referenceUrl ? [brief.referenceUrl] : []
    }
  };
}

function buildNegative(brief, workflow) {
  const zh = NEGATIVE_BASE.map(([item]) => item);
  const en = NEGATIVE_BASE.map(([, item]) => item);
  zh.push(...workflow.negativeZh);
  en.push(...workflow.negativeEn);

  if (brief.textMode === 'in-image') {
    zh.push('错别字', '乱码文字', '多余文字', '错误字形');
    en.push('misspelled text', 'garbled characters', 'extra lettering', 'wrong glyphs');
  } else {
    zh.push('文字', '字母', '数字', '徽章');
    en.push('text', 'letters', 'numbers', 'badges');
  }

  if (brief.editInstruction || brief.editInstructionEn || brief.referenceUrl) {
    zh.push('改变未指定区域', '重新设计商品', '移动主体', '改变已有文字');
    en.push('changing unrequested areas', 'redesigning the product', 'moving the subject', 'altering existing copy');
  }

  const custom = brief.negativeCustom
    .split(/[,，\n；;]/)
    .map((item) => item.trim())
    .filter(Boolean);
  zh.push(...custom);
  en.push(...custom);

  return {
    zh: unique(zh).slice(0, 36),
    en: unique(en).slice(0, 36)
  };
}

function buildCopyZones(workflow) {
  return resolveCopyZone(workflow.id);
}

function scoreBrief(brief, workflow, category, compliance, translatedBenefits) {
  const tips = [];
  let completeness = 100;
  if (!brief.brandName) {
    completeness -= 12;
    tips.push({ id: 'brand', impact: 'brand', zh: '补充品牌名，画面与版式会更有归属感。' });
  }
  if (brief.sellingPoints.length < 2) {
    completeness -= 12;
    tips.push({ id: 'benefits', impact: 'clarity', zh: '至少写 2 个具体卖点，提示词才有可转译的视觉线索。' });
  }
  if (!brief.audience) {
    completeness -= 10;
    tips.push({ id: 'audience', impact: 'brand', zh: '补充目标人群，场景与模特气质会更准确。' });
  }
  if (!brief.brandColors) {
    completeness -= 8;
    tips.push({ id: 'colors', impact: 'consistency', zh: '填写品牌色（可带 HEX），有助于系列一致性。' });
  }
  if (!brief.offer && workflow.id === 'promo') {
    completeness -= 6;
    tips.push({ id: 'offer', impact: 'clarity', zh: '促销主图没有活动信息时，画面会缺少“现在买”的理由。' });
  }
  completeness = Math.max(35, completeness);

  let clarity = 100;
  if (brief.sellingPoints.length > 4) {
    clarity -= 8;
    tips.push({ id: 'too-many', impact: 'clarity', zh: '卖点超过 4 条会稀释重点，建议保留最强的 3 条。' });
  }
  if (!brief.scene && workflow.id !== 'white') {
    clarity -= 6;
    tips.push({ id: 'scene', impact: 'clarity', zh: '可补充一个具体场景，减少模型自由发挥。' });
  }
  if (brief.headline && brief.headline.length > 12) {
    clarity -= 8;
    tips.push({ id: 'headline', impact: 'layout', zh: '主标题偏长，移动端建议控制在 12 字以内。' });
  }
  if (brief.textMode === 'in-image') {
    clarity -= 4;
    tips.push({ id: 'text', impact: 'risk', zh: '中文画面文字建议后期叠加；模型写字仍需人工逐字校对。' });
  }
  if (!translatedBenefits.translated) {
    clarity -= 5;
    tips.push({
      id: 'en-benefit',
      impact: 'bilingual',
      zh: '英文卖点无法从中文自动完整转译，英文提示词使用了品类兜底；可在高级字段补充英文卖点。'
    });
  }
  if (brief.copyLanguage === 'en' && !brief.productNameEn) {
    tips.push({
      id: 'en-name',
      impact: 'bilingual',
      zh: '英文投放建议补充英文商品名，避免英文提示词里出现中文品牌名。'
    });
  }
  if (brief.scene && hasCJK(brief.scene) && !brief.sceneEn) {
    tips.push({
      id: 'en-scene',
      impact: 'bilingual',
      zh: '自定义中文场景不会逐字进入英文提示词；需要精确同步时补充英文场景。'
    });
  }
  if ((brief.editInstruction || brief.editInstructionEn) && !brief.referenceUrl) {
    clarity -= 5;
    tips.push({
      id: 'edit-no-url',
      impact: 'edit',
      zh: '原图修改需要 Flux Art 可访问的公网 HTTPS 图片 URL。当前只有提示词，无法直接提交 edit 任务。'
    });
  }
  if (brief.referenceUrl && !brief.editInstruction && !brief.editInstructionEn) {
    tips.push({
      id: 'edit-instruction',
      impact: 'edit',
      zh: '已提供参考图，但没有写修改要求；建议明确“只改背景/光线/局部”，避免模型重绘商品。'
    });
  }
  clarity = Math.max(40, clarity);

  let brandFit = 100;
  if (!brief.brandName) brandFit -= 18;
  if (!brief.brandColors) brandFit -= 16;
  if (!brief.audience) brandFit -= 14;
  if (!brief.offer && workflow.id === 'promo') brandFit -= 10;
  if (category.id === 'general') {
    brandFit -= 6;
    tips.push({ id: 'category', impact: 'brand', zh: '选择具体品类，材质、场景与合规提示会更准确。' });
  }
  brandFit = Math.max(40, brandFit);

  const penalty = compliance.flags.reduce((total, flag) => {
    if (flag.severity === 'high') return total + 22;
    if (flag.severity === 'medium') return total + 10;
    return total + 2;
  }, 0);
  const complianceScore = Math.max(30, 100 - penalty);

  const total = Math.round(
    completeness * 0.35 + clarity * 0.25 + brandFit * 0.2 + complianceScore * 0.2
  );

  return {
    total,
    grade: total >= 90 ? 'A' : total >= 78 ? 'B' : total >= 62 ? 'C' : 'D',
    dimensions: {
      completeness,
      clarity,
      brandFit,
      compliance: complianceScore
    },
    tips: tips.slice(0, 6)
  };
}

function buildConsistency(brief, workflow, art, style) {
  const anchors = [
    {
      key: 'product',
      labelZh: '商品锁定',
      labelEn: 'Product lock',
      valueZh: `「${brief.productName}」结构、比例、颜色、logo 位置与包装文字不变`,
      valueEn: `Exact structure, scale, colour, logo placement and packaging copy of ${brief.productNameEn || brief.productName}`
    },
    {
      key: 'palette',
      labelZh: '色彩系统',
      labelEn: 'Palette',
      valueZh: art.paletteZh,
      valueEn: art.paletteEn
    },
    {
      key: 'light',
      labelZh: '光向与色温',
      labelEn: 'Light',
      valueZh: art.lightingZh,
      valueEn: art.lightingEn
    },
    {
      key: 'camera',
      labelZh: '镜头与高度',
      labelEn: 'Camera',
      valueZh: workflow.cameraZh,
      valueEn: workflow.cameraEn
    },
    {
      key: 'background',
      labelZh: '背景材质',
      labelEn: 'Backdrop',
      valueZh: workflow.id === 'white' ? '无缝纯白背景，同一色温' : `${art.sceneZh}`,
      valueEn: workflow.id === 'white' ? 'seamless white sweep, same colour temperature' : art.sceneEn
    },
    {
      key: 'props',
      labelZh: '道具家族',
      labelEn: 'Prop family',
      valueZh: art.propsZh,
      valueEn: art.propsEn
    },
    {
      key: 'typography',
      labelZh: '版式锚点',
      labelEn: 'Typography anchors',
      valueZh: workflow.layoutZh,
      valueEn: workflow.layoutEn
    },
    {
      key: 'style',
      labelZh: '艺术方向',
      labelEn: 'Art direction',
      valueZh: `${style.nameZh}：${style.descZh}`,
      valueEn: `${style.nameEn}: ${style.descEn}`
    }
  ];

  return {
    anchors,
    protocolZh: [
      '先生成 01 主视觉，逐项确认商品结构、颜色、logo 与包装文字。',
      '把通过的 01 图片作为后续画面的参考图（edit 模式，公网 HTTPS URL），只改变景别、动作或场景位置。',
      '每个后续提示词都复制同一段「视觉 DNA」；不要只写“保持一致”，要写清楚光向、色温、背景材质、镜头高度和道具。',
      '文字统一在后期叠加，使用同一版式锚点；不要把模型生成的字当作最终排版。'
    ],
    protocolEn: [
      'Generate frame 01 first and sign off product structure, colour, logo and packaging copy.',
      'Use the approved frame as the reference image (edit mode, public HTTPS URL) for later frames; change only framing, gesture or scene position.',
      'Repeat the same Visual DNA paragraph in every prompt. Do not just say “keep it consistent”; specify light direction, colour temperature, backdrop, camera height and prop family.',
      'Set all typography in post-production with the same layout anchors; never treat model-generated type as final artwork.'
    ]
  };
}

function buildSystemPrompt(brief, workflow, category) {
  return [
    ...SYSTEM_RULES,
    '',
    `当前任务：为品牌「${brief.brandName || '未提供品牌名'}」的商品「${brief.productName}」制作${workflow.nameZh}，面向${PLATFORMS[brief.platform].nameZh}，画幅 ${brief.aspect}。`,
    `商品品类：${category.nameZh}。核心卖点：${brief.sellingPoints.join('；') || category.fallbackBenefitZh}。`,
    brief.editInstruction
      ? `这是原图修改任务：${brief.editInstruction}。必须保留原图中的商品结构、颜色、logo、包装文字、拍摄角度、主体位置和已有文字；只改变指定内容，未提到的区域保持不变。`
      : '',
    brief.offer ? `活动信息：${brief.offer}。只能使用真实活动信息，不得改写价格或虚构赠品。` : '未提供活动信息，不要自行编造折扣、赠品或限时。',
    `输出要求：先给一段可直接粘贴到豆包的中文提示词（不超过 700 字），再给两个同风格变体方向、负面元素清单和建议的迭代顺序。不要输出解释性寒暄。`
  ]
    .filter(Boolean)
    .join('\n');
}

function buildDoubaoMessage(brief, workflow, category, mainPrompt) {
  return [
    '请以电商视觉总监的身份，优化下面这段用于豆包图片生成的中文提示词。',
    '',
    `【品牌】${brief.brandName || '未提供'}`,
    `【商品】${brief.productName}（${category.nameZh}）`,
    `【平台】${PLATFORMS[brief.platform].nameZh}`,
    `【工作流】${workflow.nameZh}`,
    `【画幅】${brief.aspect}`,
    `【核心卖点】${brief.sellingPoints.join('；') || '按商品事实提炼'}`,
    `【目标人群】${brief.audience || '未提供'}`,
    `【活动信息】${brief.offer || '不编造促销信息'}`,
    `【文字方式】${brief.textMode === 'in-image' ? '画面内生成文字，需逐字校对' : brief.textMode === 'overlay' ? '画面不生成文字，后期叠加' : '不要文字'}`,
    brief.editInstruction ? `【原图修改】${brief.editInstruction}（只改指定内容，保留商品结构与已有文字）` : '',
    '',
    '【当前主提示词】',
    mainPrompt,
    '',
    '【输出格式】',
    '1. 一个优化后的主提示词（自然中文，按“主体/卖点/场景/构图/光线/色彩/文字/规格/避免”组织，不要写空泛形容词）。',
    '2. 两个可执行的变体方向，每个不超过 80 字。',
    '3. 需要避免的元素，逗号分隔。',
    '4. 迭代顺序：先改什么、后改什么，最多 4 步。',
    '',
    '【硬约束】不改变商品结构、颜色、logo 与包装文字；不虚构认证、销量、价格或医疗功效；中文画面文字必须逐字准确。'
  ].join('\n');
}

function buildStructuredJson(brief, workflow, assembly) {
  return JSON.stringify(
    {
      version: '1.0',
      workflow: workflow.id,
      platform: brief.platform,
      product: {
        name: brief.productName,
        nameEn: brief.productNameEn || null,
        brand: brief.brandName || null,
        category: brief.category,
        sellingPoints: brief.sellingPoints,
        sellingPointsEn: assembly.translatedBenefits.points
      },
      artDirection: {
        style: brief.style,
        palette: assembly.art.paletteEn,
        scene: assembly.art.sceneEn,
        composition: brief.compositionEn || (!hasCJK(brief.composition) ? brief.composition : null),
        lighting: assembly.art.lightingEn,
        camera: workflow.cameraEn,
        modelPresence: brief.modelPresence
      },
      copy: assembly.planCopy,
      edit: {
        requested: Boolean(brief.editInstruction || brief.editInstructionEn || brief.referenceUrl),
        instructionZh: brief.editInstruction || null,
        instructionEn: brief.editInstructionEn || null,
        referenceUrl: brief.referenceUrl || null
      },
      output: {
        aspect: brief.aspect,
        size: brief.size,
        textMode: brief.textMode,
        negative: assembly.negativeEn
      },
      visualDna: assembly.dnaEn || null
    },
    null,
    2
  );
}

function buildIterationPrompts(brief) {
  return [
    {
      labelZh: '只换背景',
      zh: '保持商品结构、光线、色温和构图完全不变，只把背景换成：____。不要移动商品，不要改变 logo 与包装文字。',
      labelEn: 'Change only the backdrop',
      en: 'Keep the product, lighting, colour temperature and composition exactly as they are. Change only the backdrop to: ____. Do not move the product or alter the logo or packaging copy.'
    },
    {
      labelZh: '去掉画面文字',
      zh: '保持所有画面元素不变，移除全部文字、字母、数字、水印和徽章，并在原位置保留干净负空间。',
      labelEn: 'Remove all type',
      en: 'Keep every visual element unchanged, remove all text, letters, numbers, watermarks and badges, and leave clean negative space where the type was.'
    },
    {
      labelZh: '加强商品一致性',
      zh: '以参考图为唯一商品依据，逐项对齐瓶型、比例、颜色、logo 位置和包装文字；不要美化或重新设计商品。',
      labelEn: 'Tighten product fidelity',
      en: 'Use the reference image as the only product source. Match the bottle shape, proportions, colour, logo placement and packaging copy item by item. Do not beautify or redesign the product.'
    },
    {
      labelZh: '生成同系列变体',
      zh: '沿用同一套光线、色温、背景材质、镜头高度和色彩系统，生成一个只改变景别的同系列画面；保持商品和版式锚点一致。',
      labelEn: 'Extend the series',
      en: 'Keep the same light, colour temperature, backdrop material, camera height and palette. Create a new frame in the same series by changing only the framing; keep the product and layout anchors identical.'
    }
  ];
}

export function optimize(input) {
  const brief = normalizeBrief(input);
  const workflow = WORKFLOWS[brief.workflow];
  const category = CATEGORIES[brief.category];
  const style = STYLES[brief.style];
  const platform = PLATFORMS[brief.platform];
  const translatedBenefits = translateBenefits(brief, category);
  const campaign = findCampaign(brief);
  const copyVariants = buildCopy(brief, workflow, category, style, translatedBenefits, campaign);
  const art = normalizeArtDirection(brief, workflow, category, style);
  const negative = buildNegative(brief, workflow);
  const visualCues = buildVisualCues(brief.sellingPoints);
  const size = brief.size;
  const aspect = brief.aspect;
  const copyZone = buildCopyZones(workflow);

  const plans = workflow.scripts.map((script, index) => {
    const planCopy = planCopyForRole(script, index, workflow, copyVariants, brief, category);
    return buildPlan({
      script,
      index,
      brief,
      workflow,
      category,
      style,
      art,
      copyVariants,
      translatedBenefits,
      planCopy,
      visualCues,
      negativeZh: negative.zh,
      negativeEn: negative.en,
      size
    });
  });

  const main = plans[0];
  const compliance = reviewCompliance(brief, workflow.id, copyVariants.active, category);
  const score = scoreBrief(brief, workflow, category, compliance, translatedBenefits);
  const consistency = buildConsistency(brief, workflow, art, style);
  const systemPrompt = buildSystemPrompt(brief, workflow, category);
  const doubaoMessage = buildDoubaoMessage(brief, workflow, category, main.promptZh);
  const dnaEn =
    workflow.id === 'series' || workflow.id === 'detail'
      ? `VISUAL DNA: fixed palette ${art.paletteEn}; fixed light ${art.lightingEn}; fixed camera ${workflow.cameraEn}; fixed backdrop and prop family ${art.propsEn}; fixed layout ${workflow.layoutEn}. Keep product structure, logo and packaging identical.`
      : null;
  const assembly = {
    translatedBenefits,
    art,
    negativeZh: negative.zh,
    negativeEn: negative.en,
    planCopy: main.copy,
    dnaEn
  };
  const structuredJson = buildStructuredJson(brief, workflow, assembly);
  const campaignNote = offerCampaignNote(brief, campaign);
  const copyZones = copyZone;
  const editRequested = Boolean(
    brief.editInstruction || brief.editInstructionEn || brief.referenceUrl
  );
  const editReady = Boolean(brief.referenceUrl);
  const editInstructionZh =
    brief.editInstruction ||
    (brief.referenceUrl
      ? '保持原图商品、构图、拍摄角度和已有文字不变，只优化背景、光线与整体质感。'
      : '');
  const editInstructionEn =
    brief.editInstructionEn ||
    (brief.referenceUrl
      ? 'Keep the product, composition, camera angle and existing copy unchanged; improve only the background, lighting and overall finish.'
      : '');

  const recommended = {
    model: brief.model,
    size,
    aspectRatio: aspect,
    mode: editRequested ? 'edit' : 'generate',
    imageUrls: brief.referenceUrl ? [brief.referenceUrl] : [],
    textInImage: brief.textMode === 'in-image',
    reasonZh: editRequested
      ? editReady
        ? '原图修改任务：优先选择支持 edit 的模型，用公网原图作为参考，只改变指定内容并保留商品结构。'
        : '原图修改提示词已生成，但还缺少 Flux Art 可访问的公网 HTTPS 原图。请先部署/配置 PUBLIC_BASE_URL，或粘贴已有公网图片 URL。'
      : brief.textMode === 'in-image'
        ? '画面内有文字时，优先选择文字渲染更稳的 GPT Image 2.6 Flare / GPT Image 2 系列，并保留人工逐字校对。'
        : '当前推荐以商业质感与版式稳定性为先；可在出图工坊切换到 Seedream、Nano Banana 等模型做 A/B 对比。',
    noteZh: '创建任务即可能扣除 Flux Art 积分；请先用 1K 小样验证提示词，再升级到 2K/4K 交付。'
  };

  return {
    version: '1.0',
    generatedAt: new Date().toISOString(),
    workflow: {
      id: workflow.id,
      index: workflow.index,
      nameZh: workflow.nameZh,
      nameEn: workflow.nameEn,
      taglineZh: workflow.taglineZh,
      taglineEn: workflow.taglineEn,
      objectiveZh: workflow.objectiveZh,
      objectiveEn: workflow.objectiveEn
    },
    platform,
    category: {
      id: category.id,
      nameZh: category.nameZh,
      nameEn: category.nameEn
    },
    style: {
      id: style.id,
      nameZh: style.nameZh,
      nameEn: style.nameEn
    },
    summary: {
      titleZh: `${workflow.nameZh} · ${brief.productName}`,
      titleEn: `${workflow.nameEn} · ${brief.productNameEn || brief.productName}`,
      directionZh: `${style.nameZh} × ${category.nameZh}；${art.paletteZh}`,
      directionEn: `${style.nameEn} × ${category.nameEn}; ${art.paletteEn}`,
      deliverableZh:
        workflow.id === 'detail'
          ? `6 张 ${aspect} 详情页脚本`
          : workflow.id === 'series'
            ? `3 张 ${aspect} 系列脚本`
            : `1 张 ${aspect} 主画面`,
      deliverableEn:
        workflow.id === 'detail'
          ? `6 ${aspect} PDP scripts`
          : workflow.id === 'series'
            ? `3 ${aspect} series scripts`
            : `1 ${aspect} key visual`
    },
    brief: {
      ...brief,
      sellingPointsEnUsed: translatedBenefits.points
    },
    copy: copyVariants.active,
    copyVariants,
    copyZone: {
      ...copyZones,
      noteZh: copyZones.zh,
      noteEn: copyZones.en
    },
    edit: {
      requested: editRequested,
      ready: editReady,
      instructionZh: editInstructionZh || null,
      instructionEn: editInstructionEn || null,
      referenceUrl: brief.referenceUrl || null,
      noteZh: editReady
        ? 'edit 模式已就绪：Flux Art 会读取公网原图，并按修改要求保留未指定区域。'
        : '缺少公网 HTTPS 原图：上传图仅本地预览，或尚未配置 PUBLIC_BASE_URL。'
    },
    prompts: {
      doubaoZh: main.promptZh,
      fluxEn: main.promptEn,
      negativeZh: negative.zh.join('，'),
      negativeEn: negative.en.join(', '),
      systemZh: systemPrompt,
      doubaoMessageZh: doubaoMessage,
      structuredJson,
      systemEn:
        'You are a senior e-commerce art director and prompt engineer. Preserve exact product structure, colour, material, logo and packaging copy. Turn benefits into visible cues. Use precise camera, light, composition and material language. Never invent claims, certificates, prices or medical effects. Keep the visual DNA identical across a series.'
    },
    plans,
    consistency: {
      ...consistency,
      copyAnchorsZh: workflow.layoutZh,
      copyAnchorsEn: workflow.layoutEn,
      referenceRuleZh: brief.referenceUrl
        ? '已提供参考图：生成时使用 edit 模式，并在提示词中声明以参考图为唯一商品依据。'
        : editRequested
          ? '原图修改任务还缺公网 HTTPS 原图；请部署/配置 PUBLIC_BASE_URL，或粘贴已有公网图片地址。'
          : '如需更强一致性，先生成 01，再把结果图片的公网 HTTPS 地址作为后续帧的参考图。'
    },
    compliance,
    score,
    recommended,
    iterationPrompts: buildIterationPrompts(brief),
    notes: {
      textRenderingZh:
        '中文文字仍是图片模型的薄弱项。商业交付建议：生成无字画面，用系统内的海报合成器叠字。',
      costZh: 'Flux Art 任务创建后按模型与参数扣积分；失败退款以 API 返回的 usage 字段为准。',
      legalZh: '合规检查是初筛，不构成法律意见。',
      campaignNoteZh: campaignNote,
      editZh: editRequested
        ? editReady
          ? '原图修改已就绪。建议先用 1K 小样验证“未指定区域是否保持不变”，再放大。'
          : '原图修改提示词已生成，但缺少公网 HTTPS 原图，暂时无法直接提交 Flux Art edit 任务。'
        : '如需修改已有图片，可上传原图并填写“只改背景/光线/局部”的要求。',
      seriesZh:
        workflow.id === 'series' || workflow.id === 'detail'
          ? '系列一致性来自约束，不是模型的记忆：固定视觉 DNA、固定镜头高度、固定光向，必要时使用参考图 edit 模式。'
          : '单张主图也建议保存提示词与参数，方便后续复用同一视觉系统。'
    },
    meta: {
      model: brief.model,
      aspect,
      size,
      textMode: brief.textMode,
      copyLanguage: brief.copyLanguage,
      referenceUrl: brief.referenceUrl || null,
      editRequested,
      editReady
    }
  };
}

export {
  WORKFLOWS,
  WORKFLOW_LIST,
  CATEGORIES,
  CATEGORY_LIST,
  STYLES,
  STYLE_LIST,
  PLATFORMS,
  PLATFORM_LIST
};
