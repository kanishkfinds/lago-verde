# Lago Verde

**[Play Lago Verde in your browser](https://kanishkfinds.github.io/lago-verde/)**

Drive a white supercar around a 24.37 km lakeside circuit. Follow the shoreline through sweeping bends and wooded hills, then keep going into the next lap.

![Rear chase view on a right-hand bend beside the lake](Lago-Verde-preview.png)

## Controls

Use a desktop browser with WebGL 2 and hardware acceleration. Hold **W** to accelerate and tap **A** or **D** to steer. When you let go, the wheels straighten and the car holds its heading. You steer through every bend.

| Input | Action |
| --- | --- |
| W or ↑ | Accelerate |
| S or ↓ | Brake, then release and press again at a stop to reverse |
| R | Reset on the road at your current progress |
| A / D or ← / → | Steer |
| Space | Handbrake |
| W + A or D + a tap of Space | Start a drift |
| Left-click the game | Hide the cursor and look around freely by moving the mouse |
| Click again or press Esc | Release the cursor and ease back to chase view |
| Esc or pause button | Pause or resume |

## Drifting

Approach a bend at about 70–100 km/h. Hold **W**, turn into the bend, and tap **Space** for about a third of a second. Release Space and stay on the throttle to carry the slide. Steer briefly in the opposite direction to catch it, then straighten the wheels. Lifting off the throttle also helps the tires regain grip.

Rear tires leave skid marks and throw up smoke and grit as they lose traction. Motion blur increases with speed, blending up to 75% blurred scenery at 237 km/h. The car and instruments stay sharp.

## Play offline

Download [the standalone game](https://raw.githubusercontent.com/kanishkfinds/lago-verde/main/docs/index.html), save it as `Lago-Verde.html`, and open it in your browser. The game includes all assets and works offline.

## Development

Use Node.js 22.8 or newer. Run `npm ci` after cloning the repository.

- `npm run dev` starts the local Vite server.
- `npm test` checks manual steering, braking, two simulated laps, scenery streaming, road seams, camera movement and the HUD.
- `npm run build` generates the standalone file and the identical GitHub Pages entry point in `docs/index.html`.

GitHub Pages serves the `docs` folder on the `main` branch. Rebuild before committing changes to the game.

## Rendering

The game uses Three.js, custom vehicle geometry, a Catmull–Rom path, instanced plants, a procedurally generated high-dynamic-range sky and a planar lake reflector. Screen-space effects add contact shading, ink edges, light scattering and velocity-based blur. Adaptive resolution adjusts after sampling frame times. WebGL driver and browser performance depend on the host.

Three.js is MIT licensed. Its notice is included in the offline build.
