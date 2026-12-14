import React, { useMemo } from 'react';
import {
  NormalState,
  NormalPatternType,
  LineStyleType,
  ShadedRegionDef,
  NormalContextMenuState
} from '../../utils/normalTypes';
import {
  getEffectiveSd,
  normalPdf,
  resolveRegion,
  computeAutoXRange,
  formatCleanNum,
  formatEmpiricalPct,
  EMPIRICAL_BAND_PCTS,
  EMPIRICAL_BAND_BOUNDS_Z
} from '../../utils/normalMath';
import { TexEngine } from '../../utils/textRenderer';
import { ptToSvgUnits } from '../../utils/imageExport';
import { LAYOUT_DEFAULTS } from '../../constants';
import { renderNormalLabel, measureNormalLabel } from '../../utils/normalText';

interface NormalCanvasProps {
  state: NormalState;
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
    targetType: NormalContextMenuState['targetType'],
    opts?: { targetId?: string; tickKey?: string }
  ) => void;
  onDragRegionLabel: (regionId: string, which: 'main' | 'right', e: React.MouseEvent) => void;
  onDragCurveLabel: (curveId: 'c1' | 'c2', e: React.MouseEvent) => void;
  onDragLegend: (e: React.MouseEvent) => void;
}

const dashArrayFor = (style: LineStyleType): string | undefined => {
  if (style === 'dashed') return '6,4';
  if (style === 'dotted') return '2,3';
  return undefined;
};

interface TickItem {
  key: string;
  x: number;
  label: string;
  isBlank?: boolean;
  priority: number; // higher wins deduplication
  source: 'sd' | 'mean' | 'boundary' | 'vline';
}

