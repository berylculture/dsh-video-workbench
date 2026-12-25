(function () {
  'use strict';
  const D = window.VW_STAGE;
  if (!D) throw new Error('VW_STAGE is missing');
  const root = document.documentElement;
  const body = document.body;
  const $ = (selector) => document.querySelector(selector);
  const ratio = new URLSearchParams(location.search).get('ratio') === '3x4' ? '3x4' : '9x16';
  body.dataset.ratio = ratio;
  const theme = D.theme || {};
  const palette = theme.palette || {};
  body.dataset.mode = theme.mode === 'dark' ? 'dark' : 'light';
  body.dataset.texture = theme.texture || 'grid';
  body.dataset.decor = theme.decor || (theme.mode === 'dark' ? 'signal' : 'lab');
  body.dataset.font = theme.displayFont || 'sans';
  for (const name of ['bg', 'bg2', 'ink', 'muted', 'accent', 'accent2', 'highlight', 'panel', 'border']) {
    root.style.setProperty(`--ts-${name}`, palette[name] || '#000000');
  }
  function rgba(hex, alpha) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
    const n = Number.parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  root.style.setProperty('--ts-accent-soft', rgba(palette.accent, 0.16));
  root.style.setProperty('--ts-accent-mid', rgba(palette.accent, 0.34));
  root.style.setProperty('--ts-highlight-soft', rgba(palette.highlight, 0.18));
  root.style.setProperty('--ts-panel-soft', rgba(palette.panel, 0.75));
  root.style.setProperty('--ts-bg-soft', rgba(palette.bg2, 0.64));
  root.style.setProperty('--ts-font-display', theme.displayFont === 'serif'
    ? '"Songti SC", "STSong", "Noto Serif CJK SC", serif'
    : theme.displayFont === 'mono'
      ? '"SFMono-Regular", Menlo, "PingFang SC", monospace'
      : '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif');

  const cover = D.cover || {};
  const lines = Array.isArray(cover.lines) && cover.lines.length
    ? cover.lines.slice(0, 3)
    : [cover.title || D.title || '视频作品'];
  const titleHost = $('#coverTitle');
  function appendAccent(node, text) {
    const accent = cover.accent || '';
    const i = accent ? text.indexOf(accent) : -1;
    if (i < 0) {
      node.append(document.createTextNode(text));
      return;
    }
    node.append(document.createTextNode(text.slice(0, i)));
    const span = document.createElement('span');
    span.className = 'c-accent';
    span.textContent = accent;
    node.append(span);
    node.append(document.createTextNode(text.slice(i + accent.length)));
  }
  for (const line of lines) {
    const row = document.createElement('div');
    row.className = 'c-line';
    appendAccent(row, String(line));
    titleHost.append(row);
  }
  $('#coverSub').textContent = cover.sub || '';
  $('#coverSub').style.display = cover.sub ? 'block' : 'none';
  $('#coverKicker').textContent = cover.kicker || 'AI LAB / FIELD NOTES';
  $('#coverBrand').textContent = D.brand || '不上班的产品经理';
  $('#coverCode').textContent = cover.code || theme.code || 'VIDEO WORKBENCH';
  let heroLoad = Promise.resolve();
  if (cover.heroImage) {
    body.classList.add('has-hero');
    const hero = $('#coverHero');
    hero.style.backgroundImage = `url(${JSON.stringify(cover.heroImage)})`;
    heroLoad = new Promise((resolve) => {
      const img = new Image(); img.onload = () => resolve(); img.onerror = () => resolve();
      img.src = new URL(cover.heroImage, location.href).href;
    });
  }
  const total = Math.max(0, Math.round(D.total || 0));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  // bottom-right meta line intentionally omitted
  if (cover.number !== undefined) $('#coverNumber').textContent = String(cover.number).padStart(2, '0');

  function fits(host) {
    if (host.scrollWidth > host.clientWidth + 2) return false;
    for (const line of host.children) {
      const range = document.createRange();
      range.selectNodeContents(line);
      const box = range.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(line).lineHeight) || 1;
      // a wrapped line is taller than its single-line-height box
      if (box.height > lh * 1.45) return false;
    }
    return true;
  }
  function fit() {
    const host = $('#coverTitle');
    const base = ratio === '3x4' ? 176 : 208;
    let size = Number(cover.size) || base;
    host.style.fontSize = `${size}px`;
    let guard = 0;
    while (!fits(host) && size > 70 && guard < 40) {
      size -= 4;
      host.style.fontSize = `${size}px`;
      guard += 1;
    }
    return size;
  }
  fit();
  Promise.all([document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(), heroLoad]).then(() => { fit(); window.__ready = true; });
})();
