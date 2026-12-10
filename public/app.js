import { api, ApiError, getStoredKey, storeKey, clearStoredKey } from './js/api.js';
import {
  $,
  $$,
  escapeHtml,
  copyText,
  downloadText,
  debounce,
  parseHexColors,
  statusLabel,
  truncate,
  safeFilename
} from './js/utils.js';
import { createComposer } from './js/composer.js';

const state = {
  meta: null,
  library: null,
  workflow: 'promo',
  category: 'beauty',
  result: null,
  activeTab: 'doubao',
  activePlan: 0,
  models: [],
  modelSource: 'fallback',
  selectedModel: '',
  hasServerKey: false,
  key: getStoredKey(),
  keyValidated: false,
  gallery: [],
  gen: {
    busy: false,
    controller: null,
    task: null
  },
  libraryFilter: 'all',
  libraryQuery: '',
  libraryVisible: 9,
  dirty: false,
  composer: null,
  toastTimer: null,
  uploaded: null,
  uploadBusy: false,
  uploadError: '',
  colorPicker: { selected: [] }
};

const els = {};
let optimizeOriginalLabel = '优化提示词';
let generateOriginalLabel = '生成图片';

const WORKFLOW_HINTS = {
  white: '白底图会把“无道具、无文字、结构准确”写进硬约束。',
  promo: '促销主图会在左侧或上方预留 35% 文案区，建议后期叠字。',
  scene: '场景图强调真实使用动作；手部结构是常见失误点。',
  series: '系列一致性会重复同一段视觉 DNA；先生成 01，再用参考图延展。',
  detail: '详情页会生成 6 屏脚本；建议先出首屏，再逐屏延展。'
};

const TEXT_MODE_LABEL = {
  overlay: '后期叠加',
  'in-image': '画面内生成',
  none: '完全无文字'
};

const EDIT_PRESETS = {
  background: {
    zh: '保持原图商品结构、构图、光线方向和所有已有文字完全不变，只把背景替换为干净的浅米色无缝摄影棚背景，保留自然接触阴影。',
    en: 'Keep the product structure, composition, light direction and all existing copy exactly unchanged. Replace only the background with a clean, seamless light-beige studio sweep, preserving the natural contact shadow.'
  },
  scene: {
    zh: '保持原图商品结构、拍摄角度和已有文字不变，只把环境替换为目标场景，并保留原图主光方向；不要改变商品颜色、logo 与包装文字。',
    en: 'Keep the product structure, camera angle and existing copy unchanged. Replace only the environment with the target scene, preserve the original key-light direction, and do not change product colour, logo or packaging copy.'
  },
  lighting: {
    zh: '保持商品、构图、背景和已有文字不变，只把光线调整为左前柔和窗光，色温约 5200K，阴影更柔，不改变商品本身的颜色。',
    en: 'Keep the product, composition, background and existing copy unchanged. Change only the lighting to soft front-left window light at about 5200K, with softer shadows; do not shift the product colour.'
  },
  color: {
    zh: '保持商品结构、构图、光线和已有文字不变，只调整画面主色调与背景色，商品本身的颜色、logo 和包装文字不变。',
    en: 'Keep product structure, composition, lighting and existing copy unchanged. Adjust only the overall colour grade and background colour; the product colour, logo and packaging copy must stay identical.'
  },
  local: {
    zh: '只修改原图中指定的局部区域：____。其余商品、文字、构图和背景保持不变，不改变未指定区域。',
    en: 'Change only this local area of the original image: ____. Keep the rest of the product, copy, composition and background untouched; do not alter unrequested areas.'
  },
  custom: { zh: '', en: '' }
};

const CATEGORY_PRODUCT = {
  digital: '/assets/product-headphones.svg',
  home: '/assets/product-candle.svg',
  food: '/assets/product-candle.svg',
  gift: '/assets/product-candle.svg',
  maternal: '/assets/product-candle.svg',
  appliance: '/assets/product-candle.svg',
  toys: '/assets/product-toy.svg'
};

const DEFAULT_PALETTES = {
  white: ['#E8E3D7', '#171511', '#0E5B4F'],
  promo: ['#FF5A36', '#D8FF3E', '#171511'],
  scene: ['#B7D8C2', '#D7C8AC', '#0E5B4F'],
  series: ['#C9B8FF', '#D8FF3E', '#171511'],
  detail: ['#F4C95D', '#0E5B4F', '#F5F1E8']
};

const BRAND_COLOR_LIMIT = 8;
const COLOR_PRESETS = [
  { hex: '#171511', name: '墨黑' },
  { hex: '#F5F1E8', name: '暖白' },
  { hex: '#F2E9DA', name: '米白' },
  { hex: '#D7C8AC', name: '沙色' },
  { hex: '#0E5B4F', name: '墨绿' },
  { hex: '#1F6F4A', name: '森林绿' },
  { hex: '#7FB79B', name: '鼠尾草绿' },
  { hex: '#D8FF3E', name: '荧光绿' },
  { hex: '#FF5A36', name: '珊瑚橙' },
  { hex: '#D9472E', name: '番茄红' },
  { hex: '#B3261E', name: '樱桃红' },
  { hex: '#E8B4B8', name: '玫瑰粉' },
  { hex: '#6E1F2B', name: '酒红' },
  { hex: '#F4C95D', name: '芥末黄' },
  { hex: '#E9A91E', name: '琥珀' },
  { hex: '#B5763D', name: '焦糖' },
  { hex: '#8ECAE6', name: '天蓝' },
  { hex: '#2C5C8F', name: '钴蓝' },
  { hex: '#1D3557', name: '海军蓝' },
  { hex: '#C9B8FF', name: '淡紫' },
  { hex: '#6C4AB6', name: '紫罗兰' },
  { hex: '#F3D7D5', name: '裸粉' },
  { hex: '#8A8F98', name: '石墨灰' },
  { hex: '#C9CDD2', name: '银灰' }
];

function cacheEls() {
  const ids = [
    'brief-form',
    'product-name',
    'brand-name',
    'category',
    'platform',
    'selling-points',
    'audience',
    'offer',
    'brand-colors',
    'open-color-picker',
    'color-picker-dot',
    'color-picker-label',
    'color-dialog',
    'color-preset-grid',
    'color-selected-count',
    'color-custom-input',
    'color-custom-hex',
    'color-add-custom',
    'color-clear',
    'color-selected-row',
    'color-apply',
    'color-cancel',
    'workflow',
    'aspect',
    'text-mode',
    'style',
    'model-presence',
    'scene',
    'props',
    'lighting',
    'composition',
    'product-name-en',
    'selling-points-en',
    'audience-en',
    'offer-en',
    'scene-en',
    'headline',
    'subheadline',
    'badge',
    'cta',
    'size',
    'negative-custom',
    'upload-dropzone',
    'image-upload',
    'upload-empty',
    'upload-preview',
    'upload-preview-img',
    'upload-status',
    'upload-status-text',
    'upload-remove',
    'edit-preset',
    'edit-instruction',
    'edit-instruction-en',
    'reference-url',
    'result-edit-badge',
    'edit-readiness',
    'optimize-btn',
    'strategy-workflow',
    'strategy-poster',
    'strategy-badge',
    'strategy-aspect',
    'strategy-product',
    'strategy-eyebrow',
    'strategy-headline',
    'strategy-subheadline',
    'strategy-brand',
    'strategy-platform',
    'strategy-category',
    'strategy-style',
    'strategy-text-mode',
    'strategy-palette',
    'strategy-score',
    'strategy-score-note',
    'strategy-hint',
    'output',
    'result-workflow',
    'result-deliverable',
    'result-title',
    'result-direction',
    'result-score-ring',
    'result-score-value',
    'prompt-meta',
    'prompt-content',
    'copy-system-btn',
    'copy-message-btn',
    'copy-prompt-btn',
    'download-prompt-btn',
    'compliance-summary',
    'compliance-list',
    'dna-list',
    'tips-list',
    'reoptimize',
    'export-json',
    'connection-chip',
    'connection-text',
    'connection-note',
    'connection-note-text',
    'open-key-inline',
    'model-select',
    'model-source',
    'model-note',
    'size-select',
    'aspect-select',
    'prompt-lang',
    'reference-url-output',
    'refresh-models',
    'generate-btn',
    'gen-status',
    'gen-status-title',
    'gen-status-detail',
    'gen-stop',
    'image-empty',
    'result-gallery',
    'gallery-foot',
    'demo-compose',
    'demo-compose-2',
    'plans-title',
    'plans-note',
    'plans-grid',
    'library-filters',
    'library-search',
    'library-grid',
    'library-more',
    'library-count',
    'library-dialog',
    'library-dialog-content',
    'key-dialog',
    'key-form',
    'flux-key',
    'remember-key',
    'key-status-card',
    'key-status-title',
    'key-status-detail',
    'test-key',
    'save-key',
    'clear-key',
    'toast',
    'copy-curl',
    'copy-git-commands',
    'curl-example',
    'git-commands'
  ];
  for (const id of ids) els[id] = document.getElementById(id);
}

function showToast(message, type = 'info') {
  const toast = els.toast;
  if (!toast) return;
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.className = `toast is-visible${type === 'error' ? ' is-error' : ''}`;
  state.toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, type === 'error' ? 6200 : 3400);
}

function scrollToElement(element) {
  if (!element) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('浏览器无法读取这个文件。'));
    reader.readAsDataURL(file);
  });
}

function setUploadStatus(kind, text) {
  const status = els['upload-status'];
  if (!status) return;
  status.classList.remove('is-ready', 'is-warning', 'is-error', 'is-loading');
  if (kind === 'ready') status.classList.add('is-ready');
  else if (kind === 'warning') status.classList.add('is-warning');
  else if (kind === 'error') status.classList.add('is-error');
  else if (kind === 'loading') status.classList.add('is-loading');
  if (els['upload-status-text']) els['upload-status-text'].textContent = text;
}

