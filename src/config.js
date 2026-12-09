// Every number you might want to tune lives here.
// Distances are in metres, times in seconds, angles in radians.
export const config = {
  render: {
    maxPixelRatio: 1.5, // caps sharpness on high-resolution screens to keep the frame rate up
    minPixelRatio: 1, // the softest the picture may go when the frame rate drops (1 = one pixel per screen point)
  },
  world: {
    fogColor: 0x141b26, // cold pre-dawn blue-black
    fogDensity: 0.02, // higher = thicker fog, shorter view distance
    groundSize: 260, // wide enough to reach under Santa Maria and the streets round it
  },
  arena: {
    width: 26, // open ground between the two rows of houses
    depth: 40, // from the city wall back to the barricade
    breachWidth: 6, // from crumbled end to crumbled end across the breach, at the foot
    breachPath: 1.8, // the clear ground left between the two heaps of fallen stone: the way in, two men abreast
    brokenEnd: 3, // how far the crumbled wall ends reach beyond the breach before the standing wall starts
    brokenEndHeight: 7.5, // the broken wall end stands this high, lower than the wall
    wallHeight: 10,
    wallThickness: 3.5,
    houseHeight: 13, // how tall the house models stand, in metres
    churchSize: 60, // Santa Maria del Mar's longest side, in metres
    churchTurn: 1.59, // turned so its west front (the two towers) faces the square
    barricadeInset: 0.35, // how far inside the front of a barricade's timber its solid edge sits, in metres
    churchSquare: 14, // the open square in front of the church, in metres
    churchLane: 5, // the width of the streets along its sides
    skyLight: 2.6, // soft cold light from everywhere
    dawnLight: 3.0, // low cold light from beyond the wall; casts the long shadows
  },
  // The painted view beyond the wall (assets-src/concepts/panorama.png).
  panorama: {
    radius: 115, // how far out the painted screen hangs from the breach, in metres
    spread: 3.6, // how much of the view it covers, in radians (about 200 degrees)
    horizonInPicture: 0.355, // where the horizon is in the picture, measured up from the bottom
    horizonHeight: 6.5, // the height the painted horizon sits at, in metres: a little above the eye, so the painted camp clears the real ground
    brightness: 0.9, // dims or brightens the picture to sit in the scene's light
    skyFadeFrom: 0.55, // from this height in the picture upwards, its sky fades into the game's sky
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
    runSpeed: 5.8,
    turnSpeed: 14, // how fast the hero turns to face where he moves
    radius: 0.4,
    health: 100,
    regenDelay: 4, // seconds without being hit before his health starts to come back
    regenRate: 9, // health regained per second after that
    crouch: 'CrouchLookAroundBow', // his crouching animation: down low, looking about
    hurtTime: 0.4, // seconds he staggers after a wound, unable to act
    hurtShield: 0.8, // seconds after a wound in which he cannot be wounded again
  },
  // The sickle in the hero's right hand.
  sickle: {
    length: 0.42, // tip to butt, in metres
    gripAt: [-0.336, 0.144], // where the hand holds it, measured on the model file
    offset: [0, 0.08, -0.03], // where the grip sits relative to the wrist
    rotation: [0, 0.8, Math.PI / 2], // how the sickle is turned in the hand
  },
  // The second sickle, in his left hand.
  leftSickle: {
    offset: [0, 0.08, -0.03],
    rotation: [Math.PI, 0.8, -Math.PI / 2], // the exact mirror image of the right hand's grip: cutting edge leads
  },
  // Power move: he whirls right round with both sickles out, cutting everyone
  // within reach three times as the blades come past. Slower to start than a
  // sickle cut, it carries him forward, and he cannot roll out of it.
  heavy: {
    clip: 'Double_Blade_Spin',
    speed: 1.4, // lower = slower, heavier
    start: 0.35, // where the wind-up starts in the animation
    // The three moments a blade comes round (right, left, right) and what each does.
    hits: [{ at: 0.9, damage: 1 }, { at: 1.25, damage: 1 }, { at: 1.55, damage: 2 }],
    end: 1.95,
    range: 2.4, // further than a sickle cut (1.9)
    travel: 2.2, // how fast he moves forward while spinning, in metres per second
    knockback: 1.3, // shove on the last blow
  },
  // Dodge: a roll in the direction you are pressing (or forwards).
  dodge: {
    clip: 'Roll_Dodge',
    speed: 2.1,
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
    simplify: 0.8, // share of the musket model's detail taken away (for speed with many soldiers)
  },
  // Fast attack: four chained cuts, left, right, left, right. The left-hand
  // cuts are mirror images of the right-hand ones.
  combo: {
    clip: 'Triple_Combo_Attack',
    speed: 1.75, // playback speed; higher = snappier cuts
    // For each cut: which hand, where it starts in the animation, the moment the blade lands, and where it ends.
    cuts: [
      { left: true, start: 0.35, hit: 0.8, end: 1.05 },
      { left: false, start: 0.35, hit: 0.8, end: 1.05 },
      { left: true, start: 1.85, hit: 2.3, end: 2.7 },
      { left: false, start: 1.85, hit: 2.3, end: 2.7 },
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
  // The assault: soldiers keep coming through the breach without a break. As one
  // falls another comes in, and the number on the field at once grows as time passes.
  waves: {
    first: 30, // soldiers on the field at the start
    // How many are on the field at once as the assault goes on: [seconds, soldiers].
    // It climbs steadily between these points and never stops: total carnage by the end.
    growth: [[0, 100], [30, 160], [60, 220], [120, 320], [200, 420], [300, 500]],
    // From this many seconds in, the city has fallen elsewhere: some come in from the
    // street behind the square too (only when the player is not looking that way).
    backFrom: 120,
    backShare: 0, // share of new men who come from behind, once they do (off: they could only appear at the barricade)
    firstDelay: 1, // seconds before the first men come in
    spacing: 0.6, // least seconds between one soldier and the next coming through (shrinks as numbers grow)
    fastest: 0.05, // ...down to this, when the assault is at its height
    bodies: 7, // seconds a fallen soldier lies before he is cleared away
    strikers: 3, // how many may be thrusting at the hero at the same moment at the start
    strikersPer: 30, // one more may strike at once for every this many more soldiers on the field
    shotGap: 2.2, // least seconds between one soldier's shot and the next soldier taking aim
    elbowRoom: 1.1, // how close together they may stand
    // How badly they shoot, as the widest angle (in radians) a ball can stray from the aim.
    aimWorst: 0.1, // at the start: about 6 degrees either side, so most shots miss a moving man
    aimImprove: 0.0018, // how much steadier they get each time their number grows
    aimBest: 0.025, // the steadiest they ever get
    pursuers: 3, // this many Bourbons always hunt the hero, wherever he goes
    startBack: 20, // how far beyond the wall the soldiers start their run
    startBackOutside: 65, // ...and when the hero is outside the wall himself, far off in the fog, so he never sees them appear
    // The firing line outside the wall: they never come in, and shoot only at a man who comes out.
    sentries: {
      posts: [-9.5, -5.6, 5.6, 9.5], // where they stand along the battery, left to right
      back: 18.2, // how far beyond the wall they stand (just behind their gabions)
      line: 1.5, // the hero is fair game once he is this far out past the middle of the wall
      aim: 0.03, // how far their shots can stray, in radians: these are steady shots
    },
  },
  // Things a fallen Bourbon may leave behind (Catalan folklore): see src/drops.js.
  drops: {
    chance: 0.07, // share of the hero's kills that leave something
    lineChance: 0.25, // ...for men of a volley line: worth charging them
    weights: { porro: 40, espardenyes: 30, destral: 22, trabuc: 6, timbal: 6 }, // how often each kind, relatively (the trabuc and timbal are rare)
    most: 2, // the most lying about at once (the oldest goes)
    lasts: 18, // seconds one lies there before it is lost
    reach: 1.1, // how close he must walk to pick it up, in metres
  },
  porro: { heal: 45 }, // a long drink: health back, of 100
  // The timbal (Timbaler del Bruc legend): its roll makes the Bourbons nearby think a whole
  // army is coming, and they run. (The legend is from 1808: alt-history in 1714.)
  // It also brings help: a band of militia comes running from the street to fight wherever needed.
  timbal: { radius: 14, lasts: 5, help: 5 }, // metres around the hero, seconds they run, militiamen who come
  espardenyes: { lasts: 20, speed: 1.35 }, // seconds of light feet, and how much faster at everything
  // The destral (axe): a weapon for a while. One heavy chop per click.
  destral: {
    lasts: 20, // seconds before he throws it aside for his sickles
    length: 0.8, // metres, butt to the top of the head
    gripFromButt: 0.25, // how far up the handle from the butt his hand is, in the file's units (it is 1.9 long)
    clip: 'Heavy_Hammer_Swing',
    speed: 2.6, // was 1.5: the chop now lands in about a fifth of a second
    start: 0.95, // where the wind-up starts in the animation (later = shorter wind-up)
    hit: 1.55, // the moment the blade comes down (measured from the hand's speed)
    end: 1.83,
    damage: 6, // a soldier has 6: one chop kills
    range: 2.6,
    arc: 1.5,
    knockback: 2.2,
  },
  // The trabuc (blunderbuss): a few blasts of shot in a wide cone.
  trabuc: {
    shots: 4,
    range: 9, // metres
    arc: 0.38, // half-width of the cone, in radians (about 22 degrees each side)
    damage: 6, // kills a soldier outright
    knockback: 2.2,
    hold: 0.5, // seconds he holds the gun out after a shot
    pose: 'Thrust_Slash', // borrowed: the arm-out moment of a thrust, until a firing animation exists
    poseAt: 0.85,
  },
  // The volley line: now and then a file of Bourbons forms a line across the square and
  // fires together on the word of command. Crouch behind cover, roll, or get out of the way.
  volley: {
    firstAt: 45, // seconds into the assault before the first line
    every: [70, 40], // seconds between lines at the start, and at the latest
    fastestBy: 300, // seconds into the assault when they come most often
    men: 6, // men in the line
    spacing: 1.3, // metres between them
    distance: 9, // how far into the square from the wall the line forms
    ready: 2.2, // seconds between "Apunten!" (aim) and "Fuego!" (fire): the time to take cover
    volleys: 2, // volleys before they break ranks and fight as usual
    reloadWait: 4.6, // seconds between volleys
    damage: 15, // each ball that hits, of the hero's 100
    aim: 0.045, // how far each ball may stray, in radians (about half the balls hit a man standing in the open)
    formFor: 14, // seconds they have to form up before the line fires anyway
  },
  // The opening: the Segador faces the wall, the mine goes off, the breach is made.
  intro: {
    blastAt: 2.2, // seconds before the mine goes off
    handover: 4.6, // when the camera starts to swing in behind the hero
    blend: 1.4, // seconds the swing takes; then the assault begins
    shake: 0.55, // how hard the blast jolts the camera
  },
  // The Coronela militia fighting beside the hero.
  allies: {
    models: ['coronela_militiaman', 'coronela_dark_coat'], // the militia's uniforms (files in public/assets/models)
    // Where they stand, [x, z], in the order they are manned: behind the barricade in the
    // square and the gabions by the cannon first, then a second line across the square.
    posts: [[-6.3, 4.4], [-3.7, 4.4], [7.2, -1.3], [-5.0, 4.6], [2.3, -1.0], [-7.4, 4.8], [5.6, -1.2],
      [-9.5, 9], [9.5, 9], [-2, 10], [3, 10.5], [-6, 13], [6.5, 13], [0, 14.5], [-10, 4],
      [-4, 7.5], [4.5, 7], [-8, 11], [8.5, 11.5], [-1, 12.5], [2.5, 15.5],
      // ...then rank after rank filling the back of the square.
      ...Array.from({ length: 10 * 17 }, (_, i) => [-11.2 + (i % 17) * 1.4, 5.6 + Math.floor(i / 17) * 1.4])],
    base: 40, // militia at the very start, with no Bourbons yet
    ratio: 0.4, // then this many more for each Bourbon on the field (two for every five)
    spawnClear: 14, // fresh men never appear closer than this to the hero, in metres
    leash: 26, // they fight Bourbons this close to their post (from the barricade, that reaches the breach): far off they shoot, close in they use the bayonet
    reinforce: [5, 15], // seconds before a fallen man is replaced, at the start and at the latest
    slowestBy: 300, // seconds into the assault when replacements are slowest
    shotGap: 1.2, // least seconds between one militiaman's shot and the next
    aim: 0.05, // how far their shots may stray, in radians
    bodies: 10, // seconds a fallen militiaman lies before he is cleared away
  },
  // The besiegers' guns firing into the square.
  bombard: {
    firstAfter: 15, // seconds into the assault before the first shot
    every: [20, 7], // seconds between shots at the start, and at the fastest
    fastestBy: 240, // seconds into the assault when they come fastest
    warning: 1.6, // seconds the falling ball's shadow shows before it lands: the time to get clear
    radius: 3.2, // how far from where it lands it hurts, in metres
    heroDamage: 55, // of the hero's 100, at the very middle (less towards the edge)
    soldierDamage: 7, // a soldier at the middle is killed outright (he has 6)
    aimAtHero: 0.5, // share of shots that fall near the hero
    nearHero: 5, // how far from him those can land
    solidStone: 0.12, // a fallen stone this big (half its width, in metres) or more is solid: you go round or over it, not through
  },
  // Battle-hardened: the quatre barres. Each bar is won by kills and makes him faster
  // in everything; a bar is lost each time he is badly hurt.
  hardened: {
    killsPerBar: 25, // kills by the hero to win the next bar
    speedPerBar: 0.08, // how much faster each bar makes him (8%)
    loseBelow: 1 / 3, // a bar is lost when his health falls below this share...
    rearmAbove: 2 / 3, // ...and can only be lost again once he has healed above this share
  },
  // "Desperta ferro!" (awake, iron!), the Almogàvers' battle cry: cut men down fast enough
  // and for a few seconds he is faster and hits harder. Called `fury` in the code.
  // Crowds: how the many soldiers are kept affordable to draw and to run.
  crowd: {
    fullDetail: 9, // soldiers closer than this to the hero are drawn as themselves; beyond, in the crowd batch
    closeUp: 14, // at most this many men, the nearest to the hero, are drawn as themselves
    bars: 24, // health bars show over this many men nearest the hero
    capacity: 700, // most men of one uniform the crowd batch can draw
    musketTriangles: 300, // and his musket to this many
    thinError: 0.025, // but no corner moves more than this share of his height in the thinning (about 4 cm)
    nearRanks: 40, // the nearest this many men in the crowd keep the careful lighter body; everyone further off, the heavily thinned one
    farBodyTriangles: 1200, // a far man's body
    farMusketTriangles: 120, // and his musket
    farThinError: 0.05, // about 9 cm: invisible on a man a few dozen pixels tall
    lightKeep: 0.1, // the lighter body keeps this share of the vertices
    lightHouse: 0.15, // the houses behind the edges keep this share of their vertices
  },
  // Finding the way through the streets (nav.js).
  nav: {
    refresh: 0.4, // seconds between updates of the way to the hero
    bounds: { minX: -130, maxX: 45, minZ: -48, maxZ: 75 }, // the part of the town worked out
  },
  // The music (Els Segadors).
  music: {
    volume: 0.35,
  },
  fury: {
    kills: 5, // this many kills...
    within: 8, // ...within this many seconds sets it off
    lasts: 8, // seconds it lasts
    speed: 1.25, // how much faster he moves and strikes
    damage: 2, // how much harder his blows land
  },
  soldier: {
    health: 6,
    radius: 0.4,
    turnSpeed: 1.0, // playback speed of his turning animation
    turnStart: 0.7, // he only turns once the hero is this far off his front (about 40 degrees)
    respawnDelay: 4, // seconds after dying before a fresh one appears
    // His bayonet attack: he closes in, stops, draws back, then lunges.
    walkSpeed: 3.3, // how fast he runs at the hero, in metres per second (the run animation's own pace is 2.8)
    enterSpeed: 3.7, // how fast he runs in through the breach
    backSpeed: 1.2, // how fast he gives ground when the hero is on top of him
    closest: 1.35, // his lunge stops this far short of the hero
    attackRange: 2.3, // he stops and prepares the thrust at this distance
    windup: 0.5, // seconds he draws back before the lunge: the warning to roll
    lungeTime: 0.25, // seconds the lunge lasts
    lungeSpeed: 6.5, // how fast he drives forward in the lunge
    reach: 1.9, // how far in front of him the bayonet wounds
    aim: 0.45, // half-width of the thrust in radians (about 25 degrees each side)
    damage: 14, // of the hero's 100 health
    recover: 0.8, // seconds he is off balance after a thrust: the moment to hit him
    rest: [0.3, 0.9], // shortest and longest pause before he attacks again
    thrust: 0.45, // how far he drives the musket forward through his hands in the lunge, in metres
    // His musket shot, used when the hero is too far off to charge.
    shot: {
      farthest: 30, // beyond this many metres he does not shoot but comes after the hero
      range: 9, // he fires only when the hero is further away than this
      aimTime: 1.5, // seconds he takes aim before firing: the warning
      lockTime: 0.3, // for this long before the shot his aim no longer follows the hero
      spread: 0.55, // the ball hits if it passes within this many metres of the hero
      damage: 22, // of the hero's 100 health
      reloadSpeed: 0.8, // playback speed of his reloading (the animation is 3.3 s long)
    },
  },
};
