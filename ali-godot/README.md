# Ali (Godot 4)

The desktop version of **Ali**, an open-world adventure in a Lahore-inspired city. It's built with Godot 4.4 and its Forward+ renderer.

## Play

Download the Windows build. Unzip it and run `Ali.exe`, keeping `Ali.pck` next to it. To build it yourself, see [Building](#building).

## What's in it

- **Graphics:** Forward+ rendering with:
  - a physically based sky (clouds, sun, moon, stars) that also lights the scene
  - 4-split soft sun shadows
  - SSAO, SSIL and screen-space reflections
  - volumetric fog and haze
  - ACES tone mapping and glow
  - optional SDFGI global illumination on the Ultra setting
- **Night:** window and sign lights, street lamps, bazaar string lights and headlights.
- **GTA IV-style finish:**
  - a warm, slightly desaturated colour grade (a 3D LUT)
  - eye adaptation (auto exposure) and distant depth-of-field haze
  - TAA, plus a vignette, film grain, edge fringing and speed blur
- **Weather:** clear skies, dusty haze, monsoon rain and winter smog.
  - Rain brings wet reflective roads, puddles, lightning and thunder.
  - Smog thickens the volumetric fog.
- **Lived-in streets:**
  - about 1,500 decals: grime bands, stains, rain streaks, paan stains, torn Urdu posters, wall-chalking, cracks, potholes, oil spots, manholes and skid marks
  - MultiMesh street clutter: plastic chairs, crates, gas cylinders, generators, water coolers, drums, bricks, handcarts, AC units, meters and rubbish
  - rows of parked bikes
- **Particles:** two-stroke exhaust smoke, tandoor and chai steam, crash sparks.
- **Photo textures:** real photo-scanned PBR textures (colour, normal and roughness maps) from [Poly Haven](https://polyhaven.com) (CC0) in `assets/textures/photo/`, for asphalt, paving, brick, red sandstone, marble, wood, dirt, grass and plaster. `scripts/photo_mats.gd` applies them; pass `nophoto` to compare.
- **The city:** generated once by the web version in `../ali` and exported to glTF (`assets/models`), with layout data in JSON (`assets/data/world.json`).
- **People:** skinned glTF characters with procedural walk, run, sit, drive and talk poses.
- **Gameplay:** traffic that drives on the left and honks, pedestrians who react, pigeons, kites and cheels in the sky.
- **Jobs (repeatable):** press E at a job's marker to start; do it as often as you like.
  - *Rickshaw Savari* (rickshaw stand, R): pick up passengers and drive them to landmarks. Arriving on time earns a tip, and fares in a row earn a streak bonus. The shift goes on until you leave the rickshaw for 12 seconds.
  - *Naan Delivery* (Anarkali tandoor, N): Rafiq's bike waits outside. Deliver 2 to 4 orders to doors around the city before the naan go cold. Every round delivered in full adds an order and raises the pay.
  - *Chai Tray* (dhaba, Ch): carry 1 to 3 cups of chai on foot to nearby doors. Running and jumping spill the tray, and getting in a vehicle spills all of it. A full tray earns a bigger tip.
  - Each job's totals, current streak and best are saved.
- **Missions:** Garam Naan, Rickshaw Wala and Gali Cricket are switched off (`Missions.ENABLED = false`). The 15 lost kites, chai, the darzi and the Minar-e-Pakistan view are still there.
- **Interface:** HUD, round minimap, big map, dialogue with Roman Urdu and English, speech bubbles, a title screen and a pause menu with graphics quality (Low, Medium, High or Ultra), music and sound settings.
- **Controls:** keyboard and mouse, plus gamepad.
- **Saving:** the game saves automatically to `user://ali_save.json`.

## Layout

| Path | Contents |
| --- | --- |
| `scripts/main.gd` | Game hub: player, camera, input, interactions, saving, title/pause flow, test hooks |
| `scripts/day_night.gd` | Environment, sun and moon, sky parameters, night lights |
| `scripts/scenery.gd` | City, trees (MultiMesh with wind shader), water, wires, kites, birds |
| `scripts/person.gd` | Rigged characters, procedural animation, and retargeting onto the realistic rig |
| `scripts/vehicles.gd` | Vehicle models, driving physics, traffic AI |
| `scripts/npcs.gd` | Pedestrians, standing and sitting NPCs, pigeons |
| `scripts/missions.gd`, `scripts/cricket.gd` | Missions, kites and the cricket mini-game |
| `scripts/jobs.gd` | Repeatable jobs: rickshaw fares, naan delivery, chai tray |
| `scripts/hud.gd` | All 2D interface |
| `scripts/fx.gd` | Colour-grade LUT, camera attributes, screen post shader, particles |
| `scripts/weather.gd` | Weather states, rain, wet materials, puddles, lightning |
| `scripts/street_detail.gd` | Street clutter props and decal placement |
| `scripts/audio.gd` | Music, ambience, engines and effects |
| `shaders/` | Sky, water, leaves and marker shaders |
| `tools/` | Script that re-exports the city, characters and vehicles from the web version |
| `tools/make_person.py`, `tools/people_roster.py` | Blender + MPFB scripts that build the realistic people |
| `assets/models/people_hd/` | Realistic people (glTF), with shared textures in `tex/` |

## Realistic people

The people are MakeHuman bodies (CC0 assets) built in Blender 4.2 with the MPFB 2 extension. The shalwar kameez,
waistcoat, dupatta, topi, pagri, beard and moustache are modelled by `tools/make_person.py` from each body's own
surface, so they fit every body shape and use its skin weights. Every character has a 53-bone game rig. The
game's procedural poses are retargeted onto that rig at run time, so walking, sitting, driving and cricket all
work unchanged.

To rebuild them, first install MPFB 2 in Blender and unpack the MakeHuman system assets into its user data folder.
Then run:

```bash
python3 tools/people_roster.py /tmp/people_cfg
for f in /tmp/people_cfg/*.json; do blender -b --python tools/make_person.py -- "$f" assets/models/people_hd/$(basename "$f" .json).gltf; done
```

Add `nohd` to the game's command line to compare with the old low-poly people.

## Building

You need Godot 4.4.1 with the export templates installed.

Windows:

```bash
godot --headless --path . --export-release "Windows Desktop" build/windows/Ali.exe
```

Linux:

```bash
godot --headless --path . --export-release "Linux" build/linux/Ali.x86_64
```

## Testing

These run without a window. Arguments after `--` are read by `main.gd`.

Quick start-up check:

```bash
godot --headless --path . -- test=smoke fresh
```

Plays through every mission:

```bash
godot --headless --path . -- test=missions fresh
```

Plays through the jobs: three fares and a quit, a naan round and a cold one, and a chai round and a spilled one:

```bash
godot --headless --path . -- test=jobs fresh
```

To render a screenshot, pass `play at=x,z,yaw,pitch hour=H` and add `--write-movie shot.png --quit-after 10`. Add `job=savari`, `job=naan` or `job=chai` to start a job straight away, `atdrop` to stand by its first delivery, and `bigmap` to open the map.

Music and sound effects were generated with Astrocade's AI.