function updateUploadStatus() {
  const removeButton = els['upload-remove'];
  if (removeButton) removeButton.classList.toggle('is-hidden', !state.uploaded);
  const preview = els['upload-preview'];
  const empty = els['upload-empty'];
  if (state.uploaded) {
    preview?.classList.remove('is-hidden');
    empty?.classList.add('is-hidden');
    if (els['upload-preview-img'] && !els['upload-preview-img'].src) {
      els['upload-preview-img'].src = state.uploaded.previewUrl || '';
    }
  } else if (!state.uploadBusy) {
    preview?.classList.add('is-hidden');
    empty?.classList.remove('is-hidden');
  }

  if (state.uploadBusy) {
    setUploadStatus('loading', '正在上传到本地服务；原图只存于内存，不会写入 Git 仓库。');
    return;
  }
  if (state.uploadError) {
    setUploadStatus('error', state.uploadError);
    return;
  }
  if (state.uploaded?.publicUrl) {
    setUploadStatus('ready', '已生成公网地址，可直接用于 Flux Art edit；上传图会在 1 小时后过期。');
    return;
  }
  if (/^https:\/\//i.test(readValue('reference-url'))) {
    setUploadStatus('ready', '已填写公网原图 URL，生成时会使用 edit 模式。');
    return;
  }
  if (state.uploaded) {
    setUploadStatus(
      'warning',
      '本地预览已就绪。Flux Art 需要公网 HTTPS 原图；当前未配置 PUBLIC_BASE_URL，暂时无法直接提交 edit。部署到公网或在上方填入公网 URL 即可。'
    );
    return;
  }
  if (state.meta?.app?.uploadPublicReady) {
    setUploadStatus(
      'info',
      `可选：上传已有图片。公网地址已配置（${state.meta.app.uploadPublicHost || 'HTTPS'}），上传后可直接用于 Flux Art edit。`
    );
    return;
  }
  setUploadStatus(
    'info',
    '可选：上传已有图片，或填写公网原图 URL。上传图只存于服务端内存，并会在 1 小时后过期。'
  );
}

function applyEditPreset(preset) {
  const config = EDIT_PRESETS[preset];
  if (!config || preset === 'custom') {
    if (els['edit-preset']) els['edit-preset'].value = 'custom';
    return;
  }
  if (els['edit-instruction']) els['edit-instruction'].value = config.zh;
  if (els['edit-instruction-en']) els['edit-instruction-en'].value = config.en;
  if (els['edit-preset']) els['edit-preset'].value = preset;
  markDirty();
}

async function handleImageFile(file) {
  if (!file || state.uploadBusy) return;
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowed.has(file.type)) {
    showToast('仅支持 JPG / PNG / WebP 图片。', 'error');
    return;
  }
  const maxBytes = state.meta?.app?.maxUploadBytes || 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    showToast(`图片不能超过 ${Math.round(maxBytes / 1024 / 1024)}MB。`, 'error');
    return;
  }

  state.uploadBusy = true;
  state.uploadError = '';
  if (els['upload-dropzone']) els['upload-dropzone'].classList.add('is-busy');
  setUploadStatus('loading', '正在读取并上传原图…');
  let dataUrl;
  try {
    dataUrl = await readFileAsDataUrl(file);
    const preview = els['upload-preview'];
    const empty = els['upload-empty'];
    if (els['upload-preview-img']) els['upload-preview-img'].src = dataUrl;
    preview?.classList.remove('is-hidden');
    empty?.classList.add('is-hidden');
    const result = await api.upload({
      filename: file.name,
      mimeType: file.type,
      dataUrl
    });
    const upload = result.upload;
    state.uploaded = upload;
    if (els['upload-preview-img'] && upload.previewUrl) {
      els['upload-preview-img'].src = upload.previewUrl;
    }
    if (upload.publicUrl && els['reference-url']) {
      els['reference-url'].value = upload.publicUrl;
    }
    if (!els['edit-instruction'].value && !els['edit-instruction-en'].value) {
      applyEditPreset('background');
    }
    state.uploadBusy = false;
    updateUploadStatus();
    markDirty();
    showToast(
      upload.publicReady
        ? '原图已上传，并生成公网参考地址。'
        : '原图已上传，本地预览可用；当前需要公网 URL 才能直接编辑出图。'
    );
  } catch (error) {
    state.uploadBusy = false;
    state.uploaded = null;
    state.uploadError = error.message || '上传失败。';
    if (els['upload-preview-img']) els['upload-preview-img'].removeAttribute('src');
    els['upload-preview']?.classList.add('is-hidden');
    els['upload-empty']?.classList.remove('is-hidden');
    setUploadStatus('error', error.message || '上传失败。');
    showToast(error.message || '上传失败。', 'error');
  } finally {
    state.uploadBusy = false;
    els['upload-dropzone']?.classList.remove('is-busy');
    if (els['image-upload']) els['image-upload'].value = '';
    updateUploadStatus();
  }
}

function clearUploadState({ silent = false, clearReference = false } = {}) {
  const oldPublicUrl = state.uploaded?.publicUrl;
  state.uploaded = null;
  state.uploadError = '';
  if (els['upload-preview-img']) els['upload-preview-img'].removeAttribute('src');
  els['upload-preview']?.classList.add('is-hidden');
  els['upload-empty']?.classList.remove('is-hidden');
  if (
    els['reference-url'] &&
    (clearReference || (oldPublicUrl && els['reference-url'].value === oldPublicUrl))
  ) {
    els['reference-url'].value = '';
  }
  if (els['edit-instruction']) els['edit-instruction'].value = '';
  if (els['edit-instruction-en']) els['edit-instruction-en'].value = '';
  if (els['edit-preset']) els['edit-preset'].value = 'custom';
  updateUploadStatus();
  if (!silent) {
    markDirty();
    showToast('已移除原图与修改要求。');
  }
}

function removeUpload() {
  if (state.uploadBusy) return;
  clearUploadState();
}

function setOptions(select, items, labelFn, valueKey = 'id') {
  if (!select) return;
  select.innerHTML = '';
  for (const item of items) {
    const option = document.createElement('option');
    option.value = typeof item === 'string' ? item : item[valueKey];
    option.textContent = labelFn(item);
    select.appendChild(option);
  }
}

function populateSelects() {
  const meta = state.meta;
  setOptions(els.category, meta.categories, (item) => item.nameZh);
  setOptions(els.platform, meta.platforms, (item) => item.nameZh);
  setOptions(els.workflow, meta.workflows, (item) => `${item.index} · ${item.nameZh}`);
  setOptions(els.aspect, meta.aspects, (item) => item);
  setOptions(els.style, meta.styles, (item) => item.nameZh);
  setOptions(els.aspectSelect, meta.aspects, (item) => item);
  setOptions(els['model-presence'], [
    { id: 'none', nameZh: '不出现人物' },
    { id: 'hand', nameZh: '一只手入镜' },
    { id: 'model', nameZh: '真人模特' }
  ], (item) => item.nameZh);

  state.models = meta.fallbackModels || [];
  state.modelSource = 'fallback';
  renderModelOptions();
}

function readValue(id) {
  return els[id]?.value?.trim() || '';
}

function checkedCopyLanguage() {
  return document.querySelector('input[name="copyLanguage"]:checked')?.value || 'zh';
}

function currentWorkflow() {
  return state.meta?.workflows.find((item) => item.id === els.workflow.value) || state.meta?.workflows[0] || null;
}

function currentCategory() {
  return state.meta?.categories.find((item) => item.id === els.category.value) || state.meta?.categories[0] || null;
}

function currentStyle() {
  return state.meta?.styles.find((item) => item.id === els.style.value) || state.meta?.styles[0] || null;
}

function currentPlatform() {
  return state.meta?.platforms.find((item) => item.id === els.platform.value) || state.meta?.platforms[0] || null;
}

function sellingPoints() {
  return readValue('selling-points')
    .split(/\n|；|;/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5);
}

function sellingPointsEn() {
  return readValue('selling-points-en')
    .split(/\n|；|;/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5);
}

function initializeEmptyForm() {
  if (!state.meta) return;
  const workflow =
    state.meta.workflows.find((item) => item.id === 'promo') ||
    state.meta.workflows[0];
  if (!workflow) return;
  els.workflow.value = workflow.id;
  els.category.value = 'beauty';
  els.platform.value = 'taobao';
  els.aspect.value = workflow.defaultAspect;
  els.style.value = workflow.defaultStyle;
  els['model-presence'].value = workflow.defaultModelPresence;
  els['text-mode'].value = 'overlay';
  state.workflow = workflow.id;
  state.category = 'beauty';
  state.dirty = false;
  updateWorkflowSelection();
  updateStrategy();
  updateUploadStatus();
  updateColorTrigger();
}

