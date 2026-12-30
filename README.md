# Kamote Rally
A motorcycle riding sim on the real road from Shell, Salinas Drive (Lahug, Cebu City) to JBY FUEL (Balamban): 42.5 km of the Cebu Transcentral Highway. Runs in the browser with Three.js.

    npm install
    npm start        # then open http://localhost:5180 (add ?km=29 to start at km 29)
    npm test         # rides the whole route in simulation

To play on a phone on the same Wi-Fi, start it with `HOST=0.0.0.0 npm start` and open `http://<this computer's IP address>:5180` on the phone. While it runs like that, anyone on the network can open the game and the files in this folder.

To put it online, run `npm run build` and upload the `dist` folder to any static web host. The copy in `dist` has smaller photos (needs python3 with Pillow) and packed models; the originals stay as they are.

## Layout
- `pipeline/`: `1_fetch_osm.py` downloads OpenStreetMap data, `1b_fetch_overture.py` adds building footprints for Lahug (Overture Maps, capped at 150 MB), `2_build_world.py` bakes it with the elevation tile into `data/`. Only needed to change the map (Python packages: numpy, scipy, rasterio, shapely, pyarrow; raw files in `pipeline/raw/`, not committed).
- `src/ground.js` road and terrain heights, `bike.js` physics, `traffic.js`, `pilot.js` autopilot (none of these draw anything).
- `assets/polyhaven/`: photo materials, sky and small plants, downloaded by `pipeline/3_fetch_assets.py`. `src/assets.js` layers them over the drawn colours and lane markings. **G** in the game switches High/Low graphics. Phones start on Low.
- `assets/made/cracks.png`: cracks and chipped plaster for painted and concrete walls, made by `pipeline/5_make_cracks.mjs`. Its strength is `worn` in `src/world.js`. Walls and stone keep their relief on low graphics.
- `assets/made/bike-*.jpg`: how shiny and metallic each part of the bike is, made by `pipeline/6_bike_surface.py` (bare metal 0.2, paint 0.5, rust and dirt 0.9). Run it again if the bike model changes.
- `assets/models/`: converted Sketchfab models. `pipeline/4_convert_models.py` makes them from the originals in `assets/incoming/` (cuts out moving parts, removes lettering, simplifies). `src/models.js` loads them.
- `src/trees.js`: leafy trees. Grows five tree shapes, and photographs them from eight sides at load time for the distant versions.
- `src/grass.js`: grass blades around the rider. The hills' forests and farm plots are worked out in `world.js` from slope, gullies and noise (no land-cover map is used), and painted by the shader in `assets.js`.
- `src/sun.js`: the sun. One directional light with soft shadows (PCFShadowMap) in a 64 m box around the rider and the road ahead, moved in whole shadow pixels so edges do not shimmer. It also takes the sun out of the sky photo's fill light and gives that strength to the light instead, so shade is properly dark.
- Leaves: `foliage()` in `src/assets.js` lets warm sunlight bleed through when the sun is behind them (a few lines in the shader, no extra drawing). `glow` sets the strength. It works for any thin material, such as cloth.
- `src/pond.js`: the pond at km 18.5 and its reflection: a second, mirrored drawing at half resolution, only of the part of the screen the water covers and only within 320 m. On Low it is redrawn every other frame. Its outline and water level are `POND` in `src/ground.js`, which also digs it into the hillside.
- Rim light: `rim()` in `src/body.js` puts a thin sun-coloured edge on the rider, other riders, passengers and people. `edge` sets the strength.
- `src/glow.js`: neon shop signs, the exhaust flame and the bloom around them. Only things in `lamps` can glow, so white walls never do. `glare` sets brightness, threshold and strength.
- Sky: `assets/polyhaven/late_afternoon.hdr` (Table Mountain 1, Poly Haven) is the picture of the sky, every reflection and all the soft fill light. The sun light takes its direction and colour from it. `SKY` in `src/main.js` balances the three, `SUN_AT` in `src/assets.js` turns it.
- `src/grade.js`: colour grading with a 32-step LUT per look (`LOOKS`). Keys 1, 2 and 3 pick warm sunset, cold night and faded 90s film; the same key again goes back to the original colours.
- `src/rays.js`: soft sun rays through the trees, made from the depth picture at a quarter of its size. Skipped entirely when the sun is out of view, and weaker over nearby things (`rays`).
- `src/marks.js`: skid marks, scrapes and impact marks. At most 100, oldest replaced first, each projected onto the surface that was hit; they stay 20 s and then fade for 3 s (`MARKS`).
- `src/impact.js` also does the hit stop (`STOP`): the bike and what it hit stand still for 40 ms on a light hit and 90 ms on a heavy one, while everything else goes on.
- `src/dust.js`: dust and sparks. One fixed pool of particles, reused oldest first and drawn in one go; the graphics chip does all the moving, turning, growing and fading. `DUST` sets the pool sizes and strength.
- `src/rock.js`: bare rock on steep ground (above about 36 degrees), laid on from three sides (triplanar) with a noisy edge into the grass. `ROCK` sets the angle, the edge and the size.
- `src/pbr.js`: the one kind of material everything solid uses (base colour, normal, roughness, metalness). Fine normal maps and faint sky reflections are for High only.
- `src/mist.js`: fog that lies low and thins out higher up, lit by the sun, hiding the edge of the map. High adds light shafts from the sun's shadow map; Low skips them. `mist` sets thickness and height.
- `src/ao.js`: soft shade under objects and at the foot of walls (GTAO at half resolution, worked out from the depth of the picture already drawn). Fewer samples on Low; it switches itself off if a device is still slow at the lowest resolution. Strength and reach are `amount` and `radius`.
- `src/fbm.js`: layered noise that varies the ground's colour, brightness and small bumps at three sizes (about 1.4, 9 and 60 m), so the ground photo's tiling does not show.
- `src/body.js`: eight kinds of people modelled in code, with limbs that bend on the graphics card. `src/people.js` decides where they stand, walk or sit, adds the waiting sheds and fruit stalls, and animates whoever is near the rider. Jeepney and tricycle passengers are seated in `vehicles.js`.
- Jeepney stops: `people.js` lists the stops (every waiting shed, plus spots where people wait by the road) and moves passengers on and off; `traffic.js` (`halt`) makes jeepneys pull over; `vehicles.js` (`crowd`) shows as many seated passengers as are on board.
- `src/animals.js`: dogs and chickens near the houses and on the shoulder, modelled and animated like the people.
- `src/impact.js`: solid objects and crashes: the bike and any vehicle that is hit cannot pass through walls, fences, poles, trees, guardrails or each other. Hits push by weight. Riders come off; adults and animals are knocked over and get up again; schoolchildren always get clear. `tests/impact.test.js` checks it.
- `src/world.js` scenery and streaming, `vehicles.js` models, `details.js` building parts near the rider (frames, balconies, signs, fences), `textures.js` drawn textures, `audio.js` the bike's own sound, `voices.js` animal, bird, insect and engine sounds made in code (built in `voices-worker.js`), `ambience.js` plays them from where they are, `main.js` controls, cameras, HUD.

