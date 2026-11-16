import * as THREE from 'three';

// Bends an arm (or leg) so that its end reaches a point in the world: used to
// put the hero's left hand on the scythe. `upper`, `lower` and `end` are the
// shoulder, elbow and hand bones. `weight` 0 leaves the arm as animated, 1 puts
// the hand exactly on the target (or as near as the arm's length allows).
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const t = new THREE.Vector3();
const ab = new THREE.Vector3();
const ac = new THREE.Vector3();
const at = new THREE.Vector3();
const cb = new THREE.Vector3();
const bendAxis = new THREE.Vector3();
const swingAxis = new THREE.Vector3();
const local = new THREE.Vector3();
const worldQ = new THREE.Quaternion();
const r0 = new THREE.Quaternion();
const r1 = new THREE.Quaternion();
const r2 = new THREE.Quaternion();
const clampAcos = (x) => Math.acos(Math.min(1, Math.max(-1, x)));

export function reachWithArm(upper, lower, end, target, weight = 1) {
  if (weight <= 0) return;
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);
  t.copy(c).lerp(target, weight);

  const lab = a.distanceTo(b);
  const lcb = b.distanceTo(c);
  const lat = Math.min(Math.max(a.distanceTo(t), 0.01), (lab + lcb) * 0.999);

  ab.subVectors(b, a).normalize();
  ac.subVectors(c, a).normalize();
  at.subVectors(t, a).normalize();
  cb.subVectors(b, c).normalize(); // from hand back to elbow

  // Angles now, and the angles needed for the hand to be `lat` from the shoulder.
  const shoulderNow = clampAcos(ac.dot(ab));
  const elbowNow = clampAcos(ab.dot(cb)); // angle at the elbow between upper and lower arm
  const shoulderWant = clampAcos((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat));
  const elbowWant = clampAcos((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));

  bendAxis.crossVectors(ac, ab);
  if (bendAxis.lengthSq() < 1e-8) bendAxis.set(0, 1, 0);
  bendAxis.normalize();
  swingAxis.crossVectors(ac, at);
  const swingAngle = clampAcos(ac.dot(at));

  // Shoulder: open or close the arm, then swing it towards the target.
  upper.getWorldQuaternion(worldQ).invert();
  r0.setFromAxisAngle(local.copy(bendAxis).applyQuaternion(worldQ).normalize(), shoulderWant - shoulderNow);
  if (swingAxis.lengthSq() > 1e-8) {
    r2.setFromAxisAngle(local.copy(swingAxis).normalize().applyQuaternion(worldQ).normalize(), swingAngle);
  } else r2.identity();
  // Elbow.
  lower.getWorldQuaternion(worldQ).invert();
  r1.setFromAxisAngle(local.copy(bendAxis).applyQuaternion(worldQ).normalize(), elbowWant - elbowNow);

  upper.quaternion.multiply(r0.multiply(r2));
  lower.quaternion.multiply(r1);
  upper.updateWorldMatrix(false, true);
}