export const NormalCanvas: React.FC<NormalCanvasProps> = ({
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
  onDragRegionLabel,
  onDragCurveLabel,
  onDragLegend
}) => {
  const texEngine = useMemo(() => new TexEngine(), []);
  const fontSize = ptToSvgUnits(state.fontSizePt);
  const smallFontSize = fontSize * 0.86;
  const microFontSize = fontSize * 0.78;

  // Domain [xMin, xMax]
  const [xMin, xMax] = useMemo(() => {
    if (state.autoXRange) {
      return computeAutoXRange(state.curves);
    }
    const lo = Math.min(state.xMin, state.xMax);
    const hi = Math.max(state.xMin, state.xMax);
    return hi - lo < 1e-6 ? [lo - 3, hi + 3] : [lo, hi];
  }, [state.autoXRange, state.xMin, state.xMax, state.curves]);

  // Layout margins adapting to active brackets, dual-z row, title, and curve labels
  const layout = useMemo(() => {
    const empAboveLevels =
      state.empirical.enabled && state.empirical.position === 'above'
        ? (state.empirical.show68 ? 1 : 0) +
          (state.empirical.show95 ? 1 : 0) +
          (state.empirical.show997 ? 1 : 0)
        : 0;
    const empBelowLevels =
      state.empirical.enabled && state.empirical.position === 'below'
        ? (state.empirical.show68 ? 1 : 0) +
          (state.empirical.show95 ? 1 : 0) +
          (state.empirical.show997 ? 1 : 0)
        : 0;

    const customAboveTiers = state.brackets
      .filter(b => b.visible && b.position === 'above')
      .reduce((m, b) => Math.max(m, b.tier + 1), 0);
    const customBelowTiers = state.brackets
      .filter(b => b.visible && b.position === 'below')
      .reduce((m, b) => Math.max(m, b.tier + 1), 0);

    const hasTopCurveLabel = state.curves.some(c => c.enabled && c.showLabel && c.label.trim());
    const hasTopVlineLabel = state.verticalLines.some(v => v.visible && v.topLabel.trim());

    const marginTop =
      22 +
      (state.showTitle && state.title.trim() ? fontSize * 2.0 : 0) +
      (hasTopCurveLabel || hasTopVlineLabel ? fontSize * 2.2 : 10) +
      (empAboveLevels + customAboveTiers) * (fontSize * 1.65);

    const hasTicks = state.axis.tickMode !== 'none' || state.axis.showBoundaryTicks || state.axis.showMeanTicks;
    const tickRowHeight = state.axis.tickMode === 'sd-blanks' ? fontSize * 2.1 : fontSize * 1.6;
    const dualRowHeight = state.axis.showDualZRow ? fontSize * 1.65 : 0;
    const belowBracketsHeight = (empBelowLevels + customBelowTiers) * (fontSize * 1.75);

    const marginBottom =
      14 +
      (hasTicks ? tickRowHeight : 4) +
      dualRowHeight +
      belowBracketsHeight;

    const marginLeft = state.axis.showYAxis && state.axis.yAxisPosition === 'left' ? 48 : 30;
    const marginRight = state.axis.showXAxisLabel || state.axis.showDualZRow ? 48 : 30;

    const plotLeft = marginLeft;
    const plotRight = Math.max(plotLeft + 80, widthPixels - marginRight);
    const plotTop = marginTop;
    const plotBottom = Math.max(plotTop + 70, heightPixels - marginBottom);

    return {
      plotLeft,
      plotRight,
      plotWidth: plotRight - plotLeft,
      plotTop,
      plotBottom,
      plotHeight: plotBottom - plotTop,
      empAboveLevels,
      empBelowLevels
    };
  }, [state, widthPixels, heightPixels, fontSize]);

  // Vertical PDF scale
  const c1Sd = getEffectiveSd(state.curves[0]);
  const c2Sd = getEffectiveSd(state.curves[1]);

  const peak1 = normalPdf(state.curves[0].mean, state.curves[0].mean, c1Sd);
  const peak2 = state.curves[1].enabled
    ? normalPdf(state.curves[1].mean, state.curves[1].mean, c2Sd)
    : 0;

  const maxPdf =
    state.scalingMode === 'true-pdf'
      ? Math.max(peak1, peak2, 1e-9)
      : 1; // in auto-fit mode, each curve normalized to peak 1 unless comparing different SDs in true-pdf

  const xToPx = (x: number) =>
    layout.plotLeft + ((x - xMin) / (xMax - xMin)) * layout.plotWidth;

  const evalCurveDisplayY = (curveIdx: 0 | 1, x: number): number => {
    const c = state.curves[curveIdx];
    const s = curveIdx === 0 ? c1Sd : c2Sd;
    const raw = normalPdf(x, c.mean, s);
    if (state.scalingMode === 'true-pdf') {
      return raw / maxPdf;
    }
    // Auto-fit: if both curves have same SD, both reach height 1; if different SDs in auto-fit, still scale cleanly by max(peak1, peak2)
    const refPeak = state.curves[1].enabled ? Math.max(peak1, peak2) : peak1;
    return raw / Math.max(refPeak, 1e-9);
  };

  const normYToPx = (normY: number) => layout.plotBottom - normY * layout.plotHeight;

  const buildCurvePath = (curveIdx: 0 | 1): string => {
    const steps = 260;
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      const px = xToPx(x);
      const py = normYToPx(evalCurveDisplayY(curveIdx, x));
      pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    return pts.join(' ');
  };

  const buildShadedIntervalPath = (
    curveTarget: 'c1' | 'c2' | 'overlap',
    lo: number,
    hi: number
  ): string | null => {
    const clampedLo = Math.max(xMin, isFinite(lo) ? lo : xMin);
    const clampedHi = Math.min(xMax, isFinite(hi) ? hi : xMax);
    if (clampedHi <= clampedLo + 1e-9) return null;

    const steps = Math.max(40, Math.round(((clampedHi - clampedLo) / (xMax - xMin)) * 220));
    const evalY = (x: number) => {
      if (curveTarget === 'overlap' && state.curves[1].enabled) {
        return Math.min(evalCurveDisplayY(0, x), evalCurveDisplayY(1, x));
      }
      const idx: 0 | 1 = curveTarget === 'c2' && state.curves[1].enabled ? 1 : 0;
      return evalCurveDisplayY(idx, x);
    };

    const parts: string[] = [`M ${xToPx(clampedLo).toFixed(2)} ${layout.plotBottom.toFixed(2)}`];
    for (let i = 0; i <= steps; i++) {
      const x = clampedLo + (i / steps) * (clampedHi - clampedLo);
      const px = xToPx(x);
      const py = normYToPx(evalY(x));
      parts.push(`L ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    parts.push(`L ${xToPx(clampedHi).toFixed(2)} ${layout.plotBottom.toFixed(2)} Z`);
    return parts.join(' ');
  };

  /** Computes visual centroid inside a shaded interval (xCenter, yCenter) in SVG px. */
  const computeIntervalCentroid = (
    curveTarget: 'c1' | 'c2' | 'overlap',
    lo: number,
    hi: number
  ): { x: number; y: number; peakY: number } => {
    const clampedLo = Math.max(xMin, isFinite(lo) ? lo : xMin);
    const clampedHi = Math.min(xMax, isFinite(hi) ? hi : xMax);
    const evalY = (x: number) => {
      if (curveTarget === 'overlap' && state.curves[1].enabled) {
        return Math.min(evalCurveDisplayY(0, x), evalCurveDisplayY(1, x));
      }
      const idx: 0 | 1 = curveTarget === 'c2' && state.curves[1].enabled ? 1 : 0;
      return evalCurveDisplayY(idx, x);
    };

    const steps = 60;
    let sumArea = 0;
    let sumXArea = 0;
    let sumY2Area = 0;
    let maxNormY = 0;
    const dx = (clampedHi - clampedLo) / steps;
    for (let i = 0; i < steps; i++) {
      const x = clampedLo + (i + 0.5) * dx;
      const y = evalY(x);
      if (y > maxNormY) maxNormY = y;
      sumArea += y * dx;
      sumXArea += x * y * dx;
      sumY2Area += 0.5 * y * y * dx;
    }

    if (sumArea < 1e-7) {
      const midX = (clampedLo + clampedHi) / 2;
      return {
        x: xToPx(midX),
        y: layout.plotBottom - 10,
        peakY: layout.plotBottom - 16
      };
    }
    const cx = sumXArea / sumArea;
    const cyNorm = sumY2Area / sumArea;
    return {
      x: xToPx(cx),
      y: normYToPx(Math.max(0.06, cyNorm)),
      peakY: normYToPx(maxNormY)
    };
  };

  /**
   * Finds the deepest interior pocket (maximum inscribed clearance) of a shaded interval
   * so callout arrowheads sit comfortably inside the shaded area even on steep tails.
   */
  const computeCalloutInteriorAnchor = (
    curveTarget: 'c1' | 'c2' | 'overlap',
    lo: number,
    hi: number
  ): { x: number; y: number; pxLo: number; pxHi: number; evalCurvePxY: (px: number) => number } => {
    const clampedLo = Math.max(xMin, isFinite(lo) ? lo : xMin);
    const clampedHi = Math.min(xMax, isFinite(hi) ? hi : xMax);
    const pxLo = xToPx(clampedLo);
    const pxHi = xToPx(clampedHi);

    const evalY = (x: number) => {
      if (curveTarget === 'overlap' && state.curves[1].enabled) {
        return Math.min(evalCurveDisplayY(0, x), evalCurveDisplayY(1, x));
      }
      const idx: 0 | 1 = curveTarget === 'c2' && state.curves[1].enabled ? 1 : 0;
      return evalCurveDisplayY(idx, x);
    };

    const evalCurvePxY = (px: number) => {
      const mx = xMin + ((px - layout.plotLeft) / layout.plotWidth) * (xMax - xMin);
      return normYToPx(evalY(mx));
    };

    const steps = 64;
    let bestScore = -1;
    let bestX = (pxLo + pxHi) / 2;
    let bestY = layout.plotBottom - 8;

    for (let i = 1; i < steps; i++) {
      const px = pxLo + (i / steps) * (pxHi - pxLo);
      const cY = evalCurvePxY(px);
      const colH = layout.plotBottom - cY;
      if (colH <= 2) continue;

      // Local slope in screen px for accurate perpendicular distance to curve
      const eps = 1.5;
      const slopePx = (evalCurvePxY(px + eps) - evalCurvePxY(px - eps)) / (2 * eps);
      const slopeFactor = Math.hypot(1, slopePx);

      // Optimal vertical position inside column balancing bottom clearance and perpendicular curve clearance
      // Solve: (plotBottom - y) = (y - cY) / slopeFactor  =>  y = (plotBottom * slopeFactor + cY) / (1 + slopeFactor)
      const py = (layout.plotBottom * slopeFactor + cY) / (1 + slopeFactor);
      const distBottom = layout.plotBottom - py;
      const distCurve = (py - cY) / slopeFactor;
      const distLeft = isFinite(lo) ? px - pxLo : Infinity;
      const distRight = isFinite(hi) ? pxHi - px : Infinity;

      const clearance = Math.min(distBottom, distCurve, distLeft, distRight);
      if (clearance > bestScore) {
        bestScore = clearance;
        bestX = px;
        bestY = py;
      }
    }

    return { x: bestX, y: bestY, pxLo, pxHi, evalCurvePxY };
  };

  // Resolve all active regions once
  const resolvedRegions = useMemo(
    () =>
      state.regions.map(region => ({
        region,
        resolved: resolveRegion(region, state.curves)
      })),
    [state.regions, state.curves]
  );

  // Build unique SVG pattern defs for each hatched region + empirical band shade
  const renderPatternDefs = () => {
    const sp = Math.max(4, state.patternSpacing);
    const sw = Math.max(0.6, state.patternStrokeWidth);

    const makePattern = (id: string, pattern: NormalPatternType, color: string, opacity: number) => {
      if (pattern === 'solid') return null;
      const tintOpacity = Math.min(0.22, opacity * 0.35);
      const strokeOpacity = Math.min(0.95, Math.max(0.45, opacity + 0.25));

      if (pattern === 'stripes-right') {
        return (
          <pattern
            key={id}
            id={id}
            width={sp}
            height={sp}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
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
      if (pattern === 'stripes-left') {
        return (
          <pattern
            key={id}
            id={id}
            width={sp}
            height={sp}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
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
      if (pattern === 'crosshatch') {
        return (
          <pattern
            key={id}
            id={id}
            width={sp}
            height={sp}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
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
            <line
              x1={0}
              y1={0}
              x2={sp}
              y2={0}
              stroke={color}
              strokeWidth={sw}
              strokeOpacity={strokeOpacity}
            />
          </pattern>
        );
      }
      // dots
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
    for (const { region } of resolvedRegions) {
      if (region.visible && region.pattern !== 'solid') {
        const effColor = state.bwExamMode ? '#1e293b' : region.color;
        defs.push(makePattern(`norm-pat-${region.id}`, region.pattern, effColor, region.opacity));
      }
    }
    if (state.empirical.enabled && state.empirical.bandShadePattern !== 'solid') {
      const effColor = state.bwExamMode ? '#334155' : state.empirical.bandShadeColor;
      defs.push(
        makePattern(
          'norm-pat-empirical',
          state.empirical.bandShadePattern,
          effColor,
          state.empirical.bandShadeOpacity
        )
      );
    }

    return <defs>{defs}</defs>;
  };

  /** Helper to render a dimension arrow or curly brace spanning [xA, xB] at vertical coordinate y. */
  const renderHorizontalBracket = (
    key: string,
    xA: number,
    xB: number,
    y: number,
    label: string,
    style: 'arrows' | 'braces',
    position: 'above' | 'below',
    color: string,
    guideEndY?: number
  ) => {
    const pxA = xToPx(Math.max(xMin, xA));
    const pxB = xToPx(Math.min(xMax, xB));
    if (pxB - pxA < 10) return null;
    const midX = (pxA + pxB) / 2;

    if (style === 'braces') {
      const dir = position === 'above' ? -1 : 1;
      const h = 6;
      const tipY = y + dir * h;
      const d = [
        `M ${pxA.toFixed(1)} ${(y - dir * 2).toFixed(1)}`,
        `Q ${pxA.toFixed(1)} ${y.toFixed(1)} ${(pxA + Math.min(10, (pxB - pxA) / 4)).toFixed(1)} ${y.toFixed(1)}`,
        `L ${(midX - Math.min(8, (pxB - pxA) / 6)).toFixed(1)} ${y.toFixed(1)}`,
        `Q ${midX.toFixed(1)} ${y.toFixed(1)} ${midX.toFixed(1)} ${tipY.toFixed(1)}`,
        `Q ${midX.toFixed(1)} ${y.toFixed(1)} ${(midX + Math.min(8, (pxB - pxA) / 6)).toFixed(1)} ${y.toFixed(1)}`,
        `L ${(pxB - Math.min(10, (pxB - pxA) / 4)).toFixed(1)} ${y.toFixed(1)}`,
        `Q ${pxB.toFixed(1)} ${y.toFixed(1)} ${pxB.toFixed(1)} ${(y - dir * 2).toFixed(1)}`
      ].join(' ');
      const textY = position === 'above' ? tipY - 4 : tipY + smallFontSize + 2;
      return (
        <g key={key}>
          <path d={d} fill="none" stroke={color} strokeWidth={1.15} />
          {renderNormalLabel(texEngine, label, midX, textY, smallFontSize, color, 'middle', false)}
        </g>
      );
    }

    // Dimension arrow bar with filled triangular arrowheads matching Function Grapher
    const measured = measureNormalLabel(texEngine, label, smallFontSize);
    const pad = 6;
    const gapHalf = measured.width / 2 + pad;
    const hasSplit = pxB - pxA > gapHalf * 2 + 22;
    const arrLen = 7;
    const arrHalfW = 3.2;

    return (
      <g key={key}>
        {guideEndY !== undefined && (
          <>
            <line
              x1={pxA}
              y1={y}
              x2={pxA}
              y2={guideEndY}
              stroke="#94a3b8"
              strokeWidth={0.75}
              strokeDasharray="2,2"
            />
            <line
              x1={pxB}
              y1={y}
              x2={pxB}
              y2={guideEndY}
              stroke="#94a3b8"
              strokeWidth={0.75}
              strokeDasharray="2,2"
            />
          </>
        )}
        {/* End ticks */}
        <line x1={pxA} y1={y - 4} x2={pxA} y2={y + 4} stroke={color} strokeWidth={1.05} />
        <line x1={pxB} y1={y - 4} x2={pxB} y2={y + 4} stroke={color} strokeWidth={1.05} />
        {/* Filled left arrowhead */}
        <polygon
          points={`${pxA.toFixed(1)},${y.toFixed(1)} ${(pxA + arrLen).toFixed(1)},${(y - arrHalfW).toFixed(1)} ${(pxA + arrLen).toFixed(1)},${(y + arrHalfW).toFixed(1)}`}
          fill={color}
        />
        {/* Filled right arrowhead */}
        <polygon
          points={`${pxB.toFixed(1)},${y.toFixed(1)} ${(pxB - arrLen).toFixed(1)},${(y - arrHalfW).toFixed(1)} ${(pxB - arrLen).toFixed(1)},${(y + arrHalfW).toFixed(1)}`}
          fill={color}
        />
        {hasSplit ? (
          <>
            <line x1={pxA + arrLen} y1={y} x2={midX - gapHalf} y2={y} stroke={color} strokeWidth={1.15} />
            <line x1={midX + gapHalf} y1={y} x2={pxB - arrLen} y2={y} stroke={color} strokeWidth={1.15} />
            {renderNormalLabel(
              texEngine,
              label,
              midX,
              y + smallFontSize * 0.34,
              smallFontSize,
              color,
              'middle',
              false
            )}
          </>
        ) : (
          <>
            <line x1={pxA + arrLen} y1={y} x2={pxB - arrLen} y2={y} stroke={color} strokeWidth={1.15} />
            {renderNormalLabel(
              texEngine,
              label,
              midX,
              position === 'above' ? y - 5 : y + smallFontSize + 3,
              smallFontSize,
              color,
              'middle',
              true
            )}
          </>
        )}
      </g>
    );
  };

  // Compute formatted label text for a region
  const getRegionLabelText = (region: ShadedRegionDef, exactProb: number, empiricalPct: number | null): string => {
    if (region.labelMode === 'none') return '';
    if (region.labelMode === 'custom') return region.customLabel;
    if (region.labelMode === 'exact-dec') {
      const p = region.regionType === 'two-tailed' ? exactProb / 2 : exactProb;
      return `$${p.toFixed(region.labelDecimals)}$`;
    }
    if (region.labelMode === 'exact-pct') {
      const p = region.regionType === 'two-tailed' ? exactProb / 2 : exactProb;
      return `${(p * 100).toFixed(Math.min(2, region.labelDecimals))}%`;
    }
    if (region.labelMode === 'empirical-pct') {
      if (empiricalPct !== null) {
        const val = region.regionType === 'two-tailed' ? empiricalPct / 2 : empiricalPct;
        return formatEmpiricalPct(val);
      }
      const p = region.regionType === 'two-tailed' ? exactProb / 2 : exactProb;
      return `${(p * 100).toFixed(1)}%`;
    }
    return '';
  };

  // Build deduplicated axis ticks
  const ticks = useMemo(() => {
    const raw: TickItem[] = [];
    const c1 = state.curves[0];
    const c2 = state.curves[1];

    // 1. SD ticks along Curve 1
    if (
      state.axis.tickMode === 'sd-numeric' ||
      state.axis.tickMode === 'sd-symbolic' ||
      state.axis.tickMode === 'sd-z' ||
      state.axis.tickMode === 'sd-blanks'
    ) {
      for (let k = -3; k <= 3; k++) {
        const x = c1.mean + k * c1Sd;
        if (x < xMin - 1e-6 || x > xMax + 1e-6) continue;
        let lbl = '';
        if (state.axis.tickMode === 'sd-numeric') {
          lbl = `$${formatCleanNum(x, state.axis.tickDecimals)}$`;
        } else if (state.axis.tickMode === 'sd-z') {
          lbl = `$${k}$`;
        } else if (state.axis.tickMode === 'sd-symbolic') {
          if (k === 0) lbl = '$\\mu$';
          else if (k === 1) lbl = '$\\mu + \\sigma$';
          else if (k === -1) lbl = '$\\mu - \\sigma$';
          else if (k > 1) lbl = `$\\mu + ${k}\\sigma$`;
          else lbl = `$\\mu - ${Math.abs(k)}\\sigma$`;
        }
        raw.push({
          key: `sd_${k}`,
          x,
          label: lbl,
          isBlank: state.axis.tickMode === 'sd-blanks',
          priority: 1,
          source: 'sd'
        });
      }
    }

    // 2. Mean ticks
    if (state.axis.showMeanTicks && state.axis.tickMode !== 'none') {
      const m1Label =
        state.axis.tickMode === 'sd-symbolic'
          ? '$\\mu$'
          : state.axis.tickMode === 'sd-blanks'
          ? ''
          : state.curves[1].enabled && state.hypothesisTest.active
          ? `$\\mu_0 = ${formatCleanNum(c1.mean, state.axis.tickDecimals)}$`
          : `$${formatCleanNum(c1.mean, state.axis.tickDecimals)}$`;
      raw.push({
        key: 'mean_c1',
        x: c1.mean,
        label: m1Label,
        isBlank: state.axis.tickMode === 'sd-blanks',
        priority: 2,
        source: 'mean'
      });

      if (c2.enabled) {
        const m2Label = state.hypothesisTest.active
          ? `$\\mu_1 = ${formatCleanNum(c2.mean, state.axis.tickDecimals)}$`
          : `$${formatCleanNum(c2.mean, state.axis.tickDecimals)}$`;
        raw.push({
          key: 'mean_c2',
          x: c2.mean,
          label: m2Label,
          priority: 2,
          source: 'mean'
        });
      }
    }

    // 3. Region boundary ticks
    if (state.axis.showBoundaryTicks && state.axis.tickMode !== 'none') {
      for (const { region, resolved } of resolvedRegions) {
        if (!region.visible) continue;
        for (const bp of resolved.boundaryPoints) {
          if (!isFinite(bp.x) || bp.x < xMin || bp.x > xMax) continue;
          const tickKey = `reg_${region.id}_${bp.key}`;
          const defaultLbl =
            bp.customLabel && bp.customLabel.trim()
              ? bp.customLabel
              : `$${formatCleanNum(bp.x, state.axis.tickDecimals)}$`;
          raw.push({
            key: tickKey,
            x: bp.x,
            label: defaultLbl,
            priority: 3,
            source: 'boundary'
          });
        }
      }
    }

    // 4. Custom vertical lines
    for (const vl of state.verticalLines) {
      if (!vl.visible || vl.x < xMin || vl.x > xMax) continue;
      raw.push({
        key: `vline_${vl.id}`,
        x: vl.x,
        label: vl.tickLabel || `$${formatCleanNum(vl.x, state.axis.tickDecimals)}$`,
        priority: 4,
        source: 'vline'
      });
    }

    // Apply overrides & hide suppressed ticks
    const applied: TickItem[] = [];
    for (const t of raw) {
      const ov = state.axis.tickOverrides[t.key];
      if (ov === '__HIDDEN__') continue;
      applied.push({
        ...t,
        label: ov !== undefined ? ov : t.label,
        isBlank: ov !== undefined ? false : t.isBlank
      });
    }

    // Deduplicate ticks closer than 8px (higher priority wins)
    applied.sort((a, b) => b.priority - a.priority);
    const kept: TickItem[] = [];
    for (const item of applied) {
      const px = xToPx(item.x);
      const clash = kept.some(k => Math.abs(xToPx(k.x) - px) < 9);
      if (!clash) kept.push(item);
    }
    kept.sort((a, b) => a.x - b.x);
    return kept;
  }, [state, resolvedRegions, c1Sd, xMin, xMax, layout.plotLeft, layout.plotWidth]);

  // Legend items
  const legendItems = useMemo(
    () =>
      resolvedRegions
        .filter(({ region }) => region.visible && region.showInLegend)
        .map(({ region }) => ({
          id: region.id,
          label: region.legendLabel || region.name,
          color: state.bwExamMode ? '#1e293b' : region.color,
          opacity: region.opacity,
          pattern: region.pattern
        })),
    [resolvedRegions, state.bwExamMode]
  );

  // Empirical rule vertical divider positions & 8 band percentage labels
  const renderEmpiricalLayer = () => {
    if (!state.empirical.enabled) return null;
    const c1 = state.curves[0];
    const effColor = state.bwExamMode ? '#334155' : state.empirical.bandShadeColor;
    const fillVal =
      state.empirical.bandShadePattern === 'solid' ? effColor : 'url(#norm-pat-empirical)';
    const fillOp =
      state.empirical.bandShadePattern === 'solid' ? state.empirical.bandShadeOpacity : 1;

    const elements: React.ReactNode[] = [];

    // 1. Shaded selected bands
    for (let i = 0; i < 8; i++) {
      if (!state.empirical.selectedBands[i]) continue;
      const [zLo, zHi] = EMPIRICAL_BAND_BOUNDS_Z[i];
      const lo = isFinite(zLo) ? c1.mean + zLo * c1Sd : -Infinity;
      const hi = isFinite(zHi) ? c1.mean + zHi * c1Sd : Infinity;
      const d = buildShadedIntervalPath('c1', lo, hi);
      if (d) {
        elements.push(
          <path key={`emp-band-${i}`} d={d} fill={fillVal} fillOpacity={fillOp} stroke="none" />
        );
      }
    }

    // 2. Vertical SD dividers (-3, -2, -1, +1, +2, +3)
    if (state.empirical.showSdDividers) {
      for (const k of [-3, -2, -1, 1, 2, 3]) {
        const x = c1.mean + k * c1Sd;
        if (x <= xMin || x >= xMax) continue;
        const px = xToPx(x);
        const pyTop = normYToPx(evalCurveDisplayY(0, x));
        elements.push(
          <line
            key={`emp-div-${k}`}
            x1={px}
            y1={layout.plotBottom}
            x2={px}
            y2={pyTop}
            stroke="#64748b"
            strokeWidth={0.95}
            strokeDasharray="3,3"
          />
        );
      }
    }

    // 3. Individual 8 band percentage labels
    if (state.empirical.showBandPercentages) {
      for (let i = 0; i < 8; i++) {
        const pctStr = formatEmpiricalPct(EMPIRICAL_BAND_PCTS[i]);
        const [zLo, zHi] = EMPIRICAL_BAND_BOUNDS_Z[i];
        // Inner 4 bands fit inside the bell curve cleanly
        if (i >= 2 && i <= 5) {
          const zMid = i === 2 ? -1.42 : i === 3 ? -0.48 : i === 4 ? 0.48 : 1.42;
          const x = c1.mean + zMid * c1Sd;
          const curveH = evalCurveDisplayY(0, x);
          const yPx = normYToPx(i === 2 || i === 5 ? curveH * 0.45 : curveH * 0.42);
          elements.push(
            <g key={`emp-pct-${i}`}>
              {texEngine.renderToSVG(
                pctStr,
                xToPx(x),
                yPx + microFontSize * 0.3,
                microFontSize,
                '#0f172a',
                'middle',
                false,
                'text'
              )}
            </g>
          );
        } else {
          // Outer thin tails: place neatly above curve with short vertical leader line
          const zAnchor = i === 0 ? -3.28 : i === 1 ? -2.38 : i === 6 ? 2.38 : 3.28;
          const x = c1.mean + zAnchor * c1Sd;
          const px = xToPx(x);
          const curveY = normYToPx(evalCurveDisplayY(0, x));
          const lift = i === 0 || i === 7 ? 32 : 24;
          const lblY = curveY - lift;
          const targetY = Math.min(layout.plotBottom - 3, curveY + 2);
          elements.push(
            <g key={`emp-pct-${i}`}>
              <line
                x1={px}
                y1={lblY + 3}
                x2={px}
                y2={targetY}
                stroke="#64748b"
                strokeWidth={0.8}
              />
              {texEngine.renderToSVG(
                pctStr,
                px,
                lblY,
                microFontSize * 0.94,
                '#334155',
                'middle',
                true,
                'text'
              )}
            </g>
          );
        }
      }
    }

    // 4. Stacked 68% / 95% / 99.7% brackets
    const levels: { sdSpan: number; label: string }[] = [];
    if (state.empirical.show68) levels.push({ sdSpan: 1, label: '68%' });
    if (state.empirical.show95) levels.push({ sdSpan: 2, label: '95%' });
    if (state.empirical.show997) levels.push({ sdSpan: 3, label: '99.7%' });

    const rowStep = fontSize * 1.6;
    levels.forEach((lvl, idx) => {
      const xA = c1.mean - lvl.sdSpan * c1Sd;
      const xB = c1.mean + lvl.sdSpan * c1Sd;
      if (state.empirical.position === 'above') {
        const y = layout.plotTop - 10 - idx * rowStep;
        const guideEnd = normYToPx(evalCurveDisplayY(0, xA));
        elements.push(
          renderHorizontalBracket(
            `emp-br-${lvl.sdSpan}`,
            xA,
            xB,
            y,
            lvl.label,
            state.empirical.style,
            'above',
            '#0f172a',
            guideEnd
          )
        );
      } else {
        const baseBelow =
          layout.plotBottom +
          (state.axis.tickMode === 'sd-blanks' ? fontSize * 2.3 : fontSize * 1.9) +
          (state.axis.showDualZRow ? fontSize * 1.6 : 0);
        const y = baseBelow + idx * rowStep;
        elements.push(
          renderHorizontalBracket(
            `emp-br-${lvl.sdSpan}`,
            xA,
            xB,
            y,
            lvl.label,
            state.empirical.style,
            'below',
            '#0f172a'
          )
        );
      }
    });

    return <g id="empirical-layer">{elements}</g>;
  };

  // Render shaded regions + boundary lines
  const renderRegionsLayer = () => {
    return (
      <g id="regions-layer">
        {resolvedRegions.map(({ region, resolved }) => {
          if (!region.visible) return null;
          const effColor = state.bwExamMode ? '#1e293b' : region.color;
          const fillVal = region.pattern === 'solid' ? effColor : `url(#norm-pat-${region.id})`;
          const fillOp = region.pattern === 'solid' ? region.opacity : 1;

          return (
            <g
              key={region.id}
              onContextMenu={e => openContextMenu(e, 'region', { targetId: region.id })}
            >
              {resolved.intervals.map((iv, idx) => {
                const d = buildShadedIntervalPath(region.curveTarget, iv.lower, iv.upper);
                if (!d) return null;
                return (
                  <path
                    key={`${region.id}-iv-${idx}`}
                    d={d}
                    fill={fillVal}
                    fillOpacity={fillOp}
                    stroke="none"
                  />
                );
              })}

              {/* Boundary vertical lines */}
              {region.showBoundaryLines &&
                resolved.boundaryPoints.map((bp, idx) => {
                  if (!isFinite(bp.x) || bp.x < xMin || bp.x > xMax) return null;
                  const px = xToPx(bp.x);
                  let pyTop: number;
                  if (region.boundaryFullHeight) {
                    pyTop = layout.plotTop - 4;
                  } else {
                    const y1 = evalCurveDisplayY(0, bp.x);
                    const y2 = state.curves[1].enabled ? evalCurveDisplayY(1, bp.x) : 0;
                    const yVal =
                      region.curveTarget === 'c2' && state.curves[1].enabled
                        ? y2
                        : region.curveTarget === 'overlap' && state.curves[1].enabled
                        ? Math.min(y1, y2)
                        : y1;
                    pyTop = normYToPx(yVal);
                  }
                  return (
                    <line
                      key={`${region.id}-bl-${idx}`}
                      x1={px}
                      y1={layout.plotBottom}
                      x2={px}
                      y2={pyTop}
                      stroke={state.bwExamMode ? '#0f172a' : '#1e293b'}
                      strokeWidth={region.boundaryFullHeight ? 1.4 : 1.15}
                      strokeDasharray={dashArrayFor(region.boundaryLineStyle)}
                    />
                  );
                })}
            </g>
          );
        })}
      </g>
    );
  };

  // Render region labels & callout arrows on top of curves
  const renderRegionLabelsLayer = () => {
    return (
      <g id="region-labels-layer">
        {resolvedRegions.map(({ region, resolved }) => {
          if (!region.visible || region.labelMode === 'none') return null;
          const labelText = getRegionLabelText(region, resolved.exactProb, resolved.empiricalPct);
          if (!labelText.trim()) return null;

          return resolved.intervals.map((iv, idx) => {
            const isSecond = idx === 1;
            const centroid = computeIntervalCentroid(region.curveTarget, iv.lower, iv.upper);
            const offset = isSecond
              ? region.labelOffsetRight ?? { x: -region.labelOffset.x, y: region.labelOffset.y }
              : region.labelOffset;

            const lx = centroid.x + offset.x;
            const ly = centroid.y + offset.y;

            if (region.labelPlacement === 'callout') {
              const anchor = computeCalloutInteriorAnchor(region.curveTarget, iv.lower, iv.upper);
              const anchorX = anchor.x + (region.calloutTargetOffset?.x || 0);
              const anchorY = Math.min(
                layout.plotBottom - 3,
                anchor.y + (region.calloutTargetOffset?.y || 0)
              );

              // Direction from label text box toward the interior anchor
              const originY = ly - fontSize * 0.25;
              const rawDx = anchorX - lx;
              const rawDy = anchorY - originY;
              const rawDist = Math.hypot(rawDx, rawDy) || 1;
              const ux = rawDx / rawDist;
              const uy = rawDy / rawDist;

              // Compact filled black triangle (length 5.5px, half-width 2.8px)
              const arrLen = 5.5;
              const arrHalfW = 2.8;

              // Position tip so the center of the triangle sits at the interior anchor,
              // keeping the entire triangle comfortably inside the shaded area.
              let tipX = anchorX + ux * (arrLen * 0.48);
              let tipY = anchorY + uy * (arrLen * 0.48);

              // Clamp tip inside baseline & finite vertical edges
              const minXBound = isFinite(iv.lower) ? anchor.pxLo + 2 : layout.plotLeft + 2;
              const maxXBound = isFinite(iv.upper) ? anchor.pxHi - 2 : layout.plotRight - 2;
              tipX = Math.max(minXBound, Math.min(maxXBound, tipX));
              tipY = Math.min(layout.plotBottom - 2.2, tipY);

              // Compute rear base corners and push deeper if either corner touches or rises above the curve
              const pxPerp = -uy * arrHalfW;
              const pyPerp = ux * arrHalfW;
              const checkBaseOverflow = (tx: number, ty: number) => {
                const bx = tx - ux * arrLen;
                const by = ty - uy * arrLen;
                const c1x = bx + pxPerp;
                const c1y = by + pyPerp;
                const c2x = bx - pxPerp;
                const c2y = by - pyPerp;
                const over1 = anchor.evalCurvePxY(c1x) + 1.5 - c1y;
                const over2 = anchor.evalCurvePxY(c2x) + 1.5 - c2y;
                return Math.max(0, over1, over2);
              };

              const overflowY = checkBaseOverflow(tipX, tipY);
              if (overflowY > 0) {
                tipY = Math.min(layout.plotBottom - 2.0, tipY + overflowY);
              }

              const baseX = tipX - ux * arrLen;
              const baseY = tipY - uy * arrLen;
              const corner1X = baseX + pxPerp;
              const corner1Y = baseY + pyPerp;
              const corner2X = baseX - pxPerp;
              const corner2Y = baseY - pyPerp;

              // Trim shaft start outside label text box
              const shaftDist = Math.hypot(baseX - lx, baseY - originY);
              const trim = Math.min(shaftDist * 0.48, fontSize * 0.95);
              const startX = lx + ux * trim;
              const startY = originY + uy * trim;

              return (
                <g
                  key={`${region.id}-lbl-${idx}`}
                  className="cursor-move select-none"
                  onMouseDown={e => onDragRegionLabel(region.id, isSecond ? 'right' : 'main', e)}
                  onContextMenu={e => openContextMenu(e, 'region', { targetId: region.id })}
                >
                  {shaftDist > 6 && (
                    <>
                      <line
                        x1={startX}
                        y1={startY}
                        x2={baseX}
                        y2={baseY}
                        stroke="#000000"
                        strokeWidth={1.15}
                      />
                      <polygon
                        points={`${tipX.toFixed(2)},${tipY.toFixed(2)} ${corner1X.toFixed(2)},${corner1Y.toFixed(2)} ${corner2X.toFixed(2)},${corner2Y.toFixed(2)}`}
                        fill="#000000"
                      />
                    </>
                  )}
                  {renderNormalLabel(
                    texEngine,
                    labelText,
                    lx,
                    ly,
                    fontSize * 0.95,
                    '#0f172a',
                    'middle',
                    true
                  )}
                </g>
              );
            }

            return (
              <g
                key={`${region.id}-lbl-${idx}`}
                className="cursor-move select-none"
                onMouseDown={e => onDragRegionLabel(region.id, isSecond ? 'right' : 'main', e)}
                onContextMenu={e => openContextMenu(e, 'region', { targetId: region.id })}
              >
                {renderNormalLabel(
                  texEngine,
                  labelText,
                  lx,
                  ly + fontSize * 0.32,
                  fontSize * 0.95,
                  '#0f172a',
                  'middle',
                  false
                )}
              </g>
            );
          });
        })}
      </g>
    );
  };

  // Custom brackets layer (e.g. Reject H0 / Do not reject H0, Confidence Interval)
  const renderCustomBracketsLayer = () => {
    const visible = state.brackets.filter(b => b.visible);
    if (visible.length === 0) return null;

    const rowStep = fontSize * 1.65;
    const baseAbove = layout.plotTop - 12 - layout.empAboveLevels * rowStep;
    const baseBelow =
      layout.plotBottom +
      (state.axis.tickMode === 'sd-blanks' ? fontSize * 2.3 : fontSize * 1.9) +
      (state.axis.showDualZRow ? fontSize * 1.6 : 0) +
      layout.empBelowLevels * rowStep;

    return (
      <g id="custom-brackets-layer">
        {visible.map(b => {
          const y =
            b.position === 'above'
              ? baseAbove - b.tier * rowStep
              : baseBelow + b.tier * rowStep;
          const color = state.bwExamMode ? '#0f172a' : b.color;
          return renderHorizontalBracket(
            `cbr-${b.id}`,
            b.a,
            b.b,
            y,
            b.label,
            b.style,
            b.position,
            color
          );
        })}
      </g>
    );
  };

  // Optional vertical density axis
  const renderYAxis = () => {
    if (!state.axis.showYAxis) return null;
    const axisX =
      state.axis.yAxisPosition === 'zero' && xMin <= 0 && xMax >= 0
        ? xToPx(0)
        : layout.plotLeft;

    const yAxisTop = layout.plotTop - 12;
    const refPeak =
      state.scalingMode === 'true-pdf'
        ? maxPdf
        : state.curves[1].enabled
        ? Math.max(peak1, peak2)
        : peak1;

    const arrowSize = LAYOUT_DEFAULTS.AXIS_ARROW_SIZE;

    return (
      <g id="y-axis-layer">
        <line
          x1={axisX}
          y1={layout.plotBottom}
          x2={axisX}
          y2={yAxisTop}
          stroke="black"
          strokeWidth={1.3}
        />
        {state.axis.showAxisArrows && (
          <polygon
            points={`${axisX},${yAxisTop - 8} ${axisX - arrowSize},${yAxisTop} ${axisX + arrowSize},${yAxisTop}`}
            fill="black"
          />
        )}
        {state.axis.yAxisLabel.trim() &&
          renderNormalLabel(
            texEngine,
            state.axis.yAxisLabel,
            axisX - 8,
            yAxisTop + fontSize * 0.35,
            fontSize,
            '#000000',
            'end',
            false
          )}
        {state.axis.showYAxisTicks &&
          [0.5, 1.0].map(frac => {
            const py = normYToPx(frac);
            const val = refPeak * frac;
            return (
              <g key={`ytick-${frac}`}>
                <line x1={axisX - 4} y1={py} x2={axisX} y2={py} stroke="black" strokeWidth={1} />
                {renderNormalLabel(
                  texEngine,
                  `$${val.toFixed(2)}$`,
                  axisX - 7,
                  py + smallFontSize * 0.32,
                  smallFontSize,
                  '#334155',
                  'end',
                  false
                )}
              </g>
            );
          })}
      </g>
    );
  };

  // Dual z-score axis row underneath X ticks
  const renderDualZRow = () => {
    if (!state.axis.showDualZRow) return null;
    const c1 = state.curves[0];
    const rowY = layout.plotBottom + fontSize * 2.85;
    return (
      <g id="dual-z-row">
        {renderNormalLabel(
          texEngine,
          '$z$',
          layout.plotRight + (state.axis.showAxisArrows ? 22 : 14),
          rowY,
          fontSize,
          '#475569',
          'start',
          false
        )}
        {[-3, -2, -1, 0, 1, 2, 3].map(k => {
          const x = c1.mean + k * c1Sd;
          if (x < xMin || x > xMax) return null;
          return (
            <g key={`dual-z-${k}`}>
              {texEngine.renderToSVG(
                `$${k}$`,
                xToPx(x),
                rowY,
                smallFontSize,
                '#475569',
                'middle',
                false,
                'text'
              )}
            </g>
          );
        })}
      </g>
    );
  };

  // Optional Legend Box
  const renderLegend = () => {
    if (!state.showLegend || legendItems.length === 0) return null;
    const rowH = fontSize * 1.55;
    const padX = 10;
    const padY = 8;
    const swatchW = 16;
    const swatchH = 10;
    let maxTextW = 60;
    for (const item of legendItems) {
      const m = measureNormalLabel(texEngine, item.label, smallFontSize);
      if (m.width > maxTextW) maxTextW = m.width;
    }
    const boxW = padX * 2 + swatchW + 8 + maxTextW;
    const boxH = padY * 2 + legendItems.length * rowH - 3;

    return (
      <g
        id="normal-legend"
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
          fillOpacity={0.94}
          stroke="#cbd5e1"
          strokeWidth={1}
        />
        {legendItems.map((item, idx) => {
          const ry = padY + idx * rowH;
          const fillVal = item.pattern === 'solid' ? item.color : `url(#norm-pat-${item.id})`;
          const fillOp = item.pattern === 'solid' ? item.opacity : 1;
          return (
            <g key={`leg-${item.id}`}>
              <rect
                x={padX}
                y={ry + 1}
                width={swatchW}
                height={swatchH}
                fill={fillVal}
                fillOpacity={fillOp}
                stroke="#475569"
                strokeWidth={0.75}
              />
              {renderNormalLabel(
                texEngine,
                item.label,
                padX + swatchW + 8,
                ry + swatchH * 0.88,
                smallFontSize,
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
        id="normal-svg"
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
          <g id="normal-title" className="title-layer">
            {renderNormalLabel(
              texEngine,
              state.title,
              widthPixels / 2,
              fontSize * 1.5,
              fontSize * 1.15,
              '#0f172a',
              'middle',
              false
            )}
          </g>
        )}

        {/* Shaded Regions & Empirical Bands */}
        <g className="data-layer">
        {renderEmpiricalLayer()}
        {renderRegionsLayer()}

        {/* Mean Centerlines */}
        {state.curves.map((curve, idx) => {
          if (!curve.enabled || !curve.showMeanLine) return null;
          if (curve.mean < xMin || curve.mean > xMax) return null;
          const px = xToPx(curve.mean);
          const pyPeak = normYToPx(evalCurveDisplayY(idx as 0 | 1, curve.mean));
          return (
            <line
              key={`mean-line-${curve.id}`}
              x1={px}
              y1={layout.plotBottom}
              x2={px}
              y2={pyPeak}
              stroke="#64748b"
              strokeWidth={1}
              strokeDasharray={dashArrayFor(curve.meanLineStyle)}
            />
          );
        })}

        {/* Custom Vertical Reference Lines */}
        {state.verticalLines.map(vl => {
          if (!vl.visible || vl.x < xMin || vl.x > xMax) return null;
          const px = xToPx(vl.x);
          const maxCurveY = Math.max(
            evalCurveDisplayY(0, vl.x),
            state.curves[1].enabled ? evalCurveDisplayY(1, vl.x) : 0
          );
          const pyTop = vl.fullHeight ? layout.plotTop - 4 : normYToPx(maxCurveY);
          const col = state.bwExamMode ? '#0f172a' : vl.color;
          return (
            <g
              key={`vline-${vl.id}`}
              onContextMenu={e => openContextMenu(e, 'vline', { targetId: vl.id })}
            >
              <line
                x1={px}
                y1={layout.plotBottom}
                x2={px}
                y2={pyTop}
                stroke={col}
                strokeWidth={1.3}
                strokeDasharray={dashArrayFor(vl.lineStyle)}
              />
              {vl.topLabel.trim() &&
                renderNormalLabel(
                  texEngine,
                  vl.topLabel,
                  px,
                  pyTop - 6,
                  smallFontSize,
                  col,
                  'middle',
                  true
                )}
            </g>
          );
        })}

        {/* Bell Curves */}
        {state.curves.map((curve, idx) => {
          if (!curve.enabled) return null;
          const strokeCol = state.bwExamMode ? '#0f172a' : curve.color;
          const peakX = xToPx(curve.mean);
          const peakY = normYToPx(evalCurveDisplayY(idx as 0 | 1, curve.mean));
          return (
            <g
              key={`curve-${curve.id}`}
              onContextMenu={e => openContextMenu(e, 'curve', { targetId: curve.id })}
            >
              <path
                d={buildCurvePath(idx as 0 | 1)}
                fill="none"
                stroke={strokeCol}
                strokeWidth={curve.strokeWidth}
                strokeDasharray={dashArrayFor(curve.lineStyle)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {curve.showLabel && curve.label.trim() && (
                <g
                  className="cursor-move select-none"
                  onMouseDown={e => onDragCurveLabel(curve.id, e)}
                >
                  {renderNormalLabel(
                    texEngine,
                    curve.label,
                    peakX + curve.labelOffset.x,
                    peakY - 12 + curve.labelOffset.y,
                    fontSize * 0.96,
                    strokeCol,
                    'middle',
                    true
                  )}
                </g>
              )}
            </g>
          );
        })}

        {/* Optional Vertical Density Axis */}
        {renderYAxis()}

        {/* Horizontal Baseline Axis (Function Grapher filled black arrowheads) */}
        <g id="x-axis-layer" className="axis-layer">
          <line
            x1={layout.plotLeft - 8}
            y1={layout.plotBottom}
            x2={layout.plotRight + 8}
            y2={layout.plotBottom}
            stroke="black"
            strokeWidth={1.4}
          />
          {state.axis.showAxisArrows && (
            <>
              <polygon
                points={`${layout.plotLeft - 16},${layout.plotBottom} ${layout.plotLeft - 8},${layout.plotBottom - LAYOUT_DEFAULTS.AXIS_ARROW_SIZE} ${layout.plotLeft - 8},${layout.plotBottom + LAYOUT_DEFAULTS.AXIS_ARROW_SIZE}`}
                fill="black"
              />
              <polygon
                points={`${layout.plotRight + 16},${layout.plotBottom} ${layout.plotRight + 8},${layout.plotBottom - LAYOUT_DEFAULTS.AXIS_ARROW_SIZE} ${layout.plotRight + 8},${layout.plotBottom + LAYOUT_DEFAULTS.AXIS_ARROW_SIZE}`}
                fill="black"
              />
            </>
          )}
          {state.axis.showXAxisLabel && state.axis.xAxisLabel.trim() && (
            <g>
              {renderNormalLabel(
                texEngine,
                state.axis.xAxisLabel,
                layout.plotRight + (state.axis.showAxisArrows ? 22 : 14),
                layout.plotBottom + fontSize * 0.35,
                fontSize,
                '#000000',
                'start',
                false
              )}
            </g>
          )}
          {state.axis.showDualZRow && !state.axis.showXAxisLabel && (
            <g>
              {renderNormalLabel(
                texEngine,
                '$x$',
                layout.plotRight + (state.axis.showAxisArrows ? 22 : 14),
                layout.plotBottom + fontSize * 1.35,
                fontSize,
                '#000000',
                'start',
                false
              )}
            </g>
          )}
        </g>

        {/* Axis Ticks */}
        <g id="x-ticks-layer" className="axis-labels-layer">
          {ticks.map(t => {
            const px = xToPx(t.x);
            return (
              <g
                key={t.key}
                className="cursor-pointer"
                onContextMenu={e => openContextMenu(e, 'tick', { tickKey: t.key })}
              >
                <line
                  x1={px}
                  y1={layout.plotBottom}
                  x2={px}
                  y2={layout.plotBottom + 5}
                  stroke="black"
                  strokeWidth={1.15}
                />
                {t.isBlank ? (
                  <rect
                    x={px - 17}
                    y={layout.plotBottom + 8}
                    width={34}
                    height={fontSize * 1.45}
                    rx={2}
                    fill="#ffffff"
                    stroke="#475569"
                    strokeWidth={1}
                  />
                ) : (
                  t.label.trim() &&
                  renderNormalLabel(
                    texEngine,
                    t.label,
                    px,
                    layout.plotBottom + fontSize * 1.45,
                    smallFontSize,
                    '#000000',
                    'middle',
                    false
                  )
                )}
              </g>
            );
          })}
        </g>

        {/* Dual z-axis Row */}
        {renderDualZRow()}

        {/* Custom Interval Brackets */}
        {renderCustomBracketsLayer()}

        {/* Region Labels & Callouts */}
        {renderRegionLabelsLayer()}
        </g>

        {/* Legend Box */}
        <g className="legend-layer">
          {renderLegend()}
        </g>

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