function applyDemo(demoId, { silent = false } = {}) {
  const demo = state.meta?.demoBriefs.find((item) => item.id === demoId);
  if (!demo) return;
  if (state.uploadBusy) {
    showToast('原图仍在上传，请稍后再载入示例。', 'error');
    return;
  }
  clearUploadState({ silent: true, clearReference: true });
  const brief = demo.brief;
  const values = {
    'product-name': brief.productName,
    'brand-name': brief.brandName,
    category: brief.category,
    platform: brief.platform,
    workflow: brief.workflow,
    aspect: brief.aspect,
    'text-mode': brief.textMode,
    style: brief.style,
    'model-presence': brief.modelPresence,
    'brand-colors': brief.brandColors,
    'selling-points': (brief.sellingPoints || []).join('\n'),
    audience: brief.audience,
    offer: brief.offer,
    scene: brief.scene,
    props: brief.props,
    lighting: brief.lighting,
    composition: brief.composition,
    'product-name-en': brief.productNameEn,
    'selling-points-en': (brief.sellingPointsEn || []).join('\n'),
    'audience-en': brief.audienceEn,
    'offer-en': brief.offerEn,
    'scene-en': brief.sceneEn,
    'reference-url': brief.referenceUrl || '',
    'edit-instruction': brief.editInstruction || '',
    'edit-instruction-en': brief.editInstructionEn || '',
    headline: brief.headline,
    subheadline: brief.subheadline,
    badge: brief.badge,
    cta: brief.cta,
    size: brief.size,
    'negative-custom': brief.negativeCustom
  };

  for (const [id, value] of Object.entries(values)) {
    if (!els[id]) continue;
    els[id].value = value || '';
  }

  const language = brief.copyLanguage === 'en' ? 'en' : 'zh';
  const radio = document.querySelector(`input[name="copyLanguage"][value="${language}"]`);
  if (radio) radio.checked = true;

  state.workflow = brief.workflow;
  state.category = brief.category;
  state.dirty = Boolean(state.result);
  updateWorkflowSelection();
  updateStrategy();
  updateUploadStatus();
  updateColorTrigger();
  if (!silent) showToast(`已载入「${demo.labelZh}」示例简报`);
}

function updateWorkflowSelection() {
  if (!els.workflow) return;
  const value = els.workflow.value;
  state.workflow = value;
  $$('.workflow-card').forEach((card) => {
    card.classList.toggle('is-selected', card.dataset.workflow === value);
  });
}

function handleWorkflowChange() {
  const workflow = currentWorkflow();
  if (!workflow) return;
  state.workflow = workflow.id;
  els.aspect.value = workflow.defaultAspect;
  els.style.value = workflow.defaultStyle;
  els['model-presence'].value = workflow.defaultModelPresence;
  els['text-mode'].value = workflow.id === 'white' ? 'none' : 'overlay';
  updateWorkflowSelection();
  markDirty();
  updateStrategy();
}

function markDirty() {
  if (!state.result) return;
  state.dirty = true;
  if (els['strategy-score-note']) {
    els['strategy-score-note'].textContent = '简报已修改，重新优化后更新评分';
  }
}

function previewHeadline() {
  const custom = readValue('headline');
  if (custom) return custom;
  const product = readValue('product-name') || '你的商品';
  const offer = readValue('offer');
  const points = sellingPoints();
  switch (els.workflow.value) {
    case 'white':
      return product;
    case 'promo':
      if (/双11|双十一|11\.11/i.test(offer)) return '双11 限定';
      if (/双12|双十二|12\.12/i.test(offer)) return '双12 加场';
      if (/618/i.test(offer)) return '618 抢先购';
      if (/买一送一|买赠/.test(offer)) return '买一送一';
      if (offer) return '限时好物';
      return points[0] ? truncate(points[0], 12) : '焕新登场';
    case 'scene':
      return '把日常，过成喜欢的样子';
    case 'series':
      return '同一种质感，三种表达';
    case 'detail':
      return '好状态，从这一件开始';
    default:
      return product;
  }
}

function previewSubheadline() {
  const custom = readValue('subheadline');
  if (custom) return custom;
  const points = sellingPoints();
  if (points[0]) return points[0];
  if (readValue('offer')) return readValue('offer');
  if (readValue('brand-name')) return readValue('brand-name');
  return '把卖点，变成看得见的画面。';
}

function previewBadge() {
  const custom = readValue('badge');
  if (custom) return custom;
  const workflow = els.workflow.value;
  const offer = readValue('offer');
  if (workflow === 'white') return 'WHITE BG';
  if (/双11|双十一|11\.11/i.test(offer)) return '11.11';
  if (/618/i.test(offer)) return '618';
  if (/买一送一|买赠/.test(offer)) return 'BOGO';
  if (/新品|首发|上新/.test(offer)) return 'NEW';
  if (offer) return 'LIMITED';
  return 'CAMPAIGN';
}

function normalizeBrandHex(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let hex = raw.startsWith('#') ? raw : `#${raw}`;
  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    hex = `#${hex
      .slice(1)
      .split('')
      .map((char) => `${char}${char}`)
      .join('')}`;
  }
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : null;
}

function brandColorsFromField() {
  return parseHexColors(readValue('brand-colors')).slice(0, BRAND_COLOR_LIMIT);
}

function updateColorTrigger() {
  const colors = brandColorsFromField();
  if (els['color-picker-label']) {
    els['color-picker-label'].textContent = colors.length ? `已选 ${colors.length}` : '选色';
  }
  if (els['open-color-picker']) {
    els['open-color-picker'].title = colors.length
      ? `品牌色：${colors.join(', ')}`
      : '选择一个或多个品牌色';
  }
  const dot = els['color-picker-dot'];
  if (!dot) return;
  if (!colors.length) {
    dot.style.background = '';
    return;
  }
  if (colors.length === 1) {
    dot.style.background = colors[0];
    return;
  }
  const stops = colors
    .map((color, index) => {
      const start = Math.round((index / colors.length) * 360);
      const end = Math.round(((index + 1) / colors.length) * 360);
      return `${color} ${start}deg ${end}deg`;
    })
    .join(', ');
  dot.style.background = `conic-gradient(${stops})`;
}

function renderColorPicker() {
  const selected = state.colorPicker.selected;
  if (els['color-selected-count']) {
    els['color-selected-count'].textContent = `${selected.length} / ${BRAND_COLOR_LIMIT}`;
  }
  if (els['color-preset-grid']) {
    els['color-preset-grid'].innerHTML = COLOR_PRESETS.map(({ hex, name }) => {
      const active = selected.includes(hex);
      return `<button class="color-preset${active ? ' is-selected' : ''}" type="button" style="--swatch:${hex}" data-color="${hex}" aria-label="${escapeHtml(name)} ${hex}" aria-pressed="${active}" title="${escapeHtml(name)} ${hex}"></button>`;
    }).join('');
  }
  if (els['color-selected-row']) {
    els['color-selected-row'].innerHTML = selected.length
      ? selected
          .map(
            (hex) =>
              `<span class="color-chip"><span class="color-chip-dot" style="--swatch:${hex}"></span><span>${hex}</span><button type="button" data-remove-color="${hex}" aria-label="移除 ${hex}">×</button></span>`
          )
          .join('')
      : '<span class="color-empty">还没有选择颜色</span>';
  }
  if (els['color-clear']) els['color-clear'].disabled = !selected.length;
  if (els['color-apply']) {
    els['color-apply'].textContent = selected.length
      ? `应用 ${selected.length} 个颜色`
      : '应用颜色';
  }
}

function openColorPicker() {
  if (!els['color-dialog']) return;
  state.colorPicker.selected = brandColorsFromField();
  const seed = state.colorPicker.selected[0] || '#FF5A36';
  if (els['color-custom-input']) els['color-custom-input'].value = seed;
  if (els['color-custom-hex']) els['color-custom-hex'].value = seed;
  renderColorPicker();
  if (!els['color-dialog'].open) els['color-dialog'].showModal();
}

function addPickerColor(value) {
  const hex = normalizeBrandHex(value);
  if (!hex) {
    showToast('请输入有效的 HEX 颜色，例如 #FF5A36。', 'error');
    return false;
  }
  if (state.colorPicker.selected.includes(hex)) {
    showToast('这个颜色已经选过了。');
    return false;
  }
  if (state.colorPicker.selected.length >= BRAND_COLOR_LIMIT) {
    showToast(`最多选择 ${BRAND_COLOR_LIMIT} 个品牌色。`, 'error');
    return false;
  }
  state.colorPicker.selected.push(hex);
  renderColorPicker();
  return true;
}

function addCustomPickerColor() {
  const raw = els['color-custom-hex']?.value || els['color-custom-input']?.value || '';
  const hex = normalizeBrandHex(raw);
  if (!hex) {
    els['color-custom-hex']?.focus();
    showToast('请输入有效的 HEX 颜色，例如 #FF5A36。', 'error');
    return;
  }
  if (addPickerColor(hex)) {
    if (els['color-custom-input']) els['color-custom-input'].value = hex;
    if (els['color-custom-hex']) els['color-custom-hex'].value = hex;
  }
}

function bindColorPicker() {
  if (!els['open-color-picker'] || !els['color-dialog']) return;

  els['open-color-picker'].addEventListener('click', openColorPicker);
  els['brand-colors'].addEventListener('input', updateColorTrigger);

  els['color-preset-grid']?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-color]');
    if (!button) return;
    const hex = button.dataset.color;
    const index = state.colorPicker.selected.indexOf(hex);
    if (index >= 0) {
      state.colorPicker.selected.splice(index, 1);
      renderColorPicker();
    } else {
      addPickerColor(hex);
    }
  });

  els['color-selected-row']?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-color]');
    if (!button) return;
    state.colorPicker.selected = state.colorPicker.selected.filter(
      (hex) => hex !== button.dataset.removeColor
    );
    renderColorPicker();
  });

  els['color-custom-input']?.addEventListener('input', () => {
    if (els['color-custom-hex']) {
      els['color-custom-hex'].value = els['color-custom-input'].value.toUpperCase();
    }
  });

  els['color-custom-hex']?.addEventListener('input', () => {
    const hex = normalizeBrandHex(els['color-custom-hex'].value);
    if (hex && els['color-custom-input']) els['color-custom-input'].value = hex;
  });

  els['color-custom-hex']?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustomPickerColor();
    }
  });

  els['color-add-custom']?.addEventListener('click', addCustomPickerColor);

  els['color-clear']?.addEventListener('click', () => {
    state.colorPicker.selected = [];
    renderColorPicker();
  });

  els['color-apply']?.addEventListener('click', () => {
    const colors = [...state.colorPicker.selected];
    if (els['brand-colors']) {
      els['brand-colors'].value = colors.join(', ');
      els['brand-colors'].dispatchEvent(new Event('input', { bubbles: true }));
    }
    els['color-dialog'].close();
    updateColorTrigger();
    showToast(colors.length ? `已应用 ${colors.length} 个品牌色。` : '已清空品牌色。');
  });

  els['color-cancel']?.addEventListener('click', () => els['color-dialog'].close());
  updateColorTrigger();
}

