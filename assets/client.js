window.__ModuleLoader__.load({
  id: '@local/dsh-video-workbench',
  factory(require) {
    const React = require('react');
    const { useState, useEffect, useRef, useCallback } = React;
    const h = React.createElement;
    const API = '/api/video-workbench';

    const cx = (...args) => args.filter(Boolean).join(' ');
    const mediaUrl = (p, download) => `${API}/media?path=${encodeURIComponent(p || '')}${download ? '&download=1' : ''}`;
    const formatSize = (bytes) => {
      const n = Number(bytes) || 0;
      if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
      if (n > 1024) return `${Math.round(n / 1024)} KB`;
      return `${n} B`;
    };
    const formatDate = (iso) => {
      try { return new Date(iso).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); }
      catch { return ''; }
    };
    const clock = (seconds) => {
      const n = Math.max(0, Math.round(Number(seconds) || 0));
      return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    };
    const statusText = { queued: '排队中', running: '生成中', needs_review: '待确认终稿', done: '已完成', error: '生成失败' };

    async function api(path, options = {}) {
      const response = await fetch(API + path, {
        method: options.method || 'GET',
        headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
      let payload = null;
      try { payload = await response.json(); } catch {}
      if (!response.ok) throw new Error(payload && payload.error ? payload.error : `请求失败（${response.status}）`);
      return payload;
    }

    const CSS = `
.vw-root {
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  line-height: 1.55;
}
.vw-root * { box-sizing: border-box; }
.vw-root :where(button, input, textarea) { font: inherit; }
.vw-root :where(button) { color: inherit; }
.vw-inner { width: 100%; max-width: 1280px; margin: 0 auto; padding: 28px 32px 48px; }
.vw-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; padding-top: 6px; }
.vw-eyebrow { color: var(--dsw-alias-brand-primary); font-size: 10px; font-weight: 750; letter-spacing: .15em; text-transform: uppercase; }
.vw-head h1 { margin: 9px 0 8px; font-size: clamp(28px, 3.2vw, 38px); line-height: 1.12; font-weight: 760; letter-spacing: -.045em; }
.vw-head p { margin: 0; max-width: 680px; color: var(--dsw-alias-label-secondary); font-size: 14px; }
.vw-status-row { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 7px; padding-top: 16px; max-width: 420px; }
.vw-stat { display: inline-flex; align-items: center; gap: 6px; padding: 5px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.2; white-space: nowrap; }
.vw-dot { display: block; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.vw-dot-ok { background: var(--dsw-alias-state-success-primary); }
.vw-dot-busy { background: var(--dsw-alias-brand-primary); }
.vw-dot-err { background: var(--dsw-alias-state-error-primary); }
.vw-notice { margin: 15px 0 -2px; padding: 10px 14px; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); font-size: 13px; }
.vw-notice-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 38%, transparent); }
.vw-notice-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); color: var(--dsw-alias-state-error-primary); }
.vw-notice-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); }
.vw-notice-close { border: 0; background: transparent; padding: 0 3px; color: inherit; cursor: pointer; font-size: 18px; line-height: 1.1; opacity: .65; }
.vw-tabs { display: flex; gap: 3px; margin: 24px 0 22px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.vw-tab { position: relative; border: 0; border-radius: 9px 9px 0 0; padding: 9px 14px 11px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 13px; cursor: pointer; }
.vw-tab:hover { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.vw-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); font-weight: 650; }
.vw-tab[aria-selected="true"]::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: -1px; height: 2px; border-radius: 2px; background: var(--dsw-alias-brand-primary); }
.vw-panel { border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); padding: 20px; }
.vw-create-grid { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 20px; align-items: start; }
.vw-form-panel { padding: 24px; }
.vw-section-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 17px; }
.vw-section-title-row h2 { margin: 7px 0 0; font-size: 22px; line-height: 1.25; letter-spacing: -.025em; }
.vw-model-hint { margin-top: 2px; padding: 4px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); font-size: 10px; white-space: nowrap; }
.vw-segment { display: inline-flex; padding: 3px; gap: 3px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }
.vw-seg { border: 0; padding: 6px 12px; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12px; cursor: pointer; }
.vw-seg.is-on { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-weight: 650; box-shadow: 0 1px 3px color-mix(in srgb, CanvasText 8%, transparent); }
.vw-mode-hint { margin: 10px 0 8px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-textarea, .vw-input { width: 100%; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; padding: 10px 12px; outline: none; font-size: 13px; line-height: 1.65; transition: border-color .15s, box-shadow .15s; }
.vw-textarea:focus, .vw-input:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.vw-textarea { resize: vertical; }
.vw-main-textarea { min-height: 200px; font-size: 14px; line-height: 1.8; }
.vw-under-text { display: flex; justify-content: space-between; gap: 12px; margin: 7px 1px 15px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-label { display: block; margin-bottom: 6px; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 600; }
.vw-label-gap { margin-top: 16px; }
.vw-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: end; margin-bottom: 21px; }
.vw-duration-row { display: flex; gap: 5px; flex-wrap: wrap; }
.vw-duration { border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); border-radius: 8px; padding: 6px 9px; font-size: 11px; cursor: pointer; }
.vw-duration.is-on { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1)); }
.vw-duration.is-disabled { opacity: .4; cursor: default; }
.vw-duration-current { display: inline-flex; align-items: center; min-height: 32px; padding: 6px 10px; border: 1px dashed var(--dsw-alias-border-l1); border-radius: 8px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.vw-block-hint { margin-bottom: 2px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.55; }
.vw-choice-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 10px; }
.vw-choice-head-gap { margin-top: 24px; }
.vw-choice-head h3 { margin: 0; font-size: 14px; line-height: 1.4; }
.vw-choice-head p { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.vw-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; padding: 7px 12px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.2; text-decoration: none; cursor: pointer; transition: background .15s, border-color .15s, transform .15s; }
.vw-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.vw-btn:active:not(:disabled) { transform: translateY(1px); }
.vw-btn:disabled { cursor: not-allowed; opacity: .45; }
.vw-btn-primary { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); font-weight: 650; }
.vw-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, white); border-color: var(--dsw-alias-brand-primary); }
.vw-btn-link { border-color: transparent; background: transparent; color: var(--dsw-alias-brand-primary); }
.vw-btn-link:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border-color: transparent; }
.vw-btn-small { min-height: 28px; padding: 5px 9px; font-size: 11px; border-radius: 7px; }
.vw-btn-tiny { min-height: 24px; padding: 3px 6px; font-size: 11px; border-radius: 6px; }
.vw-icon-btn { width: 30px; height: 30px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 21px; line-height: 1; }
.vw-icon-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.vw-spinner { display: inline-block; flex: 0 0 auto; border: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); border-top-color: var(--dsw-alias-brand-primary); border-radius: 50%; animation: vw-spin .8s linear infinite; }
@keyframes vw-spin { to { transform: rotate(360deg); } }
.vw-theme-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 11px; padding: 2px 2px 9px; }
.vw-theme-card { position: relative; flex: 0 0 auto; padding: 0; overflow: hidden; text-align: left; border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); cursor: pointer; color: inherit; transition: border-color .15s, box-shadow .15s, transform .15s; }
.vw-theme-card:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1)); transform: translateY(-1px); }
.vw-theme-card.is-selected { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.vw-theme-shot { position: relative; aspect-ratio: 9 / 16; overflow: hidden; background: #dfe8fa; }
.vw-theme-shot img { display: block; width: 100%; height: 100%; object-fit: cover; }
.vw-theme-badge { position: absolute; left: 8px; top: 8px; padding: 3px 7px; border-radius: 999px; background: rgba(4, 10, 22, .66); color: #fff; font-size: 10px; line-height: 1.2; }
.vw-theme-check { position: absolute; right: 8px; top: 8px; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); font-size: 14px; font-weight: 800; box-shadow: 0 2px 8px rgba(0, 0, 0, .25); }
.vw-theme-card-copy { padding: 10px 11px 12px; }
.vw-theme-card-name { font-size: 12px; font-weight: 650; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.vw-theme-card-tagline { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.45; min-height: 30px; }
.vw-voice-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
.vw-voice-card { display: flex; flex-direction: column; gap: 9px; min-width: 0; padding: 13px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); }
.vw-voice-card.is-selected { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.vw-voice-head { display: flex; gap: 10px; align-items: center; min-width: 0; }
.vw-voice-monogram { width: 34px; height: 34px; flex: 0 0 auto; display: flex; align-items: center; justify-content: center; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-brand-primary); font-weight: 750; font-size: 12px; }
.vw-voice-name-wrap { min-width: 0; }
.vw-voice-name { font-size: 12.5px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vw-voice-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.vw-mini-tag { padding: 1px 5px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.45; }
.vw-mini-tag-soft { opacity: .78; }
.vw-voice-desc { flex: 1; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.55; }
.vw-voice-warn { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); border-radius: 6px; padding: 3px 6px; font-size: 10.5px; line-height: 1.45; }
.vw-voice-actions { display: flex; align-items: center; gap: 6px; margin-top: auto; }
.vw-choice-head + .vw-voice-grid { margin-bottom: 2px; }
.vw-submit-row { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--dsw-alias-border-l1); }
.vw-submit { min-height: 40px; padding: 9px 21px; font-size: 13px; }
.vw-submit-note { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-create-side { display: flex; flex-direction: column; gap: 14px; }
.vw-side-card { padding: 19px; }
.vw-side-card h2 { margin: 8px 0 9px; font-size: 22px; line-height: 1.25; letter-spacing: -.025em; }
.vw-side-lead { margin: 0 0 16px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-check-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 9px; font-size: 12px; }
.vw-check-list li { display: flex; align-items: flex-start; gap: 8px; color: var(--dsw-alias-label-primary); }
.vw-tick { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; flex: 0 0 auto; margin-top: 1px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); font-size: 10px; font-weight: 750; }
.vw-side-card-accent { background: linear-gradient(140deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1)); }
.vw-flow-list { counter-reset: vwflow; list-style: none; padding: 0; margin: 14px 0; display: flex; flex-direction: column; gap: 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-flow-list li { counter-increment: vwflow; display: flex; align-items: baseline; gap: 8px; }
.vw-flow-list li::before { content: counter(vwflow, decimal-leading-zero); color: var(--dsw-alias-brand-primary); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
.vw-side-footnote { padding-top: 11px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-page-section-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; margin: 2px 0 20px; }
.vw-page-section-head h2 { margin: 8px 0 7px; font-size: 25px; line-height: 1.2; letter-spacing: -.03em; }
.vw-page-section-head p { margin: 0; max-width: 700px; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.vw-theme-library { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.vw-theme-library-card { overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); }
.vw-theme-library-previews { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; height: 240px; overflow: hidden; background: var(--dsw-alias-bg-base); }
.vw-theme-library-previews img { width: 100%; height: 100%; object-fit: cover; display: block; }
.vw-theme-placeholder { display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-theme-library-body { padding: 17px 18px 18px; }
.vw-theme-library-topline { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.vw-badge { display: inline-block; padding: 3px 7px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); font-size: 10px; font-weight: 650; }
.vw-theme-library-mode { color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-theme-library-body h3 { margin: 10px 0 3px; font-size: 19px; line-height: 1.3; }
.vw-theme-library-tagline { margin: 0; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 560; }
.vw-theme-library-desc { margin: 9px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.65; }
.vw-style-notes { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 11px; }
.vw-style-notes span { padding: 3px 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-theme-library-actions { display: flex; justify-content: flex-end; margin-top: 15px; }
.vw-subsection-head { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; margin-bottom: 11px; }
.vw-subsection-head h3 { margin: 0; font-size: 14px; }
.vw-subsection-head span { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-subsection-gap { margin-top: 25px; }
.vw-empty { display: flex; flex-direction: column; align-items: flex-start; gap: 7px; padding: 30px 24px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 15px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-empty p { margin: 0 0 8px; max-width: 560px; }
.vw-empty-title { color: var(--dsw-alias-label-primary); font-size: 19px; font-weight: 650; }
.vw-empty-small { padding: 13px; font-size: 12px; }
.vw-empty-large { align-items: center; text-align: center; padding: 66px 24px; }
.vw-empty-large h2 { margin: 6px 0 0; color: var(--dsw-alias-label-primary); font-size: 26px; }
.vw-empty-large .vw-btn { margin-top: 12px; }
.vw-project-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(255px, 1fr)); gap: 13px; }
.vw-project-card { display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding: 15px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); color: inherit; text-align: left; cursor: pointer; transition: border-color .15s, transform .15s; }
.vw-project-card:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1)); transform: translateY(-1px); }
.vw-project-card-top { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.vw-project-time { color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-status { display: inline-flex; align-items: center; padding: 2px 7px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; font-size: 10px; line-height: 1.5; white-space: nowrap; }
.vw-status-done { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 44%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent); }
.vw-status-running, .vw-status-queued { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); }
.vw-status-error { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); }
.vw-project-card h3 { margin: 1px 0 0; font-size: 15px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-weight: 650; }
.vw-project-meta { color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vw-project-progress { margin-top: 2px; display: flex; flex-direction: column; gap: 4px; color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-progress-track { height: 4px; overflow: hidden; border-radius: 999px; background: var(--dsw-alias-border-l1); }
.vw-progress-track i { display: block; height: 100%; background: var(--dsw-alias-brand-primary); border-radius: inherit; }
.vw-project-error { color: var(--dsw-alias-state-error-primary); font-size: 11px; line-height: 1.45; }
.vw-project-card-foot { display: flex; justify-content: space-between; gap: 10px; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-detail-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 4px; }
.vw-detail-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; margin: 16px 0 21px; }
.vw-detail-title-row h1 { margin: 7px 0 8px; font-size: 28px; line-height: 1.25; letter-spacing: -.035em; font-weight: 720; }
.vw-detail-meta { display: flex; flex-wrap: wrap; gap: 5px 13px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-detail-downloads { display: flex; flex-wrap: wrap; gap: 7px; }
.vw-progress-panel { margin-top: 6px; }
.vw-progress-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
.vw-progress-head h2 { margin: 7px 0 3px; font-size: 23px; }
.vw-progress-head p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-progress-number { color: var(--dsw-alias-brand-primary); font-size: 34px; font-weight: 760; letter-spacing: -.04em; line-height: 1; }
.vw-progress-big { height: 7px; margin: 20px 0 18px; overflow: hidden; border-radius: 999px; background: var(--dsw-alias-border-l1); }
.vw-progress-big i { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width .5s ease; }
.vw-step-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px 12px; }
.vw-step { display: flex; align-items: center; gap: 7px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-step-mark { width: 15px; height: 15px; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; border: 1px solid var(--dsw-alias-border-l2); font-size: 9px; line-height: 1; }
.vw-step-done { color: var(--dsw-alias-label-primary); }
.vw-step-done .vw-step-mark { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); color: var(--dsw-alias-state-success-primary); }
.vw-step-running { color: var(--dsw-alias-label-primary); font-weight: 600; }
.vw-step-running .vw-step-mark { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); animation: vw-pulse 1.1s ease-in-out infinite; }
.vw-step-error .vw-step-mark { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
@keyframes vw-pulse { 50% { opacity: .35; } }
.vw-logs { margin-top: 16px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.vw-logs summary, .vw-script-details summary { cursor: pointer; user-select: none; }
.vw-logs pre, .vw-script-details pre { white-space: pre-wrap; word-break: break-word; max-height: 240px; overflow: auto; padding: 10px 12px; border-radius: 9px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font: 11px/1.65 ui-monospace, SFMono-Regular, Menlo, monospace; }
.vw-error-panel { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, var(--dsw-alias-border-l1)); }
.vw-error-panel h2 { margin: 7px 0 7px; font-size: 21px; }
.vw-error-panel p { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; white-space: pre-wrap; }
.vw-error-actions { display: flex; gap: 8px; margin-top: 16px; }
.vw-logs { margin-top: 17px; }
.vw-film-hero { display: grid; grid-template-columns: 272px minmax(0, 1fr); gap: 28px; align-items: center; padding: 19px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 18px; background: linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 48%); }
.vw-film-stage { display: flex; justify-content: center; min-width: 0; }
.vw-film-video { display: block; width: 260px; max-width: 100%; aspect-ratio: 9 / 16; border-radius: 13px; background: #050912; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, .25); }
.vw-film-copy { min-width: 0; }
.vw-film-copy h2 { margin: 7px 0 6px; font-size: clamp(22px, 2.5vw, 30px); line-height: 1.25; letter-spacing: -.035em; }
.vw-film-copy p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-music-credit { display: flex; flex-direction: column; gap: 2px; margin: 16px 0 17px; padding: 9px 11px; border-left: 2px solid var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); color: var(--dsw-alias-label-secondary); font-size: 10.5px; }
.vw-music-credit strong { color: var(--dsw-alias-label-primary); font-weight: 550; font-size: 11px; line-height: 1.55; }
.vw-film-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 9px 14px; padding: 14px 0; border-top: 1px solid var(--dsw-alias-border-l1); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.vw-film-facts div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.vw-film-facts span { color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-film-facts strong { font-size: 11.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vw-film-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 16px; }
.vw-deliverables-head { display: flex; align-items: end; justify-content: space-between; gap: 15px; margin: 26px 0 12px; }
.vw-deliverables-head h2 { margin: 5px 0 3px; font-size: 22px; letter-spacing: -.025em; }
.vw-deliverables-head p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-count-badge { padding: 4px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); font-size: 10px; white-space: nowrap; }
.vw-output-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 11px; }
.vw-output-card { display: flex; flex-direction: column; min-width: 0; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); }
.vw-output-preview { position: relative; display: flex; align-items: center; justify-content: center; width: 100%; aspect-ratio: 4 / 3; padding: 0; border: 0; outline-offset: -1px; background: var(--dsw-alias-bg-base); cursor: pointer; overflow: hidden; }
.vw-output-preview:hover img { transform: scale(1.025); }
.vw-output-preview img { display: block; width: 100%; height: 100%; object-fit: contain; transition: transform .2s ease; }
.vw-output-icon { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; width: 100%; height: 100%; padding: 18px 17px; background: linear-gradient(140deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, var(--dsw-alias-bg-base)), var(--dsw-alias-bg-base)); color: var(--dsw-alias-brand-primary); }
.vw-output-icon span { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 24px; line-height: 1.1; font-weight: 700; }
.vw-output-icon small { color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-output-icon-audio span { font-size: 19px; letter-spacing: .06em; }
.vw-output-play { position: absolute; display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; padding-left: 3px; border-radius: 50%; background: rgba(5, 12, 26, .68); color: #fff; font-size: 14px; pointer-events: none; }
.vw-output-kind { position: absolute; left: 8px; top: 8px; padding: 2px 6px; border-radius: 5px; background: rgba(5, 12, 26, .62); color: #fff; font-size: 9px; line-height: 1.5; }
.vw-output-info { padding: 10px 11px 4px; }
.vw-output-title { font-size: 11.5px; font-weight: 600; line-height: 1.45; }
.vw-output-meta { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-output-actions { display: flex; align-items: center; justify-content: space-between; padding: 2px 6px 5px; }
.vw-project-lower { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 13px; margin-top: 15px; }
.vw-storyboard-panel, .vw-log-panel { padding: 17px 18px; }
.vw-storyboard-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0; }
.vw-storyboard-list li { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 9px; align-items: baseline; padding: 7px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 11px; }
.vw-storyboard-list li:last-child { border-bottom: 0; }
.vw-storyboard-time { color: var(--dsw-alias-brand-primary); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
.vw-storyboard-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.vw-storyboard-meta { color: var(--dsw-alias-label-secondary); font-size: 10px; white-space: nowrap; }
.vw-script-details { margin-top: 12px; }
.vw-qa-line { margin: 7px 0; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-qa-line strong { color: var(--dsw-alias-label-primary); }
.vw-footer { display: flex; justify-content: space-between; gap: 12px; margin-top: 28px; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 10px; }
.vw-boot { min-height: 55vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.vw-loading-block { min-height: 35vh; display: flex; align-items: center; justify-content: center; gap: 9px; color: var(--dsw-alias-label-secondary); }
.vw-modal-bg { position: fixed; inset: 0; z-index: 9000; background: rgba(0, 0, 0, .55); }
.vw-modal { position: fixed; left: 50%; top: 50%; z-index: 9001; display: flex; flex-direction: column; width: min(92vw, 690px); max-height: 91vh; transform: translate(-50%, -50%); overflow: hidden; border: 1px solid var(--dsw-alias-border-l2); border-radius: 16px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 26px 90px rgba(0, 0, 0, .35); }
.vw-modal-wide { width: min(93vw, 880px); }
.vw-modal-xl { width: min(95vw, 1050px); }
.vw-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 22px 15px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.vw-modal-title { font-size: 19px; font-weight: 680; line-height: 1.35; letter-spacing: -.02em; }
.vw-modal-sub { margin-top: 4px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.vw-modal-body { padding: 19px 22px; overflow: auto; min-height: 0; }
.vw-modal-foot { padding: 12px 22px 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.vw-modal-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 7px; margin-top: 17px; }
.vw-modal-foot .vw-modal-actions { margin-top: 0; }
.vw-form textarea, .vw-form input { display: block; }
.vw-example-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.vw-example { border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.5; padding: 5px 7px; text-align: left; cursor: pointer; max-width: 100%; }
.vw-example:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }
.vw-busy-note { display: flex; align-items: center; gap: 8px; margin-top: 14px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.vw-upload-box { display: block; background: var(--dsw-alias-bg-layer-1); border: 1px dashed var(--dsw-alias-border-l2); border-radius: 12px; cursor: pointer; }
.vw-upload-box:hover { border-color: var(--dsw-alias-brand-primary); }
.vw-upload-label { display: flex; align-items: center; gap: 12px; padding: 15px; cursor: pointer; }
.vw-upload-icon { display: flex; align-items: center; justify-content: center; width: 38px; height: 38px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-brand-primary); font-size: 24px; line-height: 1; }
.vw-upload-label strong { display: block; font-size: 12px; font-weight: 600; }
.vw-upload-label span { display: block; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; }
.vw-file-input { display: none; }
.vw-check { display: flex; align-items: flex-start; gap: 7px; margin-top: 14px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; cursor: pointer; }
.vw-check input { margin-top: 4px; }
.vw-error-box { margin: 12px 0 0; padding: 9px 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, transparent); border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 12px; white-space: pre-wrap; line-height: 1.55; }
.vw-preview-note { margin-bottom: 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.vw-preview-video { display: block; width: min(100%, 310px); max-height: 69vh; aspect-ratio: 9 / 16; margin: 0 auto; border-radius: 12px; background: #050912; }
.vw-preview-image { display: block; width: auto; max-width: 100%; height: auto; max-height: 70vh; margin: 0 auto; border-radius: 11px; object-fit: contain; }
.vw-text-preview { margin: 0; max-height: 64vh; overflow: auto; white-space: pre-wrap; word-break: break-word; padding: 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: 12px/1.8 ui-monospace, SFMono-Regular, Menlo, "PingFang SC", monospace; }
.vw-audio-preview { display: flex; flex-direction: column; gap: 11px; padding: 20px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-base); }
.vw-audio-preview audio { width: 100%; }
.vw-status, .vw-project-time, .vw-project-card-foot, .vw-output-meta { font-size: 11px; }
.vw-mini-tag, .vw-output-kind { font-size: 10px; }
.vw-under-text, .vw-label, .vw-project-meta, .vw-voice-desc { font-size: 12px; }
.vw-btn-small { font-size: 12px; }
.vw-btn-tiny { font-size: 11.5px; }
@media (max-width: 1040px) {
  .vw-create-grid { grid-template-columns: 1fr; }
  .vw-create-side { display: grid; grid-template-columns: 1fr 1fr; }
  .vw-theme-library { grid-template-columns: 1fr; }
}
@media (max-width: 780px) {
  .vw-inner { padding: 20px 16px 35px; }
  .vw-head, .vw-page-section-head, .vw-detail-title-row { flex-direction: column; }
  .vw-status-row { justify-content: flex-start; padding-top: 0; }
  .vw-two-col, .vw-create-side, .vw-project-lower { grid-template-columns: 1fr; }
  .vw-step-grid { grid-template-columns: 1fr 1fr; }
  .vw-film-hero { grid-template-columns: 1fr; justify-items: center; }
  .vw-film-copy { width: 100%; }
  .vw-modal-head, .vw-modal-body, .vw-modal-foot { padding-left: 16px; padding-right: 16px; }
  .vw-footer { flex-direction: column; }
}
@media (prefers-reduced-motion: reduce) {
  .vw-spinner { animation-duration: 1.8s; }
  .vw-step-running .vw-step-mark { animation: none; }
}
`;

    function Spinner({ size = 16 }) {
      return h('span', { className: 'vw-spinner', style: { width: size, height: size }, 'aria-hidden': 'true' });
    }

    function Modal({ title, subtitle, onClose, children, size, footer, locked }) {
      useEffect(() => {
        const onKeyDown = (event) => { if (event.key === 'Escape' && !locked) onClose(); };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, [onClose, locked]);
      return h(React.Fragment, null,
        h('div', { className: 'vw-modal-bg', onMouseDown: (event) => { if (event.target === event.currentTarget && !locked) onClose(); } }),
        h('div', { className: cx('vw-modal', size === 'wide' && 'vw-modal-wide', size === 'xl' && 'vw-modal-xl'), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('div', { className: 'vw-modal-head' },
            h('div', null,
              h('div', { className: 'vw-modal-title' }, title),
              subtitle ? h('div', { className: 'vw-modal-sub' }, subtitle) : null),
            h('button', { type: 'button', className: 'vw-icon-btn', 'aria-label': '关闭', disabled: locked, onClick: onClose }, '×')),
          h('div', { className: 'vw-modal-body' }, children),
          footer ? h('div', { className: 'vw-modal-foot' }, footer) : null));
    }

    function ErrorBox({ children }) {
      if (!children) return null;
      return h('div', { className: 'vw-error-box', role: 'alert' }, children);
    }

    function ThemePicker({ themes, themeId, onSelect }) {
      return h('div', { className: 'vw-theme-row', role: 'radiogroup', 'aria-label': '视觉主题' },
        themes.map((theme) => {
          const selected = theme.id === themeId;
          const preview = theme.previewPaths && theme.previewPaths[0];
          const palette = theme.palette || {};
          return h('button', {
            key: theme.id, type: 'button', role: 'radio', 'aria-checked': selected,
            className: cx('vw-theme-card', selected && 'is-selected'), onClick: () => onSelect(theme.id),
          },
            h('div', { className: 'vw-theme-shot', style: preview ? undefined : { background: `linear-gradient(135deg, ${palette.bg || '#edf3ff'}, ${palette.bg2 || '#dfeaff'})` } },
              preview ? h('img', { src: mediaUrl(preview), alt: '' }) : null,
              h('span', { className: 'vw-theme-badge' }, theme.builtin ? '内置' : 'AI 生成'),
              selected ? h('span', { className: 'vw-theme-check', 'aria-hidden': 'true' }, '✓') : null),
            h('div', { className: 'vw-theme-card-copy' },
              h('div', { className: 'vw-theme-card-name' }, theme.name),
              h('div', { className: 'vw-theme-card-tagline' }, theme.tagline || theme.description || '')));
        }));
    }

    function VoiceCard({ voice, selected, onSelect, playing, onPreview }) {
      return h('div', { className: cx('vw-voice-card', selected && 'is-selected') },
        h('div', { className: 'vw-voice-head' },
          h('div', { className: 'vw-voice-monogram', 'aria-hidden': 'true' }, voice.gender === '女' ? '女' : voice.gender === '男' ? '男' : '声'),
          h('div', { className: 'vw-voice-name-wrap' },
            h('div', { className: 'vw-voice-name' }, voice.name),
            h('div', { className: 'vw-voice-tags' },
              h('span', { className: 'vw-mini-tag' }, voice.gender === '自定义' ? '我的声音' : voice.gender),
              voice.usage ? h('span', { className: 'vw-mini-tag vw-mini-tag-soft' }, voice.usage) : null,
              voice.accent ? h('span', { className: 'vw-mini-tag vw-mini-tag-soft' }, voice.accent) : null))),
        h('div', { className: 'vw-voice-desc' }, voice.description || '可直接用于口播配音。'),
        voice.previewIsReference ? h('div', { className: 'vw-voice-warn' }, '克隆试听暂不可用，点「试听原声」可听上传的参考录音。') : null,
        h('div', { className: 'vw-voice-actions' },
          h('button', {
            type: 'button', className: 'vw-btn vw-btn-small', disabled: !voice.previewPath,
            onClick: () => onPreview(voice), title: voice.previewPath ? '试听音色' : '暂无可试听预览',
          }, playing ? '■ 停止' : voice.previewIsReference ? '▶ 试听原声' : '▶ 试听'),
          onSelect ? h('button', {
            type: 'button', className: cx('vw-btn vw-btn-small', selected && 'vw-btn-primary'), onClick: () => onSelect(voice.id),
          }, selected ? '已选用' : '选用') : null));
    }

    function VoiceGrid({ voices, voiceId, onSelect, playingVoiceId, onPreview }) {
      if (!voices || !voices.length) return h('div', { className: 'vw-empty vw-empty-small' }, '还没有声音。');
      return h('div', { className: 'vw-voice-grid' },
        voices.map((voice) => h(VoiceCard, {
          key: voice.id, voice, selected: voice.id === voiceId, onSelect,
          playing: playingVoiceId === voice.id, onPreview,
        })));
    }

    function ThemeCreateModal({ onClose, onCreated }) {
      const [description, setDescription] = useState('');
      const [name, setName] = useState('');
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const examples = [
        '深墨绿底、银色细线、实验室仪器感，沉静理性，标题像报告但要有海报冲击力',
        '奶油白纸感的高级杂志，黑色衬线大字，红色批注，留白很多',
        '冰蓝透明玻璃、数据流网格、冷光边缘，像一间未来的产品实验室',
      ];
      async function submit(event) {
        event.preventDefault();
        if (description.trim().length < 6) { setError('请先描述你想要的视觉风格。'); return; }
        setBusy(true); setError('');
        try {
          const result = await api('/themes', { method: 'POST', body: { description: description.trim(), name: name.trim() } });
          onCreated(result.theme);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
      }
      return h(Modal, {
        title: '用描述生成视觉主题', size: 'wide', onClose, locked: busy,
        subtitle: '生成的不只是配色，而是一套会用于标题、卡片、步骤、字幕和封面的视觉规则。',
      },
        h('form', { onSubmit: submit, className: 'vw-form' },
          h('label', { className: 'vw-label' }, '你想要的视觉气质'),
          h('textarea', {
            className: 'vw-textarea', rows: 5, value: description, disabled: busy,
            placeholder: '比如：深绿实验室风，银色细线，冷静克制；标题要像大字海报，画面要有仪器感……',
            onChange: (event) => setDescription(event.target.value), autoFocus: true,
          }),
          h('div', { className: 'vw-example-row' }, examples.map((item) => h('button', {
            type: 'button', className: 'vw-example', key: item, disabled: busy,
            onClick: () => setDescription(item),
          }, item))),
          h('label', { className: 'vw-label vw-label-gap' }, '主题名称（可选）'),
          h('input', {
            className: 'vw-input', value: name, disabled: busy, maxLength: 30,
            placeholder: '不填就由系统起名，例如「深绿实验室」', onChange: (event) => setName(event.target.value),
          }),
          h(ErrorBox, null, error),
          busy ? h('div', { className: 'vw-busy-note' }, h(Spinner, { size: 16 }), '正在设计视觉规则、配色、字体和纹理，并渲染 3 张预览…') : null,
          h('div', { className: 'vw-modal-actions' },
            h('button', { type: 'button', className: 'vw-btn', onClick: onClose, disabled: busy }, '取消'),
            h('button', { type: 'submit', className: 'vw-btn vw-btn-primary', disabled: busy || description.trim().length < 6 },
              busy ? '正在生成…' : '生成主题预览'))));
    }

    function fileToDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('读取音频文件失败'));
        reader.readAsDataURL(file);
      });
    }

    function VoiceUploadModal({ onClose, onCreated }) {
      const [name, setName] = useState('');
      const [transcript, setTranscript] = useState('');
      const [file, setFile] = useState(null);
      const [consent, setConsent] = useState(false);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      async function submit(event) {
        event.preventDefault();
        if (!file) { setError('请选择一个音频文件。'); return; }
        if (!consent) { setError('请先确认你拥有这段声音的授权。'); return; }
        setBusy(true); setError('');
        try {
          const audioDataUrl = await fileToDataUrl(file);
          const result = await api('/voices', {
            method: 'POST',
            body: { name: name.trim(), transcript: transcript.trim(), audioDataUrl, consent: true },
          });
          onCreated(result.voice, result);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
      }
      return h(Modal, {
        title: '上传声音，克隆为「我的声音」', size: 'wide', onClose, locked: busy,
        subtitle: '最好上传 5–60 秒、单人、干净的普通话录音；只用于你自己的账号口播。',
      },
        h('form', { onSubmit: submit, className: 'vw-form' },
          h('div', { className: 'vw-upload-box' },
            h('label', { className: 'vw-upload-label' },
              h('div', { className: 'vw-upload-icon', 'aria-hidden': 'true' }, '↑'),
              h('div', null,
                h('strong', null, file ? file.name : '点击选择音频文件'),
                h('span', null, file ? `${formatSize(file.size)} · 可更换文件` : '支持 mp3 / wav / m4a / webm / ogg，≤ 30 MB'))),
              h('input', {
                type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.webm,.ogg', className: 'vw-file-input',
                onChange: (event) => setFile(event.target.files && event.target.files[0] ? event.target.files[0] : null),
              })),
          h('label', { className: 'vw-label vw-label-gap' }, '声音名称（可选）'),
          h('input', {
            className: 'vw-input', value: name, disabled: busy, maxLength: 30,
            placeholder: '比如：我的日常口播声', onChange: (event) => setName(event.target.value),
          }),
          h('label', { className: 'vw-label vw-label-gap' }, '参考文本（可选，但推荐）'),
          h('textarea', {
            className: 'vw-textarea', rows: 3, value: transcript, disabled: busy,
            placeholder: '把录音里说的话原样打在这里，克隆会更稳。不填会自动用本地 Whisper 转写。',
            onChange: (event) => setTranscript(event.target.value),
          }),
          h('label', { className: 'vw-check' },
            h('input', { type: 'checkbox', checked: consent, disabled: busy, onChange: (event) => setConsent(event.target.checked) }),
            h('span', null, '我确认：我拥有这段声音的授权，可用于自己的账号口播。')),
          h(ErrorBox, null, error),
          busy ? h('div', { className: 'vw-busy-note' }, h(Spinner, { size: 16 }), '正在保存录音、转写参考文本并生成克隆试听，可能需要 30–90 秒…') : null,
          h('div', { className: 'vw-modal-actions' },
            h('button', { type: 'button', className: 'vw-btn', onClick: onClose, disabled: busy }, '取消'),
            h('button', { type: 'submit', className: 'vw-btn vw-btn-primary', disabled: busy || !file || !consent },
              busy ? '正在克隆…' : '上传并克隆'))));
    }

    function CreateTab({ data, themeId, setThemeId, voiceId, setVoiceId, onOpenThemeModal, onOpenVoiceModal, onOpenProject, onPreviewVoice, playingVoiceId }) {
      const [mode, setMode] = useState('idea');
      const [input, setInput] = useState('');
      const [title, setTitle] = useState('');
      const [durationSec, setDurationSec] = useState(60);
      const [style3d, setStyle3d] = useState(() => {
        try { return localStorage.getItem('vw.style3d') === '1'; } catch { return false; }
      });
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const minChars = mode === 'idea' ? 6 : 20;
      const ttsReady = Boolean(data.providers && data.providers.tts && data.providers.tts.ready);
      const llmReady = Boolean(data.providers && data.providers.llm && data.providers.llm.ready);
      const canSubmit = input.trim().length >= minChars && themeId && voiceId && !busy && ttsReady && (mode === 'script' || llmReady);
      const blockedReason = !ttsReady
        ? '配音服务未配置：请先在 ~/.hermes/.env 配置 OPENROUTER_API_KEY，暂时不能提交。'
        : mode === 'idea' && !llmReady
          ? '未配置 AI 主笔：请配置 DEEPSEEK_API_KEY，或切换到“完整口播”粘贴现成稿件。'
          : input.trim().length < minChars
            ? `还差 ${minChars - input.trim().length} 字才能开始生成。`
            : '';

      async function submit() {
        if (!canSubmit) return;
        setBusy(true); setError('');
        try {
          const result = await api('/projects', {
            method: 'POST',
            body: { mode, input, title: title.trim(), themeId, voiceId, durationSec, style3d },
          });
          onOpenProject(result.project.id);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
      }
      return h('div', { className: 'vw-create-grid' },
        h('div', { className: 'vw-panel vw-form-panel' },
          h('div', { className: 'vw-section-title-row' },
            h('div', null, h('div', { className: 'vw-eyebrow' }, 'START HERE'), h('h2', null, '这次，要做什么样的视频？')),
            h('span', { className: 'vw-model-hint' }, data.providers && data.providers.llm && data.providers.llm.ready ? 'AI 主笔已就绪' : '未配置 AI 主笔')),
          h('div', { className: 'vw-segment', role: 'tablist', 'aria-label': '输入方式' },
            h('button', { type: 'button', className: cx('vw-seg', mode === 'idea' && 'is-on'), role: 'tab', 'aria-selected': mode === 'idea', onClick: () => setMode('idea') }, '内容创意'),
            h('button', { type: 'button', className: cx('vw-seg', mode === 'script' && 'is-on'), role: 'tab', 'aria-selected': mode === 'script', onClick: () => setMode('script') }, '完整口播')),
          h('div', { className: 'vw-mode-hint' }, mode === 'idea'
            ? '给我一个观点、问题或故事，我会把它写成可以开口播的稿子，再分屏成片。'
            : '已经有稿子就贴在这里。原文会逐字保留，只做分屏、字幕与读音处理。'),
          h('textarea', {
            className: 'vw-textarea vw-main-textarea', rows: 9, value: input,
            placeholder: mode === 'idea'
              ? '比如：为什么“用 AI 写得更快”这件事，可能是个陷阱？从 AI 产品经理的视角讲清楚，最后给一个可以马上用的判断方法。'
              : '把完整口播稿粘贴在这里。\n\n可以分段，结尾留一个问题或一句有余味的话。',
            onChange: (event) => setInput(event.target.value),
          }),
          h('div', { className: 'vw-under-text' },
            h('span', null, `${input.trim().length} 字 · ${input.trim().length < minChars ? `至少需要 ${minChars} 字` : mode === 'idea' ? '建议写清观点、例子和结尾问题' : '仅保留原文，不改写'}`),
            h('span', null, 'AI 生成内容请在发布前核对')),
          h('div', { className: 'vw-two-col' },
            h('div', null,
              h('label', { className: 'vw-label' }, '视频标题（可选）'),
              h('input', {
                className: 'vw-input', value: title, maxLength: 70,
                placeholder: '不填会自动起标题', onChange: (event) => setTitle(event.target.value),
              })),
            h('div', null,
              h('label', { className: 'vw-label' }, mode === 'idea' ? '目标时长（约）' : '视频时长'),
              mode === 'idea'
                ? h('div', { className: 'vw-duration-row' },
                  [45, 60, 90, 120].map((value) => h('button', {
                    key: value, type: 'button',
                    className: cx('vw-duration', durationSec === value && 'is-on'),
                    onClick: () => setDurationSec(value),
                  }, `${value} 秒`)))
                : h('div', { className: 'vw-duration-current' }, '由口播稿长度决定'))),
          h('div', { className: 'vw-choice-head' },
            h('div', null, h('h3', null, '视觉主题'), h('p', null, '决定标题、构图、动效与封面的整体气质')),
            h('button', { type: 'button', className: 'vw-btn vw-btn-link', onClick: onOpenThemeModal }, '＋ 描述生成新主题')),
          h(ThemePicker, { themes: data.themes, themeId, onSelect: setThemeId }),
          h('label', { className: 'vw-check', style: { marginTop: '14px' } },
            h('input', {
              type: 'checkbox', checked: style3d, disabled: busy,
              onChange: (event) => {
                setStyle3d(event.target.checked);
                try { localStorage.setItem('vw.style3d', event.target.checked ? '1' : '0'); } catch {}
              },
            }),
            h('span', null, '3D 模式 · 逐屏专属 3D 场景代码')),
          h('div', { className: 'vw-mode-hint', style: { marginTop: '6px' } }, style3d
            ? '已开启：每屏按内容重写专属 3D 场景；灯光、材质、环境与后期由该屏和所选主题决定，2D 标题/HUD 分层叠加。'
            : '未开启：使用逐屏内容专属的 2D Shot Program，不再是固定 2D 场景模板。'),
          h('div', { className: 'vw-choice-head vw-choice-head-gap' },
            h('div', null, h('h3', null, '声音'), h('p', null, voiceId && data.voices.find((v) => v.id === voiceId)
              ? `已选：${data.voices.find((v) => v.id === voiceId).name}`
              : '五个默认音色，或上传你自己的声音')),
            h('button', { type: 'button', className: 'vw-btn vw-btn-link', onClick: onOpenVoiceModal }, '＋ 上传声音克隆')),
          h(VoiceGrid, {
            voices: data.voices, voiceId, onSelect: setVoiceId,
            playingVoiceId, onPreview: onPreviewVoice,
          }),
          h(ErrorBox, null, error),
          h('div', { className: 'vw-submit-row' },
            blockedReason ? h('div', { className: 'vw-block-hint' }, blockedReason) : null,
            h('button', { type: 'button', className: 'vw-btn vw-btn-primary vw-submit', disabled: !canSubmit, onClick: submit, title: blockedReason || undefined },
              busy ? h(Spinner, { size: 17 }) : '开始生成',
              busy ? '正在创建项目…' : ' →'),
            h('div', { className: 'vw-submit-note' }, '提交后可在后台运行；项目页会显示每一步进度，完成后所有交付物都能预览。'))),
        h('aside', { className: 'vw-create-side' },
          h('div', { className: 'vw-panel vw-side-card' },
            h('div', { className: 'vw-eyebrow' }, 'DELIVERABLES'),
            h('h2', null, '不止一条成片'),
            h('p', { className: 'vw-side-lead' }, '同一次生成，交付一套能直接发布的内容包。'),
            h('ul', { className: 'vw-check-list' },
              ['1080×1920 · 30fps 成片 MP4', '同内容 MOV', '分镜 contact sheet', '烧录字幕 + SRT', '发布文案（标题 / 简介 / 章节 / 标签）', '9:16 与 3:4 抖音封面', '混音音轨'].map((item) => h('li', { key: item }, h('span', { className: 'vw-tick', 'aria-hidden': 'true' }, '✓'), item)))),
          h('div', { className: 'vw-panel vw-side-card vw-side-card-accent' },
            h('div', { className: 'vw-eyebrow' }, 'HOW IT FLOWS'),
            h('ol', { className: 'vw-flow-list' },
              ['一键写稿或切分口播', '自动生成配音与时间轴', '按内容挑选音乐并混音', '逐帧渲染，文字不重叠不裁切', '封面、分镜、字幕、文案一起交付'].map((item) => h('li', { key: item }, item))),
            h('div', { className: 'vw-side-footnote' }, '视觉主题与声音都可以在生成前更换。'),
            h('div', { className: 'vw-side-footnote' }, '版式红线：画面文字不重叠、不遮挡、不裁切；底部留安全区；重复标签直接删。'))));
    }

    function ThemesTab({ data, themeId, onUseTheme, onOpenThemeModal }) {
      return h('div', null,
        h('div', { className: 'vw-page-section-head' },
          h('div', null,
            h('div', { className: 'vw-eyebrow' }, 'VISUAL SYSTEMS'),
            h('h2', null, '视觉主题库'),
            h('p', null, '三套内置主题是起点。用一句描述，生成一套新的、可复用的视觉体系；每套都有 3 张预览。')),
          h('button', { type: 'button', className: 'vw-btn vw-btn-primary', onClick: onOpenThemeModal }, '＋ 描述生成新主题')),
        h('div', { className: 'vw-theme-library' },
          data.themes.map((theme) => {
            const previews = theme.previewPaths && theme.previewPaths.length ? theme.previewPaths.slice(0, 3) : [null, null, null];
            while (previews.length < 3) previews.push(null);
            return h('article', { className: 'vw-theme-library-card', key: theme.id },
              h('div', { className: 'vw-theme-library-previews' },
                previews.map((preview, index) => preview
                  ? h('img', { key: preview, src: mediaUrl(preview), alt: `${theme.name} 预览 ${index + 1}` })
                  : h('div', { key: index, className: 'vw-theme-placeholder' }, '预览生成中'))),
              h('div', { className: 'vw-theme-library-body' },
                h('div', { className: 'vw-theme-library-topline' },
                  h('span', { className: 'vw-badge' }, theme.builtin ? '内置主题' : 'AI 生成主题'),
                  h('span', { className: 'vw-theme-library-mode' }, `${theme.mode === 'dark' ? '深色' : '浅色'} · ${theme.pace === 'dense' ? '快节奏' : '讲解型'}`)),
                h('h3', null, theme.name),
                h('p', { className: 'vw-theme-library-tagline' }, theme.tagline || ''),
                h('p', { className: 'vw-theme-library-desc' }, theme.description || ''),
                theme.styleNotes && theme.styleNotes.length ? h('div', { className: 'vw-style-notes' },
                  theme.styleNotes.slice(0, 4).map((note) => h('span', { key: note }, note))) : null,
                h('div', { className: 'vw-theme-library-actions' },
                  h('button', { type: 'button', className: 'vw-btn', onClick: () => onUseTheme(theme.id) }, themeId === theme.id ? '已选用 · 去开始创作' : '用这个主题开始'))));
          })));
    }

    function VoicesTab({ data, voiceId, setVoiceId, onOpenVoiceModal, playingVoiceId, onPreviewVoice }) {
      const presets = data.voices.filter((voice) => voice.kind !== 'clone');
      const clones = data.voices.filter((voice) => voice.kind === 'clone');
      return h('div', null,
        h('div', { className: 'vw-page-section-head' },
          h('div', null,
            h('div', { className: 'vw-eyebrow' }, 'VOICE LIBRARY'),
            h('h2', null, '声音库'),
            h('p', null, '五个固定默认音色覆盖口播、播客与播音；上传你自己的录音，就会多一个「我的声音」。')),
          h('button', { type: 'button', className: 'vw-btn vw-btn-primary', onClick: onOpenVoiceModal }, '＋ 上传声音克隆')),
        h('div', { className: 'vw-subsection-head' },
          h('h3', null, '默认音色'), h('span', null, `${presets.length} 个固定音色 · 男声与女声 · 普通话`)),
        h(VoiceGrid, { voices: presets, voiceId, onSelect: setVoiceId, playingVoiceId, onPreview: onPreviewVoice }),
        h('div', { className: 'vw-subsection-head vw-subsection-gap' },
          h('h3', null, '我的声音'), h('span', null, clones.length ? `${clones.length} 个上传克隆` : '还没有上传声音')),
        clones.length
          ? h(VoiceGrid, { voices: clones, voiceId, onSelect: setVoiceId, playingVoiceId, onPreview: onPreviewVoice })
          : h('div', { className: 'vw-empty' },
            h('div', { className: 'vw-empty-title' }, '把你的声音，也放进这套工作台'),
            h('p', null, '上传一段 5–60 秒的清晰录音，克隆后可用于后续口播。不填参考文本时，会自动用本地 Whisper 转写。'),
            h('button', { type: 'button', className: 'vw-btn vw-btn-primary', onClick: onOpenVoiceModal }, '上传声音，克隆为我的声音')));
    }

    function ProjectsTab({ data, onOpenProject, onRefresh, onDeleteProject, deletingProject }) {
      const projects = data.projects || [];
      if (!projects.length) {
        return h('div', { className: 'vw-empty vw-empty-large' },
          h('div', { className: 'vw-eyebrow' }, 'YOUR PROJECTS'),
          h('h2', null, '还没有项目'),
          h('p', null, '把第一条内容创意或口播稿交给工作台。生成后，视频、封面、字幕和文案都会留在项目里。'),
          h('button', { type: 'button', className: 'vw-btn vw-btn-primary', onClick: () => onRefresh('create') }, '开始第一条视频'));
      }
      return h('div', null,
        h('div', { className: 'vw-page-section-head' },
          h('div', null,
            h('div', { className: 'vw-eyebrow' }, 'YOUR PROJECTS'),
            h('h2', null, '项目'),
            h('p', null, '所有生成任务与交付物都在这里。点击项目查看进度、播放成片和预览每一个输出。')),
          h('button', { type: 'button', className: 'vw-btn', onClick: () => onRefresh('projects') }, '刷新列表')),
        h('div', { className: 'vw-project-grid' },
          projects.map((project) => h('div', {
            key: project.id, role: 'button', tabIndex: 0, className: 'vw-project-card', onClick: () => onOpenProject(project.id),
            onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenProject(project.id); } },
          },
            h('div', { className: 'vw-project-card-top' },
              h('span', { className: cx('vw-status', `vw-status-${project.status}`) }, statusText[project.status] || project.status),
              h('span', { className: 'vw-project-time' }, formatDate(project.createdAt))),
            h('h3', null, project.title || '未命名项目'),
            h('div', { className: 'vw-project-meta' }, `${project.themeName || ''} · ${project.voiceName || ''}`),
            project.status === 'running' || project.status === 'queued'
              ? h('div', { className: 'vw-project-progress' },
                h('div', { className: 'vw-progress-track' }, h('i', { style: { width: `${project.progress || 0}%` } })),
                h('span', null, `${project.progress || 0}% · ${project.stageLabel || statusText[project.status]}`))
              : null,
            project.status === 'error' ? h('div', { className: 'vw-project-error' }, (project.error || '').slice(0, 110)) : null,
            h('div', { className: 'vw-project-card-foot' },
              h('span', null, project.total ? `${Math.round(project.total)} 秒` : project.durationSec ? `目标 ${project.durationSec} 秒` : ''),
              h('span', null, project.status === 'done' ? `${project.outputCount} 件交付物` : '点击查看')),
            h('button', { type: 'button', className: 'vw-btn vw-btn-tiny', disabled: deletingProject, onClick: (e) => { e.stopPropagation(); onDeleteProject(project.id); } }, deletingProject ? '删除中…' : '删除')))));
    }

    function OutputPreviewThumbnail({ output, posterPath }) {
      if (output.kind === 'image') return h('img', { src: mediaUrl(output.path), alt: '', loading: 'lazy' });
      if (output.kind === 'video') return h('img', { src: mediaUrl(output.posterPath || posterPath || ''), alt: '', loading: 'lazy' });
      if (output.kind === 'audio') return h('div', { className: 'vw-output-icon vw-output-icon-audio' }, h('span', null, '▮▮▮'), h('small', null, 'WAV'));
      return h('div', { className: 'vw-output-icon vw-output-icon-text' }, h('span', null, output.id === 'copy' ? 'Aa' : 'CC'), h('small', null, output.id === 'copy' ? '发布文案' : 'SRT 字幕'));
    }

    function OutputCard({ output, posterPath, onPreview }) {
      const kindLabel = output.kind === 'video' ? '视频' : output.kind === 'image' ? '图片' : output.kind === 'audio' ? '音频' : '文本';
      return h('div', { className: 'vw-output-card' },
        h('button', { type: 'button', className: 'vw-output-preview', onClick: () => onPreview(output), 'aria-label': `预览 ${output.label}` },
          h(OutputPreviewThumbnail, { output, posterPath }),
          output.kind === 'video' ? h('span', { className: 'vw-output-play', 'aria-hidden': 'true' }, '▶') : null,
          h('span', { className: 'vw-output-kind' }, kindLabel)),
        h('div', { className: 'vw-output-info' },
          h('div', { className: 'vw-output-title' }, output.label),
          h('div', { className: 'vw-output-meta' }, `${formatSize(output.size)}${output.note ? ' · 可预览' : ''}`)),
        h('div', { className: 'vw-output-actions' },
          h('button', { type: 'button', className: 'vw-btn vw-btn-link vw-btn-tiny', onClick: () => onPreview(output) }, '预览'),
          h('a', { className: 'vw-btn vw-btn-link vw-btn-tiny', href: mediaUrl(output.path, true) }, '下载')));
    }

    function OutputModal({ output, posterPath, onClose }) {
      const [text, setText] = useState('');
      const [textError, setTextError] = useState('');
      const [textLoading, setTextLoading] = useState(output.kind === 'text');
      useEffect(() => {
        if (output.kind !== 'text') return undefined;
        let cancelled = false;
        setTextLoading(true); setTextError('');
        fetch(mediaUrl(output.path))
          .then((response) => response.ok ? response.text() : Promise.reject(new Error(`读取失败（${response.status}）`)))
          .then((value) => { if (!cancelled) setText(value); })
          .catch((error) => { if (!cancelled) setTextError(error.message); })
          .finally(() => { if (!cancelled) setTextLoading(false); });
        return () => { cancelled = true; };
      }, [output]);
      const widthClass = output.kind === 'text' ? 'vw-modal-wide' : output.kind === 'image' ? 'vw-modal-xl' : 'vw-modal-media';
      return h(Modal, {
        title: output.label, subtitle: `${output.filename} · ${formatSize(output.size)}`, size: output.kind === 'text' ? 'wide' : output.kind === 'image' ? 'xl' : 'normal', onClose,
        footer: h('div', { className: 'vw-modal-actions' },
          h('button', { type: 'button', className: 'vw-btn', onClick: onClose }, '关闭'),
          h('a', { className: 'vw-btn vw-btn-primary', href: mediaUrl(output.path, true) }, '下载原文件')),
      },
        h('div', { className: widthClass },
          output.note ? h('div', { className: 'vw-preview-note' }, output.note) : null,
          output.kind === 'video' ? h('video', {
            className: 'vw-preview-video', controls: true, playsInline: true, preload: 'metadata',
            src: mediaUrl(output.previewPath || output.path),
            poster: output.posterPath || posterPath ? mediaUrl(output.posterPath || posterPath) : undefined,
          }) : null,
          output.kind === 'image' ? h('img', { className: 'vw-preview-image', src: mediaUrl(output.previewPath || output.path), alt: output.label }) : null,
          output.kind === 'audio' ? h('div', { className: 'vw-audio-preview' },
            h('div', { className: 'vw-eyebrow' }, 'AUDIO PREVIEW'),
            h('audio', { controls: true, preload: 'metadata', src: mediaUrl(output.previewPath || output.path) })) : null,
          output.kind === 'text' ? (textLoading ? h('div', { className: 'vw-busy-note' }, h(Spinner, null), '正在读取文本…')
            : textError ? h(ErrorBox, null, textError)
              : h('pre', { className: 'vw-text-preview' }, text)) : null));
    }

    function ProjectDetail({ project, data, loading, loadError, onBack, onRetry, onPreview, onRegenerateCover, regeneratingCover, retrying, onApproveScript, approvingScript, onDeleteProject, deletingProject, onSaveScript, savingScript, onChangeTheme, changingTheme }) {
      const [editingScript, setEditingScript] = useState(false);
      const [themeDraft, setThemeDraft] = useState(project?.themeId || '');
      useEffect(() => { setThemeDraft(project?.themeId || ''); }, [project?.id, project?.themeId]);
      const [scriptDraft, setScriptDraft] = useState('');
      useEffect(() => { if (!editingScript) setScriptDraft(project?.finalScript || project?.script || ''); }, [project?.id, project?.finalScript, project?.script, editingScript]);
      if (loading && !project) return h('div', { className: 'vw-loading-block' }, h(Spinner, { size: 20 }), '正在打开项目…');
      if (!project) return h('div', null,
        h('button', { type: 'button', className: 'vw-btn', onClick: onBack }, '← 返回项目'),
        h(ErrorBox, null, loadError || '项目不存在或已丢失'));

      const mp4 = (project.outputs || []).find((item) => item.id === 'mp4');
      const mov = (project.outputs || []).find((item) => item.id === 'mov');
      const running = project.status === 'queued' || project.status === 'running';
      const done = project.status === 'done';
      return h('div', { className: 'vw-project-detail' },
        h('div', { className: 'vw-detail-top' },
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('button', { type: 'button', className: 'vw-btn', onClick: onBack }, '← 返回项目'),
            h('button', { type: 'button', className: 'vw-btn', disabled: deletingProject, onClick: () => onDeleteProject(project.id) }, deletingProject ? '删除中…' : '删除项目')),
          h('span', { className: cx('vw-status', `vw-status-${project.status}`) }, statusText[project.status] || project.status)),
        h('div', { className: 'vw-detail-title-row' },
          h('div', null,
            h('div', { className: 'vw-eyebrow' }, 'VIDEO PROJECT'),
            h('h1', null, project.title || '未命名项目'),
            h('div', { className: 'vw-detail-meta' },
              project.themeName ? h('span', null, `视觉：${project.themeName}`) : null,
              project.visualEngine === 'shot-program' ? h('span', null, 'Shot Program · 自由场景') : null,
              project.used2dSlides && project.used2dSlides.length && project.used3dSlides && project.used3dSlides.length ? h('span', null, `混合：${project.used2dSlides.length} 屏 2D / ${project.used3dSlides.length} 屏 3D`) : project.style3d ? h('span', null, '3D 模式 · WebGL') : null,
              project.voiceName ? h('span', null, `声音：${project.voiceName}`) : null,
              project.total ? h('span', null, `${Math.round(project.total)} 秒`) : null,
              h('span', null, '1080×1920 · 30fps')))),
        h('div', { className: 'vw-panel', style: { marginTop: '12px', padding: '14px 18px' } },
          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
            h('strong', null, '换主题'),
            h('select', { value: themeDraft, disabled: running || changingTheme, onChange: (e) => setThemeDraft(e.target.value) },
              (data.themes || []).map((t) => h('option', { key: t.id, value: t.id }, `${t.name} · ${t.mode === 'light' ? '亮色' : '深色'}`))),
            h('button', { type: 'button', className: 'vw-btn', disabled: running || changingTheme || !themeDraft || themeDraft === project.themeId, onClick: () => onChangeTheme(themeDraft) }, changingTheme ? '正在换主题…' : '换主题并重做画面'),
            h('span', { className: 'vw-side-footnote' }, '会保留已验证的 15 屏构图，用新主题重新调色重渲并作废旧封面/成片；配音和时间轴沿用。'))),
        project.status === 'needs_review' ? h('div', { className: 'vw-panel', style: { marginTop: '18px', padding: '20px' } },
          h('div', { className: 'vw-eyebrow' }, 'FINAL SCRIPT · REVIEW'),
          h('h2', null, '终稿已生成，先确认再配音'),
          h('p', null, project.factCheck ? '已先联网核查并按事实修正，下面是终稿。确认后才生成分镜、字幕和配音。' : project.manuallyEditedScript ? '终稿已手动修改，旧核查结果已清空。请复核后确认，或重新修改。' : '联网核查未完成（网络或搜索失败）。你可以先看终稿，确认后继续。'),
          editingScript ? h('textarea', { className: 'vw-script-editor', rows: 16, style: { width: '100%', boxSizing: 'border-box', resize: 'vertical', font: 'inherit', lineHeight: 1.75, padding: '12px', borderRadius: '10px', background: '#0a101c', color: '#e8f1ff', border: '1px solid rgba(116,155,203,.4)' }, value: scriptDraft, onChange: (e) => setScriptDraft(e.target.value) }) : h('pre', { className: 'vw-text-preview', style: { whiteSpace: 'pre-wrap', maxHeight: '460px', overflow: 'auto' } }, project.finalScript || project.script || ''),
          project.scriptRevision && project.scriptRevision.changes && project.scriptRevision.changes.length ? h('details', null, h('summary', null, `改稿记录 · ${project.scriptRevision.changes.length} 处`), h('ul', null, project.scriptRevision.changes.map((ch, i) => h('li', { key: i }, `${ch.before} → ${ch.after}（${ch.reason}）`)))) : null,
          project.factCheck ? h('div', null, `事实核查：支持 ${project.factCheck.counts?.supported || 0} / 矛盾 ${project.factCheck.counts?.contradicted || 0} / 未核清 ${project.factCheck.counts?.unclear || 0} · ${project.factCheck.engine || ''}`) : null,
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' } },
            editingScript ? h('button', { type: 'button', className: 'vw-btn vw-btn-primary', disabled: savingScript, onClick: async () => { try { await onSaveScript(scriptDraft); setEditingScript(false); } catch (e) {} } }, savingScript ? '正在保存…' : '保存终稿')
              : h('button', { type: 'button', className: 'vw-btn', onClick: () => setEditingScript(true) }, '修改终稿'),
            editingScript ? h('button', { type: 'button', className: 'vw-btn', disabled: savingScript, onClick: () => { setEditingScript(false); setScriptDraft(project.finalScript || project.script || ''); } }, '取消') : null,
            h('button', { type: 'button', className: 'vw-btn vw-btn-primary', disabled: approvingScript || editingScript, onClick: onApproveScript }, approvingScript ? '正在确认…' : '确认终稿，继续生成 →')),
          h('p', { className: 'vw-side-footnote' }, '修改后会清空旧的核查结果；确认后才会继续：内容分镜 → 导演 → Shot Program → 配音 → 渲染。')) : null,
        project.status !== 'needs_review' && (project.finalScript || project.script) ? h('details', { className: 'vw-panel', style: { marginTop: '18px', padding: '16px 20px' } },
          h('summary', null, '终稿 · 查看 / 修改'),
          h('p', null, '修改已完成项目的终稿会让旧分镜和旧成片作废，并重新联网核查、重新制作。'),
          editingScript ? h('textarea', { className: 'vw-script-editor', rows: 16, style: { width: '100%', boxSizing: 'border-box', resize: 'vertical', font: 'inherit', lineHeight: 1.75, padding: '12px', borderRadius: '10px', background: '#0a101c', color: '#e8f1ff', border: '1px solid rgba(116,155,203,.4)' }, value: scriptDraft, onChange: (e) => setScriptDraft(e.target.value) }) : h('pre', { className: 'vw-text-preview', style: { whiteSpace: 'pre-wrap', maxHeight: '460px', overflow: 'auto' } }, project.finalScript || project.script || ''),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            editingScript ? h('button', { type: 'button', className: 'vw-btn vw-btn-primary', disabled: savingScript, onClick: async () => { if (!window.confirm('修改终稿会让旧分镜和成片作废，并重新生成。确认？')) return; try { await onSaveScript(scriptDraft); setEditingScript(false); } catch (e) {} } }, savingScript ? '正在保存…' : '保存修改并重新制作')
              : h('button', { type: 'button', className: 'vw-btn', onClick: () => setEditingScript(true) }, '修改终稿'),
            editingScript ? h('button', { type: 'button', className: 'vw-btn', disabled: savingScript, onClick: () => { setEditingScript(false); setScriptDraft(project.finalScript || project.script || ''); } }, '取消') : null)) : null,
        project.director ? h('details', { className: 'vw-panel', style: { marginTop: '18px', padding: '16px 20px' } },
          h('summary', null, '导演阐述 · ' + (project.director.thesis || project.director.visualThesis || '导演方向')),
          h('div', { style: { marginTop: '12px' } },
            project.director.visualThesis ? h('p', null, project.director.visualThesis) : null,
            project.director.visualLanguage && project.director.visualLanguage.length ? h('ul', null, project.director.visualLanguage.map((line) => h('li', { key: line }, line))) : null,
            project.director.shots && project.director.shots.length ? h('ol', null, project.director.shots.map((shot) => h('li', { key: shot.i }, `${shot.function || ''} — ${shot.whatToSee || ''}`))) : null,
            project.director.avoid && project.director.avoid.length ? h('p', null, '不要：' + project.director.avoid.join('；')) : null)) : null,
        project.factCheck ? h('details', { className: 'vw-panel', style: { marginTop: '12px', padding: '16px 20px' } },
          h('summary', null, `事实核查${project.factCheck.engine ? ' · ' + project.factCheck.engine : ''} · 支持 ${project.factCheck.counts?.supported || 0} / 矛盾 ${project.factCheck.counts?.contradicted || 0} / 未核清 ${project.factCheck.counts?.unclear || 0}`),
          h('div', { style: { marginTop: '12px' } },
            project.factCheck.summary ? h('p', null, project.factCheck.summary) : null,
            h('ol', null, (project.factCheck.results || []).map((r) => {
              const hits = (r.hits || []).slice(0, 3).map((hItem) => h('div', { key: hItem.link }, h('a', { href: hItem.link, target: '_blank', rel: 'noreferrer' }, hItem.title || hItem.link)));
              return h('li', { key: r.id }, h('strong', null, `${r.verdict} · ${r.claim}`), r.evidence ? h('div', null, '依据：' + r.evidence) : null, hits);
            })),
            project.factCheck.flags && project.factCheck.flags.length ? h('p', null, '提醒：' + project.factCheck.flags.join('；')) : null)) : null,
        project.qa && project.qa.acceptance ? h('div', { className: 'vw-panel', style: { marginTop: '12px', padding: '16px 20px' } }, h('strong', null, '最终验收：' + project.qa.acceptance.verdict + ' — 用户标准'), h('div', null, project.qa.acceptance.summary || '')) : null,
        project.visualCritique && !(project.qa && project.qa.acceptance) ? h('details', { className: 'vw-panel', style: { marginTop: '12px', padding: '16px 20px' } },
          h('summary', null, `视觉评审 · 匹配 ${project.visualCritique.averageMatch}/100 · 质量 ${project.visualCritique.averageQuality}/100 · 通过 ${project.visualCritique.passed}/${project.visualCritique.total}`),
          h('ol', null, (project.visualCritique.results || []).map((r) => h('li', { key: r.i }, h('strong', null, `第 ${r.i} 屏 · ${r.verdict} · ${r.matchScore}/${r.qualityScore}`), h('div', null, `看起来像：${r.looksLike}`), r.problems && r.problems.length ? h('div', null, '问题：' + r.problems.join('；')) : null)))) : null,
        running ? h('div', { className: 'vw-panel vw-progress-panel' },
          h('div', { className: 'vw-progress-head' },
            h('div', null,
              h('div', { className: 'vw-eyebrow' }, 'GENERATING'),
              h('h2', null, project.stageLabel || '正在生成'),
              h('p', null, project.message || '后台任务运行中，稍后自动刷新。')),
            h('div', { className: 'vw-progress-number' }, `${project.progress || 0}%`)),
          h('div', { className: 'vw-progress-big' }, h('i', { style: { width: `${project.progress || 0}%` } })),
          h('div', { className: 'vw-step-grid' },
            (project.steps || []).map((step) => h('div', { key: step.key, className: `vw-step vw-step-${step.state}` },
              h('span', { className: 'vw-step-mark', 'aria-hidden': 'true' }, step.state === 'done' ? '✓' : step.state === 'running' ? '●' : step.state === 'error' ? '!' : '○'),
              h('span', null, step.label)))),
          project.logs && project.logs.length ? h('details', { className: 'vw-logs' },
            h('summary', null, '查看最近日志'), h('pre', null, project.logs.slice(-8).join('\n'))) : null) : null,
        project.status === 'error' ? h('div', { className: 'vw-panel vw-error-panel', role: 'alert' },
          h('div', { className: 'vw-eyebrow' }, 'GENERATION STOPPED'),
          h('h2', null, '这次生成中断了'),
          h('p', null, project.error || '未知错误'),
          h('div', { className: 'vw-error-actions' },
            h('button', { type: 'button', className: 'vw-btn vw-btn-primary', disabled: retrying, onClick: onRetry }, retrying ? h(Spinner, null) : null, retrying ? '正在重新排队…' : '用相同设置重试'),
            h('button', { type: 'button', className: 'vw-btn', onClick: onBack }, '返回项目')),
          project.logs && project.logs.length ? h('details', { className: 'vw-logs' }, h('summary', null, '查看日志'), h('pre', null, project.logs.slice(-15).join('\n'))) : null) : null,
        done ? h(React.Fragment, null,
          h('div', { className: 'vw-film-hero' },
            h('div', { className: 'vw-film-stage' },
              h('video', {
                key: mp4 && mp4.path, className: 'vw-film-video', controls: true, playsInline: true, preload: 'metadata',
                src: mp4 ? mediaUrl(mp4.previewPath) : undefined, poster: project.posterPath ? mediaUrl(project.posterPath) : undefined,
              })),
            h('div', { className: 'vw-film-copy' },
              h('div', { className: 'vw-eyebrow' }, 'READY TO PUBLISH'),
              h('h2', null, '你的成片，已经就绪。'),
              h('p', null, '下面每个交付物都可以在本页直接预览、下载。'),
              project.music ? h('div', { className: 'vw-music-credit' },
                h('span', null, '本次配乐'), h('strong', null, project.music.attribution_music || `${project.music.title} · ${project.music.artist}`)) : null,
              h('div', { className: 'vw-film-facts' },
                h('div', null, h('span', null, '成片时长'), h('strong', null, clock(project.total))),
                h('div', null, h('span', null, '画幅帧率'), h('strong', null, '1080 × 1920 / 30fps')),
                h('div', null, h('span', null, '视觉主题'), h('strong', null, project.themeName || '自定义主题')),
                h('div', null, h('span', null, '配音声音'), h('strong', null, project.voiceName || '默认声音'))),
              h('div', { className: 'vw-film-actions' },
                mp4 ? h('a', { className: 'vw-btn vw-btn-primary', href: mediaUrl(mp4.path, true) }, '下载 MP4') : null,
                mov ? h('a', { className: 'vw-btn', href: mediaUrl(mov.path, true) }, '下载 MOV') : null,
                h('button', { type: 'button', className: 'vw-btn', onClick: () => mp4 && onPreview(mp4) }, '预览成片'),
                h('button', { type: 'button', className: 'vw-btn', disabled: regeneratingCover, onClick: onRegenerateCover }, regeneratingCover ? '正在重做封面…' : '重新生成封面')))),
          h('div', { className: 'vw-deliverables-head' },
            h('div', null, h('div', { className: 'vw-eyebrow' }, 'EVERY OUTPUT, PREVIEWABLE'), h('h2', null, '全部交付物'),
              h('p', null, '点击缩略图预览。每一件都可以单独下载。')),
            h('span', { className: 'vw-count-badge' }, `${(project.outputs || []).length} 件`)),
          h('div', { className: 'vw-output-grid' },
            (project.outputs || []).map((output) => h(OutputCard, { key: output.id, output, posterPath: project.posterPath, onPreview }))),
          h('div', { className: 'vw-project-lower' },
            h('div', { className: 'vw-panel vw-storyboard-panel' },
              h('div', { className: 'vw-subsection-head' }, h('h3', null, '分镜与口播'), h('span', null, `${(project.timelineSummary && project.timelineSummary.slides || []).length} 屏`)),
              h('ol', { className: 'vw-storyboard-list' },
                (project.timelineSummary && project.timelineSummary.slides || []).map((slide) => h('li', { key: slide.n },
                  h('span', { className: 'vw-storyboard-time' }, clock(slide.start)),
                  h('span', { className: 'vw-storyboard-title' }, slide.title || `第 ${slide.n} 屏`),
                  h('span', { className: 'vw-storyboard-meta' }, `${slide.cues} 条字幕`)))),
              h('details', { className: 'vw-script-details' }, h('summary', null, '查看完整口播稿'), h('pre', null, project.script || ''))),
            h('div', { className: 'vw-panel vw-log-panel' },
              h('div', { className: 'vw-subsection-head' }, h('h3', null, '运行记录'), h('span', null, done ? '已完成' : '')),
              project.qa && project.qa.loudness ? h('div', { className: 'vw-qa-line' },
                '响度：', h('strong', null, `${project.qa.loudness.integrated ?? '—'} LUFS`), ' · 峰值：', h('strong', null, `${project.qa.loudness.peak ?? '—'} dBFS`)) : null,
              project.qa && project.qa.covers ? h('div', { className: 'vw-qa-line' }, '封面：', h('strong', null, project.qa.covers.map((c) => c ? `${c.width}×${c.height}` : '—').join(' / '))) : null,
              project.logs && project.logs.length ? h('details', { className: 'vw-logs' }, h('summary', null, '展开制作日志'), h('pre', null, project.logs.slice(-60).join('\n'))) : null))) : null);
    }

    function Workbench() {
      const [data, setData] = useState(null);
      const [loading, setLoading] = useState(true);
      const [bootError, setBootError] = useState('');
      const [tab, setTab] = useState('create');
      const [themeId, setThemeId] = useState('');
      const [voiceId, setVoiceId] = useState('');
      const [selectedProjectId, setSelectedProjectId] = useState(null);
      const [projectDetail, setProjectDetail] = useState(null);
      const [projectLoading, setProjectLoading] = useState(false);
      const [projectLoadError, setProjectLoadError] = useState('');
      const [reloadTick, setReloadTick] = useState(0);
      const [retrying, setRetrying] = useState(false);
      const [regeneratingCover, setRegeneratingCover] = useState(false);
      const [approvingScript, setApprovingScript] = useState(false);
      const [savingScript, setSavingScript] = useState(false);
      const [changingTheme, setChangingTheme] = useState(false);
      const [deletingProject, setDeletingProject] = useState(false);
      const [themeModal, setThemeModal] = useState(false);
      const [voiceModal, setVoiceModal] = useState(false);
      const [previewOutput, setPreviewOutput] = useState(null);
      const [notice, setNotice] = useState(null);
      const [playingVoiceId, setPlayingVoiceId] = useState(null);
      const audioRef = useRef(null);
      const notify = useCallback((kind, text) => setNotice({ kind, text, id: Date.now() }), []);

      const refresh = useCallback(async (quiet) => {
        if (!quiet) setLoading(true);
        try {
          const payload = await api('/bootstrap');
          setData(payload);
          setBootError('');
        } catch (error) {
          if (!quiet) setBootError(error.message);
        } finally {
          if (!quiet) setLoading(false);
        }
      }, []);

      useEffect(() => { refresh(false); }, [refresh]);
      useEffect(() => {
        if (!data) return;
        if (!data.themes.some((theme) => theme.id === themeId)) setThemeId(data.themes[0] ? data.themes[0].id : '');
        if (!data.voices.some((voice) => voice.id === voiceId)) setVoiceId(data.voices[0] ? data.voices[0].id : '');
      }, [data, themeId, voiceId]);
      useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(null), notice.kind === 'error' ? 9000 : 5000);
        return () => clearTimeout(timer);
      }, [notice]);
      useEffect(() => () => { if (audioRef.current) audioRef.current.pause(); }, []);
      useEffect(() => {
        if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
        setPlayingVoiceId(null);
      }, [tab, selectedProjectId]);

      const toggleVoicePreview = useCallback((voice) => {
        if (!voice.previewPath) { notify('error', '这个声音暂时没有可试听的预览。'); return; }
        if (playingVoiceId === voice.id) {
          if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
          setPlayingVoiceId(null);
          return;
        }
        if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
        const audio = new Audio(mediaUrl(voice.previewPath));
        audioRef.current = audio;
        setPlayingVoiceId(voice.id);
        audio.onended = () => { if (audioRef.current === audio) audioRef.current = null; setPlayingVoiceId(null); };
        audio.onerror = () => { setPlayingVoiceId(null); notify('error', '试听播放失败。'); };
        audio.play().catch(() => { setPlayingVoiceId(null); notify('error', '浏览器阻止了试听播放，请再点一次。'); });
      }, [playingVoiceId, notify]);

      const openProject = useCallback((id) => {
        setSelectedProjectId(id);
        setProjectDetail(null);
        setProjectLoadError('');
        setProjectLoading(true);
        setTab('projects');
        setPreviewOutput(null);
      }, []);

      useEffect(() => {
        if (!selectedProjectId) return undefined;
        let cancelled = false;
        let timer;
        const load = async () => {
          try {
            const payload = await api(`/projects/${encodeURIComponent(selectedProjectId)}`);
            if (cancelled) return;
            setProjectDetail(payload.project);
            setProjectLoadError('');
            setProjectLoading(false);
            if (payload.project.status === 'queued' || payload.project.status === 'running') {
              timer = setTimeout(load, 1500);
            } else if (payload.project.status === 'done') {
              refresh(true);
            }
          } catch (error) {
            if (cancelled) return;
            setProjectLoadError(error.message);
            setProjectLoading(false);
            timer = setTimeout(load, 3000);
          }
        };
        load();
        return () => { cancelled = true; clearTimeout(timer); };
      }, [selectedProjectId, reloadTick, refresh]);

      useEffect(() => {
        if (!data || selectedProjectId) return undefined;
        const hasActive = data.projects.some((project) => project.status === 'queued' || project.status === 'running');
        if (!hasActive) return undefined;
        const timer = setInterval(() => refresh(true), 3000);
        return () => clearInterval(timer);
      }, [data, selectedProjectId, refresh]);

      const backToProjects = useCallback(() => {
        setSelectedProjectId(null);
        setProjectDetail(null);
        setTab('projects');
        refresh(true);
      }, [refresh]);

      const retryProject = useCallback(async () => {
        if (!selectedProjectId) return;
        setRetrying(true);
        try {
          await api(`/projects/${encodeURIComponent(selectedProjectId)}/retry`, { method: 'POST' });
          setReloadTick((value) => value + 1);
        } catch (error) { notify('error', error.message); }
        finally { setRetrying(false); }
      }, [selectedProjectId, notify]);

      const approveScript = useCallback(async () => {
        if (!selectedProjectId) return;
        setApprovingScript(true);
        try {
          await api(`/projects/${encodeURIComponent(selectedProjectId)}/approve-script`, { method: 'POST' });
          setReloadTick((value) => value + 1);
          notify('success', '终稿已确认，开始生成配音与分镜。');
        } catch (error) { notify('error', error.message); }
        finally { setApprovingScript(false); }
      }, [selectedProjectId, notify]);

      const saveScript = useCallback(async (text) => {
        if (!selectedProjectId) throw new Error('没有选中项目');
        setSavingScript(true);
        try {
          await api(`/projects/${encodeURIComponent(selectedProjectId)}/script`, { method: 'POST', body: { script: text } });
          setReloadTick((value) => value + 1);
          notify('success', '终稿已保存。');
        } catch (error) { notify('error', error.message); throw error; }
        finally { setSavingScript(false); }
      }, [selectedProjectId, notify]);

      const changeTheme = useCallback(async (themeId) => {
        if (!selectedProjectId || !themeId) return;
        if (!window.confirm('换主题会保留已验证的逐屏构图，用新主题重新调色重渲并作废旧封面/成片；配音和时间轴沿用。确认？')) return;
        setChangingTheme(true);
        try {
          await api(`/projects/${encodeURIComponent(selectedProjectId)}/theme`, { method: 'POST', body: { themeId } });
          setReloadTick((value) => value + 1);
          notify('success', '已换主题，正在按新主题调色重渲 15 屏。');
        } catch (error) { notify('error', error.message); }
        finally { setChangingTheme(false); }
      }, [selectedProjectId, notify]);

      const deleteProject = useCallback(async (id) => {
        const targetId = id || selectedProjectId;
        if (!targetId) return false;
        if (!window.confirm('确认删除这个项目？所有成片、配音、封面和画面都会被删除，无法恢复。')) return false;
        setDeletingProject(true);
        try {
          await api(`/projects/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
          if (targetId === selectedProjectId) { setSelectedProjectId(null); setProjectDetail(null); setTab('projects'); }
          setReloadTick((value) => value + 1);
          await refresh(true);
          notify('success', '项目已删除。');
          return true;
        } catch (error) { notify('error', error.message); return false; }
        finally { setDeletingProject(false); }
      }, [selectedProjectId, refresh, notify]);

      const regenerateCover = useCallback(async () => {
        if (!selectedProjectId) return;
        setRegeneratingCover(true);
        try {
          await api(`/projects/${encodeURIComponent(selectedProjectId)}/regenerate-cover`, { method: 'POST' });
          setReloadTick((value) => value + 1);
          notify('success', '封面已重新生成。');
        } catch (error) { notify('error', error.message); }
        finally { setRegeneratingCover(false); }
      }, [selectedProjectId, notify]);

      const handleThemeCreated = useCallback(async (theme) => {
        setThemeModal(false);
        await refresh(true);
        setThemeId(theme.id);
        notify('success', `新主题「${theme.name}」已生成 3 张预览，并加入视觉主题库。`);
      }, [refresh, notify]);

      const handleVoiceCreated = useCallback(async (voice, result) => {
        setVoiceModal(false);
        await refresh(true);
        setVoiceId(voice.id);
        if (result && result.previewWarning) notify('warn', result.previewWarning);
        else notify('success', `「${voice.name}」已保存为我的声音，可以直接选用。`);
      }, [refresh, notify]);

      if (loading && !data) {
        return h('div', { className: 'vw-root' }, h('style', null, CSS),
          h('div', { className: 'vw-boot' }, h(Spinner, { size: 22 }), h('span', null, '正在打开视频工作台…')));
      }
      if (!data) {
        return h('div', { className: 'vw-root' }, h('style', null, CSS),
          h('div', { className: 'vw-boot' },
            h('div', { className: 'vw-empty-title' }, '视频工作台暂时连不上'),
            h(ErrorBox, null, bootError || '请稍后再试。'),
            h('button', { type: 'button', className: 'vw-btn vw-btn-primary', onClick: () => refresh(false) }, '重新连接')));
      }

      const completed = data.projects.filter((p) => p.status === 'done').length;
      const runningCount = data.projects.filter((p) => p.status === 'running' || p.status === 'queued').length;
      const selectedProject = projectDetail;
      return h('div', { className: 'vw-root' },
        h('style', null, CSS),
        h('div', { className: 'vw-inner' },
          selectedProjectId ? null : h('header', { className: 'vw-head' },
            h('div', null,
              h('div', { className: 'vw-eyebrow' }, 'VIDEO WORKBENCH · 不上班的产品经理'),
              h('h1', null, '视频工作台'),
              h('p', null, '输入创意或口播，选视觉主题和声音，生成一条完整视频与整套发布物料。')),
            h('div', { className: 'vw-status-row' },
              h('span', { className: 'vw-stat' }, h('i', { className: `vw-dot ${data.providers.tts && data.providers.tts.ready ? 'vw-dot-ok' : 'vw-dot-err'}` }), data.providers.tts && data.providers.tts.ready ? '配音就绪' : '配音未配置'),
              h('span', { className: 'vw-stat' }, h('i', { className: 'vw-dot vw-dot-ok' }), `${data.voices.length} 个声音`),
              h('span', { className: 'vw-stat' }, h('i', { className: 'vw-dot vw-dot-ok' }), `${data.themes.length} 套视觉`),
              runningCount ? h('span', { className: 'vw-stat' }, h('i', { className: 'vw-dot vw-dot-busy' }), `${runningCount} 个生成中`) : null)),
          notice ? h('div', { className: `vw-notice vw-notice-${notice.kind}`, role: 'status' },
            h('span', null, notice.text), h('button', { type: 'button', className: 'vw-notice-close', 'aria-label': '关闭提示', onClick: () => setNotice(null) }, '×')) : null,
          selectedProjectId
            ? h(ProjectDetail, {
              project: selectedProject, data, loading: projectLoading, loadError: projectLoadError,
              onBack: backToProjects, onRetry: retryProject, onPreview: setPreviewOutput, onRegenerateCover: regenerateCover, regeneratingCover, retrying, onApproveScript: approveScript, approvingScript, onDeleteProject: deleteProject, deletingProject, onSaveScript: saveScript, savingScript, onChangeTheme: changeTheme, changingTheme,
            })
            : h(React.Fragment, null,
              h('nav', { className: 'vw-tabs', role: 'tablist', 'aria-label': '工作台导航' },
                [['create', '开始创作'], ['projects', data.projects.length ? `项目（${data.projects.length} 个）` : '项目'], ['themes', '视觉主题'], ['voices', '声音']].map(([key, label]) =>
                  h('button', { key, type: 'button', role: 'tab', className: 'vw-tab', 'aria-selected': tab === key, onClick: () => setTab(key) }, label))),
              h('div', { style: { display: tab === 'create' ? 'block' : 'none' }, role: 'tabpanel', 'aria-label': '开始创作' },
                h(CreateTab, {
                  data, themeId, setThemeId, voiceId, setVoiceId,
                  onOpenThemeModal: () => setThemeModal(true), onOpenVoiceModal: () => setVoiceModal(true),
                  onOpenProject: openProject, onPreviewVoice: toggleVoicePreview, playingVoiceId,
                })),
              h('div', { style: { display: tab === 'projects' ? 'block' : 'none' }, role: 'tabpanel', 'aria-label': '项目' },
                h(ProjectsTab, { data, onOpenProject: openProject, onRefresh: (next) => { refresh(false); if (next === 'create') setTab('create'); }, onDeleteProject: deleteProject, deletingProject })),
              h('div', { style: { display: tab === 'themes' ? 'block' : 'none' }, role: 'tabpanel', 'aria-label': '视觉主题' },
                h(ThemesTab, {
                  data, themeId, onOpenThemeModal: () => setThemeModal(true),
                  onUseTheme: (id) => { setThemeId(id); setTab('create'); notify('success', '已选用这个视觉主题，可以继续填写内容了。'); },
                })),
              h('div', { style: { display: tab === 'voices' ? 'block' : 'none' }, role: 'tabpanel', 'aria-label': '声音' },
                h(VoicesTab, {
                  data, voiceId, setVoiceId, onOpenVoiceModal: () => setVoiceModal(true),
                  playingVoiceId, onPreviewVoice: toggleVoicePreview,
                }))),
          h('footer', { className: 'vw-footer' },
            h('span', null, '本地项目保存在 DSH 工作区 · 所有交付物均可预览与下载'),
            h('span', null, completed ? `${completed} 条已完成` : '视频工作台 · v1.0.0'))),
        themeModal ? h(ThemeCreateModal, { onClose: () => setThemeModal(false), onCreated: handleThemeCreated }) : null,
        voiceModal ? h(VoiceUploadModal, { onClose: () => setVoiceModal(false), onCreated: handleVoiceCreated }) : null,
        previewOutput ? h(OutputModal, { output: previewOutput, posterPath: selectedProject && selectedProject.posterPath, onClose: () => setPreviewOutput(null) }) : null);
    }

    function Icon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 64 64', 'aria-hidden': 'true', style: { display: 'block' } },
        h('rect', { width: 64, height: 64, rx: 16, fill: 'none' }),
        h('rect', { x: 18, y: 10, width: 28, height: 44, rx: 7, fill: 'none', stroke: 'currentColor', strokeWidth: 4 }),
        h('path', { d: 'M27 24.5v15l12-7.5z', fill: 'currentColor' }));
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'video-workbench',
        }, Workbench));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'video-workbench', order: 6, label: '视频工作台',
        }, Icon));
      },
    };
  },
});
