import fs from 'node:fs';
import path from 'node:path';

// A hand-built SVG motion story for the "四十岁手记" essay.
// Unlike the per-slide scene cards, this is one continuous vertical world:
// desk -> records -> year cells -> two doors -> night road -> family table ->
// a light that leaves the computer and reaches other people.
const OUT = path.resolve(process.env.VW_QA_DIR || path.join('video-workbench-data', 'qa'), '40s-memoir-story.svg');

const C = {
  bg: '#1C1A17', bg2: '#26231F', ink: '#EDE6D6', muted: '#9C9486',
  accent: '#B5563F', accent2: '#7E8B78', highlight: '#C98A3C',
  panel: '#2B2823', border: '#4A443B', deep: '#131210',
};

const DURATION = 64;
const H = 1920;
const SECTIONS = [0, 1920, 3840, 5760, 7680, 9600, 11520];

const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); };
const n = (v) => Number(v.toFixed(2));

const parts = [];
const push = (s) => parts.push(s);

const starDots = Array.from({ length: 58 }, (_, i) => {
  const x = n(hash(i * 4.3) * 1080);
  const y = n(hash(i * 7.7 + 2) * 1920);
  const r = n(0.7 + hash(i * 2.1) * 1.4);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.ink}" opacity="${n(0.08 + hash(i + 3) * 0.22)}"/>`;
}).join('');

const cells = [
  { m: '四月', num: '04', note: '' },
  { m: '五月', num: '05', note: '' },
  { m: '六月', num: '06', note: '' },
  { m: '七月', num: '07', note: '被裁' },
  { m: '八月', num: '08', note: '新疆' },
  { m: '九月', num: '09', note: '接送 · 49次', accent: true },
  { m: '十月', num: '10', note: '鼻炎' },
  { m: '十一月', num: '11', note: '全家感冒' },
  { m: '十二月', num: '12', note: '入职 HRD' },
];
const calX = 110;
const calY = 335;
const calW = 263;
const calH = 300;
const calGap = 26;
const calCells = cells.map((cell, i) => {
  const x = calX + (i % 3) * (calW + calGap);
  const y = calY + Math.floor(i / 3) * (calH + calGap);
  return `<g class="cal-cell" data-i="${i}" opacity="0">
    <rect x="${x}" y="${y}" width="${calW}" height="${calH}" rx="16" fill="${cell.accent ? 'rgba(181,86,63,.16)' : 'rgba(43,40,35,.82)'}" stroke="${cell.accent ? C.highlight : C.border}" stroke-width="${cell.accent ? 2.2 : 1.3}"/>
    <text x="${x + 24}" y="${y + 51}" class="cal-month" font-size="25" fill="${cell.accent ? C.highlight : C.muted}">${cell.m}</text>
    <text x="${x + calW - 20}" y="${y + 103}" text-anchor="end" class="mono" font-size="75" fill="${C.ink}" opacity=".13">${cell.num}</text>
    ${cell.note ? `<text x="${x + 24}" y="${y + 237}" class="sans" font-size="${cell.note.length > 5 ? 28 : 32}" fill="${cell.accent ? C.highlight : C.ink}" opacity=".92">${cell.note}</text>` : ''}
  </g>`;
}).join('');

const calPath = cells.map((_, i) => {
  const x = calX + (i % 3) * (calW + calGap) + calW / 2;
  const y = calY + Math.floor(i / 3) * (calH + calGap) + calH / 2;
  return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
}).join(' ');

// Road construction: a repeating set of projected dashes and roadside lights.
const dashRects = Array.from({ length: 10 }, (_, i) => `<rect class="road-dash" data-i="${i}" x="530" y="0" width="20" height="20" rx="0" fill="${C.highlight}"/>`).join('');
const roadside = Array.from({ length: 16 }, (_, i) => `<circle class="roadlight" data-i="${i}" r="4" fill="${i % 2 ? C.accent2 : C.accent}" opacity=".7"/>`).join('');

const steam = Array.from({ length: 4 }, (_, i) => `<path class="steam" d="M${420 + i * 70} 650 C${400 + i * 70} 590 ${450 + i * 70} 560 ${425 + i * 70} 500" fill="none" stroke="${C.highlight}" stroke-width="3" stroke-linecap="round"/>`).join('');

const fish = Array.from({ length: 7 }, (_, i) => {
  const x = 690 + (i % 3) * 104 + (i > 2 ? 34 : 0);
  const y = 920 + Math.floor(i / 3) * 118;
  return `<g class="stranger" data-i="${i}" opacity=".3"><circle cx="${x}" cy="${y}" r="22" fill="${C.panel}" stroke="${C.muted}" stroke-width="2"/><path d="M${x - 30} ${y + 48} Q${x} ${y + 22} ${x + 30} ${y + 48}" fill="none" stroke="${C.muted}" stroke-width="2.5"/></g>`;
}).join('');

