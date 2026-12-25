# Shotlab — run one Shot Program
Every screen has its own generative program; no `scene.type`, no fixed shape whitelist.

- Open `index.html` in Chromium (or via the workbench's local HTTP server)
- `.renderShot(program)` with:
  - 2D: `{medium:'2d', build:'canvas2d', code:'...'}` → `api.ctx / W / H / colors`
  - 3D: `{medium:'3d', build:'three', camera:[...], code:'...'}` → `api.THREE / scene / camera / add() / text()`
- Free libraries only: Canvas2D, SVG, local Three.js, CC0 assets.
- The program is per-screen generated from the director's `whatToSee`; not selected from a fixed list.
