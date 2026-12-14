import React, { useMemo } from 'react';
import {
  UnitCircleState,
  UnitCircleAngleDef,
  LineStyleType,
  UnitCirclePatternType,
  UnitCircleContextMenuState,
  QuadrantScheme
} from '../../utils/unitCircleTypes';
import {
  STANDARD_ANGLES,
  degToRad,
  getQuadrant,
  getReferenceAngleDeg,
  getExactTrigStrings,
  formatExactRadiansLatex,
  formatDegreesLatex,
  formatCoordPairLatex,
  buildAngleArcGeometry,
  buildRefAngleArcGeometry,
  solveTrigGuideAngles
} from '../../utils/unitCircleMath';
import { TexEngine } from '../../utils/textRenderer';
import { ptToSvgUnits } from '../../utils/imageExport';
import { LAYOUT_DEFAULTS } from '../../constants';
import { renderTrigLabel, measureTrigLabel } from '../../utils/unitCircleText';

interface UnitCircleCanvasProps {
  state: UnitCircleState;
  widthPixels: number;
  heightPixels: number;
  previewScale: number;
  cropMode: boolean;
  selectionBox: { x: number; y: number; w: number; h: number } | null;
  customViewBox: string | null;
  handleSvgMouseDown: (e: React.MouseEvent) => void;
  handleSvgContextMenu: (e: React.MouseEvent) => void;
  openContextMenu: (
    e: React.MouseEvent,
    targetType: UnitCircleContextMenuState['targetType'],
    opts?: { stdIndex?: number; angleId?: string; guideId?: string }
  ) => void;
  onDragAnglePoint: (angleId: string, cx: number, cy: number, e: React.MouseEvent) => void;
  onDragAngleLabel: (angleId: string, which: 'point' | 'arc', e: React.MouseEvent) => void;
  onDragStdLabel: (stdIndex: number, which: 'coord' | 'angle', e: React.MouseEvent) => void;
  onDragLegend: (e: React.MouseEvent) => void;
}

const dashArrayFor = (style: LineStyleType): string | undefined => {
  if (style === 'dashed') return '5,4';
  if (style === 'dotted') return '2,3';
  return undefined;
};

interface QuadrantDisplayContent {
  primary: string;
  secondary?: string;
  tint: string;
}

function getQuadrantContent(
  q: 1 | 2 | 3 | 4,
  scheme: QuadrantScheme
): QuadrantDisplayContent {
  const tints: Record<1 | 2 | 3 | 4, string> = {
    1: '#dbeafe',
    2: '#dcfce7',
    3: '#fef3c7',
    4: '#fce7f3'
  };

  if (scheme === 'astc-letters' || scheme === 'cast-letters') {
    const map: Record<1 | 2 | 3 | 4, string> = { 1: 'A', 2: 'S', 3: 'T', 4: 'C' };
    return { primary: map[q], tint: tints[q] };
  }
  if (scheme === 'astc-words' || scheme === 'cast-words') {
    const map: Record<1 | 2 | 3 | 4, [string, string]> = {
      1: ['All', 'positive'],
      2: ['Sin', 'positive'],
      3: ['Tan', 'positive'],
      4: ['Cos', 'positive']
    };
    return { primary: map[q][0], secondary: map[q][1], tint: tints[q] };
  }
  if (scheme === 'astc-trig') {
    const map: Record<1 | 2 | 3 | 4, string> = {
      1: '$\\sin, \\cos, \\tan > 0$',
      2: '$\\sin\\theta > 0$',
      3: '$\\tan\\theta > 0$',
      4: '$\\cos\\theta > 0$'
    };
    return { primary: map[q], tint: tints[q] };
  }
  if (scheme === 'roman') {
    const map: Record<1 | 2 | 3 | 4, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
    return { primary: map[q], tint: tints[q] };
  }
  if (scheme === 'q-num') {
    const map: Record<1 | 2 | 3 | 4, string> = { 1: 'Q1', 2: 'Q2', 3: 'Q3', 4: 'Q4' };
    return { primary: map[q], tint: tints[q] };
  }
  // signs-only
  const signs: Record<1 | 2 | 3 | 4, string> = {
    1: '$(+,\\, +)$',
    2: '$(-,\\, +)$',
    3: '$(-,\\, -)$',
    4: '$(+,\\, -)$'
  };
  return { primary: signs[q], tint: tints[q] };
}

