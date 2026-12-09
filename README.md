# Siege 1714

A third-person hack-and-slash browser game, set during an alternate-history siege of Barcelona in 1714. You hold the breach in the city wall against endless waves of Bourbon infantry, under cannon fire, for as long as you can.

This is a personal project. I am a product manager, not a game developer, and built it by directing AI coding agents (Claude Code) in small steps. I used it to learn how far AI can take a non-engineer on a real 3D project. I made the characters, weapons and props myself with image generation and Meshy (image to 3D, rigging and animation).

## What is in it

- An opening cutscene where a mine blows the wall in, then an endless assault that builds to 50 soldiers
- Melee combat with two sickles, a four-cut combo, a spinning power move and a dodge roll
- Soldiers that run, fire volleys, thrust with bayonets and go round cover rather than through it
- A bombardment with warning shadows, flying stone and camera shake
- A "Fury" mode after five quick kills, and allied militia who join as you hold out
- A score screen (soldiers fallen and time held), with your best kept in the browser
- Performance tuning: compressed textures, cheaper shadows, reduced animation updates off screen and resolution that adapts to the frame rate

## Controls

- WASD to move
- Left click (or J) for the combo
- Right click (or K) for the spinning power move
- Space to dodge roll
- P or Esc to pause

## Run it locally

You need Node.js.

```
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173.

## Built with

- three.js for 3D rendering, Vite for the build, lil-gui for the live tuning panel
- Claude Code for the code, directed through plain-language plans and playtest feedback
- Meshy for characters, weapons and props; Poly Haven for surface textures (CC0)

Every downloaded asset and its licence is listed in [CREDITS.md](CREDITS.md). `NEXT.md` is the running handover log between AI sessions, kept as it was written.
