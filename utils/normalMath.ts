import { CurveDef, ShadedRegionDef, HypothesisTestConfig } from './normalTypes';

const SQRT_2PI = Math.sqrt(2 * Math.PI);
const SQRT_2 = Math.SQRT2;

/** Effective standard deviation accounting for optional sample size n (sampling distribution of X-bar). */
export function getEffectiveSd(curve: Pick<CurveDef, 'sd' | 'useSampleSize' | 'sampleSize'>): number {
  const baseSd = Math.max(1e-6, Math.abs(curve.sd));
  if (curve.useSampleSize && curve.sampleSize > 0) {
    return baseSd / Math.sqrt(Math.max(1, curve.sampleSize));
  }
  return baseSd;
}

/** Standard normal PDF evaluated at z. */
export function stdNormalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/** General normal PDF evaluated at x. */
export function normalPdf(x: number, mean: number, sd: number): number {
  const s = Math.max(1e-9, Math.abs(sd));
  const z = (x - mean) / s;
  return Math.exp(-0.5 * z * z) / (s * SQRT_2PI);
}

/** Error function erf(x) — Abramowitz & Stegun 7.1.26 (max error < 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

/** Normal CDF P(X <= x). */
export function normalCdf(x: number, mean = 0, sd = 1): number {
  if (!isFinite(x)) return x < 0 ? 0 : 1;
  const s = Math.max(1e-9, Math.abs(sd));
  return 0.5 * (1 + erf((x - mean) / (s * SQRT_2)));
}

