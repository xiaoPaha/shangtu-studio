import { $, clamp, safeFilename } from './utils.js';

const CANVAS_SIZES = {
  '1:1': [1600, 1600],
  '4:3': [1800, 1350],
  '3:4': [1350, 1800],
  '16:9': [1920, 1080],
  '9:16': [1080, 1920],
  '3:2': [1800, 1200],
  '2:3': [1200, 1800],
  '4:5': [1440, 1800]
};

const FONT_DISPLAY = '"Bahnschrift", "Arial Narrow", "PingFang SC", "Microsoft YaHei", sans-serif';
const FONT_SANS = '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
const FONT_MONO = '"Cascadia Mono", "SFMono-Regular", Consolas, monospace';

function isCJK(text) {
  return /[\u3400-\u9fff]/.test(text);
}

function wrapLines(ctx, text, maxWidth, maxLines = 4) {
  const source = String(text || '').trim();
  if (!source) return [];
  const lines = [];
  let line = '';
  const pushLine = () => {
    if (line.trim()) lines.push(line.trim());
    line = '';
  };

  if (isCJK(source)) {
    for (const char of Array.from(source)) {
      if (char === '\n') {
        pushLine();
        continue;
      }
      const next = line + char;
      if (line && ctx.measureText(next).width > maxWidth) {
        pushLine();
        line = char.trimStart();
      } else {
        line = next;
      }
    }
    pushLine();
  } else {
    const words = source.split(/\s+/);
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        pushLine();
        line = word;
      } else {
        line = next;
      }
      if (ctx.measureText(line).width > maxWidth) {
        while (line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && ctx.measureText(`${line.slice(0, cut)}…`).width > maxWidth) cut -= 1;
          lines.push(`${line.slice(0, cut).trimEnd()}…`);
          line = line.slice(cut).trimStart();
          if (!line) break;
        }
      }
    }
    pushLine();
  }

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return lines;
}