function updateStrategy() {
  if (!state.meta) return;
  const workflow = currentWorkflow();
  const category = currentCategory();
  const style = currentStyle();
  const platform = currentPlatform();
  if (!workflow || !category || !style || !platform) return;

  const hasContent = Boolean(
    readValue('product-name') ||
      readValue('brand-name') ||
      sellingPoints().length ||
      readValue('offer') ||
      readValue('headline') ||
      readValue('subheadline')
  );
  const brand = readValue('brand-name') || 'YOUR BRAND';
  const headline = hasContent ? previewHeadline() : '等待你的商品';
  const subheadline = hasContent
    ? previewSubheadline()
    : '填写左侧简报，右侧实时预览。';
  const badge = hasContent ? previewBadge() : 'LIVE PREVIEW';
  const aspect = els.aspect.value;
  const textMode = els['text-mode'].value;

  els['strategy-workflow'].textContent = workflow.nameZh;
  els['strategy-badge'].textContent = badge;
  els['strategy-aspect'].textContent = aspect;
  els['strategy-headline'].textContent = headline;
  els['strategy-subheadline'].textContent = subheadline;
  els['strategy-brand'].textContent = brand;
  els['strategy-eyebrow'].textContent = hasContent
    ? `${workflow.shortEn.toUpperCase()} / ${workflow.index}`
    : 'LIVE BRIEF / EMPTY';
  els['strategy-platform'].textContent = platform.nameZh;
  els['strategy-category'].textContent = category.nameZh;
  els['strategy-style'].textContent = style.nameZh;
  els['strategy-text-mode'].textContent = TEXT_MODE_LABEL[textMode] || textMode;
  els['strategy-hint'].textContent = WORKFLOW_HINTS[workflow.id] || '';
  els['strategy-poster'].dataset.workflow = workflow.id;
  els['strategy-poster'].dataset.category = category.id;
  els['strategy-product'].src = CATEGORY_PRODUCT[category.id] || '/assets/product-serum.svg';

  const customColors = parseHexColors(readValue('brand-colors'));
  const colors = [...customColors];
  for (const fallback of DEFAULT_PALETTES[workflow.id] || DEFAULT_PALETTES.promo) {
    if (colors.length >= 4) break;
    if (!colors.includes(fallback)) colors.push(fallback);
  }
  els['strategy-palette'].innerHTML = colors
    .slice(0, 4)
    .map((color) => `<i style="--swatch:${escapeHtml(color)}"></i>`)
    .join('');

  if (state.result) {
    els['strategy-score'].textContent = state.result.score.total;
    els['strategy-score-note'].textContent = state.dirty
      ? '简报已修改，重新优化后更新评分'
      : '已优化 · 查看下方提示词与合规初筛';
  } else {
    els['strategy-score'].textContent = '--';
    els['strategy-score-note'].textContent = '优化后显示可执行性、品牌一致性与合规评分';
  }
}

function collectBrief() {
  const productName = readValue('product-name');
  if (!productName) {
    els['product-name'].focus();
    showToast('先填写商品名称，提示词才有主体。', 'error');
    return null;
  }

  return {
    productName,
    productNameEn: readValue('product-name-en'),
    brandName: readValue('brand-name'),
    category: els.category.value,
    workflow: els.workflow.value,
    platform: els.platform.value,
    style: els.style.value,
    sellingPoints: sellingPoints(),
    sellingPointsEn: sellingPointsEn(),
    audience: readValue('audience'),
    audienceEn: readValue('audience-en'),
    offer: readValue('offer'),
    offerEn: readValue('offer-en'),
    brandColors: readValue('brand-colors'),
    scene: readValue('scene'),
    sceneEn: readValue('scene-en'),
    props: readValue('props'),
    lighting: readValue('lighting'),
    composition: readValue('composition'),
    headline: readValue('headline'),
    subheadline: readValue('subheadline'),
    badge: readValue('badge'),
    cta: readValue('cta'),
    modelPresence: els['model-presence'].value,
    aspect: els.aspect.value,
    size: els.size.value,
    textMode: els['text-mode'].value,
    copyLanguage: checkedCopyLanguage(),
    negativeCustom: readValue('negative-custom'),
    referenceUrl: readValue('reference-url') || state.uploaded?.publicUrl || '',
    editInstruction: readValue('edit-instruction'),
    editInstructionEn: readValue('edit-instruction-en')
  };
}

function setOptimizeBusy(busy) {
  const button = els['optimize-btn'];
  if (!button) return;
  const label = button.querySelector('span:first-child');
  if (label && !button.dataset.originalLabel) {
    button.dataset.originalLabel = label.textContent;
    optimizeOriginalLabel = label.textContent;
  }
  button.disabled = busy;
  button.setAttribute('aria-busy', String(busy));
  if (label) label.textContent = busy ? '正在优化…' : optimizeOriginalLabel;
}

async function runOptimize() {
  if (!state.meta) {
    showToast('工作台还在加载，请稍后。', 'error');
    return;
  }
  if (state.gen.busy) {
    showToast('正在出图，请先完成或停止当前任务。', 'error');
    return;
  }
  const brief = collectBrief();
  if (!brief) return;

  setOptimizeBusy(true);
  try {
    const result = await api.optimize(brief);
    state.result = result;
    state.activePlan = 0;
    state.activeTab = 'doubao';
    state.dirty = false;
    renderOutput(true);
    showToast('提示词已优化：豆包中文、Flux 英文与视觉 DNA 已生成。');
    if (state.hasServerKey || state.key) refreshModels({ silent: true });
  } catch (error) {
    showToast(error.message || '优化失败，请检查输入。', 'error');
    if (error.details) console.warn('Optimize details', error.details);
  } finally {
    setOptimizeBusy(false);
  }
}

function getActivePlan() {
  return state.result?.plans?.[state.activePlan] || null;
}

function renderOutput(shouldScroll = false) {
  if (!state.result) return;
  const result = state.result;
  const plan = getActivePlan();

  els['result-workflow'].textContent = result.workflow.nameZh;
  els['result-deliverable'].textContent = result.summary.deliverableZh;
  els['result-title'].textContent = result.summary.titleZh;
  els['result-direction'].textContent = result.summary.directionZh;
  if (els['result-edit-badge']) {
    const edit = result.edit;
    els['result-edit-badge'].hidden = !edit?.requested;
    if (edit?.requested) {
      els['result-edit-badge'].textContent = edit.ready ? '原图修改 · 就绪' : '原图修改 · 缺公网图';
      els['result-edit-badge'].classList.toggle('warn', !edit.ready);
    }
  }

  animateScore(result.score.total);
  els['strategy-score'].textContent = result.score.total;
  els['strategy-score-note'].textContent = '已优化 · 查看下方提示词与合规初筛';

  els['plans-title'].textContent =
    result.workflow.id === 'detail'
      ? '6 屏详情页脚本'
      : result.workflow.id === 'series'
        ? '3 帧系列脚本'
        : '单幅主画面';
  els['plans-note'].textContent =
    result.workflow.id === 'detail' || result.workflow.id === 'series'
      ? '点击「用此分镜」切换出图脚本；所有分镜共享同一段视觉 DNA，可逐张生成。'
      : '这张脚本自带商品锁定、视觉 DNA 与负面词；可复制或直接出图。';

  renderPrompt();
  renderCompliance();
  renderDna();
  renderTips();
  renderPlans();
  renderGenerator();
  updateStrategy();

  els.output.classList.remove('is-hidden');
  if (shouldScroll) {
    setTimeout(() => scrollToElement(els.output), 40);
  }
}

function animateScore(target) {
  const ring = els['result-score-ring'];
  const value = els['result-score-value'];
  if (!ring || !value) return;
  const to = Number(target) || 0;
  const start = performance.now();
  const duration = 650;
  const from = 0;
  function frame(now) {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const current = Math.round(from + (to - from) * eased);
    ring.style.setProperty('--score', current);
    value.textContent = current;
    if (p < 1) requestAnimationFrame(frame);
  }
  ring.setAttribute('aria-label', `Brief 评分 ${to} 分`);
  requestAnimationFrame(frame);
}

function promptTabContent(tab) {
  if (!state.result) return '';
  const plan = getActivePlan();
  if (!plan) return '';
  switch (tab) {
    case 'flux':
      return plan.promptEn;
    case 'negative':
      return `中文负面词\n${plan.negativeZh}\n\nEnglish negative prompt\n${plan.negativeEn}`;
    case 'doubao-system':
      return `【系统设定】\n${state.result.prompts.systemZh}\n\n【用户消息】\n${state.result.prompts.doubaoMessageZh}`;
    case 'json':
      return state.result.prompts.structuredJson;
    case 'doubao':
    default:
      return plan.promptZh;
  }
}

