export type NormalPatternType = 'solid' | 'stripes-right' | 'stripes-left' | 'crosshatch' | 'dots';
export type LineStyleType = 'solid' | 'dashed' | 'dotted';
export type RegionType = 'left' | 'right' | 'between' | 'symmetric' | 'two-tailed';
export type BoundMode = 'x' | 'z' | 'prob';
export type RegionLabelMode = 'none' | 'exact-dec' | 'exact-pct' | 'empirical-pct' | 'custom';
export type TickDisplayMode = 'sd-numeric' | 'sd-symbolic' | 'sd-z' | 'sd-blanks' | 'key-only' | 'none';
export type BracketStyle = 'arrows' | 'braces';
export type CurveId = 'c1' | 'c2';

export interface CurveDef {
  id: CurveId;
  enabled: boolean;
  name: string;
  mean: number;
  sd: number;
  useSampleSize: boolean;
  sampleSize: number;
  color: string;
  strokeWidth: number;
  lineStyle: LineStyleType;
  showMeanLine: boolean;
  meanLineStyle: LineStyleType;
  label: string;
  showLabel: boolean;
  labelOffset: { x: number; y: number };
}

export interface ShadedRegionDef {
  id: string;
  name: string;
  visible: boolean;
  curveTarget: 'c1' | 'c2' | 'overlap';
  regionType: RegionType;
  boundMode: BoundMode;
  a: number;
  b: number;
  prob: number;
  symmetricTwoTail: boolean;
  color: string;
  opacity: number;
  pattern: NormalPatternType;
  showBoundaryLines: boolean;
  boundaryLineStyle: LineStyleType;
  boundaryFullHeight: boolean;
  labelMode: RegionLabelMode;
  labelDecimals: number;
  customLabel: string;
  labelPlacement: 'inside' | 'callout';
  labelOffset: { x: number; y: number };
  labelOffsetRight?: { x: number; y: number };
  calloutTargetOffset: { x: number; y: number };
  showInLegend: boolean;
  legendLabel: string;
  boundLabelA?: string;
  boundLabelB?: string;
}

export interface EmpiricalRuleConfig {
  enabled: boolean;
  show68: boolean;
  show95: boolean;
  show997: boolean;
  position: 'above' | 'below';
  style: BracketStyle;
  showBandPercentages: boolean;
  showSdDividers: boolean;
  selectedBands: boolean[]; // 8 bands: <-3, -3..-2, -2..-1, -1..0, 0..1, 1..2, 2..3, >3
  bandShadeColor: string;
  bandShadeOpacity: number;
  bandShadePattern: NormalPatternType;
}

export interface CustomBracketDef {
  id: string;
  a: number;
  b: number;
  label: string;
  position: 'above' | 'below';
  tier: number;
  style: BracketStyle;
  color: string;
  visible: boolean;
}

export interface CustomVerticalLineDef {
  id: string;
  x: number;
  tickLabel: string;
  topLabel: string;
  color: string;
  lineStyle: LineStyleType;
  fullHeight: boolean;
  visible: boolean;
}

export interface HypothesisTestConfig {
  active: boolean;
  tail: 'right' | 'left' | 'two-tailed';
  alpha: number;
  useManualCritical: boolean;
  criticalValue: number;
  criticalValueUpper: number;
  showAlpha: boolean;
  showBeta: boolean;
  showPower: boolean;
  showRetention: boolean;
  showDecisionBrackets: boolean;
  criticalLabel: string;
  criticalLabelUpper: string;
}

export interface AxisConfig {
  tickMode: TickDisplayMode;
  showDualZRow: boolean;
  showAxisArrows: boolean;
  xAxisLabel: string;
  showXAxisLabel: boolean;
  showYAxis: boolean;
  yAxisPosition: 'zero' | 'left';
  yAxisLabel: string;
  showYAxisTicks: boolean;
  tickDecimals: number; // -1 for auto
  showBoundaryTicks: boolean;
  showMeanTicks: boolean;
  tickOverrides: Record<string, string>; // key -> custom label or '__HIDDEN__'
}

export interface NormalState {
  presetId: string;
  curves: [CurveDef, CurveDef];
  scalingMode: 'auto-fit' | 'true-pdf';
  autoXRange: boolean;
  xMin: number;
  xMax: number;
  regions: ShadedRegionDef[];
  empirical: EmpiricalRuleConfig;
  brackets: CustomBracketDef[];
  verticalLines: CustomVerticalLineDef[];
  hypothesisTest: HypothesisTestConfig;
  axis: AxisConfig;
  showLegend: boolean;
  legendPos: { x: number; y: number };
  title: string;
  showTitle: boolean;
  dimCm: { width: number; height: number };
  fontSizePt: number;
  bwExamMode: boolean;
  patternSpacing: number;
  patternStrokeWidth: number;
}

export interface NormalContextMenuState {
  x: number;
  y: number;
  targetType: 'region' | 'curve' | 'vline' | 'tick' | 'legend' | 'canvas';
  targetId?: string;
  tickKey?: string;
}
