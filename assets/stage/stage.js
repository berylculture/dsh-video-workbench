(function () {
  'use strict';

  const D = window.VW_STAGE;
  if (!D) throw new Error('VW_STAGE is missing');
  const root = document.documentElement;
  const body = document.body;
  const $ = (selector) => document.querySelector(selector);
  const sceneCtx = $('#sceneCanvas') ? $('#sceneCanvas').getContext('2d') : null;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  const smooth = (value) => {
    const x = clamp(value, 0, 1);
    return x * x * (3 - 2 * x);
  };
  const pad = (value) => String(value).padStart(2, '0');

  function rgba(hex, alpha) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const n = Number.parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }

  function applyTheme() {
    const theme = D.theme || {};
    const palette = theme.palette || {};
    body.dataset.mode = theme.mode === 'dark' ? 'dark' : 'light';
    body.dataset.texture = theme.texture || 'grid';
    body.dataset.decor = theme.decor || (theme.mode === 'dark' ? 'signal' : 'lab');
    body.dataset.font = theme.displayFont || 'sans';
    body.dataset.look = theme.look || '';
    const names = ['bg', 'bg2', 'ink', 'muted', 'accent', 'accent2', 'highlight', 'panel', 'border'];
    for (const name of names) {
      root.style.setProperty(`--ts-${name}`, palette[name] || '#000000');
    }
    root.style.setProperty('--ts-accent-soft', rgba(palette.accent, 0.14));
    root.style.setProperty('--ts-accent-mid', rgba(palette.accent, 0.34));
    root.style.setProperty('--ts-highlight-soft', rgba(palette.highlight, 0.17));
    root.style.setProperty('--ts-panel-soft', rgba(palette.panel, 0.72));
    root.style.setProperty('--ts-bg-soft', rgba(palette.bg2, 0.6));
    const font = theme.displayFont === 'serif'
      ? `"Songti SC", "STSong", "Noto Serif CJK SC", serif`
      : theme.displayFont === 'mono'
        ? `"SFMono-Regular", "Menlo", "PingFang SC", monospace`
        : `"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    root.style.setProperty('--ts-font-display', font);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function accentTitle(node, text, accent) {
    node.textContent = '';
    const title = String(text || '');
    const needle = String(accent || '');
    const index = needle ? title.indexOf(needle) : -1;
    if (index < 0) {
      node.textContent = title;
      return;
    }
    node.append(document.createTextNode(title.slice(0, index)));
    node.append(el('span', 'accent', needle));
    node.append(document.createTextNode(title.slice(index + needle.length)));
  }

  function getItems(slide) {
    return (Array.isArray(slide.items) ? slide.items : []).slice(0, 4).map((item) => {
      if (typeof item === 'string') return { label: '', text: item, note: '' };
      return {
        label: String(item && item.label !== undefined ? item.label : ''),
        text: String(item && item.text !== undefined ? item.text : ''),
        note: String(item && item.note !== undefined ? item.note : ''),
      };
    });
  }

  function buildContent(slide) {
    const host = $('#content');
    host.textContent = '';
    host.className = `content layout-${slide.layout || 'cards'}`;
    const items = getItems(slide);

    if (slide.layout === 'cards') {
      const grid = el('div', 'card-grid');
      items.forEach((item, index) => {
        const card = el('div', 'card stagger');
        const top = el('div', 'card-top');
        top.append(el('span', 'card-label', item.label || pad(index + 1)));
        top.append(el('span', 'card-dot', ''));
        card.append(top);
        card.append(el('div', 'card-text', item.text));
        if (item.note) card.append(el('div', 'card-note', item.note));
        grid.append(card);
      });
      host.append(grid);
      return;
    }

    if (slide.layout === 'steps') {
      const rows = el('div', 'step-list');
      items.forEach((item, index) => {
        const row = el('div', 'step-row stagger');
        row.append(el('div', 'step-no', item.label || pad(index + 1)));
        const copy = el('div', 'step-copy');
        copy.append(el('div', 'step-text', item.text));
        if (item.note) copy.append(el('div', 'step-note', item.note));
        row.append(copy);
        row.append(el('div', 'step-arrow', index === items.length - 1 ? '●' : '→'));
        rows.append(row);
      });
      host.append(rows);
      return;
    }

    if (slide.layout === 'compare') {
      const grid = el('div', 'compare-grid');
      items.forEach((item, index) => {
        const box = el('div', `compare-box stagger ${index % 2 ? 'compare-b' : 'compare-a'}`);
        box.append(el('div', 'compare-label', item.label || (index ? 'B' : 'A')));
        box.append(el('div', 'compare-text', item.text));
        if (item.note) box.append(el('div', 'compare-note', item.note));
        grid.append(box);
      });
      host.append(grid);
      return;
    }

    if (slide.layout === 'quote') {
      const quote = el('div', 'quote-wrap stagger');
      quote.append(el('div', 'quote-mark', '“'));
      quote.append(el('div', 'quote-text', items[0] ? items[0].text : slide.sub || slide.title));
      if (items[0] && items[0].note) quote.append(el('div', 'quote-note', items[0].note));
      host.append(quote);
      return;
    }

    // statement: let the title breathe. Optional one-line takeaway / number.
    if (items.length) {
      const block = el('div', 'statement-block stagger');
      block.append(el('div', 'statement-label', items[0].label || 'TAKEAWAY'));
      block.append(el('div', 'statement-text', items[0].text));
      if (items[0].note) block.append(el('div', 'statement-note', items[0].note));
      host.append(block);
    } else {
      const line = el('div', 'statement-rule stagger');
      line.append(el('span', '', ''));
      host.append(line);
    }
  }

  function fitTitle(text) {
    const node = $('#title');
    let size = text.length <= 7 ? 172 : text.length <= 11 ? 148 : text.length <= 15 ? 126 : 108;
    node.style.fontSize = `${size}px`;
    let guard = 0;
    while (node.scrollWidth > node.clientWidth + 2 && size > 68 && guard < 24) {
      size -= 4;
      node.style.fontSize = `${size}px`;
      guard += 1;
    }
    let guardHeight = 0;
    const maxHeight = () => size * 1.055 * 2 + 6;
    while (node.scrollHeight > maxHeight() && size > 64 && guardHeight < 28) {
      size -= 4;
      node.style.fontSize = `${size}px`;
      guardHeight += 1;
    }
  }

  let lastSlide = -1;
  let staggerNodes = [];
  let lastCaption = '';

  function paintSlide(slide, index) {
    $('#kicker').textContent = slide.kicker || `CHAPTER ${pad(index + 1)}`;
    $('#counter').textContent = `${pad(index + 1)} / ${pad(D.slides.length)}`;
    $('#decorNum').textContent = pad(index + 1);
    $('#topCode').textContent = (D.theme && D.theme.code) || 'VIDEO WORKBENCH';
    accentTitle($('#title'), slide.title || '', slide.accent || '');
    fitTitle($('#title').textContent || '');
    const sub = $('#sub');
    sub.textContent = slide.sub || '';
    sub.style.display = slide.sub ? 'block' : 'none';
    const content = $('#content');
    content.textContent = '';
    content.style.display = 'none';
    staggerNodes = [];
    lastCaption = '';
  }

  function formatClock(seconds) {
    const value = Math.max(0, Math.round(seconds || 0));
    const m = Math.floor(value / 60);
    const s = value % 60;
    return `${pad(m)}:${pad(s)}`;
  }

  function hideTail() {
    $('#tail').style.opacity = '0';
    $('#tail').style.visibility = 'hidden';
  }

  window.setTime = function (time) {
    const t = clamp(Number(time) || 0, 0, D.total);
    let index = D.slides.findIndex((slide) => t >= slide.start && t < slide.end);
    if (index < 0) index = Math.max(0, D.slides.length - 1);
    const slide = D.slides[index];
    if (index !== lastSlide) {
      lastSlide = index;
      paintSlide(slide, index);
    }
    const local = t - slide.start;
    const enter = smooth(local / 0.42);
    const slideEl = $('#slide');
    slideEl.style.opacity = String(0.15 + 0.85 * enter);
    slideEl.style.transform = `translateY(${(1 - enter) * 24}px)`;

    if (sceneCtx && window.VW_SCENE) window.VW_SCENE.draw(sceneCtx, D.theme, slide, local, index);

    const caption = $('#caption');
    const tailOn = t >= D.voiceEnd - 0.04;
    if (tailOn) {
      caption.style.opacity = '0';
    } else {
      const localMs = Math.round(local * 1000);
      const cue = (slide.cues || []).find((item) => localMs >= item.s && localMs < item.e);
      if (cue) {
        const text = cue.text || '';
        if (text !== lastCaption) {
          lastCaption = text;
          caption.textContent = text;
          caption.style.fontSize = D.theme && D.theme.decor === 'signal' ? '38px' : '40px';
          let size = parseInt(caption.style.fontSize, 10) || 40;
          let guard = 0;
          while (caption.scrollWidth > caption.clientWidth && size > 27 && guard < 20) {
            size -= 1;
            caption.style.fontSize = `${size}px`;
            guard += 1;
          }
        }
        caption.style.opacity = '1';
      } else {
        caption.style.opacity = '0';
      }
    }

    const tail = $('#tail');
    if (t >= D.voiceEnd - 0.04) {
      const k = smooth((t - (D.voiceEnd - 0.04)) / 0.35);
      tail.style.visibility = 'visible';
      tail.style.opacity = String(k);
    } else {
      hideTail();
    }

    $('#progressFill').style.width = `${clamp((t / D.total) * 100, 0, 100)}%`;
    $('#timecode').textContent = `${formatClock(t)} / ${formatClock(D.total)}`;
  };

  window.getLayoutReport = function () {
    const report = [];
    for (let i = 0; i < D.slides.length; i += 1) {
      const slide = D.slides[i];
      const mid = Math.min(slide.end - 0.25, slide.start + Math.max(1.8, Math.min(3.2, slide.end - slide.start - 0.3)));
      window.setTime(mid);
      const title = $('#title');
      const titleStyle = getComputedStyle(title);
      const titleLineHeight = parseFloat(titleStyle.lineHeight) || parseFloat(titleStyle.fontSize) * 1.05;
      const content = $('#content');
      const slideRect = $('#slide').getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      const captionRect = $('#caption').getBoundingClientRect();
      const contentTooLow = contentRect.bottom > captionRect.top - 6;
      const issues = [];
      if (title.scrollWidth > title.clientWidth + 2) issues.push('title-horizontal');
      // Chromium reports a little glyph overflow above one line even when the
      // text visually fits; allow up to roughly half a line there.
      if (title.scrollHeight > title.clientHeight + Math.max(12, titleLineHeight * 0.55)) issues.push('title-vertical');
      if (content.scrollWidth > content.clientWidth + 2) issues.push('content-horizontal');
      if (content.scrollHeight > content.clientHeight + 2) issues.push('content-vertical');
      if (contentTooLow) issues.push('content-caption-overlap');
      if (slideRect.bottom > 1920 || titleRect.left < 0 || titleRect.right > 1080) issues.push('out-of-frame');
      report.push({
        n: i + 1,
        title: slide.title,
        layout: slide.layout,
        issues,
        titleFont: title.style.fontSize,
        contentHeight: Math.round(contentRect.height),
        contentScrollHeight: content.scrollHeight,
      });
    }
    window.setTime(0);
    return report;
  };

  applyTheme();
  const s0 = D.slides[0];
  const cover = D.cover || {};
  $('#brandName').textContent = D.brand || '不上班的产品经理';
  $('#themeName').textContent = (D.theme && D.theme.name) || 'VIDEO WORKBENCH';
  $('#tailTitle').textContent = (D.tail && D.tail.title) || (cover.sub || '你怎么看？');
  $('#tailSub').textContent = (D.tail && D.tail.sub) || '评论区聊聊';
  $('#tailBrand').textContent = D.brand || '不上班的产品经理';
  hideTail();
  window.setTime(0);
  if ('fonts' in document) {
    document.fonts.ready.then(() => {
      if (lastSlide === 0) {
        paintSlide(s0, 0);
        window.setTime(0);
      }
      window.__ready = true;
    });
  } else {
    window.__ready = true;
  }
})();
