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

Three.js (0.158.0) and the fonts load from a CDN. Every model, texture and sound is generated in code, so there are no asset files.

## Code layout

| File | What it does |
| --- | --- |
| `js/util.js` | Math helpers, merged-geometry builder, canvas textures (facades, signs, truck art), synthesized sound |
| `js/world.js` | City layout, landmarks, roads, colliders, kites in the sky, sky and day/night |
| `js/characters.js` | Ali and NPC models, animation, pedestrians, speech bubbles, pigeons |
| `js/vehicles.js` | Vehicle models, driving physics, traffic |
| `js/missions.js` | Dialogue, missions, cricket mini-game, kite collectibles |
| `js/main.js` | Game loop, player, camera, input, HUD, minimap, saving, title screen |