const script = `
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var DURATION = ${DURATION};
  var camK = [[0, 0], [4.6, 0], [6.2, 1920], [12.0, 1920], [13.6, 3840], [20.2, 3840], [21.8, 5760], [27.5, 5760], [29.1, 7680], [40.0, 7680], [41.6, 9600], [47.0, 9600], [48.6, 11520], [64.0, 11520]];
  var CAM_POS = [0, 1920, 3840, 5760, 7680, 9600, 11520];
  var CUES = [
    { s: 6.2, e: 9.6, a: '这一年，四月到十二月', b: '我的 AI 替我记了九千多次对话' },
    { s: 9.6, e: 13.6, a: '二十二万条消息', b: '年底，我让它把这些翻了一遍' },
    { s: 13.6, e: 16.6, a: '这一年的月份，一格一格过去', b: '上学、看病、感冒、再接再厉' },
    { s: 16.6, e: 20.2, a: '最多的一天，四十九次', b: '我给她记成了一份厚厚的档案' },
    { s: 21.8, e: 24.9, a: '投了五个月，一个面试都没有', b: '' },
    { s: 24.9, e: 27.5, a: '学历，年龄', b: '两道门，都关着' },
    { s: 29.1, e: 33.0, a: '有一次，我开车接女儿回家', b: '她在后座上哭' },
    { s: 33.0, e: 36.4, a: '我不能停车，也不能回头哄她', b: '' },
    { s: 36.4, e: 40.0, a: '一直在开车，一直在赶路', b: '脚从没离开油门；可我很少抬头看路' },
    { s: 41.6, e: 44.6, a: '这一年，家里的老人都好', b: '看看的照顾、家里的饭，都是姥姥在做' },
    { s: 44.6, e: 47.0, a: '我父母从来不对我提要求', b: '辛苦他们了' },
    { s: 48.6, e: 51.8, a: '那些东西，全在我自己的电脑里', b: '「能做出来」，我有一百九十九分的底气' },
    { s: 51.8, e: 54.8, a: '可「让人看见」这件事', b: '我今年一次都没有认真做过' },
    { s: 54.8, e: 58.2, a: '把我做出来的东西，推到陌生人面前', b: '一周做一次，让它真的被看见' }
  ];
  function clamp(v, a, b) { return Math.max(a === undefined ? 0 : a, Math.min(b === undefined ? 1 : b, v)); }
  function smooth(e0, e1, x) { var v = clamp((x - e0) / (e1 - e0)); return v * v * (3 - 2 * v); }
  function easeOut(v) { v = clamp(v); return 1 - Math.pow(1 - v, 3); }
  function lerp(a, b, v) { return a + (b - a) * v; }
  function fade(t, start, end, inDur, outDur) {
    inDur = inDur === undefined ? 0.35 : inDur; outDur = outDur === undefined ? 0.35 : outDur;
    return Math.min(smooth(start, start + inDur, t), 1 - smooth(end - outDur, end, t));
  }
  function camera(t) {
    if (t <= 0) return 0;
    for (var i = 0; i < camK.length - 1; i++) {
      if (t >= camK[i][0] && t <= camK[i + 1][0]) {
        var u = (t - camK[i][0]) / (camK[i + 1][0] - camK[i][0]);
        u = u * u * (3 - 2 * u);
        return lerp(camK[i][1], camK[i + 1][1], u);
      }
    }
    return 11520;
  }
  function fmt(v) { return Math.round(v).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, ','); }
  var lastCue = -1;
  function setTime(time) {
    var t = clamp(Number(time) || 0, 0, DURATION);
    var y = camera(t);
    $('world').setAttribute('transform', 'translate(0 ' + (-y).toFixed(2) + ')');
    $('progress').setAttribute('width', (1040 * t / DURATION).toFixed(2));
    // opening typography
    var a1 = fade(t, 0.25, 4.8, 0.8, 0.5);
    $('s0-line1').setAttribute('opacity', a1.toFixed(3));
    $('s0-line1').setAttribute('transform', 'translate(0 ' + ((1 - a1) * 18).toFixed(2) + ')');
    $('s0-line2').setAttribute('opacity', fade(t, 0.75, 4.8, 0.8, 0.5).toFixed(3));
    $('s0-line3').setAttribute('opacity', fade(t, 1.25, 4.8, 0.8, 0.5).toFixed(3));
    $('s0-rule').setAttribute('x2', 80 + 660 * easeOut(clamp((t - 0.8) / 2.0)).toFixed(1));
    $('s0-rule').setAttribute('opacity', (0.55 * clamp((t - 0.8) / 1.5)).toFixed(3));
    // desk / lamp breathing
    var p0 = clamp((t - 0.8) / 1.2);
    $('s0-window').setAttribute('opacity', p0.toFixed(3));
    $('s0-window').setAttribute('transform', 'translate(0 ' + ((1 - p0) * 24).toFixed(2) + ')');
    $('s0-lampglow').setAttribute('opacity', (0.72 + Math.sin(t * 1.4) * 0.06).toFixed(3));
    var breath = Math.sin(t * 0.9) * 2;
    $('s0-me').setAttribute('transform', 'translate(0 ' + breath.toFixed(2) + ')');
    var dots = document.querySelectorAll('.s0-dot');
    for (var d = 0; d < dots.length; d++) {
      var q = (t * 0.11 + d / dots.length) % 1;
      dots[d].setAttribute('cy', (1135 - q * 420).toFixed(1));
      dots[d].setAttribute('cx', (575 + d * 12 + Math.sin(t * .8 + d) * 22).toFixed(1));
      dots[d].setAttribute('opacity', (0.8 * (1 - q)).toFixed(3));
    }
    // record counts
    var c1 = easeOut(clamp((t - 6.3) / 2.7));
    $('count1num').textContent = fmt(c1 * 9000) + (c1 >= 1 ? '+' : '');
    var c2 = easeOut(clamp((t - 8.7) / 2.7));
    $('count2num').textContent = fmt(c2 * 220000);
    $('s1-stream').setAttribute('transform', 'translate(0 ' + ((t * 18) % 180 - 180).toFixed(1) + ')');
    $('s1-note').setAttribute('opacity', fade(t, 9.4, 13.6).toFixed(3));
    // calendar cells
    var cs = document.querySelectorAll('.cal-cell');
    for (var i = 0; i < cs.length; i++) {
      var v = easeOut(clamp((t - 13.6 - i * 0.12) / 0.5));
      cs[i].setAttribute('opacity', v.toFixed(3));
    }
    // applicants walking up to the two doors
    var walk = easeOut(clamp((t - 21.8) / 3.8));
    $('s3-me').setAttribute('transform', 'translate(0 ' + ((1 - walk) * 270).toFixed(1) + ')');
    $('s3-me').setAttribute('opacity', walk.toFixed(3));
    var shake = t > 26.1 ? Math.max(0, Math.sin((t - 26.1) * 18) * Math.exp(-(t - 26.1) * 2.2)) : 0;
    $('s3-doorR').setAttribute('transform', 'rotate(' + (shake * 0.8).toFixed(2) + ' 915 800)');
    $('s3-doorL').setAttribute('transform', 'rotate(' + (-shake * 0.8).toFixed(2) + ' 165 800)');
    // road
    var dr = document.querySelectorAll('.road-dash');
    var horizon = 760, bottom = 1550;
    for (var k = 0; k < dr.length; k++) {
      var u = ((k / dr.length) + t * 0.115) % 1;
      var yy = horizon + Math.pow(u, 2.2) * (bottom - horizon);
      var ww = 2 + u * 28;
      var hh = 8 + u * 36;
      dr[k].setAttribute('x', (540 - ww / 2).toFixed(1));
      dr[k].setAttribute('y', yy.toFixed(1));
      dr[k].setAttribute('width', ww.toFixed(1));
      dr[k].setAttribute('height', hh.toFixed(1));
      dr[k].setAttribute('opacity', (0.2 + 0.65 * u).toFixed(3));
    }
    var rlts = document.querySelectorAll('.roadlight');
    for (var l = 0; l < rlts.length; l++) {
      var half = rlts.length / 2;
      var li = l % half;
      var side = l < half ? -1 : 1;
      var uu = ((li / half) + t * 0.12) % 1;
      var ly = horizon + Math.pow(uu, 2.1) * (bottom - horizon);
      var lx = 540 + side * (64 + 406 * Math.pow(uu, 0.8));
      rlts[l].setAttribute('cx', lx.toFixed(1));
      rlts[l].setAttribute('cy', ly.toFixed(1));
      rlts[l].setAttribute('r', (2 + uu * 6).toFixed(1));
      rlts[l].setAttribute('opacity', (0.55 * uu).toFixed(3));
    }
    var wheel = $('s4-wheel');
    wheel.setAttribute('transform', 'rotate(' + (Math.sin(t * 1.1) * 1.1).toFixed(2) + ' 540 1580)');
    $('s4-mirror').setAttribute('opacity', fade(t, 30.4, 36.4).toFixed(3));
    var tear = $('s4-tear');
    var tp = (t * .5) % 1;
    tear.setAttribute('cy', (225 + tp * 42).toFixed(1));
    tear.setAttribute('opacity', (0.75 * (1 - tp)).toFixed(3));
    $('s4-sign').setAttribute('opacity', fade(t, 37.2, 40.0, .5, .3).toFixed(3));
    $('s4-sign').setAttribute('transform', 'translate(0 ' + ((1 - clamp((t - 37.2) / .5)) * 16).toFixed(1) + ')');
    // family
    var members = document.querySelectorAll('.family-member');
    for (var m = 0; m < members.length; m++) {
      var mm = fade(t, 41.6 + m * .18, 47.0, .4, .4);
      members[m].setAttribute('opacity', mm.toFixed(3));
    }
    var steams = document.querySelectorAll('.steam');
    for (var s = 0; s < steams.length; s++) {
      var sp = (t * .23 + s * .27) % 1;
      steams[s].setAttribute('opacity', (0.3 * Math.sin(sp * Math.PI)).toFixed(3));
      steams[s].setAttribute('transform', 'translate(0 ' + (-sp * 34).toFixed(1) + ')');
    }
    $('s5-thanks').setAttribute('opacity', fade(t, 44.6, 47.0).toFixed(3));
    // final world
    $('s6-a').setAttribute('opacity', fade(t, 48.6, 52.2, .5, .45).toFixed(3));
    $('s6-b').setAttribute('opacity', fade(t, 51.8, 55.0, .45, .35).toFixed(3));
    $('s6-c').setAttribute('opacity', fade(t, 54.7, 58.3, .6, .45).toFixed(3));
    $('s6-d').setAttribute('opacity', fade(t, 58.0, 64.0, .65, .01).toFixed(3));
    var beam = $('s6-beam');
    var bl = beam.getTotalLength ? beam.getTotalLength() : 1;
    var bp = easeOut(clamp((t - 54.8) / 2.0));
    beam.setAttribute('stroke-dasharray', bl + ' ' + bl);
    beam.setAttribute('stroke-dashoffset', (bl * (1 - bp)).toFixed(1));
    beam.setAttribute('opacity', fade(t, 54.8, 58.3, .2, .25).toFixed(3));
    var st = document.querySelectorAll('.stranger');
    for (var q = 0; q < st.length; q++) {
      var sv = fade(t, 55.2 + q * .16, 58.3, .35, .25);
      st[q].setAttribute('opacity', Math.max(0.3, sv).toFixed(3));
      st[q].setAttribute('fill', sv > .5 ? '${C.highlight}' : '${C.panel}');
    }
    $('s6-echo').setAttribute('opacity', fade(t, 56.0, 58.3).toFixed(3));
    // caption
    var cue = null;
    for (var ci = 0; ci < CUES.length; ci++) {
      if (t >= CUES[ci].s && t < CUES[ci].e) { cue = CUES[ci]; break; }
    }
    if (cue) {
      var cAlpha = Math.min(smooth(cue.s, cue.s + .25, t), 1 - smooth(cue.e - .25, cue.e, t));
      if (lastCue !== CUES.indexOf(cue)) {
        lastCue = CUES.indexOf(cue);
        $('cap-a').textContent = cue.a;
        $('cap-b').textContent = cue.b;
        $('cap-b').setAttribute('opacity', cue.b ? '1' : '0');
      }
      $('caption').setAttribute('opacity', cAlpha.toFixed(3));
    } else {
      $('caption').setAttribute('opacity', '0');
    }
  }
  window.__storyDuration = DURATION;
  window.__setStoryTime = function (t) { playing = false; current = Number(t) || 0; setTime(current); };
  window.__playStory = function () { playing = true; start = performance.now() - current * 1000; };
  var current = 0;
  var start = performance.now();
  var playing = true;
  function tick(now) {
    if (playing) {
      current = Math.min(DURATION, (now - start) / 1000);
      if (current >= DURATION) playing = false;
      setTime(current);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920" style="background:${C.bg};font-family:'PingFang SC','Hiragino Sans GB',sans-serif;color:${C.ink}">
<title>四十岁手记 · SVG 叙事动画</title>
<desc>一条连续向下展开的视觉长卷：书桌、档案、月份格、两道门、夜路、家里的饭桌，最后是一束离开电脑的光。64 秒，无声预览。</desc>
<defs>
  <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.bg}"/><stop offset=".48" stop-color="#211E1A"/><stop offset="1" stop-color="${C.bg}"/>
  </linearGradient>
  <radialGradient id="lampglow">
    <stop offset="0" stop-color="${C.highlight}" stop-opacity=".58"/>
    <stop offset=".35" stop-color="${C.highlight}" stop-opacity=".22"/>
    <stop offset=".72" stop-color="${C.highlight}" stop-opacity=".05"/>
    <stop offset="1" stop-color="${C.highlight}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="coolglow">
    <stop offset="0" stop-color="${C.accent2}" stop-opacity=".34"/>
    <stop offset=".45" stop-color="${C.accent2}" stop-opacity=".12"/>
    <stop offset="1" stop-color="${C.accent2}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="vignette" cx=".5" cy=".47" r=".75">
    <stop offset=".42" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity=".58"/>
  </radialGradient>
  <linearGradient id="archfill" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#24201B"/><stop offset=".6" stop-color="#1E1A16"/><stop offset="1" stop-color="#2A2117"/>
  </linearGradient>
  <linearGradient id="papergrad" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#353029"/><stop offset="1" stop-color="#25221D"/>
  </linearGradient>
  <linearGradient id="roadgrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#57503B" stop-opacity=".12"/>
    <stop offset=".25" stop-color="#2B2823" stop-opacity=".85"/>
    <stop offset="1" stop-color="#161411" stop-opacity=".96"/>
  </linearGradient>
  <radialGradient id="windowlight">
    <stop offset="0" stop-color="${C.highlight}" stop-opacity=".48"/>
    <stop offset="1" stop-color="${C.highlight}" stop-opacity="0"/>
  </radialGradient>
  <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse">
    <rect width="4" height="1" fill="${C.ink}" opacity=".027"/>
  </pattern>
  <clipPath id="archClip"><path d="M270 1430 L270 1040 A270 270 0 0 1 810 1040 L810 1430 Z"/></clipPath>
  <clipPath id="screenClip"><rect x="235" y="267" width="610" height="367" rx="12"/></clipPath>
  <filter id="blur12"><feGaussianBlur stdDeviation="12"/></filter>
  <filter id="blur4"><feGaussianBlur stdDeviation="4"/></filter>
</defs>
<style>
  .sans {font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;}
  .serif {font-family: "Songti SC", "STSong", "Noto Serif CJK SC", serif;}
  .mono {font-family: "SFMono-Regular", Menlo, "PingFang SC", monospace; letter-spacing: 1px;}
  text {fill: ${C.ink};}
  .kicker {font-family: "SFMono-Regular", Menlo, monospace; font-size: 22px; letter-spacing: 4.5px; fill: ${C.highlight};}
  .hero {font-family: "Songti SC", "STSong", serif; font-weight: 600; letter-spacing: -2px;}
  .mini {font-size: 27px; fill: ${C.muted};}
  .accent {fill: ${C.accent};}
  .high {fill: ${C.highlight};}
  .cal-month {font-family: "Songti SC", "STSong", serif; font-weight: 600;}
  .stranger {transition: none;}
</style>
<rect width="1080" height="1920" fill="url(#bgGrad)"/>
<g opacity=".7">${starDots}</g>
<g id="world">
<!-- 00  desk / opening -->
<g id="sec0">
  <text x="80" y="236" class="kicker">四十岁  /  2026 年记</text>
  <text id="s0-line1" x="80" y="382" class="hero" font-size="78">我把力气</text>
  <text id="s0-line2" x="80" y="491" class="hero" font-size="78">都用在了</text>
  <text id="s0-line3" x="80" y="608" class="hero accent" font-size="92">没人看得见的地方</text>
  <line id="s0-rule" x1="80" y1="637" x2="80" y2="637" stroke="${C.highlight}" stroke-width="2.5" opacity="0"/>
  <g id="s0-window" opacity="0">
    <path d="M270 1430 L270 1040 A270 270 0 0 1 810 1040 L810 1430 Z" fill="url(#archfill)" stroke="${C.border}" stroke-width="2.5"/>
    <g clip-path="url(#archClip)">
      <circle cx="656" cy="840" r="36" fill="${C.highlight}" opacity=".08"/>
      <path d="M625 818 A35 35 0 1 0 686 882 A29 29 0 1 1 625 818 Z" fill="${C.highlight}" opacity=".7"/>
      <g id="s0-lampglow"><circle cx="686" cy="1000" r="210" fill="url(#lampglow)"/></g>
      <rect x="270" y="1275" width="540" height="24" fill="${C.bg2}"/>
      <path d="M270 1299 L810 1299 L810 1430 L270 1430Z" fill="${C.deep}"/>
      <path d="M270 1274 L810 1274" stroke="${C.highlight}" stroke-width="1.3" opacity=".55"/>
      <g id="s0-me">
        <circle cx="458" cy="936" r="41" fill="${C.deep}" stroke="${C.ink}" stroke-width="2.5"/>
        <path d="M385 1300 C392 1165 417 1007 458 997 C500 1007 525 1165 535 1300 Z" fill="${C.bg2}" stroke="${C.ink}" stroke-width="2.5"/>
        <path d="M497 1082 C545 1098 588 1123 634 1140" fill="none" stroke="${C.ink}" stroke-width="15" stroke-linecap="round" opacity=".8"/>
      </g>
      <g>
        <path d="M589 1068 L728 1068 L754 1218 L552 1218 Z" fill="#151411" stroke="${C.accent2}" stroke-width="2.5"/>
        <path d="M601 1082 L716 1082 L737 1207 L573 1207 Z" fill="${C.ink}" opacity=".055"/>
        <path d="M618 1120 L700 1120 M613 1146 L705 1146 M606 1172 L690 1172" stroke="${C.ink}" stroke-width="3" opacity=".23"/>
        <path d="M552 1218 L754 1218 L786 1268 L518 1268 Z" fill="${C.panel}" stroke="${C.border}" stroke-width="1.5"/>
        <path d="M616 1232 L717 1232 M593 1249 L740 1249" stroke="${C.muted}" stroke-width="2" opacity=".4"/>
      </g>
      <g>
        <path d="M677 1280 L699 999" stroke="${C.muted}" stroke-width="5" stroke-linecap="round"/>
        <ellipse cx="695" cy="1288" rx="55" ry="10" fill="${C.bg2}" stroke="${C.muted}" stroke-width="1.3"/>
        <path d="M646 1002 L695 931 L744 1002 Z" fill="${C.bg2}" stroke="${C.highlight}" stroke-width="2"/>
        <circle cx="695" cy="1003" r="8" fill="${C.highlight}"/>
      </g>
      <g fill="${C.highlight}" opacity=".7">
        ${Array.from({ length: 7 }, (_, i) => `<circle class="s0-dot" cx="${580 + i * 13}" cy="${980 - i * 20}" r="${2 + (i % 3)}"/>`).join('')}
      </g>
    </g>
    <path d="M270 1430 L270 1040 A270 270 0 0 1 810 1040 L810 1430" fill="none" stroke="${C.border}" stroke-width="2.5"/>
    <path d="M270 1038 L810 1038" stroke="${C.border}" stroke-width="1.4" opacity=".5"/>
  </g>
</g>
<!-- 01  records -->
<g id="sec1" transform="translate(0 1920)">
  <text x="80" y="167" class="kicker">RECORD  /  04 — 12</text>
  <text x="80" y="300" class="serif" font-size="65" font-weight="600">我的 AI 替我记了</text>
  <text x="80" y="493" class="mono" font-size="120"><tspan id="count1num" fill="${C.ink}">0</tspan><tspan dx="18" font-size="45" fill="${C.muted}" class="sans">次对话</tspan></text>
  <text x="80" y="653" class="mono" font-size="120"><tspan id="count2num" fill="${C.ink}">0</tspan><tspan dx="18" font-size="45" fill="${C.muted}" class="sans">条消息</tspan></text>
  <text id="s1-note" x="80" y="733" class="sans" font-size="30" fill="${C.muted}">翻了一遍，我愣了很久。</text>
  <path d="M80 795 L1000 795" stroke="${C.border}" stroke-width="1.4" opacity=".8"/>
  <g id="s1-stream">
    ${Array.from({ length: 22 }, (_, i) => `<g opacity="${n(0.36 + hash(i + 4) * 0.34)}"><rect x="${i % 3 === 0 ? 540 : 100}" y="${852 + i * 42}" width="${i % 3 === 0 ? 430 : 400 + (i % 4) * 38}" height="1.3" fill="${i % 3 === 0 ? C.highlight : C.muted}"/><circle cx="${i % 3 === 0 ? 520 : 1181 - (400 + (i % 4) * 38) - 24}" cy="${853 + i * 42}" r="2" fill="${C.accent2}"/></g>`).join('')}
  </g>
  <text x="80" y="1495" class="kicker" fill="${C.accent2}">4 月 — 12 月  /  9 个月</text>
</g>
<!-- 02  calendar -->
<g id="sec2" transform="translate(0 3840)">
  <text x="80" y="180" class="kicker">这一年的月份</text>
  <text x="80" y="281" class="serif" font-size="67" font-weight="600">一格一格，过去</text>
  ${calCells}
  <text x="80" y="1390" class="sans" font-size="27" fill="${C.muted}">上学  ·  看病  ·  感冒  ·  再接再厉</text>
</g>
<!-- 03  gates -->
<g id="sec3" transform="translate(0 5760)">
  <text x="80" y="170" class="kicker">投了五个月  /  0 个面试</text>
  <text x="80" y="290" class="serif" font-size="67" font-weight="600">两道门，都关着</text>
  <g>
    <rect x="126" y="340" width="828" height="760" rx="14" fill="none" stroke="${C.border}" stroke-width="3"/>
    <g id="s3-doorL">
      <rect x="143" y="362" width="354" height="712" rx="8" fill="${C.bg2}" stroke="${C.border}" stroke-width="3"/>
      <rect x="175" y="398" width="290" height="640" rx="4" fill="${C.panel}" stroke="${C.highlight}" stroke-width="1.3" opacity=".68"/>
      <circle cx="463" cy="735" r="9" fill="${C.highlight}"/>
      <rect x="248" y="530" width="200" height="97" rx="11" fill="${C.bg2}" stroke="${C.accent}" stroke-width="1.6"/>
      <text x="348" y="594" text-anchor="middle" class="serif" font-size="53" font-weight="600">学历</text>
    </g>
    <g id="s3-doorR">
      <rect x="513" y="362" width="354" height="712" rx="8" fill="${C.bg2}" stroke="${C.border}" stroke-width="3"/>
      <rect x="545" y="398" width="290" height="640" rx="4" fill="${C.panel}" stroke="${C.highlight}" stroke-width="1.3" opacity=".68"/>
      <circle cx="693" cy="735" r="9" fill="${C.highlight}"/>
      <rect x="633" y="530" width="200" height="97" rx="11" fill="${C.bg2}" stroke="${C.accent}" stroke-width="1.6"/>
      <text x="733" y="594" text-anchor="middle" class="serif" font-size="53" font-weight="600">年龄</text>
    </g>
    <line x1="540" y1="360" x2="540" y2="1088" stroke="${C.accent}" stroke-width="2.5" opacity=".8"/>
    <g opacity=".95">
      <rect x="500" y="800" width="80" height="59" rx="9" fill="${C.bg2}" stroke="${C.highlight}" stroke-width="4"/>
      <path d="M518 800 A22 22 0 0 1 562 800" fill="none" stroke="${C.highlight}" stroke-width="4"/>
      <circle cx="540" cy="828" r="4" fill="${C.accent}"/>
    </g>
  </g>
  <g id="s3-me" opacity="0" transform="translate(0 270)">
    <circle cx="540" cy="1225" r="31" fill="${C.deep}" stroke="${C.ink}" stroke-width="2.5"/>
    <path d="M494 1396 C494 1324 508 1270 540 1261 C572 1270 586 1324 586 1396 Z" fill="${C.bg2}" stroke="${C.ink}" stroke-width="2.5"/>
    <path d="M566 1324 L625 1308 L642 1372 L579 1398 Z" fill="${C.ink}" opacity=".12" stroke="${C.muted}" stroke-width="1.3"/>
    <path d="M588 1330 L624 1322 M585 1353 L627 1346" stroke="${C.ink}" stroke-width="2" opacity=".4"/>
  </g>
  <text x="540" y="1490" text-anchor="middle" class="sans" font-size="26" fill="${C.muted}">五月  ·  六月  ·  七月  ·  八月  ·  九月</text>
</g>
<!-- 04  road -->
<g id="sec4" transform="translate(0 7680)">
  <circle cx="540" cy="760" r="540" fill="url(#coolglow)"/>
  <path d="M478 760 L602 760 L1040 1550 L40 1550 Z" fill="url(#roadgrad)" stroke="${C.accent}" stroke-width="2.2" opacity=".96"/>
  <path d="M478 760 L40 1550 M602 760 L1040 1550" fill="none" stroke="${C.accent}" stroke-width="2.2" opacity=".86"/>
  <g>${dashRects}</g>
  <g>${roadside}</g>
  <g id="s4-mirror" opacity="0">
    <rect x="376" y="155" width="328" height="155" rx="24" fill="${C.deep}" stroke="${C.border}" stroke-width="3"/>
    <rect x="390" y="169" width="300" height="127" rx="15" fill="${C.bg2}" opacity=".85"/>
    <circle cx="483" cy="235" r="24" fill="none" stroke="${C.muted}" stroke-width="2.5"/>
    <path d="M449 286 Q483 252 517 286" fill="none" stroke="${C.muted}" stroke-width="2.5"/>
    <circle id="s4-tear" cx="490" cy="222" r="4" fill="${C.accent2}"/>
    <text x="690" y="260" class="sans" font-size="25" fill="${C.muted}" text-anchor="end">后座 · 在哭</text>
  </g>
  <g id="s4-sign" opacity="0">
    <rect x="700" y="494" width="226" height="146" rx="12" fill="${C.panel}" stroke="${C.highlight}" stroke-width="2.4"/>
    <text x="813" y="562" text-anchor="middle" class="serif" font-size="44" font-weight="600" fill="${C.highlight}">抬头看路</text>
    <text x="813" y="605" text-anchor="middle" class="sans" font-size="24" fill="${C.muted}">这条路通到哪</text>
    <line x1="813" y1="640" x2="813" y2="714" stroke="${C.muted}" stroke-width="3"/>
  </g>
  <g id="s4-wheel">
    <path d="M265 1530 C265 1310 355 1235 540 1228 C725 1235 815 1310 815 1530" fill="none" stroke="${C.border}" stroke-width="17" opacity=".86"/>
    <path d="M302 1525 C302 1330 380 1262 540 1256 C700 1262 778 1330 778 1525" fill="none" stroke="${C.muted}" stroke-width="2" opacity=".55"/>
    <path d="M300 1425 Q540 1334 780 1425" fill="none" stroke="${C.muted}" stroke-width="2.2" opacity=".52"/>
  </g>
  <text x="80" y="680" class="kicker" fill="${C.accent2}">NIGHT  ROAD  /  一直在赶路</text>
</g>
<!-- 05  family -->
<g id="sec5" transform="translate(0 9600)">
  <text x="80" y="175" class="kicker">2026  /  家人</text>
  <text x="80" y="290" class="serif" font-size="67" font-weight="600">这一年，家里人都好</text>
  <circle cx="540" cy="780" r="300" fill="${C.panel}" stroke="${C.border}" stroke-width="3"/>
  <circle cx="540" cy="780" r="265" fill="none" stroke="${C.border}" stroke-width="1.4" opacity=".75"/>
  <circle cx="540" cy="780" r="99" fill="${C.bg2}" stroke="${C.highlight}" stroke-width="2"/>
  <circle cx="540" cy="780" r="77" fill="none" stroke="${C.accent}" stroke-width="1.2" opacity=".8"/>
  ${steam}
  ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${540 + Math.cos(i * Math.PI / 3 + .35) * 207}" cy="${780 + Math.sin(i * Math.PI / 3 + .35) * 207}" r="31" fill="${C.bg}" stroke="${C.muted}" stroke-width="1.5"/>`).join('')}
  <g class="family-member" opacity="0"><rect x="410" y="410" width="260" height="70" rx="35" fill="${C.panel}" stroke="${C.accent}" stroke-width="1.4"/><text x="540" y="456" text-anchor="middle" class="sans" font-size="29">我爸我妈</text></g>
  <g class="family-member" opacity="0"><rect x="810" y="744" width="220" height="72" rx="36" fill="${C.panel}" stroke="${C.accent2}" stroke-width="1.4"/><text x="920" y="790" text-anchor="middle" class="sans" font-size="29">岳父岳母</text></g>
  <g class="family-member" opacity="0"><rect x="418" y="1110" width="244" height="72" rx="36" fill="${C.panel}" stroke="${C.highlight}" stroke-width="1.6"/><text x="540" y="1156" text-anchor="middle" class="sans" font-size="29">姥姥 · 做饭</text></g>
  <g class="family-member" opacity="0"><rect x="50" y="744" width="176" height="72" rx="36" fill="${C.panel}" stroke="${C.accent2}" stroke-width="1.4"/><text x="138" y="790" text-anchor="middle" class="sans" font-size="29">姑姑</text></g>
  <text id="s5-thanks" x="540" y="1370" text-anchor="middle" class="serif" font-size="51" fill="${C.highlight}" opacity="0">辛苦他们了</text>
  <text x="540" y="1445" text-anchor="middle" class="sans" font-size="24" fill="${C.muted}">家里的饭，都是姥姥在做</text>