function renderPrompt() {
  if (!state.result) return;
  const plan = getActivePlan();
  if (!plan) return;
  const content = promptTabContent(state.activeTab);
  els['prompt-content'].textContent = content;

  const labels = {
    doubao: `豆包 · 中文 · 分镜 ${plan.index}`,
    flux: `Flux · English · 分镜 ${plan.index}`,
    negative: '负面词 · 中英双语',
    'doubao-system': '豆包指令 · 系统设定 + 用户消息',
    json: '结构化提示词 JSON'
  };
  const length = content.length;
  els['prompt-meta'].textContent = `${labels[state.activeTab] || ''} · ${length.toLocaleString('zh-CN')} 字符`;

  $$('.prompt-tab').forEach((tab) => {
    const active = tab.dataset.promptTab === state.activeTab;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  const isSystem = state.activeTab === 'doubao-system';
  els['copy-system-btn'].hidden = !isSystem;
  els['copy-message-btn'].hidden = !isSystem;
}

function renderCompliance() {
  const compliance = state.result?.compliance;
  if (!compliance) return;
  const flags = compliance.flags || [];
  const high = compliance.high || 0;
  const medium = compliance.medium || 0;
  const summary = els['compliance-summary'];
  summary.className = 'detail-badge';
  if (high) {
    summary.textContent = `${high} 项高风险`;
    summary.classList.add('warn');
  } else if (medium) {
    summary.textContent = `${medium} 项需复核`;
    summary.classList.add('warn');
  } else {
    summary.textContent = flags.length ? '通过 · 有提示' : '通过';
  }

  const flagHtml = flags.length
    ? flags
        .map((flag) => {
          return `<div class="compliance-item ${escapeHtml(flag.severity)}">
            <span class="compliance-severity" aria-hidden="true"></span>
            <div>
              <b>${escapeHtml(flag.labelZh)} <small>${escapeHtml(flag.match || '')}</small></b>
              <p>${escapeHtml(flag.messageZh)}</p>
              <small>${escapeHtml(flag.suggestionZh || '')}</small>
            </div>
          </div>`;
        })
        .join('')
    : `<p>未命中常见高风险词。仍需品牌方与平台审核确认。</p>`;

  els['compliance-list'].innerHTML = `${flagHtml}<p style="margin-top:10px;color:var(--muted-light);font-size:9px;">${escapeHtml(compliance.disclaimer)}</p>`;
}

function renderDna() {
  const consistency = state.result?.consistency;
  if (!consistency) return;
  const anchors = (consistency.anchors || [])
    .map(
      (anchor) => `<div class="dna-item">
        <span>${escapeHtml(anchor.labelEn)}</span>
        <p>${escapeHtml(anchor.valueZh)}</p>
      </div>`
    )
    .join('');
  const protocol = (consistency.protocolZh || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');
  els['dna-list'].innerHTML = `<div class="dna-grid">${anchors}</div>
    <ul class="tips-list" style="margin-top:12px;">${protocol}</ul>
    <p style="margin-top:10px;font-size:9px;color:var(--muted-light);">${escapeHtml(consistency.referenceRuleZh || '')}</p>`;
}

function renderTips() {
  const tips = state.result?.score?.tips || [];
  const iterations = state.result?.iterationPrompts || [];
  const tipHtml = tips.length
    ? `<ul class="tips-list">${tips.map((tip) => `<li>${escapeHtml(tip.zh)}</li>`).join('')}</ul>`
    : '<p>简报已完整，没有需要补充的字段。</p>';
  const iterationHtml = iterations.length
    ? `<div class="iteration-list"><b>豆包追问模板</b>${iterations
        .map(
          (item) => `<div class="iteration-item"><b>${escapeHtml(item.labelZh)}</b><p>${escapeHtml(item.zh)}</p></div>`
        )
        .join('')}</div>`
    : '';
  els['tips-list'].innerHTML = `${tipHtml}${iterationHtml}`;
}

function renderPlans() {
  if (!state.result) return;
  const result = state.result;
  els['plans-grid'].innerHTML = result.plans
    .map((plan, index) => {
      return `<article class="plan-card ${index === state.activePlan ? 'is-active' : ''}" data-plan-index="${index}">
        <div class="plan-top"><span>${escapeHtml(plan.roleZh)}</span><b>${String(plan.index).padStart(2, '0')} / ${String(result.plans.length).padStart(2, '0')}</b></div>
        <h4>${escapeHtml(plan.titleZh)}</h4>
        <p>${escapeHtml(plan.purposeZh)}</p>
        <div class="plan-prompt">${escapeHtml(truncate(plan.promptZh, 190))}</div>
        <div class="plan-actions">
          <button type="button" data-plan-use="${index}">用此分镜</button>
          <button type="button" data-plan-copy="${index}">复制中文</button>
          <button type="button" data-plan-copy-en="${index}">复制英文</button>
        </div>
      </article>`;
    })
    .join('');
}

function selectPlan(index) {
  if (!state.result?.plans?.[index]) return;
  state.activePlan = index;
  renderPrompt();
  renderPlans();
  const panel = $('.image-panel');
  if (panel) setTimeout(() => scrollToElement(panel), 30);
  showToast(`已切换到「${state.result.plans[index].titleZh}」出图脚本`);
}

function currentModel() {
  return state.models.find((item) => item.id === els['model-select'].value) || state.models[0] || null;
}

function renderModelOptions() {
  const select = els['model-select'];
  if (!select) return;
  const models = state.models.length ? state.models : state.meta?.fallbackModels || [];
  const preferred =
    state.selectedModel ||
    state.result?.recommended?.model ||
    state.meta?.app?.defaultModel ||
    models[0]?.id;
  const selected = models.some((model) => model.id === preferred) ? preferred : models[0]?.id || '';
  select.innerHTML = '';
  for (const model of models) {
    const option = document.createElement('option');
    option.value = model.id;
    option.textContent = model.label || model.id;
    select.appendChild(option);
  }
  if (selected) {
    select.value = selected;
    state.selectedModel = selected;
  }
  els['model-source'].textContent = state.modelSource === 'live' ? '实时目录' : '内置推荐';
  updateModelNote();
}

function updateModelNote() {
  const model = currentModel();
  if (!model) return;
  const base = model.noteZh || model.description || '创建任务前请确认模型与参数。';
  const suffix =
    state.modelSource === 'live'
      ? ' 已从 Flux Art /models 实时读取。'
      : ' 当前为内置推荐，连接后会读取实时模型目录。';
  els['model-note'].textContent = `${base}${suffix}`;
}

async function refreshModels({ silent = false } = {}) {
  if (!(state.hasServerKey || state.key)) {
    state.models = state.meta?.fallbackModels || [];
    state.modelSource = 'fallback';
    renderModelOptions();
    return;
  }
  if (els['model-source']) els['model-source'].textContent = '读取中…';
  try {
    const data = await api.models(state.key);
    state.models = data.models?.length ? data.models : state.meta?.fallbackModels || [];
    state.modelSource = data.live ? 'live' : 'fallback';
    state.keyValidated = true;
    renderModelOptions();
    updateConnectionUI();
    if (!silent) showToast(`模型目录已更新：${state.models.length} 个图像模型可用。`);
  } catch (error) {
    state.modelSource = 'fallback';
    state.models = state.meta?.fallbackModels || [];
    renderModelOptions();
    if (!silent) {
      showToast(error.message || '读取模型目录失败。', 'error');
    }
    if (error.status === 401) {
      state.keyValidated = false;
      updateConnectionUI();
    }
  }
}

function updateConnectionUI() {
  const connected = Boolean(state.hasServerKey || state.key);
  const chip = els['connection-chip'];
  if (chip) {
    chip.classList.toggle('is-connected', connected);
    chip.classList.remove('is-testing');
  }
  if (els['connection-text']) {
    els['connection-text'].textContent = state.hasServerKey
      ? 'Flux Art 已连接'
      : state.key
        ? '临时密钥已就绪'
        : '连接 Flux Art';
  }
  if (els['connection-note']) {
    els['connection-note'].classList.toggle('is-connected', connected);
  }
  if (els['connection-note-text']) {
    els['connection-note-text'].textContent = state.hasServerKey
      ? '服务端密钥已配置，可直接提交出图任务。'
      : state.key
        ? '临时 Key 已就绪；只保存在当前浏览器会话，经本地服务端转发。'
        : '未连接：添加 Flux Art API Key 后即可出图。';
  }
  updateKeyStatusCard();
}

function updateKeyStatusCard() {
  if (!els['key-status-card']) return;
  const card = els['key-status-card'];
  if (els['clear-key']) els['clear-key'].hidden = !state.key;
  card.classList.remove('is-connected', 'is-error');
  if (state.hasServerKey) {
    card.classList.add('is-connected');
    els['key-status-title'].textContent = '服务端已连接';
    els['key-status-detail'].textContent = 'FLUX_ART_API_KEY 已在服务端配置，无需在浏览器输入。';
  } else if (state.key) {
    card.classList.add('is-connected');
    els['key-status-title'].textContent = '临时 Key 已就绪';
    els['key-status-detail'].textContent = '只保存在当前浏览器会话；可点「测试连接」验证。';
  } else {
    els['key-status-title'].textContent = '未连接';
    els['key-status-detail'].textContent = '还没有可用的 API Key。';
  }
}

function openKeyDialog() {
  if (!els['key-dialog'] || els['key-dialog'].open) return;
  els['flux-key'].value = '';
  els['flux-key'].placeholder = state.key ? '已保存临时 Key；留空保持不变' : 'fa_live_…';
  updateKeyStatusCard();
  if (typeof els['key-dialog'].showModal === 'function') els['key-dialog'].showModal();
  else els['key-dialog'].setAttribute('open', '');
  setTimeout(() => els['flux-key']?.focus(), 50);
}

function keyInputValue() {
  return els['flux-key'].value.trim() || state.key;
}

async function testKey() {
  const key = keyInputValue();
  if (!key && !state.hasServerKey) {
    showToast('先填入一个 Flux Art API Key。', 'error');
    return;
  }
  const card = els['key-status-card'];
  card.classList.remove('is-connected', 'is-error');
  els['key-status-title'].textContent = '连接测试中';
  els['key-status-detail'].textContent = '正在读取 Flux Art 模型目录…';
  els['test-key'].disabled = true;
  try {
    const data = await api.models(key);
    card.classList.add('is-connected');
    els['key-status-title'].textContent = '连接成功';
    els['key-status-detail'].textContent = `${data.count || 0} 个图像模型可用。`;
    state.keyValidated = true;
    showToast('Flux Art 连接成功。');
  } catch (error) {
    card.classList.add('is-error');
    els['key-status-title'].textContent = '连接失败';
    els['key-status-detail'].textContent = error.message || '请检查 Key 与网络。';
    showToast(error.message || '连接失败。', 'error');
  } finally {
    els['test-key'].disabled = false;
  }
}

function saveKey() {
  const input = els['flux-key'].value.trim();
  if (input) {
    if (!/^fa_[A-Za-z0-9._-]{8,200}$/.test(input)) {
      showToast('Key 格式不正确，应以 fa_ 开头。', 'error');
      return;
    }
    state.key = input;
    storeKey(input, els['remember-key'].checked);
    showToast('临时 Key 已保存到当前浏览器会话。');
  } else if (state.key) {
    storeKey(state.key, els['remember-key'].checked);
  } else if (!state.hasServerKey) {
    showToast('请填入 Flux Art API Key。', 'error');
    return;
  }
  updateConnectionUI();
  els['key-dialog'].close();
  refreshModels({ silent: false });
}

function clearKey() {
  state.key = '';
  state.keyValidated = false;
  clearStoredKey();
  els['flux-key'].value = '';
  updateConnectionUI();
  state.models = state.meta?.fallbackModels || [];
  state.modelSource = 'fallback';
  renderModelOptions();
  showToast('已清除本地临时 Key。');
}

function referenceForGeneration() {
  const url = els['reference-url-output'].value.trim() || state.result?.brief?.referenceUrl || '';
  if (!url) {
    if (state.result?.edit?.requested) {
      const message =
        state.uploaded && !state.uploaded.publicUrl
          ? '上传图目前只有本地预览。Flux Art 需要公网 HTTPS 原图：请部署/配置 PUBLIC_BASE_URL，或粘贴已有公网图片 URL。'
          : '原图修改需要公网 HTTPS 原图 URL。请在上传区或出图区填入可被 Flux Art 访问的地址。';
      showToast(message, 'error');
      els['reference-url-output']?.focus();
      return null;
    }
    return '';
  }
  if (!/^https:\/\//i.test(url)) {
    showToast('参考图必须是公网 HTTPS 地址。', 'error');
    els['reference-url-output'].focus();
    return null;
  }
  return url;
}

function setGenerationBusy(busy) {
  state.gen.busy = busy;
  const button = els['generate-btn'];
  if (!button) return;
  const label = button.querySelector('span:first-child');
  if (label && !button.dataset.originalLabel) {
    button.dataset.originalLabel = label.textContent;
    generateOriginalLabel = label.textContent;
  }
  button.disabled = busy;
  if (label) label.textContent = busy ? '生成中…' : generateOriginalLabel;
  els['gen-stop'].classList.toggle('is-hidden', !busy);
}

function setGenStatus({ title, detail, error = false, active = false }) {
  const status = els['gen-status'];
  status.classList.remove('is-hidden', 'is-error');
  if (error) status.classList.add('is-error');
  els['gen-status-title'].textContent = title || '';
  els['gen-status-detail'].textContent = detail || '';
  els['gen-stop'].classList.toggle('is-hidden', !active);
}

function hideGenStatus() {
  els['gen-status'].classList.add('is-hidden');
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}

async function startGeneration() {
  if (state.gen.busy) return;
  if (!state.result) {
    showToast('先优化提示词，再出图。', 'error');
    return;
  }
  if (!(state.hasServerKey || state.key)) {
    openKeyDialog();
    showToast('先连接 Flux Art API Key。', 'error');
    return;
  }
  const plan = getActivePlan();
  if (!plan) return;
  const reference = referenceForGeneration();
  if (reference === null) return;

  const lang = els['prompt-lang'].value;
  const basePrompt = lang === 'en' ? plan.promptEn : plan.promptZh;
  const negative = lang === 'en' ? plan.negativeEn : plan.negativeZh;
  const prompt = `${basePrompt}\n\n${lang === 'en' ? 'AVOID:' : '【避免】'} ${negative}`;
  const model = currentModel();
  if (!model) {
    showToast('没有可用模型，请刷新模型目录。', 'error');
    return;
  }
  const payload = {
    model: model.id,
    mode: reference ? 'edit' : 'generate',
    prompt,
    aspectRatio: els['aspect-select'].value,
    size: els['size-select'].value,
    imageUrls: reference ? [reference] : [],
    idempotencyKey: `shangtu-${Date.now().toString(36)}-${crypto.randomUUID?.() || Math.random().toString(36).slice(2)}`
  };

  const controller = new AbortController();
  const planSnapshot = {
    plan,
    copy: { ...plan.copy },
    model: model.label || model.id,
    aspect: els['aspect-select'].value
  };
  state.gen.controller = controller;
  setGenerationBusy(true);
  hideGenStatus();
  setGenStatus({
    title: '创建任务中',
    detail: reference ? '正在提交 edit 任务到 Flux Art…' : '正在提交 generate 任务到 Flux Art…',
    active: true
  });

  try {
    const created = await api.generate(payload, state.key);
    const task = created.task;
    state.gen.task = task;
    if (!task) throw new Error('Flux Art 没有返回任务。');

    if (task.status === 'succeeded') {
      await completeTask(task, planSnapshot);
      return;
    }
    if (task.status === 'failed' || task.status === 'canceled') {
      throw new Error(task.error?.message || `任务${statusLabel(task.status)}。`);
    }

    await pollTask(task.id, state.key, controller, planSnapshot);
  } catch (error) {
    if (controller.signal.aborted) {
      setGenerationBusy(false);
      setGenStatus({
        title: '已停止轮询',
        detail: 'Flux Art 后台任务可能仍在继续；可在控制台查看。',
        error: false,
        active: false
      });
      showToast('已停止轮询，服务端任务可能仍在运行。');
      return;
    }
    const requestId = error.requestId ? ` · ${String(error.requestId).slice(0, 12)}` : '';
    setGenerationBusy(false);
    setGenStatus({
      title: '生成失败',
      detail: `${error.message || '未知错误'}${requestId}`,
      error: true,
      active: false
    });
    showToast(error.message || '生成失败。', 'error');
  }
}

async function pollTask(taskId, key, controller, planSnapshot) {
  let delay = 2400;
  for (let attempt = 0; attempt < 140; attempt += 1) {
    setGenStatus({
      title: attempt === 0 ? '已进入队列' : '正在生成',
      detail: `任务 ${String(taskId).slice(0, 10)}… · 第 ${attempt + 1} 次查询 · 请保持页面开启`,
      active: true
    });
    await sleep(delay, controller.signal);

    let data;
    try {
      data = await api.task(taskId, key, controller.signal);
    } catch (error) {
      if (error.status === 429) {
        delay = 10_000;
        setGenStatus({
          title: '读取限流',
          detail: 'Flux Art 返回 429，等待 10 秒后重试。',
          active: true
        });
        continue;
      }
      throw error;
    }

    const task = data.task;
    if (!task) throw new Error('任务查询没有返回结果。');
    if (task.status === 'succeeded') {
      await completeTask(task, planSnapshot);
      return;
    }
    if (task.status === 'failed' || task.status === 'canceled') {
      const error = new Error(task.error?.message || `任务${statusLabel(task.status)}。`);
      error.requestId = task.error?.requestId;
      throw error;
    }

    if (task.progress !== null && task.progress !== undefined) {
      els['gen-status-detail'].textContent = `任务 ${String(taskId).slice(0, 10)}… · 进度 ${task.progress}% · 请保持页面开启`;
    }
    delay = Math.min(delay + 900, 6000);
  }
  throw new Error('轮询超时（约 8 分钟）。请到 Flux Art 控制台检查任务状态。');
}

async function completeTask(task, planSnapshot) {
  const images = Array.isArray(task.images) ? task.images : [];
  if (!images.length) {
    throw new Error('任务已完成，但没有解析到图片地址。请到 Flux Art 控制台查看任务。');
  }
  const createdAt = Date.now();
  const items = images.map((image) => ({
    src: image.proxyUrl || image.url,
    originalUrl: image.url,
    copy: planSnapshot.copy,
    planTitle: planSnapshot.plan.titleZh,
    planRole: planSnapshot.plan.roleZh,
    planIndex: planSnapshot.plan.index,
    model: planSnapshot.model,
    aspect: planSnapshot.aspect,
    createdAt
  }));
  state.gallery = [...items, ...state.gallery];
  state.gen.task = null;
  setGenerationBusy(false);
  setGenStatus({
    title: '生成完成',
    detail: `已返回 ${items.length} 张图片。可下载、合成海报或设为参考图。`,
    active: false
  });
  renderGallery();
  showToast(`生成完成，共 ${items.length} 张图片。`);
}

function stopGeneration() {
  if (!state.gen.busy) return;
  state.gen.controller?.abort();
}

function updateEditReadiness() {
  const readiness = els['edit-readiness'];
  if (!readiness) return;
  const edit = state.result?.edit;
  if (!edit?.requested) {
    readiness.classList.add('is-hidden');
    readiness.classList.remove('is-ready');
    return;
  }
  const url = els['reference-url-output']?.value.trim() || '';
  const ready = /^https:\/\//i.test(url) || Boolean(edit.ready);
  readiness.classList.remove('is-hidden');
  readiness.classList.toggle('is-ready', ready);
  readiness.textContent = ready
    ? '原图修改已就绪：本次会用 edit 模式发送参考图，并只修改你指定的内容。'
    : '原图修改缺少公网 HTTPS 原图：上传图目前只有本地预览，Flux Art 读不到 127.0.0.1。请配置 PUBLIC_BASE_URL / 部署到公网，或在参考图字段粘贴可访问 URL；也可以复制提示词到 Flux Art 网页版手动上传。';
  if (els['result-edit-badge']) {
    els['result-edit-badge'].hidden = false;
    els['result-edit-badge'].textContent = ready ? '原图修改 · 就绪' : '原图修改 · 缺公网图';
    els['result-edit-badge'].classList.toggle('warn', !ready);
  }
}

function renderGenerator() {
  if (!state.result) return;
  const recommended = state.result.recommended;
  if (els['size-select']) els['size-select'].value = recommended.size || '2K';
  if (els['aspect-select']) els['aspect-select'].value = recommended.aspectRatio || state.result.meta.aspect;
  if (els['reference-url-output']) els['reference-url-output'].value = state.result.brief.referenceUrl || '';
  if (els['prompt-lang']) els['prompt-lang'].value = state.result.brief.copyLanguage === 'en' ? 'en' : 'en';
  state.selectedModel = recommended.model || state.selectedModel;
  renderModelOptions();
  updateConnectionUI();
  updateEditReadiness();
  renderGallery();
  if (!state.gallery.length) hideGenStatus();
}

function renderGallery() {
  const gallery = els['result-gallery'];
  const empty = els['image-empty'];
  const foot = els['gallery-foot'];
  if (!gallery) return;
  if (!state.gallery.length) {
    gallery.classList.add('is-hidden');
    gallery.innerHTML = '';
    empty?.classList.remove('is-hidden');
    foot?.classList.add('is-hidden');
    return;
  }

  empty?.classList.add('is-hidden');
  gallery.classList.remove('is-hidden');
  foot?.classList.remove('is-hidden');
  gallery.innerHTML = state.gallery
    .map((item, index) => {
      const filename = `${safeFilename(item.copy?.headline || item.planTitle, 'shangtu')}-${index + 1}.png`;
      return `<article class="result-card">
        <div class="result-card-image"><img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.planTitle)} 生成图" loading="lazy"></div>
        <div class="result-card-meta">
          <span>${escapeHtml(item.planRole || item.planTitle)} · ${escapeHtml(item.model)} · ${escapeHtml(item.aspect)}</span>
          <span>${new Date(item.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div class="result-card-actions">
          <a href="${escapeHtml(item.src)}" download="${escapeHtml(filename)}" target="_blank" rel="noopener">下载</a>
          <button type="button" data-gallery-compose="${index}">合成海报</button>
          <button type="button" data-gallery-reference="${index}">设为参考图</button>
          <a href="${escapeHtml(item.originalUrl)}" target="_blank" rel="noopener noreferrer">原图</a>
        </div>
      </article>`;
    })
    .join('');
}

function composeGallery(index) {
  const item = state.gallery[index];
  if (!item) return;
  state.composer.open({
    src: item.src,
    copy: item.copy,
    brand: item.copy?.brand,
    aspect: item.aspect,
    label: `FLUX ART / ${item.model}`
  });
}

function composeDemo() {
  const workflow = state.result?.workflow?.id || els.workflow.value || 'promo';
  const aspect = state.result?.meta?.aspect || els.aspect.value || '1:1';
  const plan = getActivePlan();
  const copy = plan?.copy || {
    eyebrow: `${String(currentWorkflow()?.index || '01')} / DEMO`,
    headline: previewHeadline(),
    subheadline: previewSubheadline(),
    badge: previewBadge(),
    cta: '立即选购',
    brand: readValue('brand-name') || 'YOUR BRAND'
  };
  const src =
    workflow === 'white'
      ? '/assets/demo-white.svg'
      : workflow === 'scene'
        ? '/assets/demo-scene.svg'
        : '/assets/demo-promo.svg';
  state.composer.open({
    src,
    copy,
    brand: copy.brand,
    aspect,
    label: 'DEMO ASSET'
  });
}

function setReferenceFromGallery(index) {
  const item = state.gallery[index];
  if (!item?.originalUrl) return;
  els['reference-url-output'].value = item.originalUrl;
  els['reference-url-output'].focus();
  showToast('已设为参考图；下次生成会使用 edit 模式。');
}

function bindPromptActions() {
  $$('.prompt-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.activeTab = tab.dataset.promptTab;
      renderPrompt();
    });
  });

  els['copy-prompt-btn'].addEventListener('click', async () => {
    try {
      await copyText(promptTabContent(state.activeTab));
      showToast('当前提示词已复制。');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  els['copy-system-btn'].addEventListener('click', async () => {
    try {
      await copyText(state.result?.prompts?.systemZh || '');
      showToast('豆包系统设定已复制。');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  els['copy-message-btn'].addEventListener('click', async () => {
    try {
      await copyText(state.result?.prompts?.doubaoMessageZh || '');
      showToast('豆包用户消息已复制。');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  els['download-prompt-btn'].addEventListener('click', () => {
    if (!state.result) return;
    const plan = getActivePlan();
    const base = safeFilename(`${state.result.workflow.id}-${plan?.id || 'prompt'}-${state.activeTab}`, 'shangtu-prompt');
    const isJson = state.activeTab === 'json';
    downloadText(`${base}.${isJson ? 'json' : 'txt'}`, promptTabContent(state.activeTab), isJson ? 'application/json' : 'text/plain;charset=utf-8');
    showToast('提示词已下载。');
  });
}

function bindPlans() {
  els['plans-grid'].addEventListener('click', async (event) => {
    const copyButton = event.target.closest('[data-plan-copy]');
    if (copyButton) {
      const plan = state.result?.plans?.[Number(copyButton.dataset.planCopy)];
      if (!plan) return;
      try {
        await copyText(plan.promptZh);
        showToast('分镜中文提示词已复制。');
      } catch (error) {
        showToast(error.message, 'error');
      }
      return;
    }
    const copyEnButton = event.target.closest('[data-plan-copy-en]');
    if (copyEnButton) {
      const plan = state.result?.plans?.[Number(copyEnButton.dataset.planCopyEn)];
      if (!plan) return;
      try {
        await copyText(plan.promptEn);
        showToast('分镜英文提示词已复制。');
      } catch (error) {
        showToast(error.message, 'error');
      }
      return;
    }
    const useButton = event.target.closest('[data-plan-use]');
    if (useButton) {
      selectPlan(Number(useButton.dataset.planUse));
      return;
    }
    const card = event.target.closest('[data-plan-index]');
    if (card) selectPlan(Number(card.dataset.planIndex));
  });
}

function bindGeneration() {
  els['generate-btn'].addEventListener('click', startGeneration);
  els['gen-stop'].addEventListener('click', stopGeneration);
  els['refresh-models'].addEventListener('click', () => refreshModels());
  els['model-select'].addEventListener('change', () => {
    state.selectedModel = els['model-select'].value;
    updateModelNote();
  });
  els['reference-url-output'].addEventListener('input', updateEditReadiness);
  els['demo-compose'].addEventListener('click', composeDemo);
  els['demo-compose-2'].addEventListener('click', composeDemo);
  els['result-gallery'].addEventListener('click', (event) => {
    const compose = event.target.closest('[data-gallery-compose]');
    if (compose) {
      composeGallery(Number(compose.dataset.galleryCompose));
      return;
    }
    const reference = event.target.closest('[data-gallery-reference]');
    if (reference) setReferenceFromGallery(Number(reference.dataset.galleryReference));
  });
}

function bindUpload() {
  const dropzone = els['upload-dropzone'];
  const fileInput = els['image-upload'];
  if (!dropzone || !fileInput) return;

  dropzone.addEventListener('click', (event) => {
    if (event.target === fileInput) return;
    fileInput.click();
  });
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) handleImageFile(file);
  });

  ['dragenter', 'dragover'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });
  dropzone.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) handleImageFile(file);
  });

  els['edit-preset'].addEventListener('change', () => {
    applyEditPreset(els['edit-preset'].value);
  });
  [els['edit-instruction'], els['edit-instruction-en']].forEach((field) => {
    field.addEventListener('input', () => {
      if (els['edit-preset'].value !== 'custom') els['edit-preset'].value = 'custom';
      markDirty();
    });
  });
  els['reference-url'].addEventListener('input', () => {
    state.uploadError = '';
    updateUploadStatus();
    markDirty();
  });
  els['upload-remove'].addEventListener('click', removeUpload);
}

function bindKeyDialog() {
  els['connection-chip'].addEventListener('click', openKeyDialog);
  els['open-key-inline'].addEventListener('click', openKeyDialog);
  els['test-key'].addEventListener('click', testKey);
  els['key-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    saveKey();
  });
  els['clear-key'].addEventListener('click', clearKey);
}

function bindStaticUI() {
  document.addEventListener('scroll', () => {
    document.getElementById('site-header')?.classList.toggle('is-scrolled', window.scrollY > 8);
  }, { passive: true });

  $$('[data-close-dialog]').forEach((button) => {
    button.addEventListener('click', () => {
      const dialog = document.getElementById(button.dataset.closeDialog);
      dialog?.close();
    });
  });

  $$('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  $$('.workflow-card').forEach((card) => {
    card.addEventListener('click', () => {
      const workflow = card.dataset.workflow;
      if (!workflow) return;
      els.workflow.value = workflow;
      handleWorkflowChange();
      scrollToElement(document.getElementById('studio'));
    });
  });

  $$('.demo-chips button').forEach((button) => {
    button.addEventListener('click', () => applyDemo(button.dataset.demo));
  });

  els.workflow.addEventListener('change', handleWorkflowChange);
  els['brief-form'].addEventListener('input', () => {
    markDirty();
    updateStrategy();
  });
  els['brief-form'].addEventListener('change', (event) => {
    if (event.target === els.workflow) return;
    markDirty();
    updateStrategy();
  });
  els['brief-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    runOptimize();
  });

  els.reoptimize.addEventListener('click', () => {
    els['brief-form'].requestSubmit();
  });

  els['export-json'].addEventListener('click', () => {
    if (!state.result) return;
    const base = safeFilename(state.result.summary.titleZh, 'shangtu-result');
    downloadText(`${base}.json`, JSON.stringify(state.result, null, 2), 'application/json');
    showToast('完整优化结果已导出 JSON。');
  });

  els['copy-curl'].addEventListener('click', async () => {
    try {
      await copyText(els['curl-example'].textContent);
      showToast('cURL 示例已复制。');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  els['copy-git-commands'].addEventListener('click', async () => {
    try {
      await copyText(els['git-commands'].textContent);
      showToast('GitHub 发布命令已复制。');
    } catch (error) {
      showToast(error.message, 'error');
    }
  });

  els['curl-example'].textContent = els['curl-example'].textContent.replace('http://localhost:8787', window.location.origin);
}

function bindLibrary() {
  els['library-search'].addEventListener('input', debounce(() => {
    state.libraryQuery = els['library-search'].value.trim().toLowerCase();
    state.libraryVisible = 9;
    renderLibrary();
  }, 160));

  els['library-filters'].addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    state.libraryFilter = button.dataset.filter;
    state.libraryVisible = 9;
    renderLibraryFilters();
    renderLibrary();
  });

  els['library-more'].addEventListener('click', () => {
    state.libraryVisible += 9;
    renderLibrary();
  });

  els['library-grid'].addEventListener('click', (event) => {
    const copyButton = event.target.closest('[data-lib-copy]');
    if (copyButton) {
      const item = findLibraryItem(copyButton.dataset.libId);
      if (!item) return;
      const text = copyButton.dataset.libCopy === 'en' ? item.promptEn : item.promptZh;
      copyText(text)
        .then(() => showToast(copyButton.dataset.libCopy === 'en' ? '英文提示词已复制。' : '中文提示词已复制。'))
        .catch((error) => showToast(error.message, 'error'));
      return;
    }
    const openButton = event.target.closest('[data-open-library]');
    if (openButton) {
      openLibraryDialog(openButton.dataset.openLibrary);
    }
  });

  els['library-dialog-content'].addEventListener('click', async (event) => {
    const copyButton = event.target.closest('[data-dialog-copy]');
    if (copyButton) {
      const item = findLibraryItem(copyButton.dataset.id);
      if (!item) return;
      const text = copyButton.dataset.dialogCopy === 'en' ? item.promptEn : item.promptZh;
      try {
        await copyText(text);
        showToast(copyButton.dataset.dialogCopy === 'en' ? '英文提示词已复制。' : '中文提示词已复制。');
      } catch (error) {
        showToast(error.message, 'error');
      }
      return;
    }
    const workflowButton = event.target.closest('[data-lib-workflow]');
    if (workflowButton) {
      const workflow = workflowButton.dataset.libWorkflow;
      if (!workflow) return;
      els.workflow.value = workflow;
      handleWorkflowChange();
      els['library-dialog'].close();
      scrollToElement(document.getElementById('studio'));
      showToast('已载入对应工作流，可继续填写商品简报。');
    }
  });

  const close = $('[data-close-dialog="library-dialog"]');
  if (close) close.addEventListener('click', () => els['library-dialog'].close());
}

