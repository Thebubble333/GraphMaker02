export type LineStyleType = 'solid' | 'dashed' | 'dotted';
export type UnitCirclePatternType = 'solid' | 'stripes-right' | 'stripes-left' | 'dots';

export type QuadrantScheme =
  | 'astc-letters'
  | 'astc-words'
  | 'astc-trig'
  | 'cast-letters'
  | 'cast-words'
  | 'roman'
  | 'q-num'
  | 'signs-only';

export type CoordinateFormat =
  | 'exact-rational'
  | 'exact-unrational'
  | 'decimal'
  | 'blanks'
  | 'none';

export type AngleMarkerFormat = 'radians' | 'degrees' | 'both' | 'blanks' | 'none';
export type RadianRangeMode = '0-2pi' | 'negpi-pi';

export type PointLabelMode =
  | 'exact-rational'
  | 'exact-unrational'
  | 'symbolic-trig'
  | 'decimal'
  | 'custom'
  | 'blank'
  | 'none';

export type ArcLabelMode = 'radians' | 'degrees' | 'both' | 'theta' | 'custom' | 'none';
export type RefAngleLabelMode = 'auto-rad' | 'auto-deg' | 'alpha' | 'custom' | 'none';
export type SideLabelMode =
  | 'exact-rational'
  | 'exact-unrational'
  | 'symbolic'
  | 'lengths-positive'
  | 'custom';

export interface StandardPointOverride {
  coordLabel?: string;
  angleLabel?: string;
  coordBlank?: boolean;
  angleBlank?: boolean;
  hidden?: boolean;
  coordOffset?: { x: number; y: number };
  angleOffset?: { x: number; y: number };
}

export interface StandardPointsConfig {
  enabled: boolean;
  activeIndices: boolean[]; // 16 standard unit circle angles (0..330 deg)
  coordinateMode: CoordinateFormat;
  angleMode: AngleMarkerFormat;
  radianRange: RadianRangeMode;
  anglePlacement: 'inside' | 'outside';
  showSpokes: boolean;
  spokeStyle: LineStyleType;
  showDots: boolean;
  showTicks: boolean;
  showTanRim: boolean;
  overrides: Record<number, StandardPointOverride>;
}

export interface QuadrantConfig {
  enabled: boolean;
  scheme: QuadrantScheme;
  placement: 'inside' | 'corners';
  showSigns: boolean;
  showRomanNumerals: boolean;
  shadeQuadrants: boolean;
  opacity: number;
  fontSizeScale: number;
}

export interface UnitCircleAxesConfig {
  showAxes: boolean;
  showAxisArrows: boolean;
  xAxisLabel: string;
  yAxisLabel: string;
  showOriginLabel: boolean;
  originLabel: string;
  showUnitTicks: boolean;
  gridMode: 'none' | 'half' | 'quarter';
  showRadiusLabel: boolean;
  radiusLabel: string;
}

export interface UnitCircleAngleDef {
  id: string;
  name: string;
  visible: boolean;
  deg: number; // Supports multi-revolution and negative angles, e.g. -720..1080
  color: string;
  showRay: boolean;
  rayStyle: LineStyleType;
  showPoint: boolean;
  pointPrefix: string; // Optional point name prefix e.g. 'P', 'A'
  pointLabelMode: PointLabelMode;
  customPointLabel: string;
  pointLabelOffset: { x: number; y: number };

  // Angle arc (supports multi-revolution spiral)
  showAngleArc: boolean;
  arcRadiusFrac: number; // Fraction of circle radius (e.g. 0.24)
  arcArrow: boolean;
  arcLabelMode: ArcLabelMode;
  customArcLabel: string;
  arcLabelOffset: { x: number; y: number };

  // Reference-angle right triangle
  showRefTriangle: boolean;
  triangleFillOpacity: number;
  trianglePattern: UnitCirclePatternType;
  showRightAngleMark: boolean;
  showRefAngleArc: boolean;
  refAngleLabelMode: RefAngleLabelMode;
  customRefAngleLabel: string;
  showTriangleSides: boolean;
  sideLabelMode: SideLabelMode;
  customCosLabel: string;
  customSinLabel: string;
  customHypLabel: string;
  showHypLabel: boolean;

  // Projections (cos, sin, tan)
  showCosProjection: boolean;
  showSinProjection: boolean;
  showDropToXAxis: boolean;
  showDropToYAxis: boolean;
  showAxisProjTicks: boolean;
  showTanProjection: boolean;
  showSecLabel: boolean;
}

export interface TrigGuideLineDef {
  id: string;
  func: 'sin' | 'cos' | 'tan';
  value: number;
  valueLabel: string;
  color: string;
  lineStyle: LineStyleType;
  showIntersections: boolean;
  showLabel: boolean;
  visible: boolean;
}

export interface UnitCircleState {
  presetId: string;
  axes: UnitCircleAxesConfig;
  quadrants: QuadrantConfig;
  standardPoints: StandardPointsConfig;
  angles: UnitCircleAngleDef[];
  guides: TrigGuideLineDef[];
  title: string;
  showTitle: boolean;
  showLegend: boolean;
  legendPos: { x: number; y: number };
  dimCm: { width: number; height: number };
  fontSizePt: number;
  circleRadiusScale: number; // 0.48..0.78 of half min(w,h)
  circleStrokeWidth: number;
  circleColor: string;
  bwExamMode: boolean;
  patternSpacing: number;
  patternStrokeWidth: number;
}

export interface UnitCircleContextMenuState {
  x: number;
  y: number;
  targetType: 'std-point' | 'angle' | 'quadrant' | 'guide' | 'legend' | 'canvas';
  stdIndex?: number;
  angleId?: string;
  guideId?: string;
}
