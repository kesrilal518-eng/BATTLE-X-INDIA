# BATTLE X — India

**Original 3D Battle Royale** — playable offline prototype with AI bots.

Built with **React + Three.js + TypeScript** (Vite / TanStack Start).  
Mobile-first controls (virtual joystick + touch look + action buttons).  
Not affiliated with any existing battle royale title.

## Features

1. **Fully playable 3D island map** (Kaveri Atoll) with procedural terrain, buildings, trees, rocks, water and roads.
2. **Third-person player character** with procedural body parts + weapon meshes.
3. **Mobile joystick** movement (left stick) + right-side touch look.
4. **Camera rotation** and full touch / mouse controls.
5. **Jump, run (sprint) and crouch**.
6. **Offline AI bots** with simple goal-seeking, combat and zone awareness.
7. **Health + armor system** with heal items and damage feedback.
8. **Loot and inventory** — weapons, ammo, heals, armor crates; two-weapon slots.
9. **Shrinking safe zone** (storm) with phases and damage outside.
10. **Match flow** — lobby → queue → loading → match → results / victory screen.
11. **Mobile-friendly graphics** — auto / low / high quality, instanced meshes, capped pixel ratio, fog, shadows only on high.
12. **Main lobby + settings** (sensitivity, HUD scale, stick size, invert Y, quality, volume).

Also includes: plane drop + parachute, vehicles (jeeps), kill feed, minimap, compass, hitmarkers, audio SFX.

## Quick Start (Web)

```bash
# Install
npm install

# Development (binds 0.0.0.0:8080)
npm run dev

# Type-check
npm run typecheck

# Production build
npm run build
npm run preview
```

Open the URL shown by Vite on your phone or desktop.  
On desktop: click the canvas to capture the mouse, WASD + mouse.  
On mobile: left virtual stick + right-side drag look + on-screen buttons (FIRE / AIM / JUMP / CROUCH / HEAL / RELOAD / USE).

## Project Structure

```
src/
  components/battle/BattleApp.tsx   # Lobby, HUD, settings, virtual controls
  game/
    session.ts                      # Game loop, input, profile, match lifecycle
    sim.ts                          # Match simulation, bots, combat, zone, loot
    render.ts                       # Three.js WorldView (terrain, actors, FX)
    world.ts                        # Map generation, collision, terrain height
    content.ts                      # Weapons, operators, bot names, zone phases
    audio.ts                        # Procedural SFX
    math.ts                         # Helpers
  routes/index.tsx                  # Entry route → BattleApp
```

## Mobile / Android APK Preparation

The game is already responsive and uses `touch-action: none`, pointer events and an adaptive quality preset that prefers **low** on devices with ≤4 cores or ≤4 GB RAM.

### Recommended path: Capacitor

```bash
# 1. Build the web assets
npm run build

# 2. Add Capacitor (once)
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Battle X India" "com.battlex.india" --web-dir dist   # or the actual Vite outDir

# 3. Add Android platform
npx cap add android
npx cap copy
npx cap open android
```

Then open the generated Android Studio project, set minSdk 24+, enable hardware acceleration, and build a release APK / AAB.

Alternative: wrap the production build with Cordova, or use a PWA + TWA (Trusted Web Activity) for Play Store distribution.

## Performance Tips (Android)

- Default quality = `auto` → low on most phones.
- Shadows and higher pixel ratio only on `high`.
- Instanced meshes for trees / rocks / buildings.
- Fog + limited draw distance keep fill-rate reasonable.
- Game loop uses fixed-ish simulation step + delta-time movement.

## Controls Reference

| Action          | Mobile                          | Desktop                  |
|-----------------|---------------------------------|--------------------------|
| Move            | Left virtual stick              | WASD / Arrows            |
| Look            | Drag right half of screen       | Mouse (pointer lock)     |
| Fire            | FIRE button / hold              | Left mouse               |
| Aim             | AIM button                      | Right mouse              |
| Jump / Drop     | JUMP                            | Space / G                |
| Crouch          | CROUCH                          | C / Ctrl                 |
| Sprint          | (automatic when stick forward)  | Shift                    |
| Reload          | RELOAD                          | R                        |
| Interact / Use  | USE / DROP                      | E                        |
| Heal            | HEAL                            | Q                        |
| Settings        | Gear icon                       | Gear                     |

## License & Notes

Original prototype. Keep the spirit of an offline-first, bots-driven battle-royale experience.  
Future work can add real multiplayer (P2P already scaffolded under `src/lib/multiplayer`) or a full Unity Android companion.

Enjoy the drop.