function findLibraryItem(id) {
  return state.library?.items.find((item) => item.id === id) || null;
}

function renderLibraryFilters() {
  if (!state.library) return;
  const categories = state.library.categories || [];
  const counts = new Map();
  for (const item of state.library.items) counts.set(item.category, (counts.get(item.category) || 0) + 1);
  const items = [
    { id: 'all', nameZh: '全部', count: state.library.items.length },
    ...categories
      .filter((category) => counts.get(category.id))
      .map((category) => ({ ...category, count: counts.get(category.id) || 0 }))
  ];
  els['library-filters'].innerHTML = items
    .map(
      (item) => `<button class="filter-chip ${state.libraryFilter === item.id ? 'is-active' : ''}" type="button" data-filter="${escapeHtml(item.id)}">${escapeHtml(item.nameZh)} <span style="opacity:.55">${item.count}</span></button>`
    )
    .join('');
}

function filteredLibrary() {
  if (!state.library) return [];
  return state.library.items.filter((item) => {
    if (state.libraryFilter !== 'all' && item.category !== state.libraryFilter) return false;
    if (!state.libraryQuery) return true;
    const haystack = [item.titleZh, item.titleEn, item.promptZh, item.promptEn, ...(item.tags || [])].join(' ').toLowerCase();
    return haystack.includes(state.libraryQuery);
  });
}

