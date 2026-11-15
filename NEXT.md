# Handover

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

## Current task: first battle, the Santa Clara breach, 11 Sept 1714
Full plan with risks: /Users/fcases/.claude/plans/read-next-md-challenge-the-lazy-sunset.md

How to run: `npm run dev`, then open http://localhost:5173

Controls (default, owner may change)
- Mouse turns the camera (click to capture the pointer, Esc to release).
- WASD moves relative to the camera.
- Left click = sickle combo, right click = scythe sweep, space = dodge.

Build steps (tick as done)
- [x] 0. Rewrite the notes
- [ ] 1. Characters. Owner rejected the free Quaternius packs (look too stylised). New route: owner generates one clean front-view concept picture per character with an image generator (prompts given in chat, based on the owner's reference paintings and uniform notes), runs it through an AI image-to-3D tool (start with Meshy; compare Tripo and Rodin), downloads a rigged, animated GLB into assets-src/. Test the hero end to end first. Weapons (sickle, scythe, musket with bayonet) are separate objects, never part of the character picture; owner generates them the same way. Owner's hero and Bourbon soldier concept pictures are approved. Needed now: Segador, Bourbon line infantryman (off-white coat, red cuffs, black tricorn, white cockade). Also needed (owner decision: the hero must not fight alone): Coronela defenders as allies (blue coat, red cuffs/breeches/stockings, yellow-red cockade).
- [x] 2. Empty stage: project setup, ground, sky, frame-rate counter
- [ ] 3. Hero in the world: body, idle and run, third-person camera (camera and WASD done with a stand-in capsule; real body waits for the downloads)
- [ ] 4. The breach, dark. Second version after the owner said the first looked unrealistic and not like Barcelona: free photo textures (Poly Haven, CC0, listed in CREDITS.md), sandstone city wall with battlements and a gap, rubble, tall narrow houses (stone ground floor, arched doors, shutters, iron balconies, top gallery, low terracotta roofs), back street with barricade, Gothic bell tower over the roofs, two fires, dawn sky. Walls block hero and camera. Waiting for the owner's verdict. Known weak spots: plaster looks grey and patchy, flames are simple cones, no smoke yet.
- [ ] 5. Sickle combo on one standing soldier
- [ ] 6. Feel pack + tuning panel
- [ ] 7. Dodge and scythe sweep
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
