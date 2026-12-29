export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function dampAngle(current: number, target: number, maxStep: number) {
  const d = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  if (Math.abs(d) <= maxStep) return target;
  return current + Math.sign(d) * maxStep;
}

export function angNorm(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** yaw 0 faces world −Z. +yaw turns the nose toward −X (left on a chase cam). */
export function forwardFromYaw(yaw: number) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

export function rightFromYaw(yaw: number) {
  return { x: Math.cos(yaw), z: -Math.sin(yaw) };
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