function renderLibrary() {
  if (!state.library) return;
  const items = filteredLibrary();
  const visible = items.slice(0, state.libraryVisible);
  const categoryMap = new Map((state.library.categories || []).map((category) => [category.id, category]));

  if (!visible.length) {
    els['library-grid'].innerHTML = '<p style="padding:30px 0;color:var(--muted);font-size:12px;">没有匹配的提示词。换个关键词或分类试试。</p>';
  } else {
    els['library-grid'].innerHTML = visible
      .map((item) => {
        const category = categoryMap.get(item.category);
        return `<article class="library-card">
          <div class="library-card-top"><span>${escapeHtml(category?.nameZh || item.category)}</span><span>${escapeHtml(item.id)}</span></div>
          <h3>${escapeHtml(item.titleZh)}<em>${escapeHtml(item.titleEn)}</em></h3>
          <p class="library-excerpt">${escapeHtml(truncate(item.promptZh, 160))}</p>
          <div class="library-tags">${(item.tags || []).slice(0, 3).map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>
          <div class="library-card-actions">
            <button type="button" data-lib-copy="zh" data-lib-id="${escapeHtml(item.id)}">复制中文</button>
            <button type="button" data-lib-copy="en" data-lib-id="${escapeHtml(item.id)}">复制英文</button>
            <button type="button" class="open-card" data-open-library="${escapeHtml(item.id)}" aria-label="阅读全文">↗</button>
          </div>
        </article>`;
      })
      .join('');
  }

  const total = state.library.items.length;
  els['library-count'].textContent = `${items.length} 条匹配 / 共 ${total} 条`;
  els['library-more'].classList.toggle('is-hidden', state.libraryVisible >= items.length);
}

