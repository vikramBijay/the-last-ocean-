# THE LAST OCEAN

An interactive, scroll-driven deep-sea documentary descending from sunlit surface waves down to 3,850 meters in strict dark navy + cold cyan art direction.

## Tech Stack
- **Next.js 14 (App Router) + React 18 + TypeScript**
- **Three.js + React Three Fiber + `@react-three/drei`** — single fixed lightweight WebGL stage
- **Motion (`motion.dev`)** — `useScroll`, `useSpring`, `useTransform`, and spring UI choreography (replaced GSAP + Lenis for a leaner footprint)
- **Tailwind CSS** — minimal documentary HUD and editorial typography

## Scenes
1. **The Beginning (`0 m`)** — Real-time GLSL wave surface with Snell's window refraction and volumetric god rays
2. **Into the Deep (`150–380 m`)** — Dynamic underwater fog darkening with marine snow and specular bubbles
3. **The Giants (`400–850 m`)** — Lightweight (~5k-tri) sculpted 3D humpback whale with marbled slate/white textures, pleated throat grooves, scalloped pectoral flippers, falcate dorsal hump, notched upturned flukes, baked caustic + cyan rim shader, and scroll-synced swim animation
4. **Lost Civilization (`1,050–1,900 m`)** — Oversized parallax sunken ruins, alpha-masked temple arch corridor, cathedral light shafts, and an instanced school of silver fish
5. **The Abyss (`2,500–3,680 m`)** — Pitch-dark basalt canyon trench with four pulsing photorealistic ice-cyan jellyfish (`AdditiveBlending`)
6. **Final Reveal (`3,850 m`)** — Wide abyssal horizon vista and smooth return-to-surface button

## Performance Optimizations (4 GB Desktop Friendly)
- Auto low-spec detection (`deviceMemory <= 4`, `hardwareConcurrency <= 4`, or mobile): clamps `dpr={1}`, disables MSAA, and cuts particles/fish counts.
- Zero dynamic `pointLight`s — uses a single `hemisphereLight`, single `directionalLight`, and baked underwater shader lighting on the whale.
- Removed full-screen SVG `feTurbulence` grain compositing and redundant DOM `requestAnimationFrame` loops.
- Compressed WebP visual assets (`392 KB` total) in `public/assets/`.
- Clean non-overlapping scroll transition between the whale (exits by `p = 0.49`) and the ruins (enters at `p = 0.52`).

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## Build Production
```bash
npx tsc --noEmit
npm run build
npm run start
```