</g>
<!-- 06  visibility / finale -->
<g id="sec6" transform="translate(0 11520)">
  <g id="s6-a" opacity="0">
    <text x="80" y="166" class="kicker">ONLY  ON  MY  COMPUTER</text>
    <text x="540" y="230" text-anchor="middle" class="serif" font-size="54" font-weight="600">全在我自己的电脑里</text>
    <g>
      <rect x="235" y="267" width="610" height="367" rx="12" fill="${C.panel}" stroke="${C.accent2}" stroke-width="2.4"/>
      <rect x="255" y="287" width="570" height="327" rx="4" fill="${C.deep}"/>
      <text x="540" y="388" text-anchor="middle" class="sans" font-size="27" fill="${C.muted}">能做出来，是 199 分的底气</text>
      <text x="540" y="573" text-anchor="middle" class="mono" font-size="176" fill="${C.highlight}">199</text>
      <text x="540" y="623" text-anchor="middle" class="sans" font-size="29" fill="${C.ink}">分的底气</text>
      <path d="M235 634 L235 710 L845 710 L845 634" fill="none" stroke="${C.border}" stroke-width="2.5"/>
      <path d="M286 710 L794 710 L860 780 L220 780 Z" fill="${C.panel}" stroke="${C.border}" stroke-width="1.5"/>
    </g>
    <g class="s6-chips" font-size="24">
      <rect x="62" y="340" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="128" y="377" text-anchor="middle" class="sans" fill="${C.muted}">AI 团队</text>
      <rect x="886" y="340" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="952" y="377" text-anchor="middle" class="sans" fill="${C.muted}">知识库</text>
      <rect x="62" y="500" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="128" y="537" text-anchor="middle" class="sans" fill="${C.muted}">知乎 30篇</text>
      <rect x="886" y="500" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="952" y="537" text-anchor="middle" class="sans" fill="${C.muted}">面试书</text>
      <rect x="62" y="660" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="128" y="697" text-anchor="middle" class="sans" fill="${C.muted}">官网</text>
      <rect x="886" y="660" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="952" y="697" text-anchor="middle" class="sans" fill="${C.muted}">小程序</text>
      <rect x="62" y="820" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="128" y="857" text-anchor="middle" class="sans" fill="${C.muted}">股票引擎</text>
      <rect x="886" y="820" width="132" height="58" rx="10" fill="${C.bg2}" stroke="${C.border}"/><text x="952" y="857" text-anchor="middle" class="sans" fill="${C.muted}">100+ 内容</text>
    </g>
    <text x="540" y="930" text-anchor="middle" class="serif" font-size="45" fill="${C.highlight}">做出来，是我 199 分的底气</text>
  </g>
  <g id="s6-b" opacity="0">
    <text x="540" y="380" text-anchor="middle" class="serif" font-size="68" font-weight="600">可「让人看见」</text>
    <text x="540" y="485" text-anchor="middle" class="serif" font-size="68" font-weight="600" fill="${C.accent}">我今年一次都没有</text>
    <text x="540" y="590" text-anchor="middle" class="serif" font-size="68" font-weight="600">认真做过</text>
    <text x="540" y="865" text-anchor="middle" class="mono" font-size="220" fill="${C.ink}" opacity=".11">0</text>
    <text x="540" y="935" text-anchor="middle" class="sans" font-size="30" fill="${C.muted}">外人看见过我干活</text>
  </g>
  <g id="s6-c" opacity="0">
    <text x="80" y="205" class="kicker">SEND  IT  OUT</text>
    <text x="80" y="305" class="serif" font-size="65" font-weight="600">推到陌生人面前</text>
    <path id="s6-beam" d="M780 545 C1080 650 1040 830 865 900" fill="none" stroke="${C.highlight}" stroke-width="5" stroke-linecap="round" opacity="0"/>
    <circle cx="780" cy="545" r="22" fill="${C.highlight}" opacity=".8"/>
    ${fish}
    <text id="s6-echo" x="80" y="1340" class="serif" font-size="43" fill="${C.highlight}">一周做一次，让它真的被看见。</text>
  </g>
  <g id="s6-d" opacity="0">
    <circle cx="540" cy="760" r="405" fill="url(#coolglow)"/>
    <text x="540" y="570" text-anchor="middle" class="serif" font-size="79" font-weight="600">做得好，是本事</text>
    <text x="540" y="715" text-anchor="middle" class="serif" font-size="79" font-weight="600" fill="${C.accent}">让人看见，也是一种本事</text>
    <path d="M330 795 Q540 816 750 795" fill="none" stroke="${C.highlight}" stroke-width="2" opacity=".6"/>
    <text x="540" y="1000" text-anchor="middle" class="sans" font-size="28" fill="${C.muted}">四十岁，我才学这一句</text>
    <text x="540" y="1120" text-anchor="middle" class="serif" font-size="42" fill="${C.highlight}">一周做一次</text>
    <g opacity=".8">${Array.from({ length: 12 }, (_, i) => { const x = 90 + i * 82; const y = 1320 + (i % 3) * 43; return `<circle cx="${x}" cy="${y}" r="${2 + (i % 3) * .8}" fill="${i % 2 ? C.highlight : C.accent2}"/>`; }).join('')}</g>
  </g>
