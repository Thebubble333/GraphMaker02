
import React from 'react';
import { BaseGraphEngine } from '../graphBase';
import { VerticalLineDef, PointDef, ArrowDef } from '../../types';
import * as math from 'mathjs';
import { preprocessMathExpression } from '../mathAnalysis';

const evaluateCoord = (expr: string | number, scope: Record<string, number> = {}): number => {
    if (typeof expr === 'number') return expr;
    try {
        const val = math.evaluate(preprocessMathExpression(expr).parsed, scope);
        return typeof val === 'number' && isFinite(val) ? val : 0;
    } catch {
        return 0;
    }
};

/**
 * Render vertical lines (e.g., x = 2)
 */
export const renderVerticalLines = (
    engine: BaseGraphEngine,
    lines: VerticalLineDef[],
    globalScope: Record<string, number> = {},
    onLineMouseDown?: (id: string, e: React.MouseEvent) => void
): React.ReactNode[] => {
    const { yStart, yEnd } = engine.getGridBoundaries();
    return lines.filter(l => l.visible).map(line => {
      const xVal = evaluateCoord(line.x, globalScope);
      const [px] = engine.mathToScreen(xVal, 0);
      return React.createElement('g', {
        key: line.id,
        'data-target-type': 'vline',
        'data-target-id': line.id,
        onMouseDown: onLineMouseDown ? (e: React.MouseEvent) => onLineMouseDown(line.id, e) : undefined,
        style: { cursor: onLineMouseDown ? 'ew-resize' : 'context-menu' }
      },
        React.createElement('line', {
          x1: px, y1: yStart, x2: px, y2: yEnd,
          stroke: 'transparent', strokeWidth: Math.max(10, line.strokeWidth + 6)
        }),
        React.createElement('line', {
          x1: px, y1: yStart, x2: px, y2: yEnd,
          stroke: line.color, strokeWidth: line.strokeWidth,
          strokeDasharray: line.lineType === 'dashed' ? '5,5' : line.lineType === 'dotted' ? '2,2' : undefined
        })
      );
    });
};

/**
 * Render custom coordinate points (and standalone label-only annotations when style === 'none')
 */
