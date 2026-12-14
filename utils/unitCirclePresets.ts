import {
  UnitCircleState,
  UnitCircleAngleDef,
  StandardPointsConfig,
  QuadrantConfig,
  UnitCircleAxesConfig
} from './unitCircleTypes';

export interface UnitCirclePreset {
  id: string;
  curriculum: 'Year 10' | 'Methods' | 'Specialist';
  name: string;
  description: string;
  build: () => UnitCircleState;
}

export const ALL_16_TRUE = Array(16).fill(true) as boolean[];
export const ALL_16_FALSE = Array(16).fill(false) as boolean[];

export const makeBaseAxes = (
  overrides: Partial<UnitCircleAxesConfig> = {}
): UnitCircleAxesConfig => ({
  showAxes: true,
  showAxisArrows: true,
  xAxisLabel: '$x$',
  yAxisLabel: '$y$',
  showOriginLabel: true,
  originLabel: '$O$',
  showUnitTicks: true,
  gridMode: 'none',
  showRadiusLabel: false,
  radiusLabel: '$1$',
  ...overrides
});

export const makeBaseQuadrants = (
  overrides: Partial<QuadrantConfig> = {}
): QuadrantConfig => ({
  enabled: false,
  scheme: 'astc-letters',
  placement: 'corners',
  showSigns: false,
  showRomanNumerals: false,
  shadeQuadrants: false,
  opacity: 0.72,
  fontSizeScale: 1.0,
  ...overrides
});

export const makeBaseStandardPoints = (
  overrides: Partial<StandardPointsConfig> = {}
): StandardPointsConfig => ({
  enabled: false,
  activeIndices: [...ALL_16_TRUE],
  coordinateMode: 'exact-rational',
  angleMode: 'radians',
  radianRange: '0-2pi',
  anglePlacement: 'inside',
  showSpokes: true,
  spokeStyle: 'dashed',
  showDots: true,
  showTicks: true,
  showTanRim: false,
  overrides: {},
  ...overrides
});

export const makeBaseAngle = (
  overrides: Partial<UnitCircleAngleDef> = {}
): UnitCircleAngleDef => ({
  id: `ang-${Math.random().toString(36).slice(2, 7)}`,
  name: 'Angle θ',
  visible: true,
  deg: 120,
  color: '#2563eb',
  showRay: true,
  rayStyle: 'solid',
  showPoint: true,
  pointPrefix: '',
  pointLabelMode: 'exact-rational',
  customPointLabel: '$P(x, y)$',
  pointLabelOffset: { x: 0, y: 0 },
  showAngleArc: true,
  arcRadiusFrac: 0.24,
  arcArrow: true,
  arcLabelMode: 'radians',
  customArcLabel: '$\\theta$',
  arcLabelOffset: { x: 0, y: 0 },
  showRefTriangle: true,
  triangleFillOpacity: 0.16,
  trianglePattern: 'solid',
  showRightAngleMark: true,
  showRefAngleArc: true,
  refAngleLabelMode: 'auto-rad',
  customRefAngleLabel: '$\\alpha$',
  showTriangleSides: false,
  sideLabelMode: 'exact-rational',
  customCosLabel: '$\\cos\\theta$',
  customSinLabel: '$\\sin\\theta$',
  customHypLabel: '$1$',
  showHypLabel: true,
  showCosProjection: true,
  showSinProjection: true,
  showDropToXAxis: true,
  showDropToYAxis: false,
  showAxisProjTicks: false,
  showTanProjection: false,
  showSecLabel: false,
  ...overrides
});

const makeBaseState = (overrides: Partial<UnitCircleState> = {}): UnitCircleState => ({
  presetId: 'methods-full-reference',
  axes: makeBaseAxes(),
  quadrants: makeBaseQuadrants(),
  standardPoints: makeBaseStandardPoints(),
  angles: [],
  guides: [],
  title: '',
  showTitle: false,
  showLegend: false,
  legendPos: { x: 14, y: 14 },
  dimCm: { width: 13.5, height: 12.6 },
  fontSizePt: 11,
  circleRadiusScale: 0.68,
  circleStrokeWidth: 1.7,
  circleColor: '#0f172a',
  bwExamMode: false,
  patternSpacing: 7,
  patternStrokeWidth: 1.0,
  ...overrides
});

