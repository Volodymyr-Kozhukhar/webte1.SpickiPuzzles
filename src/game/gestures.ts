export type GesturePermission = {
  orientation: boolean;
  motion: boolean;
};

type GestureHandlers = {
  onShowSolution: () => void;
  onReset: () => void;
  isEnabled?: () => boolean;
  subscribeToContextChange?: (clear: () => void) => () => void;
};

type BrowserWindow = Window & typeof globalThis;
type SensorConstructor = {
  prototype: Event;
  requestPermission?: () => Promise<PermissionState>;
};
type Vector = { x: number; y: number; z: number };

const tiltThreshold = -30;
const tiltNeutralZone = 12;
const tiltHoldMs = 180;
const shakeThreshold = 12;
const shakeReleaseThreshold = 5;
const shakeMinGapMs = 150;
const shakeMaxGapMs = 750;
const cooldownMs = 900;

async function requestSensor(sensor: SensorConstructor | undefined): Promise<boolean> {
  if (!sensor) return false;
  if (!sensor.requestPermission) return true;
  try {
    return await sensor.requestPermission() === "granted";
  } catch {
    return false;
  }
}

// Call directly from the gesture-enable button to preserve user activation.
export async function requestGesturePermission(target: BrowserWindow = window): Promise<GesturePermission> {
  if (!target.isSecureContext) return { orientation: false, motion: false };
  const [orientation, motion] = await Promise.all([
    requestSensor(target.DeviceOrientationEvent),
    requestSensor(target.DeviceMotionEvent),
  ]);
  return { orientation, motion };
}

function screenRoll(event: DeviceOrientationEvent, angle: number): number | null {
  switch (angle) {
    case 90: return event.beta === null ? null : -event.beta;
    case 180: return event.gamma === null ? null : -event.gamma;
    case 270: return event.beta;
    default: return event.gamma;
  }
}

function readVector(value: DeviceMotionEventAcceleration | null): Vector | undefined {
  const x = value?.x;
  const y = value?.y;
  const z = value?.z;
  if (typeof x === "number" && typeof y === "number" && typeof z === "number"
    && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
    return { x, y, z };
  }
}

export function subscribeToGestures(
  permission: GesturePermission, handlers: GestureHandlers, target: BrowserWindow = window,
): () => void {
  let tiltArmed = false;
  let tiltSince: number | undefined;
  let screenAngle: number | undefined;
  let shakeArmed = true;
  let firstShake: number | undefined;
  let gravity: Vector | undefined;
  let lastAction = -Infinity;

  function clearGestureProgress() {
    tiltArmed = false;
    tiltSince = undefined;
    firstShake = undefined;
  }

  function clearPending() {
    clearGestureProgress();
    shakeArmed = true;
    gravity = undefined;
  }

  function canRead(): boolean {
    if (!target.document.hidden && (handlers.isEnabled?.() ?? true)) return true;
    clearGestureProgress();
    return false;
  }

  function onOrientation(event: DeviceOrientationEvent) {
    if (!canRead()) return;
    const rawAngle = target.screen.orientation?.angle ?? target.orientation ?? 0;
    const angle = ((Number(rawAngle) % 360) + 360) % 360;
    if (angle !== screenAngle) {
      screenAngle = angle;
      tiltArmed = false;
      tiltSince = undefined;
    }
    const roll = screenRoll(event, angle);
    if (roll === null || !Number.isFinite(roll)) return;
    if (Math.abs(roll) <= tiltNeutralZone) tiltArmed = true;
    if (!tiltArmed || roll > tiltThreshold) {
      tiltSince = undefined;
      return;
    }

    tiltSince ??= event.timeStamp;
    if (event.timeStamp - tiltSince < tiltHoldMs) return;
    tiltArmed = false;
    if (event.timeStamp - lastAction < cooldownMs) return;
    lastAction = event.timeStamp;
    firstShake = undefined;
    handlers.onShowSolution();
  }

  function onMotion(event: DeviceMotionEvent) {
    if (!canRead()) return;
    let acceleration = readVector(event.acceleration);
    const raw = acceleration ? undefined : readVector(event.accelerationIncludingGravity);
    if (raw) {
      gravity ??= raw;
      // Remove the slowly changing gravity estimate when linear acceleration is missing.
      acceleration = { x: raw.x - gravity.x, y: raw.y - gravity.y, z: raw.z - gravity.z };
      gravity = {
        x: gravity.x + acceleration.x * 0.1,
        y: gravity.y + acceleration.y * 0.1,
        z: gravity.z + acceleration.z * 0.1,
      };
    }
    if (!acceleration) return;

    const strength = Math.hypot(acceleration.x, acceleration.y, acceleration.z);
    if (strength <= shakeReleaseThreshold) shakeArmed = true;
    if (!shakeArmed || strength < shakeThreshold) return;
    shakeArmed = false;
    const now = event.timeStamp;
    if (now - lastAction < cooldownMs) return;
    if (firstShake === undefined || now - firstShake > shakeMaxGapMs) {
      firstShake = now;
      return;
    }
    if (now - firstShake < shakeMinGapMs) return;
    lastAction = now;
    clearPending();
    shakeArmed = false;
    handlers.onReset();
  }

  if (permission.orientation) target.addEventListener("deviceorientation", onOrientation);
  if (permission.motion) target.addEventListener("devicemotion", onMotion);
  if (permission.orientation || permission.motion) target.document.addEventListener("visibilitychange", clearPending);
  // Keep the release latch across a context change so a single peak stays a single shake.
  const unsubscribe = handlers.subscribeToContextChange?.(clearGestureProgress);
  return () => {
    unsubscribe?.();
    if (permission.orientation) target.removeEventListener("deviceorientation", onOrientation);
    if (permission.motion) target.removeEventListener("devicemotion", onMotion);
    target.document.removeEventListener("visibilitychange", clearPending);
  };
}