/** Inverse standard normal CDF (Acklam's rational approximation, precision ~1.15e-9). */
export function invNormStd(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;

  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number;
  let r: number;

  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/** Inverse general normal CDF. */
export function invNorm(p: number, mean = 0, sd = 1): number {
  const clamped = Math.max(1e-9, Math.min(1 - 1e-9, p));
  return mean + Math.max(1e-9, Math.abs(sd)) * invNormStd(clamped);
}

/** VCE General Maths 68-95-99.7% rule 8-band percentages. */
export const EMPIRICAL_BAND_PCTS = [0.15, 2.35, 13.5, 34, 34, 13.5, 2.35, 0.15] as const;

export const EMPIRICAL_BAND_BOUNDS_Z: [number, number][] = [
  [-Infinity, -3],
  [-3, -2],
  [-2, -1],
  [-1, 0],
  [0, 1],
  [1, 2],
  [2, 3],
  [3, Infinity]
];

export const EMPIRICAL_BAND_LABELS = [
  '< -3σ',
  '-3σ to -2σ',
  '-2σ to -1σ',
  '-1σ to μ',
  'μ to +1σ',
  '+1σ to +2σ',
  '+2σ to +3σ',
  '> +3σ'
];

export interface ResolvedInterval {
  lower: number; // may be -Infinity
  upper: number; // may be +Infinity
}

export interface ResolvedRegion {
  intervals: ResolvedInterval[];
  boundaryPoints: { x: number; key: 'a' | 'b'; customLabel?: string }[];
  exactProb: number;
  empiricalPct: number | null;
}

/** Resolve a shaded region's numeric x-intervals and exact/empirical probability. */
export function resolveRegion(
  region: ShadedRegionDef,
  curves: [CurveDef, CurveDef]
): ResolvedRegion {
  const targetCurve = region.curveTarget === 'c2' && curves[1].enabled ? curves[1] : curves[0];
  const mean = targetCurve.mean;
  const sd = getEffectiveSd(targetCurve);

  const toX = (val: number): number => (region.boundMode === 'z' ? mean + val * sd : val);

  let intervals: ResolvedInterval[] = [];
  const boundaryPoints: { x: number; key: 'a' | 'b'; customLabel?: string }[] = [];

  if (region.boundMode === 'prob') {
    const p = Math.max(1e-6, Math.min(1 - 1e-6, region.prob));
    switch (region.regionType) {
      case 'left': {
        const xVal = invNorm(p, mean, sd);
        intervals = [{ lower: -Infinity, upper: xVal }];
        boundaryPoints.push({ x: xVal, key: 'b', customLabel: region.boundLabelB || region.boundLabelA });
        break;
      }
      case 'right': {
        const xVal = invNorm(1 - p, mean, sd);
        intervals = [{ lower: xVal, upper: Infinity }];
        boundaryPoints.push({ x: xVal, key: 'a', customLabel: region.boundLabelA });
        break;
      }
      case 'between':
      case 'symmetric': {
        const lo = invNorm((1 - p) / 2, mean, sd);
        const hi = invNorm((1 + p) / 2, mean, sd);
        intervals = [{ lower: lo, upper: hi }];
        boundaryPoints.push({ x: lo, key: 'a', customLabel: region.boundLabelA });
        boundaryPoints.push({ x: hi, key: 'b', customLabel: region.boundLabelB });
        break;
      }
      case 'two-tailed': {
        const lo = invNorm(p / 2, mean, sd);
        const hi = invNorm(1 - p / 2, mean, sd);
        intervals = [
          { lower: -Infinity, upper: lo },
          { lower: hi, upper: Infinity }
        ];
        boundaryPoints.push({ x: lo, key: 'a', customLabel: region.boundLabelA });
        boundaryPoints.push({ x: hi, key: 'b', customLabel: region.boundLabelB });
        break;
      }
    }
  } else {
    switch (region.regionType) {
      case 'left': {
        const xVal = toX(region.b);
        intervals = [{ lower: -Infinity, upper: xVal }];
        boundaryPoints.push({ x: xVal, key: 'b', customLabel: region.boundLabelB || region.boundLabelA });
        break;
      }
      case 'right': {
        const xVal = toX(region.a);
        intervals = [{ lower: xVal, upper: Infinity }];
        boundaryPoints.push({ x: xVal, key: 'a', customLabel: region.boundLabelA });
        break;
      }
      case 'between': {
        const rawA = toX(region.a);
        const rawB = toX(region.b);
        const lo = Math.min(rawA, rawB);
        const hi = Math.max(rawA, rawB);
        intervals = [{ lower: lo, upper: hi }];
        boundaryPoints.push({ x: lo, key: 'a', customLabel: region.boundLabelA });
        boundaryPoints.push({ x: hi, key: 'b', customLabel: region.boundLabelB });
        break;
      }
      case 'symmetric': {
        const d = Math.abs(region.boundMode === 'z' ? region.a * sd : region.a);
        const lo = mean - d;
        const hi = mean + d;
        intervals = [{ lower: lo, upper: hi }];
        boundaryPoints.push({ x: lo, key: 'a', customLabel: region.boundLabelA });
        boundaryPoints.push({ x: hi, key: 'b', customLabel: region.boundLabelB });
        break;
      }
      case 'two-tailed': {
        let lo: number;
        let hi: number;
        if (region.symmetricTwoTail) {
          const d = Math.abs(region.boundMode === 'z' ? region.a * sd : region.a);
          lo = mean - d;
          hi = mean + d;
        } else {
          const rawA = toX(region.a);
          const rawB = toX(region.b);
          lo = Math.min(rawA, rawB);
          hi = Math.max(rawA, rawB);
        }
        intervals = [
          { lower: -Infinity, upper: lo },
          { lower: hi, upper: Infinity }
        ];
        boundaryPoints.push({ x: lo, key: 'a', customLabel: region.boundLabelA });
        boundaryPoints.push({ x: hi, key: 'b', customLabel: region.boundLabelB });
        break;
      }
    }
  }

  // Exact probability
  let exactProb = 0;
  if (region.curveTarget === 'overlap' && curves[1].enabled) {
    const s1 = getEffectiveSd(curves[0]);
    const s2 = getEffectiveSd(curves[1]);
    const xLoClamp = Math.min(curves[0].mean - 6 * s1, curves[1].mean - 6 * s2);
    const xHiClamp = Math.max(curves[0].mean + 6 * s1, curves[1].mean + 6 * s2);
    for (const iv of intervals) {
      const a = isFinite(iv.lower) ? iv.lower : xLoClamp;
      const b = isFinite(iv.upper) ? iv.upper : xHiClamp;
      if (b > a) {
        const steps = 200;
        const h = (b - a) / steps;
        let sum = 0;
        for (let i = 0; i <= steps; i++) {
          const x = a + i * h;
          const y = Math.min(
            normalPdf(x, curves[0].mean, s1),
            normalPdf(x, curves[1].mean, s2)
          );
          const w = i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2;
          sum += w * y;
        }
        exactProb += (sum * h) / 3;
      }
    }
  } else {
    for (const iv of intervals) {
      const cdfHi = isFinite(iv.upper) ? normalCdf(iv.upper, mean, sd) : 1;
      const cdfLo = isFinite(iv.lower) ? normalCdf(iv.lower, mean, sd) : 0;
      exactProb += Math.max(0, cdfHi - cdfLo);
    }
  }

  // Empirical rule percentage (if bounds fall on integer SDs in [-3, 3])
  const empiricalPct = computeEmpiricalPctForIntervals(intervals, mean, sd);

  return { intervals, boundaryPoints, exactProb, empiricalPct };
}

/** Returns exact VCE 68-95-99.7% rule percentage if all finite endpoints lie on integer SDs (-3..3). */
export function computeEmpiricalPctForIntervals(
  intervals: ResolvedInterval[],
  mean: number,
  sd: number
): number | null {
  const isCleanIntZ = (x: number): number | null => {
    if (!isFinite(x)) return x < 0 ? -4 : 4;
    const z = (x - mean) / sd;
    const rounded = Math.round(z);
    if (Math.abs(z - rounded) < 1e-4 && rounded >= -3 && rounded <= 3) {
      return rounded;
    }
    return null;
  };

  let total = 0;
  for (const iv of intervals) {
    const zLo = isCleanIntZ(iv.lower);
    const zHi = isCleanIntZ(iv.upper);
    if (zLo === null || zHi === null) return null;
    // Map integer z in {-4 (-inf), -3, -2, -1, 0, 1, 2, 3, 4 (+inf)} to band indices 0..7
    const startIdx = zLo + 4; // -4 -> 0, -3 -> 1, ..., 3 -> 7
    const endIdx = zHi + 4;   // -3 -> 1, ..., 3 -> 7, 4 -> 8
    for (let i = Math.max(0, startIdx); i < Math.min(8, endIdx); i++) {
      total += EMPIRICAL_BAND_PCTS[i];
    }
  }
  return Math.round(total * 100) / 100;
}

export interface HypothesisTestStats {
  se: number;
  critLower: number | null;
  critUpper: number | null;
  alpha: number;
  beta: number;
  power: number;
  retention: number;
}

/** Computes exact Type I (alpha), Type II (beta), Power (1-beta), and critical value(s) for VCE Spesh. */
export function computeHypothesisTestStats(
  c1: CurveDef,
  c2: CurveDef,
  ht: HypothesisTestConfig
): HypothesisTestStats {
  const se0 = getEffectiveSd(c1);
  const se1 = getEffectiveSd(c2);
  const mu0 = c1.mean;
  const mu1 = c2.mean;
  const alphaIn = Math.max(1e-5, Math.min(0.499, ht.alpha));

  let critLower: number | null = null;
  let critUpper: number | null = null;

  if (ht.tail === 'right') {
    critUpper = ht.useManualCritical ? ht.criticalValue : invNorm(1 - alphaIn, mu0, se0);
    const alpha = 1 - normalCdf(critUpper, mu0, se0);
    const beta = normalCdf(critUpper, mu1, se1);
    return {
      se: se0,
      critLower: null,
      critUpper,
      alpha,
      beta,
      power: 1 - beta,
      retention: 1 - alpha
    };
  }

  if (ht.tail === 'left') {
    critLower = ht.useManualCritical ? ht.criticalValue : invNorm(alphaIn, mu0, se0);
    const alpha = normalCdf(critLower, mu0, se0);
    const beta = 1 - normalCdf(critLower, mu1, se1);
    return {
      se: se0,
      critLower,
      critUpper: null,
      alpha,
      beta,
      power: 1 - beta,
      retention: 1 - alpha
    };
  }

  // Two-tailed
  if (ht.useManualCritical) {
    critLower = Math.min(ht.criticalValue, ht.criticalValueUpper);
    critUpper = Math.max(ht.criticalValue, ht.criticalValueUpper);
  } else {
    critLower = invNorm(alphaIn / 2, mu0, se0);
    critUpper = invNorm(1 - alphaIn / 2, mu0, se0);
  }
  const alpha = normalCdf(critLower, mu0, se0) + (1 - normalCdf(critUpper, mu0, se0));
  const beta = Math.max(0, normalCdf(critUpper, mu1, se1) - normalCdf(critLower, mu1, se1));
  return {
    se: se0,
    critLower,
    critUpper,
    alpha,
    beta,
    power: 1 - beta,
    retention: 1 - alpha
  };
}

/** Computes a clean auto x-range spanning all enabled curves (±3.6 SDs). */
export function computeAutoXRange(curves: [CurveDef, CurveDef]): [number, number] {
  const s1 = getEffectiveSd(curves[0]);
  let minX = curves[0].mean - 3.6 * s1;
  let maxX = curves[0].mean + 3.6 * s1;
  if (curves[1].enabled) {
    const s2 = getEffectiveSd(curves[1]);
    minX = Math.min(minX, curves[1].mean - 3.6 * s2);
    maxX = Math.max(maxX, curves[1].mean + 3.6 * s2);
  }
  return [minX, maxX];
}

/** Clean numeric formatter avoiding floating point dust like 1.0000000000000002. */
export function formatCleanNum(val: number, decimals = -1): string {
  if (!isFinite(val)) return '';
  if (Math.abs(val) < 1e-10) return '0';
  if (decimals >= 0) {
    return val.toFixed(decimals);
  }
  // Auto precision up to 4 decimals without trailing zeros
  const rounded = Math.round(val * 10000) / 10000;
  return String(rounded);
}

/** Formats probability as percentage string cleanly (e.g. 13.5%, 34%, 0.15%). */
export function formatEmpiricalPct(pct: number): string {
  const rounded = Math.round(pct * 100) / 100;
  return `${rounded}%`;
}
