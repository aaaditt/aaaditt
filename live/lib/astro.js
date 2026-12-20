// Where the sun and the moon are over Dubai, from the clock alone.
// Low-precision formulas from the Astronomical Almanac (sun ~0.01°, moon ~0.5°, no
// parallax or refraction): far finer than a 1000px sky strip can show.

export const DUBAI = { lat: 25.2048, lon: 55.2708, utcOffset: 4 };   // Gulf Standard Time, no DST

const R = Math.PI / 180;
const norm = d => ((d % 360) + 360) % 360;

/** Days since J2000.0 (2000-01-01 12:00 UTC). */
const dayNumber = ms => ms / 86400000 + 2440587.5 - 2451545.0;

/** Right ascension / declination (deg) -> altitude / azimuth (deg, azimuth from north, eastward). */
function horizontal(ra, dec, n, lat, lon) {
  const gmst = norm(280.46061837 + 360.98564736629 * n);
  const H = (gmst + lon - ra) * R, d = dec * R, p = lat * R;
  const alt = Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H));
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(H));
  return { alt: alt / R, az: norm(az / R) };
}

function sunEcliptic(n) {
  const L = norm(280.460 + 0.9856474 * n);
  const g = norm(357.528 + 0.9856003 * n) * R;
  return norm(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));   // ecliptic longitude
}

export function sunPosition(ms, { lat, lon } = DUBAI) {
  const n = dayNumber(ms);
  const lambda = sunEcliptic(n) * R;
  const eps = (23.439 - 0.0000004 * n) * R;
  const ra = norm(Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / R);
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda)) / R;
  return horizontal(ra, dec, n, lat, lon);
}

export function moonPosition(ms, { lat, lon } = DUBAI) {
  const n = dayNumber(ms), T = n / 36525;
  const s = (a, b) => Math.sin((a + b * T) * R);
  const lam = norm(218.32 + 481267.881 * T
    + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36) + 0.66 * s(235.7, 890534.22)
    + 0.21 * s(269.9, 954397.74) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03));
  const bet = 5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89) - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21);
  const l = Math.cos(bet * R) * Math.cos(lam * R);
  const m = 0.9175 * Math.cos(bet * R) * Math.sin(lam * R) - 0.3978 * Math.sin(bet * R);
  const k = 0.3978 * Math.cos(bet * R) * Math.sin(lam * R) + 0.9175 * Math.sin(bet * R);
  const ra = norm(Math.atan2(m, l) / R), dec = Math.asin(k) / R;
  // phase: elongation from the sun, 0 = new, 180 = full
  const phase = norm(lam - sunEcliptic(n));
  return { ...horizontal(ra, dec, n, lat, lon), phase, lit: (1 - Math.cos(phase * R)) / 2 };
}

/** What part of the day it is, by the sun's altitude and whether it's rising. */
export function skyPhase(sun) {
  const rising = sun.az < 180;
  if (sun.alt < -12) return 'NIGHT';
  if (sun.alt < -0.833) return rising ? 'DAWN' : 'DUSK';
  if (sun.alt < 8) return rising ? 'SUNRISE' : 'GOLDEN HOUR';
  return sun.alt > 70 ? 'HIGH NOON' : 'DAY';
}

/** Local wall-clock time in Dubai as HH:MM. */
export function dubaiClock(ms) {
  const t = new Date(ms + DUBAI.utcOffset * 3600e3);
  const p = v => String(v).padStart(2, '0');
  return `${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}
