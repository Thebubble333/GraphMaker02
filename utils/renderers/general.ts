
import React from 'react';
import { BaseGraphEngine } from '../graphBase';
import { VerticalLineDef, PointDef } from '../../types';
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
 * Render custom coordinate points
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
      if (p.label && p.showLabel !== false) {
          const offsetX = p.customLabelOffset?.x || 0;
          const offsetY = p.customLabelOffset?.y || 0;
          const hasDollar = p.label.includes('$');
          const isPlainProse = /^[a-zA-Z0-9\s.,:;!?\-()'"+/=]+$/.test(p.label) && /[a-zA-Z]{2,}/.test(p.label);
          const labelMode: 'text' | 'math' = (hasDollar || isPlainProse) ? 'text' : 'math';
          els.push(React.createElement('g', {
              key: `${p.id}-lbl`,
              onMouseDown: onLabelMouseDown ? (e: React.MouseEvent) => onLabelMouseDown(p.id, e) : undefined,
              style: { cursor: onLabelMouseDown ? 'move' : undefined }
          }, ...engine.texEngine.renderToSVG(p.label, px + offsetX, py - p.size - 5 + offsetY, engine.cfg.fontSize, p.color, 'middle', true, labelMode)));
      }
      return React.createElement('g', {
        key: p.id,
        'data-target-type': 'point',
        'data-target-id': p.id,
        style: { cursor: 'context-menu' }
      }, ...els);
    });
};

