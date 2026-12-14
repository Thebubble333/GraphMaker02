import { RadianRangeMode } from './unitCircleTypes';

export interface StandardAngleInfo {
  index: number;
  deg: number;
  rad: number;
  family: 'axis' | '30' | '45' | '60';
  quadrant: 0 | 1 | 2 | 3 | 4; // 0 for axis
  radLatexPos: string; // [0, 2pi)
  radLatexPrin: string; // (-pi, pi]
  degLatexPos: string;
  degLatexPrin: string;
  cosRational: string;
  sinRational: string;
  cosUnrational: string;
  sinUnrational: string;
  tanRational: string;
  tanUnrational: string;
}

export const STANDARD_ANGLES: StandardAngleInfo[] = [
  {
    index: 0,
    deg: 0,
    rad: 0,
    family: 'axis',
    quadrant: 0,
    radLatexPos: '0',
    radLatexPrin: '0',
    degLatexPos: '0°',
    degLatexPrin: '0°',
    cosRational: '1',
    sinRational: '0',
    cosUnrational: '1',
    sinUnrational: '0',
    tanRational: '0',
    tanUnrational: '0'
  },
  {
    index: 1,
    deg: 30,
    rad: Math.PI / 6,
    family: '30',
    quadrant: 1,
    radLatexPos: '\\frac{\\pi}{6}',
    radLatexPrin: '\\frac{\\pi}{6}',
    degLatexPos: '30°',
    degLatexPrin: '30°',
    cosRational: '\\frac{\\sqrt{3}}{2}',
    sinRational: '\\frac{1}{2}',
    cosUnrational: '\\frac{\\sqrt{3}}{2}',
    sinUnrational: '\\frac{1}{2}',
    tanRational: '\\frac{\\sqrt{3}}{3}',
    tanUnrational: '\\frac{1}{\\sqrt{3}}'
  },
  {
    index: 2,
    deg: 45,
    rad: Math.PI / 4,
    family: '45',
    quadrant: 1,
    radLatexPos: '\\frac{\\pi}{4}',
    radLatexPrin: '\\frac{\\pi}{4}',
    degLatexPos: '45°',
    degLatexPrin: '45°',
    cosRational: '\\frac{\\sqrt{2}}{2}',
    sinRational: '\\frac{\\sqrt{2}}{2}',
    cosUnrational: '\\frac{1}{\\sqrt{2}}',
    sinUnrational: '\\frac{1}{\\sqrt{2}}',
    tanRational: '1',
    tanUnrational: '1'
  },
  {
    index: 3,
    deg: 60,
    rad: Math.PI / 3,
    family: '60',
    quadrant: 1,
    radLatexPos: '\\frac{\\pi}{3}',
    radLatexPrin: '\\frac{\\pi}{3}',
    degLatexPos: '60°',
    degLatexPrin: '60°',
    cosRational: '\\frac{1}{2}',
    sinRational: '\\frac{\\sqrt{3}}{2}',
    cosUnrational: '\\frac{1}{2}',
    sinUnrational: '\\frac{\\sqrt{3}}{2}',
    tanRational: '\\sqrt{3}',
    tanUnrational: '\\sqrt{3}'
  },
  {
    index: 4,
    deg: 90,
    rad: Math.PI / 2,
    family: 'axis',
    quadrant: 0,
    radLatexPos: '\\frac{\\pi}{2}',
    radLatexPrin: '\\frac{\\pi}{2}',
    degLatexPos: '90°',
    degLatexPrin: '90°',
    cosRational: '0',
    sinRational: '1',
    cosUnrational: '0',
    sinUnrational: '1',
    tanRational: '\\mathrm{undef.}',
    tanUnrational: '\\mathrm{undef.}'
  },
  {
    index: 5,
    deg: 120,
    rad: (2 * Math.PI) / 3,
    family: '60',
    quadrant: 2,
    radLatexPos: '\\frac{2\\pi}{3}',
    radLatexPrin: '\\frac{2\\pi}{3}',
    degLatexPos: '120°',
    degLatexPrin: '120°',
    cosRational: '-\\frac{1}{2}',
    sinRational: '\\frac{\\sqrt{3}}{2}',
    cosUnrational: '-\\frac{1}{2}',
    sinUnrational: '\\frac{\\sqrt{3}}{2}',
    tanRational: '-\\sqrt{3}',
    tanUnrational: '-\\sqrt{3}'
  },
  {
    index: 6,
    deg: 135,
    rad: (3 * Math.PI) / 4,
    family: '45',
    quadrant: 2,
    radLatexPos: '\\frac{3\\pi}{4}',
    radLatexPrin: '\\frac{3\\pi}{4}',
    degLatexPos: '135°',
    degLatexPrin: '135°',
    cosRational: '-\\frac{\\sqrt{2}}{2}',
    sinRational: '\\frac{\\sqrt{2}}{2}',
    cosUnrational: '-\\frac{1}{\\sqrt{2}}',
    sinUnrational: '\\frac{1}{\\sqrt{2}}',
    tanRational: '-1',
    tanUnrational: '-1'
  },
  {
    index: 7,
    deg: 150,
    rad: (5 * Math.PI) / 6,
    family: '30',
    quadrant: 2,
    radLatexPos: '\\frac{5\\pi}{6}',
    radLatexPrin: '\\frac{5\\pi}{6}',
    degLatexPos: '150°',
    degLatexPrin: '150°',
    cosRational: '-\\frac{\\sqrt{3}}{2}',
    sinRational: '\\frac{1}{2}',
    cosUnrational: '-\\frac{\\sqrt{3}}{2}',
    sinUnrational: '\\frac{1}{2}',
    tanRational: '-\\frac{\\sqrt{3}}{3}',
    tanUnrational: '-\\frac{1}{\\sqrt{3}}'
  },
  {
    index: 8,
    deg: 180,
    rad: Math.PI,
    family: 'axis',
    quadrant: 0,
    radLatexPos: '\\pi',
    radLatexPrin: '\\pi',
    degLatexPos: '180°',
    degLatexPrin: '180°',
    cosRational: '-1',
    sinRational: '0',
    cosUnrational: '-1',
    sinUnrational: '0',
    tanRational: '0',
    tanUnrational: '0'
  },
  {
    index: 9,
    deg: 210,
    rad: (7 * Math.PI) / 6,
    family: '30',
    quadrant: 3,
    radLatexPos: '\\frac{7\\pi}{6}',
    radLatexPrin: '-\\frac{5\\pi}{6}',
    degLatexPos: '210°',
    degLatexPrin: '-150°',
    cosRational: '-\\frac{\\sqrt{3}}{2}',
    sinRational: '-\\frac{1}{2}',
    cosUnrational: '-\\frac{\\sqrt{3}}{2}',
    sinUnrational: '-\\frac{1}{2}',
    tanRational: '\\frac{\\sqrt{3}}{3}',
    tanUnrational: '\\frac{1}{\\sqrt{3}}'
  },
  {
    index: 10,
    deg: 225,
    rad: (5 * Math.PI) / 4,
    family: '45',
    quadrant: 3,
    radLatexPos: '\\frac{5\\pi}{4}',
    radLatexPrin: '-\\frac{3\\pi}{4}',
    degLatexPos: '225°',
    degLatexPrin: '-135°',
    cosRational: '-\\frac{\\sqrt{2}}{2}',
    sinRational: '-\\frac{\\sqrt{2}}{2}',
    cosUnrational: '-\\frac{1}{\\sqrt{2}}',
    sinUnrational: '-\\frac{1}{\\sqrt{2}}',
    tanRational: '1',
    tanUnrational: '1'
  },
  {
    index: 11,
    deg: 240,
    rad: (4 * Math.PI) / 3,
    family: '60',
    quadrant: 3,
    radLatexPos: '\\frac{4\\pi}{3}',
    radLatexPrin: '-\\frac{2\\pi}{3}',
    degLatexPos: '240°',
    degLatexPrin: '-120°',
    cosRational: '-\\frac{1}{2}',
    sinRational: '-\\frac{\\sqrt{3}}{2}',
    cosUnrational: '-\\frac{1}{2}',
    sinUnrational: '-\\frac{\\sqrt{3}}{2}',
    tanRational: '\\sqrt{3}',
    tanUnrational: '\\sqrt{3}'
  },
  {
    index: 12,
    deg: 270,
    rad: (3 * Math.PI) / 2,
    family: 'axis',
    quadrant: 0,
    radLatexPos: '\\frac{3\\pi}{2}',
    radLatexPrin: '-\\frac{\\pi}{2}',
    degLatexPos: '270°',
    degLatexPrin: '-90°',
    cosRational: '0',
    sinRational: '-1',
    cosUnrational: '0',
    sinUnrational: '-1',
    tanRational: '\\mathrm{undef.}',
    tanUnrational: '\\mathrm{undef.}'
  },
  {
    index: 13,
    deg: 300,
    rad: (5 * Math.PI) / 3,
    family: '60',
    quadrant: 4,
    radLatexPos: '\\frac{5\\pi}{3}',
    radLatexPrin: '-\\frac{\\pi}{3}',
    degLatexPos: '300°',
    degLatexPrin: '-60°',
    cosRational: '\\frac{1}{2}',
    sinRational: '-\\frac{\\sqrt{3}}{2}',
    cosUnrational: '\\frac{1}{2}',
    sinUnrational: '-\\frac{\\sqrt{3}}{2}',
    tanRational: '-\\sqrt{3}',
    tanUnrational: '-\\sqrt{3}'
  },
  {
    index: 14,
    deg: 315,
    rad: (7 * Math.PI) / 4,
    family: '45',
    quadrant: 4,
    radLatexPos: '\\frac{7\\pi}{4}',
    radLatexPrin: '-\\frac{\\pi}{4}',
    degLatexPos: '315°',
    degLatexPrin: '-45°',
    cosRational: '\\frac{\\sqrt{2}}{2}',
    sinRational: '-\\frac{\\sqrt{2}}{2}',
    cosUnrational: '\\frac{1}{\\sqrt{2}}',
    sinUnrational: '-\\frac{1}{\\sqrt{2}}',
    tanRational: '-1',
    tanUnrational: '-1'
  },
  {
    index: 15,
    deg: 330,
    rad: (11 * Math.PI) / 6,
    family: '30',
    quadrant: 4,
    radLatexPos: '\\frac{11\\pi}{6}',
    radLatexPrin: '-\\frac{\\pi}{6}',
    degLatexPos: '330°',
    degLatexPrin: '-30°',
    cosRational: '\\frac{\\sqrt{3}}{2}',
    sinRational: '-\\frac{1}{2}',
    cosUnrational: '\\frac{\\sqrt{3}}{2}',
    sinUnrational: '-\\frac{1}{2}',
    tanRational: '-\\frac{\\sqrt{3}}{3}',
    tanUnrational: '-\\frac{1}{\\sqrt{3}}'
  }
];

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;
export const radToDeg = (rad: number): number => (rad * 180) / Math.PI;

