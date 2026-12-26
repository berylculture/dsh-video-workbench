# DSH Video Workbench

A local-first **DeepSeek Harness** plugin that turns a Chinese script or content idea into a complete vertical video package: storyboard, TTS, subtitles, 9:16 video, covers, SRT and release copy.

> Status: experimental. It runs end-to-end on macOS and is intended as a working production tool, not a turnkey SaaS product.

## What it does

- **Idea or script → finished video**: DeepSeek splits the script into scenes, fact-checks drafts, and waits for a final-script confirmation before audio/render work begins.
- **Per-screen Shot Programs**: each screen gets its own content-specific drawing/3D code. It no longer picks from a fixed 2D `scene.type` list.
- **3D mode**: the current 3D path is a per-screen Three.js Shot Program, with 2D titles/HUD/subtitles layered on top. This is the "first GPT 6.3" production method.
- **Theme layer**: theme `palette / mode / displayFont / material` travels with every Shot Program. HUD colors and typography come from the theme; dark themes recolour scene materials, light themes use a canvas-level light conversion with theme HUD colors. Switching a project’s theme keeps the validated screen programs and re-renders with the new theme.
- **Voice/music**: Fish Audio via OpenRouter, timeline alignment, an optional music library, mixing and loudness QC.
- **Deliverables**: 1080×1920 MP4 + MOV, 9:16 + 3:4 covers, contact sheet, SRT, release copy, audio track.
- **Workbench UI**: project list, live logs, progress, final-script review, delete, redraw covers, theme switch.

## Screens / theme previews

Theme previews live in [`assets/previews/`](assets/previews). The workbench currently ships three starter themes: `AI Lab · 明亮科技` (light), `赛博高能预告` (dark), `简笔手记 · 文艺纸本` (light paper).

## Requirements

- DeepSeek Harness with local plugin support (tested with DSH 0.3.0-rc.2)
- Node.js 20+ (tested Node 24)
- `ffmpeg` and `ffprobe`
- Python 3 with `numpy`, `scipy`, `Pillow`, `requests`; `whisper` is only needed for voice upload transcription
- Playwright + Chromium:
  ```bash
  npm install -g playwright
  npx playwright install chromium
  ```
- macOS is the tested platform; the typography currently expects `PingFang SC` / `Songti SC` (install equivalent CJK fonts on Linux).

## Install in DeepSeek Harness

1. Clone this repository into your DSH workspace plugins directory, e.g.
   `dsh-workspace/plugins/dsh-video-workbench`.
2. Enable the `video-workbench` plugin through the DSH plugin manager (or your profile’s plugin config).
3. By default the workbench stores data beside the plugin at
   `dsh-workspace/video-workbench-data`. To choose another location, set `config.workspaceRoot` for the plugin.
4. Open the DSH Web GUI and choose **视频工作台** in the sidebar.

`cordis.patch.yml` uses `@local/dsh-video-workbench` because this is a local plugin, not an npm package.

### Environment

Copy [`.env.example`](.env.example) to `~/.hermes/.env` (also read from the process environment):

- `DEEPSEEK_API_KEY` — script generation, fact-check/search, and the primary visual critic
- `OPENROUTER_API_KEY` — Fish Audio TTS (and optional fallback vision critic)
- Optional: `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`, `DEEPSEEK_SEARCH_MODEL`, `VW_DEEPSEEK_VISION_MODEL`, `VW_VISION_MODEL`, `VW_WHISPER_MODEL`

No API keys are stored in this repository.

## Data and privacy

**Never commit `video-workbench-data/`.** It can contain uploaded/cloned voices, reference recordings, personal projects, source scripts, generated media and music usage history. The directory is ignored by `.gitignore`.

The plugin itself is local-first: generated media is served from the workbench’s local API and the DSH owner session. Uploading a voice clone requires the user’s own rights confirmation.

## Pipeline (high level)

1. `factcheck` → `plan`: generate/confirm final script, split narration, plan titles and scenes
2. `voice` → `timeline`: TTS chunks + aligned subtitle timeline
3. `shot-program`: generate per-screen 2D/3D scene code, render frames
4. `audio`: music choice + mix
5. `render` → `encode`: 1080×1920/30fps MP4 + MOV
6. `deliver` → `qa`: covers, contact sheet, SRT, release copy, loudness checks

The renderer is headless Chromium/Playwright + Canvas 2D / Three.js. No Blender and no paid-only renderer is required.

## Repository map

- `index.js` — DSH plugin entrypoint, HTTP routes, job runner
- `lib/` — pipeline, DeepSeek prompts, Shot Program generator, fact-check, visual critic, store
- `assets/shotlab/` — per-screen 2D/3D Shot Program renderer
- `assets/stage/` — 2D stage, cover renderer and cover assets
- `assets/stage3d/` — legacy scene-design 3D renderer and cover background helper
- `assets/previews/` — theme and voice previews
- `vendor/` — Python audio/timeline helpers and music metadata
- `docs/` — method notes (see especially `docs/PER-CONTENT-3D.md`, `docs/SHOT-PROGRAM.md`)
- `tools/` — optional experiments/demo story builders

## Frame cache

Rendered PNG frames (`frames/full`) are only an intermediate for ffmpeg, contact sheet and QA. They are **automatically deleted after a successful delivery** to save disk. For debugging set `VW_KEEP_FRAMES=1`; a later rerender can rebuild them.

## Known limitations

- LLM-written scene code is stochastic: quality checks / visual review matter; per-screen code can occasionally fail at runtime and should be reviewed before publishing.
- Light-theme 3D is currently a global canvas colour conversion plus theme-aware HUD, not a fully re-authored per-theme lighting setup.
- The typography/font stack and voice/music providers are tuned for the author’s workflow; expect config changes for other accounts/regions.
- DeepSeek/OpenRouter quotas, network access and model availability are external dependencies.

## Credits

- [three.js](https://threejs.org/) — MIT
- [Poly Haven](https://polyhaven.com/) — CC0 HDR / textures / model assets used by the 3D stages
- Built-in music library metadata references tracks by Scott Buckley (CC BY 4.0); attribution is required when a track is used.
- Fonts are referenced from the host system and are not redistributed.

No license has been chosen for this repository yet. If you want to reuse it, open an issue or contact the repository owner first.
