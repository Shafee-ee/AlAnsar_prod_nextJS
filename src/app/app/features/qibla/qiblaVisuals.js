import { shortestAngle } from "../prayer/prayerLogic.js";

export const QIBLA_ORBIT = Object.freeze({ center: 150, radius: 136, markerScale: 0.72 });

export function qiblaOrbitPoint(heading, bearing, { center = QIBLA_ORBIT.center, radius = QIBLA_ORBIT.radius } = {}) {
  const relative = shortestAngle(heading, bearing);
  const radians = relative * Math.PI / 180;
  return {
    x: center + radius * Math.sin(radians),
    y: center - radius * Math.cos(radians),
    relative,
  };
}
