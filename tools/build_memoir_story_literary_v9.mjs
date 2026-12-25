import fs from 'node:fs';
import path from 'node:path';

// Literary sketchbook variant of the 64s memoir story.
// It keeps the previous dark production untouched; this file writes a
// separate paper-coloured, hand-drawn, pencil-and-watercolour piece.
const OUT = path.resolve(process.env.VW_QA_DIR || path.join('video-workbench-data', 'qa'), '40s-memoir-story-literary-v9.svg');
const KAITI = 'file:///System/Library/AssetsV2/com_apple_MobileAsset_Font8/88d6cc32a907955efa1d014207889413890573be.asset/AssetData/Kaiti.ttc';
const HANNOTATE = 'file:///System/Library/AssetsV2/com_apple_MobileAsset_Font8/00bfc46ccb002b730e29def5116e0a571fb617d8.asset/AssetData/Hannotate.ttc';

const C = {
  paper: '#F7F0E2', paper2: '#EEE3CE', ink: '#3B372F', muted: '#817666',
  accent: '#B85C43', accent2: '#6D8D92', highlight: '#C99543',
  panel: '#FCF7EC', border: '#B8A98F', shadow: '#CABBA2', deep: '#2D2923',
};
const DURATION = 64;
const HASH = (v) => { const x = Math.sin(v * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const n = (v) => Number(v.toFixed(2));

const specks = Array.from({ length: 108 }, (_, i) => {
  const x = n(HASH(i * 3.1 + 1) * 1080);
  const y = n(HASH(i * 6.7 + 3) * 1920);
  const r = n(0.6 + HASH(i * 2.3) * 1.5);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.muted}" opacity="${n(0.06 + HASH(i + 8) * 0.13)}"/>`;
}).join('');

const months = ['四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const notes = ['', '', '', '被裁', '雾灵山 · 新疆', '尿频 · 49次', '鼻炎', '全家感冒', '入职'];
const tilts = [-1.3, 0.8, 1.7, 0.6, -0.9, 1.1, -0.6, 1.6, -1.1];
const calX = 96;
const calY = 350;
const calW = 280;
const calH = 286;
const calGapX = 26;
const calGapY = 24;
const calendar = months.map((month, i) => {
  const x = calX + (i % 3) * (calW + calGapX);
  const y = calY + Math.floor(i / 3) * (calH + calGapY);
  const special = i === 5;
  const dots49 = i === 5 ? Array.from({ length: 49 }, (_, k) => {
    const dx = x + 143 + (k % 7) * 13;
    const dy = y + 116 + Math.floor(k / 7) * 13;
    return `<circle class="dot49" cx="${dx}" cy="${dy}" r="2.8" fill="${C.accent}" opacity="0.12"/>`;
  }).join('') : '';
  return `<g class="cal-cell" data-i="${i}" opacity="0" transform="rotate(${tilts[i]} ${x + calW / 2} ${y + calH / 2})">
    <rect x="${x}" y="${y}" width="${calW}" height="${calH}" rx="5" fill="${special ? '#F9EBDD' : C.panel}" stroke="${special ? C.accent : C.ink}" stroke-width="${special ? 2.6 : 2}"/>
    <path d="M${x + 21} ${y - 8} l49 7 l-5 -16 l-43 -6 Z" fill="${C.highlight}" opacity=".64"/>
    <text x="${x + 22}" y="${y + 54}" class="hand" font-size="37">${month}</text>
    <text x="${x + calW - 22}" y="${y + 102}" text-anchor="end" class="mono" font-size="72" fill="${C.ink}" opacity=".11">0${i + 4}</text>
    ${dots49}
    ${notes[i] ? `<text x="${x + 22}" y="${y + 250}" class="note" font-size="${notes[i].length > 5 ? 26 : 31}" fill="${special ? C.accent : C.ink}">${notes[i]}</text>` : ''}
    ${special ? `<path d="M${x + 26} ${y + 73} C${x + 103} ${y + 56} ${x + 190} ${y + 72} ${x + 252} ${y + 66}" fill="none" stroke="${C.accent}" stroke-width="2.2" stroke-linecap="round"/>` : ''}
  </g>`;
}).join('');

const bubbleItems = [
  [120, 820, 292, 74, '我', false],
  [636, 928, 315, 84, '它', true],
  [102, 1058, 340, 78, '我', false],
  [640, 1170, 303, 70, '它', true],
  [125, 1290, 250, 72, '我', false],
  [660, 1396, 298, 75, '它', true],
];
const bubbles = bubbleItems.map(([x, y, w, h, who, right], i) => `<g class="bubble" data-i="${i}">
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${C.panel}" stroke="${right ? C.accent2 : C.border}" stroke-width="1.8"/>
  <path d="M${x + (right ? w - 22 : 20)} ${y + h - 3} l${right ? 16 : -16} 20 l${right ? -4 : 4} -20 Z" fill="${C.panel}" stroke="${right ? C.accent2 : C.border}" stroke-width="1.6"/>
  <circle cx="${x + (right ? w - 44 : 36)}" cy="${y + h / 2}" r="17" fill="${right ? C.accent2 : C.highlight}" opacity=".88"/>
  <text x="${x + (right ? w - 44 : 36)}" y="${y + h / 2 + 7}" text-anchor="middle" class="note" font-size="23" fill="${C.paper}">${who}</text>
  <path d="M${x + (right ? 33 : 79)} ${y + h / 2 - 7} q40 -8 90 0 M${x + (right ? 33 : 79)} ${y + h / 2 + 8} q70 8 ${right ? 150 : 170} 0" fill="none" stroke="${C.muted}" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>
</g>`).join('');

const dashRects = Array.from({ length: 10 }, (_, i) => `<rect class="road-dash" data-i="${i}" x="530" y="0" width="20" height="20" fill="${C.ink}"/>`).join('');
const roadside = Array.from({ length: 16 }, (_, i) => `<circle class="roadlight" data-i="${i}" r="4" fill="${i % 2 ? C.accent2 : C.accent}" opacity=".7"/>`).join('');
const steam = Array.from({ length: 4 }, (_, i) => `<path class="steam" d="M${403 + i * 70} 742 C${382 + i * 70} 680 ${434 + i * 70} 652 ${405 + i * 70} 592" fill="none" stroke="${C.highlight}" stroke-width="3" stroke-linecap="round"/>`).join('');

const strangers = Array.from({ length: 7 }, (_, i) => {
  const x = 718 + (i % 4) * 69 + (i > 3 ? 28 : 0);
  const y = 775 + Math.floor(i / 4) * 100 + (i % 4 === 2 ? 20 : 0);
  return `<g class="stranger" data-i="${i}" opacity=".32">
    <circle cx="${x}" cy="${y}" r="21" fill="${C.panel}" stroke="${C.muted}" stroke-width="2"/>
    <path d="M${x - 27} ${y + 47} q27 -28 54 0" fill="none" stroke="${C.muted}" stroke-width="2.3" stroke-linecap="round"/>
    <circle cx="${x - 7}" cy="${y - 2}" r="2.5" fill="${C.muted}"/><circle cx="${x + 8}" cy="${y - 2}" r="2.5" fill="${C.muted}"/>
    <path d="M${x - 6} ${y + 10} q6 7 12 0" fill="none" stroke="${C.muted}" stroke-width="1.8"/>
  </g>`;
}).join('');

const wing = `<path d="M0 0 L73 32 L20 40 L7 68 L-6 36 Z" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M0 0 L7 68 M0 0 L20 40" fill="none" stroke="${C.ink}" stroke-width="1.6"/>
  <path d="M7 36 L20 40" fill="none" stroke="${C.accent}" stroke-width="2"/>`;

const script = `
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var DURATION = ${DURATION};
  var camK = [[0, 0], [4.6, 0], [6.2, 1920], [12.0, 1920], [13.6, 3840], [20.2, 3840], [21.8, 5760], [27.5, 5760], [29.1, 7680], [40.0, 7680], [41.6, 9600], [47.0, 9600], [48.6, 11520], [64.0, 11520]];
  var CUES = [
    { s: 6.251, e: 9.435, a: "这一年，四月到十二月", b: "我的人工智能替我记了九千多次对话" },
    { s: 9.674, e: 13.386, a: "二十二万条消息", b: "年底，我让它把这些翻了一遍" },
    { s: 13.611, e: 14.466, a: "这一年的月份，一格一格过去", b: "上学、看病、感冒、再接再厉" },
    { s: 14.53, e: 15.666, a: "九月，我开始每天接送女儿上幼儿园", b: "" },
    { s: 15.815, e: 16.861, a: "她那时候尿频", b: "隔一会儿就要上厕所" },
    { s: 16.981, e: 18.326, a: "最多的一天，四十九次", b: "医院查不出问题" },
    { s: 18.445, e: 20.119, a: "我给她记，一天一天地记", b: "最后记成了一份厚厚的档案" },
    { s: 21.858, e: 23.873, a: "简历投了五个月", b: "一个面试都没有" },
    { s: 24.084, e: 27.207, a: "学历，年龄", b: "两道门，都关着" },
    { s: 29.133, e: 30.659, a: "有一次，我开车接女儿回家", b: "她在后座上哭" },
    { s: 30.847, e: 32.261, a: "我不能停车", b: "也不能回头哄她" },
    { s: 32.431, e: 33.966, a: "一直在开车，一直在赶路", b: "脚从没离开过油门" },
    { s: 34.154, e: 35.908, a: "可我很少抬头看路", b: "也很少想过，这条路到底通到哪儿" },
    { s: 36.02, e: 36.875, a: "妻子上班以后", b: "家里的钱她说不用我操心" },
    { s: 36.975, e: 37.77, a: "可我自己这一年干成了什么", b: "得我自己说" },
    { s: 37.87, e: 38.566, a: "今年我不是不努力", b: "我是不会努力" },
    { s: 38.665, e: 39.947, a: "我把力气全都用在了「做出来」上", b: "东西做得很好，可是没人知道" },
    { s: 41.617, e: 42.05, a: "这一年，家里的老人都好", b: "" },
    { s: 42.117, e: 43.283, a: "我爸我妈，岳父岳母，还有姑姑", b: "身体都没什么毛病，对看看也特别好" },
    { s: 43.367, e: 43.967, a: "看看的照顾、家里的饭", b: "都是姥姥在做" },
    { s: 44.02, e: 45.151, a: "姑姑也偶尔过来搭把手", b: "帮忙看一会儿看看，收拾一下屋子" },
    { s: 45.218, e: 45.953, a: "她从来不多说什么", b: "只是能帮一点是一点" },
    { s: 46.008, e: 46.48, a: "我父母来和看看玩儿的时候", b: "也会买一大堆好吃的好玩的，哄她开心" },
    { s: 46.513, e: 46.953, a: "他们从来不对我提要求", b: "辛苦他们了" },
    { s: 48.647, e: 51.68, a: "那些东西，全在我自己的电脑里", b: "「能做出来」，我有两百分的底气" },
    { s: 51.855, e: 54.678, a: "可「让人看见」这件事", b: "我今年一次都没有认真做过" },
    { s: 54.81, e: 55.536, a: "明年，我最主要的事，还是找工作", b: "简历接着投，面试接着去" },
    { s: 55.588, e: 56.012, a: "自媒体我也做", b: "那是其中一件，不是全部" },
    { s: 56.064, e: 56.655, a: "但有一件事我得学", b: "把我做出来的东西，推到陌生人面前" },
    { s: 56.722, e: 57.126, a: "不怕被拒绝", b: "也不指望一开始就有掌声" },
    { s: 57.168, e: 57.478, a: "一周做一次", b: "让它真的被看见" },
    { s: 57.527, e: 58.124, a: "四十岁我才学这一句", b: "" }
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
  var flight = null;
  var flightLen = 1;

  function setTime(time) {
    var t = clamp(Number(time) || 0, 0, DURATION);
    var y = camera(t);
    $('world').setAttribute('transform', 'translate(0 ' + (-y).toFixed(2) + ')');
    $('progressDot').setAttribute('cx', (60 + 960 * t / DURATION).toFixed(2));
    // opening
    $('s0-t1').setAttribute('opacity', fade(t, 0.25, 4.9, .8, .5).toFixed(3));
    $('s0-t2').setAttribute('opacity', fade(t, 0.8, 4.9, .8, .5).toFixed(3));
    $('s0-t3').setAttribute('opacity', fade(t, 1.3, 4.9, .85, .5).toFixed(3));
    $('s0-rule').setAttribute('stroke-dashoffset', (1 - easeOut(clamp((t - .8) / 2.2))).toFixed(3));
    $('s0-sketch').setAttribute('opacity', easeOut(clamp((t - .7) / 1.4)).toFixed(3));
    var breathe = Math.sin(t * 1.0) * 2.5;
    $('s0-me').setAttribute('transform', 'translate(0 ' + breathe.toFixed(2) + ')');
    $('s0-lampglow').setAttribute('opacity', (0.56 + Math.sin(t * 1.6) * 0.08).toFixed(3));
    var stars = document.querySelectorAll('.s0-star');
    for (var st = 0; st < stars.length; st++) stars[st].setAttribute('opacity', (0.45 + 0.35 * Math.sin(t * 1.3 + st)).toFixed(3));
    // record counts
    var c1 = easeOut(clamp((t - 6.25) / 2.6));
    $('count1num').textContent = fmt(c1 * 9000) + (c1 >= 1 ? '+' : '');
    var c2 = easeOut(clamp((t - 8.6) / 2.6));
    $('count2num').textContent = fmt(c2 * 220000);
    $('s1-note').setAttribute('opacity', fade(t, 10.2, 13.6, .4, .35).toFixed(3));
    var bubs = document.querySelectorAll('.bubble');
    for (var b = 0; b < bubs.length; b++) {
      var bv = easeOut(clamp((t - 7.0 - b * .36) / .55));
      bubs[b].setAttribute('opacity', bv.toFixed(3));
      bubs[b].setAttribute('transform', 'translate(0 ' + ((1 - bv) * 22).toFixed(1) + ')');
    }
    // calendar
    var cs = document.querySelectorAll('.cal-cell');
    for (var i = 0; i < cs.length; i++) {
      var v = easeOut(clamp((t - 13.6 - i * .12) / .5));
      cs[i].setAttribute('opacity', v.toFixed(3));
    }
    var dots = document.querySelectorAll('.dot49');
    for (var d = 0; d < dots.length; d++) {
      dots[d].setAttribute('opacity', (0.12 + 0.78 * (t >= 16.5 + d * .025 ? 1 : 0)).toFixed(3));
    }
    // doors: a little figure walks in, one envelope flies at the doors, then falls
    var walk = easeOut(clamp((t - 21.8) / 3.6));
    $('s3-me').setAttribute('opacity', walk.toFixed(3));
    $('s3-me').setAttribute('transform', 'translate(0 ' + ((1 - walk) * 240).toFixed(1) + ')');
    var eh = clamp((t - 23.3) / 1.9);
    var hx = lerp(205, 505, easeOut(eh));
    var hy = lerp(1270, 780, easeOut(eh)) - Math.sin(eh * Math.PI) * 130;
    $('s3-envelope').setAttribute('opacity', fade(t, 23.2, 26.2, .3, .25).toFixed(3));
    $('s3-envelope').setAttribute('transform', 'translate(' + (hx - 205).toFixed(1) + ' ' + (hy - 1270).toFixed(1) + ') rotate(' + (easeOut(eh) * 34).toFixed(1) + ' 60 40)');
    var shake = t > 25.5 ? Math.max(0, Math.sin((t - 25.5) * 28) * Math.exp(-(t - 25.5) * 3.7)) : 0;
    $('s3-doorL').setAttribute('transform', 'translate(' + (-shake * 3).toFixed(2) + ' 0)');
    $('s3-doorR').setAttribute('transform', 'translate(' + (shake * 3).toFixed(2) + ' 0)');
    $('s3-stamp').setAttribute('opacity', fade(t, 25.7, 27.5, .3, .25).toFixed(3));
    $('s3-stamp').setAttribute('transform', 'rotate(-7 786 1260)');
    // night road
    var dr = document.querySelectorAll('.road-dash');
    var horizon = 750, bottom = 1520;
    for (var k = 0; k < dr.length; k++) {
      var u = ((k / dr.length) + t * .115) % 1;
      var yy = horizon + Math.pow(u, 2.2) * (bottom - horizon);
      var ww = 3 + u * 24;
      var hh = 9 + u * 36;
      dr[k].setAttribute('x', (540 - ww / 2).toFixed(1));
      dr[k].setAttribute('y', yy.toFixed(1));
      dr[k].setAttribute('width', ww.toFixed(1));
      dr[k].setAttribute('height', hh.toFixed(1));
      dr[k].setAttribute('opacity', (0.22 + .62 * u).toFixed(3));
    }
    var rl = document.querySelectorAll('.roadlight');
    for (var q = 0; q < rl.length; q++) {
      var half = rl.length / 2;
      var ri = q % half;
      var side = q < half ? -1 : 1;
      var qu = ((ri / half) + t * .12) % 1;
      var ry = horizon + Math.pow(qu, 2.1) * (bottom - horizon);
      var rx = 540 + side * (60 + 420 * Math.pow(qu, .8));
      rl[q].setAttribute('cx', rx.toFixed(1));
      rl[q].setAttribute('cy', ry.toFixed(1));
      rl[q].setAttribute('r', (2 + qu * 6).toFixed(1));
      rl[q].setAttribute('opacity', (.6 * qu).toFixed(3));
    }
    $('s4-wheel').setAttribute('transform', 'rotate(' + (Math.sin(t * 1.0) * 1.2).toFixed(2) + ' 540 1578)');
    $('s4-mirror').setAttribute('opacity', fade(t, 30.4, 36.5, .3, .35).toFixed(3));
    var tear = $('s4-tear');
    var tp = (t * .5) % 1;
    tear.setAttribute('cy', (226 + tp * 45).toFixed(1));
    tear.setAttribute('opacity', (.85 * (1 - tp)).toFixed(3));
    $('s4-sign').setAttribute('opacity', fade(t, 34.65, 36.05, .45, .25).toFixed(3));
    $('s4-sign').setAttribute('transform', 'translate(0 ' + ((1 - clamp((t - 34.65) / .45)) * 18).toFixed(1) + ')');
    // family table
    var members = document.querySelectorAll('.family-member');
    for (var m = 0; m < members.length; m++) members[m].setAttribute('opacity', fade(t, 41.6 + m * .19, 47.0, .45, .35).toFixed(3));
    var steams = document.querySelectorAll('.steam');
    for (var s = 0; s < steams.length; s++) {
      var sp = (t * .24 + s * .25) % 1;
      steams[s].setAttribute('opacity', (.42 * Math.sin(sp * Math.PI)).toFixed(3));
      steams[s].setAttribute('transform', 'translate(0 ' + (-sp * 32).toFixed(1) + ')');
    }
    $('s5-thanks').setAttribute('opacity', fade(t, 46.62, 47.2, .28, .18).toFixed(3));
    // computer / finale
    $('s6-a').setAttribute('opacity', fade(t, 48.6, 52.96, .5, .45).toFixed(3));
    $('s6-b').setAttribute('opacity', fade(t, 52.9, 54.85, .45, .28).toFixed(3));
    $('s6-c').setAttribute('opacity', fade(t, 54.7, 58.3, .6, .45).toFixed(3));
    $('s6-d').setAttribute('opacity', fade(t, 58.0, 64.0, .65, .01).toFixed(3));
    if (!flight) { flight = $('s6-flight'); flightLen = flight.getTotalLength ? flight.getTotalLength() : 1; }
    var fp = easeOut(clamp((t - 54.9) / 2.1));
    $('s6-flight').setAttribute('stroke-dasharray', flightLen + ' ' + flightLen);
    $('s6-flight').setAttribute('stroke-dashoffset', (flightLen * (1 - fp)).toFixed(1));
    if (fp > 0 && fp < 1) {
      var pp = flight.getPointAtLength(flightLen * fp);
      var pn = flight.getPointAtLength(Math.min(flightLen, flightLen * fp + 3));
      var ang = Math.atan2(pn.y - pp.y, pn.x - pp.x) * 180 / Math.PI;
      $('s6-plane').setAttribute('opacity', '1');
      $('s6-plane').setAttribute('transform', 'translate(' + (pp.x - 36).toFixed(1) + ' ' + (pp.y - 30).toFixed(1) + ') rotate(' + ang.toFixed(1) + ')');
    } else {
      $('s6-plane').setAttribute('opacity', '0');
    }
    var sts = document.querySelectorAll('.stranger');
    for (var z = 0; z < sts.length; z++) {
      var sv = fade(t, 55.0 + z * .16, 58.3, .35, .25);
      sts[z].setAttribute('opacity', Math.max(0.32, sv).toFixed(3));
      sts[z].setAttribute('fill', sv > .5 ? '${C.highlight}' : '${C.panel}');
    }
    $('s6-echo').setAttribute('opacity', fade(t, 56.0, 58.3).toFixed(3));
    // caption (same timing as the dark version)
    var cue = null;
    for (var ci = 0; ci < CUES.length; ci++) if (t >= CUES[ci].s && t < CUES[ci].e) { cue = CUES[ci]; break; }
    if (cue) {
      var ca = Math.min(smooth(cue.s, cue.s + .25, t), 1 - smooth(cue.e - .25, cue.e, t));
      if (lastCue !== CUES.indexOf(cue)) {
        lastCue = CUES.indexOf(cue);
        $('cap-a').textContent = cue.a;
        $('cap-b').textContent = cue.b;
        $('cap-b').setAttribute('opacity', cue.b ? '1' : '0');
      }
      $('caption').setAttribute('opacity', ca.toFixed(3));
    } else {
      $('caption').setAttribute('opacity', '0');
    }
  }

  window.__storyDuration = DURATION;
  window.__setStoryTime = function (t) { playing = false; current = Number(t) || 0; setTime(current); };
  window.__playStory = function () { playing = true; start = performance.now() - current * 1000; };
  var current = 0;
  var start = null;
  var playing = true;
  function tick(now) {
    if (start === null) { requestAnimationFrame(tick); return; }
    if (playing) {
      current = Math.min(DURATION, (now - start) / 1000);
      if (current >= DURATION) playing = false;
      setTime(current);
    }
    requestAnimationFrame(tick);
  }
  function begin() { start = performance.now() - current * 1000; requestAnimationFrame(tick); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(begin); else begin();
})();
`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920" style="background:${C.paper}">
<title>四十岁手记 · 简笔文艺版</title>
<desc>暖纸、铅笔线、水彩色的一本手账。一条连续向下的长卷，把四十岁的这一年画成一幅幅小画。64 秒，无声预览。</desc>
<defs>
  <linearGradient id="paperGrad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FBF5E8"/><stop offset=".5" stop-color="#F7F0E2"/><stop offset="1" stop-color="#EEE3CE"/>
  </linearGradient>
  <radialGradient id="washGold">
    <stop offset="0" stop-color="${C.highlight}" stop-opacity=".28"/><stop offset=".55" stop-color="${C.highlight}" stop-opacity=".11"/><stop offset="1" stop-color="${C.highlight}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="washBlue">
    <stop offset="0" stop-color="${C.accent2}" stop-opacity=".24"/><stop offset=".55" stop-color="${C.accent2}" stop-opacity=".09"/><stop offset="1" stop-color="${C.accent2}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="lampglow">
    <stop offset="0" stop-color="${C.highlight}" stop-opacity=".56"/><stop offset=".5" stop-color="${C.highlight}" stop-opacity=".17"/><stop offset="1" stop-color="${C.highlight}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="sunwash">
    <stop offset="0" stop-color="${C.highlight}" stop-opacity=".28"/><stop offset=".55" stop-color="${C.highlight}" stop-opacity=".1"/><stop offset="1" stop-color="${C.highlight}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="nightWash" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#D7DED7"/><stop offset="1" stop-color="#ECE4D3"/>
  </linearGradient>
  <linearGradient id="roadWash" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.paper}"/><stop offset=".24" stop-color="#E2E0D4"/><stop offset="1" stop-color="#EADDC5"/>
  </linearGradient>
  <pattern id="paperLines" width="36" height="36" patternUnits="userSpaceOnUse">
    <circle cx="4" cy="7" r=".75" fill="${C.muted}" opacity=".11"/>
    <circle cx="27" cy="23" r=".55" fill="${C.muted}" opacity=".08"/>
  </pattern>
  <filter id="rough" x="-3%" y="-3%" width="106%" height="106%">
    <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="8" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="rough2" x="-3%" y="-3%" width="106%" height="106%">
    <feTurbulence type="fractalNoise" baseFrequency="0.02 0.026" numOctaves="2" seed="4" result="noise"/>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.3" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <clipPath id="photoClip"><rect x="310" y="690" width="475" height="410" rx="5"/></clipPath>
</defs>
<style>
  @font-face { font-family: "VWKaiti"; src: url("${KAITI}"); }
  @font-face { font-family: "VWHannotate"; src: url("${HANNOTATE}"); }
  .hand { font-family: "VWKaiti", "Kaiti SC", "Songti SC", serif; font-weight: 400; }
  .note { font-family: "VWHannotate", "VWKaiti", "Kaiti SC", cursive; }
  .mono { font-family: "Menlo", "SFMono-Regular", monospace; }
  text { fill: ${C.ink}; }
  .red { fill: ${C.accent}; }
  .blue { fill: ${C.accent2}; }
  .kicker { font-family: "VWHannotate", "VWKaiti", cursive; font-size: 27px; letter-spacing: 1px; fill: ${C.accent}; }
</style>
<rect width="1080" height="1920" fill="url(#paperGrad)"/>
<rect width="1080" height="1920" fill="url(#paperLines)"/>
<g opacity=".8">${specks}</g>
<circle cx="940" cy="140" r="330" fill="url(#washGold)" opacity=".7"/>
<circle cx="20" cy="1740" r="420" fill="url(#washBlue)" opacity=".58"/>
<path d="M54 92 C66 500 35 1080 52 1834" fill="none" stroke="${C.border}" stroke-width="1.2" stroke-dasharray="2 9" opacity=".6"/>
<circle cx="32" cy="340" r="7" fill="none" stroke="${C.border}" stroke-width="1.2"/>
<circle cx="31" cy="900" r="7" fill="none" stroke="${C.border}" stroke-width="1.2"/>
<circle cx="33" cy="1460" r="7" fill="none" stroke="${C.border}" stroke-width="1.2"/>
<g id="world">
<!-- 00 : desk and opening -->
<g id="sec0">
  <text x="92" y="248" class="kicker">2026 · 年度手记</text>
  <text id="s0-t1" x="84" y="395" class="hand" font-size="94">四十岁</text>
  <text id="s0-t2" x="84" y="500" class="hand" font-size="78">我把力气都用在了</text>
  <text id="s0-t3" x="84" y="628" class="hand" font-size="99" fill="${C.accent}">没人看得见的地方</text>
  <path id="s0-rule" d="M92 662 C250 652 520 668 746 654" fill="none" stroke="${C.accent}" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
  <g id="s0-sketch" opacity="0" filter="url(#rough)">
    <rect x="310" y="690" width="475" height="410" rx="5" fill="url(#nightWash)" stroke="${C.ink}" stroke-width="2.6"/>
    <g clip-path="url(#photoClip)">
      <circle cx="678" cy="790" r="42" fill="${C.highlight}" opacity=".45"/>
      <path d="M643 768 A39 39 0 1 0 710 842 A32 32 0 1 1 643 768 Z" fill="${C.highlight}" opacity=".8"/>
      <g fill="${C.ink}" opacity=".6">
        <circle class="s0-star" cx="380" cy="766" r="2.5"/><circle class="s0-star" cx="442" cy="742" r="2"/><circle class="s0-star" cx="660" cy="742" r="2"/><circle class="s0-star" cx="710" cy="960" r="2.2"/><circle class="s0-star" cx="370" cy="870" r="1.8"/><circle class="s0-star" cx="592" cy="720" r="1.8"/>
      </g>
      <path d="M310 690 q34 80 20 210 q-12 80 -20 140" fill="none" stroke="${C.border}" stroke-width="7" opacity=".65"/>
      <path d="M785 690 q-36 80 -20 210 q12 80 20 140" fill="none" stroke="${C.border}" stroke-width="7" opacity=".65"/>
      <path d="M548 690 L548 1100 M310 890 L785 890" stroke="${C.ink}" stroke-width="2" opacity=".25"/>
    </g>
    <path d="M286 690 q112 -34 233 -10 M792 691 q-90 -30 -200 -11" fill="none" stroke="${C.ink}" stroke-width="2.2" opacity=".65"/>
    <g id="s0-me">
      <circle cx="470" cy="909" r="39" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.6"/>
      <path d="M432 887 q10 -30 36 -28 q30 -2 37 25 q-30 -8 -74 3" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="458" cy="908" r="2.6" fill="${C.ink}"/><circle cx="482" cy="908" r="2.6" fill="${C.ink}"/>
      <path d="M459 923 q11 8 23 0" fill="none" stroke="${C.ink}" stroke-width="2"/>
      <path d="M398 1150 C400 1050 423 966 470 956 C520 966 540 1050 542 1150" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.6"/>
      <path d="M518 1009 q38 19 80 44" fill="none" stroke="${C.ink}" stroke-width="12" stroke-linecap="round"/>
      <path d="M518 1020 l16 -14 M588 1044 l18 -11" stroke="${C.ink}" stroke-width="2" opacity=".3"/>
    </g>
    <path d="M241 1165 L843 1165" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>
    <path d="M267 1171 l-4 134 M820 1171 l4 134" fill="none" stroke="${C.ink}" stroke-width="2" opacity=".75"/>
    <path d="M590 1030 L738 1024 L753 1138 L570 1145 Z" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.5"/>
    <path d="M570 1145 L753 1138 L781 1188 L527 1188 Z" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.2"/>
    <path d="M606 1072 l92 -3 M605 1100 l101 -4 M604 1123 l64 -3" stroke="${C.muted}" stroke-width="2.4" opacity=".55"/>
    <path d="M675 1285 L697 1023" fill="none" stroke="${C.ink}" stroke-width="2.5" stroke-linecap="round"/>
    <ellipse cx="694" cy="1290" rx="40" ry="7" fill="${C.panel}" stroke="${C.ink}" stroke-width="1.8"/>
    <path d="M642 1025 L678 942 L714 1025 Z" fill="${C.highlight}" stroke="${C.ink}" stroke-width="2.4"/>
    <g id="s0-lampglow" opacity=".6"><circle cx="682" cy="1030" r="190" fill="url(#lampglow)"/></g>
    <path d="M276 1208 q80 20 96 0 q52 -32 98 0 q76 -22 128 0 q70 -29 154 0" fill="none" stroke="${C.muted}" stroke-width="2" opacity=".5"/>
    <path d="M304 1170 q8 -39 21 0 M330 1170 q8 -31 19 0" fill="none" stroke="${C.ink}" stroke-width="1.7" opacity=".55"/>
  </g>
  <text x="92" y="1518" class="note" font-size="26" fill="${C.muted}">夜里的灯还亮着。</text>
</g>
<!-- 01 : records -->
<g id="sec1" transform="translate(0 1920)">
  <text x="92" y="168" class="kicker">四月 — 十二月</text>
  <text x="85" y="300" class="hand" font-size="62">我的人工智能替我记了</text>
  <text x="85" y="493" class="hand" font-size="119"><tspan id="count1num">0</tspan><tspan dx="14" font-size="45" class="note" fill="${C.muted}">次对话</tspan></text>
  <text x="85" y="684" class="hand" font-size="119"><tspan id="count2num">0</tspan><tspan dx="14" font-size="45" class="note" fill="${C.muted}">条消息</tspan></text>
  <path d="M94 527 C220 519 340 536 527 525 M91 724 C261 734 470 718 629 728" fill="none" stroke="${C.accent}" stroke-width="2" opacity=".72" stroke-linecap="round"/>
  <text id="s1-note" x="91" y="787" class="note" font-size="32" fill="${C.accent}">翻了一遍，我愣了很久。</text>
  ${bubbles}
</g>
<!-- 02 : months -->
<g id="sec2" transform="translate(0 3840)">
  <text x="92" y="180" class="kicker">这一年的月份</text>
  <text x="85" y="282" class="hand" font-size="68">一格一格，过去了</text>
  ${calendar}
  <text x="92" y="1403" class="note" font-size="32" fill="${C.muted}">上学 · 看病 · 感冒 · 再接再厉</text>
  <g stroke="${C.accent}" stroke-width="2.3" fill="none" opacity=".75">
    <path d="M929 1158 l26 -23 l28 20 M942 1145 l15 10" stroke-linecap="round"/>
  </g>
</g>
<!-- 03 : the two closed doors -->
<g id="sec3" transform="translate(0 5760)">
  <text x="92" y="172" class="kicker">投了五个月 / 一个面试都没有</text>
  <text x="85" y="294" class="hand" font-size="72">两道门，都关着</text>
  <g filter="url(#rough2)">
    <rect x="134" y="367" width="812" height="748" rx="5" fill="none" stroke="${C.border}" stroke-width="2"/>
    <g id="s3-doorL">
      <rect x="154" y="388" width="344" height="703" rx="4" fill="${C.panel}" stroke="${C.ink}" stroke-width="3"/>
      <rect x="182" y="416" width="286" height="646" rx="2" fill="none" stroke="${C.muted}" stroke-width="1.5"/>
      <circle cx="457" cy="742" r="8" fill="${C.highlight}"/>
      <rect x="252" y="549" width="190" height="86" rx="4" fill="${C.paper}" stroke="${C.ink}" stroke-width="2"/>
      <text x="347" y="609" text-anchor="middle" class="hand" font-size="53">学历</text>
    </g>
    <g id="s3-doorR">
      <rect x="520" y="388" width="344" height="703" rx="4" fill="${C.panel}" stroke="${C.ink}" stroke-width="3"/>
      <rect x="548" y="416" width="286" height="646" rx="2" fill="none" stroke="${C.muted}" stroke-width="1.5"/>
      <circle cx="629" cy="742" r="8" fill="${C.highlight}"/>
      <rect x="641" y="549" width="190" height="86" rx="4" fill="${C.paper}" stroke="${C.ink}" stroke-width="2"/>
      <text x="736" y="609" text-anchor="middle" class="hand" font-size="53">年龄</text>
    </g>
    <path d="M540 395 L540 1078" stroke="${C.ink}" stroke-width="2" opacity=".8"/>
    <rect x="503" y="802" width="75" height="59" rx="6" fill="${C.panel}" stroke="${C.highlight}" stroke-width="4"/>
    <path d="M519 802 a21 21 0 0 1 43 0" fill="none" stroke="${C.highlight}" stroke-width="4"/>
    <circle cx="540" cy="830" r="4" fill="${C.accent}"/>
  </g>
  <g id="s3-me" opacity="0">
    <circle cx="540" cy="1220" r="30" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.5"/>
    <path d="M511 1196 q15 -25 51 -18 M515 1200 q21 -13 35 -6" fill="none" stroke="${C.ink}" stroke-width="2.5"/>
    <path d="M495 1388 C495 1322 510 1278 540 1268 C570 1278 585 1322 585 1388 Z" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.5"/>
    <path d="M552 1311 L620 1289 L633 1359 L566 1390 Z" fill="${C.panel}" stroke="${C.muted}" stroke-width="1.5"/>
    <path d="M572 1310 l43 -12 M574 1327 l42 -12" stroke="${C.muted}" stroke-width="2" opacity=".7"/>
  </g>
  <g id="s3-envelope" opacity="0" transform="translate(0 0)">
    <rect x="5" y="2" width="105" height="68" rx="2" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.2"/>
    <path d="M5 4 L58 42 L110 4" fill="none" stroke="${C.ink}" stroke-width="2"/>
    <rect x="82" y="9" width="19" height="22" fill="${C.accent}" opacity=".82"/>
  </g>
  <g id="s3-stamp" opacity="0"><rect x="636" y="1208" width="270" height="96" rx="4" fill="none" stroke="${C.accent}" stroke-width="5"/><text x="771" y="1276" text-anchor="middle" class="hand" font-size="52" fill="${C.accent}">0 个面试</text></g>
  <text x="91" y="1445" class="note" font-size="28" fill="${C.muted}">五月 · 六月 · 七月 · 八月 · 九月</text>
</g>
<!-- 06 : computer -> paper plane -> seen -->
<g id="sec6ab" transform="translate(0 7680)">
  <g id="s6-a" opacity="0">
    <text x="92" y="169" class="kicker">全在我自己的电脑里</text>
    <text x="85" y="288" class="hand" font-size="63">做出来，是我 200 分的底气</text>
    <g filter="url(#rough2)">
      <rect x="254" y="370" width="572" height="381" rx="10" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.7"/>
      <rect x="274" y="390" width="532" height="341" rx="2" fill="${C.paper}" stroke="${C.muted}" stroke-width="1.4"/>
      <text x="540" y="567" text-anchor="middle" class="hand" font-size="178" fill="${C.accent}">200</text>
      <text x="540" y="639" text-anchor="middle" class="note" font-size="31">分的底气</text>
      <path d="M254 751 L826 751 L877 812 L208 812 Z" fill="${C.panel}" stroke="${C.ink}" stroke-width="2"/>
      <path d="M270 383 l20 -24 M808 383 l-18 -24" stroke="${C.ink}" stroke-width="2" opacity=".5"/>
    </g>
    <g class="note" font-size="27" fill="${C.muted}">
      <text x="90" y="475">人工智能团队</text><path d="M185 466 q42 -12 65 1" fill="none" stroke="${C.border}" stroke-width="1.5"/>
      <text x="90" y="547">知识库</text><path d="M170 538 q58 -8 80 4" fill="none" stroke="${C.border}" stroke-width="1.5"/>
      <text x="90" y="619">知乎 30 篇</text><path d="M198 610 q26 -4 44 4" fill="none" stroke="${C.border}" stroke-width="1.5"/>
      <text x="90" y="691" font-size="25">面试书 138篇</text>
      <text x="990" y="475" text-anchor="end">官网</text><path d="M897 466 q-42 -12 -65 1" fill="none" stroke="${C.border}" stroke-width="1.5"/>
      <text x="990" y="547" text-anchor="end">小程序</text><path d="M913 538 q-58 -8 -80 4" fill="none" stroke="${C.border}" stroke-width="1.5"/>
      <text x="990" y="619" text-anchor="end">股票引擎</text><path d="M885 610 q-26 -4 -44 4" fill="none" stroke="${C.border}" stroke-width="1.5"/>
      <text x="990" y="691" text-anchor="end">100+ 内容</text>
    </g>
    <text x="540" y="908" text-anchor="middle" class="note" font-size="31" fill="${C.accent}">两百分的底气</text>
  </g>
  <g id="s6-b" opacity="0">
    <text x="540" y="400" text-anchor="middle" class="hand" font-size="78">可「让人看见」</text>
    <text x="540" y="528" text-anchor="middle" class="hand" font-size="78" fill="${C.accent}">我今年一次都没有</text>
    <text x="540" y="656" text-anchor="middle" class="hand" font-size="78">认真做过</text>
    <text x="540" y="1010" text-anchor="middle" class="hand" font-size="200" opacity=".16">0</text>
    <text x="540" y="1080" text-anchor="middle" class="note" font-size="31" fill="${C.muted}">外人看见过我干活</text>
  </g>

</g>
<!-- 04 : night road -->
<g id="sec4" transform="translate(0 9600)">
  <rect x="0" y="560" width="1080" height="1030" fill="url(#roadWash)" opacity=".72"/>
  <circle cx="540" cy="750" r="420" fill="url(#washGold)" opacity=".75"/>
  <g filter="url(#rough2)">
    <path d="M472 752 L608 752 L1015 1525 L65 1525 Z" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.6" opacity=".75"/>
    <path d="M473 752 L65 1525 M607 752 L1015 1525" fill="none" stroke="${C.ink}" stroke-width="2.6" stroke-linecap="round"/>
  </g>
  <g>${dashRects}</g>
  <g>${roadside}</g>
  <g id="s4-mirror" opacity="0" filter="url(#rough2)">
    <path d="M378 164 q158 -28 318 0 q9 64 0 133 q-160 28 -318 0 q-9 -64 0 -133 Z" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.6"/>
    <path d="M401 186 q135 -17 271 0 l0 95 q-134 16 -271 0 Z" fill="${C.paper}" stroke="${C.muted}" stroke-width="1.4"/>
    <circle cx="480" cy="232" r="23" fill="none" stroke="${C.ink}" stroke-width="2.4"/>
    <path d="M454 231 q9 -18 25 -17 M480 240 q8 5 16 0" fill="none" stroke="${C.ink}" stroke-width="1.8"/>
    <path d="M441 282 q37 -26 75 0" fill="none" stroke="${C.ink}" stroke-width="2.3"/>
    <circle id="s4-tear" cx="492" cy="225" r="4" fill="${C.accent2}"/>
    <text x="682" y="244" text-anchor="end" class="note" font-size="26" fill="${C.muted}">后座，在哭</text>
  </g>
  <g id="s4-sign" opacity="0" filter="url(#rough2)">
    <rect x="688" y="470" width="244" height="155" rx="4" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.6"/>
    <text x="810" y="540" text-anchor="middle" class="hand" font-size="45" fill="${C.accent}">抬头看路</text>
    <text x="810" y="584" text-anchor="middle" class="note" font-size="25" fill="${C.muted}">这条路通到哪</text>
    <path d="M810 625 L810 700" fill="none" stroke="${C.ink}" stroke-width="2.5"/>
  </g>
  <g id="s4-wheel" filter="url(#rough2)">
    <path d="M270 1540 C270 1322 362 1250 540 1242 C718 1250 810 1322 810 1540" fill="none" stroke="${C.ink}" stroke-width="10" stroke-linecap="round" opacity=".8"/>
    <path d="M310 1527 C310 1342 385 1277 540 1270 C695 1277 770 1342 770 1527" fill="none" stroke="${C.muted}" stroke-width="2" opacity=".6"/>
    <path d="M302 1428 Q540 1340 778 1432" fill="none" stroke="${C.ink}" stroke-width="2" opacity=".55"/>
  </g>
  <text x="82" y="649" class="note" font-size="27" fill="${C.accent2}">夜路 / 一直在赶路</text>
</g>
<!-- 05 : family table -->
<g id="sec5" transform="translate(0 11520)">
  <text x="92" y="171" class="kicker">2026 · 家人</text>
  <text x="85" y="284" class="hand" font-size="72">这一年，家里的老人都好</text>
  <g filter="url(#rough2)">
    <circle cx="540" cy="780" r="290" fill="${C.panel}" stroke="${C.ink}" stroke-width="2.6"/>
    <circle cx="540" cy="780" r="250" fill="none" stroke="${C.border}" stroke-width="1.2" stroke-dasharray="3 8"/>
    <circle cx="540" cy="780" r="94" fill="${C.paper2}" stroke="${C.accent}" stroke-width="2.2"/>
    <path d="M498 756 q42 -18 84 0 M497 798 q43 20 88 0" fill="none" stroke="${C.highlight}" stroke-width="2"/>
    ${steam}
    ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${540 + Math.cos(i * Math.PI / 3 + .3) * 202}" cy="${780 + Math.sin(i * Math.PI / 3 + .3) * 202}" r="27" fill="${C.panel}" stroke="${C.muted}" stroke-width="1.4"/>`).join('')}
  </g>
  ${[
    [540, 395, '我爸我妈', C.accent, 0],
    [920, 713, '岳父岳母', C.accent2, 1],
    [540, 1190, '姥姥 · 做饭', C.highlight, 2],
    [138, 713, '姑姑', C.accent2, 3],
  ].map(([x, y, label, col, i]) => `<g class="family-member" opacity="0">
    <circle cx="${x}" cy="${y - 55}" r="31" fill="${C.paper}" stroke="${C.ink}" stroke-width="2.4"/>
    <circle cx="${x - 10}" cy="${y - 58}" r="2.2" fill="${C.ink}"/><circle cx="${x + 10}" cy="${y - 58}" r="2.2" fill="${C.ink}"/>
    <path d="M${x - 12} ${y - 45} q12 9 24 0" fill="none" stroke="${C.ink}" stroke-width="2"/>
    <path d="M${x - 38} ${y - 8} q38 -29 76 0" fill="none" stroke="${C.ink}" stroke-width="2.3"/>
    <rect x="${x - 80}" y="${y + 19}" width="160" height="62" rx="31" fill="${C.panel}" stroke="${col}" stroke-width="1.6"/>
    <text x="${x}" y="${y + 60}" text-anchor="middle" class="note" font-size="27">${label}</text>
  </g>`).join('')}
  <text id="s5-thanks" x="540" y="1382" text-anchor="middle" class="hand" font-size="58" fill="${C.accent}" opacity="0">辛苦他们了</text>
  <text x="540" y="1450" text-anchor="middle" class="note" font-size="26" fill="${C.muted}">家里的饭，都是姥姥在做</text>
  <text x="540" y="1505" text-anchor="middle" class="note" font-size="24" fill="${C.accent2}">姥爷也经常从老家来北京，帮助姥姥带孩子。</text>
</g>
<g id="sec6cd" transform="translate(0 13440)">
  <g id="s6-c" opacity="0">
    <text x="92" y="189" class="kicker">写下去 / 07</text>
    <text x="85" y="303" class="hand" font-size="67">推到陌生人面前</text>
    <path id="s6-flight" d="M180 1152 C340 1040 420 830 640 748 C760 704 840 755 900 812" fill="none" stroke="${C.accent}" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 11"/>
    <g id="s6-plane" opacity="0">${wing}</g>
    <g filter="url(#rough2)">${strangers}</g>
    <text id="s6-echo" x="92" y="1290" class="hand" font-size="44" fill="${C.accent}">一周做一次，让它真的被看见。</text>
  </g>
  <g id="s6-d" opacity="0">
    <circle cx="540" cy="665" r="430" fill="url(#sunwash)"/>
    <g filter="url(#rough2)" fill="none" stroke="${C.highlight}" stroke-width="2.2" opacity=".75">
      <circle cx="540" cy="665" r="328" stroke-dasharray="2 12"/>
      <path d="M145 889 q63 -23 118 0 M820 890 q74 -24 123 2" stroke-linecap="round"/>
    </g>
    <text x="540" y="584" text-anchor="middle" class="hand" font-size="84">做得好，是本事</text>
    <text x="540" y="726" text-anchor="middle" class="hand" font-size="84" fill="${C.accent}">让人看见，也是一种本事</text>
    <path d="M291 786 q250 28 500 -1" fill="none" stroke="${C.highlight}" stroke-width="2.4" stroke-linecap="round"/>
    <text x="540" y="945" text-anchor="middle" class="note" font-size="30" fill="${C.muted}">四十岁，我才学这一句</text>
    <text x="540" y="1086" text-anchor="middle" class="hand" font-size="48" fill="${C.accent}">一周做一次</text>
    <g opacity=".7">${Array.from({ length: 12 }, (_, i) => `<circle cx="${90 + i * 82}" cy="${1210 + (i % 3) * 38}" r="${2 + (i % 3) * .6}" fill="${i % 2 ? C.highlight : C.accent2}"/>`).join('')}</g>
  </g>
</g>
</g>
<g id="overlay" pointer-events="none">
  <text x="122" y="97" class="note" font-size="27" font-weight="600">不上班的产品经理</text>
  <path d="M78 77 l10 -15 l8 15 l15 2 l-11 10 l3 17 l-15 -9 l-15 9 l3 -17 l-11 -10 Z" fill="${C.accent}" opacity=".85"/>
  <text x="1000" y="96" text-anchor="end" class="note" font-size="25" fill="${C.muted}">2026 · 手记</text>
  <g id="caption" opacity="0">
    <rect x="41" y="1566" width="998" height="249" rx="6" fill="${C.paper}" opacity=".96"/>
    <path d="M43 1570 C282 1560 690 1578 1039 1564" fill="none" stroke="${C.border}" stroke-width="1.5"/>
    <text id="cap-a" x="80" y="1661" class="hand" font-size="47"></text>
    <text id="cap-b" x="80" y="1750" class="note" font-size="36" fill="${C.muted}"></text>
  </g>
  <path d="M60 1888 C285 1882 620 1894 1020 1886" fill="none" stroke="${C.border}" stroke-width="1.5" stroke-dasharray="2 7" stroke-linecap="round"/>
  <circle id="progressDot" cx="60" cy="1888" r="5.5" fill="${C.accent}"/>
  <text x="1000" y="1914" text-anchor="end" class="note" font-size="17" fill="${C.muted}">一页一页，过完这一年</text>
</g>
<script type="text/ecmascript"><![CDATA[${script}]]></script>
</svg>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, svg);
console.log('SVG', OUT, (svg.length / 1024).toFixed(1), 'KB');
