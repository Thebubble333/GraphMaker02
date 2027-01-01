import React from 'react';
import * as math from 'mathjs';
import { BaseGraphEngine } from '../graphBase';
import { InequalityDef } from '../../types';
import { preprocessMathExpression, findAllRoots, parseAdvancedInequality } from '../mathAnalysis';
import { parseComplexLocus } from './complexLoci';

/**
 * Render inequality regions and boundaries
 */
export const renderInequalities = (
    engine: BaseGraphEngine,
    ineqs: InequalityDef[],
    mode: 'fill' | 'stroke',
    showIntersection: boolean,
    showFullBoundary: boolean = false,
    strokeWidth: number = 2
): React.ReactNode[] => {
    const { xStart, xEnd, yStart, yEnd } = engine.getGridBoundaries();
    const visibleIneqs = ineqs.filter(i => i.visible && i.expression);
    if (visibleIneqs.length === 0) return [];

    const flattenedIneqs: InequalityDef[] = [];
    visibleIneqs.forEach(iq => {
        if (iq.type === 'linear') {
            parseAdvancedInequality(iq.expression).forEach((res, idx) => {
                flattenedIneqs.push({
                    ...iq,
                    type: res.type as 'x' | 'y',
                    expression: res.expression,
                    operator: res.operator as '<' | '<=' | '>' | '>=',
                    id: `${iq.id}_sub_${idx}`
                });
            });
        } else {
            flattenedIneqs.push(iq);
        }
    });

    interface CalculatedInequality {
        ineq: InequalityDef;
        curvePath: string;
        regionPath: string;
        strokeSegments: { d: string; dashed: boolean }[];
        fillRule?: 'nonzero' | 'evenodd';
    }

    const clipSegmentToRect = (
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        minX: number,
        minY: number,
        maxX: number,
        maxY: number
    ): [number, number, number, number] | null => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        let t0 = 0;
        let t1 = 1;

        const clipEdge = (p: number, q: number): boolean => {
            if (Math.abs(p) < 1e-12) return q >= 0;
            const r = q / p;
            if (p < 0) {
                if (r > t1) return false;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return false;
                if (r < t1) t1 = r;
            }
            return true;
        };

        if (
            !clipEdge(-dx, x1 - minX) ||
            !clipEdge(dx, maxX - x1) ||
            !clipEdge(-dy, y1 - minY) ||
            !clipEdge(dy, maxY - y1)
        ) {
            return null;
        }

        return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
    };

    const clipPolygonToRect = (
        points: [number, number][],
        minX: number,
        minY: number,
        maxX: number,
        maxY: number
    ): [number, number][] => {
        const clipAgainst = (
            input: [number, number][],
            inside: (p: [number, number]) => boolean,
            intersect: (a: [number, number], b: [number, number]) => [number, number]
        ): [number, number][] => {
            if (input.length === 0) return [];
            const output: [number, number][] = [];
            let prev = input[input.length - 1];
            let prevIn = inside(prev);
            for (let i = 0; i < input.length; i++) {
                const curr = input[i];
                const currIn = inside(curr);
                if (currIn) {
                    if (!prevIn) output.push(intersect(prev, curr));
                    output.push(curr);
                } else if (prevIn) {
                    output.push(intersect(prev, curr));
                }
                prev = curr;
                prevIn = currIn;
            }
            return output;
        };

        let pts = points;
        pts = clipAgainst(pts, p => p[0] >= minX, (a, b) => {
            const t = (minX - a[0]) / (b[0] - a[0]);
            return [minX, a[1] + t * (b[1] - a[1])];
        });
        pts = clipAgainst(pts, p => p[0] <= maxX, (a, b) => {
            const t = (maxX - a[0]) / (b[0] - a[0]);
            return [maxX, a[1] + t * (b[1] - a[1])];
        });
        pts = clipAgainst(pts, p => p[1] >= minY, (a, b) => {
            const t = (minY - a[1]) / (b[1] - a[1]);
            return [a[0] + t * (b[0] - a[0]), minY];
        });
        pts = clipAgainst(pts, p => p[1] <= maxY, (a, b) => {
            const t = (maxY - a[1]) / (b[1] - a[1]);
            return [a[0] + t * (b[0] - a[0]), maxY];
        });
        return pts;
    };

    const pointsToClosedPath = (pts: [number, number][]): string => {
        if (pts.length < 3) return '';
        return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ') + ' Z';
    };

    const buildMathWedgePath = (
        cx: number,
        cy: number,
        startAngle: number,
        endAngle: number,
        radiusMath: number,
        ptFn: (x: number, y: number) => [number, number]
    ): string => {
        const span = endAngle - startAngle;
        if (Math.abs(span) < 1e-9) return '';
        const steps = Math.max(24, Math.ceil((Math.abs(span) / (Math.PI * 2)) * 120));
        const rawPts: [number, number][] = [ptFn(cx, cy)];
        for (let i = 0; i <= steps; i++) {
            const ang = startAngle + (span * i) / steps;
            rawPts.push(ptFn(cx + radiusMath * Math.cos(ang), cy + radiusMath * Math.sin(ang)));
        }
        const clipped = clipPolygonToRect(rawPts, xStart, yStart, xEnd, yEnd);
        return pointsToClosedPath(clipped);
    };

    const calculated = flattenedIneqs.map((ineq): CalculatedInequality | null => {
        if (ineq.type === 'complex') {
            const parsed = parseComplexLocus(ineq.expression);
            if (!parsed) return null;

            let curvePath = '';
            let regionPath = '';
            let strokeSegments: { d: string; dashed: boolean }[] = [];
            let fillRule: 'nonzero' | 'evenodd' = 'nonzero';

            const pt = (x: number, y: number) => engine.mathToScreen(x, y);
            const [xMin, xMax] = engine.cfg.xRange;
            const [yMin, yMax] = engine.cfg.yRange;
            const xSpan = Math.abs(xMax - xMin) || 10;
            const ySpan = Math.abs(yMax - yMin) || 10;
            const windowDiag = Math.hypot(xSpan, ySpan);
            const computeFarR = (ox: number, oy: number) => {
                const maxCornerDist = Math.max(
                    Math.hypot(xMin - ox, yMin - oy),
                    Math.hypot(xMin - ox, yMax - oy),
                    Math.hypot(xMax - ox, yMin - oy),
                    Math.hypot(xMax - ox, yMax - oy)
                );
                return Math.max(maxCornerDist * 1.15, windowDiag * 1.15);
            };
            const isStrictOp = (op: string) => op === '<' || op === '>';

            if (parsed.type === 'circle' && parsed.center && parsed.radius !== undefined) {
                const { x: cx, y: cy } = parsed.center;
                const r = parsed.radius;

                const cSc = pt(cx, cy);
                const rxPx = Math.abs(pt(cx + r, cy)[0] - cSc[0]);
                const ryPx = Math.abs(pt(cx, cy + r)[1] - cSc[1]);

                if (rxPx < 1e-6 && ryPx < 1e-6) {
                    return null;
                }

                // Clockwise ellipse path (matches graph's X and Y scales accurately)
                curvePath = `M ${cSc[0] - rxPx} ${cSc[1]} A ${rxPx} ${ryPx} 0 1 1 ${cSc[0] + rxPx} ${cSc[1]} A ${rxPx} ${ryPx} 0 1 1 ${cSc[0] - rxPx} ${cSc[1]} Z`;
                strokeSegments = [{ d: curvePath, dashed: isStrictOp(parsed.operator) }];

                if (parsed.operator === '<' || parsed.operator === '<=') {
                    regionPath = curvePath;
                } else if (parsed.operator === '>' || parsed.operator === '>=') {
                    // Counter-clockwise inner ellipse punches a clean hole out of the clockwise bounding rect
                    const ccwHole = `M ${cSc[0] - rxPx} ${cSc[1]} A ${rxPx} ${ryPx} 0 1 0 ${cSc[0] + rxPx} ${cSc[1]} A ${rxPx} ${ryPx} 0 1 0 ${cSc[0] - rxPx} ${cSc[1]} Z`;
                    regionPath = `M ${xStart} ${yStart} L ${xEnd} ${yStart} L ${xEnd} ${yEnd} L ${xStart} ${yEnd} Z ${ccwHole}`;
                    fillRule = 'evenodd';
                }
            }
            else if (parsed.type === 'line' && parsed.pointA && parsed.pointB) {
                const { x: ax, y: ay } = parsed.pointA;
                const { x: bx, y: by } = parsed.pointB;
                const dx = bx - ax;
                const dy = by - ay;
                const distSq = dx * dx + dy * dy;
                if (distSq < 1e-12) return null;

                const mx = (ax + bx) / 2;
                const my = (ay + by) / 2;
                const farR = computeFarR(mx, my);
                const dist = Math.sqrt(distSq);
                // Unit tangent along perpendicular bisector: (-dy, dx) / dist
                const tx = -dy / dist;
                const ty = dx / dist;
                // Unit normal pointing toward A: (ax - bx, ay - by) / dist = (-dx, -dy) / dist
                const nx = -dx / dist;
                const ny = -dy / dist;

                const p1Math: [number, number] = [mx - tx * farR, my - ty * farR];
                const p2Math: [number, number] = [mx + tx * farR, my + ty * farR];
                const sc1 = pt(p1Math[0], p1Math[1]);
                const sc2 = pt(p2Math[0], p2Math[1]);
                const clippedLine = clipSegmentToRect(sc1[0], sc1[1], sc2[0], sc2[1], xStart, yStart, xEnd, yEnd);
                if (clippedLine) {
                    curvePath = `M ${clippedLine[0]} ${clippedLine[1]} L ${clippedLine[2]} ${clippedLine[3]}`;
                    strokeSegments = [{ d: curvePath, dashed: isStrictOp(parsed.operator) }];
                }

                if (parsed.operator === '<' || parsed.operator === '<=') {
                    const f1 = pt(p1Math[0] + nx * farR, p1Math[1] + ny * farR);
                    const f2 = pt(p2Math[0] + nx * farR, p2Math[1] + ny * farR);
                    regionPath = pointsToClosedPath(clipPolygonToRect([sc1, sc2, f2, f1], xStart, yStart, xEnd, yEnd));
                } else if (parsed.operator === '>' || parsed.operator === '>=') {
                    const f1 = pt(p1Math[0] - nx * farR, p1Math[1] - ny * farR);
                    const f2 = pt(p2Math[0] - nx * farR, p2Math[1] - ny * farR);
                    regionPath = pointsToClosedPath(clipPolygonToRect([sc1, sc2, f2, f1], xStart, yStart, xEnd, yEnd));
                }
            }
            else if (parsed.type === 'ray' && parsed.center && parsed.theta !== undefined) {
                const { x: cx, y: cy } = parsed.center;
                const farR = computeFarR(cx, cy);
                // Normalize principal argument into (-pi, pi]
                let th = parsed.theta;
                while (th <= -Math.PI) th += 2 * Math.PI;
                while (th > Math.PI) th -= 2 * Math.PI;

                const cSc = pt(cx, cy);
                const farSc = pt(cx + Math.cos(th) * farR, cy + Math.sin(th) * farR);
                const clippedRay = clipSegmentToRect(cSc[0], cSc[1], farSc[0], farSc[1], xStart, yStart, xEnd, yEnd);
                if (clippedRay) {
                    curvePath = `M ${clippedRay[0]} ${clippedRay[1]} L ${clippedRay[2]} ${clippedRay[3]}`;
                    strokeSegments = [{ d: curvePath, dashed: isStrictOp(parsed.operator) }];
                }

                if (parsed.operator === '<' || parsed.operator === '<=') {
                    regionPath = buildMathWedgePath(cx, cy, -Math.PI, th, farR, pt);
                } else if (parsed.operator === '>' || parsed.operator === '>=') {
                    regionPath = buildMathWedgePath(cx, cy, th, Math.PI, farR, pt);
                }
            }
            else if (parsed.type === 'sector' && parsed.center && parsed.theta1 !== undefined && parsed.theta2 !== undefined) {
                const { x: cx, y: cy } = parsed.center;
                const farR = computeFarR(cx, cy);
                const t1 = parsed.theta1;
                let t2 = parsed.theta2;
                const cSc = pt(cx, cy);

                const p1 = pt(cx + Math.cos(t1) * farR, cy + Math.sin(t1) * farR);
                const p2 = pt(cx + Math.cos(t2) * farR, cy + Math.sin(t2) * farR);
                const clippedRay1 = clipSegmentToRect(cSc[0], cSc[1], p1[0], p1[1], xStart, yStart, xEnd, yEnd);
                const clippedRay2 = clipSegmentToRect(cSc[0], cSc[1], p2[0], p2[1], xStart, yStart, xEnd, yEnd);
                const pathParts: string[] = [];
                if (clippedRay1) {
                    const ray1 = `M ${clippedRay1[0]} ${clippedRay1[1]} L ${clippedRay1[2]} ${clippedRay1[3]}`;
                    pathParts.push(ray1);
                    strokeSegments.push({ d: ray1, dashed: isStrictOp(parsed.operator1 || parsed.operator) });
                }
                if (clippedRay2) {
                    const ray2 = `M ${clippedRay2[0]} ${clippedRay2[1]} L ${clippedRay2[2]} ${clippedRay2[3]}`;
                    pathParts.push(ray2);
                    strokeSegments.push({ d: ray2, dashed: isStrictOp(parsed.operator2 || parsed.operator) });
                }
                curvePath = pathParts.join(' ');

                // Sweep counter-clockwise from t1 to t2 (handle wrap-around when t2 < t1)
                let endAng = t2;
                while (endAng < t1) endAng += 2 * Math.PI;
                if (endAng - t1 > 2 * Math.PI) {
                    endAng = t1 + ((endAng - t1) % (2 * Math.PI));
                }
                regionPath = buildMathWedgePath(cx, cy, t1, endAng, farR, pt);
            }

            return { ineq, curvePath, regionPath, strokeSegments, fillRule };
        }

        // Standard x/y inequalities
        let compiled;
        const { plotExpression, absExpressions } = preprocessMathExpression(ineq.expression);
        try { compiled = math.compile(plotExpression); } catch { return null; }

        const isX = ineq.type === 'x';
        const steps = 300; 
        const min = isX ? engine.cfg.yRange[0] : engine.cfg.xRange[0];
        const max = isX ? engine.cfg.yRange[1] : engine.cfg.xRange[1];
        const d = (max - min) / steps;
        
        const vals: number[] = [];
        for (let i = 0; i <= steps; i++) {
            vals.push(min + i * d);
        }

        absExpressions.forEach(absExpr => {
            try {
                const absCompiled = math.compile(absExpr);
                const absFn = (val: number) => {
                    try {
                        const res = absCompiled.evaluate(isX ? { y: val } : { x: val });
                        return typeof res === 'number' ? res : NaN;
                    } catch { return NaN; }
                };
                const roots = findAllRoots(absFn, min, max, 200);
                roots.forEach(r => {
                    if (r >= min && r <= max) {
                        vals.push(r);
                    }
                });
            } catch {}
        });

        vals.sort((a, b) => a - b);

        let points: [number, number][] = [];
        for (let i = 0; i < vals.length; i++) {
            const val = vals[i];
            if (i > 0 && Math.abs(val - vals[i-1]) < 1e-9) continue;
            try {
                const res = compiled.evaluate(isX ? { y: val } : { x: val });
                if (typeof res === 'number' && isFinite(res)) {
                    points.push(isX ? engine.mathToScreen(res, val) : engine.mathToScreen(val, res));
                }
            } catch {}
        }

        if (points.length < 2) return null;

        const curvePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
        
        const firstPt = points[0];
        const lastPt = points[points.length - 1];
        
        let regionPath = "";
        if (isX) {
            const fillX = (ineq.operator === '<' || ineq.operator === '<=') ? xStart : xEnd;
            regionPath = `${curvePath} L ${fillX} ${lastPt[1]} L ${fillX} ${firstPt[1]} Z`;
        } else {
            const fillY = (ineq.operator === '<' || ineq.operator === '<=') ? yEnd : yStart;
            regionPath = `${curvePath} L ${lastPt[0]} ${fillY} L ${firstPt[0]} ${fillY} Z`;
        }

        const isDashed = ['<', '>'].includes(ineq.operator);
        return { ineq, curvePath, regionPath, strokeSegments: [{ d: curvePath, dashed: isDashed }] };
    }).filter((x): x is CalculatedInequality => x !== null);

    if (calculated.length === 0) return [];

    const getBaseId = (id: string) => id.split('_sub_')[0];

    if (mode === 'fill') {
        if (showIntersection) {
            const defs = React.createElement('defs', { key: 'defs-fill-clips' }, 
                calculated.map((item) => 
                    React.createElement('clipPath', { key: `cp-fill-${item.ineq.id}`, id: `clip-fill-${item.ineq.id}` },
                        item.regionPath ? React.createElement('path', { d: item.regionPath, clipRule: item.fillRule || 'nonzero' }) : null
                    )
                )
            );

            const firstBaseId = calculated[0] ? getBaseId(calculated[0].ineq.id) : 'intersection';
            let content: React.ReactNode = React.createElement('rect', {
                key: 'fill-rect-base',
                'data-target-type': 'inequality',
                'data-target-id': firstBaseId,
                x: xStart, y: yStart, width: xEnd - xStart, height: yEnd - yStart,
                fill: "#808080", 
                opacity: 0.4,
                stroke: "none",
                style: { cursor: 'context-menu' }
            });

            calculated.forEach(item => {
                if (item.regionPath) {
                    content = React.createElement('g', { 
                        key: `g-fill-${item.ineq.id}`, 
                        clipPath: `url(#clip-fill-${item.ineq.id})` 
                    }, content);
                }
            });

            return [defs, content];
        } else {
            return calculated.map(({ ineq, regionPath, fillRule }) => (
                regionPath ? React.createElement('path', {
                    key: `fill-${ineq.id}`,
                    'data-target-type': 'inequality',
                    'data-target-id': getBaseId(ineq.id),
                    d: regionPath,
                    fill: ineq.color || "#808080",
                    fillRule: fillRule || 'nonzero',
                    opacity: 0.2,
                    stroke: "none",
                    style: { cursor: 'context-menu' }
                }) : null
            ));
        }
    } else {
        const defs = React.createElement('defs', { key: 'defs-stroke-clips' }, 
            calculated.map((item) => 
                React.createElement('clipPath', { key: `cp-st-${item.ineq.id}`, id: `clip-stroke-${item.ineq.id}` },
                    item.regionPath ? React.createElement('path', { d: item.regionPath, clipRule: item.fillRule || 'nonzero' }) : null
                )
            )
        );

        const renderLine = (item: CalculatedInequality) => {
            const baseId = getBaseId(item.ineq.id);
            return React.createElement('g', {
                key: `stroke-${item.ineq.id}`,
                'data-target-type': 'inequality',
                'data-target-id': baseId,
                style: { cursor: 'context-menu' }
            },
                ...item.strokeSegments.flatMap((seg, segIdx) => [
                    React.createElement('path', {
                        key: `hit-${segIdx}`,
                        d: seg.d,
                        fill: "none",
                        stroke: "transparent",
                        strokeWidth: Math.max(12, strokeWidth + 8)
                    }),
                    React.createElement('path', {
                        key: `vis-${segIdx}`,
                        d: seg.d,
                        fill: "none",
                        stroke: item.ineq.color || "black",
                        strokeWidth: strokeWidth,
                        strokeDasharray: seg.dashed ? '5,5' : undefined,
                    })
                ])
            );
        };

        if (showIntersection && !showFullBoundary) {
            const lines = calculated.map((item, idx) => {
                let node: React.ReactNode = renderLine(item);
                const others = calculated.filter((_, i) => i !== idx);
                others.forEach(other => {
                    if (other.regionPath) {
                        node = React.createElement('g', { clipPath: `url(#clip-stroke-${other.ineq.id})` }, node);
                    }
                });
                return React.createElement('g', { key: `grp-${item.ineq.id}` }, node);
            });
            return [defs, ...lines];
        } else {
            return calculated.map(renderLine);
        }
    }
};
