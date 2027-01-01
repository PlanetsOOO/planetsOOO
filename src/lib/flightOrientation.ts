import * as THREE from "three";

/**
 * 6DOF craft orientation — Elite Dangerous (flight assist off) / Freespace /
 * Descent: mouse pitches and yaws around the craft’s local axes, roll around
 * the nose. No world-up, no pitch clamp, so the view never “orbits a pole.”
 *
 * Scenic / idle / autopilot still use YXZ Euler in `navigation.ts`.
 */

const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _yawQ = new THREE.Quaternion();
const _pitchQ = new THREE.Quaternion();
const _rollQ = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

export function orientationFromEuler(
  target: THREE.Quaternion,
  yaw: number,
  pitch: number,
  roll: number,
): THREE.Quaternion {
  return target.setFromEuler(_euler.set(pitch, yaw, roll, "YXZ"));
}

export function eulerFromOrientation(orientation: THREE.Quaternion): {
  yaw: number;
  pitch: number;
  roll: number;
} {
  _euler.setFromQuaternion(orientation, "YXZ");
  return { yaw: _euler.y, pitch: _euler.x, roll: _euler.z };
}

/** Mouse / stick look — local yaw (up) then local pitch (right). */
export function applyLocalLookDelta(
  orientation: THREE.Quaternion,
  deltaX: number,
  deltaY: number,
  sensitivity: number,
): void {
  _yawQ.setFromAxisAngle(_axisY, -deltaX * sensitivity);
  _pitchQ.setFromAxisAngle(_axisX, -deltaY * sensitivity);
  orientation.multiply(_yawQ).multiply(_pitchQ).normalize();
}

/** Keyboard roll around the nose (camera local +Z). */
export function applyLocalRollDelta(
  orientation: THREE.Quaternion,
  deltaRoll: number,
): void {
  if (deltaRoll === 0) return;
  _rollQ.setFromAxisAngle(_axisZ, deltaRoll);
  orientation.multiply(_rollQ).normalize();
}

export function applyOrientationToCamera(
  camera: THREE.Camera,
  orientation: THREE.Quaternion,
): void {
  camera.quaternion.copy(orientation);
}

export function localFlightAxes(
  orientation: THREE.Quaternion,
  forward: THREE.Vector3,
  right: THREE.Vector3,
  up: THREE.Vector3,
): void {
  forward.set(0, 0, -1).applyQuaternion(orientation).normalize();
  right.set(1, 0, 0).applyQuaternion(orientation).normalize();
  up.set(0, 1, 0).applyQuaternion(orientation).normalize();
}

/**
 * Bank vs world/ecliptic horizon for HUD. Euler Z gimbal-jumps near vertical;
 * this stays a continuous “wings level” cue.
 */
export function horizonBankFromOrientation(
  orientation: THREE.Quaternion,
): number {
  _right.set(1, 0, 0).applyQuaternion(orientation);
  _up.set(0, 1, 0).applyQuaternion(orientation);
  return Math.atan2(_right.y, _up.y);
}