function drawCover(ctx, image, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  ctx.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function createComposer({ onToast }) {
  const dialog = $('#composer-dialog');
  const canvas = $('#poster-canvas');
  const ctx = canvas.getContext('2d');
  if (!dialog || !canvas || !ctx) return { open: () => {} };

  const els = {
    headline: $('#composer-headline'),
    subheadline: $('#composer-subheadline'),
    badge: $('#composer-badge'),
    cta: $('#composer-cta'),
    brand: $('#composer-brand'),
    layout: $('#composer-layout'),
    theme: $('#composer-theme'),
    accent: $('#composer-accent'),
    scale: $('#composer-scale'),
    scaleLabel: $('#composer-scale-label'),
    download: $('#composer-download'),
    reset: $('#composer-reset'),
    close: $('#composer-close')
  };

  let image = null;
  let imageError = false;
  let baseCopy = {};
  let sourceLabel = '';
  let loadToken = 0;

  function currentCopy() {
    return {
      eyebrow: baseCopy.eyebrow || 'SHANGTU / CAMPAIGN',
      headline: els.headline.value.trim(),
      subheadline: els.subheadline.value.trim(),
      badge: els.badge.value.trim(),
      cta: els.cta.value.trim(),
      brand: els.brand.value.trim()
    };
  }

  function setControls(copy, brand) {
    els.headline.value = copy.headline || '';
    els.subheadline.value = copy.subheadline || '';
    els.badge.value = copy.badge || '';
    els.cta.value = copy.cta || '';
    els.brand.value = brand || copy.brand || '';
    els.layout.value = 'lower-left';
    els.theme.value = 'light';
    els.accent.value = '#D8FF3E';
    els.scale.value = '100';
    els.scaleLabel.textContent = '100%';
  }

  function resetToBase() {
    setControls(baseCopy, baseCopy.brand);
    draw();
  }

  function palette(theme) {
    if (theme === 'ink') {
      return {
        primary: '#171511',
        secondary: 'rgba(23,21,17,.72)',
        tertiary: 'rgba(23,21,17,.5)',
        scrim: 'rgba(250,246,236,.9)',
        scrimStrong: 'rgba(250,246,236,.97)',
        scrimSoft: 'rgba(250,246,236,0)',
        side: 'rgba(250,246,236,.35)',
        centerMid: 'rgba(250,246,236,.56)',
        centerEdge: 'rgba(250,246,236,.08)',
        accentText: '#171511'
      };
    }
    return {
      primary: '#FFFDF8',
      secondary: 'rgba(255,253,248,.82)',
      tertiary: 'rgba(255,253,248,.62)',
      scrim: 'rgba(12,14,11,.7)',
      scrimStrong: 'rgba(10,12,9,.88)',
      scrimSoft: 'rgba(12,14,11,0)',
      side: 'rgba(10,12,9,.28)',
      centerMid: 'rgba(12,14,11,.34)',
      centerEdge: 'rgba(12,14,11,.06)',
      accentText: '#171511'
    };
  }

  function drawScrim(layout, colors) {
    const { width: w, height: h } = canvas;
    if (layout === 'center') {
      const gradient = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.72);
      gradient.addColorStop(0, colors.scrim);
      gradient.addColorStop(0.56, colors.centerMid);
      gradient.addColorStop(1, colors.centerEdge);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (layout === 'top-left') {
      const gradient = ctx.createLinearGradient(0, 0, 0, h * 0.64);
      gradient.addColorStop(0, colors.scrim);
      gradient.addColorStop(1, colors.scrimSoft);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (layout === 'band') {
      ctx.fillStyle = colors.scrim;
      ctx.fillRect(0, h * 0.633, w, h * 0.367);
      ctx.fillStyle = els.accent.value;
      ctx.fillRect(0, h * 0.633, w, Math.max(4, h * 0.005));
      return;
    }
    const gradient = ctx.createLinearGradient(0, h * 0.24, 0, h);
    gradient.addColorStop(0, colors.scrimSoft);
    gradient.addColorStop(0.55, colors.scrim);
    gradient.addColorStop(1, colors.scrimStrong);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    const side = ctx.createLinearGradient(0, 0, w * 0.65, 0);
    side.addColorStop(0, colors.side);
    side.addColorStop(1, colors.scrimSoft);
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
  }

  function drawBrand(colors, copy) {
    const { width: w } = canvas;
    const pad = w * 0.06;
    const size = Math.max(12, w * 0.0115);
    const mark = Math.max(7, w * 0.007);
    ctx.fillStyle = els.accent.value;
    ctx.fillRect(pad, pad + size * 0.12, mark, mark);
    ctx.fillStyle = colors.primary;
    ctx.font = `650 ${size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText((copy.brand || 'YOUR BRAND').toUpperCase(), pad + mark + size * 0.55, pad);

    if (copy.badge) {
      const badgeSize = Math.max(9, w * 0.0092);
      ctx.font = `650 ${badgeSize}px ${FONT_MONO}`;
      const text = copy.badge.toUpperCase();
      const textWidth = ctx.measureText(text).width;
      const pillW = textWidth + badgeSize * 2.1;
      const pillH = badgeSize * 2.7;
      const x = w - pad - pillW;
      const y = pad - badgeSize * 0.35;
      ctx.strokeStyle = colors.tertiary;
      ctx.lineWidth = Math.max(1, w * 0.0011);
      ctx.beginPath();
      ctx.roundRect(x, y, pillW, pillH, pillH / 2);
      ctx.stroke();
      ctx.fillStyle = colors.primary;
      ctx.fillText(text, x + badgeSize * 1.05, y + badgeSize * 0.78);
    }
  }

  function fitHeadline(text, maxWidth, baseSize, maxLines) {
    let size = baseSize;
    let lines = [];
    for (let attempt = 0; attempt < 18; attempt += 1) {
      ctx.font = `800 ${size}px ${FONT_DISPLAY}`;
      lines = wrapLines(ctx, text, maxWidth, maxLines);
      if (lines.length <= maxLines) break;
      size *= 0.9;
    }
    return { size, lines };
  }

  function drawCta(copy, colors, x, y, maxWidth) {
    if (!copy.cta) return 0;
    const size = Math.max(13, canvas.width * 0.016);
    ctx.font = `700 ${size}px ${FONT_SANS}`;
    const label = copy.cta;
    const textWidth = ctx.measureText(label).width;
    const padX = size * 0.95;
    const height = size * 2.55;
    const width = Math.min(maxWidth, textWidth + padX * 2);
    ctx.fillStyle = els.accent.value;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, height / 2);
    ctx.fill();
    ctx.fillStyle = colors.accentText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + padX, y + height / 2);
    return height;
  }

  function draw() {
    const { width: w, height: h } = canvas;
    const copy = currentCopy();
    const theme = els.theme.value;
    const colors = palette(theme);
    const layout = els.layout.value;
    const scale = clamp(Number(els.scale.value) || 100, 70, 140) / 100;
    const pad = w * 0.06;
    const maxWidth = w - pad * 2;

    ctx.clearRect(0, 0, w, h);

    if (image && !imageError) {
      drawCover(ctx, image, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#e8dfcf');
      bg.addColorStop(1, '#b8c9ba');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(23,21,17,.18)';
      for (let y = 0; y < h; y += 24) ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = 'rgba(23,21,17,.55)';
      ctx.font = `600 ${w * 0.014}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(imageError ? 'IMAGE LOAD FAILED' : 'LOADING IMAGE…', w / 2, h / 2);
    }

    drawScrim(layout, colors);
    drawBrand(colors, copy);

    const eyebrowSize = Math.max(10, w * 0.01);
    const subSize = Math.max(15, w * 0.0195 * scale);
    const headlineBase = w * 0.074 * scale;
    const headlineFit = fitHeadline(copy.headline || '把光，留在脸上。', maxWidth * 0.86, headlineBase, 3);
    const headlineSize = headlineFit.size;
    const headlineLines = headlineFit.lines;
    const subLines = [];
    if (copy.subheadline) {
      ctx.font = `500 ${subSize}px ${FONT_SANS}`;
      subLines.push(...wrapLines(ctx, copy.subheadline, maxWidth * 0.76, 2));
    }
    const gap = w * 0.016;
    const eyebrowH = eyebrowSize * 1.4;
    const headlineH = headlineLines.length * headlineSize * 1.02;
    const subH = subLines.length * subSize * 1.35;
    const ctaH = copy.cta ? Math.max(13, w * 0.016) * 2.55 : 0;
    const blockH = eyebrowH + gap * 0.45 + headlineH + gap * 0.3 + subH + (ctaH ? gap : 0) + ctaH;
    const textX = layout === 'center' ? w / 2 : pad;
    let textY = 0;

    if (layout === 'center') {
      textY = h * 0.5 - blockH * 0.5;
    } else if (layout === 'top-left') {
      textY = pad + h * 0.12;
    } else if (layout === 'band') {
      textY = h * 0.633 + h * 0.045;
    } else {
      textY = h - pad - blockH;
    }

    ctx.textAlign = layout === 'center' ? 'center' : 'left';
    ctx.textBaseline = 'top';

    ctx.font = `650 ${eyebrowSize}px ${FONT_MONO}`;
    ctx.fillStyle = els.accent.value;
    ctx.fillText(copy.eyebrow || 'SHANGTU / CAMPAIGN', textX, textY);

    let cursor = textY + eyebrowH + gap * 0.45;
    ctx.font = `800 ${headlineSize}px ${FONT_DISPLAY}`;
    ctx.fillStyle = colors.primary;
    for (const line of headlineLines) {
      ctx.fillText(line, textX, cursor);
      cursor += headlineSize * 1.02;
    }

    cursor += gap * 0.3;
    if (subLines.length) {
      ctx.font = `500 ${subSize}px ${FONT_SANS}`;
      ctx.fillStyle = colors.secondary;
      for (const line of subLines) {
        ctx.fillText(line, textX, cursor);
        cursor += subSize * 1.35;
      }
    }

    if (ctaH) {
      cursor += gap;
      const ctaWidth = Math.min(maxWidth * 0.72, ctx.measureText(copy.cta || '').width + 40);
      const ctaX = layout === 'center' ? w / 2 - ctaWidth / 2 : textX;
      drawCta(copy, colors, ctaX, cursor, maxWidth * 0.72);
    }

    if (layout === 'band') {
      ctx.fillStyle = colors.tertiary;
      ctx.font = `500 ${Math.max(8, w * 0.0075)}px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.fillText(sourceLabel || 'SHANGTU STUDIO / COMPOSED', w - pad, h - pad * 0.5);
    } else {
      ctx.fillStyle = colors.tertiary;
      ctx.font = `500 ${Math.max(8, w * 0.0075)}px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.fillText('SHANGTU STUDIO / COMPOSED', w - pad, h - pad * 0.5);
    }
  }

  function loadImage(src) {
    const token = ++loadToken;
    image = null;
    imageError = false;
    draw();
    if (!src) {
      imageError = true;
      draw();
      return;
    }
    const absolute = new URL(src, window.location.href);
    const img = new Image();
    if (absolute.origin !== window.location.origin) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (token !== loadToken) return;
      image = img;
      imageError = false;
      sourceLabel = 'SHANGTU STUDIO / AI + TYPE';
      draw();
    };
    img.onerror = () => {
      if (token !== loadToken) return;
      image = null;
      imageError = true;
      draw();
      onToast?.('图片加载失败，可能是链接已过期或跨域受限。请重新生成或查询任务。', 'error');
    };
    img.src = absolute.href;
  }

  function open({ src, copy = {}, brand = '', aspect = '1:1', label = 'AI 画面' } = {}) {
    const [width, height] = CANVAS_SIZES[aspect] || CANVAS_SIZES['1:1'];
    canvas.width = width;
    canvas.height = height;
    baseCopy = {
      eyebrow: copy.eyebrow || 'SHANGTU / CAMPAIGN',
      headline: copy.headline || '把光，留在脸上。',
      subheadline: copy.subheadline || '一张为商品而写的画面。',
      badge: copy.badge || '',
      cta: copy.cta || '',
      brand: copy.brand || brand || 'YOUR BRAND'
    };
    setControls(baseCopy, brand);
    sourceLabel = label;
    image = null;
    imageError = false;
    draw();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    loadImage(src);
  }

  function download() {
    if (!canvas.width) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        onToast?.('导出失败，请重试。', 'error');
        return;
      }
      const filename = `${safeFilename(currentCopy().headline, 'shangtu-poster')}-${Date.now()}.png`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      onToast?.('海报 PNG 已下载。');
    }, 'image/png');
  }

  const redraw = () => draw();

  [els.headline, els.subheadline, els.badge, els.cta, els.brand].forEach((input) => {
    input?.addEventListener('input', redraw);
  });

  [els.layout, els.theme, els.accent].forEach((input) => {
    input?.addEventListener('input', redraw);
    input?.addEventListener('change', redraw);
  });

  els.scale?.addEventListener('input', () => {
    els.scaleLabel.textContent = `${els.scale.value}%`;
    redraw();
  });

  els.download?.addEventListener('click', () => {
    try {
      download();
    } catch (error) {
      onToast?.(error.message || '导出失败。', 'error');
    }
  });

  els.reset?.addEventListener('click', resetToBase);
  els.close?.addEventListener('click', () => dialog.close());

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dialog.open) dialog.close();
  });

  return {
    open,
    redraw,
    close: () => dialog.close()
  };
}
