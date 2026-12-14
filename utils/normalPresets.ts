import {
  NormalState,
  CurveDef,
  ShadedRegionDef,
  EmpiricalRuleConfig,
  HypothesisTestConfig,
  AxisConfig
} from './normalTypes';
import { computeHypothesisTestStats } from './normalMath';

export interface NormalPreset {
  id: string;
  curriculum: 'General' | 'Methods' | 'Specialist';
  name: string;
  description: string;
  build: () => NormalState;
}

const makeBaseCurve1 = (overrides: Partial<CurveDef> = {}): CurveDef => ({
  id: 'c1',
  enabled: true,
  name: 'Curve 1',
  mean: 0,
  sd: 1,
  useSampleSize: false,
  sampleSize: 25,
  color: '#0f172a',
  strokeWidth: 2,
  lineStyle: 'solid',
  showMeanLine: true,
  meanLineStyle: 'dashed',
  label: '$Z \\sim \\mathrm{N}(0, 1)$',
  showLabel: false,
  labelOffset: { x: 0, y: 0 },
  ...overrides
});

const makeBaseCurve2 = (overrides: Partial<CurveDef> = {}): CurveDef => ({
  id: 'c2',
  enabled: false,
  name: 'Curve 2',
  mean: 2,
  sd: 1,
  useSampleSize: false,
  sampleSize: 25,
  color: '#334155',
  strokeWidth: 2,
  lineStyle: 'dashed',
  showMeanLine: true,
  meanLineStyle: 'dotted',
  label: '$H_1$',
  showLabel: true,
  labelOffset: { x: 0, y: 0 },
  ...overrides
});

const makeBaseEmpirical = (overrides: Partial<EmpiricalRuleConfig> = {}): EmpiricalRuleConfig => ({
  enabled: false,
  show68: true,
  show95: true,
  show997: true,
  position: 'above',
  style: 'arrows',
  showBandPercentages: true,
  showSdDividers: true,
  selectedBands: [false, false, false, false, false, false, false, false],
  bandShadeColor: '#93c5fd',
  bandShadeOpacity: 0.55,
  bandShadePattern: 'solid',
  ...overrides
});

const makeBaseHypothesis = (overrides: Partial<HypothesisTestConfig> = {}): HypothesisTestConfig => ({
  active: false,
  tail: 'right',
  alpha: 0.05,
  useManualCritical: false,
  criticalValue: 51.645,
  criticalValueUpper: 51.96,
  showAlpha: true,
  showBeta: true,
  showPower: false,
  showRetention: false,
  showDecisionBrackets: true,
  criticalLabel: '$c$',
  criticalLabelUpper: '$c_2$',
  ...overrides
});

const makeBaseAxis = (overrides: Partial<AxisConfig> = {}): AxisConfig => ({
  tickMode: 'sd-numeric',
  showDualZRow: false,
  showAxisArrows: true,
  xAxisLabel: '$x$',
  showXAxisLabel: true,
  showYAxis: false,
  yAxisPosition: 'zero',
  yAxisLabel: '$f(x)$',
  showYAxisTicks: false,
  tickDecimals: -1,
  showBoundaryTicks: true,
  showMeanTicks: true,
  tickOverrides: {},
  ...overrides
});

const makeBaseState = (overrides: Partial<NormalState> = {}): NormalState => ({
  presetId: 'methods-central',
  curves: [makeBaseCurve1(), makeBaseCurve2()],
  scalingMode: 'auto-fit',
  autoXRange: true,
  xMin: -4,
  xMax: 4,
  regions: [],
  empirical: makeBaseEmpirical(),
  brackets: [],
  verticalLines: [],
  hypothesisTest: makeBaseHypothesis(),
  axis: makeBaseAxis(),
  showLegend: false,
  legendPos: { x: 16, y: 16 },
  title: '',
  showTitle: false,
  dimCm: { width: 15, height: 8.5 },
  fontSizePt: 11,
  bwExamMode: false,
  patternSpacing: 7,
  patternStrokeWidth: 1.1,
  ...overrides
});

