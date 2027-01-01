import React, { useState } from 'react';
import {
  Compass,
  Circle,
  Grid,
  Palette,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Printer,
  Sparkles
} from 'lucide-react';
import {
  UnitCircleState,
  UnitCircleAngleDef,
  TrigGuideLineDef,
  LineStyleType,
  UnitCirclePatternType,
  QuadrantScheme,
  CoordinateFormat,
  AngleMarkerFormat,
  PointLabelMode,
  ArcLabelMode,
  RefAngleLabelMode,
  SideLabelMode
} from '../../utils/unitCircleTypes';
import {
  STANDARD_ANGLES,
  getExactTrigStrings,
  getReferenceAngleDeg,
  formatExactRadiansLatex,
  formatDegreesLatex,
  parseAngleInput,
  solveTrigGuideAngles,
  EXACT_TRIG_GUIDE_VALUES
} from '../../utils/unitCircleMath';
import {
  UNIT_CIRCLE_PRESETS,
  ALL_16_TRUE,
  ALL_16_FALSE,
  makeBaseAngle
} from '../../utils/unitCirclePresets';

interface UnitCircleSidebarProps {
  state: UnitCircleState;
  activeTab: 'angles' | 'circle' | 'quadrants' | 'style';
  setActiveTab: (tab: 'angles' | 'circle' | 'quadrants' | 'style') => void;
  updateState: (updater: (prev: UnitCircleState) => UnitCircleState) => void;
  forceSnapshot: () => void;
  onApplyPreset: (presetId: string) => void;
  onToggleBwExamMode: (enabled: boolean) => void;
}

const LINE_STYLE_CHOICES: { value: LineStyleType; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' }
];

const PATTERN_CHOICES: { value: UnitCirclePatternType; label: string }[] = [
  { value: 'solid', label: 'Solid Fill' },
  { value: 'stripes-right', label: 'Hatch ///' },
  { value: 'stripes-left', label: 'Hatch \\\\\\' },
  { value: 'dots', label: 'Dots' }
];

const ANGLE_SWATCHES = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0f172a'];

const QUICK_ANGLES = [
  { deg: 30, label: '30°' },
  { deg: 45, label: '45°' },
  { deg: 60, label: '60°' },
  { deg: 120, label: '120°' },
  { deg: 135, label: '135°' },
  { deg: 150, label: '150°' },
  { deg: 210, label: '210°' },
  { deg: 225, label: '225°' },
  { deg: 240, label: '240°' },
  { deg: 300, label: '300°' },
  { deg: 315, label: '315°' },
  { deg: 330, label: '330°' }
];

const cleanReadableLatex = (latex: string) =>
  latex
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2')
    .replace(/\\sqrt\{([^}]+)\}/g, '√$1')
    .replace(/\\pi/g, 'π')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1');

