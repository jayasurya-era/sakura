# Code Sakura — Interactive 3D Three.js Scene 🌸

An interactive procedural 3D cherry blossom (Sakura) growth animation built with **Three.js**, featuring a 4-stage growth timeline (**Skeleton → Wood → Blossoms → Petals**), HDR bloom post-processing (`UnrealBloomPass`), a reflective moonlit pond (`Reflector`), floating paper lanterns, a crimson Torii gate, an arched wooden bridge, distant misty mountains with a 3-tier pagoda, and 340 instanced 3D falling sakura petals.

## Run Locally

Because the project uses ES modules (`type="module"`), serve it over a local HTTP server:

```bash
python -m http.server 5173
```

Then open `http://localhost:5173` in your browser.

## Controls
- **Orbit / Zoom:** Drag to rotate, scroll to zoom
- **Wind:** Move your mouse across the screen to steer the falling petals & grass
- **Camera Presets:** `Tree`, `Torii`, `Bridge`, `Canopy`
- **Timeline:** Click any stage pill (`Skeleton`, `Wood`, `Blossoms`, `Petals`) or `↻ Replay`