/** Synchronizes shaded regions & decision brackets from Specialist Hypothesis Test parameters. */
export function buildHypothesisTestRegions(
  c1: CurveDef,
  c2: CurveDef,
  ht: HypothesisTestConfig,
  bwMode: boolean
): {
  regions: ShadedRegionDef[];
  brackets: NormalState['brackets'];
} {
  const stats = computeHypothesisTestStats(c1, c2, ht);
  const regions: ShadedRegionDef[] = [];
  const brackets: NormalState['brackets'] = [];

  const alphaColor = bwMode ? '#334155' : '#ef4444';
  const betaColor = bwMode ? '#64748b' : '#3b82f6';
  const powerColor = bwMode ? '#94a3b8' : '#10b981';
  const retentionColor = bwMode ? '#cbd5e1' : '#94a3b8';

  const cLo = stats.critLower;
  const cHi = stats.critUpper;

  // Optional Retention region (under H0)
  if (ht.showRetention) {
    if (ht.tail === 'right' && cHi !== null) {
      regions.push({
        id: 'ht-retention',
        name: 'Correct Retention (1 - α)',
        visible: true,
        curveTarget: 'c1',
        regionType: 'left',
        boundMode: 'x',
        a: 0,
        b: cHi,
        prob: 1 - ht.alpha,
        symmetricTwoTail: true,
        color: retentionColor,
        opacity: 0.2,
        pattern: 'solid',
        showBoundaryLines: false,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: false,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$1 - \\alpha$',
        labelPlacement: 'inside',
        labelOffset: { x: -12, y: 0 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Correct Retention ($1 - \\alpha$)'
      });
    } else if (ht.tail === 'left' && cLo !== null) {
      regions.push({
        id: 'ht-retention',
        name: 'Correct Retention (1 - α)',
        visible: true,
        curveTarget: 'c1',
        regionType: 'right',
        boundMode: 'x',
        a: cLo,
        b: 0,
        prob: 1 - ht.alpha,
        symmetricTwoTail: true,
        color: retentionColor,
        opacity: 0.2,
        pattern: 'solid',
        showBoundaryLines: false,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: false,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$1 - \\alpha$',
        labelPlacement: 'inside',
        labelOffset: { x: 12, y: 0 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Correct Retention ($1 - \\alpha$)'
      });
    } else if (ht.tail === 'two-tailed' && cLo !== null && cHi !== null) {
      regions.push({
        id: 'ht-retention',
        name: 'Correct Retention (1 - α)',
        visible: true,
        curveTarget: 'c1',
        regionType: 'between',
        boundMode: 'x',
        a: cLo,
        b: cHi,
        prob: 1 - ht.alpha,
        symmetricTwoTail: true,
        color: retentionColor,
        opacity: 0.2,
        pattern: 'solid',
        showBoundaryLines: false,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: false,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$1 - \\alpha$',
        labelPlacement: 'inside',
        labelOffset: { x: 0, y: 0 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Correct Retention ($1 - \\alpha$)'
      });
    }
  }

  // Optional Power (1 - β) under H1
  if (ht.showPower && c2.enabled) {
    if (ht.tail === 'right' && cHi !== null) {
      regions.push({
        id: 'ht-power',
        name: 'Power (1 - β)',
        visible: true,
        curveTarget: 'c2',
        regionType: 'right',
        boundMode: 'x',
        a: cHi,
        b: 0,
        prob: stats.power,
        symmetricTwoTail: true,
        color: powerColor,
        opacity: 0.28,
        pattern: bwMode ? 'dots' : 'solid',
        showBoundaryLines: false,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: false,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$1 - \\beta$',
        labelPlacement: 'inside',
        labelOffset: { x: 14, y: 0 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Power ($1 - \\beta$)'
      });
    } else if (ht.tail === 'left' && cLo !== null) {
      regions.push({
        id: 'ht-power',
        name: 'Power (1 - β)',
        visible: true,
        curveTarget: 'c2',
        regionType: 'left',
        boundMode: 'x',
        a: 0,
        b: cLo,
        prob: stats.power,
        symmetricTwoTail: true,
        color: powerColor,
        opacity: 0.28,
        pattern: bwMode ? 'dots' : 'solid',
        showBoundaryLines: false,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: false,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$1 - \\beta$',
        labelPlacement: 'inside',
        labelOffset: { x: -14, y: 0 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Power ($1 - \\beta$)'
      });
    } else if (ht.tail === 'two-tailed' && cLo !== null && cHi !== null) {
      regions.push({
        id: 'ht-power',
        name: 'Power (1 - β)',
        visible: true,
        curveTarget: 'c2',
        regionType: 'two-tailed',
        boundMode: 'x',
        a: cLo,
        b: cHi,
        prob: stats.power,
        symmetricTwoTail: false,
        color: powerColor,
        opacity: 0.28,
        pattern: bwMode ? 'dots' : 'solid',
        showBoundaryLines: false,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: false,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$1 - \\beta$',
        labelPlacement: 'inside',
        labelOffset: { x: 0, y: 0 },
        labelOffsetRight: { x: 12, y: 0 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Power ($1 - \\beta$)'
      });
    }
  }

  // Type II Error (β) under H1
  if (ht.showBeta && c2.enabled) {
    if (ht.tail === 'right' && cHi !== null) {
      regions.push({
        id: 'ht-beta',
        name: 'Type II Error (β)',
        visible: true,
        curveTarget: 'c2',
        regionType: 'left',
        boundMode: 'x',
        a: 0,
        b: cHi,
        prob: stats.beta,
        symmetricTwoTail: true,
        color: betaColor,
        opacity: bwMode ? 0.5 : 0.45,
        pattern: 'stripes-left',
        showBoundaryLines: true,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: true,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$\\beta$',
        labelPlacement: 'callout',
        labelOffset: { x: -34, y: -38 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Type II Error ($\\beta$)',
        boundLabelB: ht.criticalLabel
      });
    } else if (ht.tail === 'left' && cLo !== null) {
      regions.push({
        id: 'ht-beta',
        name: 'Type II Error (β)',
        visible: true,
        curveTarget: 'c2',
        regionType: 'right',
        boundMode: 'x',
        a: cLo,
        b: 0,
        prob: stats.beta,
        symmetricTwoTail: true,
        color: betaColor,
        opacity: bwMode ? 0.5 : 0.45,
        pattern: 'stripes-left',
        showBoundaryLines: true,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: true,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$\\beta$',
        labelPlacement: 'callout',
        labelOffset: { x: 34, y: -38 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Type II Error ($\\beta$)',
        boundLabelA: ht.criticalLabel
      });
    } else if (ht.tail === 'two-tailed' && cLo !== null && cHi !== null) {
      regions.push({
        id: 'ht-beta',
        name: 'Type II Error (β)',
        visible: true,
        curveTarget: 'c2',
        regionType: 'between',
        boundMode: 'x',
        a: cLo,
        b: cHi,
        prob: stats.beta,
        symmetricTwoTail: false,
        color: betaColor,
        opacity: bwMode ? 0.5 : 0.45,
        pattern: 'stripes-left',
        showBoundaryLines: true,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: true,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$\\beta$',
        labelPlacement: 'callout',
        labelOffset: { x: -20, y: -42 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Type II Error ($\\beta$)',
        boundLabelA: ht.criticalLabel,
        boundLabelB: ht.criticalLabelUpper
      });
    }
  }

  // Type I Error (α) under H0
  if (ht.showAlpha) {
    if (ht.tail === 'right' && cHi !== null) {
      regions.push({
        id: 'ht-alpha',
        name: 'Type I Error (α)',
        visible: true,
        curveTarget: 'c1',
        regionType: 'right',
        boundMode: 'x',
        a: cHi,
        b: 0,
        prob: stats.alpha,
        symmetricTwoTail: true,
        color: alphaColor,
        opacity: bwMode ? 0.65 : 0.55,
        pattern: 'stripes-right',
        showBoundaryLines: true,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: true,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$\\alpha$',
        labelPlacement: 'callout',
        labelOffset: { x: 36, y: -42 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Type I Error ($\\alpha$)',
        boundLabelA: ht.criticalLabel
      });
    } else if (ht.tail === 'left' && cLo !== null) {
      regions.push({
        id: 'ht-alpha',
        name: 'Type I Error (α)',
        visible: true,
        curveTarget: 'c1',
        regionType: 'left',
        boundMode: 'x',
        a: 0,
        b: cLo,
        prob: stats.alpha,
        symmetricTwoTail: true,
        color: alphaColor,
        opacity: bwMode ? 0.65 : 0.55,
        pattern: 'stripes-right',
        showBoundaryLines: true,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: true,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$\\alpha$',
        labelPlacement: 'callout',
        labelOffset: { x: -36, y: -42 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Type I Error ($\\alpha$)',
        boundLabelB: ht.criticalLabel
      });
    } else if (ht.tail === 'two-tailed' && cLo !== null && cHi !== null) {
      regions.push({
        id: 'ht-alpha',
        name: 'Type I Error (α)',
        visible: true,
        curveTarget: 'c1',
        regionType: 'two-tailed',
        boundMode: 'x',
        a: cLo,
        b: cHi,
        prob: stats.alpha,
        symmetricTwoTail: false,
        color: alphaColor,
        opacity: bwMode ? 0.65 : 0.55,
        pattern: 'stripes-right',
        showBoundaryLines: true,
        boundaryLineStyle: 'dashed',
        boundaryFullHeight: true,
        labelMode: 'custom',
        labelDecimals: 3,
        customLabel: '$\\alpha/2$',
        labelPlacement: 'callout',
        labelOffset: { x: -24, y: -38 },
        labelOffsetRight: { x: 26, y: -38 },
        calloutTargetOffset: { x: 0, y: 0 },
        showInLegend: true,
        legendLabel: 'Type I Error ($\\alpha$)',
        boundLabelA: ht.criticalLabel,
        boundLabelB: ht.criticalLabelUpper
      });
    }
  }

  // Decision region brackets below axis
  if (ht.showDecisionBrackets) {
    const se0 = stats.se;
    const minSpan = Math.min(c1.mean - 3.2 * se0, c2.enabled ? c2.mean - 3.2 * se0 : Infinity);
    const maxSpan = Math.max(c1.mean + 3.2 * se0, c2.enabled ? c2.mean + 3.2 * se0 : -Infinity);

    if (ht.tail === 'right' && cHi !== null) {
      brackets.push({
        id: 'ht-br-dnr',
        a: minSpan,
        b: cHi,
        label: 'Do not reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: '#334155',
        visible: true
      });
      brackets.push({
        id: 'ht-br-rej',
        a: cHi,
        b: maxSpan,
        label: 'Reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: bwMode ? '#0f172a' : '#dc2626',
        visible: true
      });
    } else if (ht.tail === 'left' && cLo !== null) {
      brackets.push({
        id: 'ht-br-rej',
        a: minSpan,
        b: cLo,
        label: 'Reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: bwMode ? '#0f172a' : '#dc2626',
        visible: true
      });
      brackets.push({
        id: 'ht-br-dnr',
        a: cLo,
        b: maxSpan,
        label: 'Do not reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: '#334155',
        visible: true
      });
    } else if (ht.tail === 'two-tailed' && cLo !== null && cHi !== null) {
      brackets.push({
        id: 'ht-br-rej-l',
        a: minSpan,
        b: cLo,
        label: 'Reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: bwMode ? '#0f172a' : '#dc2626',
        visible: true
      });
      brackets.push({
        id: 'ht-br-dnr',
        a: cLo,
        b: cHi,
        label: 'Do not reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: '#334155',
        visible: true
      });
      brackets.push({
        id: 'ht-br-rej-r',
        a: cHi,
        b: maxSpan,
        label: 'Reject $H_0$',
        position: 'below',
        tier: 0,
        style: 'arrows',
        color: bwMode ? '#0f172a' : '#dc2626',
        visible: true
      });
    }
  }

  return { regions, brackets };
}

export const NORMAL_PRESETS: NormalPreset[] = [
  // --- GENERAL MATHEMATICS (68-95-99.7% Rule) ---
  {
    id: 'general-empirical-symbolic',
    curriculum: 'General',
    name: '68–95–99.7% Rule (Symbolic)',
    description: 'Standard empirical rule with μ ± kσ ticks, band percentages, and stacked brackets.',
    build: () =>
      makeBaseState({
        presetId: 'general-empirical-symbolic',
        curves: [
          makeBaseCurve1({ mean: 0, sd: 1, showMeanLine: true, meanLineStyle: 'solid' }),
          makeBaseCurve2()
        ],
        empirical: makeBaseEmpirical({
          enabled: true,
          show68: true,
          show95: true,
          show997: true,
          position: 'above',
          style: 'arrows',
          showBandPercentages: true,
          showSdDividers: true,
          selectedBands: [false, false, false, true, true, false, false, false],
          bandShadeColor: '#bae6fd',
          bandShadeOpacity: 0.45
        }),
        axis: makeBaseAxis({
          tickMode: 'sd-symbolic',
          showDualZRow: false,
          xAxisLabel: '$x$',
          showXAxisLabel: false
        }),
        dimCm: { width: 16, height: 9.5 }
      })
  },
  {
    id: 'general-empirical-numeric',
    curriculum: 'General',
    name: '68–95–99.7% Numeric + Dual z-Axis',
    description: 'Numeric example (μ = 100, σ = 15) with x and z rows underneath and shaded bands.',
    build: () =>
      makeBaseState({
        presetId: 'general-empirical-numeric',
        curves: [
          makeBaseCurve1({ mean: 100, sd: 15, showMeanLine: true, meanLineStyle: 'dashed' }),
          makeBaseCurve2()
        ],
        empirical: makeBaseEmpirical({
          enabled: true,
          show68: false,
          show95: false,
          show997: false,
          showBandPercentages: true,
          showSdDividers: true,
          selectedBands: [false, false, false, true, true, true, false, false],
          bandShadeColor: '#93c5fd',
          bandShadeOpacity: 0.55
        }),
        axis: makeBaseAxis({
          tickMode: 'sd-numeric',
          showDualZRow: true,
          xAxisLabel: '$x$',
          showXAxisLabel: true
        }),
        dimCm: { width: 15.5, height: 8.5 }
      })
  },
  {
    id: 'general-worksheet-blanks',
    curriculum: 'General',
    name: 'Fill-in-the-Blank Bell Curve',
    description: 'Empty boxes along the axis at μ ± 3σ for students to fill in on worksheets.',
    build: () =>
      makeBaseState({
        presetId: 'general-worksheet-blanks',
        curves: [
          makeBaseCurve1({ mean: 0, sd: 1, showMeanLine: true, meanLineStyle: 'dashed' }),
          makeBaseCurve2()
        ],
        empirical: makeBaseEmpirical({
          enabled: true,
          show68: true,
          show95: true,
          show997: true,
          position: 'above',
          style: 'arrows',
          showBandPercentages: false,
          showSdDividers: true,
          selectedBands: [false, false, false, false, false, false, false, false]
        }),
        axis: makeBaseAxis({
          tickMode: 'sd-blanks',
          showDualZRow: false,
          showXAxisLabel: false
        }),
        dimCm: { width: 15.5, height: 9 }
      })
  },

  // --- MATHEMATICAL METHODS ---
  {
    id: 'methods-central',
    curriculum: 'Methods',
    name: 'Probability Between a and b',
    description: 'Standard shaded interval Pr(a < X < b) with exact probability label.',
    build: () =>
      makeBaseState({
        presetId: 'methods-central',
        curves: [
          makeBaseCurve1({
            mean: 50,
            sd: 8,
            showMeanLine: true,
            meanLineStyle: 'dashed',
            label: '$X \\sim \\mathrm{N}(50, 8^2)$',
            showLabel: false
          }),
          makeBaseCurve2()
        ],
        regions: [
          {
            id: 'r1',
            name: 'Interval [42, 62]',
            visible: true,
            curveTarget: 'c1',
            regionType: 'between',
            boundMode: 'x',
            a: 42,
            b: 62,
            prob: 0.68,
            symmetricTwoTail: true,
            color: '#60a5fa',
            opacity: 0.45,
            pattern: 'solid',
            showBoundaryLines: true,
            boundaryLineStyle: 'solid',
            boundaryFullHeight: false,
            labelMode: 'exact-dec',
            labelDecimals: 4,
            customLabel: '',
            labelPlacement: 'inside',
            labelOffset: { x: 0, y: 0 },
            calloutTargetOffset: { x: 0, y: 0 },
            showInLegend: false,
            legendLabel: 'Shaded Area'
          }
        ],
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$x$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        })
      })
  },
  {
    id: 'methods-inverse-k',
    curriculum: 'Methods',
    name: 'Inverse Normal (Find k)',
    description: 'Given shaded tail area (e.g. 0.2) with unknown boundary labeled k.',
    build: () =>
      makeBaseState({
        presetId: 'methods-inverse-k',
        curves: [
          makeBaseCurve1({ mean: 0, sd: 1, showMeanLine: true, meanLineStyle: 'dashed' }),
          makeBaseCurve2()
        ],
        regions: [
          {
            id: 'r1',
            name: 'Upper Tail = 0.2',
            visible: true,
            curveTarget: 'c1',
            regionType: 'right',
            boundMode: 'prob',
            a: 0.8416,
            b: 0,
            prob: 0.2,
            symmetricTwoTail: true,
            color: '#94a3b8',
            opacity: 0.55,
            pattern: 'solid',
            showBoundaryLines: true,
            boundaryLineStyle: 'solid',
            boundaryFullHeight: false,
            labelMode: 'custom',
            labelDecimals: 2,
            customLabel: '$0.2$',
            labelPlacement: 'callout',
            labelOffset: { x: 26, y: -34 },
            calloutTargetOffset: { x: 0, y: 0 },
            showInLegend: false,
            legendLabel: 'Upper Tail',
            boundLabelA: '$k$'
          }
        ],
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$z$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        })
      })
  },
  {
    id: 'methods-two-tailed',
    curriculum: 'Methods',
    name: 'Symmetry & Two-Tailed',
    description: 'Symmetric outer tails illustrating Pr(Z < -a) = Pr(Z > a).',
    build: () =>
      makeBaseState({
        presetId: 'methods-two-tailed',
        curves: [
          makeBaseCurve1({ mean: 0, sd: 1, showMeanLine: true, meanLineStyle: 'dashed' }),
          makeBaseCurve2()
        ],
        regions: [
          {
            id: 'r1',
            name: 'Outer Tails',
            visible: true,
            curveTarget: 'c1',
            regionType: 'two-tailed',
            boundMode: 'z',
            a: 1.5,
            b: 1.5,
            prob: 0.1336,
            symmetricTwoTail: true,
            color: '#6366f1',
            opacity: 0.45,
            pattern: 'solid',
            showBoundaryLines: true,
            boundaryLineStyle: 'solid',
            boundaryFullHeight: false,
            labelMode: 'exact-dec',
            labelDecimals: 4,
            customLabel: '',
            labelPlacement: 'callout',
            labelOffset: { x: -20, y: -36 },
            labelOffsetRight: { x: 20, y: -36 },
            calloutTargetOffset: { x: 0, y: 0 },
            showInLegend: false,
            legendLabel: 'Tails',
            boundLabelA: '$-a$',
            boundLabelB: '$a$'
          }
        ],
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$z$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        })
      })
  },
  {
    id: 'methods-compare-two',
    curriculum: 'Methods',
    name: 'Compare Two Curves (μ & σ)',
    description: 'True PDF height scaling comparing two normal distributions with different σ.',
    build: () =>
      makeBaseState({
        presetId: 'methods-compare-two',
        scalingMode: 'true-pdf',
        curves: [
          makeBaseCurve1({
            mean: 10,
            sd: 2,
            color: '#0f172a',
            lineStyle: 'solid',
            showMeanLine: true,
            meanLineStyle: 'dashed',
            label: '$X \\sim \\mathrm{N}(10, 2^2)$',
            showLabel: true,
            labelOffset: { x: -45, y: -10 }
          }),
          makeBaseCurve2({
            enabled: true,
            mean: 12,
            sd: 3.5,
            color: '#2563eb',
            lineStyle: 'dashed',
            showMeanLine: true,
            meanLineStyle: 'dotted',
            label: '$Y \\sim \\mathrm{N}(12, 3.5^2)$',
            showLabel: true,
            labelOffset: { x: 52, y: -12 }
          })
        ],
        axis: makeBaseAxis({
          tickMode: 'key-only',
          showYAxis: false,
          xAxisLabel: '$x$',
          showXAxisLabel: true,
          showMeanTicks: true
        })
      })
  },

  // --- SPECIALIST MATHEMATICS ---
  {
    id: 'spesh-ht-one-tail',
    curriculum: 'Specialist',
    name: 'Type I (α) & Type II (β) — 1-Tailed',
    description: 'Overlapping H₀ and H₁ curves with critical value c, hatched α and β, and decision regions.',
    build: () => {
      const c1 = makeBaseCurve1({
        name: 'Null (H₀)',
        mean: 50,
        sd: 5,
        useSampleSize: true,
        sampleSize: 25,
        color: '#0f172a',
        lineStyle: 'solid',
        showMeanLine: true,
        meanLineStyle: 'dotted',
        label: '$H_0: \\mu = 50$',
        showLabel: true,
        labelOffset: { x: -16, y: -6 }
      });
      const c2 = makeBaseCurve2({
        enabled: true,
        name: 'Alternative (H₁)',
        mean: 52.5,
        sd: 5,
        useSampleSize: true,
        sampleSize: 25,
        color: '#334155',
        lineStyle: 'dashed',
        showMeanLine: true,
        meanLineStyle: 'dotted',
        label: '$H_1: \\mu = 52.5$',
        showLabel: true,
        labelOffset: { x: 20, y: -6 }
      });
      const ht = makeBaseHypothesis({
        active: true,
        tail: 'right',
        alpha: 0.05,
        showAlpha: true,
        showBeta: true,
        showPower: false,
        showRetention: false,
        showDecisionBrackets: true,
        criticalLabel: '$c$'
      });
      const built = buildHypothesisTestRegions(c1, c2, ht, false);
      return makeBaseState({
        presetId: 'spesh-ht-one-tail',
        curves: [c1, c2],
        regions: built.regions,
        brackets: built.brackets,
        hypothesisTest: ht,
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$\\bar{x}$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        }),
        showLegend: true,
        legendPos: { x: 14, y: 12 },
        dimCm: { width: 16, height: 9.5 }
      });
    }
  },
  {
    id: 'spesh-ht-two-tail',
    curriculum: 'Specialist',
    name: 'Type I (α) & Type II (β) — 2-Tailed',
    description: 'Two-tailed test with α/2 rejection tails under H₀ and non-rejection β under H₁.',
    build: () => {
      const c1 = makeBaseCurve1({
        name: 'Null (H₀)',
        mean: 50,
        sd: 5,
        useSampleSize: true,
        sampleSize: 25,
        color: '#0f172a',
        lineStyle: 'solid',
        showMeanLine: true,
        meanLineStyle: 'dotted',
        label: '$H_0: \\mu = 50$',
        showLabel: true,
        labelOffset: { x: -16, y: -6 }
      });
      const c2 = makeBaseCurve2({
        enabled: true,
        name: 'Alternative (H₁)',
        mean: 52.8,
        sd: 5,
        useSampleSize: true,
        sampleSize: 25,
        color: '#334155',
        lineStyle: 'dashed',
        showMeanLine: true,
        meanLineStyle: 'dotted',
        label: '$H_1: \\mu = 52.8$',
        showLabel: true,
        labelOffset: { x: 22, y: -6 }
      });
      const ht = makeBaseHypothesis({
        active: true,
        tail: 'two-tailed',
        alpha: 0.05,
        showAlpha: true,
        showBeta: true,
        showPower: false,
        showRetention: false,
        showDecisionBrackets: true,
        criticalLabel: '$c_1$',
        criticalLabelUpper: '$c_2$'
      });
      const built = buildHypothesisTestRegions(c1, c2, ht, false);
      return makeBaseState({
        presetId: 'spesh-ht-two-tail',
        curves: [c1, c2],
        regions: built.regions,
        brackets: built.brackets,
        hypothesisTest: ht,
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$\\bar{x}$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        }),
        showLegend: true,
        legendPos: { x: 14, y: 12 },
        dimCm: { width: 16.5, height: 9.5 }
      });
    }
  },
  {
    id: 'spesh-pvalue',
    curriculum: 'Specialist',
    name: 'p-value Diagram',
    description: 'Single H₀ sampling distribution with observed x̄ and shaded p-value tail.',
    build: () =>
      makeBaseState({
        presetId: 'spesh-pvalue',
        curves: [
          makeBaseCurve1({
            name: 'Null (H₀)',
            mean: 100,
            sd: 12,
            useSampleSize: true,
            sampleSize: 36,
            showMeanLine: true,
            meanLineStyle: 'dashed',
            label: '$H_0: \\bar{X} \\sim \\mathrm{N}(100, 2^2)$',
            showLabel: true,
            labelOffset: { x: 0, y: -6 }
          }),
          makeBaseCurve2()
        ],
        regions: [
          {
            id: 'r-pval',
            name: 'p-value',
            visible: true,
            curveTarget: 'c1',
            regionType: 'right',
            boundMode: 'x',
            a: 103.5,
            b: 0,
            prob: 0.04,
            symmetricTwoTail: true,
            color: '#ef4444',
            opacity: 0.45,
            pattern: 'stripes-right',
            showBoundaryLines: true,
            boundaryLineStyle: 'solid',
            boundaryFullHeight: false,
            labelMode: 'custom',
            labelDecimals: 4,
            customLabel: '$p$-value',
            labelPlacement: 'callout',
            labelOffset: { x: 30, y: -38 },
            calloutTargetOffset: { x: 0, y: 0 },
            showInLegend: false,
            legendLabel: 'p-value',
            boundLabelA: '$\\bar{x} = 103.5$'
          }
        ],
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$\\bar{x}$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        })
      })
  },
  {
    id: 'spesh-ci',
    curriculum: 'Specialist',
    name: '95% Confidence Interval',
    description: 'Central 95% confidence interval with ±1.96 SD critical bounds and bracket.',
    build: () =>
      makeBaseState({
        presetId: 'spesh-ci',
        curves: [
          makeBaseCurve1({
            mean: 0,
            sd: 1,
            showMeanLine: true,
            meanLineStyle: 'dashed'
          }),
          makeBaseCurve2()
        ],
        regions: [
          {
            id: 'r-ci',
            name: '95% Central',
            visible: true,
            curveTarget: 'c1',
            regionType: 'symmetric',
            boundMode: 'prob',
            a: 1.96,
            b: 1.96,
            prob: 0.95,
            symmetricTwoTail: true,
            color: '#3b82f6',
            opacity: 0.35,
            pattern: 'solid',
            showBoundaryLines: true,
            boundaryLineStyle: 'dashed',
            boundaryFullHeight: false,
            labelMode: 'custom',
            labelDecimals: 2,
            customLabel: '$0.95$',
            labelPlacement: 'inside',
            labelOffset: { x: 0, y: 0 },
            calloutTargetOffset: { x: 0, y: 0 },
            showInLegend: false,
            legendLabel: '95% CI',
            boundLabelA: '$-1.96$',
            boundLabelB: '$1.96$'
          }
        ],
        brackets: [
          {
            id: 'b-ci',
            a: -1.96,
            b: 1.96,
            label: '95% Confidence Interval',
            position: 'above',
            tier: 0,
            style: 'arrows',
            color: '#1e3a8a',
            visible: true
          }
        ],
        axis: makeBaseAxis({
          tickMode: 'key-only',
          xAxisLabel: '$z$',
          showXAxisLabel: true,
          showBoundaryTicks: true,
          showMeanTicks: true
        }),
        dimCm: { width: 15.5, height: 8.5 }
      })
  }
];

export const DEFAULT_NORMAL_STATE: NormalState = NORMAL_PRESETS[0].build();
