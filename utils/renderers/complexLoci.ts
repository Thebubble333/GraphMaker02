import * as math from 'mathjs';

export type ComplexLocusType = 'circle' | 'line' | 'ray' | 'sector';
export type ComplexOperator = '<' | '<=' | '>' | '>=' | '=';

export interface ComplexLocus {
    type: ComplexLocusType;
    operator: ComplexOperator;
    operator1?: '<' | '<=';
    operator2?: '<' | '<=';
    center?: { x: number; y: number };
    radius?: number;
    theta?: number;
    theta1?: number;
    theta2?: number;
    pointA?: { x: number; y: number };
    pointB?: { x: number; y: number };
}

function normalizeComplexExpr(expr: string): string {
    return expr
        .replace(/\u2212/g, '-')
        .replace(/\u2264/g, '<=')
        .replace(/\u2265/g, '>=')
        .replace(/π/g, 'pi')
        .replace(/\s+/g, '');
}

function parseComplexOffset(s: string): { x: number; y: number } | null {
    if (!s || s.trim() === '') return { x: 0, y: 0 };
    try {
        const clean = s.replace(/I/g, 'i');
        // s is what comes after z, e.g. "-1-i" or "-(1+i)" or "+2+3i".
        // We want c such that z + s = z - c  =>  c = -s
        const c = math.evaluate(`-(${clean})`);
        if (c && typeof c.re === 'number' && typeof c.im === 'number' && isFinite(c.re) && isFinite(c.im)) {
            return { x: c.re, y: c.im };
        }
        if (typeof c === 'number' && isFinite(c)) {
            return { x: c, y: 0 };
        }
        return null;
    } catch {
        return null;
    }
}

function parseRealVal(s: string): number | null {
    if (!s || !s.trim()) return null;
    try {
        const val = math.evaluate(s.replace(/PI/g, 'pi'));
        return typeof val === 'number' && isFinite(val) ? val : null;
    } catch {
        return null;
    }
}

export function parseComplexLocus(expr: string): ComplexLocus | null {
    if (!expr || !expr.trim()) return null;
    const s = normalizeComplexExpr(expr).replace(/pi/gi, 'PI');

    // 1. Sector: a < Arg(z + offset) < b  (supports < and <= independently on each side)
    const sectorMatch = s.match(/^(.+?)(<=|<)Arg\((z([^)]*))\)(<=|<)(.+)$/i);
    if (sectorMatch) {
        const t1 = parseRealVal(sectorMatch[1]);
        const op1 = sectorMatch[2] as '<' | '<=';
        const center = parseComplexOffset(sectorMatch[4]);
        const op2 = sectorMatch[5] as '<' | '<=';
        const t2 = parseRealVal(sectorMatch[6]);
        if (t1 !== null && t2 !== null && center) {
            const operator: ComplexOperator = (op1 === '<=' && op2 === '<=') ? '<=' : '<';
            return { type: 'sector', operator, operator1: op1, operator2: op2, theta1: t1, theta2: t2, center };
        }
    }

    // 2. Ray / Half-plane argument: Arg(z + offset) <=> theta
    const argMatch = s.match(/^Arg\((z([^)]*))\)(<=|>=|<|>|=)(.+)$/i);
    if (argMatch) {
        const center = parseComplexOffset(argMatch[2]);
        const op = argMatch[3] as ComplexOperator;
        const theta = parseRealVal(argMatch[4]);
        if (center && theta !== null) {
            return { type: 'ray', operator: op, center, theta };
        }
    }

    // 3. Perpendicular bisector: |z + offset1| <=> |z + offset2|
    const lineMatch = s.match(/^\|z([^|]*)\|(<=|>=|<|>|=)\|z([^|]*)\|$/i);
    if (lineMatch) {
        const pointA = parseComplexOffset(lineMatch[1]);
        const op = lineMatch[2] as ComplexOperator;
        const pointB = parseComplexOffset(lineMatch[3]);
        if (pointA && pointB) {
            return { type: 'line', operator: op, pointA, pointB };
        }
    }

    // 4. Circle: |z + offset| <=> r
    const circleMatch = s.match(/^\|z([^|]*)\|(<=|>=|<|>|=)(.+)$/i);
    if (circleMatch && !circleMatch[3].includes('|')) {
        const center = parseComplexOffset(circleMatch[1]);
        const op = circleMatch[2] as ComplexOperator;
        const radius = parseRealVal(circleMatch[3]);
        if (center && radius !== null && radius >= 0) {
            return { type: 'circle', operator: op, center, radius };
        }
    }

    return null;
}