function openLibraryDialog(id) {
  const item = findLibraryItem(id);
  if (!item) return;
  const category = state.library?.categories.find((entry) => entry.id === item.category);
  const workflow = state.meta?.workflows.find((entry) => entry.id === item.workflow);
  els['library-dialog-content'].innerHTML = `
    <div class="library-dialog-head">
      <span>${escapeHtml(category?.nameZh || item.category)}</span>
      <span>${escapeHtml(item.id)}</span>
      ${item.tags?.length ? `<span>${item.tags.map((tag) => escapeHtml(tag)).join(' · ')}</span>` : ''}
    </div>
    <h2 class="library-dialog-title" id="library-dialog-title">${escapeHtml(item.titleZh)}<em>${escapeHtml(item.titleEn)}</em></h2>
    <p class="library-dialog-tip">${escapeHtml(item.tipZh || '')}</p>
    <div class="library-dialog-block">
      <div class="library-dialog-block-head"><span>中文提示词 / DOUBAO</span><button class="icon-button" type="button" data-dialog-copy="zh" data-id="${escapeHtml(item.id)}">复制中文</button></div>
      <pre>${escapeHtml(item.promptZh)}</pre>
    </div>
    <div class="library-dialog-block">
      <div class="library-dialog-block-head"><span>English prompt / FLUX</span><button class="icon-button" type="button" data-dialog-copy="en" data-id="${escapeHtml(item.id)}">复制英文</button></div>
      <pre>${escapeHtml(item.promptEn)}</pre>
    </div>
    <div class="library-dialog-block">
      <div class="library-dialog-block-head"><span>NEGATIVE / 负面词</span></div>
      <pre>${escapeHtml(item.negativeZh || '')}\n\n${escapeHtml(item.negativeEn || '')}</pre>
    </div>
    <div class="library-dialog-actions">
      ${workflow ? `<button class="button button-primary" type="button" data-lib-workflow="${escapeHtml(workflow.id)}">载入「${escapeHtml(workflow.nameZh)}」工作流</button>` : ''}
      <button class="button button-outline" type="button" data-dialog-copy="zh" data-id="${escapeHtml(item.id)}">复制中文提示词</button>
      <button class="button button-outline" type="button" data-dialog-copy="en" data-id="${escapeHtml(item.id)}">复制英文提示词</button>
    </div>`;
  els['library-dialog'].showModal();
}

async function initialize() {
  cacheEls();
  state.composer = createComposer({ onToast: showToast });
  bindStaticUI();
  bindPromptActions();
  bindPlans();
  bindGeneration();
  bindKeyDialog();
  bindUpload();
  bindColorPicker();
  bindLibrary();
  updateConnectionUI();
  updateUploadStatus();

  try {
    const [meta, library] = await Promise.all([api.meta(), api.library()]);
    state.meta = meta;
    state.library = library;
    state.hasServerKey = Boolean(meta.app.hasServerKey);
    populateSelects();
    renderLibraryFilters();
    renderLibrary();
    initializeEmptyForm();
    updateConnectionUI();
    updateUploadStatus();
    if (location.hash) {
      setTimeout(() => {
        try {
          document.querySelector(location.hash)?.scrollIntoView({ block: 'start' });
        } catch {
          // Ignore malformed hash fragments.
        }
      }, 250);
    }
    if (state.hasServerKey || state.key) {
      refreshModels({ silent: true });
    }
  } catch (error) {
    console.error(error);
    showToast('初始化失败：请确认本地服务正在运行（npm start）。', 'error');
  }

  const generateLabel = els['generate-btn']?.querySelector('span:first-child');
  if (generateLabel) generateOriginalLabel = generateLabel.textContent;
  const optimizeLabel = els['optimize-btn']?.querySelector('span:first-child');
  if (optimizeLabel) optimizeOriginalLabel = optimizeLabel.textContent;

  window.addEventListener('beforeunload', () => {
    state.gen.controller?.abort();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize, { once: true });
} else {
  initialize();
}