export const renderPoints = (
    engine: BaseGraphEngine,
    points: PointDef[],
    globalScope: Record<string, number> = {},
    onLabelMouseDown?: (id: string, e: React.MouseEvent) => void,
    onPointMouseDown?: (id: string, e: React.MouseEvent) => void
): React.ReactNode[] => {
    return points.filter(p => p.visible).map(p => {
      const xVal = evaluateCoord(p.x, globalScope);
      const yVal = evaluateCoord(p.y, globalScope);
      const [px, py] = engine.mathToScreen(xVal, yVal);
      const els: React.ReactNode[] = [];
      const showDot = p.style !== 'none';
      if (showDot) {
        const markerEls: React.ReactNode[] = [
          React.createElement('circle', {
            key: `${p.id}-hit`, cx: px, cy: py, r: Math.max(10, p.size + 4),
            fill: 'transparent', stroke: 'none'
          }),
          React.createElement('circle', {
            key: `${p.id}-pt`, cx: px, cy: py, r: p.size,
            fill: p.style === 'filled' ? p.color : 'white',
            stroke: p.color, strokeWidth: 1.5
          })
        ];
        els.push(React.createElement('g', {
          key: `${p.id}-marker`,
          onMouseDown: onPointMouseDown ? (e: React.MouseEvent) => onPointMouseDown(p.id, e) : undefined,
          style: { cursor: onPointMouseDown ? 'grab' : 'context-menu' }
        }, ...markerEls));
      }
      if (p.label && p.showLabel !== false) {
          const offsetX = p.customLabelOffset?.x || 0;
          const offsetY = p.customLabelOffset?.y || 0;
          const baseLabelY = showDot ? (py - p.size - 5) : (py + engine.cfg.fontSize * 0.35);
          const hasDollar = p.label.includes('$');
          const isPlainProse = /^[a-zA-Z0-9\s.,:;!?\-()'"+/=]+$/.test(p.label) && /[a-zA-Z]{2,}/.test(p.label);
          const labelMode: 'text' | 'math' = (hasDollar || isPlainProse) ? 'text' : 'math';
          els.push(React.createElement('g', {
              key: `${p.id}-lbl`,
              onMouseDown: onLabelMouseDown ? (e: React.MouseEvent) => onLabelMouseDown(p.id, e) : undefined,
              style: { cursor: onLabelMouseDown ? 'move' : undefined }
          }, ...engine.texEngine.renderToSVG(p.label, px + offsetX, baseLabelY + offsetY, engine.cfg.fontSize, p.color, 'middle', true, labelMode)));
      }
      return React.createElement('g', {
        key: p.id,
        'data-target-type': 'point',
        'data-target-id': p.id,
        style: { cursor: 'context-menu' }
      }, ...els);
    });
};

/**
 * Render draggable annotation arrows (straight or curved) connecting labels, points, or curves
 */
export const renderArrows = (
    engine: BaseGraphEngine,
    arrows: ArrowDef[],
    globalScope: Record<string, number> = {},
    onArrowMouseDown?: (id: string, part: 'start' | 'end' | 'body', e: React.MouseEvent) => void
): React.ReactNode[] => {
    const buildHeadPolygon = (tipX: number, tipY: number, angleRad: number, size: number) => {
        const backX = tipX - size * Math.cos(angleRad);
        const backY = tipY - size * Math.sin(angleRad);
        const halfW = size * 0.42;
        const perpX = -Math.sin(angleRad) * halfW;
        const perpY = Math.cos(angleRad) * halfW;
        const p1 = `${tipX.toFixed(2)},${tipY.toFixed(2)}`;
        const p2 = `${(backX + perpX).toFixed(2)},${(backY + perpY).toFixed(2)}`;
        const p3 = `${(backX - perpX).toFixed(2)},${(backY - perpY).toFixed(2)}`;
        return `${p1} ${p2} ${p3}`;
    };

    return arrows.filter(a => a.visible).map(a => {
        const sx = evaluateCoord(a.startX, globalScope);
        const sy = evaluateCoord(a.startY, globalScope);
        const ex = evaluateCoord(a.endX, globalScope);
        const ey = evaluateCoord(a.endY, globalScope);

        const [x1, y1] = engine.mathToScreen(sx, sy);
        const [x2, y2] = engine.mathToScreen(ex, ey);

        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (!isFinite(len) || len < 1e-3) {
            return null;
        }

        const headSize = Math.max(4, a.headSize ?? 8);
        const curve = a.curve ?? 0;
        const hasEndHead = a.headStyle === 'end' || a.headStyle === 'both';
        const hasStartHead = a.headStyle === 'both';

        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;

        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const cx = mx + nx * curve;
        const cy = my + ny * curve;

        // Tangent angles at endpoints
        const endAngle = Math.abs(curve) > 0.5
            ? Math.atan2(y2 - cy, x2 - cx)
            : Math.atan2(dy, dx);
        const startAngle = Math.abs(curve) > 0.5
            ? Math.atan2(y1 - cy, x1 - cx)
            : Math.atan2(-dy, -dx);

        // Shorten shaft slightly under filled arrowheads so stroke ends neatly inside head
        const trim = Math.min(headSize * 0.7, len * 0.35);
        const shaftX1 = hasStartHead ? x1 - Math.cos(startAngle) * trim : x1;
        const shaftY1 = hasStartHead ? y1 - Math.sin(startAngle) * trim : y1;
        const shaftX2 = hasEndHead ? x2 - Math.cos(endAngle) * trim : x2;
        const shaftY2 = hasEndHead ? y2 - Math.sin(endAngle) * trim : y2;

        const pathD = Math.abs(curve) > 0.5
            ? `M ${shaftX1.toFixed(2)} ${shaftY1.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${shaftX2.toFixed(2)} ${shaftY2.toFixed(2)}`
            : `M ${shaftX1.toFixed(2)} ${shaftY1.toFixed(2)} L ${shaftX2.toFixed(2)} ${shaftY2.toFixed(2)}`;

        const fullHitPathD = Math.abs(curve) > 0.5
            ? `M ${x1.toFixed(2)} ${y1.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`
            : `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`;

        const dashArray = a.lineType === 'dashed'
            ? '6,4'
            : a.lineType === 'dotted'
            ? '2,3'
            : undefined;

        const els: React.ReactNode[] = [
            // Wide transparent shaft hit target for dragging the entire arrow
            React.createElement('path', {
                key: `${a.id}-hit-body`,
                d: fullHitPathD,
                fill: 'none',
                stroke: 'transparent',
                strokeWidth: Math.max(14, a.strokeWidth + 10),
                onMouseDown: onArrowMouseDown ? (e: React.MouseEvent) => onArrowMouseDown(a.id, 'body', e) : undefined,
                style: { cursor: onArrowMouseDown ? 'move' : 'context-menu' }
            }),
            // Visible shaft
            React.createElement('path', {
                key: `${a.id}-shaft`,
                d: pathD,
                fill: 'none',
                stroke: a.color,
                strokeWidth: a.strokeWidth,
                strokeLinecap: 'round',
                strokeDasharray: dashArray,
                pointerEvents: 'none'
            })
        ];

        if (hasEndHead) {
            els.push(React.createElement('polygon', {
                key: `${a.id}-head-end`,
                points: buildHeadPolygon(x2, y2, endAngle, headSize),
                fill: a.color,
                pointerEvents: 'none'
            }));
        }

        if (hasStartHead) {
            els.push(React.createElement('polygon', {
                key: `${a.id}-head-start`,
                points: buildHeadPolygon(x1, y1, startAngle, headSize),
                fill: a.color,
                pointerEvents: 'none'
            }));
        }

        // Transparent endpoint grab targets (invisible in exports)
        if (onArrowMouseDown) {
            els.push(
                React.createElement('circle', {
                    key: `${a.id}-hit-start`,
                    cx: x1,
                    cy: y1,
                    r: 10,
                    fill: 'transparent',
                    onMouseDown: (e: React.MouseEvent) => onArrowMouseDown(a.id, 'start', e),
                    style: { cursor: 'grab' }
                }),
                React.createElement('circle', {
                    key: `${a.id}-hit-end`,
                    cx: x2,
                    cy: y2,
                    r: 10,
                    fill: 'transparent',
                    onMouseDown: (e: React.MouseEvent) => onArrowMouseDown(a.id, 'end', e),
                    style: { cursor: 'grab' }
                })
            );
        }

        return React.createElement('g', {
            key: a.id,
            'data-target-type': 'arrow',
            'data-target-id': a.id,
            style: { cursor: 'context-menu' }
        }, ...els);
    }).filter(Boolean);
};