export const UNIT_CIRCLE_PRESETS: UnitCirclePreset[] = [
  // 1. Complete Reference Unit Circle (16 Standard Angles)
  {
    id: 'methods-full-reference',
    curriculum: 'Methods',
    name: 'Complete Unit Circle Reference',
    description: 'All 16 standard angles with exact surd coordinates, radians & degrees, and ASTC quadrants.',
    build: () =>
      makeBaseState({
        presetId: 'methods-full-reference',
        axes: makeBaseAxes({ showUnitTicks: false, showOriginLabel: false }),
        quadrants: makeBaseQuadrants({
          enabled: true,
          scheme: 'astc-letters',
          placement: 'corners',
          showSigns: true,
          showRomanNumerals: true,
          shadeQuadrants: false,
          opacity: 0.72,
          fontSizeScale: 0.92
        }),
        standardPoints: makeBaseStandardPoints({
          enabled: true,
          activeIndices: [...ALL_16_TRUE],
          coordinateMode: 'exact-rational',
          angleMode: 'both',
          radianRange: '0-2pi',
          anglePlacement: 'inside',
          showSpokes: true,
          spokeStyle: 'dashed',
          showDots: true,
          showTicks: true
        }),
        dimCm: { width: 13.5, height: 12.6 },
        fontSizePt: 11,
        circleRadiusScale: 0.69
      })
  },

  // 2. Reference Angle & Right Triangle Projection
  {
    id: 'yr10-reference-triangle',
    curriculum: 'Year 10',
    name: 'Reference Triangle & Projections',
    description: 'Spotlight angle 2π/3 (120°) with shaded reference right triangle, acute α, and cos/sin projections.',
    build: () =>
      makeBaseState({
        presetId: 'yr10-reference-triangle',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({
          enabled: true,
          scheme: 'astc-letters',
          placement: 'corners',
          showSigns: false,
          showRomanNumerals: true,
          opacity: 0.55
        }),
        standardPoints: makeBaseStandardPoints({ enabled: false }),
        angles: [
          makeBaseAngle({
            id: 'a-ref',
            name: '120° (2π/3)',
            deg: 120,
            color: '#2563eb',
            pointLabelMode: 'exact-rational',
            arcLabelMode: 'both',
            arcRadiusFrac: 0.25,
            showRefTriangle: true,
            showRightAngleMark: true,
            showRefAngleArc: true,
            refAngleLabelMode: 'auto-rad',
            showTriangleSides: true,
            sideLabelMode: 'exact-rational',
            showHypLabel: true,
            showCosProjection: true,
            showSinProjection: true,
            showDropToXAxis: true,
            showDropToYAxis: true,
            showAxisProjTicks: false
          })
        ],
        dimCm: { width: 14, height: 13.5 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.66
      })
  },

  // 3. ASTC / CAST Quadrant Signs Diagram
  {
    id: 'yr10-astc-quadrants',
    curriculum: 'Year 10',
    name: 'ASTC / CAST Quadrant Signs',
    description: 'Clean quadrant sign rules showing positive trig ratios, (x, y) signs, and Roman numerals.',
    build: () =>
      makeBaseState({
        presetId: 'yr10-astc-quadrants',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({
          enabled: true,
          scheme: 'astc-words',
          placement: 'inside',
          showSigns: true,
          showRomanNumerals: true,
          shadeQuadrants: true,
          opacity: 0.92,
          fontSizeScale: 1.15
        }),
        standardPoints: makeBaseStandardPoints({
          enabled: true,
          activeIndices: ALL_16_FALSE.map((_, i) => i % 4 === 0),
          coordinateMode: 'exact-rational',
          angleMode: 'both',
          anglePlacement: 'outside',
          showSpokes: false,
          showDots: true,
          showTicks: true
        }),
        dimCm: { width: 14, height: 13.5 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.62
      })
  },

  // 4. Fill-in-the-Blank Worksheet / Quiz
  {
    id: 'yr10-blank-worksheet',
    curriculum: 'Year 10',
    name: 'Fill-in-the-Blank Exam Sheet',
    description: 'Photocopy-safe B&W unit circle with blank boxes for students to fill in coordinates and angles.',
    build: () =>
      makeBaseState({
        presetId: 'yr10-blank-worksheet',
        axes: makeBaseAxes({ showUnitTicks: false, showOriginLabel: false }),
        quadrants: makeBaseQuadrants({
          enabled: false,
          scheme: 'astc-letters',
          placement: 'corners'
        }),
        standardPoints: makeBaseStandardPoints({
          enabled: true,
          activeIndices: [...ALL_16_TRUE],
          coordinateMode: 'blanks',
          angleMode: 'blanks',
          radianRange: '0-2pi',
          anglePlacement: 'inside',
          showSpokes: true,
          spokeStyle: 'dashed',
          showDots: true,
          showTicks: true
        }),
        bwExamMode: true,
        dimCm: { width: 13.5, height: 12.6 },
        fontSizePt: 11,
        circleRadiusScale: 0.69
      })
  },

  // 5. First Quadrant Exact Values
  {
    id: 'yr10-first-quadrant',
    curriculum: 'Year 10',
    name: 'First Quadrant Exact Values',
    description: 'Highlights 0, π/6, π/4, π/3, π/2 with exact surd coordinates for teaching special angles.',
    build: () =>
      makeBaseState({
        presetId: 'yr10-first-quadrant',
        axes: makeBaseAxes({ showUnitTicks: false, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({ enabled: false }),
        standardPoints: makeBaseStandardPoints({
          enabled: true,
          activeIndices: ALL_16_FALSE.map((_, i) => i <= 4),
          coordinateMode: 'exact-rational',
          angleMode: 'both',
          anglePlacement: 'inside',
          showSpokes: true,
          spokeStyle: 'solid',
          showDots: true,
          showTicks: true
        }),
        dimCm: { width: 15, height: 14 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.62
      })
  },

  // 6. Solving sin(θ) = 1/2 on [0, 2π]
  {
    id: 'methods-solve-sin',
    curriculum: 'Methods',
    name: 'Solving sin(θ) = 1/2 on [0, 2π]',
    description: 'Horizontal line y = 1/2 intersecting the unit circle at π/6 and 5π/6 with symmetric arcs.',
    build: () =>
      makeBaseState({
        presetId: 'methods-solve-sin',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({
          enabled: true,
          scheme: 'astc-letters',
          placement: 'corners',
          opacity: 0.5
        }),
        guides: [
          {
            id: 'g-sin-half',
            func: 'sin',
            value: 0.5,
            valueLabel: '$y = \\frac{1}{2}$',
            color: '#dc2626',
            lineStyle: 'dashed',
            showIntersections: true,
            showLabel: true,
            visible: true
          }
        ],
        angles: [
          makeBaseAngle({
            id: 'a-sol1',
            name: 'Solution 1 (π/6)',
            deg: 30,
            color: '#2563eb',
            pointLabelMode: 'exact-rational',
            arcRadiusFrac: 0.28,
            arcLabelMode: 'radians',
            showRefTriangle: true,
            triangleFillOpacity: 0.12,
            showRefAngleArc: false,
            showTriangleSides: false,
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          }),
          makeBaseAngle({
            id: 'a-sol2',
            name: 'Solution 2 (5π/6)',
            deg: 150,
            color: '#059669',
            pointLabelMode: 'exact-rational',
            arcRadiusFrac: 0.18,
            arcLabelMode: 'radians',
            showRefTriangle: true,
            triangleFillOpacity: 0.12,
            showRefAngleArc: false,
            showTriangleSides: false,
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          })
        ],
        dimCm: { width: 15, height: 14 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.62
      })
  },

  // 7. Symmetry Identities (θ, π−θ, π+θ, 2π−θ)
  {
    id: 'methods-symmetry-identities',
    curriculum: 'Methods',
    name: 'Symmetry Identities (π ± θ, 2π − θ)',
    description: 'Four symmetric rays showing (a, b), (−a, b), (−a, −b), and (a, −b) across all quadrants.',
    build: () =>
      makeBaseState({
        presetId: 'methods-symmetry-identities',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({
          enabled: true,
          scheme: 'astc-letters',
          placement: 'corners',
          opacity: 0.55
        }),
        angles: [
          makeBaseAngle({
            id: 'sym-1',
            name: 'Q1: θ',
            deg: 35,
            color: '#2563eb',
            pointLabelMode: 'custom',
            customPointLabel: '$(a, b)$',
            showAngleArc: true,
            arcRadiusFrac: 0.26,
            arcLabelMode: 'theta',
            showRefTriangle: true,
            triangleFillOpacity: 0.12,
            showRefAngleArc: false,
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          }),
          makeBaseAngle({
            id: 'sym-2',
            name: 'Q2: π − θ',
            deg: 145,
            color: '#0284c7',
            pointLabelMode: 'custom',
            customPointLabel: '$(-a, b)$',
            showAngleArc: false,
            showRefTriangle: true,
            triangleFillOpacity: 0.10,
            showRefAngleArc: true,
            refAngleLabelMode: 'custom',
            customRefAngleLabel: '$\\theta$',
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          }),
          makeBaseAngle({
            id: 'sym-3',
            name: 'Q3: π + θ',
            deg: 215,
            color: '#0284c7',
            pointLabelMode: 'custom',
            customPointLabel: '$(-a, -b)$',
            showAngleArc: false,
            showRefTriangle: true,
            triangleFillOpacity: 0.10,
            showRefAngleArc: true,
            refAngleLabelMode: 'custom',
            customRefAngleLabel: '$\\theta$',
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          }),
          makeBaseAngle({
            id: 'sym-4',
            name: 'Q4: 2π − θ',
            deg: 325,
            color: '#0284c7',
            pointLabelMode: 'custom',
            customPointLabel: '$(a, -b)$',
            showAngleArc: false,
            showRefTriangle: true,
            triangleFillOpacity: 0.10,
            showRefAngleArc: true,
            refAngleLabelMode: 'custom',
            customRefAngleLabel: '$\\theta$',
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          })
        ],
        dimCm: { width: 15, height: 14 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.65
      })
  },

  // 8. Geometric Tangent Line Projection (tan θ on x = 1)
  {
    id: 'methods-tangent-projection',
    curriculum: 'Methods',
    name: 'Geometric cos, sin & tan Projection',
    description: 'Shows cos θ, sin θ, and the tangent line x = 1 with extended ray intersecting at (1, tan θ).',
    build: () =>
      makeBaseState({
        presetId: 'methods-tangent-projection',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({ enabled: false }),
        angles: [
          makeBaseAngle({
            id: 'a-tan',
            name: 'θ = π/3 (60°)',
            deg: 55,
            color: '#2563eb',
            pointLabelMode: 'symbolic-trig',
            arcRadiusFrac: 0.24,
            arcLabelMode: 'theta',
            showRefTriangle: true,
            triangleFillOpacity: 0.14,
            showRightAngleMark: true,
            showRefAngleArc: false,
            showTriangleSides: true,
            sideLabelMode: 'symbolic',
            showHypLabel: true,
            showCosProjection: true,
            showSinProjection: true,
            showDropToXAxis: true,
            showTanProjection: true,
            showSecLabel: false
          })
        ],
        dimCm: { width: 16, height: 14 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.56
      })
  },

  // 9. Multi-Revolution & Negative Angles (Spiral Arcs)
  {
    id: 'spesh-multi-revolution',
    curriculum: 'Specialist',
    name: 'Multi-Revolution & Negative Arcs',
    description: 'Archimedean spiral arc for 7π/3 (420°) alongside clockwise negative arc −5π/6 (−150°).',
    build: () =>
      makeBaseState({
        presetId: 'spesh-multi-revolution',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({
          enabled: true,
          scheme: 'astc-letters',
          placement: 'corners',
          opacity: 0.5
        }),
        angles: [
          makeBaseAngle({
            id: 'a-pos-multi',
            name: '7π/3 (420°)',
            deg: 420,
            color: '#2563eb',
            pointLabelMode: 'exact-rational',
            arcRadiusFrac: 0.30,
            arcArrow: true,
            arcLabelMode: 'both',
            showRefTriangle: false,
            showRefAngleArc: false,
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: false
          }),
          makeBaseAngle({
            id: 'a-neg',
            name: '−5π/6 (−150°)',
            deg: -150,
            color: '#dc2626',
            pointLabelMode: 'exact-rational',
            arcRadiusFrac: 0.22,
            arcArrow: true,
            arcLabelMode: 'both',
            showRefTriangle: false,
            showRefAngleArc: false,
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: false
          })
        ],
        dimCm: { width: 15, height: 14 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.62
      })
  },

  // 10. Exam Prompt: Unknown Point P(a, b) in B&W
  {
    id: 'methods-exam-unknown-p',
    curriculum: 'Methods',
    name: 'Exam Prompt — Unknown Point P(a, b)',
    description: 'Photocopy-safe B&W exam diagram in Quadrant III for exact trig ratio questions.',
    build: () =>
      makeBaseState({
        presetId: 'methods-exam-unknown-p',
        axes: makeBaseAxes({ showUnitTicks: true, showOriginLabel: true }),
        quadrants: makeBaseQuadrants({ enabled: false }),
        angles: [
          makeBaseAngle({
            id: 'a-exam',
            name: 'Unknown Angle θ',
            deg: 233.13, // exact 3-4-5 triangle (-3/5, -4/5)
            color: '#0f172a',
            pointPrefix: 'P',
            pointLabelMode: 'exact-rational',
            customPointLabel: '$P(a, b)$',
            arcRadiusFrac: 0.24,
            arcArrow: true,
            arcLabelMode: 'theta',
            showRefTriangle: true,
            triangleFillOpacity: 0.35,
            trianglePattern: 'stripes-right',
            showRightAngleMark: true,
            showRefAngleArc: false,
            showTriangleSides: false,
            showCosProjection: false,
            showSinProjection: false,
            showDropToXAxis: true
          })
        ],
        bwExamMode: true,
        dimCm: { width: 13.5, height: 13 },
        fontSizePt: 10.5,
        circleRadiusScale: 0.66
      })
  }
];

export const DEFAULT_UNIT_CIRCLE_STATE: UnitCircleState = UNIT_CIRCLE_PRESETS[0].build();