## What is real and what is not
Real: route, bends, elevation (30 m data, smoothed), lanes, asphalt/concrete sections, side roads, building outlines and positions, place names.
Estimated: building heights and looks (almost none are tagged), shop types and shop signs (invented, except places named on the map), fences and gates, trees, poles, guardrails, bend signs, small terrain detail.

## Credits (must stay visible in the game)
Map data © OpenStreetMap contributors, ODbL. Extra building footprints for the first 6 km: Overture Maps Foundation (ODbL), from Google Open Buildings and Microsoft ML Buildings. Elevation: Copernicus DEM GLO-30, © DLR e.V. and Airbus Defence and Space GmbH, provided under COPERNICUS by the European Union and ESA.

Materials, sky and plants: Poly Haven, CC0 (no credit required, given anyway).

3D models, all CC BY 4.0 (credit required, commercial use allowed), modified (parts separated, simplified, lettering removed, recoloured):
- [Akt Tt Ds 200 repainted](https://sketchfab.com/3d-models/akt-tt-ds-200-repainted-c32f7b87090d4ce4b10c76e844dc86cd) by EmanuelRestrepoVelez
- [Generic passenger car pack](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5) by Comrade1280
- [Jeepney](https://sketchfab.com/3d-models/jeepney-0b8bcde5df19458da9fa5606989b1e7d) by Maclin Macalindong
- [Lowpoly Traysikel/Tricycle](https://sketchfab.com/3d-models/lowpoly-traysikeltricycle-08cb15a0c57748f793e0ead5e5095722) by Joshua Rei
- [Coconut Palm](https://sketchfab.com/3d-models/coconut-palm-26e787f2ff2e4c0fb004c3b0210805a3) and [Banana Plant](https://sketchfab.com/3d-models/banana-plant-85695b82c7ba4b3497a663616cc3bf25) by evolveduk
- [Electric Scooter](https://sketchfab.com/3d-models/electric-scooter-97ce811fbdd144c6a4f3b7912f4b1bc2) by Rzyas
- [2004 Yamaha Vino 50](https://sketchfab.com/3d-models/2004-yamaha-vino-50-xc50rsa26j5st-46780b20bca2462e95d314227623ae66) by jmadden64
- [Motorbebek](https://sketchfab.com/3d-models/motorbebek-a59358c2126348729e41d400492b0fb4) by alfinabil03
- [LCT 3000 '07](https://sketchfab.com/3d-models/lct-3000-07-low-poly-model-3be03b6a43aa41898c9ca806b8787052) by Daniel Zhabotinsky
- [Flatbed Truck](https://sketchfab.com/3d-models/flatbed-truck-free-low-poly-2918070d8a8a4f6d957c7cd092ddfe75) by xabokhlo
- [Japanese Dump Truck](https://sketchfab.com/3d-models/japanese-dump-truck-bdd68dcc73be430dbffff61017c95fb8) by Pavel Gorbachev

## Touch controls

`src/touch.js`, styled in `index.html`. They appear on phones, and on other devices once a finger is used. Left thumb slides to lean, wherever it lands; brake and gas are on the right, and higher up is harder. The menu pauses the ride.

## Speed

The number of separate draws matters most, above all on phones. Distant ground is merged into blocks (`mergeFar` in `world.js`), distant trees are one mesh per map square (`pictures`), hidden things leave the scene (`show`), map squares are built a little per frame (the `*make…` generators), the sky is drawn last, and parts of vehicles that would cover a pixel or two are skipped (`trim` in `traffic.js`). The game lowers the resolution by itself only while that really helps.
