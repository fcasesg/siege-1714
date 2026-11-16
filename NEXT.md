# Handover

## Start here next session
State on 2026-11-16 (second session): the game runs (`npm run dev`, then http://localhost:5173). You run around the Bretxa Reial square as the Segador and can fight: left click (or the J key) is a three-cut sickle combo, click again during a cut to chain the next. One practice soldier stands in the square, flinches when hit, dies after 6 cuts and comes back after 4 seconds. The sickle is the owner's Meshy model; the soldier is now the real Bourbon infantryman from Meshy (`bourbon_infantryman.glb`, arrived 2026-11-16; 65 bones with fingers, where the Segador has 24, and cost 15 credits to generate). Combat numbers (speed, reach, timing of each cut) are in `src/config.js` under `combo`. The three cuts are slices of one animation, Triple_Combo_Attack; the blade lands at 0.8, 1.55 and 2.3 seconds into it (measured from the hand's speed). All work is committed.

Meshy recipe that works (owner is on the Pro plan; downloads and the full animation library need Pro):
- Image to 3D in Agent mode: attach the picture, "Turn this image into a 3D model using Meshy T2.5 (Smart Topology). Set the face count to 30,000 and generate PBR textures." Cost about 5 credits.
- Rig: accept centred, facing front, 1.75 m. Markers: chin on the chin; GROIN AT BELT/HIP HEIGHT (as in Meshy's orc example), not where the legs split. Placing it low gave a broken rig.
- Animate section (left sidebar): search a motion name, hover the card, "+ Add". Adding cost no credits. At least 20 animations fit on one model. An occasional "Fail to add animation" error is a one-off; retry or pick another variant.
- Download: format glb, skeleton template Mixamo, Animation "All Added", Single file on, Rigged Character on.
- The file has Mixamo bone names (mixamorig:Hips ... RightHand), 24 bones, no fingers. Owner feedback fixed same day: sickle redrawn to the outline of `sickle.png` and held so the blade stays clear of the trousers; soft ground shadows under characters (`addContactShadow` in `src/character.js`) because they looked like they floated in shade (feet were in fact on the ground). Blade material note: high metalness renders black here because the scene has no reflection map.
- All Meshy characters should share this skeleton, so animations can probably be reused across characters in the game (not tested yet).

Owner's next jobs in Meshy, in this order:
1. DONE (2026-11-16): six houses and three wall pieces from Meshy. They look good in the game; the code-built houses and wall are gone (`src/arena.js`: `house`, `row`, `modelCopy`; shared loader in `src/models.js`). Building files come about 1 unit tall with the front facing +z. Houses are placed in rows and stretched slightly in width so each row ends without a gap; an unseen block per house stops the hero and camera. The wall models sit mostly hidden behind the house rows; the breach edge, stumps, rubble and tower of Sant Joan are still code-built sandstone. `wall_broken_end.glb` is copied in but not placed. Owner's verdict on the houses: broken, polygonal shards and bad joins. Cause found: the two merchant house meshes (`house_merchant_a/b.glb`) came out of Meshy with large folded triangles sticking out of the facade (the concept pictures are clean, and flat shading did not remove them, so it is the mesh). They are taken out of the rows until regenerated (list `BROKEN` in `src/arena.js`); rows now use only the two artisan houses, mirrored at random and overlapped 4% to close the joins, so repetition is obvious. Fix that worked (2026-11-16): regenerate with the standard mesh (not Smart Topology), which comes out at about 2 million triangles and 85 MB, then use Meshy's Remesh: Fixed, Custom 60000, Triangle (0 credits). `house_merchant_b.glb` redone this way is clean and back in the rows (60,504 triangles, but 56 MB because of 4K textures). `house_merchant_a` followed (62,056 triangles, 53 MB) and all four intact house models are in the rows again. The 2-million-triangle originals of both are in `assets-src/models/`. Houses are now scaled to a common height (`config.arena.houseHeight`) because the new files are a different size from the old ones. Use this recipe for all future buildings. `house_damaged_b.glb` has the same Smart Topology fault (folded black triangles across the front) and is left out (list `BROKEN`) until the owner redoes it; `house_artisan_a` and `house_artisan_b` have a mild version (doors looked glazed, folds on fronts and sides); flat shading on the three old Smart Topology houses (`src/arena.js`) hides most of it, but regenerating them is the real fix. The code-built loose rocks in the breach are removed (they rendered as black lumps). Still code-built and crude: the two fires (cones on black logs). Frame rate read 42 to 47 in a test tab after the 60k houses went in (another game tab may have been open); check, and if real, cut shadow cost or house triangles. Watch: public/assets/models is now about 120 MB (each Meshy file is 7 to 10 MB, mostly textures); shrink textures before any public build.
2. DONE (2026-11-16): sickle, scythe, musket with bayonet. Meshy weapon files come about 1 m long, lying along X, and turned half a circle compared with the picture (the code turns them back in `src/weapons.js`). Their metal is fully metallic and renders black here (no reflection map), so `loadProp` caps metalness at 0.35. Sickle is in the hero's hand; the musket is lined up between the soldier's two hands in his guard pose (`holdInBothHands`), fine-tune numbers in `config.musket`. The soldier's guard is the first moment of Rifle_Turn_Left held still (he has no looping rifle idle); he turns with Rifle_Turn_Left / Rifle_Aim_Turn_Right. Scythe file is copied in but not used until step 7.
3. DONE: Bourbon infantryman. Design agreed with owner: each soldier fires his musket once while approaching, then charges with the bayonet (one shot is realistic for a 1714 reload). Build the bayonet fight first, the shot after waves. No plain standing-shot animation was found; build it from Rifle_Aim_Turn_Right.
4. DONE (2026-11-16): tower ruin, rubble slope, barricade, gabions, cannon, all good quality and placed with `placeModel` in `src/arena.js`. The code-built tower, wall stumps, stepped wall edges, fallen blocks and crate barricade are removed. Not checked: the breach seen straight on from the square, which way the cannon barrel points, and whether the rubble slopes rise towards the wall. Still to come from the owner: regenerated merchant houses, then the defenders (Coronela, Miquelet, city regiment).

Soldier turning (2026-11-16): instant lock-on looked fake to the owner, and walking on the spot looked worse. The owner re-downloaded the soldier with Idle_Turn_Left, Idle_Turn_Right and Idle_Step_Turn_Left (no strafe animations were added). He now turns with those: `loadCharacter` strips the hip swing out of any clip with "Turn" in its name and the game rotates the whole character by the same curve (`character.turnProgress`), scaled to the angle needed. Still missing for circling the hero in step 8: strafe left / strafe right.

Pictures to regenerate before the 3D step (pose will confuse rigging): `miquelet_revised.png` (holding weapons, turned) and `city_regiment_soldier.png` (turned, arms down). Both need empty hands, facing front, arms slightly out.

All 25 concept pictures are in `assets-src/concepts/`; originals of the 3D files go in `assets-src/models/` (neither folder is in git, do not delete). Files the game uses are copied to `public/assets/models/`.

Claude's next jobs: step 8 (soldier attacks with the bayonet, hero health, death, restart). Done already: step 7, dodge (Roll_Dodge) and the scythe sweep (candidates: Axe_Spin_Attack, swing peaks at 0.9 s; Charged_Slash, peaks at 1.2 s). Swap in the real sickle, scythe and infantryman when they arrive; replace code-built buildings with generated pieces.

## Decided (2026-11-15)
- Setting: 1714 siege of Barcelona. Historically realistic in setting, uniforms, weapons and place.
- Camera: behind and above the hero, a few metres back (third-person action-adventure). Not top-down, not tight over-the-shoulder.
- Look: plain dark atmosphere. Firelight, smoke, deep shadows, cold dawn. No painterly filter.
- Characters: realistic proportions, downloaded and properly animated. Period dressing (tricorn, coat colour, musket, red cap, sickle, scythe) made by code and attached.
- Hero: the Segador. A Catalan harvester who came inside the walls and fights with his tools.
  - Fast attack: sickle, three quick chained cuts.
  - Heavy attack: long scythe, a wide sweep with more reach than a bayonet.
  - Look: work clothes and red cap. Never a hooded grim reaper.
  - Later: a Miquelet-style pistol as a slow special shot.
- Accuracy note on the hero: the reaper is a real Catalan resistance symbol (1640 revolt, the anthem "Els Segadors"). A scythe fighter at the 1714 breach is our invention (alternate history). Everything around him stays accurate.
- Owner's taste (mood and camera inspiration only, nothing copied): third-person, dark, atmospheric action-adventure games set in believable places.
- Dropped: the first brief (top-down, mouse-cursor aiming, code-only painted art), sabre + dagger, medieval, Almogavers, fighting Moors, the runner idea, stealth.

- Scope: stay inside Barcelona's walls. Compressed old city, traced from siege-era maps.
- Structure: mission to mission, with a small hub (e.g. Placa del Born) between missions showing siege state. Hub grows into the full city, district by district; bombardment changes the map over time.
- Tech: browser, Vite + Three.js, plain JavaScript. Tuning panel with lil-gui. Downloaded assets allowed if free to use; every one listed in CREDITS.md.

## Research notes (2026-11-15, Wikipedia level)
- Final assault began 4:30 am on 11 Sept 1714, between the Portal Nou, Santa Clara and Llevant bastions. Defenders were mainly the Coronela (guild militia) with muskets and bayonets.
- Miquelets carried a light Catalan musket, sabre and pistols. No source found for a dagger.
- Moragues was never inside Barcelona during the siege. Guerrillas in Vic/Lluçanès pulled Bourbon troops away. Sea blockade was weak; Mallorca convoys got through.
- Characters: Quaternius Universal Animation Library 1 and 2 are CC0 and in glTF. Mixamo is the fallback but its terms restrict handing out raw files, so keep it out of any public build.

## Current task: first battle, the Bretxa Reial, 11 Sept 1714
Place decided by owner (2026-11-15): the Bretxa Reial, the main breach in the wall between the Santa Clara and Portal Nou bastions, where the bombardment also brought down the tower of Sant Joan. Owner said we were overthinking the place: stop rebuilding it and move on to characters and combat.
Full plan with risks: /Users/fcases/.claude/plans/read-next-md-challenge-the-lazy-sunset.md

How to run: `npm run dev`, then open http://localhost:5173

Controls (default, owner may change)
- Mouse turns the camera (click to capture the pointer, Esc to release).
- WASD moves relative to the camera.
- Left click = sickle combo, right click = scythe sweep, space = dodge.

Build steps (tick as done)
- [x] 0. Rewrite the notes
- [ ] 1. Characters. Owner rejected the free Quaternius packs (look too stylised). New route: owner generates one clean front-view concept picture per character with an image generator (prompts given in chat, based on the owner's reference paintings and uniform notes), runs it through an AI image-to-3D tool (start with Meshy; compare Tripo and Rodin), downloads a rigged, animated GLB into assets-src/. Test the hero end to end first. Weapons (sickle, scythe, musket with bayonet) are separate objects, never part of the character picture; owner generates them the same way. Owner's concept pictures exist for all of these and are saved in assets-src/concepts/ (segador, bourbon_infantryman, coronela_militiaman, miquelet, sickle, scythe, bayonet, musket_1710, musket_with_bayonet). None has been converted to 3D yet; that is the next thing needed from the owner. Needed now: Segador, Bourbon line infantryman (off-white coat, red cuffs, black tricorn, white cockade). Also needed (owner decision: the hero must not fight alone): Coronela defenders as allies (blue coat, red cuffs/breeches/stockings, yellow-red cockade).
- [x] 2. Empty stage: project setup, ground, sky, frame-rate counter
- [x] 3. Hero in the world: the Segador model with idle and run, third-person camera
- [~] 4. The place (houses and wall now use the owner's Meshy models, 2026-11-16; owner's verdict pending). Owner's bar: not "feels like Barcelona" but "is it". Third version: the Santa Clara corner rebuilt from sources. Houses on the east and west sides (the owner rejected a convent church built on the east side: it made the look worse; do not bring it back). North is the sandstone city wall with a 20 m breach (the Bretxa Reial), low wall stumps across it, and the ruined stump of the tower of Sant Joan at its west edge. Santa Maria del Mar's twin towers on the south-west skyline. Free photo textures (CREDITS.md). Owner's verdict (2026-11-15): still does not look like Barcelona. Decision: stop improving code-built buildings; the owner will generate building and prop pieces the same way as the characters (picture, then image-to-3D), and the code version stays as a rough stand-in until they arrive. Weak spots: plaster grey and patchy, flames are cones, no smoke, facades are simple.
  - Sources (copies in assets-src/reference/, not in git): Wikimedia Commons category "Scale model of Barcelona (Born Centre Cultural)" (museum model of the city in 1700; photo 08 is the Santa Clara church and convent, 07 Santa Maria del Mar); "Setge de Barcelona per les tropes de Felip V, 1714.jpg" (engraving from the attackers' side: bastion, square tower, skyline); "Plan siege barcelone 1714.jpg" (city plan).
  - Fact to remember: the whole Ribera quarter behind the breach, including the convent, was demolished after 1714 for the Ciutadella. It cannot be photographed; Google Maps shows the modern city and its images cannot be used in the game anyway. The main breach (Bretxa Reial) was over 100 m long.
- [x] 5. Sickle combo on one standing soldier (stand-in sickle and soldier; owner has not played it yet)
- [x] 6. Feel pack + tuning panel: freeze on hit, camera shake, pale flash, blood droplets, bigger shove and freeze on the third cut; "Tuning" panel top right (press Esc to free the mouse first). Slider values reset on reload; keepers get copied into `src/config.js`. Owner's verdict on the first version: the white flash and the blood spray looked unrealistic. Now: flash off, blood is a few small dark drops along the cut that leave stains on the cobbles, freeze and shake reduced. Keep hit effects restrained and physical; no glows.
- [x] 7. Dodge and scythe sweep (2026-11-16). Space rolls 4 m the way the keys point (forwards with no key), cancels any attack, and sets `hero.invulnerable` for step 8. Right click (or K) is the scythe sweep: Axe_Spin_Attack, reach 2.9 m, nearly all round, 3 damage, big shove. The scythe hangs on his back (Spine2 bone) and moves to his right hand for the sweep while the sickle is hidden. Numbers in `config.heavy`, `config.dodge`, `config.scythe`; sliders in the Tuning panel. Tested from code only; owner has not played it. Owner feedback applied: scythe shortened to 1.6 m, tilted in the hand so the shaft is level at the moment of the sweep, and laid diagonally against his back (it was floating and too upright). Second round: grip moved near the butt for reach, shaft seated in the palm, blade end angled further forward and down. Third round: during the sweep the scythe no longer follows the wrist; `levelScythe` in `src/hero.js` holds the shaft level, pointing straight out from his body, with the blade flat and leading (`config.heavy.level`, slider "held level"). A code-built leather strap across his chest (`createStrap`) carries the scythe on his back, which was raised to sit between the shoulder blades. Known limit: the Segador's skeleton has no finger bones (24 bones; the Bourbon has 65 with fingers), so his hand stays open and can never visibly close round a shaft; the cure is to rig him again in Meshy and re-add his 20 animations. Unchecked: how the roll and the sweep look in motion.
- [ ] 8. One bayonet soldier, hero health, death, restart
- [ ] 9. Waves (2–3 attack at once; soldiers out of view attack less)
- [ ] 9b. Allies: a small group of Coronela militia fighting beside the hero
- [ ] 10. Sound and atmosphere
- [ ] 11. Playtest and wrap

Later: hard lock-on, pistol, parry, musket volleys, grenades, officers.

Pass criteria (judged by owner after playing)
1. Dark and atmospheric; feels like a place, not a prototype.
2. Smooth, no lag.
3. Fighting the waves is fun for 5 minutes.
4. Record total cost from /cost here at the end.