export const UnitCircleSidebar: React.FC<UnitCircleSidebarProps> = ({
  state,
  activeTab,
  setActiveTab,
  updateState,
  forceSnapshot,
  onApplyPreset,
  onToggleBwExamMode
}) => {
  const [presetFilter, setPresetFilter] = useState<'All' | 'Year 10' | 'Methods' | 'Specialist'>('All');
  const [expandedAngleIds, setExpandedAngleIds] = useState<Record<string, boolean>>({});
  const [angleDrafts, setAngleDrafts] = useState<Record<string, string>>({});

  const filteredPresets =
    presetFilter === 'All'
      ? UNIT_CIRCLE_PRESETS
      : UNIT_CIRCLE_PRESETS.filter(p => p.curriculum === presetFilter);

  const toggleAngleExpanded = (id: string) => {
    setExpandedAngleIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const addAngle = () => {
    forceSnapshot();
    const usedCount = state.angles.length;
    const defaultDegs = [120, 210, 315, 420, -150, 60];
    const deg = defaultDegs[usedCount % defaultDegs.length];
    const newId = `ang-${Date.now()}`;
    const nextArcRadius = Math.max(0.16, Math.min(0.38, 0.24 + (usedCount % 4) * 0.05));
    const created = makeBaseAngle({
      id: newId,
      name: `Angle ${usedCount + 1}`,
      deg,
      color: ANGLE_SWATCHES[usedCount % ANGLE_SWATCHES.length],
      arcRadiusFrac: nextArcRadius
    });
    setExpandedAngleIds(prev => ({ ...prev, [newId]: true }));
    updateState(prev => ({ ...prev, angles: [...prev.angles, created] }));
  };

  const updateAngle = (id: string, patch: Partial<UnitCircleAngleDef>) => {
    updateState(prev => ({
      ...prev,
      angles: prev.angles.map(a => (a.id === id ? { ...a, ...patch } : a))
    }));
  };

  const removeAngle = (id: string) => {
    forceSnapshot();
    updateState(prev => ({
      ...prev,
      angles: prev.angles.filter(a => a.id !== id)
    }));
  };

  const addGuide = () => {
    forceSnapshot();
    const newGuide: TrigGuideLineDef = {
      id: `g-${Date.now()}`,
      func: 'sin',
      value: 0.5,
      valueLabel: '$y = \\frac{1}{2}$',
      color: '#dc2626',
      lineStyle: 'dashed',
      showIntersections: true,
      showLabel: true,
      visible: true
    };
    updateState(prev => ({ ...prev, guides: [...prev.guides, newGuide] }));
  };

  const updateGuide = (id: string, patch: Partial<TrigGuideLineDef>) => {
    updateState(prev => ({
      ...prev,
      guides: prev.guides.map(g => (g.id === id ? { ...g, ...patch } : g))
    }));
  };

  const removeGuide = (id: string) => {
    forceSnapshot();
    updateState(prev => ({
      ...prev,
      guides: prev.guides.filter(g => g.id !== id)
    }));
  };

  const plotGuideSolutions = (guide: TrigGuideLineDef) => {
    const sols = solveTrigGuideAngles(guide.func, guide.value, state.standardPoints.radianRange);
    if (sols.length === 0) return;
    forceSnapshot();
    const spawned = sols.map((deg, idx) =>
      makeBaseAngle({
        id: `sol-${Date.now()}-${idx}`,
        name: `Solution ${idx + 1} (${formatDegreesLatex(deg)})`,
        deg,
        color: ANGLE_SWATCHES[idx % ANGLE_SWATCHES.length],
        arcRadiusFrac: 0.28 - idx * 0.08,
        arcLabelMode: 'radians',
        pointLabelMode: 'exact-rational',
        showRefTriangle: true,
        triangleFillOpacity: 0.12,
        showRefAngleArc: false,
        showCosProjection: false,
        showSinProjection: false,
        showDropToXAxis: true
      })
    );
    updateState(prev => ({
      ...prev,
      angles: [...prev.angles, ...spawned]
    }));
  };

  const setStandardFamily = (
    mode: 'all' | 'none' | 'axes' | '30' | '45' | '60' | 'q1' | 'q2' | 'q3' | 'q4'
  ) => {
    forceSnapshot();
    updateState(prev => {
      let next: boolean[];
      if (mode === 'all') {
        next = [...ALL_16_TRUE];
      } else if (mode === 'none') {
        next = [...ALL_16_FALSE];
      } else if (mode === 'axes') {
        next = STANDARD_ANGLES.map(a => a.family === 'axis');
      } else if (mode === '30' || mode === '45' || mode === '60') {
        next = prev.standardPoints.activeIndices.map(
          (on, i) => on || STANDARD_ANGLES[i].family === mode
        );
      } else {
        const qNum = Number(mode.slice(1));
        next = STANDARD_ANGLES.map(a => a.quadrant === qNum || a.family === 'axis');
      }
      return {
        ...prev,
        standardPoints: {
          ...prev.standardPoints,
          enabled: mode !== 'none',
          activeIndices: next
        }
      };
    });
  };

  const applyBlankQ2toQ4Scaffold = () => {
    forceSnapshot();
    updateState(prev => {
      const nextOverrides = { ...prev.standardPoints.overrides };
      STANDARD_ANGLES.forEach(a => {
        if (a.quadrant >= 2) {
          nextOverrides[a.index] = {
            ...nextOverrides[a.index],
            coordBlank: true,
            angleBlank: true
          };
        } else {
          nextOverrides[a.index] = {
            ...nextOverrides[a.index],
            coordBlank: false,
            angleBlank: false
          };
        }
      });
      return {
        ...prev,
        standardPoints: {
          ...prev.standardPoints,
          enabled: true,
          activeIndices: [...ALL_16_TRUE],
          coordinateMode: 'exact-rational',
          angleMode: 'radians',
          overrides: nextOverrides
        }
      };
    });
  };

  return (
    <div className="w-80 bg-white border-r border-gray-200 flex flex-col h-full shrink-0 tool-sidebar">
      {/* Top 4-Tab Bar */}
      <div className="flex border-b border-gray-200 bg-gray-50/70">
        {(
          [
            { id: 'angles', label: 'Angles', icon: <Compass className="w-3.5 h-3.5" /> },
            { id: 'circle', label: 'Circle', icon: <Circle className="w-3.5 h-3.5" /> },
            { id: 'quadrants', label: 'Axes', icon: <Grid className="w-3.5 h-3.5" /> },
            { id: 'style', label: 'Style', icon: <Palette className="w-3.5 h-3.5" /> }
          ] as const
        ).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1 border-b-2 transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900 hover:bg-gray-100/60'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* ================= TAB 1: PRESETS, SPOTLIGHT ANGLES & GUIDES ================= */}
        {activeTab === 'angles' && (
          <>
            {/* Curriculum Presets */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800 text-xs">Exam & Lesson Presets</h3>
                <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
                  {(['All', 'Year 10', 'Methods', 'Specialist'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setPresetFilter(f)}
                      className={`px-1.5 py-0.5 text-[10px] rounded font-medium transition-colors whitespace-nowrap ${
                        presetFilter === f
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {f === 'Specialist' ? 'Spesh' : f === 'Year 10' ? 'Yr 10' : f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                {filteredPresets.map(p => (
                  <button
                    key={p.id}
                    onClick={() => onApplyPreset(p.id)}
                    className={`text-left px-2.5 py-2 rounded-md border transition-colors ${
                      state.presetId === p.id
                        ? 'border-blue-500 bg-blue-50/70'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-800 truncate">{p.name}</span>
                      <span className="text-[10px] text-gray-500 shrink-0">{p.curriculum}</span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-0.5 line-clamp-1">{p.description}</p>
                  </button>
                ))}
              </div>
            </section>

            <hr className="border-gray-100" />

            {/* Spotlight Angles, Reference Triangles, Projections & Spiral Arcs */}
            <section className="space-y-2 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">
                  Spotlight Angles ({state.angles.length})
                </h3>
                <button
                  onClick={addAngle}
                  className="flex items-center gap-1 px-2 py-1 bg-blue-600 text-white rounded text-[11px] font-medium hover:bg-blue-700"
                >
                  <Plus className="w-3 h-3" /> Add Angle
                </button>
              </div>

              {state.angles.length === 0 && (
                <p className="text-[11px] text-gray-500 py-1">
                  Add a spotlight angle to show a reference right triangle, cos/sin/tan projections,
                  or multi-revolution spiral arc.
                </p>
              )}

              <div className="space-y-2">
                {state.angles.map(ang => {
                  const isOpen = expandedAngleIds[ang.id] ?? state.angles.length <= 2;
                  const exact = getExactTrigStrings(ang.deg, true);
                  const refDeg = getReferenceAngleDeg(ang.deg);
                  const radSummary = cleanReadableLatex(formatExactRadiansLatex(ang.deg));
                  const draftVal = angleDrafts[ang.id];

                  return (
                    <div key={ang.id} className="border border-gray-200 rounded-md overflow-hidden">
                      {/* Header */}
                      <div className="flex items-center justify-between px-2 py-1.5 bg-gray-50 gap-1">
                        <button
                          type="button"
                          onClick={() => toggleAngleExpanded(ang.id)}
                          className="flex items-center gap-1.5 flex-1 text-left min-w-0"
                        >
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                          )}
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: state.bwExamMode ? '#0f172a' : ang.color }}
                          />
                          <span className="font-medium text-gray-800 truncate">{ang.name}</span>
                        </button>
                        <span className="text-[10px] font-mono text-gray-500 tabular-nums shrink-0">
                          {formatDegreesLatex(ang.deg)} · {radSummary}
                        </span>
                        <button
                          onClick={() => updateAngle(ang.id, { visible: !ang.visible })}
                          className="p-0.5 text-gray-500 hover:text-gray-800"
                          title={ang.visible ? 'Hide angle' : 'Show angle'}
                        >
                          {ang.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => removeAngle(ang.id)}
                          className="p-0.5 text-gray-400 hover:text-red-600"
                          title="Delete angle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Expanded Controls */}
                      {isOpen && (
                        <div className="p-2.5 space-y-2.5 bg-white">
                          {/* Angle Value + Multi-Rev Stepper */}
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={draftVal !== undefined ? draftVal : `${ang.deg}°`}
                                onChange={e =>
                                  setAngleDrafts(prev => ({ ...prev, [ang.id]: e.target.value }))
                                }
                                onBlur={() => {
                                  if (draftVal !== undefined) {
                                    const parsed = parseAngleInput(draftVal);
                                    if (parsed !== null) {
                                      forceSnapshot();
                                      updateAngle(ang.id, { deg: Math.max(-1080, Math.min(1080, parsed)) });
                                    }
                                    setAngleDrafts(prev => {
                                      const next = { ...prev };
                                      delete next[ang.id];
                                      return next;
                                    });
                                  }
                                }}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    (e.target as HTMLInputElement).blur();
                                  }
                                }}
                                placeholder="e.g. 120, 7pi/3, -5pi/6"
                                title="Enter degrees (e.g. 120, -150) or radians (e.g. 2pi/3, 7pi/3)"
                                className="flex-1 px-2 py-1 border border-gray-200 rounded text-xs font-mono tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  forceSnapshot();
                                  updateAngle(ang.id, { deg: Math.max(-1080, ang.deg - 360) });
                                }}
                                className="px-1.5 py-1 border border-gray-200 rounded text-[10px] font-medium text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                                title="Subtract 1 revolution (−360° / −2π)"
                              >
                                −2π
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  forceSnapshot();
                                  updateAngle(ang.id, { deg: Math.min(1080, ang.deg + 360) });
                                }}
                                className="px-1.5 py-1 border border-gray-200 rounded text-[10px] font-medium text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                                title="Add 1 revolution (+360° / +2π)"
                              >
                                +2π
                              </button>
                              <input
                                type="color"
                                value={ang.color}
                                onChange={e => updateAngle(ang.id, { color: e.target.value })}
                                className="w-6 h-6 p-0 border border-gray-200 rounded cursor-pointer shrink-0"
                                title="Ray & triangle color"
                              />
                            </div>

                            {/* Slider */}
                            <input
                              type="range"
                              min={-720}
                              max={720}
                              step={5}
                              value={Math.max(-720, Math.min(720, ang.deg))}
                              onChange={e => updateAngle(ang.id, { deg: parseFloat(e.target.value) })}
                              className="w-full"
                            />

                            {/* Quick Standard Angles */}
                            <div className="grid grid-cols-6 gap-0.5">
                              {QUICK_ANGLES.map(q => (
                                <button
                                  key={q.deg}
                                  type="button"
                                  onClick={() => {
                                    forceSnapshot();
                                    updateAngle(ang.id, { deg: q.deg });
                                  }}
                                  className={`py-0.5 text-[10px] rounded border tabular-nums transition-colors ${
                                    Math.abs(ang.deg - q.deg) < 0.1
                                      ? 'bg-blue-600 text-white border-blue-600'
                                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                                  }`}
                                >
                                  {q.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Exact Live Trig Readout */}
                          <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-slate-500">cos θ</span>
                              <span className="font-mono font-medium text-slate-900">
                                {cleanReadableLatex(exact.cos)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">sin θ</span>
                              <span className="font-mono font-medium text-slate-900">
                                {cleanReadableLatex(exact.sin)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">tan θ</span>
                              <span className="font-mono font-medium text-slate-900">
                                {cleanReadableLatex(exact.tan)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Ref α</span>
                              <span className="font-mono font-medium text-slate-900">
                                {formatDegreesLatex(refDeg)} ({cleanReadableLatex(formatExactRadiansLatex(refDeg))})
                              </span>
                            </div>
                          </div>

                          {/* Point & Ray Appearance */}
                          <div className="grid grid-cols-3 gap-1.5">
                            <label className="col-span-2 block">
                              <span className="text-[10px] text-gray-500">Point Label</span>
                              <select
                                value={ang.pointLabelMode}
                                onChange={e =>
                                  updateAngle(ang.id, {
                                    pointLabelMode: e.target.value as PointLabelMode
                                  })
                                }
                                className="mt-0.5 w-full px-1.5 py-1 border border-gray-200 rounded text-[11px] bg-white"
                              >
                                <option value="exact-rational">Exact (√2/2)</option>
                                <option value="exact-unrational">Exact (1/√2)</option>
                                <option value="symbolic-trig">(cos θ, sin θ)</option>
                                <option value="decimal">Decimal</option>
                                <option value="blank">Blank Box</option>
                                <option value="custom">Custom (Static)</option>
                                <option value="none">None</option>
                              </select>
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-gray-500">Prefix</span>
                              <input
                                type="text"
                                value={ang.pointPrefix ?? ''}
                                disabled={ang.pointLabelMode === 'custom' || ang.pointLabelMode === 'none'}
                                onChange={e =>
                                  updateAngle(ang.id, { pointPrefix: e.target.value })
                                }
                                placeholder="e.g. P"
                                title="Optional point name shown before live coordinates, e.g. P"
                                className="mt-0.5 w-full px-1.5 py-1 border border-gray-200 rounded text-[11px] font-mono disabled:bg-gray-50 disabled:text-gray-400"
                              />
                            </label>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-gray-500">Ray Style</span>
                            <select
                              value={ang.rayStyle}
                              onChange={e =>
                                updateAngle(ang.id, { rayStyle: e.target.value as LineStyleType })
                              }
                              className="w-28 px-1.5 py-0.5 border border-gray-200 rounded text-[11px] bg-white"
                            >
                              {LINE_STYLE_CHOICES.map(o => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {ang.pointLabelMode === 'custom' && (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={ang.customPointLabel}
                                onChange={e =>
                                  updateAngle(ang.id, { customPointLabel: e.target.value })
                                }
                                placeholder="$P(a, b)$"
                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                              />
                              <p className="text-[10px] text-gray-400">
                                Static text override — switch to Exact or Decimal for live coordinates.
                              </p>
                            </div>
                          )}

                          {/* Angle Arc Controls */}
                          <div className="pt-1 border-t border-gray-100 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-gray-700">
                                <input
                                  type="checkbox"
                                  checked={ang.showAngleArc}
                                  onChange={e =>
                                    updateAngle(ang.id, { showAngleArc: e.target.checked })
                                  }
                                />
                                Angle Arc / Spiral
                              </label>
                              {ang.showAngleArc && (
                                <label className="flex items-center gap-1 cursor-pointer text-gray-600">
                                  <input
                                    type="checkbox"
                                    checked={ang.arcArrow}
                                    onChange={e =>
                                      updateAngle(ang.id, { arcArrow: e.target.checked })
                                    }
                                  />
                                  Arrow
                                </label>
                              )}
                            </div>

                            {ang.showAngleArc && (
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-2 gap-1.5 items-center">
                                  <select
                                    value={ang.arcLabelMode}
                                    onChange={e =>
                                      updateAngle(ang.id, {
                                        arcLabelMode: e.target.value as ArcLabelMode
                                      })
                                    }
                                    className="px-1.5 py-1 border border-gray-200 rounded text-[11px] bg-white"
                                  >
                                    <option value="radians">Radians</option>
                                    <option value="degrees">Degrees</option>
                                    <option value="both">Both (Rad & Deg)</option>
                                    <option value="theta">Symbolic θ</option>
                                    <option value="custom">Custom LaTeX</option>
                                    <option value="none">No Label</option>
                                  </select>
                                  <div className="flex items-center gap-1">
                                    <span className="text-[10px] text-gray-500">Rad</span>
                                    <input
                                      type="range"
                                      min={0.12}
                                      max={0.48}
                                      step={0.02}
                                      value={ang.arcRadiusFrac}
                                      onChange={e =>
                                        updateAngle(ang.id, {
                                          arcRadiusFrac: parseFloat(e.target.value)
                                        })
                                      }
                                      className="flex-1"
                                    />
                                  </div>
                                </div>
                                {ang.arcLabelMode === 'custom' && (
                                  <input
                                    type="text"
                                    value={ang.customArcLabel}
                                    onChange={e =>
                                      updateAngle(ang.id, { customArcLabel: e.target.value })
                                    }
                                    placeholder="$\\theta$"
                                    className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                                  />
                                )}
                              </div>
                            )}
                          </div>

                          {/* Reference-Angle Right Triangle Controls */}
                          <div className="pt-1 border-t border-gray-100 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-gray-700">
                                <input
                                  type="checkbox"
                                  checked={ang.showRefTriangle}
                                  onChange={e =>
                                    updateAngle(ang.id, {
                                      showRefTriangle: e.target.checked,
                                      showDropToXAxis: e.target.checked ? true : ang.showDropToXAxis
                                    })
                                  }
                                />
                                Reference Right Triangle
                              </label>
                              {ang.showRefTriangle && (
                                <label className="flex items-center gap-1 cursor-pointer text-gray-600">
                                  <input
                                    type="checkbox"
                                    checked={ang.showRightAngleMark}
                                    onChange={e =>
                                      updateAngle(ang.id, { showRightAngleMark: e.target.checked })
                                    }
                                  />
                                  90° sq
                                </label>
                              )}
                            </div>

                            {ang.showRefTriangle && (
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    value={ang.trianglePattern}
                                    onChange={e =>
                                      updateAngle(ang.id, {
                                        trianglePattern: e.target.value as UnitCirclePatternType
                                      })
                                    }
                                    className="px-1.5 py-1 border border-gray-200 rounded text-[11px] bg-white"
                                  >
                                    {PATTERN_CHOICES.map(p => (
                                      <option key={p.value} value={p.value}>
                                        {p.label}
                                      </option>
                                    ))}
                                  </select>
                                  <label className="flex items-center gap-1 text-[11px] text-gray-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={ang.showRefAngleArc}
                                      onChange={e =>
                                        updateAngle(ang.id, { showRefAngleArc: e.target.checked })
                                      }
                                    />
                                    Ref angle α
                                  </label>
                                </div>

                                {ang.showRefAngleArc && (
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <select
                                      value={ang.refAngleLabelMode}
                                      onChange={e =>
                                        updateAngle(ang.id, {
                                          refAngleLabelMode: e.target.value as RefAngleLabelMode
                                        })
                                      }
                                      className="px-1.5 py-1 border border-gray-200 rounded text-[11px] bg-white"
                                    >
                                      <option value="auto-rad">Ref (Rad)</option>
                                      <option value="auto-deg">Ref (Deg)</option>
                                      <option value="alpha">Symbolic α</option>
                                      <option value="custom">Custom</option>
                                      <option value="none">No Label</option>
                                    </select>
                                    {ang.refAngleLabelMode === 'custom' && (
                                      <input
                                        type="text"
                                        value={ang.customRefAngleLabel}
                                        onChange={e =>
                                          updateAngle(ang.id, {
                                            customRefAngleLabel: e.target.value
                                          })
                                        }
                                        placeholder="$\\alpha$"
                                        className="px-1.5 py-0.5 border border-gray-200 rounded text-xs font-mono"
                                      />
                                    )}
                                  </div>
                                )}

                                <div className="flex items-center justify-between text-[11px]">
                                  <label className="flex items-center gap-1.5 cursor-pointer text-gray-700">
                                    <input
                                      type="checkbox"
                                      checked={ang.showTriangleSides}
                                      onChange={e =>
                                        updateAngle(ang.id, { showTriangleSides: e.target.checked })
                                      }
                                    />
                                    Side Labels
                                  </label>
                                  {ang.showTriangleSides && (
                                    <label className="flex items-center gap-1 cursor-pointer text-gray-600">
                                      <input
                                        type="checkbox"
                                        checked={ang.showHypLabel}
                                        onChange={e =>
                                          updateAngle(ang.id, { showHypLabel: e.target.checked })
                                        }
                                      />
                                      Hyp = 1
                                    </label>
                                  )}
                                </div>

                                {ang.showTriangleSides && (
                                  <select
                                    value={ang.sideLabelMode}
                                    onChange={e =>
                                      updateAngle(ang.id, {
                                        sideLabelMode: e.target.value as SideLabelMode
                                      })
                                    }
                                    className="w-full px-1.5 py-1 border border-gray-200 rounded text-[11px] bg-white"
                                  >
                                    <option value="exact-rational">Signed Exact (√2/2)</option>
                                    <option value="exact-unrational">Signed Exact (1/√2)</option>
                                    <option value="lengths-positive">Positive Lengths</option>
                                    <option value="symbolic">Symbolic (cos θ, sin θ)</option>
                                    <option value="custom">Custom Labels</option>
                                  </select>
                                )}

                                {ang.showTriangleSides && ang.sideLabelMode === 'custom' && (
                                  <div className="grid grid-cols-2 gap-1">
                                    <input
                                      type="text"
                                      value={ang.customCosLabel}
                                      onChange={e =>
                                        updateAngle(ang.id, { customCosLabel: e.target.value })
                                      }
                                      placeholder="Horiz leg"
                                      className="px-1.5 py-0.5 border border-gray-200 rounded text-xs font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={ang.customSinLabel}
                                      onChange={e =>
                                        updateAngle(ang.id, { customSinLabel: e.target.value })
                                      }
                                      placeholder="Vert leg"
                                      className="px-1.5 py-0.5 border border-gray-200 rounded text-xs font-mono"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Projections (cos, sin, tan) */}
                          <div className="pt-1 border-t border-gray-100 space-y-1">
                            <span className="text-[10px] font-medium text-gray-500">
                              Projections
                            </span>
                            <div className="grid grid-cols-2 gap-1 text-[11px] text-gray-700">
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ang.showCosProjection}
                                  onChange={e =>
                                    updateAngle(ang.id, { showCosProjection: e.target.checked })
                                  }
                                />
                                cos θ (x-axis)
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ang.showSinProjection}
                                  onChange={e =>
                                    updateAngle(ang.id, {
                                      showSinProjection: e.target.checked,
                                      showDropToXAxis: e.target.checked ? true : ang.showDropToXAxis
                                    })
                                  }
                                />
                                sin θ (vertical)
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ang.showDropToYAxis}
                                  onChange={e =>
                                    updateAngle(ang.id, { showDropToYAxis: e.target.checked })
                                  }
                                />
                                Drop to y-axis
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ang.showAxisProjTicks}
                                  onChange={e =>
                                    updateAngle(ang.id, { showAxisProjTicks: e.target.checked })
                                  }
                                />
                                Axis tick labels
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={ang.showTanProjection}
                                  onChange={e =>
                                    updateAngle(ang.id, { showTanProjection: e.target.checked })
                                  }
                                />
                                tan θ (x = 1)
                              </label>
                              {ang.showTanProjection && (
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={ang.showSecLabel}
                                    onChange={e =>
                                      updateAngle(ang.id, { showSecLabel: e.target.checked })
                                    }
                                  />
                                  sec θ label
                                </label>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Trig Equation Solver Guide Lines */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">
                  Equation Guide Lines ({state.guides.length})
                </h3>
                <button
                  onClick={addGuide}
                  className="flex items-center gap-1 px-2 py-0.5 bg-gray-100 hover:bg-gray-200 rounded text-[11px] text-gray-800"
                >
                  <Plus className="w-3 h-3" /> Add Line
                </button>
              </div>
              <p className="text-[10px] text-gray-500">
                Draw y = k, x = k, or tan θ = k to illustrate solving trig equations on the unit circle.
              </p>

              {state.guides.map(g => {
                const choices = EXACT_TRIG_GUIDE_VALUES.filter(
                  v => g.func === 'tan' || !v.forTanOnly
                );
                return (
                  <div key={g.id} className="p-2 border border-gray-200 rounded-md space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <select
                        value={g.func}
                        onChange={e => {
                          const fn = e.target.value as 'sin' | 'cos' | 'tan';
                          const varName = fn === 'sin' ? 'y' : fn === 'cos' ? 'x' : '\\tan\\theta';
                          updateGuide(g.id, {
                            func: fn,
                            valueLabel: `$${varName} = ${g.value.toFixed(2).replace(/\.00$/, '')}$`
                          });
                        }}
                        className="px-1.5 py-0.5 border border-gray-200 rounded text-xs bg-white"
                      >
                        <option value="sin">sin θ = k (y)</option>
                        <option value="cos">cos θ = k (x)</option>
                        <option value="tan">tan θ = k</option>
                      </select>
                      <input
                        type="number"
                        step="0.05"
                        value={g.value}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          const varName =
                            g.func === 'sin' ? 'y' : g.func === 'cos' ? 'x' : '\\tan\\theta';
                          updateGuide(g.id, {
                            value: val,
                            valueLabel: `$${varName} = ${val}$`
                          });
                        }}
                        className="w-16 px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                      />
                      <button
                        onClick={() => removeGuide(g.id)}
                        className="ml-auto text-gray-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Exact value quick picks */}
                    <div className="flex flex-wrap gap-1">
                      {choices.map(c => (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => {
                            const varName =
                              g.func === 'sin' ? 'y' : g.func === 'cos' ? 'x' : '\\tan\\theta';
                            const inner = c.latex.replace(/^\$|\$$/g, '');
                            updateGuide(g.id, {
                              value: c.value,
                              valueLabel: `$${varName} = ${inner}$`
                            });
                          }}
                          className={`px-1.5 py-0.5 text-[10px] rounded border ${
                            Math.abs(g.value - c.value) < 1e-3
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={g.valueLabel}
                        onChange={e => updateGuide(g.id, { valueLabel: e.target.value })}
                        placeholder="$y = \frac{1}{2}$"
                        className="flex-1 px-1.5 py-0.5 border border-gray-200 rounded text-[11px] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => plotGuideSolutions(g)}
                        className="flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-medium hover:bg-blue-100 whitespace-nowrap"
                        title="Spawn spotlight rays at every exact intersection angle"
                      >
                        <Sparkles className="w-3 h-3" /> Plot Rays
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}

        {/* ================= TAB 2: STANDARD 16-POINT REFERENCE CIRCLE ================= */}
        {activeTab === 'circle' && (
          <>
            <section className="space-y-2.5 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">16 Standard Unit Circle Angles</h3>
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={state.standardPoints.enabled}
                    onChange={e => {
                      forceSnapshot();
                      updateState(prev => ({
                        ...prev,
                        standardPoints: { ...prev.standardPoints, enabled: e.target.checked }
                      }));
                    }}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  Show
                </label>
              </div>

              {/* Quick family selectors */}
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'All 16'],
                    ['none', 'None'],
                    ['axes', 'Axes'],
                    ['30', '+π/6'],
                    ['45', '+π/4'],
                    ['60', '+π/3'],
                    ['q1', 'Q1 Only'],
                    ['q2', 'Q2'],
                    ['q3', 'Q3'],
                    ['q4', 'Q4']
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStandardFamily(key)}
                    className="px-2 py-0.5 text-[10px] font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded"
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Interactive 16-angle toggle grid */}
              <div className="grid grid-cols-4 gap-1">
                {STANDARD_ANGLES.map(a => {
                  const active = state.standardPoints.enabled && state.standardPoints.activeIndices[a.index];
                  const ov = state.standardPoints.overrides[a.index];
                  const isBlanked = ov?.coordBlank || ov?.angleBlank;
                  return (
                    <button
                      key={a.index}
                      type="button"
                      onClick={() => {
                        forceSnapshot();
                        updateState(prev => {
                          const next = [...prev.standardPoints.activeIndices];
                          next[a.index] = !next[a.index];
                          return {
                            ...prev,
                            standardPoints: {
                              ...prev.standardPoints,
                              enabled: true,
                              activeIndices: next
                            }
                          };
                        });
                      }}
                      className={`py-1 px-1 text-[10px] rounded border tabular-nums transition-colors ${
                        active
                          ? isBlanked
                            ? 'bg-amber-50 text-amber-800 border-amber-300 font-medium'
                            : 'bg-blue-600 text-white border-blue-700 font-medium'
                          : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                      }`}
                      title={`Toggle ${a.deg}° (${cleanReadableLatex(a.radLatexPos)})`}
                    >
                      {a.deg}° · {cleanReadableLatex(a.radLatexPos)}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Coordinate & Angle Formatting */}
            <section className="space-y-2.5 pb-3 border-b border-gray-200">
              <h3 className="font-semibold text-gray-800">Exact Surds & Angle Markers</h3>

              <label className="block">
                <span className="text-[11px] text-gray-600">Coordinate Format</span>
                <select
                  value={state.standardPoints.coordinateMode}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      standardPoints: {
                        ...prev.standardPoints,
                        coordinateMode: e.target.value as CoordinateFormat
                      }
                    }))
                  }
                  className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                >
                  <option value="exact-rational">Exact Surds — Rationalised (√2/2)</option>
                  <option value="exact-unrational">Exact Surds — Unrationalised (1/√2)</option>
                  <option value="decimal">Decimals (0.71, 0.71)</option>
                  <option value="blanks">Blank Exam Boxes (□, □)</option>
                  <option value="none">Hide Coordinates</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-gray-600">Angle Markers</span>
                  <select
                    value={state.standardPoints.angleMode}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: {
                          ...prev.standardPoints,
                          angleMode: e.target.value as AngleMarkerFormat
                        }
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                  >
                    <option value="radians">Radians</option>
                    <option value="degrees">Degrees</option>
                    <option value="both">Both (Rad & Deg)</option>
                    <option value="blanks">Blank Boxes</option>
                    <option value="none">None</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-gray-600">Radian Domain</span>
                  <select
                    value={state.standardPoints.radianRange}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: {
                          ...prev.standardPoints,
                          radianRange: e.target.value as '0-2pi' | 'negpi-pi'
                        }
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                  >
                    <option value="0-2pi">[0, 2π)</option>
                    <option value="negpi-pi">(−π, π]</option>
                  </select>
                </label>
              </div>

              <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
                {(
                  [
                    { id: 'inside', label: 'Angles Inside Circle' },
                    { id: 'outside', label: 'Angles Outside' }
                  ] as const
                ).map(pos => (
                  <button
                    key={pos.id}
                    onClick={() =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: { ...prev.standardPoints, anglePlacement: pos.id }
                      }))
                    }
                    className={`flex-1 py-1 text-[11px] rounded font-medium transition-colors ${
                      state.standardPoints.anglePlacement === pos.id
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-gray-700 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.standardPoints.showSpokes}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: { ...prev.standardPoints, showSpokes: e.target.checked }
                      }))
                    }
                  />
                  Radial Spokes
                </label>
                <select
                  value={state.standardPoints.spokeStyle}
                  disabled={!state.standardPoints.showSpokes}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      standardPoints: {
                        ...prev.standardPoints,
                        spokeStyle: e.target.value as LineStyleType
                      }
                    }))
                  }
                  className="px-1.5 py-0.5 border border-gray-200 rounded text-[11px] bg-white disabled:opacity-40"
                >
                  {LINE_STYLE_CHOICES.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.standardPoints.showDots}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: { ...prev.standardPoints, showDots: e.target.checked }
                      }))
                    }
                  />
                  Point Dots
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.standardPoints.showTicks}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: { ...prev.standardPoints, showTicks: e.target.checked }
                      }))
                    }
                  />
                  Rim Ticks
                </label>
                <label className="col-span-2 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.standardPoints.showTanRim}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        standardPoints: { ...prev.standardPoints, showTanRim: e.target.checked }
                      }))
                    }
                  />
                  Show exact tan θ values on outer rim
                </label>
              </div>
            </section>

            {/* Worksheet Scaffolding Helper */}
            <section className="space-y-2">
              <h3 className="font-semibold text-gray-800">Worksheet Scaffolding</h3>
              <p className="text-[10px] text-gray-500">
                Right-click any point on the circle to blank out or rename that individual label.
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={applyBlankQ2toQ4Scaffold}
                  className="w-full py-1.5 px-2.5 text-[11px] font-medium bg-gray-100 hover:bg-gray-200 text-gray-800 rounded text-left"
                >
                  Keep Q1 Filled · Blank Q2–Q4 (Quiz Scaffold)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    forceSnapshot();
                    updateState(prev => ({
                      ...prev,
                      standardPoints: { ...prev.standardPoints, overrides: {} }
                    }));
                  }}
                  className="w-full py-1.5 px-2.5 text-[11px] font-medium border border-gray-200 hover:bg-gray-50 text-gray-700 rounded text-left"
                >
                  Clear All Individual Point Overrides
                </button>
              </div>
            </section>
          </>
        )}

        {/* ================= TAB 3: QUADRANTS (ASTC/CAST) & AXES ================= */}
        {activeTab === 'quadrants' && (
          <>
            {/* ASTC / CAST Quadrant Labels */}
            <section className="space-y-2.5 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">Quadrant Labels (ASTC / CAST)</h3>
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={state.quadrants.enabled}
                    onChange={e => {
                      forceSnapshot();
                      updateState(prev => ({
                        ...prev,
                        quadrants: { ...prev.quadrants, enabled: e.target.checked }
                      }));
                    }}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  Show
                </label>
              </div>

              {state.quadrants.enabled && (
                <div className="space-y-2">
                  <label className="block">
                    <span className="text-[11px] text-gray-600">Labeling Scheme</span>
                    <select
                      value={state.quadrants.scheme}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          quadrants: {
                            ...prev.quadrants,
                            scheme: e.target.value as QuadrantScheme
                          }
                        }))
                      }
                      className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                    >
                      <option value="astc-letters">ASTC — Letters (A, S, T, C)</option>
                      <option value="astc-words">ASTC — Words (All, Sin, Tan, Cos)</option>
                      <option value="astc-trig">ASTC — Inequalities (sin θ &gt; 0)</option>
                      <option value="cast-letters">CAST — Letters (C, A, S, T)</option>
                      <option value="cast-words">CAST — Words (Cos, All, Sin, Tan)</option>
                      <option value="roman">Roman Numerals (I, II, III, IV)</option>
                      <option value="q-num">Quadrant Numbers (Q1–Q4)</option>
                      <option value="signs-only">Coordinate Signs Only (+, +)</option>
                    </select>
                  </label>

                  <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
                    {(
                      [
                        { id: 'inside', label: 'Inside Circle' },
                        { id: 'corners', label: 'Outer Corners' }
                      ] as const
                    ).map(pos => (
                      <button
                        key={pos.id}
                        onClick={() =>
                          updateState(prev => ({
                            ...prev,
                            quadrants: { ...prev.quadrants, placement: pos.id }
                          }))
                        }
                        className={`flex-1 py-1 text-[11px] rounded font-medium transition-colors ${
                          state.quadrants.placement === pos.id
                            ? 'bg-white text-blue-700 shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 text-[11px] text-gray-700">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.quadrants.showSigns}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            quadrants: { ...prev.quadrants, showSigns: e.target.checked }
                          }))
                        }
                      />
                      Show coordinate signs (+, +), (−, +)...
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.quadrants.showRomanNumerals}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            quadrants: { ...prev.quadrants, showRomanNumerals: e.target.checked }
                          }))
                        }
                      />
                      Show Quadrant I–IV subtitles
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.quadrants.shadeQuadrants}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            quadrants: { ...prev.quadrants, shadeQuadrants: e.target.checked }
                          }))
                        }
                      />
                      Tint quadrant sectors
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="block">
                      <span className="text-[10px] text-gray-500">
                        Opacity ({Math.round(state.quadrants.opacity * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={state.quadrants.opacity}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            quadrants: { ...prev.quadrants, opacity: parseFloat(e.target.value) }
                          }))
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-gray-500">
                        Size ({Math.round(state.quadrants.fontSizeScale * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0.7}
                        max={1.5}
                        step={0.05}
                        value={state.quadrants.fontSizeScale}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            quadrants: {
                              ...prev.quadrants,
                              fontSizeScale: parseFloat(e.target.value)
                            }
                          }))
                        }
                        className="w-full"
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* Axes & Coordinate Grid */}
            <section className="space-y-2.5">
              <h3 className="font-semibold text-gray-800">Cartesian Axes & Grid</h3>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-gray-700">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axes.showAxes}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, showAxes: e.target.checked }
                      }))
                    }
                  />
                  Show Axes
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axes.showAxisArrows}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, showAxisArrows: e.target.checked }
                      }))
                    }
                  />
                  Axis Arrows
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axes.showUnitTicks}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, showUnitTicks: e.target.checked }
                      }))
                    }
                  />
                  Unit Ticks (±1)
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axes.showOriginLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, showOriginLabel: e.target.checked }
                      }))
                    }
                  />
                  Origin Label
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <label className="block">
                  <span className="text-[10px] text-gray-500">X Label</span>
                  <input
                    type="text"
                    value={state.axes.xAxisLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, xAxisLabel: e.target.value }
                      }))
                    }
                    className="mt-0.5 w-full px-1.5 py-1 border border-gray-200 rounded text-xs font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-gray-500">Y Label</span>
                  <input
                    type="text"
                    value={state.axes.yAxisLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, yAxisLabel: e.target.value }
                      }))
                    }
                    className="mt-0.5 w-full px-1.5 py-1 border border-gray-200 rounded text-xs font-mono"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-gray-500">Origin</span>
                  <input
                    type="text"
                    value={state.axes.originLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, originLabel: e.target.value }
                      }))
                    }
                    className="mt-0.5 w-full px-1.5 py-1 border border-gray-200 rounded text-xs font-mono"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700 shrink-0">
                  <input
                    type="checkbox"
                    checked={state.axes.showRadiusLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, showRadiusLabel: e.target.checked }
                      }))
                    }
                  />
                  Radius Label
                </label>
                {state.axes.showRadiusLabel && (
                  <input
                    type="text"
                    value={state.axes.radiusLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axes: { ...prev.axes, radiusLabel: e.target.value }
                      }))
                    }
                    placeholder="$1$ or $r$"
                    className="flex-1 px-2 py-0.5 border border-gray-200 rounded text-xs font-mono"
                  />
                )}
              </div>

              <label className="block">
                <span className="text-[11px] text-gray-600">Background Grid</span>
                <select
                  value={state.axes.gridMode}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      axes: {
                        ...prev.axes,
                        gridMode: e.target.value as 'none' | 'half' | 'quarter'
                      }
                    }))
                  }
                  className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                >
                  <option value="none">No Grid</option>
                  <option value="half">0.5 Unit Grid</option>
                  <option value="quarter">0.25 Unit Grid</option>
                </select>
              </label>
            </section>
          </>
        )}

        {/* ================= TAB 4: STYLE & LAYOUT ================= */}
        {activeTab === 'style' && (
          <>
            {/* B&W Exam Print Theme */}
            <section className="space-y-2 pb-3 border-b border-gray-200">
              <h3 className="font-semibold text-gray-800">Exam Print Mode</h3>
              <button
                onClick={() => onToggleBwExamMode(!state.bwExamMode)}
                className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md border text-xs font-medium transition-colors ${
                  state.bwExamMode
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-800 border-gray-300 hover:bg-gray-50'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                {state.bwExamMode ? 'B&W Exam Print: ON' : 'Switch to B&W Exam Print'}
              </button>
              <p className="text-[10px] text-gray-500">
                Renders rays, arcs, hatches, and surd labels in crisp photocopy-safe grayscale.
              </p>
            </section>

            {/* Dimensions & Typography */}
            <section className="space-y-2.5 pb-3 border-b border-gray-200">
              <h3 className="font-semibold text-gray-800">Canvas & Typography</h3>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-gray-600">Width (cm)</span>
                  <input
                    type="number"
                    min="8"
                    max="30"
                    step="0.5"
                    value={state.dimCm.width}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        dimCm: {
                          ...prev.dimCm,
                          width: Math.max(8, parseFloat(e.target.value) || 15)
                        }
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-gray-600">Height (cm)</span>
                  <input
                    type="number"
                    min="8"
                    max="28"
                    step="0.5"
                    value={state.dimCm.height}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        dimCm: {
                          ...prev.dimCm,
                          height: Math.max(8, parseFloat(e.target.value) || 15)
                        }
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between text-[11px] text-gray-700">
                <span>Font Size (pt)</span>
                <input
                  type="number"
                  min="7"
                  max="18"
                  step="0.5"
                  value={state.fontSizePt}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      fontSizePt: Math.max(7, parseFloat(e.target.value) || 10)
                    }))
                  }
                  className="w-16 px-2 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                />
              </label>

              <label className="block">
                <div className="flex items-center justify-between text-[11px] text-gray-700">
                  <span>Circle Radius Scale</span>
                  <span className="font-mono text-[10px] text-gray-500 tabular-nums">
                    {Math.round(state.circleRadiusScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.46}
                  max={0.76}
                  step={0.02}
                  value={state.circleRadiusScale}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      circleRadiusScale: parseFloat(e.target.value)
                    }))
                  }
                  className="w-full mt-0.5"
                />
              </label>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-gray-700">Circle Outline</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={state.circleColor}
                    onChange={e =>
                      updateState(prev => ({ ...prev, circleColor: e.target.value }))
                    }
                    className="w-6 h-5 p-0 border border-gray-200 rounded cursor-pointer"
                  />
                  <input
                    type="number"
                    min="0.8"
                    max="4"
                    step="0.1"
                    value={state.circleStrokeWidth}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        circleStrokeWidth: Math.max(0.8, parseFloat(e.target.value) || 1.7)
                      }))
                    }
                    className="w-14 px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                  />
                </div>
              </div>
            </section>

            {/* Title & Legend */}
            <section className="space-y-2.5">
              <h3 className="font-semibold text-gray-800">Title & Legend</h3>
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                <input
                  type="checkbox"
                  checked={state.showTitle}
                  onChange={e =>
                    updateState(prev => ({ ...prev, showTitle: e.target.checked }))
                  }
                />
                Show Diagram Title
              </label>
              {state.showTitle && (
                <input
                  type="text"
                  value={state.title}
                  onChange={e => updateState(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Unit Circle — Exact Values ($x^2 + y^2 = 1$)"
                  className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                />
              )}

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                  <input
                    type="checkbox"
                    checked={state.showLegend}
                    onChange={e =>
                      updateState(prev => ({ ...prev, showLegend: e.target.checked }))
                    }
                  />
                  Show Angle Legend Box
                </label>
                {state.showLegend && (
                  <button
                    onClick={() =>
                      updateState(prev => ({ ...prev, legendPos: { x: 14, y: 14 } }))
                    }
                    className="text-[11px] text-blue-600 hover:underline"
                  >
                    Reset pos
                  </button>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
