(function () {
  'use strict';

  const W = 1080;
  const H = 1920;
  const TAU = Math.PI * 2;
  const SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", serif';
  const MONO = '"SFMono-Regular", "Menlo", "PingFang SC", monospace';

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const easeOut = (v) => 1 - Math.pow(1 - clamp(v), 3);
  const easeInOut = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); };

  function rgba(hex, alpha = 1) {
    const clean = String(hex || '#000000').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
    const n = Number.parseInt(full, 16);
    if (!Number.isFinite(n)) return `rgba(0,0,0,${alpha})`;
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${clamp(alpha, 0, 1)})`;
  }

  function font(theme, size, weight = 650, display = false) {
    const face = display
      ? theme.displayFont === 'serif' ? SERIF : theme.displayFont === 'mono' ? MONO : SANS
      : SANS;
    return `${weight} ${Math.round(size)}px ${face}`;
  }

  function roundPath(ctx, x, y, w, h, r) {
    const q = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + q, y);
    ctx.arcTo(x + w, y, x + w, y + h, q);
    ctx.arcTo(x + w, y + h, x, y + h, q);
    ctx.arcTo(x, y + h, x, y, q);
    ctx.arcTo(x, y, x + w, y, q);
    ctx.closePath();
  }

  function glowDisc(ctx, x, y, radius, color, alpha = 1) {
    if (radius <= 0 || alpha <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.35, rgba(color, alpha * 0.42));
    g.addColorStop(0.72, rgba(color, alpha * 0.1));
    g.addColorStop(1, rgba(color, 0));
    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function strokeEllipse(ctx, cx, cy, rx, ry, rotation, color, width = 2, alpha = 1, dash = null) {
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), rotation, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function strokePolyline(ctx, points, color, width = 2, alpha = 1) {
    if (!points.length) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
    ctx.restore();
  }

  function polygon(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
  }

  function drawLabel(ctx, text, x, y, theme, options = {}) {
    const value = String(text || '').trim();
    if (!value) return null;
    const P = theme.palette;
    const maxWidth = options.maxWidth || 250;
    let size = options.size || 29;
    ctx.save();
    ctx.font = font(theme, size, options.weight || 650);
    let measured = ctx.measureText(value).width;
    if (measured > maxWidth) {
      size = Math.max(20, Math.floor(size * maxWidth / measured));
      ctx.font = font(theme, size, options.weight || 650);
      measured = ctx.measureText(value).width;
    }
    const padX = 13;
    const padY = 8;
    const boxW = measured + padX * 2 + 6;
    const boxH = size + padY * 2;
    let bx = x - boxW / 2;
    if (options.align === 'left') bx = x;
    if (options.align === 'right') bx = x - boxW;
    const by = y - boxH / 2;
    const alpha = options.alpha === undefined ? 1 : options.alpha;
    if (alpha <= 0.01) { ctx.restore(); return null; }
    const dark = theme.mode === 'dark';
    const accent = options.color || P.accent;
    const shade = dark ? 0.72 : 0.86;
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = rgba(P.panel, shade);
    roundPath(ctx, bx, by, boxW, boxH, theme.material === 'paper' ? 4 : 12);
    ctx.fill();
    ctx.strokeStyle = rgba(accent, dark ? 0.42 : 0.28);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = rgba(accent, 0.9);
    ctx.fillRect(bx + 1, by + 7, 3, boxH - 14);
    ctx.strokeStyle = rgba(accent, dark ? 0.72 : 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + boxW - 22, by + 1);
    ctx.lineTo(bx + boxW - 1, by + 1);
    ctx.lineTo(bx + boxW - 1, by + 18);
    ctx.stroke();
    ctx.fillStyle = options.color || P.ink;
    ctx.font = font(theme, size, options.weight || 650);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, bx + padX + 6, y + 0.5);
    ctx.restore();
    return { x: bx, y: by, w: boxW, h: boxH };
  }

  function drawBigWord(ctx, text, x, y, theme, options = {}) {
    const value = String(text || '').trim();
    if (!value) return;
    const P = theme.palette;
    const maxWidth = options.maxWidth || 800;
    let size = options.size || 140;
    ctx.save();
    ctx.font = font(theme, size, options.weight || 800, true);
    const observed = ctx.measureText(value).width;
    if (observed > maxWidth) size = Math.max(42, Math.floor(size * maxWidth / observed));
    const alpha = options.alpha === undefined ? 1 : options.alpha;
    if (alpha <= 0.01) { ctx.restore(); return; }
    const dark = theme.mode === 'dark';
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.scale(0.94 + 0.06 * (options.reveal === undefined ? 1 : options.reveal), 0.94 + 0.06 * (options.reveal === undefined ? 1 : options.reveal));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(theme, size, options.weight || 800, true);
    if (dark) {
      ctx.globalAlpha *= 0.72;
      ctx.fillStyle = rgba(P.accent2, 0.6);
      ctx.fillText(value, -3, 1);
      ctx.fillStyle = rgba(P.accent, 0.7);
      ctx.fillText(value, 3, -1);
      ctx.globalAlpha /= 0.72;
      ctx.shadowColor = rgba(options.color || P.accent, 0.72);
      ctx.shadowBlur = theme.material === 'neon' ? 34 : 14;
      ctx.fillStyle = options.color || P.ink;
      ctx.fillText(value, 0, 0);
    } else {
      ctx.fillStyle = options.color || P.ink;
      ctx.fillText(value, 0, 0);
      ctx.strokeStyle = rgba(options.color || P.accent, 0.75);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-Math.min(size * value.length * 0.46, maxWidth * 0.48), size * 0.58);
      ctx.lineTo(Math.min(size * value.length * 0.46, maxWidth * 0.48), size * 0.58);
      ctx.stroke();
    }
    ctx.restore();
  }

  function atmosphere(ctx, theme, t, index) {
    const dark = theme.mode === 'dark';
    const P = theme.palette;
    const count = dark ? 90 : 24;
    for (let i = 0; i < count; i += 1) {
      const x = hash(i * 7.13 + index * 5.2) * W;
      const y = hash(i * 11.71 + 3) * H;
      const pulse = 0.2 + 0.5 * Math.abs(Math.sin(t * (0.35 + hash(i) * 0.7) + hash(i + 8) * TAU));
      ctx.fillStyle = rgba(dark ? P.ink : P.accent, dark ? pulse * 0.36 : pulse * 0.22);
      ctx.beginPath();
      ctx.arc(x, y, dark ? 1 + hash(i + 4) * 1.5 : 0.8 + hash(i + 4), 0, TAU);
      ctx.fill();
    }
    if (dark) {
      ctx.save();
      ctx.strokeStyle = rgba(P.accent, 0.12);
      ctx.lineWidth = 1;
      const hy = 1390 + Math.sin(t * 0.2) * 8;
      for (let i = -12; i <= 12; i += 1) {
        ctx.beginPath();
        ctx.moveTo(540 + i * 40, hy);
        ctx.lineTo(540 + i * 190, 1660);
        ctx.stroke();
      }
      for (let j = 1; j < 5; j += 1) {
        const y = hy + Math.pow(j / 5, 1.6) * (1660 - hy) * 2;
        if (y > 1650) break;
        ctx.beginPath();
        ctx.moveTo(80, y);
        ctx.lineTo(1000, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawOrbit(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const cx = 540;
    const cy = 1036;
    const intro = easeOut(t / 0.65);
    const scene = slide.scene || {};
    const labels = (scene.labels || []).slice(0, 4);
    const rings = [
      { rx: 288, ry: 92, rot: -0.24, speed: 0.20 },
      { rx: 366, ry: 123, rot: -0.15, speed: -0.13 },
      { rx: 432, ry: 158, rot: -0.08, speed: 0.09 },
    ];
    ctx.save();
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    glowDisc(ctx, cx, cy, 430, P.accent, 0.16 * intro);
    glowDisc(ctx, cx, cy, 220, P.accent2, 0.12 * intro);
    ctx.restore();
    rings.forEach((r, i) => {
      strokeEllipse(ctx, cx, cy, r.rx, r.ry, r.rot, rgba(i === 0 ? P.accent : P.accent2, i === 0 ? 0.55 : 0.28), i === 0 ? 2.6 : 1.6, intro, i === 1 ? [9, 12] : null);
      for (let k = 0; k < 20; k += 1) {
        const a = k * TAU / 20 + r.rot;
        const c = Math.cos(r.rot), s = Math.sin(r.rot);
        const ex = r.rx * Math.cos(a), ey = r.ry * Math.sin(a);
        const x = cx + ex * c - ey * s;
        const y = cy + ex * s + ey * c;
        ctx.fillStyle = rgba(P.accent, 0.19 * intro);
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill();
      }
    });
    labels.forEach((label, i) => {
      const ring = rings[i % rings.length];
      const angle = t * ring.speed + i * (TAU / Math.max(1, labels.length)) + 0.6;
      const c = Math.cos(ring.rot), s = Math.sin(ring.rot);
      const ex = ring.rx * Math.cos(angle), ey = ring.ry * Math.sin(angle);
      const x = cx + ex * c - ey * s;
      const y = cy + ex * s + ey * c;
      const reveal = easeOut(clamp((t - 0.25 - i * 0.15) / 0.45));
      ctx.save();
      ctx.globalAlpha *= reveal;
      ctx.strokeStyle = rgba(i % 2 ? P.accent2 : P.accent, 0.3);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
      glowDisc(ctx, x, y, 38, i % 2 ? P.accent2 : P.accent, 0.55);
      ctx.fillStyle = P.ink;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
      ctx.restore();
      drawLabel(ctx, label, clamp(x, 175, 905), y + (y < cy ? -60 : 62), theme, {
        size: 28, maxWidth: 210, alpha: reveal,
      });
    });
    const orb = ctx.createRadialGradient(cx - 28, cy - 32, 12, cx, cy, 116);
    orb.addColorStop(0, rgba(P.ink, 0.92));
    orb.addColorStop(0.26, rgba(P.accent, 0.75));
    orb.addColorStop(0.64, rgba(P.accent2, 0.28));
    orb.addColorStop(1, rgba(P.accent2, 0));
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(cx, cy, 116, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.35); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 82 + Math.sin(t * 2.3) * 4, 0, TAU); ctx.stroke();
    ctx.restore();
    drawBigWord(ctx, scene.emphasis || slide.accent, cx, cy, theme, { size: 92, maxWidth: 165, reveal: intro, alpha: intro });
  }

  function drawSplit(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const cx = 540;
    const top = 580;
    const bottom = 1510;
    const intro = easeOut(t / 0.7);
    const labels = (slide.scene && slide.scene.labels) || [];
    const left = labels[0] || slide.accent || '这一边';
    const right = labels[1] || '另一边';
    let grad = ctx.createLinearGradient(70, 0, cx, 0);
    grad.addColorStop(0, rgba(P.accent, 0));
    grad.addColorStop(1, rgba(P.accent, dark ? 0.16 : 0.1));
    ctx.fillStyle = grad;
    ctx.fillRect(70, top, cx - 70, bottom - top);
    grad = ctx.createLinearGradient(1010, 0, cx, 0);
    grad.addColorStop(0, rgba(P.highlight, 0));
    grad.addColorStop(1, rgba(P.highlight, dark ? 0.15 : 0.09));
    ctx.fillStyle = grad;
    ctx.fillRect(cx, top, 470, bottom - top);
    for (let side = 0; side < 2; side += 1) {
      const col = side ? P.highlight : P.accent;
      const dir = side ? 1 : -1;
      for (let i = 0; i < 11; i += 1) {
        const y0 = top + 35 + i * 79;
        const shift = ((t * 34 + i * 13) % 30);
        ctx.strokeStyle = rgba(col, dark ? 0.2 : 0.18);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(side ? cx + 55 + (i % 4) * 19 : cx - 55 - (i % 4) * 19, y0 + shift);
        ctx.lineTo(side ? 1000 : 80, y0 + shift + 75);
        ctx.stroke();
      }
    }
    const rift = [];
    for (let i = 0; i <= 20; i += 1) {
      const y = top + (bottom - top) * i / 20;
      const x = cx + (i % 2 ? 1 : -1) * (17 + 8 * Math.sin(t * 1.3 + i));
      rift.push([x, y]);
    }
    polygon(ctx, [[cx - 55, top], [cx - 55, bottom], [cx - 2, bottom], [cx - 2, top]]);
    ctx.fillStyle = rgba(P.accent2, 0.07);
    ctx.fill();
    polygon(ctx, [[cx + 55, top], [cx + 55, bottom], [cx + 2, bottom], [cx + 2, top]]);
    ctx.fillStyle = rgba(P.highlight, 0.07);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rift[0][0], rift[0][1]);
    for (let i = 1; i < rift.length; i += 1) ctx.lineTo(rift[i][0], rift[i][1]);
    ctx.strokeStyle = rgba(P.accent2, dark ? 0.45 : 0.35);
    ctx.lineWidth = 14;
    ctx.shadowColor = rgba(P.accent2, 0.5);
    ctx.shadowBlur = dark ? 34 : 8;
    ctx.stroke();
    ctx.strokeStyle = rgba(P.ink, 0.9);
    ctx.lineWidth = 2.5;
    ctx.shadowBlur = 0;
    ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 20; i += 1) {
      const phase = (hash(i + index) + t * 0.04) % 1;
      const y = lerp(top, bottom, phase);
      const x = cx + (hash(i * 4) - 0.5) * 60;
      ctx.fillStyle = rgba(i % 2 ? P.highlight : P.accent, (0.25 + 0.45 * Math.sin(phase * 12)) * intro);
      ctx.beginPath(); ctx.arc(x, y, 1.5 + hash(i + 5) * 2.2, 0, TAU); ctx.fill();
    }
    drawLabel(ctx, left, 226, 955, theme, { maxWidth: 282, size: 32, color: P.accent, alpha: intro });
    drawLabel(ctx, right, 854, 955, theme, { maxWidth: 282, size: 32, color: P.highlight, alpha: intro });
    if (slide.scene && slide.scene.emphasis) {
      drawBigWord(ctx, slide.scene.emphasis, cx, 1310, theme, { size: 96, maxWidth: 300, alpha: 0.25, color: P.ink, reveal: intro });
    }
  }

  function drawStack(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 5);
    const n = Math.max(1, labels.length);
    const top = 850;
    const bottom = 1400;
    const step = n > 1 ? (bottom - top) / (n - 1) : 0;
    const cx = 540;
    for (let i = 0; i < n; i += 1) {
      const rev = easeOut(clamp((t - 0.15 - i * 0.13) / 0.42));
      if (rev <= 0.01) continue;
      const y = bottom - i * step + (1 - rev) * 22;
      const w = 500 - i * 18;
      const skew = 96;
      const depth = 54;
      const topY = y - depth;
      ctx.save();
      ctx.globalAlpha *= rev;
      ctx.fillStyle = rgba(P.highlight, dark ? 0.12 : 0.12);
      polygon(ctx, [[cx - w / 2, y + 24], [cx + w / 2, y + 24], [cx + w / 2, y], [cx - w / 2, y]]);
      ctx.fill();
      const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
      g.addColorStop(0, rgba(i === n - 1 ? P.accent : P.accent2, dark ? 0.34 : 0.25));
      g.addColorStop(0.5, rgba(P.panel, dark ? 0.88 : 0.94));
      g.addColorStop(1, rgba(i === n - 1 ? P.highlight : P.accent, dark ? 0.24 : 0.2));
      ctx.fillStyle = g;
      polygon(ctx, [[cx - w / 2, y], [cx + w / 2, y], [cx + w / 2 + skew, topY], [cx - w / 2 + skew, topY]]);
      ctx.fill();
      ctx.strokeStyle = rgba(i === n - 1 ? P.accent : P.border, i === n - 1 ? 0.9 : 0.62);
      ctx.lineWidth = i === n - 1 ? 2.6 : 1.6;
      if (dark && i === n - 1) { ctx.shadowColor = rgba(P.accent, 0.55); ctx.shadowBlur = 20; }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba(P.accent, 0.25);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx - w / 2 + skew, topY); ctx.lineTo(cx + w / 2 + skew, topY); ctx.stroke();
      ctx.restore();
      drawLabel(ctx, labels[i] || '', cx + skew / 2, y - depth / 2, theme, {
        size: 29, maxWidth: 390, alpha: rev,
        color: i === n - 1 ? P.accent : undefined,
      });
      ctx.fillStyle = rgba(P.muted, 0.7 * rev);
      ctx.font = font(theme, 20, 650, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1).padStart(2, '0'), 107, y - 25);
    }
    if (slide.scene && slide.scene.emphasis) {
      drawBigWord(ctx, slide.scene.emphasis, 540, 703, theme, { size: 86, maxWidth: 800, alpha: easeOut(t / 0.5) });
    }
  }

  function spline(points, samples = 180) {
    const out = [];
    const n = points.length;
    for (let i = 0; i < n - 1; i += 1) {
      const p0 = i === 0 ? points[0] : points[i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = i + 2 >= n ? points[n - 1] : points[i + 2];
      const parts = Math.max(12, Math.round(samples / (n - 1)));
      for (let j = 0; j < parts; j += 1) {
        const tt = j / parts;
        const t2 = tt * tt;
        const t3 = t2 * tt;
        out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * tt + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * tt + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        });
      }
    }
    out.push({ x: points[n - 1].x, y: points[n - 1].y });
    return out;
  }

  function drawFlow(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 4);
    const layouts = {
      1: [[540, 1080]],
      2: [[300, 1200], [760, 980]],
      3: [[175, 1300], [540, 1000], [870, 1180]],
      4: [[155, 1300], [390, 1020], [665, 1250], [900, 940]],
    };
    const pts = layouts[labels.length] || layouts[3];
    const curve = spline(pts.map(([x, y]) => ({ x, y })));
    const progress = easeInOut(clamp((t - 0.15) / Math.max(0.7, Math.min(5.5, dur * 0.72))));
    const upto = Math.max(2, Math.floor(curve.length * progress));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(P.border, 0.44);
    ctx.restore();
    if (curve.length > 1) {
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = rgba(P.border, dark ? 0.52 : 0.5);
      ctx.lineWidth = 3;
      ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(curve[0].x, curve[0].y);
      for (let i = 1; i < curve.length; i += 1) ctx.lineTo(curve[i].x, curve[i].y);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = rgba(P.accent, 0.86);
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      if (dark) { ctx.shadowColor = rgba(P.accent, 0.8); ctx.shadowBlur = 20; }
      ctx.beginPath(); ctx.moveTo(curve[0].x, curve[0].y);
      for (let i = 1; i < upto; i += 1) ctx.lineTo(curve[i].x, curve[i].y);
      ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 4; k += 1) {
        const idx = Math.floor(((t * 0.13 + k / 4) % 1) * (curve.length - 1));
        const p = curve[idx];
        glowDisc(ctx, p.x, p.y, 22, k % 2 ? P.highlight : P.accent2, 0.58);
        ctx.fillStyle = rgba(P.ink, 0.9);
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, TAU); ctx.fill();
      }
    }
    pts.forEach(([x, y], i) => {
      const on = progress >= i / Math.max(1, pts.length - 1) - 0.04;
      const rev = easeOut(clamp((t - 0.2 - i * 0.14) / 0.35));
      ctx.save();
      ctx.globalAlpha *= Math.max(0.25, rev);
      glowDisc(ctx, x, y, 52, i % 2 ? P.highlight : P.accent, on ? 0.5 : 0.18);
      ctx.fillStyle = rgba(on ? P.accent : P.panel, on ? 0.92 : 0.7);
      ctx.strokeStyle = rgba(P.accent, 0.9); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 20, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = on ? rgba('#05101e', 0.86) : P.ink;
      ctx.font = font(theme, 18, 750, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1).padStart(2, '0'), x, y + 1);
      ctx.restore();
      drawLabel(ctx, labels[i], clamp(x, 130, 950), y - 69, theme, { size: 28, maxWidth: 205, alpha: rev });
    });
    if (slide.scene && slide.scene.emphasis) {
      drawBigWord(ctx, slide.scene.emphasis, 540, 708, theme, { size: 90, maxWidth: 760, alpha: easeOut(t / 0.5) });
    }
  }

  function drawFilter(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const cx = 540;
    const topY = 655;
    const neckY = 1135;
    const bottomY = 1435;
    const intro = easeOut(t / 0.75);
    ctx.save();
    ctx.globalAlpha *= intro;
    const g = ctx.createLinearGradient(0, topY, 0, bottomY);
    g.addColorStop(0, rgba(P.accent, dark ? 0.2 : 0.13));
    g.addColorStop(0.48, rgba(P.panel, dark ? 0.55 : 0.72));
    g.addColorStop(1, rgba(P.highlight, dark ? 0.15 : 0.08));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(120, topY);
    ctx.bezierCurveTo(255, topY + 146, 400, 960, 405, neckY);
    ctx.lineTo(675, neckY);
    ctx.bezierCurveTo(680, 960, 825, topY + 146, 960, topY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(P.accent2, 0.72);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = rgba(P.highlight, 0.32);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx, topY, 420, 48, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, neckY, 135, 26, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    for (let i = 0; i < 56; i += 1) {
      const ph = (t * 0.17 + hash(i + index) * 1.3) % 1;
      const y = lerp(topY - 30, neckY, ph);
      const spread = 430 * Math.pow(1 - ph, 1.15);
      const x = cx + (hash(i * 3.3 + 7) * 2 - 1) * spread;
      const pass = i % 5 === 0;
      ctx.fillStyle = rgba(pass ? P.highlight : P.accent, 0.14 + 0.48 * (1 - ph));
      ctx.beginPath(); ctx.arc(x, y, (pass ? 3.5 : 2) + hash(i) * 1.8, 0, TAU); ctx.fill();
      if (pass) {
        const q = (t * 0.26 + hash(i) * 0.8) % 1;
        const qy = lerp(neckY, bottomY, q);
        glowDisc(ctx, cx + (hash(i + 5) - 0.5) * 70 * (1 - q), qy, 22, P.highlight, 0.38 * (1 - q));
      }
    }
    ctx.restore();
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, 540, 800, theme, { size: 88, maxWidth: 430, alpha: intro });
    if (labels[0]) drawLabel(ctx, labels[0], cx, 594, theme, { size: 29, maxWidth: 360, alpha: intro });
    if (labels[1]) drawLabel(ctx, labels[1], cx, 1000, theme, { size: 29, maxWidth: 290, alpha: intro });
    if (labels[2]) drawLabel(ctx, labels[2], cx, 1492, theme, { size: 29, maxWidth: 360, alpha: intro });
  }

  function drawBalance(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const cx = 540;
    const pivotY = 1030;
    const beam = 315;
    const tilt = Math.sin(t * 0.62) * 0.07;
    const leftX = cx - Math.cos(tilt) * beam;
    const rightX = cx + Math.cos(tilt) * beam;
    const leftY = pivotY - Math.sin(tilt) * beam;
    const rightY = pivotY + Math.sin(tilt) * beam;
    const leftPanY = leftY + 248;
    const rightPanY = rightY + 248;
    const intro = easeOut(t / 0.65);
    ctx.save();
    glowDisc(ctx, cx, pivotY, 300, P.accent, 0.1 * intro);
    ctx.strokeStyle = rgba(P.border, 0.45); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, pivotY); ctx.lineTo(cx, 1375); ctx.stroke();
    polygon(ctx, [[cx - 85, 1418], [cx + 85, 1418], [cx + 25, 1270], [cx - 25, 1270]]);
    ctx.fillStyle = rgba(P.panel, dark ? 0.6 : 0.82); ctx.fill();
    ctx.strokeStyle = rgba(P.accent, 0.4); ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.lineCap = 'round';
    glowDisc(ctx, cx, pivotY, 70, P.accent, 0.5);
    ctx.strokeStyle = rgba(P.ink, 0.86);
    ctx.lineWidth = 8;
    ctx.shadowColor = rgba(P.accent, 0.7);
    ctx.shadowBlur = dark ? 22 : 5;
    ctx.beginPath(); ctx.moveTo(leftX, leftY); ctx.lineTo(rightX, rightY); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(P.accent2, 0.6); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(leftX, leftY); ctx.lineTo(leftX, leftPanY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rightX, rightY); ctx.lineTo(rightX, rightPanY); ctx.stroke();
    [leftPanY, rightPanY].forEach((py, i) => {
      const px = i ? rightX : leftX;
      const col = i ? P.highlight : P.accent;
      ctx.strokeStyle = rgba(col, 0.65); ctx.fillStyle = rgba(col, dark ? 0.18 : 0.15);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(px, py, 95, 23, 0, 0, TAU); ctx.fill(); ctx.stroke();
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = rgba(col, 0.35);
        ctx.beginPath(); ctx.arc(px - 35 + k * 35, py - 16 - k * 4, 10, 0, TAU); ctx.fill();
      }
      drawLabel(ctx, labels[i] || '', px, py - 70, theme, { size: 30, maxWidth: 250, color: col, alpha: intro });
    });
    ctx.fillStyle = rgba(P.ink, 0.9);
    ctx.beginPath(); ctx.arc(cx, pivotY, 14, 0, TAU); ctx.fill();
    ctx.restore();
    if (slide.scene && slide.scene.emphasis) {
      drawBigWord(ctx, slide.scene.emphasis, cx, 755, theme, { size: 82, maxWidth: 740, alpha: intro });
    }
  }

  function drawWave(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const left = 130;
    const right = 950;
    const base = 1375;
    const top = 900;
    const count = 32;
    const intro = easeOut(t / 0.7);
    ctx.save();
    ctx.strokeStyle = rgba(P.border, 0.48); ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = lerp(top, base, i / 4);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
    }
    for (let i = 0; i <= 8; i += 1) {
      const x = lerp(left, right, i / 8);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, base); ctx.stroke();
    }
    ctx.restore();
    const peak = [];
    for (let i = 0; i < count; i += 1) {
      const x = lerp(left + 14, right - 14, i / (count - 1));
      const h = (0.18 + 0.62 * Math.abs(Math.sin(i * 0.42 + t * 0.85)) * (0.55 + 0.45 * hash(i + index))) * (base - top) * intro;
      const y = base - h;
      const g = ctx.createLinearGradient(0, base, 0, y);
      g.addColorStop(0, rgba(P.accent, dark ? 0.72 : 0.58));
      g.addColorStop(0.6, rgba(P.accent2, dark ? 0.28 : 0.22));
      g.addColorStop(1, rgba(P.accent2, 0));
      ctx.fillStyle = g;
      roundPath(ctx, x - 8, y, 16, h, 5);
      ctx.fill();
      peak.push({ x, y });
    }
    strokePolyline(ctx, peak, rgba(P.highlight, 0.92), 2.5, intro);
    ctx.save();
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = rgba(P.highlight, 0.5); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(left, 1020); ctx.lineTo(right, 1020); ctx.stroke();
    ctx.restore();
    if (labels[0]) drawLabel(ctx, labels[0], labels.length === 1 ? 540 : 230, 632, theme, { size: 28, maxWidth: 300, alpha: intro });
    if (labels[1]) drawLabel(ctx, labels[1], 850, 632, theme, { size: 28, maxWidth: 300, alpha: intro });
    if (slide.scene && slide.scene.emphasis) {
      drawBigWord(ctx, slide.scene.emphasis, 540, 800, theme, { size: 104, maxWidth: 720, alpha: intro, color: P.highlight });
    }
  }

  function drawNetwork(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 4);
    const n = Math.max(2, labels.length);
    const pts = labels.map((label, i) => {
      const angle = -Math.PI / 2 + i * TAU / n;
      return { x: 540 + Math.cos(angle) * (n === 4 ? 305 : 285), y: 1040 + Math.sin(angle) * (n === 4 ? 245 : 220) };
    });
    const intro = easeOut(t / 0.8);
    ctx.save();
    glowDisc(ctx, 540, 1040, 390, P.accent2, 0.1 * intro);
    ctx.strokeStyle = rgba(P.border, 0.6); ctx.lineWidth = 1.4;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      ctx.strokeStyle = rgba(i % 2 ? P.accent2 : P.accent, 0.32);
      ctx.beginPath(); ctx.moveTo(540, 1040); ctx.lineTo(a.x, a.y); ctx.stroke();
      const b = pts[(i + 1) % pts.length];
      ctx.strokeStyle = rgba(P.border, 0.32);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      for (let k = 0; k < 8; k += 1) {
        const q = (t * 0.1 + k / 8 + i * 0.07) % 1;
        const px = lerp(540, a.x, q), py = lerp(1040, a.y, q);
        ctx.fillStyle = rgba(i % 2 ? P.highlight : P.accent, 0.55);
        ctx.beginPath(); ctx.arc(px, py, 2.2, 0, TAU); ctx.fill();
      }
    }
    for (let i = 0; i < 5; i += 1) {
      const a = hash(i * 3 + index) * TAU;
      const r = 340 + hash(i + 8) * 120;
      const x = 540 + Math.cos(a) * r;
      const y = 1040 + Math.sin(a) * 210;
      ctx.strokeStyle = rgba(P.border, 0.18); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(540, 1040); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = rgba(P.accent2, 0.5); ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
    }
    pts.forEach((pt, i) => {
      const rev = easeOut(clamp((t - 0.3 - i * 0.14) / 0.36));
      ctx.save(); ctx.globalAlpha *= Math.max(0.15, rev);
      glowDisc(ctx, pt.x, pt.y, 60, i % 2 ? P.highlight : P.accent, 0.46);
      ctx.fillStyle = rgba(P.panel, 0.9); ctx.strokeStyle = rgba(i % 2 ? P.highlight : P.accent, 0.9); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 18, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(pt.x, pt.y, 5, 0, TAU); ctx.fill();
      ctx.restore();
      const labelY = pt.y + (pt.y > 1150 ? 66 : -66);
      drawLabel(ctx, labels[i], clamp(pt.x, 160, 920), labelY, theme, { size: 28, maxWidth: 230, alpha: rev });
    });
    const circleR = 108 + Math.sin(t * 2.1) * 4;
    ctx.save(); ctx.globalAlpha *= intro;
    glowDisc(ctx, 540, 1040, 190, P.accent, 0.34);
    ctx.fillStyle = rgba(P.panel, dark ? 0.76 : 0.9); ctx.strokeStyle = rgba(P.accent, 0.6); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(540, 1040, circleR, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, 540, 1040, theme, { size: 70, maxWidth: 210, alpha: intro });
  }

  function drawPrism(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const split = slide.scene && slide.scene.direction === 'split';
    const intro = easeOut(t / 0.75);
    const cy = 1050;
    const c = 540;
    ctx.save();
    glowDisc(ctx, c, cy, 340, P.accent, 0.12 * intro);
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    const targets = [790, 900, 1200, 1310];
    if (!split) {
      targets.forEach((y, i) => {
        ctx.strokeStyle = rgba(P.accent, 0.45); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(70, y); ctx.lineTo(450, cy); ctx.stroke();
        const q = (t * 0.18 + i * 0.21) % 1;
        ctx.fillStyle = rgba(P.accent, 0.8);
        ctx.beginPath(); ctx.arc(lerp(70, 450, q), lerp(y, cy, q), 3, 0, TAU); ctx.fill();
      });
      ctx.strokeStyle = rgba(P.highlight, 0.85); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(625, cy); ctx.lineTo(1010, cy); ctx.stroke();
    } else {
      targets.forEach((y, i) => {
        ctx.strokeStyle = rgba(P.highlight, 0.45); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(630, cy); ctx.lineTo(1010, y); ctx.stroke();
        const q = (t * 0.18 + i * 0.21) % 1;
        ctx.fillStyle = rgba(P.highlight, 0.8);
        ctx.beginPath(); ctx.arc(lerp(630, 1010, q), lerp(cy, y, q), 3, 0, TAU); ctx.fill();
      });
      ctx.strokeStyle = rgba(P.accent, 0.85); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(70, cy); ctx.lineTo(450, cy); ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= intro;
    polygon(ctx, [[540, 760], [700, cy], [540, 1340], [380, cy]]);
    const g = ctx.createLinearGradient(380, 760, 700, 1340);
    g.addColorStop(0, rgba(P.accent, dark ? 0.26 : 0.18));
    g.addColorStop(0.5, rgba(P.panel, dark ? 0.84 : 0.94));
    g.addColorStop(1, rgba(P.highlight, dark ? 0.24 : 0.15));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(P.accent, 0.75); ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = rgba(P.accent2, 0.34); ctx.lineWidth = 1.2;
    polygon(ctx, [[540, 838], [648, cy], [540, 1262], [432, cy]]); ctx.stroke();
    ctx.restore();
    const labelPositions = [[205, 705], [875, 705], [875, 1370], [205, 1370]];
    labels.slice(0, 4).forEach((label, i) => {
      drawLabel(ctx, label, labelPositions[i][0], labelPositions[i][1], theme, { size: 28, maxWidth: 250, alpha: intro });
    });
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, 540, cy, theme, { size: 82, maxWidth: 200, alpha: intro });
  }

  function doorPath(ctx, cx, bottom, width, height) {
    const x = cx - width / 2;
    const top = bottom - height;
    const r = width / 2;
    ctx.beginPath();
    ctx.moveTo(x, bottom);
    ctx.lineTo(x, top + r);
    ctx.arc(cx, top + r, r, Math.PI, 0, false);
    ctx.lineTo(x + width, bottom);
    ctx.closePath();
  }

  function drawThreshold(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const cx = 540;
    const bottom = 1485;
    const intro = easeOut(t / 0.9);
    ctx.save();
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    glowDisc(ctx, cx, 1110, 420, P.accent, 0.18 * intro);
    ctx.restore();
    for (let i = 4; i >= 1; i -= 1) {
      const fw = 270 + i * 88;
      const fh = 520 + i * 88;
      ctx.save();
      ctx.globalAlpha *= intro * (1 - i * 0.11);
      doorPath(ctx, cx, bottom, fw, fh);
      ctx.strokeStyle = rgba(i === 1 ? P.accent : P.accent2, i === 1 ? 0.85 : 0.3);
      ctx.lineWidth = i === 1 ? 3 : 1.4;
      ctx.stroke();
      if (i === 1) {
        const g = ctx.createLinearGradient(0, bottom - fh, 0, bottom);
        g.addColorStop(0, rgba(P.accent, 0.04));
        g.addColorStop(0.55, rgba(P.accent, dark ? 0.13 : 0.08));
        g.addColorStop(1, rgba(P.highlight, dark ? 0.35 : 0.18));
        ctx.fillStyle = g; ctx.fill();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = rgba(P.highlight, 0.8); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(140, bottom); ctx.lineTo(940, bottom); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 32; i += 1) {
      const q = (t * 0.12 + hash(i + 9)) % 1;
      const x = 100 + hash(i) * 880;
      const y = 650 + hash(i + 3) * 780;
      const dx = (cx - x) * 0.1 * q;
      const dy = (bottom - 120 - y) * 0.13 * q;
      ctx.fillStyle = rgba(i % 3 ? P.accent2 : P.highlight, 0.35 * (1 - q) * intro);
      ctx.beginPath(); ctx.arc(x + dx, y + dy, 2 + hash(i) * 2, 0, TAU); ctx.fill();
    }
    if (labels[0]) drawLabel(ctx, labels[0], 540, 600, theme, { size: 28, maxWidth: 400, alpha: intro });
    if (labels[1]) drawLabel(ctx, labels[1], 540, 1560, theme, { size: 28, maxWidth: 400, alpha: intro });
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, cx, 1080, theme, { size: 96, maxWidth: 280, alpha: intro });
  }

  function drawShatter(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const cx = 540;
    const cy = 1030;
    const q = easeOut(clamp((t - 0.25) / Math.max(1.2, dur * 0.6)));
    const pin = easeOut(t / 0.5);
    ctx.save();
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    glowDisc(ctx, cx, cy, 410, P.highlight, 0.13 * pin);
    ctx.restore();
    const N = 14;
    for (let i = 0; i < N; i += 1) {
      const a0 = i * TAU / N + 0.02;
      const a1 = (i + 1) * TAU / N - 0.02;
      const mid = (a0 + a1) / 2;
      const R = 245;
      const inner = 34;
      const off = q * (55 + hash(i + 2) * 130);
      const spread = 1 + q * 0.26;
      const dx = Math.cos(mid) * off;
      const dy = Math.sin(mid) * off * 0.7;
      const rot = (hash(i + 5) - 0.5) * q * 0.25;
      const pts = [[cx + Math.cos(a0) * inner, cy + Math.sin(a0) * inner], [cx + Math.cos(a0) * R, cy + Math.sin(a0) * R], [cx + Math.cos(a1) * R, cy + Math.sin(a1) * R], [cx + Math.cos(a1) * inner, cy + Math.sin(a1) * inner]];
      ctx.save();
      ctx.globalAlpha *= clamp(1 - q * 0.26) * pin;
      ctx.translate(dx, dy);
      ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(spread, spread); ctx.translate(-cx, -cy);
      polygon(ctx, pts);
      ctx.fillStyle = rgba(i % 3 === 0 ? P.accent : i % 3 === 1 ? P.highlight : P.accent2, dark ? 0.15 : 0.13);
      ctx.fill();
      ctx.strokeStyle = rgba(i % 3 === 0 ? P.accent : i % 3 === 1 ? P.highlight : P.accent2, 0.78);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 2; k += 1) {
        const sp = (hash(i * 9 + k + index) + t * 0.07) % 1;
        ctx.fillStyle = rgba(P.accent2, 0.25 * (1 - sp) * q);
        ctx.beginPath(); ctx.arc(cx + Math.cos(mid) * (R + 20 + sp * 130), cy + Math.sin(mid) * (R * .6 + sp * 140), 2 + hash(i + k) * 2, 0, TAU); ctx.fill();
      }
    }
    if (labels[0]) drawLabel(ctx, labels[0], 540, 595, theme, { size: 28, maxWidth: 400, alpha: pin });
    if (labels[1]) drawLabel(ctx, labels[1], 540, 1480, theme, { size: 28, maxWidth: 400, alpha: pin });
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, cx, cy, theme, { size: 92, maxWidth: 280, alpha: pin });
  }

  function drawTimeline(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 4);
    const n = Math.max(2, labels.length);
    const y = 1080;
    const left = 150;
    const right = 930;
    const intro = easeOut(t / 0.75);
    ctx.save();
    ctx.strokeStyle = rgba(P.border, 0.65); ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
    const prog = easeInOut(clamp(t / Math.max(0.8, dur * 0.68)));
    ctx.strokeStyle = rgba(P.accent, 0.9); ctx.lineWidth = 4;
    if (dark) { ctx.shadowColor = rgba(P.accent, 0.7); ctx.shadowBlur = 22; }
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(lerp(left, right, prog), y); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < n; i += 1) {
      const x = lerp(left, right, i / (n - 1));
      const on = prog >= i / (n - 1) - 0.025;
      const rev = easeOut(clamp((t - 0.2 - i * 0.14) / 0.35));
      ctx.save(); ctx.globalAlpha *= Math.max(0.24, rev);
      glowDisc(ctx, x, y, 54, i % 2 ? P.highlight : P.accent, on ? 0.45 : 0.15);
      ctx.fillStyle = rgba(P.panel, 0.92); ctx.strokeStyle = rgba(on ? P.accent : P.border, 0.9); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = on ? P.accent : P.ink; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
      ctx.restore();
      const labelY = y + (i % 2 ? 100 : -100);
      drawLabel(ctx, labels[i], clamp(x, 140, 940), labelY, theme, { size: 28, maxWidth: 235, alpha: rev });
    }
    if (slide.scene && slide.scene.emphasis) {
      drawBigWord(ctx, slide.scene.emphasis, 540, 760, theme, { size: 92, maxWidth: 760, alpha: intro });
    }
  }

  function drawMatrix(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const cols = 8;
    const rows = 10;
    const gap = 14;
    const cell = 54;
    const totalW = cols * cell + (cols - 1) * gap;
    const x0 = (W - totalW) / 2;
    const y0 = 790;
    const intro = easeOut(t / 0.8);
    ctx.save();
    ctx.globalAlpha *= intro;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const on = hash(c * 17 + r * 31 + index) > 0.8;
        const wave = 0.5 + 0.5 * Math.sin(t * 1.25 + c * 0.7 + r * 0.5);
        ctx.fillStyle = rgba(on ? (c + r) % 2 ? P.accent : P.highlight : P.accent2, on ? 0.16 + wave * 0.38 : 0.035 + wave * 0.08);
        ctx.strokeStyle = rgba(P.border, on ? 0.55 : 0.25);
        ctx.lineWidth = 1;
        roundPath(ctx, x0 + c * (cell + gap), y0 + r * (cell + gap), cell, cell, 8);
        ctx.fill(); ctx.stroke();
      }
    }
    const scanY = lerp(y0 - 40, y0 + rows * (cell + gap) + 40, (t * 0.22) % 1);
    const g = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
    g.addColorStop(0, rgba(P.accent, 0));
    g.addColorStop(0.5, rgba(P.accent, 0.2));
    g.addColorStop(1, rgba(P.accent, 0));
    ctx.fillStyle = g; ctx.fillRect(x0 - 20, scanY - 40, totalW + 40, 80);
    ctx.restore();
    if (labels[0]) drawLabel(ctx, labels[0], 240, 655, theme, { size: 27, maxWidth: 300, alpha: intro });
    if (labels[1]) drawLabel(ctx, labels[1], 840, 655, theme, { size: 27, maxWidth: 300, alpha: intro });
    glowDisc(ctx, 540, 1080, 190, P.panel, 0.68 * intro);
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, 540, 1080, theme, { size: 82, maxWidth: 230, alpha: intro });
  }

  function drawPulse(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []);
    const cx = 540;
    const cy = 1030;
    const intro = easeOut(t / 0.75);
    ctx.save();
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    glowDisc(ctx, cx, cy, 530, P.accent, 0.13 * intro);
    glowDisc(ctx, cx, cy, 260, P.accent2, 0.1 * intro);
    for (let i = 0; i < 5; i += 1) {
      const r = 185 + i * 66 + Math.sin(t * 1.1 + i) * 8;
      strokeEllipse(ctx, cx, cy, r, r * (0.78 + i * 0.025), -0.08, rgba(i % 2 ? P.highlight : P.accent2, (0.44 - i * 0.06) * intro), i === 0 ? 2.8 : 1.4, 1, i % 2 ? [6, 12] : null);
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = rgba(P.accent2, 0.35); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(100, cy); ctx.lineTo(980, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - 390); ctx.lineTo(cx, cy + 390); ctx.stroke();
    ctx.restore();
    drawBigWord(ctx, slide.scene && slide.scene.emphasis, cx, cy, theme, { size: 190, maxWidth: 780, alpha: intro, color: P.accent });
    labels.slice(0, 2).forEach((label, i) => {
      drawLabel(ctx, label, cx, 1430 + i * 75, theme, { size: 28, maxWidth: 420, alpha: intro });
    });
  }

  function drawArchive(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 4);
    const emphasis = slide.scene && slide.scene.emphasis;
    const intro = easeOut(t / 0.75);
    ctx.save();
    if (dark) ctx.globalCompositeOperation = 'lighter';
    glowDisc(ctx, 540, 1040, 470, P.accent, 0.12 * intro);
    ctx.restore();
    for (let i = 3; i >= 0; i -= 1) {
      const reveal = easeOut(clamp((t - i * 0.09) / 0.5));
      if (reveal <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha *= reveal;
      ctx.translate(540 + (i - 1.5) * 12, 1040 + i * 9);
      ctx.rotate(-0.048 + i * 0.03 + Math.sin(t * 0.3 + i) * 0.004);
      ctx.translate(-540, -1040);
      roundPath(ctx, 250, 752, 580, 688, theme.material === 'paper' ? 7 : 16);
      ctx.fillStyle = rgba(i === 0 ? P.panel : P.bg2, i === 0 ? 0.94 : 0.82);
      ctx.fill();
      ctx.strokeStyle = rgba(P.border, i === 0 ? 0.95 : 0.6);
      ctx.lineWidth = i === 0 ? 2 : 1.4;
      ctx.stroke();
      for (let k = 0; k < 4; k += 1) {
        ctx.strokeStyle = rgba(P.muted, i === 0 ? 0.22 : 0.12);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(300, 1050 + k * 18);
        ctx.lineTo(760 - k * 37, 1050 + k * 18);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.strokeStyle = rgba(P.accent2, 0.28);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 12; i += 1) {
      const y = 740 + i * 58 + ((t * 22) % 58);
      if (y > 1400) break;
      ctx.beginPath(); ctx.moveTo(246, y); ctx.lineTo(834, y); ctx.stroke();
    }
    ctx.fillStyle = rgba(P.accent, 0.86);
    ctx.font = font(theme, 18, 700, true);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`RECORD / ${String(index + 1).padStart(2, '0')}`, 300, 807);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(P.muted, 0.8);
    ctx.fillText('ARCHIVE  ·  2026', 782, 807);
    ctx.strokeStyle = rgba(P.accent, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(300, 835); ctx.lineTo(780, 835); ctx.stroke();
    ctx.restore();
    drawBigWord(ctx, emphasis, 540, 925, theme, { size: 116, maxWidth: 480, alpha: intro });
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.strokeStyle = rgba(P.border, 0.8);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 8]);
    ctx.beginPath(); ctx.moveTo(300, 1018); ctx.lineTo(780, 1018); ctx.stroke();
    ctx.restore();
    labels.slice(0, 4).forEach((label, i) => {
      drawLabel(ctx, label, 540, 1072 + i * 76, theme, {
        size: 28, maxWidth: 470, alpha: intro, align: 'center',
        color: i === 0 ? P.accent : undefined,
      });
    });
  }

  function drawRoad(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 2);
    const emphasis = slide.scene && slide.scene.emphasis;
    const intro = easeOut(t / 0.8);
    const vx = 540 + Math.sin(t * 0.55) * 8;
    const horizon = 908;
    const bottom = 1600;
    ctx.save();
    if (dark) ctx.globalCompositeOperation = 'lighter';
    glowDisc(ctx, vx, horizon - 20, 520, P.accent, 0.16 * intro);
    glowDisc(ctx, vx, horizon - 12, 160, P.highlight, 0.28 * intro);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= intro;
    const sky = ctx.createLinearGradient(0, 565, 0, horizon);
    sky.addColorStop(0, rgba(P.accent2, 0));
    sky.addColorStop(1, rgba(P.accent2, 0.24));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 565, W, horizon - 565);
    const road = ctx.createLinearGradient(0, horizon, 0, bottom);
    road.addColorStop(0, rgba(P.bg2, 0.55));
    road.addColorStop(0.35, rgba(P.panel, 0.82));
    road.addColorStop(1, rgba(P.bg, 0.94));
    ctx.fillStyle = road;
    polygon(ctx, [[vx - 64, horizon], [vx + 64, horizon], [1010, bottom], [70, bottom]]);
    ctx.fill();
    ctx.strokeStyle = rgba(P.accent, 0.82);
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(vx - 64, horizon); ctx.lineTo(70, bottom); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(vx + 64, horizon); ctx.lineTo(1010, bottom); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 9; i += 1) {
      const u = ((i / 9) + t * 0.115) % 1;
      const y = horizon + Math.pow(u, 2.2) * (bottom - horizon);
      const w = 2 + u * 30;
      const h = 8 + u * 38;
      ctx.fillStyle = rgba(P.highlight, (0.18 + 0.62 * u) * intro);
      ctx.fillRect(vx - w / 2, y, w, h);
    }
    for (let i = 0; i < 8; i += 1) {
      const u = ((i / 8) + t * 0.12) % 1;
      const y = horizon + Math.pow(u, 2.1) * (bottom - horizon);
      const half = 64 + 406 * Math.pow(u, 0.8);
      [vx - half, vx + half].forEach((x) => {
        glowDisc(ctx, x, y, 30 + u * 28, i % 2 ? P.accent2 : P.accent, 0.42 * intro);
        ctx.fillStyle = rgba(P.ink, 0.8 * intro);
        ctx.beginPath(); ctx.arc(x, y, 2 + u * 3, 0, TAU); ctx.fill();
      });
    }
    ctx.save();
    ctx.strokeStyle = rgba(P.muted, 0.4);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(vx, 1710, 292, -Math.PI * 0.78, -Math.PI * 0.22); ctx.stroke();
    ctx.restore();
    if (labels[0]) drawLabel(ctx, labels[0], labels.length === 1 ? 540 : 250, 602, theme, { size: 28, maxWidth: 360, alpha: intro });
    if (labels[1]) drawLabel(ctx, labels[1], 830, 602, theme, { size: 28, maxWidth: 360, alpha: intro });
    drawBigWord(ctx, emphasis, 540, 743, theme, { size: 96, maxWidth: 720, alpha: intro });
  }

  function drawCalendar(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 4);
    const emphasis = slide.scene && slide.scene.emphasis;
    const intro = easeOut(t / 0.75);
    const months = ['四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
    const cellW = 148;
    const cellH = 122;
    const gapX = 26;
    const gapY = 20;
    const x0 = 292;
    const y0 = 800;
    const path = [];
    ctx.save();
    for (let i = 0; i < 9; i += 1) {
      const x = x0 + (i % 3) * (cellW + gapX);
      const y = y0 + Math.floor(i / 3) * (cellH + gapY);
      path.push({ x: x + cellW / 2, y: y + cellH / 2 });
      const reveal = easeOut(clamp((t - i * 0.05) / 0.45));
      ctx.save();
      ctx.globalAlpha *= reveal;
      roundPath(ctx, x, y, cellW, cellH, 12);
      ctx.fillStyle = rgba(i === 8 ? P.accent : P.panel, i === 8 ? (dark ? 0.26 : 0.3) : dark ? 0.72 : 0.82);
      ctx.fill();
      ctx.strokeStyle = rgba(i === 8 ? P.highlight : P.border, 0.86);
      ctx.lineWidth = i === 8 ? 2.5 : 1.4;
      ctx.stroke();
      ctx.fillStyle = rgba(i === 8 ? P.highlight : P.muted, 0.92);
      ctx.font = font(theme, 24, 700, true);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(months[i], x + cellW / 2, y + cellH / 2 - 12);
      ctx.font = font(theme, 17, 600, true);
      ctx.fillStyle = rgba(P.muted, 0.75);
      ctx.fillText(`0${i + 4}`, x + cellW / 2, y + cellH / 2 + 27);
      ctx.restore();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = rgba(P.accent2, 0.55);
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 9]);
    ctx.beginPath();
    path.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.stroke();
    const moving = path[Math.min(path.length - 1, Math.floor((t * 0.17 % 1) * path.length))];
    glowDisc(ctx, moving.x, moving.y, 32, P.highlight, 0.5 * intro);
    ctx.restore();
    labels.slice(0, 4).forEach((label, i) => {
      const x = i % 2 === 0 ? 300 : 780;
      const y = 1290 + Math.floor(i / 2) * 72;
      drawLabel(ctx, label, x, y, theme, { size: 27, maxWidth: 390, alpha: intro });
    });
    drawBigWord(ctx, emphasis, 540, 698, theme, { size: 86, maxWidth: 760, alpha: intro });
  }

  function drawGates(ctx, theme, slide, t, dur, index) {
    const P = theme.palette;
    const dark = theme.mode === 'dark';
    const labels = ((slide.scene && slide.scene.labels) || []).slice(0, 2);
    const emphasis = slide.scene && slide.scene.emphasis;
    const intro = easeOut(t / 0.75);
    const openWobble = Math.sin(t * 0.7) * 3;
    ctx.save();
    if (dark) ctx.globalCompositeOperation = 'lighter';
    glowDisc(ctx, 540, 1100, 440, P.highlight, 0.09 * intro);
    ctx.restore();
    [0, 1].forEach((side) => {
      const x = side === 0 ? 185 : 580;
      const tilt = (side === 0 ? -1 : 1) * openWobble;
      ctx.save();
      ctx.globalAlpha *= intro;
      ctx.translate(540, 1120); ctx.rotate(tilt * 0.0007); ctx.translate(-540, -1120);
      roundPath(ctx, x, 800, 315, 610, 10);
      const g = ctx.createLinearGradient(x, 800, x, 1410);
      g.addColorStop(0, rgba(P.bg2, dark ? 0.95 : 0.78));
      g.addColorStop(1, rgba(P.panel, dark ? 0.98 : 0.9));
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(P.border, 0.95); ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = rgba(P.highlight, 0.28); ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 22, 822, 271, 566);
      ctx.fillStyle = rgba(P.highlight, 0.6);
      ctx.beginPath(); ctx.arc(side === 0 ? x + 285 : x + 30, 1135, 7, 0, TAU); ctx.fill();
      ctx.restore();
    });
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.strokeStyle = rgba(P.accent, 0.8); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(540, 815); ctx.lineTo(540, 1400); ctx.stroke();
    ctx.strokeRect(165, 780, 750, 650);
    ctx.restore();
    labels.forEach((label, i) => {
      drawLabel(ctx, label, i === 0 ? 342 : 738, 1017, theme, { size: 44, maxWidth: 250, alpha: intro, color: P.accent });
    });
    ctx.save();
    ctx.globalAlpha *= intro;
    ctx.strokeStyle = rgba(P.highlight, 0.9);
    ctx.lineWidth = 6;
    roundPath(ctx, 505, 1148, 70, 54, 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(540, 1148, 24, Math.PI, 0); ctx.stroke();
    for (let i = 0; i < 14; i += 1) {
      const q = (t * 0.15 + hash(i + 2)) % 1;
      const y = lerp(1510, 1178, q);
      ctx.fillStyle = rgba(P.accent2, 0.4 * (1 - q));
      ctx.beginPath(); ctx.arc(540 + (hash(i + 9) - 0.5) * 300, y, 1.5 + hash(i) * 2, 0, TAU); ctx.fill();
    }
    ctx.restore();
    drawBigWord(ctx, emphasis, 540, 692, theme, { size: 88, maxWidth: 800, alpha: intro });
  }

  const SCENES = {
    orbit: drawOrbit, split: drawSplit, stack: drawStack, flow: drawFlow, filter: drawFilter,
    balance: drawBalance, wave: drawWave, network: drawNetwork, prism: drawPrism,
    threshold: drawThreshold, shatter: drawShatter, timeline: drawTimeline, matrix: drawMatrix, pulse: drawPulse,
    archive: drawArchive, road: drawRoad, calendar: drawCalendar, gates: drawGates,
  };

  function fallbackSceneForLegacy(slide) {
    const map = { statement: 'pulse', quote: 'pulse', steps: 'flow', compare: 'split', cards: 'network' };
    const items = (Array.isArray(slide.items) ? slide.items : []).map((item) => typeof item === 'string' ? item : item && item.text).filter(Boolean).slice(0, 4);
    return {
      type: map[slide.layout] || 'pulse',
      labels: items.map((text) => String(text).slice(0, 14)),
      emphasis: slide.accent || slide.title || '',
      idea: '旧版分镜的兼容场景',
    };
  }

  function resolveScene(slide) {
    const scene = slide.scene;
    if (scene && SCENES[scene.type]) {
      return {
        type: scene.type,
        labels: Array.isArray(scene.labels) ? scene.labels.filter(Boolean).map((label) => String(label)) : [],
        emphasis: scene.emphasis || '',
        direction: scene.direction,
      };
    }
    return fallbackSceneForLegacy(slide);
  }

  window.VW_SCENE = {
    types: Object.keys(SCENES),
    resolveScene,
    draw(ctx, theme, slide, local, index) {
      if (!ctx) return;
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      ctx.restore();
      const scene = resolveScene(slide);
      const normalized = { ...slide, scene };
      const dur = Math.max(0.2, Number(slide.end || 0) - Number(slide.start || 0));
      const dark = theme.mode === 'dark';
      ctx.save();
      if (dark) ctx.globalCompositeOperation = 'source-over';
      atmosphere(ctx, theme, local, index);
      const zoom = 1 + 0.012 * Math.sin(local * 0.55 + index * 1.7);
      ctx.translate(540, 1000);
      ctx.scale(zoom, zoom);
      ctx.translate(-540, -1000);
      (SCENES[scene.type] || drawPulse)(ctx, theme, normalized, local, dur, index);
      ctx.restore();
      // A very light focal falloff, drawn after the scene and before DOM text.
      const shade = ctx.createLinearGradient(0, 1480, 0, 1700);
      shade.addColorStop(0, rgba(theme.palette.bg, 0));
      shade.addColorStop(1, rgba(theme.palette.bg, dark ? 0.58 : 0.3));
      ctx.fillStyle = shade;
      ctx.fillRect(0, 1480, W, 240);
    },
  };
})();