export function normalizeDeg360(deg: number): number {
  const m = ((deg % 360) + 360) % 360;
  return Math.abs(m - 360) < 1e-7 ? 0 : m;
}

export function normalizeDegPrincipal(deg: number): number {
  let m = normalizeDeg360(deg);
  if (m > 180) m -= 360;
  return m;
}

/** Reference angle (acute angle in [0, 90] degrees to the nearest x-axis). */
export function getReferenceAngleDeg(deg: number): number {
  const norm = normalizeDeg360(deg);
  if (norm <= 90) return norm;
  if (norm <= 180) return 180 - norm;
  if (norm <= 270) return norm - 180;
  return 360 - norm;
}

/** Returns 1, 2, 3, 4 for strictly inside a quadrant, or 0 if on an axis. */
export function getQuadrant(deg: number): 0 | 1 | 2 | 3 | 4 {
  const norm = normalizeDeg360(deg);
  const eps = 1e-4;
  if (
    Math.abs(norm) < eps ||
    Math.abs(norm - 90) < eps ||
    Math.abs(norm - 180) < eps ||
    Math.abs(norm - 270) < eps ||
    Math.abs(norm - 360) < eps
  ) {
    return 0;
  }
  if (norm < 90) return 1;
  if (norm < 180) return 2;
  if (norm < 270) return 3;
  return 4;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Formats an arbitrary angle in degrees as an exact multiple of pi if it divides cleanly
 * (multiples of 15 deg, 10 deg, 5 deg, etc., with denominator <= 18), else clean decimals.
 */
export function formatExactRadiansLatex(deg: number): string {
  if (Math.abs(deg) < 1e-6) return '0';

  const sign = deg < 0 ? '-' : '';
  const absDeg = Math.abs(deg);

  // Check common exact denominators dividing 180
  const candidateDens = [1, 2, 3, 4, 6, 8, 9, 10, 12, 15, 18];
  for (const d of candidateDens) {
    const numFloat = (absDeg * d) / 180;
    const numInt = Math.round(numFloat);
    if (Math.abs(numFloat - numInt) < 1e-4 && numInt > 0) {
      const g = gcd(numInt, d);
      const n = numInt / g;
      const den = d / g;
      if (den === 1) {
        return n === 1 ? `${sign}\\pi` : `${sign}${n}\\pi`;
      }
      const numStr = n === 1 ? '\\pi' : `${n}\\pi`;
      return `${sign}\\frac{${numStr}}{${den}}`;
    }
  }

  return `${degToRad(deg).toFixed(2)}`;
}

export function formatDegreesLatex(deg: number): string {
  const rounded = Math.abs(deg - Math.round(deg)) < 1e-4 ? Math.round(deg) : Number(deg.toFixed(1));
  return `${rounded}°`;
}

/** Find matching standard angle entry for any coterminal degree angle. */
export function matchStandardAngle(deg: number): StandardAngleInfo | null {
  const norm = normalizeDeg360(deg);
  for (const a of STANDARD_ANGLES) {
    if (Math.abs(norm - a.deg) < 1e-3 || Math.abs(norm - (a.deg + 360)) < 1e-3) {
      return a;
    }
  }
  return null;
}

export interface ExactTrigStrings {
  cos: string;
  sin: string;
  tan: string;
  cosAbs: string;
  sinAbs: string;
  isExact: boolean;
}

export function getExactTrigStrings(deg: number, rationalized: boolean): ExactTrigStrings {
  const std = matchStandardAngle(deg);
  if (std) {
    const cos = rationalized ? std.cosRational : std.cosUnrational;
    const sin = rationalized ? std.sinRational : std.sinUnrational;
    const tan = rationalized ? std.tanRational : std.tanUnrational;
    return {
      cos,
      sin,
      tan,
      cosAbs: cos.replace(/^-/, ''),
      sinAbs: sin.replace(/^-/, ''),
      isExact: true
    };
  }

  // Check exact 3-4-5 and 5-12-13 Pythagorean triple angles if user entered e.g. acos(-3/5)
  const rad = degToRad(deg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const triples: [number, number, string, string][] = [
    [3 / 5, 4 / 5, '\\frac{3}{5}', '\\frac{4}{5}'],
    [4 / 5, 3 / 5, '\\frac{4}{5}', '\\frac{3}{5}'],
    [5 / 13, 12 / 13, '\\frac{5}{13}', '\\frac{12}{13}'],
    [12 / 13, 5 / 13, '\\frac{12}{13}', '\\frac{5}{13}']
  ];
  for (const [cx, sy, cStr, sStr] of triples) {
    if (Math.abs(Math.abs(c) - cx) < 1e-3 && Math.abs(Math.abs(s) - sy) < 1e-3) {
      const cSign = c < 0 ? '-' : '';
      const sSign = s < 0 ? '-' : '';
      const tSign = c * s < 0 ? '-' : '';
      const tNum = Math.round(sy * (cx === 3 / 5 || cx === 4 / 5 ? 5 : 13));
      const tDen = Math.round(cx * (cx === 3 / 5 || cx === 4 / 5 ? 5 : 13));
      return {
        cos: `${cSign}${cStr}`,
        sin: `${sSign}${sStr}`,
        tan: `${tSign}\\frac{${tNum}}{${tDen}}`,
        cosAbs: cStr,
        sinAbs: sStr,
        isExact: true
      };
    }
  }

  const fmt = (v: number) => {
    const clean = Math.abs(v) < 1e-4 ? 0 : v;
    return clean.toFixed(2).replace(/\.00$/, '');
  };
  const tanVal = Math.abs(c) < 1e-4 ? '\\mathrm{undef.}' : fmt(s / c);
  return {
    cos: fmt(c),
    sin: fmt(s),
    tan: tanVal,
    cosAbs: fmt(Math.abs(c)),
    sinAbs: fmt(Math.abs(s)),
    isExact: false
  };
}

/**
 * Parses teacher angle input supporting degrees ("120", "-150°", "360+60")
 * or radian expressions ("2pi/3", "-5π/6", "7pi/3", "pi").
 */
export function parseAngleInput(raw: string): number | null {
  const s = raw.trim().replace(/\s+/g, '').replace(/°/g, '').replace(/π/g, 'pi');
  if (!s) return null;

  // If it contains "pi", evaluate as radians
  if (s.toLowerCase().includes('pi')) {
    const expr = s.toLowerCase().replace(/(\d)pi/g, '$1*pi').replace(/pi/g, '180');
    const val = evalSafeArithmetic(expr);
    return val !== null && isFinite(val) ? val : null;
  }

  const val = evalSafeArithmetic(s);
  return val !== null && isFinite(val) ? val : null;
}

function evalSafeArithmetic(expr: string): number | null {
  if (!/^[0-9+\-*/().]+$/.test(expr)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const res = Function(`"use strict"; return (${expr});`)();
    return typeof res === 'number' && isFinite(res) ? res : null;
  } catch {
    return null;
  }
}

/**
 * Builds an SVG path string for a standard or multi-revolution angle arc starting
 * from 0° (+x-axis) to `deg` (positive = anticlockwise in math coords, negative = clockwise).
 * For |deg| > 360°, uses a smooth Archimedean spiral so every revolution is visually legible.
 */
export function buildAngleArcGeometry(
  cx: number,
  cy: number,
  baseRadius: number,
  deg: number
): {
  pathD: string;
  tipX: number;
  tipY: number;
  tangentX: number;
  tangentY: number;
  labelX: number;
  labelY: number;
} {
  const totalRad = degToRad(deg);
  const absDeg = Math.abs(deg);

  if (absDeg < 0.5) {
    return {
      pathD: '',
      tipX: cx + baseRadius,
      tipY: cy,
      tangentX: 0,
      tangentY: -1,
      labelX: cx + baseRadius + 12,
      labelY: cy - 6
    };
  }

  const isMultiRev = absDeg > 350;
  // Spiral outward gently for multi-revolution arcs (e.g. +14px per full turn)
  const maxGrowth = Math.min(baseRadius * 1.1, 15 * (absDeg / 360));
  const spiralStep = isMultiRev ? maxGrowth : 0;
  const startR = isMultiRev ? Math.max(14, baseRadius * 0.62) : baseRadius;

  const steps = Math.max(24, Math.ceil((absDeg / 360) * 96));
  const pts: { x: number; y: number; r: number; t: number }[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = totalRad * u;
    const r = startR + spiralStep * u;
    const x = cx + r * Math.cos(t);
    const y = cy - r * Math.sin(t);
    pts.push({ x, y, r, t });
  }

  const pathD = pts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');

  const last = pts[pts.length - 1];
  const prev = pts[Math.max(0, pts.length - 2)];
  const dx = last.x - prev.x;
  const dy = last.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;

  // Label anchor: place near outer arc midpoint (or last 3/4 turn for multi-revolution)
  const labelU = isMultiRev ? Math.max(0.65, 1 - 90 / absDeg) : 0.5;
  const labelT = totalRad * labelU;
  const labelR = startR + spiralStep * labelU + 16;
  const labelX = cx + labelR * Math.cos(labelT);
  const labelY = cy - labelR * Math.sin(labelT);

  return {
    pathD,
    tipX: last.x,
    tipY: last.y,
    tangentX: dx / len,
    tangentY: dy / len,
    labelX,
    labelY
  };
}

/**
 * Builds an SVG arc path for the acute reference angle alpha between the terminal ray and nearest x-axis.
 */
export function buildRefAngleArcGeometry(
  cx: number,
  cy: number,
  radius: number,
  deg: number
): { pathD: string; labelX: number; labelY: number } | null {
  const q = getQuadrant(deg);
  if (q === 0) return null;

  const norm = normalizeDeg360(deg);
  let startDeg = 0;
  let endDeg = norm;
  if (q === 1) {
    startDeg = 0;
    endDeg = norm;
  } else if (q === 2) {
    startDeg = norm;
    endDeg = 180;
  } else if (q === 3) {
    startDeg = 180;
    endDeg = norm;
  } else {
    startDeg = norm;
    endDeg = 360;
  }

  const steps = 20;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = degToRad(startDeg + (i / steps) * (endDeg - startDeg));
    const x = cx + radius * Math.cos(a);
    const y = cy - radius * Math.sin(a);
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }

  const midRad = degToRad((startDeg + endDeg) / 2);
  const lblR = radius + 14;
  return {
    pathD: pts.join(' '),
    labelX: cx + lblR * Math.cos(midRad),
    labelY: cy - lblR * Math.sin(midRad)
  };
}

/** Solves sin(θ)=k, cos(θ)=k, or tan(θ)=k for exact solution angles in [0, 360) or (-180, 180]. */
export function solveTrigGuideAngles(
  func: 'sin' | 'cos' | 'tan',
  value: number,
  range: RadianRangeMode
): number[] {
  const sols: number[] = [];
  const eps = 1e-6;

  if (func === 'sin') {
    if (value < -1 - eps || value > 1 + eps) return [];
    const clamped = Math.max(-1, Math.min(1, value));
    const a1 = radToDeg(Math.asin(clamped));
    const a2 = 180 - a1;
    sols.push(a1, a2);
  } else if (func === 'cos') {
    if (value < -1 - eps || value > 1 + eps) return [];
    const clamped = Math.max(-1, Math.min(1, value));
    const a1 = radToDeg(Math.acos(clamped));
    const a2 = -a1;
    sols.push(a1, a2);
  } else {
    const a1 = radToDeg(Math.atan(value));
    sols.push(a1, a1 + 180);
  }

  const normalized = sols.map(a =>
    range === '0-2pi' ? normalizeDeg360(a) : normalizeDegPrincipal(a)
  );

  // Deduplicate close solutions (e.g. sin θ = 1 -> 90°)
  const unique: number[] = [];
  for (const a of normalized) {
    if (!unique.some(u => Math.abs(u - a) < 1e-2 || Math.abs(Math.abs(u - a) - 360) < 1e-2)) {
      // Snap cleanly to integers when very close (e.g. 30.000000000000004)
      const snapped = Math.abs(a - Math.round(a)) < 1e-3 ? Math.round(a) : Number(a.toFixed(2));
      unique.push(snapped);
    }
  }
  unique.sort((a, b) => a - b);
  return unique;
}

/** Quick exact value choices for Trig Equation Guides. */
export const EXACT_TRIG_GUIDE_VALUES: {
  label: string;
  latex: string;
  value: number;
  forTanOnly?: boolean;
}[] = [
  { label: '1', latex: '$1$', value: 1 },
  { label: '√3/2', latex: '$\\frac{\\sqrt{3}}{2}$', value: Math.sqrt(3) / 2 },
  { label: '√2/2', latex: '$\\frac{\\sqrt{2}}{2}$', value: Math.SQRT1_2 },
  { label: '1/2', latex: '$\\frac{1}{2}$', value: 0.5 },
  { label: '0', latex: '$0$', value: 0 },
  { label: '−1/2', latex: '$-\\frac{1}{2}$', value: -0.5 },
  { label: '−√2/2', latex: '$-\\frac{\\sqrt{2}}{2}$', value: -Math.SQRT1_2 },
  { label: '−√3/2', latex: '$-\\frac{\\sqrt{3}}{2}$', value: -Math.sqrt(3) / 2 },
  { label: '−1', latex: '$-1$', value: -1 },
  { label: '√3', latex: '$\\sqrt{3}$', value: Math.sqrt(3), forTanOnly: true },
  { label: '1/√3', latex: '$\\frac{\\sqrt{3}}{3}$', value: 1 / Math.sqrt(3), forTanOnly: true },
  { label: '−1/√3', latex: '$-\\frac{\\sqrt{3}}{3}$', value: -1 / Math.sqrt(3), forTanOnly: true },
  { label: '−√3', latex: '$-\\sqrt{3}$', value: -Math.sqrt(3), forTanOnly: true }
];

export function formatCoordPairLatex(cosLatex: string, sinLatex: string): string {
  return `$\\left(${cosLatex},\\, ${sinLatex}\\right)$`;
}
