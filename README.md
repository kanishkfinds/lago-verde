# Lago Verde

**[Play Lago Verde in your browser](https://kanishkfinds.github.io/lago-verde/)**

Race a white supercar against 2–8 AI drivers on a 6 km lakeside route. Enter a track seed to repeat the curves, hills, roadside vegetation ramps and slowdown zones, or choose Random for another course. Your starting position is behind the AI field. All cars collide, including AI drivers racing each other.

Choose Easy, Medium, Hard or Impossible. The default grid has eight AI opponents on Impossible. Every driver uses the same controls and vehicle physics, including acceleration, steering, braking, boost recharge, jumps, collisions and slowdown penalties. Difficulty changes how often opponents react, how far ahead they plan and when they brake, pass or use boost. Impossible drivers aim for the inside of corners when traffic permits. The winner is decided by finish time.

Red stripes cover one to four lanes and cut speed by 44% on contact. Yellow ramps give a burst of up to 18 m/s (65 km/h) when you jump off the lip. Both features appear more frequently near the finish and affect all cars.

Hold Shift while accelerating for up to four seconds of boost, then release Shift to recharge. Your finish time and place lock when you cross the checkered line. Keep driving as the camera rises into a helicopter view over five seconds. Select Chase view to return behind the car, or Standings to see the other drivers finish in real time. Choose Race again for the same seed and grid or New track to change the setup.

![Rear chase view on a right-hand bend beside the lake](Lago-Verde-preview.png)

## Controls

Use a browser with WebGL 2 and hardware acceleration.

On phones, steer with the left arrows. Hold × to accelerate, △ to accelerate with boost, ○ to brake or □ to use the handbrake. Release ○ at a stop and press again to reverse. Hold multiple buttons at once to steer while accelerating or drifting. Tap Reset to recover.

On a keyboard, hold **W** to accelerate and tap **A** or **D** to steer. When you let go, the wheels straighten and the car holds its heading. You steer through every bend.

| Input | Action |
| --- | --- |
| W or ↑ | Accelerate |
| Shift + W or ↑ | Boost while accelerating |
| S or ↓ | Brake, then release and press again at a stop to reverse |
| R | Reset on the road at your current progress |
| A / D or ← / → | Steer |
| Space | Handbrake |
| W + A or D + a tap of Space | Start a drift |
| Left-click the game | Hide the cursor and look around freely by moving the mouse |
| Click again or press Esc | Release the cursor and ease back to chase view |
| Esc or pause button | Pause or resume |

## Sound

A random song starts on the opening screen. If your browser blocks autoplay, tap to start music or interact with the menu. Music continues through pauses, replays and track changes. The playlist plays all seven tracks in random order, then reshuffles without repeating the last track. Use Turn off music for driving sounds only. Press **M** to mute or **N** to skip, or choose a song in the pause menu. Adjust driving sounds and music separately under **Esc**. The standalone build embeds the songs and the real-time sound engine for offline play.

The engine, road, traffic and contact synthesizers come from [Strada](https://github.com/Leonxlnx/Strada/tree/49c6e860c5370dbeac152e8b1a59f57cb88c219a) by Leonxlnx and Strada contributors. See the [MIT notice](src/strada/LICENSE). Lago Verde maps its own car physics into the synth and adapts Strada’s audio playback code. The seven separately supplied MP3s are outside that license.

- Fearless Funk — DR MØB & Chris Linton
- FAVELA — MXZI & Deno
- Montagem Toma — MXZI, SK3TCH01 & X972
- Phonk — Apalonbeats
- Brazilian Phonk — Sosin
- Phonk Hard — Sub Clair
- Phonk — The Mountain

## Drifting

Approach a bend at about 70–100 km/h. Hold **W**, turn into the bend, and tap **Space** for about a third of a second. Release Space and stay on the throttle to carry the slide. Steer briefly in the opposite direction to catch it, then straighten the wheels. Lifting off the throttle also helps the tires regain grip.

Rear tires leave skid marks and throw up smoke and grit as they lose traction. Motion blur increases with speed, blending up to 75% blurred scenery at 237 km/h. The car and instruments stay sharp.

## Play offline

Run `npm ci` and `npm run build` in the project folder, then open `Lago-Verde.html` in your browser. This file includes all assets and works offline.

## Development

Use Node.js 22.8 or newer. Run `npm ci` after cloning the repository.

- `npm run dev` starts the local Vite server.
- `npm test` checks manual steering, braking, two simulated laps, scenery streaming, road seams, camera movement the HUD, seeded routes, full AI races, car collisions, boost and ramps.
- `npm run build` generates the standalone file and the GitHub Pages entry point in `docs/index.html`, which loads songs on demand from `docs/music/`.

GitHub Pages serves the `docs` folder on the `main` branch. Rebuild before committing changes to the game.

## Rendering

The game uses Three.js, custom vehicle geometry, a Catmull–Rom path, instanced plants, a procedurally generated high-dynamic-range sky and a planar lake reflector. Screen-space effects add contact shading, ink edges, light scattering and velocity-based blur. Choose Low, Medium, High or Ultra under Graphics on the main menu or pause screen. Changes apply immediately and are saved in your browser when local storage is available.

| Graphics | Render scale | Pixel ratio limit | Antialiasing | Shadows | Reflections |
| --- | --- | --- | --- | --- | --- |
| Low | 60% | 1 | Off | 512 px | 256 × 144 |
| Medium | 75% | 1.5 | Off | 1024 px | 512 × 288 |
| High | 90% | 2 | 2× | 1536 px | 768 × 432 |
| Ultra (default) | 100% | Native | 4× | 2048 px | 1024 × 576 |

Resolution and multisampling are subject to WebGL hardware limits. Slower devices can experience lower frame rates. WebGL driver and browser performance depend on the host.

Three.js is MIT licensed. Its notice is included in the offline build.
