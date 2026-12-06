
import * as math from 'mathjs';

export const formatDecimal = (n: number) => {
    if (typeof n !== 'number' || !isFinite(n)) return "0";
    if (Math.abs(n) < 1e-10) return "0";
    if (Math.abs(n - Math.round(n)) < 1e-9) return Math.round(n).toString();
    return n.toFixed(2).replace(/\.00$/, '');
};

export type FractionStyle = 'auto' | 'inline' | 'display';

const getFracCmd = (style: FractionStyle): string => {
    if (style === 'inline') return '\\tfrac';
    if (style === 'display') return '\\dfrac';
    return '\\frac';
};

export const tryFormatExact = (val: number, fractionStyle: FractionStyle = 'auto'): string | null => {
    if (typeof val !== 'number' || !isFinite(val)) return "0";
    if (Math.abs(val) < 1e-9) return "0";

    // 1. Integer check
    if (Math.abs(val - Math.round(val)) < 1e-9) return Math.round(val).toString();

    const sign = val < 0 ? "-" : "";
    const absVal = Math.abs(val);
    const fracCmd = getFracCmd(fractionStyle);

    // 2. Exact rational fraction check (tight tolerance so irrationals like pi/sqrt never collide)
    try {
        const f = math.fraction(absVal) as any;
        const d = Number(f.d);
        const n = Number(f.n);
        if (d > 0 && d <= 100 && Math.abs(absVal - n / d) < 1e-9) {
            if (d === 1) return `${sign}${n}`;
            return `${sign}${fracCmd}{${n}}{${d}}`;
        }
    } catch {}

    // 3. Pi multiples & Pi fractions
    const piRatio = absVal / Math.PI;
    if (Math.abs(piRatio - Math.round(piRatio)) < 1e-5) {
        const n = Math.round(piRatio);
        if (n === 0) return "0";
        if (n === 1) return `${sign}\\pi`;
        return `${sign}${n}\\pi`;
    }

    try {
        const pf = math.fraction(piRatio) as any;
        const pd = Number(pf.d);
        const pn = Number(pf.n);
        if (pd > 0 && pd <= 12 && Math.abs(piRatio - pn / pd) < 1e-5) {
            if (pd === 1) return pn === 1 ? `${sign}\\pi` : `${sign}${pn}\\pi`;
            const numStr = pn === 1 ? "" : pn.toString();
            return `${sign}${fracCmd}{${numStr}\\pi}{${pd}}`;
        }
    } catch {}

    // 4. Generic radicals: (a * sqrt(b)) / c
    const squareFree = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30, 31, 33, 34, 35, 37, 38, 39, 41, 42, 43, 46, 47];

    for (let c = 1; c <= 15; c++) {
        for (const b of squareFree) {
            const sqrtB = Math.sqrt(b);
            const aRaw = (absVal * c) / sqrtB;
            if (Math.abs(aRaw - Math.round(aRaw)) < 1e-5) {
                const a = Math.round(aRaw);
                const gcd = (x: number, y: number): number => y === 0 ? x : gcd(y, x % y);
                if (gcd(a, c) === 1) {
                    if (c === 1) {
                        return a === 1 ? `${sign}\\sqrt{${b}}` : `${sign}${a}\\sqrt{${b}}`;
                    } else {
                        const numStr = a === 1 ? `\\sqrt{${b}}` : `${a}\\sqrt{${b}}`;
                        return `${sign}${fracCmd}{${numStr}}{${c}}`;
                    }
                }
            }
        }
    }

    // 5. Fallback rational check (looser tolerance for numerically solved roots/features)
    try {
        const f = math.fraction(absVal) as any;
        const d = Number(f.d);
        const n = Number(f.n);
        if (d > 0 && d < 100 && Math.abs(absVal - n / d) < 1e-5) {
            if (d === 1) return `${sign}${n}`;
            return `${sign}${fracCmd}{${n}}{${d}}`;
        }
    } catch {}

    return null;
};

export const formatExact = (val: number, fractionStyle: FractionStyle = 'auto'): string => {
    return tryFormatExact(val, fractionStyle) ?? formatDecimal(val);
};

export const formatCoordinate = (x: number, y: number, useExact: boolean): string => {
    const f = useExact ? (v: number) => formatExact(v) : formatDecimal;
    return `(${f(x)}, ${f(y)})`;
};

/**
 * Converts LaTeX \frac{a}{b}, \tfrac{a}{b}, \dfrac{a}{b} into standard mathjs division ((a)/(b)).
 */
export const normalizeFractionInput = (input: string): string => {
    return input.replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))');
};

/**
 * Classifies a user-typed axis step string for automatic exact/fraction label detection.
 */
export const detectAxisStepFormat = (
    rawInput: string,
    evaluatedValue: number | null
): 'exact' | 'decimal' | 'integer' | 'invalid' => {
    if (evaluatedValue === null || !isFinite(evaluatedValue) || Math.abs(evaluatedValue) < 1e-9) {
        return 'invalid';
    }
    const trimmed = rawInput.trim();
    if (!trimmed) return 'invalid';

    const hasFractionSyntax = /(\/|÷|\\[dt]?frac\b)/.test(trimmed);
    const hasExactSymbol = /(\bpi\b|π|\bsqrt\b|√)/i.test(trimmed);
    const isIntegerVal = Math.abs(evaluatedValue - Math.round(evaluatedValue)) < 1e-9;

    if (hasExactSymbol || (hasFractionSyntax && !isIntegerVal)) {
        return 'exact';
    }
    if (trimmed.includes('.')) {
        return 'decimal';
    }
    return isIntegerVal ? 'integer' : 'decimal';
};
