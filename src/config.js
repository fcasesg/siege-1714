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
};
