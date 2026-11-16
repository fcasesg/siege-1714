// Every number you might want to tune lives here.
// Distances are in metres, times in seconds, angles in radians.
export const config = {
  render: {
    maxPixelRatio: 1.5, // caps sharpness on high-resolution screens to keep the frame rate up
  },
  world: {
    fogColor: 0x141b26, // cold pre-dawn blue-black
    fogDensity: 0.02, // higher = thicker fog, shorter view distance
    groundSize: 160,
  },
  arena: {
    width: 26, // open ground between the two rows of houses
    depth: 40, // from the city wall back to the barricade
    breachWidth: 20, // the gap blown in the wall
    wallHeight: 10,
    wallThickness: 3.5,
    houseHeight: 13, // how tall the house models stand, in metres
    skyLight: 2.6, // soft cold light from everywhere
    dawnLight: 3.0, // low cold light from beyond the wall; casts the long shadows
  },
  fire: {
    color: 0xff9448,
    intensity: 90, // brightness of the firelight
    reach: 26, // how far firelight carries
  },
  camera: {
    fov: 55, // field of view in degrees
    distance: 4.2, // how far behind the hero
    height: 1.6, // the point on the hero the camera looks at (about chest height)
    pitch: 0.35, // starting tilt, looking slightly down
    minPitch: -0.2,
    maxPitch: 1.1,
    mouseSensitivity: 0.0025,
    followLag: 12, // higher = camera snaps to the hero faster
  },
  hero: {
    runSpeed: 5.0,
    turnSpeed: 14, // how fast the hero turns to face where he moves
    radius: 0.4,
  },
  // The sickle in the hero's right hand.
  sickle: {
    length: 0.42, // tip to butt, in metres
    gripAt: [-0.336, 0.144], // where the hand holds it, measured on the model file
    offset: [0, 0.08, -0.03], // where the grip sits relative to the wrist
    rotation: [0, 0.8, Math.PI / 2], // how the sickle is turned in the hand
  },
  // The scythe: carried on his back, taken in hand for the heavy attack.
  scythe: {
    length: 1.6, // butt to blade tip, in metres
    gripAt: [0.151, 0.075], // the handle bar nearer the blade: his right hand holds this one
    handleGap: 0.52, // distance back along the shaft to the other handle bar, for his left hand
    offset: [0, 0.1, -0.04], // seats the handle across the palm, clear of the wrist
    rotation: [0.692, 0.068, -0.5], // how it sits in the hand outside the level part of the swing
    back: { offset: [0.25, -0.18, -0.12], rotation: [0, 0, 0.9], gripAt: [-0.156, 0.04] }, // how it lies across his back
  },
  // Heavy attack: a slow, level sweep of the scythe held in both hands. It hits
  // everyone around him hard, but he has to wind up first and cannot roll out of it.
  heavy: {
    clip: 'Axe_Spin_Attack',
    speed: 0.9, // lower = slower, heavier
    start: 0.1, // where the wind-up starts in the animation
    hit: 0.95, // the moment the blade comes round
    end: 1.7,
    range: 2.4, // longer reach than the sickle
    arc: 2.6, // half-width of the sweep in radians: nearly all the way round
    damage: 4, // one sickle cut does 1
    knockback: 1.4,
    lunge: 1.2,
    level: 1, // 1 = shaft and blade held dead level through the sweep; 0 = follow the wrist
  },
  // Dodge: a roll in the direction you are pressing (or forwards).
  dodge: {
    clip: 'Roll_Dodge',
    speed: 1.7,
    start: 0.3,
    end: 1.45,
    distance: 4.0, // metres covered by the roll
    cooldown: 0.25, // pause before he can roll again
  },
  // The soldier's musket with fixed bayonet.
  musket: {
    length: 1.9, // butt to bayonet tip, in metres
    gripBehindMiddle: 0.58, // the right hand holds it this far behind the middle
    forward: 0, // slide the gun forward (+) or back (-) through the hands
    raise: 0, // lift (+) or lower (-) the gun in the hands
    roll: 0, // twist the gun about its own length
  },
  // Fast attack: three chained sickle cuts, all taken from one animation.
  combo: {
    clip: 'Triple_Combo_Attack',
    speed: 1.35, // playback speed; higher = snappier cuts
    // For each cut: where it starts in the animation, the moment the blade lands, and where it ends.
    cuts: [
      { start: 0.35, hit: 0.8, end: 1.05 },
      { start: 1.05, hit: 1.55, end: 1.85 },
      { start: 1.85, hit: 2.3, end: 2.7 },
    ],
    range: 1.9, // how far the blade reaches
    arc: 1.1, // half-width of the cut, in radians (about 60 degrees each side)
    damage: 1,
    lunge: 2.2, // forward step speed just before each cut lands
    aimAssist: 3.5, // the hero turns toward a soldier this close when he attacks
    knockback: 0.35, // how far a hit soldier is shoved
  },
  // "Feel": the small tricks that make a hit look and feel heavy.
  feel: {
    hitStop: 0.05, // seconds the fight freezes when a cut lands
    finisherHitStop: 0.1, // longer freeze on the third cut
    shake: 0.03, // how far the camera jolts on a hit, in metres
    finisherShake: 0.07,
    flash: 0, // seconds the soldier glows pale after being hit (off: the owner found it unrealistic)
    blood: 6, // droplets per hit
    finisherKnockback: 0.9, // the third cut shoves much further
  },
  soldier: {
    health: 6,
    radius: 0.4,
    turnSpeed: 1.0, // playback speed of his turning animation
    turnStart: 0.7, // he only turns once the hero is this far off his front (about 40 degrees)
    respawnDelay: 4, // seconds after dying before a fresh one appears
  },
};
