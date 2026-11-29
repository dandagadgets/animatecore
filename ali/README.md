# Ali

An open-world browser game set in a Lahore-inspired city. You play as Ali.

## What's in the game

- **The city:** Badshahi Masjid, Shahi Qila, Minar-e-Pakistan, the walled city (Androon Shehar) with its gates, Anarkali Bazaar, the canal, the Ravi river and Ali's own mohalla.
- **People and traffic:** pedestrians who talk to you in Roman Urdu (with English subtitles), rickshaws, cars, motorbikes and painted trucks. The traffic drives on the left and honks a lot.
- **Missions:**
  - **Garam Naan:** Ammi sends Ali to the Anarkali tandoor. Bring the naan home before they go cold.
  - **Rickshaw Wala:** drive passengers around the city for fares and tips.
  - **Gali Cricket:** score 30 runs in 12 balls. Break a window and you're out.
  - **Patang Baaz:** find the 15 lost kites hidden around the city.
- **Extras:** chai at the dhaba for a speed boost, new kameez colours from the darzi, and the view from the top of Minar-e-Pakistan.
- **Day and night:** a full day passes in 12 minutes, and windows, lamps and the bazaar light up at night.
- **Controls:** keyboard and mouse, or touch controls on phones. Progress saves automatically in the browser.

## Running it

It's a plain web page with no build step. Serve this folder with any static web server and open `index.html`:

```bash
cd ali && python3 -m http.server 8000
```

Then open http://localhost:8000.

Three.js (0.158.0) and its post-processing add-ons, plus the fonts, load from a CDN. Every model and texture is generated in code. The music and sound effects in `audio/` were generated with Astrocade's AI. If they fail to load, the game falls back to sounds it synthesizes in code.

## Graphics

- **Desktop:** physically based materials with reflections from the sky, ACES tone mapping, bloom for lights at night, colour grading, MSAA and soft shadows. If the frame rate drops, the game turns off bloom, then shadows, then lowers resolution.
- **Phones:** a lighter mode without post-processing or shadows.
- **Textures:** all procedural, with matching normal maps (plaster facades with windows and balconies, brick, red sandstone, marble, asphalt, paving, grass, dirt).
- **Characters:** skinned meshes on a small bone rig, so knees and elbows bend.

## Code layout

| File | What it does |
| --- | --- |
| `js/util.js` | Math helpers, merged-geometry builder, canvas textures (signs, truck art), sound (samples with synth fallback) |
| `js/gfx.js` | Procedural PBR textures and materials, Mughal domes and arches, post-processing, environment lighting |
| `js/world.js` | City layout, landmarks, roads, colliders, kites in the sky, sky and day/night |
| `js/characters.js` | Ali and NPC models, animation, pedestrians, speech bubbles, pigeons |
| `js/vehicles.js` | Vehicle models, driving physics, traffic |
| `js/missions.js` | Dialogue, missions, cricket mini-game, kite collectibles |
| `js/main.js` | Game loop, player, camera, input, HUD, minimap, saving, title screen |