</g>
</g>
<rect width="1080" height="1920" fill="url(#vignette)" pointer-events="none"/>
<rect width="1080" height="1920" fill="url(#scan)" pointer-events="none"/>
<g id="overlay" pointer-events="none">
  <text x="98" y="96" class="sans" font-size="26" font-weight="600" fill="${C.ink}">不上班的产品经理</text>
  <rect x="72" y="78" width="12" height="12" rx="3" fill="${C.accent}"/>
  <text x="1008" y="96" text-anchor="end" class="mono" font-size="20" fill="${C.muted}">四十岁手记  /  STORY</text>
  <g id="caption" opacity="0">
    <rect x="48" y="1570" width="984" height="228" rx="20" fill="${C.bg}" opacity=".76"/>
    <text id="cap-a" x="78" y="1660" class="sans" font-size="43" font-weight="600"></text>
    <text id="cap-b" x="78" y="1742" class="sans" font-size="36" fill="${C.muted}"></text>
  </g>
  <rect x="40" y="1876" width="1000" height="3" rx="1.5" fill="${C.border}" opacity=".8"/>
  <rect id="progress" x="40" y="1876" width="0" height="3" rx="1.5" fill="${C.highlight}"/>
  <text x="1016" y="1902" text-anchor="end" class="mono" font-size="16" fill="${C.muted}">A YEAR IN THE DARK  /  2026</text>
</g>
<script type="text/ecmascript"><![CDATA[${script}]]></script>
</svg>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, svg);
console.log('SVG', OUT, (svg.length / 1024).toFixed(1), 'KB');