export const UnitCircleCanvas: React.FC<UnitCircleCanvasProps> = ({
  state,
  widthPixels,
  heightPixels,
  previewScale,
  cropMode,
  selectionBox,
  customViewBox,
  handleSvgMouseDown,
  handleSvgContextMenu,
  openContextMenu,
  onDragAnglePoint,
  onDragAngleLabel,
  onDragStdLabel,
  onDragLegend
}) => {
  const texEngine = useMemo(() => new TexEngine(), []);
  const fontSize = ptToSvgUnits(state.fontSizePt);
  const smallFontSize = fontSize * 0.94;
  const microFontSize = fontSize * 0.86;

  const hasTanProj = state.angles.some(a => a.visible && a.showTanProjection) ||
    state.guides.some(g => g.visible && g.func === 'tan');

  const geom = useMemo(() => {
    const titleReserve = state.showTitle && state.title.trim() ? fontSize * 1.85 : 0;
    const availH = Math.max(120, heightPixels - titleReserve);
    const availW = Math.max(120, widthPixels);
    const cx = widthPixels / 2 - (hasTanProj ? widthPixels * 0.045 : 0);
    const cy = titleReserve + availH / 2;
    const R = Math.min(availW, availH) * 0.5 * state.circleRadiusScale;
    const axisExtend = R * 1.15;
    return { cx, cy, R, axisExtend };
  }, [widthPixels, heightPixels, state.showTitle, state.title, state.circleRadiusScale, fontSize, hasTanProj]);

  const { cx, cy, R, axisExtend } = geom;

  const uToX = (ux: number) => cx + ux * R;
  const uToY = (uy: number) => cy - uy * R;

  // Build SVG hatch patterns for B&W exam reference triangles
  const renderPatternDefs = () => {
    const sp = Math.max(4, state.patternSpacing);
    const sw = Math.max(0.5, state.patternStrokeWidth);

    const makePattern = (
      id: string,
      pattern: UnitCirclePatternType,
      color: string,
      opacity: number
    ) => {
      if (pattern === 'solid') return null;
      const tintOpacity = Math.min(0.18, opacity * 0.3);
      const strokeOpacity = Math.min(0.9, Math.max(0.42, opacity + 0.25));

      if (pattern === 'stripes-right' || pattern === 'stripes-left') {
        const rot = pattern === 'stripes-right' ? 45 : -45;
        return (
          <pattern
            key={id}
            id={id}
            width={sp}
            height={sp}
            patternUnits="userSpaceOnUse"
            patternTransform={`rotate(${rot})`}
          >
            <rect width={sp} height={sp} fill={color} fillOpacity={tintOpacity} />
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={sp}
              stroke={color}
              strokeWidth={sw}
              strokeOpacity={strokeOpacity}
            />
          </pattern>
        );
      }

      return (
        <pattern key={id} id={id} width={sp} height={sp} patternUnits="userSpaceOnUse">
          <rect width={sp} height={sp} fill={color} fillOpacity={tintOpacity} />
          <circle
            cx={sp / 2}
            cy={sp / 2}
            r={Math.max(1, sw * 0.9)}
            fill={color}
            fillOpacity={strokeOpacity}
          />
        </pattern>
      );
    };

    const defs: React.ReactNode[] = [];
    for (const ang of state.angles) {
      if (!ang.visible || !ang.showRefTriangle) continue;
      const effectivePattern: UnitCirclePatternType =
        state.bwExamMode && ang.trianglePattern === 'solid'
          ? 'stripes-right'
          : ang.trianglePattern;
      if (effectivePattern !== 'solid') {
        const col = state.bwExamMode ? '#1e293b' : ang.color;
        defs.push(makePattern(`uc-pat-${ang.id}`, effectivePattern, col, ang.triangleFillOpacity));
      }
    }
    return <defs>{defs}</defs>;
  };

  // Optional coordinate grid (0.5 or 0.25 steps)
  const renderGrid = () => {
    if (state.axes.gridMode === 'none') return null;
    const step = state.axes.gridMode === 'half' ? 0.5 : 0.25;
    const extent = 1.12;
    const lines: React.ReactNode[] = [];
    const maxN = Math.floor(extent / step);
    for (let n = -maxN; n <= maxN; n++) {
      if (n === 0) continue;
      const v = n * step;
      const isMajor = Math.abs(v - Math.round(v)) < 1e-6 || Math.abs(v * 2 - Math.round(v * 2)) < 1e-6;
      const stroke = isMajor ? '#cbd5e1' : '#e2e8f0';
      const sw = isMajor ? 0.85 : 0.6;
      lines.push(
        <line
          key={`gx-${n}`}
          x1={uToX(v)}
          y1={uToY(-extent)}
          x2={uToX(v)}
          y2={uToY(extent)}
          stroke={stroke}
          strokeWidth={sw}
        />,
        <line
          key={`gy-${n}`}
          x1={uToX(-extent)}
          y1={uToY(v)}
          x2={uToX(extent)}
          y2={uToY(v)}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    }
    return <g id="uc-grid-layer">{lines}</g>;
  };

  // Quadrant sector tints (underneath circle & spokes)
  const renderQuadrantShading = () => {
    if (!state.quadrants.enabled || !state.quadrants.shadeQuadrants) return null;
    const sectors: { q: 1 | 2 | 3 | 4; d: string; bwTint: string }[] = [
      {
        q: 1,
        d: `M ${cx} ${cy} L ${cx + R} ${cy} A ${R} ${R} 0 0 0 ${cx} ${cy - R} Z`,
        bwTint: '#f1f5f9'
      },
      {
        q: 2,
        d: `M ${cx} ${cy} L ${cx} ${cy - R} A ${R} ${R} 0 0 0 ${cx - R} ${cy} Z`,
        bwTint: '#e2e8f0'
      },
      {
        q: 3,
        d: `M ${cx} ${cy} L ${cx - R} ${cy} A ${R} ${R} 0 0 0 ${cx} ${cy + R} Z`,
        bwTint: '#f1f5f9'
      },
      {
        q: 4,
        d: `M ${cx} ${cy} L ${cx} ${cy + R} A ${R} ${R} 0 0 0 ${cx + R} ${cy} Z`,
        bwTint: '#e2e8f0'
      }
    ];

    return (
      <g id="uc-quadrant-shading">
        {sectors.map(s => {
          const content = getQuadrantContent(s.q, state.quadrants.scheme);
          return (
            <path
              key={`qs-${s.q}`}
              d={s.d}
              fill={state.bwExamMode ? s.bwTint : content.tint}
              fillOpacity={state.bwExamMode ? 0.55 : 0.48}
              stroke="none"
            />
          );
        })}
      </g>
    );
  };

  // Quadrant labels (ASTC / CAST / Signs / Roman)
  const renderQuadrantLabels = () => {
    if (!state.quadrants.enabled) return null;
    const quads: { q: 1 | 2 | 3 | 4; sx: number; sy: number; signStr: string; roman: string }[] = [
      { q: 1, sx: 1, sy: 1, signStr: '$(+,\\, +)$', roman: 'I' },
      { q: 2, sx: -1, sy: 1, signStr: '$(-,\\, +)$', roman: 'II' },
      { q: 3, sx: -1, sy: -1, signStr: '$(-,\\, -)$', roman: 'III' },
      { q: 4, sx: 1, sy: -1, signStr: '$(+,\\, -)$', roman: 'IV' }
    ];

    const isInside = state.quadrants.placement === 'inside';
    const distX = isInside ? R * 0.44 : R * 1.28;
    const distY = isInside ? R * 0.44 : R * 1.08;
    const scale = state.quadrants.fontSizeScale;
    const primarySize =
      (state.quadrants.scheme === 'astc-trig'
        ? fontSize * 0.98
        : state.quadrants.scheme === 'astc-letters' || state.quadrants.scheme === 'cast-letters'
        ? fontSize * 1.48
        : fontSize * 1.18) * scale;

    const col = state.bwExamMode ? '#1e293b' : '#334155';
    const subCol = state.bwExamMode ? '#475569' : '#64748b';

    return (
      <g
        id="uc-quadrant-labels"
        opacity={state.quadrants.opacity}
        onContextMenu={e => openContextMenu(e, 'quadrant')}
      >
        {quads.map(({ q, sx, sy, signStr, roman }) => {
          const x = cx + sx * distX;
          const y = cy - sy * distY;
          const content = getQuadrantContent(q, state.quadrants.scheme);
          const isLatexPrimary = content.primary.includes('$');
          const showExtraRoman =
            state.quadrants.showRomanNumerals && state.quadrants.scheme !== 'roman';
          const showExtraSigns =
            state.quadrants.showSigns && state.quadrants.scheme !== 'signs-only';

          let yCursor = y;
          const lines: React.ReactNode[] = [];

          if (showExtraRoman) {
            lines.push(
              <text
                key={`qr-${q}`}
                x={x}
                y={yCursor - primarySize * 0.68}
                textAnchor="middle"
                fontFamily="Times New Roman, serif"
                fontSize={microFontSize * 0.9 * scale}
                fill={subCol}
              >
                {isInside ? `Quadrant ${roman}` : `Q${roman}`}
              </text>
            );
          }

          if (isLatexPrimary) {
            lines.push(
              <g key={`qp-${q}`}>
                {renderTrigLabel(
                  texEngine,
                  content.primary,
                  x,
                  yCursor + primarySize * 0.25,
                  primarySize,
                  col,
                  'middle',
                  false
                )}
              </g>
            );
          } else {
            lines.push(
              <text
                key={`qp-${q}`}
                x={x}
                y={yCursor + primarySize * 0.30}
                textAnchor="middle"
                fontFamily="Times New Roman, serif"
                fontWeight="bold"
                fontSize={primarySize}
                fill={col}
              >
                {content.primary}
              </text>
            );
          }

          let nextY = yCursor + primarySize * 0.30 + microFontSize * 1.08 * scale;
          if (content.secondary) {
            lines.push(
              <text
                key={`qsec-${q}`}
                x={x}
                y={nextY}
                textAnchor="middle"
                fontFamily="Times New Roman, serif"
                fontSize={microFontSize * 0.88 * scale}
                fill={subCol}
              >
                {content.secondary}
              </text>
            );
            nextY += microFontSize * 1.1 * scale;
          }

          if (showExtraSigns) {
            lines.push(
              <g key={`qsign-${q}`}>
                {renderTrigLabel(
                  texEngine,
                  signStr,
                  x,
                  nextY,
                  microFontSize * 0.94 * scale,
                  subCol,
                  'middle',
                  false
                )}
              </g>
            );
          }

          return <g key={`quad-${q}`}>{lines}</g>;
        })}
      </g>
    );
  };

  // Cartesian x & y axes with arrowheads matching Function Grapher
  const renderAxes = () => {
    if (!state.axes.showAxes) return null;
    const arrowSz = LAYOUT_DEFAULTS.AXIS_ARROW_SIZE;
    const xLeft = cx - axisExtend;
    const xRight = cx + axisExtend;
    const yTop = cy - axisExtend;
    const yBottom = cy + axisExtend;

    // Suppress automatic 1/-1 ticks if standard points already show coordinates on those axes
    const stdHasAxisCoord = (idx: number) =>
      state.standardPoints.enabled &&
      state.standardPoints.activeIndices[idx] &&
      !state.standardPoints.overrides[idx]?.hidden &&
      state.standardPoints.coordinateMode !== 'none';

    return (
      <g id="uc-axes-layer" className="axis-layer">
        {/* X axis */}
        <line x1={xLeft} y1={cy} x2={xRight} y2={cy} stroke="#000000" strokeWidth={1.3} />
        {/* Y axis */}
        <line x1={cx} y1={yBottom} x2={cx} y2={yTop} stroke="#000000" strokeWidth={1.3} />

        {/* Filled triangular arrowheads */}
        {state.axes.showAxisArrows && (
          <>
            <polygon
              points={`${xRight + 7},${cy} ${xRight - 1},${cy - arrowSz} ${xRight - 1},${cy + arrowSz}`}
              fill="#000000"
            />
            <polygon
              points={`${cx},${yTop - 7} ${cx - arrowSz},${yTop + 1} ${cx + arrowSz},${yTop + 1}`}
              fill="#000000"
            />
          </>
        )}

        {/* Axis labels x, y */}
        {state.axes.xAxisLabel.trim() && (
          <g>
            {renderTrigLabel(
              texEngine,
              state.axes.xAxisLabel,
              xRight + (state.axes.showAxisArrows ? 13 : 8),
              cy + fontSize * 0.34,
              fontSize,
              '#000000',
              'start',
              false
            )}
          </g>
        )}
        {state.axes.yAxisLabel.trim() && (
          <g>
            {renderTrigLabel(
              texEngine,
              state.axes.yAxisLabel,
              cx,
              yTop - (state.axes.showAxisArrows ? 12 : 7),
              fontSize,
              '#000000',
              'middle',
              false
            )}
          </g>
        )}

        {/* Origin O */}
        {state.axes.showOriginLabel && state.axes.originLabel.trim() && (
          <g>
            {renderTrigLabel(
              texEngine,
              state.axes.originLabel,
              cx - 7,
              cy + fontSize * 1.08,
              smallFontSize,
              '#0f172a',
              'end',
              true
            )}
          </g>
        )}

        {/* Unit axis ticks (1, -1) */}
        {state.axes.showUnitTicks && (
          <g id="uc-unit-ticks">
            {/* +1 on x */}
            <line x1={cx + R} y1={cy - 4} x2={cx + R} y2={cy + 4} stroke="#000" strokeWidth={1.1} />
            {!stdHasAxisCoord(0) &&
              renderTrigLabel(
                texEngine,
                '$1$',
                cx + R + 5,
                cy + fontSize * 1.15,
                smallFontSize,
                '#0f172a',
                'start',
                true
              )}

            {/* -1 on x */}
            <line x1={cx - R} y1={cy - 4} x2={cx - R} y2={cy + 4} stroke="#000" strokeWidth={1.1} />
            {!stdHasAxisCoord(8) &&
              renderTrigLabel(
                texEngine,
                '$-1$',
                cx - R - 5,
                cy + fontSize * 1.15,
                smallFontSize,
                '#0f172a',
                'end',
                true
              )}

            {/* +1 on y */}
            <line x1={cx - 4} y1={cy - R} x2={cx + 4} y2={cy - R} stroke="#000" strokeWidth={1.1} />
            {!stdHasAxisCoord(4) &&
              renderTrigLabel(
                texEngine,
                '$1$',
                cx - 8,
                cy - R - 4,
                smallFontSize,
                '#0f172a',
                'end',
                true
              )}

            {/* -1 on y */}
            <line x1={cx - 4} y1={cy + R} x2={cx + 4} y2={cy + R} stroke="#000" strokeWidth={1.1} />
            {!stdHasAxisCoord(12) &&
              renderTrigLabel(
                texEngine,
                '$-1$',
                cx - 8,
                cy + R + fontSize * 1.05,
                smallFontSize,
                '#0f172a',
                'end',
                true
              )}
          </g>
        )}

        {/* Optional radius label on +x segment */}
        {state.axes.showRadiusLabel && state.axes.radiusLabel.trim() && (
          <g>
            {renderTrigLabel(
              texEngine,
              state.axes.radiusLabel,
              cx + R * 0.5,
              cy + fontSize * 1.12,
              smallFontSize,
              '#334155',
              'middle',
              true
            )}
          </g>
        )}
      </g>
    );
  };

  // Standard 16 unit circle points (spokes, ticks, dots, radians/degrees, exact surds, optional tan rim)
  const renderStandardPointsLayer = () => {
    const sp = state.standardPoints;
    if (!sp.enabled) return null;

    const spokeCol = state.bwExamMode ? '#94a3b8' : '#cbd5e1';
    const dotCol = state.bwExamMode ? '#0f172a' : '#1e293b';
    const coordCol = '#0f172a';
    const radCol = state.bwExamMode ? '#0f172a' : '#1d4ed8';
    const degCol = state.bwExamMode ? '#475569' : '#475569';

    return (
      <g id="uc-standard-points-layer">
        {STANDARD_ANGLES.map(info => {
          const i = info.index;
          const ov = sp.overrides[i];
          if (!sp.activeIndices[i] || ov?.hidden) return null;

          const ux = Math.cos(info.rad);
          const uy = Math.sin(info.rad);
          const px = uToX(ux);
          const py = uToY(uy);
          const isAxis = info.quadrant === 0;

          // Build Coordinate Label
          let coordText = '';
          if (ov?.coordBlank || sp.coordinateMode === 'blanks') {
            coordText = '$(\\box,\\, \\box)$';
          } else if (ov?.coordLabel !== undefined) {
            coordText = ov.coordLabel;
          } else if (sp.coordinateMode === 'exact-rational') {
            coordText = formatCoordPairLatex(info.cosRational, info.sinRational);
          } else if (sp.coordinateMode === 'exact-unrational') {
            coordText = formatCoordPairLatex(info.cosUnrational, info.sinUnrational);
          } else if (sp.coordinateMode === 'decimal') {
            const cVal = Math.abs(ux) < 1e-6 ? '0' : ux.toFixed(2).replace(/\.00$/, '');
            const sVal = Math.abs(uy) < 1e-6 ? '0' : uy.toFixed(2).replace(/\.00$/, '');
            coordText = `$(${cVal},\\, ${sVal})$`;
          }

          // Build Angle Marker Label(s)
          const radStr =
            sp.radianRange === '0-2pi' ? info.radLatexPos : info.radLatexPrin;
          const degStr =
            sp.radianRange === '0-2pi' ? info.degLatexPos : info.degLatexPrin;

          let anglePrimary = '';
          let angleSecondary = '';
          if (ov?.angleBlank || sp.angleMode === 'blanks') {
            anglePrimary = '$\\box$';
          } else if (ov?.angleLabel !== undefined) {
            anglePrimary = ov.angleLabel;
          } else if (sp.angleMode === 'radians') {
            anglePrimary = `$${radStr}$`;
          } else if (sp.angleMode === 'degrees') {
            anglePrimary = `$${degStr}$`;
          } else if (sp.angleMode === 'both') {
            if (sp.anglePlacement === 'outside') {
              anglePrimary = `$${radStr}\\;(${degStr})$`;
              angleSecondary = '';
            } else {
              anglePrimary = `$${radStr}$`;
              angleSecondary = `$${degStr}$`;
            }
          }

          // Compute Coordinate Label anchor (tightly hugging outside of circle, zero overlap with axes)
          const coordFontSz = fontSize * 0.98;
          const radFontSz = fontSize * 0.92;
          const degFontSz = fontSize * 0.84;

          let coordX = cx + ux * (R + 9);
          let coordY = cy - uy * (R + 9);
          let coordAlign: 'start' | 'middle' | 'end' =
            ux > 0.12 ? 'start' : ux < -0.12 ? 'end' : 'middle';

          if (coordText) {
            const m = measureTrigLabel(texEngine, coordText, coordFontSz);
            if (i === 0) {
              coordX = cx + R + 7;
              coordY = cy + fontSize * 1.18;
              coordAlign = 'start';
            } else if (i === 8) {
              coordX = cx - R - 7;
              coordY = cy + fontSize * 1.18;
              coordAlign = 'end';
            } else if (i === 4) {
              coordX = cx + 7;
              coordY = cy - R - 7;
              coordAlign = 'start';
            } else if (i === 12) {
              coordX = cx + 7;
              coordY = cy + R + m.ascent + 5;
              coordAlign = 'start';
            } else {
              // Radial outward shift proportional to label height
              coordY += -uy * (m.height * 0.30) + m.ascent * 0.35;
              if (sp.anglePlacement === 'outside' && anglePrimary) {
                coordX += ux * 26;
                coordY -= uy * 22;
              }
            }
          }

          const cOff = ov?.coordOffset ?? { x: 0, y: 0 };
          const aOff = ov?.angleOffset ?? { x: 0, y: 0 };

          // Angle marker placement (inside vs outside)
          const radDist = sp.anglePlacement === 'inside' ? R * 0.80 : R + 16;
          const degDist = sp.anglePlacement === 'inside' ? R * 0.56 : R + 34;

          let angX = cx + ux * radDist;
          let angY = cy - uy * radDist + radFontSz * 0.32;
          let degX = cx + ux * degDist;
          let degY = cy - uy * degDist + degFontSz * 0.32;

          // Keep axis angle labels cleanly off the axis line
          if (isAxis && sp.anglePlacement === 'inside') {
            if (i === 0) {
              angX = cx + R * 0.84;
              angY = cy - 7;
              degX = cx + R * 0.60;
              degY = cy - 7;
            } else if (i === 8) {
              angX = cx - R * 0.84;
              angY = cy - 7;
              degX = cx - R * 0.60;
              degY = cy - 7;
            } else if (i === 4) {
              angX = cx - 15;
              angY = cy - R * 0.80;
              degX = cx - 15;
              degY = cy - R * 0.57;
            } else if (i === 12) {
              angX = cx - 16;
              angY = cy + R * 0.80;
              degX = cx - 16;
              degY = cy + R * 0.57;
            }
          } else if (isAxis && sp.anglePlacement === 'outside') {
            if (i === 0) {
              angX = cx + R + 12;
              angY = cy - 8;
            } else if (i === 8) {
              angX = cx - R - 12;
              angY = cy - 8;
            } else if (i === 4) {
              angX = cx - 16;
              angY = cy - R - 10;
            } else if (i === 12) {
              angX = cx - 16;
              angY = cy + R + 16;
            }
          }

          // Optional tan rim value
          const tanStr =
            sp.coordinateMode === 'exact-unrational' ? info.tanUnrational : info.tanRational;

          return (
            <g
              key={`std-${i}`}
              onContextMenu={e => openContextMenu(e, 'std-point', { stdIndex: i })}
            >
              {/* Radial Spoke (skip axes since axes already cover them) */}
              {sp.showSpokes && !isAxis && (
                <line
                  x1={cx}
                  y1={cy}
                  x2={px}
                  y2={py}
                  stroke={spokeCol}
                  strokeWidth={0.85}
                  strokeDasharray={dashArrayFor(sp.spokeStyle)}
                />
              )}

              {/* Circumference tick mark */}
              {sp.showTicks && (
                <line
                  x1={cx + ux * (R - 4)}
                  y1={cy - uy * (R - 4)}
                  x2={cx + ux * (R + 4)}
                  y2={cy - uy * (R + 4)}
                  stroke={dotCol}
                  strokeWidth={1.0}
                />
              )}

              {/* Point dot */}
              {sp.showDots && (
                <circle
                  cx={px}
                  cy={py}
                  r={3.2}
                  fill={dotCol}
                  stroke="#ffffff"
                  strokeWidth={0.85}
                  className="cursor-pointer"
                />
              )}

              {/* Angle Markers */}
              {anglePrimary && (
                <g
                  className="cursor-move select-none"
                  onMouseDown={e => onDragStdLabel(i, 'angle', e)}
                >
                  {renderTrigLabel(
                    texEngine,
                    anglePrimary,
                    angX + aOff.x,
                    angY + aOff.y,
                    radFontSz,
                    radCol,
                    'middle',
                    true
                  )}
                  {angleSecondary && sp.anglePlacement === 'inside' && (
                    <g>
                      {renderTrigLabel(
                        texEngine,
                        angleSecondary,
                        degX + aOff.x,
                        degY + aOff.y,
                        degFontSz,
                        degCol,
                        'middle',
                        true
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* Coordinate Label */}
              {coordText && (
                <g
                  className="cursor-move select-none"
                  onMouseDown={e => onDragStdLabel(i, 'coord', e)}
                >
                  {renderTrigLabel(
                    texEngine,
                    coordText,
                    coordX + cOff.x,
                    coordY + cOff.y,
                    coordFontSz,
                    coordCol,
                    coordAlign,
                    true
                  )}
                </g>
              )}

              {/* Optional Outer tan(θ) Value */}
              {sp.showTanRim && !isAxis && (
                <g>
                  {renderTrigLabel(
                    texEngine,
                    `$\\tan = ${tanStr}$`,
                    cx + ux * (R + (coordText ? 66 : 22)),
                    cy - uy * (R + (coordText ? 54 : 22)) + microFontSize * 0.3,
                    microFontSize * 0.88,
                    state.bwExamMode ? '#475569' : '#0f766e',
                    ux > 0.12 ? 'start' : ux < -0.12 ? 'end' : 'middle',
                    true
                  )}
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  // Trig Equation Guide Lines (sin θ = k, cos θ = k, tan θ = k)
  const renderGuidesLayer = () => {
    const visible = state.guides.filter(g => g.visible);
    if (visible.length === 0) return null;

    return (
      <g id="uc-guides-layer">
        {visible.map(g => {
          const col = state.bwExamMode ? '#334155' : g.color;
          const dash = dashArrayFor(g.lineStyle);

          if (g.func === 'sin') {
            const py = uToY(g.value);
            const sols = solveTrigGuideAngles('sin', g.value, state.standardPoints.radianRange);
            return (
              <g
                key={g.id}
                onContextMenu={e => openContextMenu(e, 'guide', { guideId: g.id })}
              >
                <line
                  x1={cx - axisExtend * 0.96}
                  y1={py}
                  x2={cx + axisExtend * 0.96}
                  y2={py}
                  stroke={col}
                  strokeWidth={1.35}
                  strokeDasharray={dash}
                />
                {g.showLabel && g.valueLabel.trim() && (
                  <g>
                    {renderTrigLabel(
                      texEngine,
                      g.valueLabel,
                      cx + axisExtend * 0.94,
                      py - 6,
                      smallFontSize,
                      col,
                      'end',
                      true
                    )}
                  </g>
                )}
                {g.showIntersections &&
                  sols.map((deg, idx) => {
                    const rad = degToRad(deg);
                    return (
                      <circle
                        key={`gi-${idx}`}
                        cx={uToX(Math.cos(rad))}
                        cy={uToY(Math.sin(rad))}
                        r={4.2}
                        fill="#ffffff"
                        stroke={col}
                        strokeWidth={1.8}
                      />
                    );
                  })}
              </g>
            );
          }

          if (g.func === 'cos') {
            const px = uToX(g.value);
            const sols = solveTrigGuideAngles('cos', g.value, state.standardPoints.radianRange);
            return (
              <g
                key={g.id}
                onContextMenu={e => openContextMenu(e, 'guide', { guideId: g.id })}
              >
                <line
                  x1={px}
                  y1={cy - axisExtend * 0.96}
                  x2={px}
                  y2={cy + axisExtend * 0.96}
                  stroke={col}
                  strokeWidth={1.35}
                  strokeDasharray={dash}
                />
                {g.showLabel && g.valueLabel.trim() && (
                  <g>
                    {renderTrigLabel(
                      texEngine,
                      g.valueLabel,
                      px + 6,
                      cy - axisExtend * 0.88,
                      smallFontSize,
                      col,
                      'start',
                      true
                    )}
                  </g>
                )}
                {g.showIntersections &&
                  sols.map((deg, idx) => {
                    const rad = degToRad(deg);
                    return (
                      <circle
                        key={`gi-${idx}`}
                        cx={uToX(Math.cos(rad))}
                        cy={uToY(Math.sin(rad))}
                        r={4.2}
                        fill="#ffffff"
                        stroke={col}
                        strokeWidth={1.8}
                      />
                    );
                  })}
              </g>
            );
          }

          // tan θ = k: vertical line x = 1 + line through origin and (1, k)
          const tx = uToX(1);
          const clampedK = Math.max(-1.6, Math.min(1.6, g.value));
          const ty = uToY(clampedK);
          const sols = solveTrigGuideAngles('tan', g.value, state.standardPoints.radianRange);
          return (
            <g
              key={g.id}
              onContextMenu={e => openContextMenu(e, 'guide', { guideId: g.id })}
            >
              <line
                x1={tx}
                y1={cy - axisExtend}
                x2={tx}
                y2={cy + axisExtend}
                stroke="#64748b"
                strokeWidth={1.1}
                strokeDasharray="4,3"
              />
              <line
                x1={cx - R * 1.05}
                y1={cy + clampedK * R * 1.05}
                x2={tx}
                y2={ty}
                stroke={col}
                strokeWidth={1.3}
                strokeDasharray={dash}
              />
              <circle cx={tx} cy={ty} r={3.6} fill={col} />
              {g.showLabel && g.valueLabel.trim() && (
                <g>
                  {renderTrigLabel(
                    texEngine,
                    g.valueLabel,
                    tx + 8,
                    ty + smallFontSize * 0.3,
                    smallFontSize,
                    col,
                    'start',
                    true
                  )}
                </g>
              )}
              {g.showIntersections &&
                sols.map((deg, idx) => {
                  const rad = degToRad(deg);
                  return (
                    <circle
                      key={`gi-${idx}`}
                      cx={uToX(Math.cos(rad))}
                      cy={uToY(Math.sin(rad))}
                      r={4.2}
                      fill="#ffffff"
                      stroke={col}
                      strokeWidth={1.8}
                    />
                  );
                })}
            </g>
          );
        })}
      </g>
    );
  };

  // Resolve point coordinate label for a spotlight angle
  const resolveAnglePointLabel = (ang: UnitCircleAngleDef): string => {
    if (ang.pointLabelMode === 'none') return '';
    if (ang.pointLabelMode === 'custom') return ang.customPointLabel;
    const prefix = (ang.pointPrefix || '').trim();
    if (ang.pointLabelMode === 'blank') return `$${prefix}(\\box,\\, \\box)$`;
    if (ang.pointLabelMode === 'symbolic-trig') return `$${prefix}(\\cos\\theta,\\, \\sin\\theta)$`;
    if (ang.pointLabelMode === 'decimal') {
      const r = degToRad(ang.deg);
      return `$${prefix}(${Math.cos(r).toFixed(2)},\\, ${Math.sin(r).toFixed(2)})$`;
    }
    const exact = getExactTrigStrings(ang.deg, ang.pointLabelMode === 'exact-rational');
    const pair = formatCoordPairLatex(exact.cos, exact.sin);
    if (!prefix) return pair;
    return `$${prefix}${pair.slice(1)}`;
  };

  // Resolve principal angle arc label
  const resolveAngleArcLabel = (ang: UnitCircleAngleDef): string => {
    if (ang.arcLabelMode === 'none') return '';
    if (ang.arcLabelMode === 'theta') return '$\\theta$';
    if (ang.arcLabelMode === 'custom') return ang.customArcLabel;
    const radStr = formatExactRadiansLatex(ang.deg);
    const degStr = formatDegreesLatex(ang.deg);
    if (ang.arcLabelMode === 'radians') return `$${radStr}$`;
    if (ang.arcLabelMode === 'degrees') return `$${degStr}$`;
    return `$${radStr}\\;(${degStr})$`;
  };

  // Resolve reference angle label (alpha)
  const resolveRefAngleLabel = (ang: UnitCircleAngleDef): string => {
    if (ang.refAngleLabelMode === 'none') return '';
    if (ang.refAngleLabelMode === 'alpha') return '$\\alpha$';
    if (ang.refAngleLabelMode === 'custom') return ang.customRefAngleLabel;
    const refDeg = getReferenceAngleDeg(ang.deg);
    if (ang.refAngleLabelMode === 'auto-rad') return `$${formatExactRadiansLatex(refDeg)}$`;
    return `$${formatDegreesLatex(refDeg)}$`;
  };

  // Custom Spotlight Angles (Reference Triangles, Projections, Tangent Line, Multi-Rev Arcs)
  const renderCustomAnglesLayer = () => {
    const visible = state.angles.filter(a => a.visible);
    if (visible.length === 0) return null;

    const anyTan = visible.some(a => a.showTanProjection);

    return (
      <g id="uc-custom-angles-layer">
        {/* Shared vertical tangent line x = 1 if any angle enables tangent projection */}
        {anyTan && (
          <g id="uc-tangent-axis">
            <line
              x1={uToX(1)}
              y1={cy - axisExtend * 1.05}
              x2={uToX(1)}
              y2={cy + axisExtend * 1.05}
              stroke="#64748b"
              strokeWidth={1.15}
              strokeDasharray="4,3"
            />
            {renderTrigLabel(
              texEngine,
              '$x = 1$',
              uToX(1),
              cy - axisExtend * 1.05 - 6,
              microFontSize,
              '#475569',
              'middle',
              true
            )}
          </g>
        )}

        {visible.map(ang => {
          const rad = degToRad(ang.deg);
          const ux = Math.cos(rad);
          const uy = Math.sin(rad);
          const px = uToX(ux);
          const py = uToY(uy);
          const quad = getQuadrant(ang.deg);
          const col = state.bwExamMode ? '#0f172a' : ang.color;
          const cosCol = state.bwExamMode ? '#0f172a' : '#2563eb';
          const sinCol = state.bwExamMode ? '#334155' : '#dc2626';
          const tanCol = state.bwExamMode ? '#1e293b' : '#059669';

          const exactRat = getExactTrigStrings(ang.deg, true);
          const exactUnrat = getExactTrigStrings(ang.deg, false);

          const effectivePattern: UnitCirclePatternType =
            state.bwExamMode && ang.trianglePattern === 'solid'
              ? 'stripes-right'
              : ang.trianglePattern;
          const triFill =
            effectivePattern === 'solid' ? col : `url(#uc-pat-${ang.id})`;
          const triOp =
            effectivePattern === 'solid' ? ang.triangleFillOpacity : 1;

          // Right-angle square geometry at (px, cy)
          const footDistX = Math.abs(px - cx);
          const footDistY = Math.abs(py - cy);
          const raSize = Math.min(10, footDistX * 0.35, footDistY * 0.35);
          const raSx = ux >= 0 ? -1 : 1;
          const raSy = uy >= 0 ? -1 : 1;

          // Triangle side labels
          let cosSideText = '';
          let sinSideText = '';
          let hypSideText = ang.customHypLabel || '$1$';
          if (ang.showTriangleSides) {
            if (ang.sideLabelMode === 'exact-rational') {
              cosSideText = `$${exactRat.cos}$`;
              sinSideText = `$${exactRat.sin}$`;
            } else if (ang.sideLabelMode === 'exact-unrational') {
              cosSideText = `$${exactUnrat.cos}$`;
              sinSideText = `$${exactUnrat.sin}$`;
            } else if (ang.sideLabelMode === 'lengths-positive') {
              cosSideText = `$${exactRat.cosAbs}$`;
              sinSideText = `$${exactRat.sinAbs}$`;
            } else if (ang.sideLabelMode === 'symbolic') {
              cosSideText = '$\\cos\\theta$';
              sinSideText = '$\\sin\\theta$';
            } else {
              cosSideText = ang.customCosLabel;
              sinSideText = ang.customSinLabel;
            }
          }

          // Multi-revolution / principal angle arc
          const arcGeom = ang.showAngleArc
            ? buildAngleArcGeometry(cx, cy, R * ang.arcRadiusFrac, ang.deg)
            : null;
          const arcLabel = resolveAngleArcLabel(ang);

          // Arrowhead polygon at tip of angle arc
          let arcArrowPoints = '';
          if (arcGeom && ang.arcArrow && arcGeom.pathD) {
            const arrLen = 7.5;
            const arrHalfW = 3.2;
            const tx = arcGeom.tipX;
            const ty = arcGeom.tipY;
            const bx = tx - arcGeom.tangentX * arrLen;
            const by = ty - arcGeom.tangentY * arrLen;
            const perpX = -arcGeom.tangentY * arrHalfW;
            const perpY = arcGeom.tangentX * arrHalfW;
            arcArrowPoints = `${tx.toFixed(2)},${ty.toFixed(2)} ${(bx + perpX).toFixed(2)},${(by + perpY).toFixed(2)} ${(bx - perpX).toFixed(2)},${(by - perpY).toFixed(2)}`;
          }

          // Acute reference angle arc
          const refArcGeom =
            ang.showRefAngleArc && quad !== 0
              ? buildRefAngleArcGeometry(
                  cx,
                  cy,
                  R * Math.min(0.22, Math.max(0.14, ang.arcRadiusFrac * 0.78)),
                  ang.deg
                )
              : null;
          const refArcLabel = resolveRefAngleLabel(ang);

          // Point coordinate label placement
          const pointLabel = resolveAnglePointLabel(ang);
          let ptLblX = cx + ux * (R + 15);
          let ptLblY = cy - uy * (R + 15);
          let ptAlign: 'start' | 'middle' | 'end' =
            ux > 0.14 ? 'start' : ux < -0.14 ? 'end' : 'middle';
          if (pointLabel) {
            const m = measureTrigLabel(texEngine, pointLabel, smallFontSize);
            ptLblY += -uy * (m.height * 0.34) + m.ascent * 0.36;
          }

          // Tangent projection math (x = 1, y = tan θ)
          const tanFinite = Math.abs(ux) > 0.16;
          const rawTan = tanFinite ? uy / ux : 0;
          const maxTanDisplay = 1.65;
          const tanClamped = Math.max(-maxTanDisplay, Math.min(maxTanDisplay, rawTan));
          const tanX = uToX(1);
          const tanY = uToY(tanClamped);

          // Hypotenuse label offset perpendicular to ray (pushed away from triangle interior)
          const midRayX = (cx + px) / 2;
          const midRayY = (cy + py) / 2;
          // Perpendicular pointing away from x-axis
          const perpSign = ux * uy >= 0 ? -1 : 1;
          const hypNx = -uy * perpSign;
          const hypNy = -ux * perpSign;

          return (
            <g
              key={ang.id}
              onContextMenu={e => openContextMenu(e, 'angle', { angleId: ang.id })}
            >
              {/* 1. Reference Right Triangle Fill */}
              {ang.showRefTriangle && quad !== 0 && (
                <polygon
                  points={`${cx},${cy} ${px},${cy} ${px},${py}`}
                  fill={triFill}
                  fillOpacity={triOp}
                  stroke="none"
                />
              )}

              {/* 2. Drop lines to X & Y axes */}
              {ang.showDropToXAxis && quad !== 0 && (
                <line
                  x1={px}
                  y1={py}
                  x2={px}
                  y2={cy}
                  stroke={ang.showSinProjection ? sinCol : col}
                  strokeWidth={ang.showSinProjection ? 2.1 : 1.2}
                  strokeDasharray={ang.showSinProjection ? undefined : '4,3'}
                />
              )}

              {ang.showDropToYAxis && quad !== 0 && (
                <>
                  <line
                    x1={px}
                    y1={py}
                    x2={cx}
                    y2={py}
                    stroke="#64748b"
                    strokeWidth={1.1}
                    strokeDasharray="4,3"
                  />
                  {ang.showSinProjection && (
                    <line
                      x1={cx}
                      y1={cy}
                      x2={cx}
                      y2={py}
                      stroke={sinCol}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}

              {/* 3. Horizontal cos(θ) projection on x-axis */}
              {ang.showCosProjection && Math.abs(px - cx) > 2 && (
                <line
                  x1={cx}
                  y1={cy}
                  x2={px}
                  y2={cy}
                  stroke={cosCol}
                  strokeWidth={2.3}
                  strokeLinecap="round"
                />
              )}

              {/* 4. Right-angle square marker at (px, cy) */}
              {ang.showRefTriangle && ang.showRightAngleMark && quad !== 0 && raSize >= 4 && (
                <polyline
                  points={`${px + raSx * raSize},${cy} ${px + raSx * raSize},${cy + raSy * raSize} ${px},${cy + raSy * raSize}`}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth={1.05}
                />
              )}

              {/* 5. Tangent Projection (x = 1, extended ray to (1, tan θ)) */}
              {ang.showTanProjection && tanFinite && Math.abs(rawTan) <= maxTanDisplay && (
                <g id={`uc-tan-${ang.id}`}>
                  {/* Extended ray from terminal point (or origin) to (1, tan θ) */}
                  <line
                    x1={ux >= 0 ? px : cx}
                    y1={ux >= 0 ? py : cy}
                    x2={tanX}
                    y2={tanY}
                    stroke={col}
                    strokeWidth={1.25}
                    strokeDasharray="4,3"
                  />
                  {/* Highlighted tan(θ) vertical segment on x = 1 */}
                  <line
                    x1={tanX}
                    y1={cy}
                    x2={tanX}
                    y2={tanY}
                    stroke={tanCol}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                  />
                  <circle cx={tanX} cy={tanY} r={3.4} fill={tanCol} stroke="#fff" strokeWidth={0.8} />
                  {/* Right-angle marker at (1, 0) */}
                  {Math.abs(tanY - cy) > 12 && (
                    <polyline
                      points={`${tanX - 7},${cy} ${tanX - 7},${cy + (tanClamped >= 0 ? -7 : 7)} ${tanX},${cy + (tanClamped >= 0 ? -7 : 7)}`}
                      fill="none"
                      stroke="#334155"
                      strokeWidth={0.95}
                    />
                  )}
                  {/* tan label */}
                  {renderTrigLabel(
                    texEngine,
                    ang.sideLabelMode === 'symbolic'
                      ? '$\\tan\\theta$'
                      : `$\\tan\\theta = ${exactRat.tan}$`,
                    tanX + 8,
                    (cy + tanY) / 2 + smallFontSize * 0.32,
                    smallFontSize,
                    tanCol,
                    'start',
                    true
                  )}
                  {/* Optional sec(θ) label */}
                  {ang.showSecLabel && (
                    <g>
                      {renderTrigLabel(
                        texEngine,
                        '$\\sec\\theta$',
                        (cx + tanX) / 2 + 4,
                        (cy + tanY) / 2 - (tanClamped >= 0 ? 12 : -14),
                        microFontSize,
                        col,
                        'middle',
                        true
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* 6. Axis Projection Ticks on X and Y */}
              {ang.showAxisProjTicks && quad !== 0 && (
                <g>
                  <line x1={px} y1={cy - 4} x2={px} y2={cy + 4} stroke={cosCol} strokeWidth={1.3} />
                  {renderTrigLabel(
                    texEngine,
                    `$${exactRat.cos}$`,
                    px,
                    cy + (uy >= 0 ? fontSize * 1.25 : -fontSize * 0.55),
                    microFontSize,
                    cosCol,
                    'middle',
                    true
                  )}
                  {ang.showDropToYAxis && (
                    <>
                      <line x1={cx - 4} y1={py} x2={cx + 4} y2={py} stroke={sinCol} strokeWidth={1.3} />
                      {renderTrigLabel(
                        texEngine,
                        `$${exactRat.sin}$`,
                        cx + (ux >= 0 ? -8 : 8),
                        py + microFontSize * 0.32,
                        microFontSize,
                        sinCol,
                        ux >= 0 ? 'end' : 'start',
                        true
                      )}
                    </>
                  )}
                </g>
              )}

              {/* 7. Terminal Ray */}
              {ang.showRay && (
                <line
                  x1={cx}
                  y1={cy}
                  x2={px}
                  y2={py}
                  stroke={col}
                  strokeWidth={2.0}
                  strokeDasharray={dashArrayFor(ang.rayStyle)}
                  strokeLinecap="round"
                />
              )}

              {/* 8. Multi-revolution / Principal Angle Arc */}
              {arcGeom && arcGeom.pathD && (
                <g>
                  <path
                    d={arcGeom.pathD}
                    fill="none"
                    stroke={col}
                    strokeWidth={1.45}
                    strokeLinecap="round"
                  />
                  {arcArrowPoints && <polygon points={arcArrowPoints} fill={col} />}
                  {arcLabel && (
                    <g
                      className="cursor-move select-none"
                      onMouseDown={e => onDragAngleLabel(ang.id, 'arc', e)}
                    >
                      {renderTrigLabel(
                        texEngine,
                        arcLabel,
                        arcGeom.labelX + ang.arcLabelOffset.x,
                        arcGeom.labelY + ang.arcLabelOffset.y + smallFontSize * 0.3,
                        smallFontSize,
                        col,
                        'middle',
                        true
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* 9. Acute Reference Angle Arc (α) */}
              {refArcGeom && (
                <g>
                  <path
                    d={refArcGeom.pathD}
                    fill="none"
                    stroke={state.bwExamMode ? '#475569' : '#d97706'}
                    strokeWidth={1.3}
                    strokeDasharray="3,2"
                  />
                  {refArcLabel && (
                    <g>
                      {renderTrigLabel(
                        texEngine,
                        refArcLabel,
                        refArcGeom.labelX,
                        refArcGeom.labelY + microFontSize * 0.32,
                        microFontSize,
                        state.bwExamMode ? '#334155' : '#b45309',
                        'middle',
                        true
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* 10. Reference Triangle Side Length Labels */}
              {ang.showTriangleSides && quad !== 0 && (
                <g>
                  {cosSideText && (
                    <g>
                      {renderTrigLabel(
                        texEngine,
                        cosSideText,
                        (cx + px) / 2,
                        cy + (uy >= 0 ? fontSize * 1.25 : -fontSize * 0.65),
                        smallFontSize * 0.94,
                        cosCol,
                        'middle',
                        true
                      )}
                    </g>
                  )}
                  {sinSideText && (
                    <g>
                      {renderTrigLabel(
                        texEngine,
                        sinSideText,
                        px + (ux >= 0 ? 8 : -8),
                        (cy + py) / 2 + smallFontSize * 0.32,
                        smallFontSize * 0.94,
                        sinCol,
                        ux >= 0 ? 'start' : 'end',
                        true
                      )}
                    </g>
                  )}
                  {ang.showHypLabel && hypSideText && (
                    <g>
                      {renderTrigLabel(
                        texEngine,
                        hypSideText,
                        midRayX + hypNx * 13,
                        midRayY + hypNy * 13 + microFontSize * 0.32,
                        microFontSize,
                        col,
                        'middle',
                        true
                      )}
                    </g>
                  )}
                </g>
              )}

              {/* 11. Interactive Terminal Point Dot (Drag around circle to sweep angle!) */}
              {ang.showPoint && (
                <circle
                  cx={px}
                  cy={py}
                  r={4.8}
                  fill={col}
                  stroke="#ffffff"
                  strokeWidth={1.4}
                  className="cursor-grab active:cursor-grabbing"
                  onMouseDown={e => onDragAnglePoint(ang.id, cx, cy, e)}
                >
                  <title>Drag along circle to adjust angle (hold Shift for 1° precision)</title>
                </circle>
              )}

              {/* 12. Draggable Terminal Point Coordinate Label */}
              {pointLabel && (
                <g
                  className="cursor-move select-none"
                  onMouseDown={e => onDragAngleLabel(ang.id, 'point', e)}
                >
                  {renderTrigLabel(
                    texEngine,
                    pointLabel,
                    ptLblX + ang.pointLabelOffset.x,
                    ptLblY + ang.pointLabelOffset.y,
                    smallFontSize,
                    col,
                    ptAlign,
                    true
                  )}
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  // Optional Legend Box showing custom angles & exact values
  const renderLegend = () => {
    if (!state.showLegend) return null;
    const rows = state.angles
      .filter(a => a.visible)
      .map(a => {
        const exact = getExactTrigStrings(a.deg, true);
        const radStr = formatExactRadiansLatex(a.deg);
        return {
          id: a.id,
          color: state.bwExamMode ? '#0f172a' : a.color,
          label: `$${radStr}$: $(${exact.cos},\\, ${exact.sin})$`
        };
      });
    if (rows.length === 0) return null;

    const rowH = fontSize * 1.85;
    const padX = 10;
    const padY = 8;
    const swatchW = 12;
    let maxW = 70;
    for (const r of rows) {
      const m = measureTrigLabel(texEngine, r.label, microFontSize);
      if (m.width > maxW) maxW = m.width;
    }
    const boxW = padX * 2 + swatchW + 8 + maxW;
    const boxH = padY * 2 + rows.length * rowH;

    return (
      <g
        id="uc-legend"
        transform={`translate(${state.legendPos.x}, ${state.legendPos.y})`}
        className="cursor-move select-none"
        onMouseDown={onDragLegend}
        onContextMenu={e => openContextMenu(e, 'legend')}
      >
        <rect
          x={0}
          y={0}
          width={boxW}
          height={boxH}
          rx={4}
          fill="#ffffff"
          fillOpacity={0.95}
          stroke="#cbd5e1"
          strokeWidth={1}
        />
        {rows.map((row, idx) => {
          const ry = padY + idx * rowH + rowH * 0.5;
          return (
            <g key={`leg-${row.id}`}>
              <line
                x1={padX}
                y1={ry}
                x2={padX + swatchW}
                y2={ry}
                stroke={row.color}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
              {renderTrigLabel(
                texEngine,
                row.label,
                padX + swatchW + 8,
                ry + microFontSize * 0.34,
                microFontSize,
                '#0f172a',
                'start',
                false
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const viewBoxStr = customViewBox || `0 0 ${widthPixels} ${heightPixels}`;

  return (
    <div
      className="bg-white shadow-sm border border-gray-200 relative select-none"
      style={{
        width: widthPixels * previewScale,
        height: heightPixels * previewScale
      }}
    >
      <svg
        id="unit-circle-svg"
        xmlns="http://www.w3.org/2000/svg"
        width={widthPixels * previewScale}
        height={heightPixels * previewScale}
        viewBox={viewBoxStr}
        className={cropMode ? 'cursor-crosshair' : 'cursor-default'}
        onMouseDown={handleSvgMouseDown}
        onContextMenu={handleSvgContextMenu}
      >
        {renderPatternDefs()}

        {/* Clean White Background */}
        <rect x={0} y={0} width={widthPixels} height={heightPixels} fill="#ffffff" />

        {/* Optional Chart Title */}
        {state.showTitle && state.title.trim() && (
          <g id="uc-title" className="title-layer">
            {renderTrigLabel(
              texEngine,
              state.title,
              widthPixels / 2,
              fontSize * 1.45,
              fontSize * 1.15,
              '#0f172a',
              'middle',
              false
            )}
          </g>
        )}

        <g className="data-layer">
          {/* 1. Optional Coordinate Grid */}
          {renderGrid()}

          {/* 2. Optional Quadrant Sector Shading */}
          {renderQuadrantShading()}

          {/* 3. Main Unit Circle Circumference */}
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill="none"
            stroke={state.bwExamMode ? '#0f172a' : state.circleColor}
            strokeWidth={state.circleStrokeWidth}
          />

          {/* 4. Cartesian Axes */}
          {renderAxes()}

          {/* 5. Quadrant Labels (ASTC / CAST / Signs / Roman) */}
          {renderQuadrantLabels()}

          {/* 6. Standard 16 Reference Points */}
          {renderStandardPointsLayer()}

          {/* 7. Trig Equation Guide Lines */}
          {renderGuidesLayer()}

          {/* 8. Custom Spotlight Angles, Reference Triangles, Projections & Multi-Rev Arcs */}
          {renderCustomAnglesLayer()}
        </g>

        {/* Legend Box */}
        <g className="legend-layer">{renderLegend()}</g>

        {/* Crop Selection Overlay */}
        {selectionBox && (
          <rect
            x={selectionBox.x}
            y={selectionBox.y}
            width={selectionBox.w}
            height={selectionBox.h}
            fill="rgba(59, 130, 246, 0.15)"
            stroke="#2563eb"
            strokeWidth={1.5}
            strokeDasharray="4,3"
          />
        )}
      </svg>
    </div>
  );
};
