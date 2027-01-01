import React, { useState } from 'react';
import {
  Activity,
  Layers,
  Sliders,
  Palette,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Printer,
  RotateCcw
} from 'lucide-react';
import {
  NormalState,
  CurveDef,
  ShadedRegionDef,
  NormalPatternType,
  LineStyleType,
  RegionType,
  BoundMode,
  RegionLabelMode,
  TickDisplayMode
} from '../../utils/normalTypes';
import {
  getEffectiveSd,
  resolveRegion,
  computeHypothesisTestStats,
  EMPIRICAL_BAND_PCTS,
  formatEmpiricalPct
} from '../../utils/normalMath';
import { NORMAL_PRESETS } from '../../utils/normalPresets';

interface NormalSidebarProps {
  state: NormalState;
  activeTab: 'curves' | 'shading' | 'axes' | 'style';
  setActiveTab: (tab: 'curves' | 'shading' | 'axes' | 'style') => void;
  updateState: (updater: (prev: NormalState) => NormalState) => void;
  forceSnapshot: () => void;
  onApplyPreset: (presetId: string) => void;
  onSyncHypothesisTest: (
    nextHt?: Partial<NormalState['hypothesisTest']>,
    nextCurves?: [CurveDef, CurveDef],
    nextBw?: boolean
  ) => void;
  onToggleBwExamMode: (enabled: boolean) => void;
}

const PATTERN_CHOICES: { value: NormalPatternType; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'stripes-right', label: 'Hatch ///' },
  { value: 'stripes-left', label: 'Hatch \\\\\\' },
  { value: 'crosshatch', label: 'Cross XXX' },
  { value: 'dots', label: 'Dots' }
];

const LINE_STYLE_CHOICES: { value: LineStyleType; label: string }[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' }
];

const SWATCH_COLORS = [
  '#3b82f6',
  '#ef4444',
  '#10b981',
  '#6366f1',
  '#f59e0b',
  '#64748b',
  '#0f172a'
];

export const NormalSidebar: React.FC<NormalSidebarProps> = ({
  state,
  activeTab,
  setActiveTab,
  updateState,
  forceSnapshot,
  onApplyPreset,
  onSyncHypothesisTest,
  onToggleBwExamMode
}) => {
  const [presetFilter, setPresetFilter] = useState<'All' | 'General' | 'Methods' | 'Specialist'>('All');
  const [expandedRegionIds, setExpandedRegionIds] = useState<Record<string, boolean>>({});

  const filteredPresets =
    presetFilter === 'All'
      ? NORMAL_PRESETS
      : NORMAL_PRESETS.filter(p => p.curriculum === presetFilter);

  const toggleRegionExpanded = (id: string) => {
    setExpandedRegionIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const updateCurve = (idx: 0 | 1, patch: Partial<CurveDef>) => {
    forceSnapshot();
    const nextCurves: [CurveDef, CurveDef] = [
      idx === 0 ? { ...state.curves[0], ...patch } : state.curves[0],
      idx === 1 ? { ...state.curves[1], ...patch } : state.curves[1]
    ];
    if (state.hypothesisTest.active && (patch.mean !== undefined || patch.sd !== undefined || patch.sampleSize !== undefined || patch.useSampleSize !== undefined || patch.enabled !== undefined)) {
      onSyncHypothesisTest(undefined, nextCurves);
    } else {
      updateState(prev => ({ ...prev, curves: nextCurves }));
    }
  };

  const addRegion = () => {
    forceSnapshot();
    const newId = `r-${Date.now()}`;
    const c1 = state.curves[0];
    const sd1 = getEffectiveSd(c1);
    const newRegion: ShadedRegionDef = {
      id: newId,
      name: `Region ${state.regions.length + 1}`,
      visible: true,
      curveTarget: 'c1',
      regionType: 'between',
      boundMode: 'x',
      a: Number((c1.mean - sd1).toFixed(2)),
      b: Number((c1.mean + sd1).toFixed(2)),
      prob: 0.05,
      symmetricTwoTail: true,
      color: SWATCH_COLORS[state.regions.length % SWATCH_COLORS.length],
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
      legendLabel: `Region ${state.regions.length + 1}`
    };
    setExpandedRegionIds(prev => ({ ...prev, [newId]: true }));
    updateState(prev => ({ ...prev, regions: [...prev.regions, newRegion] }));
  };

  const updateRegion = (id: string, patch: Partial<ShadedRegionDef>) => {
    updateState(prev => ({
      ...prev,
      regions: prev.regions.map(r => (r.id === id ? { ...r, ...patch } : r))
    }));
  };

  const removeRegion = (id: string) => {
    forceSnapshot();
    updateState(prev => ({
      ...prev,
      regions: prev.regions.filter(r => r.id !== id)
    }));
  };

  const addVerticalLine = () => {
    forceSnapshot();
    const c1 = state.curves[0];
    const sd1 = getEffectiveSd(c1);
    updateState(prev => ({
      ...prev,
      verticalLines: [
        ...prev.verticalLines,
        {
          id: `vl-${Date.now()}`,
          x: Number((c1.mean + 1.5 * sd1).toFixed(2)),
          tickLabel: '$\\bar{x}$',
          topLabel: '',
          color: '#dc2626',
          lineStyle: 'dashed',
          fullHeight: true,
          visible: true
        }
      ]
    }));
  };

  const addBracket = () => {
    forceSnapshot();
    const c1 = state.curves[0];
    const sd1 = getEffectiveSd(c1);
    updateState(prev => ({
      ...prev,
      brackets: [
        ...prev.brackets,
        {
          id: `br-${Date.now()}`,
          a: Number((c1.mean - sd1).toFixed(2)),
          b: Number((c1.mean + sd1).toFixed(2)),
          label: 'Interval',
          position: 'above',
          tier: 0,
          style: 'arrows',
          color: '#0f172a',
          visible: true
        }
      ]
    }));
  };

  const htStats = state.hypothesisTest.active
    ? computeHypothesisTestStats(state.curves[0], state.curves[1], state.hypothesisTest)
    : null;

  const selectedEmpiricalSum = state.empirical.selectedBands.reduce(
    (sum, on, idx) => sum + (on ? EMPIRICAL_BAND_PCTS[idx] : 0),
    0
  );

  return (
    <div className="w-80 bg-white border-r border-gray-200 flex flex-col h-full shrink-0 tool-sidebar">
      {/* Top 4-Tab Bar */}
      <div className="flex border-b border-gray-200 bg-gray-50/70">
        {(
          [
            { id: 'curves', label: 'Curves', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'shading', label: 'Shading', icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'axes', label: 'Axes', icon: <Sliders className="w-3.5 h-3.5" /> },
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
        {/* ================= TAB 1: CURVES & PRESETS ================= */}
        {activeTab === 'curves' && (
          <>
            {/* VCE Curriculum Presets */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800 text-xs">VCE Presets</h3>
                <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
                  {(['All', 'General', 'Methods', 'Specialist'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setPresetFilter(f)}
                      className={`px-1.5 py-0.5 text-[10px] rounded font-medium transition-colors ${
                        presetFilter === f
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {f === 'Specialist' ? 'Spesh' : f}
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

            {/* Curve 1 & Curve 2 Panels */}
            {([0, 1] as const).map(idx => {
              const curve = state.curves[idx];
              const effSd = getEffectiveSd(curve);
              return (
                <section key={curve.id} className="space-y-2.5 pb-3 border-b border-gray-100 last:border-0">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-800">
                      {idx === 0 ? 'Curve 1 (Primary / H₀)' : 'Curve 2 (Compare / H₁)'}
                    </span>
                    {idx === 1 && (
                      <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-600">
                        <input
                          type="checkbox"
                          checked={curve.enabled}
                          onChange={e => updateCurve(1, { enabled: e.target.checked })}
                          className="rounded border-gray-300 text-blue-600"
                        />
                        Enable
                      </label>
                    )}
                  </div>

                  {curve.enabled && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[11px] text-gray-600">Mean (μ)</span>
                          <input
                            type="number"
                            step="any"
                            value={curve.mean}
                            onChange={e => updateCurve(idx, { mean: parseFloat(e.target.value) || 0 })}
                            className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-gray-600">Std Dev (σ)</span>
                          <input
                            type="number"
                            step="any"
                            min="0.0001"
                            value={curve.sd}
                            onChange={e =>
                              updateCurve(idx, { sd: Math.max(1e-4, parseFloat(e.target.value) || 1) })
                            }
                            className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                          />
                        </label>
                      </div>

                      {/* Optional Sample Size n (Sampling Distribution of X-bar) */}
                      <div className="flex items-center justify-between gap-2 bg-gray-50 px-2 py-1.5 rounded border border-gray-100">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                          <input
                            type="checkbox"
                            checked={curve.useSampleSize}
                            onChange={e => updateCurve(idx, { useSampleSize: e.target.checked })}
                            className="rounded border-gray-300 text-blue-600"
                          />
                          Sample size n
                        </label>
                        {curve.useSampleSize ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={curve.sampleSize}
                              onChange={e =>
                                updateCurve(idx, {
                                  sampleSize: Math.max(1, parseInt(e.target.value, 10) || 1)
                                })
                              }
                              className="w-16 px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums bg-white"
                            />
                            <span className="text-[10px] text-gray-500 tabular-nums">
                              SE = {effSd.toFixed(3)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-gray-400">σ / √n</span>
                        )}
                      </div>

                      {/* Curve Label & Appearance */}
                      <div className="grid grid-cols-3 gap-1.5 items-end">
                        <label className="col-span-2 block">
                          <span className="text-[11px] text-gray-600 flex items-center justify-between">
                            <span>Peak Label (LaTeX)</span>
                            <input
                              type="checkbox"
                              checked={curve.showLabel}
                              onChange={e => updateCurve(idx, { showLabel: e.target.checked })}
                              title="Show curve label"
                            />
                          </span>
                          <input
                            type="text"
                            value={curve.label}
                            onChange={e => updateCurve(idx, { label: e.target.value })}
                            placeholder="$H_0: \mu = 50$"
                            className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-gray-600">Line</span>
                          <select
                            value={curve.lineStyle}
                            onChange={e => updateCurve(idx, { lineStyle: e.target.value as LineStyleType })}
                            className="mt-0.5 w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                          >
                            {LINE_STYLE_CHOICES.map(o => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                          <input
                            type="checkbox"
                            checked={curve.showMeanLine}
                            onChange={e => updateCurve(idx, { showMeanLine: e.target.checked })}
                            className="rounded border-gray-300 text-blue-600"
                          />
                          Mean line
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={curve.color}
                            onChange={e => updateCurve(idx, { color: e.target.value })}
                            className="w-6 h-5 p-0 border border-gray-200 rounded cursor-pointer"
                            title="Curve stroke color"
                          />
                          <input
                            type="number"
                            min="0.8"
                            max="5"
                            step="0.2"
                            value={curve.strokeWidth}
                            onChange={e =>
                              updateCurve(idx, { strokeWidth: parseFloat(e.target.value) || 2 })
                            }
                            className="w-12 px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                            title="Stroke width"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            {/* Scaling & Domain */}
            <section className="space-y-2">
              <h3 className="font-semibold text-gray-800 text-xs">Scaling & Domain</h3>
              <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
                {(
                  [
                    { id: 'auto-fit', label: 'Auto-Fit Height' },
                    { id: 'true-pdf', label: 'True PDF Height' }
                  ] as const
                ).map(m => (
                  <button
                    key={m.id}
                    onClick={() => updateState(prev => ({ ...prev, scalingMode: m.id }))}
                    className={`flex-1 py-1 text-[11px] rounded font-medium transition-colors ${
                      state.scalingMode === m.id
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                <input
                  type="checkbox"
                  checked={state.autoXRange}
                  onChange={e => updateState(prev => ({ ...prev, autoXRange: e.target.checked }))}
                  className="rounded border-gray-300 text-blue-600"
                />
                Auto horizontal range (±3.6σ)
              </label>

              {!state.autoXRange && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-gray-600">x Min</span>
                    <input
                      type="number"
                      step="any"
                      value={state.xMin}
                      onChange={e =>
                        updateState(prev => ({ ...prev, xMin: parseFloat(e.target.value) || -4 }))
                      }
                      className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-gray-600">x Max</span>
                    <input
                      type="number"
                      step="any"
                      value={state.xMax}
                      onChange={e =>
                        updateState(prev => ({ ...prev, xMax: parseFloat(e.target.value) || 4 }))
                      }
                      className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                    />
                  </label>
                </div>
              )}
            </section>
          </>
        )}

        {/* ================= TAB 2: SHADING, EMPIRICAL & SPESH HT ================= */}
        {activeTab === 'shading' && (
          <>
            {/* 1. General Maths 68-95-99.7% Rule */}
            <section className="space-y-2 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-800">68–95–99.7% Rule (General)</span>
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={state.empirical.enabled}
                    onChange={e => {
                      forceSnapshot();
                      updateState(prev => ({
                        ...prev,
                        empirical: { ...prev.empirical, enabled: e.target.checked }
                      }));
                    }}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  Show
                </label>
              </div>

              {state.empirical.enabled && (
                <div className="space-y-2.5 pt-1">
                  {/* Clickable 8-Band Selector */}
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-gray-600 mb-1">
                      <span>Click bands to shade (approx total: <strong className="tabular-nums text-gray-900">{formatEmpiricalPct(selectedEmpiricalSum)}</strong>)</span>
                      <button
                        onClick={() =>
                          updateState(prev => ({
                            ...prev,
                            empirical: {
                              ...prev.empirical,
                              selectedBands: [false, false, false, false, false, false, false, false]
                            }
                          }))
                        }
                        className="text-blue-600 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="grid grid-cols-8 gap-0.5">
                      {EMPIRICAL_BAND_PCTS.map((pct, i) => {
                        const active = state.empirical.selectedBands[i];
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              forceSnapshot();
                              updateState(prev => {
                                const next = [...prev.empirical.selectedBands];
                                next[i] = !next[i];
                                return {
                                  ...prev,
                                  empirical: { ...prev.empirical, selectedBands: next }
                                };
                              });
                            }}
                            title={`Band ${i + 1}: ${pct}%`}
                            className={`py-1.5 text-[9px] font-medium rounded border tabular-nums transition-colors ${
                              active
                                ? 'bg-blue-600 text-white border-blue-700'
                                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                            }`}
                          >
                            {pct}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bracket toggles */}
                  <div className="flex items-center gap-3 text-[11px] text-gray-700">
                    {(
                      [
                        ['show68', '68%'],
                        ['show95', '95%'],
                        ['show997', '99.7%']
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={state.empirical[key]}
                          onChange={e =>
                            updateState(prev => ({
                              ...prev,
                              empirical: { ...prev.empirical, [key]: e.target.checked }
                            }))
                          }
                          className="rounded border-gray-300 text-blue-600"
                        />
                        {label}
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={state.empirical.position}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          empirical: {
                            ...prev.empirical,
                            position: e.target.value as 'above' | 'below'
                          }
                        }))
                      }
                      className="px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                    >
                      <option value="above">Brackets Above</option>
                      <option value="below">Brackets Below</option>
                    </select>
                    <select
                      value={state.empirical.style}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          empirical: {
                            ...prev.empirical,
                            style: e.target.value as 'arrows' | 'braces'
                          }
                        }))
                      }
                      className="px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                    >
                      <option value="arrows">Dimension Arrows</option>
                      <option value="braces">Curly Braces</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-gray-700">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.empirical.showBandPercentages}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            empirical: { ...prev.empirical, showBandPercentages: e.target.checked }
                          }))
                        }
                      />
                      Slice % labels
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.empirical.showSdDividers}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            empirical: { ...prev.empirical, showSdDividers: e.target.checked }
                          }))
                        }
                      />
                      SD dividers
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={state.empirical.bandShadeColor}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          empirical: { ...prev.empirical, bandShadeColor: e.target.value }
                        }))
                      }
                      className="w-6 h-6 border border-gray-200 rounded cursor-pointer"
                    />
                    <select
                      value={state.empirical.bandShadePattern}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          empirical: {
                            ...prev.empirical,
                            bandShadePattern: e.target.value as NormalPatternType
                          }
                        }))
                      }
                      className="flex-1 px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                    >
                      {PATTERN_CHOICES.map(p => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="range"
                      min="0.1"
                      max="0.9"
                      step="0.05"
                      value={state.empirical.bandShadeOpacity}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          empirical: {
                            ...prev.empirical,
                            bandShadeOpacity: parseFloat(e.target.value)
                          }
                        }))
                      }
                      className="w-16"
                      title="Band shade opacity"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* 2. Specialist Maths Hypothesis Testing (Type I & Type II) */}
            <section className="space-y-2 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-800">Hypothesis Test (Spesh)</span>
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={state.hypothesisTest.active}
                    onChange={e => {
                      forceSnapshot();
                      if (e.target.checked) {
                        const c1 = state.curves[0];
                        const c2 = state.curves[1].enabled
                          ? state.curves[1]
                          : {
                              ...state.curves[1],
                              enabled: true,
                              mean: c1.mean + 2.5 * getEffectiveSd(c1),
                              sd: c1.sd,
                              useSampleSize: c1.useSampleSize,
                              sampleSize: c1.sampleSize
                            };
                        onSyncHypothesisTest({ active: true }, [c1, c2]);
                      } else {
                        updateState(prev => ({
                          ...prev,
                          hypothesisTest: { ...prev.hypothesisTest, active: false }
                        }));
                      }
                    }}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  Auto-Sync
                </label>
              </div>

              {state.hypothesisTest.active && (
                <div className="space-y-2.5 pt-1">
                  {/* Tail direction */}
                  <div className="flex bg-gray-100 rounded p-0.5 gap-0.5">
                    {(
                      [
                        { id: 'left', label: 'Left Tail' },
                        { id: 'right', label: 'Right Tail' },
                        { id: 'two-tailed', label: 'Two-Tailed' }
                      ] as const
                    ).map(t => (
                      <button
                        key={t.id}
                        onClick={() => onSyncHypothesisTest({ tail: t.id })}
                        className={`flex-1 py-1 text-[11px] rounded font-medium ${
                          state.hypothesisTest.tail === t.id
                            ? 'bg-white text-blue-700 shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* Alpha or Manual Critical Value */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-gray-600">Significance Level (α)</span>
                      <div className="flex gap-1">
                        {[0.01, 0.05, 0.1].map(a => (
                          <button
                            key={a}
                            onClick={() =>
                              onSyncHypothesisTest({ alpha: a, useManualCritical: false })
                            }
                            className={`px-1.5 py-0.5 text-[10px] rounded border tabular-nums ${
                              !state.hypothesisTest.useManualCritical &&
                              Math.abs(state.hypothesisTest.alpha - a) < 1e-6
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                            }`}
                          >
                            {a}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 items-center">
                      <input
                        type="number"
                        step="0.005"
                        min="0.001"
                        max="0.49"
                        disabled={state.hypothesisTest.useManualCritical}
                        value={state.hypothesisTest.alpha}
                        onChange={e =>
                          onSyncHypothesisTest({
                            alpha: Math.max(0.001, Math.min(0.49, parseFloat(e.target.value) || 0.05))
                          })
                        }
                        className="px-2 py-1 border border-gray-200 rounded text-xs tabular-nums disabled:bg-gray-100"
                      />
                      <label className="flex items-center gap-1 cursor-pointer text-[11px] text-gray-700">
                        <input
                          type="checkbox"
                          checked={state.hypothesisTest.useManualCritical}
                          onChange={e =>
                            onSyncHypothesisTest({
                              useManualCritical: e.target.checked,
                              criticalValue: htStats?.critUpper ?? htStats?.critLower ?? state.curves[0].mean + 1.645 * getEffectiveSd(state.curves[0]),
                              criticalValueUpper: htStats?.critUpper ?? state.curves[0].mean + 1.96 * getEffectiveSd(state.curves[0])
                            })
                          }
                        />
                        Manual c
                      </label>
                    </div>
                    {state.hypothesisTest.useManualCritical && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[10px] text-gray-500">
                            {state.hypothesisTest.tail === 'two-tailed' ? 'Lower c₁' : 'Critical c'}
                          </span>
                          <input
                            type="number"
                            step="any"
                            value={state.hypothesisTest.criticalValue}
                            onChange={e =>
                              onSyncHypothesisTest({
                                criticalValue: parseFloat(e.target.value) || 0
                              })
                            }
                            className="w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                          />
                        </label>
                        {state.hypothesisTest.tail === 'two-tailed' && (
                          <label className="block">
                            <span className="text-[10px] text-gray-500">Upper c₂</span>
                            <input
                              type="number"
                              step="any"
                              value={state.hypothesisTest.criticalValueUpper}
                              onChange={e =>
                                onSyncHypothesisTest({
                                  criticalValueUpper: parseFloat(e.target.value) || 0
                                })
                              }
                              className="w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Highlight toggles */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-gray-700">
                    {(
                      [
                        ['showAlpha', 'Type I (α)'],
                        ['showBeta', 'Type II (β)'],
                        ['showPower', 'Power (1 − β)'],
                        ['showRetention', 'Retention (1 − α)'],
                        ['showDecisionBrackets', 'Decision Brackets']
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={state.hypothesisTest[key]}
                          onChange={e => onSyncHypothesisTest({ [key]: e.target.checked })}
                          className="rounded border-gray-300 text-blue-600"
                        />
                        {label}
                      </label>
                    ))}
                  </div>

                  {/* Critical value axis tick label */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10px] text-gray-500">
                        {state.hypothesisTest.tail === 'two-tailed' ? 'c₁ Tick Label' : 'Critical Tick Label'}
                      </span>
                      <input
                        type="text"
                        value={state.hypothesisTest.criticalLabel}
                        onChange={e => onSyncHypothesisTest({ criticalLabel: e.target.value })}
                        placeholder="$c$"
                        className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                      />
                    </label>
                    {state.hypothesisTest.tail === 'two-tailed' && (
                      <label className="block">
                        <span className="text-[10px] text-gray-500">c₂ Tick Label</span>
                        <input
                          type="text"
                          value={state.hypothesisTest.criticalLabelUpper}
                          onChange={e =>
                            onSyncHypothesisTest({ criticalLabelUpper: e.target.value })
                          }
                          placeholder="$c_2$"
                          className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                        />
                      </label>
                    )}
                  </div>

                  {/* Live Calculated Stats (Sidebar helper only) */}
                  {htStats && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-2 space-y-1 text-[11px] tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Critical Value(s)</span>
                        <span className="font-mono font-medium text-slate-900">
                          {htStats.critLower !== null && htStats.critUpper !== null
                            ? `${htStats.critLower.toFixed(3)}, ${htStats.critUpper.toFixed(3)}`
                            : (htStats.critUpper ?? htStats.critLower ?? 0).toFixed(4)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Pr(Type I Error) = α</span>
                        <span className="font-mono font-medium text-red-700">
                          {htStats.alpha.toFixed(4)}
                        </span>
                      </div>
                      {state.curves[1].enabled && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Pr(Type II Error) = β</span>
                            <span className="font-mono font-medium text-blue-700">
                              {htStats.beta.toFixed(4)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Power (1 − β)</span>
                            <span className="font-mono font-medium text-emerald-700">
                              {htStats.power.toFixed(4)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 3. Layered Shaded Regions (Methods / Custom / Fine-tune Spesh) */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">Shaded Regions ({state.regions.length})</h3>
                <button
                  onClick={addRegion}
                  className="flex items-center gap-1 px-2 py-1 bg-blue-600 text-white rounded text-[11px] font-medium hover:bg-blue-700"
                >
                  <Plus className="w-3 h-3" /> Add Region
                </button>
              </div>

              {state.regions.length === 0 && (
                <p className="text-[11px] text-gray-500 py-2">
                  No custom regions yet. Click "Add Region" to shade tails, intervals, or inverse normal areas.
                </p>
              )}

              <div className="space-y-2">
                {state.regions.map(region => {
                  const isOpen = expandedRegionIds[region.id] ?? state.regions.length <= 2;
                  const resolved = resolveRegion(region, state.curves);
                  return (
                    <div key={region.id} className="border border-gray-200 rounded-md overflow-hidden">
                      {/* Region Header */}
                      <div className="flex items-center justify-between px-2 py-1.5 bg-gray-50 gap-1">
                        <button
                          type="button"
                          onClick={() => toggleRegionExpanded(region.id)}
                          className="flex items-center gap-1.5 flex-1 text-left min-w-0"
                        >
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                          )}
                          <span
                            className="w-2.5 h-2.5 rounded-xs border border-gray-400 shrink-0"
                            style={{ backgroundColor: state.bwExamMode ? '#334155' : region.color }}
                          />
                          <span className="font-medium text-gray-800 truncate">{region.name}</span>
                        </button>
                        <span className="text-[10px] font-mono text-gray-500 tabular-nums shrink-0">
                          {resolved.exactProb.toFixed(4)}
                        </span>
                        <button
                          onClick={() => updateRegion(region.id, { visible: !region.visible })}
                          className="p-0.5 text-gray-500 hover:text-gray-800"
                          title={region.visible ? 'Hide region' : 'Show region'}
                        >
                          {region.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => removeRegion(region.id)}
                          className="p-0.5 text-gray-400 hover:text-red-600"
                          title="Delete region"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Region Controls */}
                      {isOpen && (
                        <div className="p-2.5 space-y-2.5 bg-white">
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="block">
                              <span className="text-[10px] text-gray-500">Region Type</span>
                              <select
                                value={region.regionType}
                                onChange={e =>
                                  updateRegion(region.id, {
                                    regionType: e.target.value as RegionType
                                  })
                                }
                                className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                              >
                                <option value="left">Left Tail (X &lt; b)</option>
                                <option value="right">Right Tail (X &gt; a)</option>
                                <option value="between">Between [a, b]</option>
                                <option value="symmetric">Symmetric (μ ± d)</option>
                                <option value="two-tailed">Two-Tailed (Outer)</option>
                              </select>
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-gray-500">Bound Input</span>
                              <select
                                value={region.boundMode}
                                onChange={e =>
                                  updateRegion(region.id, {
                                    boundMode: e.target.value as BoundMode
                                  })
                                }
                                className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                              >
                                <option value="x">By x-value</option>
                                <option value="z">By z-score</option>
                                <option value="prob">By Probability</option>
                              </select>
                            </label>
                          </div>

                          {state.curves[1].enabled && (
                            <label className="block">
                              <span className="text-[10px] text-gray-500">Under Curve</span>
                              <select
                                value={region.curveTarget}
                                onChange={e =>
                                  updateRegion(region.id, {
                                    curveTarget: e.target.value as 'c1' | 'c2' | 'overlap'
                                  })
                                }
                                className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                              >
                                <option value="c1">Curve 1 (Primary / H₀)</option>
                                <option value="c2">Curve 2 (Compare / H₁)</option>
                                <option value="overlap">Overlap (min of both)</option>
                              </select>
                            </label>
                          )}

                          {/* Numeric Bounds */}
                          {region.boundMode === 'prob' ? (
                            <label className="block">
                              <span className="text-[10px] text-gray-500">
                                Target Probability (0 &lt; p &lt; 1)
                              </span>
                              <input
                                type="number"
                                step="0.01"
                                min="0.0001"
                                max="0.9999"
                                value={region.prob}
                                onChange={e =>
                                  updateRegion(region.id, {
                                    prob: Math.max(
                                      0.0001,
                                      Math.min(0.9999, parseFloat(e.target.value) || 0.05)
                                    )
                                  })
                                }
                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                              />
                            </label>
                          ) : (
                            <div className="space-y-1.5">
                              {region.regionType === 'two-tailed' && (
                                <label className="flex items-center gap-1.5 text-[11px] text-gray-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={region.symmetricTwoTail}
                                    onChange={e =>
                                      updateRegion(region.id, { symmetricTwoTail: e.target.checked })
                                    }
                                  />
                                  Symmetric around mean
                                </label>
                              )}
                              <div className="grid grid-cols-2 gap-2">
                                {(region.regionType === 'right' ||
                                  region.regionType === 'between' ||
                                  region.regionType === 'symmetric' ||
                                  region.regionType === 'two-tailed') && (
                                  <label className="block">
                                    <span className="text-[10px] text-gray-500">
                                      {region.regionType === 'symmetric' ||
                                      (region.regionType === 'two-tailed' && region.symmetricTwoTail)
                                        ? region.boundMode === 'z'
                                          ? 'Half-width (z)'
                                          : 'Half-width (d)'
                                        : region.boundMode === 'z'
                                        ? 'Lower z (a)'
                                        : 'Lower (a)'}
                                    </span>
                                    <input
                                      type="number"
                                      step="any"
                                      value={region.a}
                                      onChange={e =>
                                        updateRegion(region.id, {
                                          a: parseFloat(e.target.value) || 0
                                        })
                                      }
                                      className="w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                                    />
                                  </label>
                                )}
                                {(region.regionType === 'left' ||
                                  region.regionType === 'between' ||
                                  (region.regionType === 'two-tailed' && !region.symmetricTwoTail)) && (
                                  <label className="block">
                                    <span className="text-[10px] text-gray-500">
                                      {region.boundMode === 'z' ? 'Upper z (b)' : 'Upper (b)'}
                                    </span>
                                    <input
                                      type="number"
                                      step="any"
                                      value={region.b}
                                      onChange={e =>
                                        updateRegion(region.id, {
                                          b: parseFloat(e.target.value) || 0
                                        })
                                      }
                                      className="w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Optional Axis Boundary Custom Tick Labels (e.g. k, a, b, c) */}
                          <div className="grid grid-cols-2 gap-2">
                            {region.regionType !== 'left' && (
                              <label className="block">
                                <span className="text-[10px] text-gray-500">Left/a Tick Override</span>
                                <input
                                  type="text"
                                  value={region.boundLabelA || ''}
                                  onChange={e =>
                                    updateRegion(region.id, { boundLabelA: e.target.value })
                                  }
                                  placeholder="auto (or $k$)"
                                  className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                                />
                              </label>
                            )}
                            {region.regionType !== 'right' && (
                              <label className="block">
                                <span className="text-[10px] text-gray-500">Right/b Tick Override</span>
                                <input
                                  type="text"
                                  value={region.boundLabelB || ''}
                                  onChange={e =>
                                    updateRegion(region.id, { boundLabelB: e.target.value })
                                  }
                                  placeholder="auto (or $b$)"
                                  className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                                />
                              </label>
                            )}
                          </div>

                          {/* Color, Pattern, Opacity */}
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={region.color}
                              onChange={e => updateRegion(region.id, { color: e.target.value })}
                              className="w-6 h-6 border border-gray-200 rounded cursor-pointer shrink-0"
                            />
                            <select
                              value={region.pattern}
                              onChange={e =>
                                updateRegion(region.id, {
                                  pattern: e.target.value as NormalPatternType
                                })
                              }
                              className="flex-1 px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                            >
                              {PATTERN_CHOICES.map(p => (
                                <option key={p.value} value={p.value}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="range"
                              min="0.1"
                              max="0.9"
                              step="0.05"
                              value={region.opacity}
                              onChange={e =>
                                updateRegion(region.id, { opacity: parseFloat(e.target.value) })
                              }
                              className="w-16"
                              title="Fill opacity"
                            />
                          </div>

                          {/* Boundary Line Options */}
                          <div className="flex items-center justify-between gap-2 text-[11px] text-gray-700">
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={region.showBoundaryLines}
                                onChange={e =>
                                  updateRegion(region.id, { showBoundaryLines: e.target.checked })
                                }
                              />
                              Edge lines
                            </label>
                            {region.showBoundaryLines && (
                              <>
                                <select
                                  value={region.boundaryLineStyle}
                                  onChange={e =>
                                    updateRegion(region.id, {
                                      boundaryLineStyle: e.target.value as LineStyleType
                                    })
                                  }
                                  className="px-1 py-0.5 border border-gray-200 rounded text-[11px] bg-white"
                                >
                                  {LINE_STYLE_CHOICES.map(o => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={region.boundaryFullHeight}
                                    onChange={e =>
                                      updateRegion(region.id, {
                                        boundaryFullHeight: e.target.checked
                                      })
                                    }
                                  />
                                  Full ht
                                </label>
                              </>
                            )}
                          </div>

                          {/* Region Label Controls */}
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="block">
                              <span className="text-[10px] text-gray-500">Area Label</span>
                              <select
                                value={region.labelMode}
                                onChange={e =>
                                  updateRegion(region.id, {
                                    labelMode: e.target.value as RegionLabelMode
                                  })
                                }
                                className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                              >
                                <option value="none">None</option>
                                <option value="exact-dec">Exact Decimal</option>
                                <option value="exact-pct">Exact %</option>
                                <option value="empirical-pct">68–95–99.7% Rule</option>
                                <option value="custom">Custom LaTeX</option>
                              </select>
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-gray-500">Placement</span>
                              <select
                                value={region.labelPlacement}
                                onChange={e =>
                                  updateRegion(region.id, {
                                    labelPlacement: e.target.value as 'inside' | 'callout',
                                    labelOffset:
                                      e.target.value === 'callout' &&
                                      region.labelOffset.x === 0 &&
                                      region.labelOffset.y === 0
                                        ? { x: 24, y: -36 }
                                        : region.labelOffset
                                  })
                                }
                                className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                              >
                                <option value="inside">Inside Area</option>
                                <option value="callout">Callout Arrow</option>
                              </select>
                            </label>
                          </div>

                          {region.labelMode === 'custom' && (
                            <input
                              type="text"
                              value={region.customLabel}
                              onChange={e =>
                                updateRegion(region.id, { customLabel: e.target.value })
                              }
                              placeholder="$\alpha$, $\beta$, $0.25$..."
                              className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                            />
                          )}

                          {/* Legend inclusion */}
                          <div className="flex items-center gap-2 pt-0.5">
                            <label className="flex items-center gap-1 cursor-pointer text-[11px] text-gray-700 shrink-0">
                              <input
                                type="checkbox"
                                checked={region.showInLegend}
                                onChange={e =>
                                  updateRegion(region.id, { showInLegend: e.target.checked })
                                }
                              />
                              In legend
                            </label>
                            {region.showInLegend && (
                              <input
                                type="text"
                                value={region.legendLabel}
                                onChange={e =>
                                  updateRegion(region.id, { legendLabel: e.target.value })
                                }
                                placeholder="Legend text (LaTeX)"
                                className="flex-1 px-1.5 py-0.5 border border-gray-200 rounded text-[11px] font-mono"
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ================= TAB 3: AXES, TICKS, LINES & BRACKETS ================= */}
        {activeTab === 'axes' && (
          <>
            <section className="space-y-2.5 pb-3 border-b border-gray-200">
              <h3 className="font-semibold text-gray-800">Horizontal Axis & Ticks</h3>

              <label className="block">
                <span className="text-[11px] text-gray-600">Tick Display Mode</span>
                <select
                  value={state.axis.tickMode}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      axis: { ...prev.axis, tickMode: e.target.value as TickDisplayMode }
                    }))
                  }
                  className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                >
                  <option value="sd-numeric">SD Ticks (Numeric values)</option>
                  <option value="sd-symbolic">SD Ticks (Symbolic μ ± kσ)</option>
                  <option value="sd-z">SD Ticks (z-scores −3 to 3)</option>
                  <option value="sd-blanks">SD Ticks (Worksheet Blank Boxes)</option>
                  <option value="key-only">Key Points Only (Means & Bounds)</option>
                  <option value="none">No Ticks</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-gray-700">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axis.showDualZRow}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axis: { ...prev.axis, showDualZRow: e.target.checked }
                      }))
                    }
                  />
                  Dual z-score row
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axis.showAxisArrows}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axis: { ...prev.axis, showAxisArrows: e.target.checked }
                      }))
                    }
                  />
                  Axis arrows
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axis.showMeanTicks}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axis: { ...prev.axis, showMeanTicks: e.target.checked }
                      }))
                    }
                  />
                  Mean tick(s)
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.axis.showBoundaryTicks}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axis: { ...prev.axis, showBoundaryTicks: e.target.checked }
                      }))
                    }
                  />
                  Region edge ticks
                </label>
              </div>

              {/* Axis label + quick symbol presets */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                    <input
                      type="checkbox"
                      checked={state.axis.showXAxisLabel}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          axis: { ...prev.axis, showXAxisLabel: e.target.checked }
                        }))
                      }
                    />
                    X-Axis Label
                  </label>
                  <div className="flex gap-1">
                    {['$x$', '$z$', '$\\bar{x}$', '$\\hat{p}$'].map(sym => (
                      <button
                        key={sym}
                        onClick={() =>
                          updateState(prev => ({
                            ...prev,
                            axis: { ...prev.axis, xAxisLabel: sym, showXAxisLabel: true }
                          }))
                        }
                        className="px-1.5 py-0.5 text-[10px] border border-gray-200 rounded hover:bg-gray-50 font-mono"
                      >
                        {sym === '$x$' ? 'x' : sym === '$z$' ? 'z' : sym === '$\\bar{x}$' ? 'x̄' : 'p̂'}
                      </button>
                    ))}
                  </div>
                </div>
                {state.axis.showXAxisLabel && (
                  <input
                    type="text"
                    value={state.axis.xAxisLabel}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axis: { ...prev.axis, xAxisLabel: e.target.value }
                      }))
                    }
                    className="w-full px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                  />
                )}
              </div>

              <label className="flex items-center justify-between text-[11px] text-gray-700">
                <span>Tick Decimals (−1 = auto)</span>
                <input
                  type="number"
                  min="-1"
                  max="4"
                  value={state.axis.tickDecimals}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      axis: { ...prev.axis, tickDecimals: parseInt(e.target.value, 10) }
                    }))
                  }
                  className="w-16 px-2 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                />
              </label>

              {Object.keys(state.axis.tickOverrides).length > 0 && (
                <button
                  onClick={() =>
                    updateState(prev => ({
                      ...prev,
                      axis: { ...prev.axis, tickOverrides: {} }
                    }))
                  }
                  className="flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
                >
                  <RotateCcw className="w-3 h-3" /> Reset custom tick overrides
                </button>
              )}
            </section>

            {/* Optional Vertical Density Axis */}
            <section className="space-y-2 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-800">Vertical Density Axis</span>
                <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={state.axis.showYAxis}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        axis: { ...prev.axis, showYAxis: e.target.checked }
                      }))
                    }
                  />
                  Show
                </label>
              </div>
              {state.axis.showYAxis && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={state.axis.yAxisPosition}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          axis: { ...prev.axis, yAxisPosition: e.target.value as 'zero' | 'left' }
                        }))
                      }
                      className="px-2 py-1 border border-gray-200 rounded text-xs bg-white"
                    >
                      <option value="zero">At x = 0</option>
                      <option value="left">Left Edge</option>
                    </select>
                    <input
                      type="text"
                      value={state.axis.yAxisLabel}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          axis: { ...prev.axis, yAxisLabel: e.target.value }
                        }))
                      }
                      placeholder="$f(x)$"
                      className="px-2 py-1 border border-gray-200 rounded text-xs font-mono"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-gray-700">
                    <input
                      type="checkbox"
                      checked={state.axis.showYAxisTicks}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          axis: { ...prev.axis, showYAxisTicks: e.target.checked }
                        }))
                      }
                    />
                    Show density tick values
                  </label>
                </div>
              )}
            </section>

            {/* Custom Vertical Reference Lines */}
            <section className="space-y-2 pb-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">Reference Lines</h3>
                <button
                  onClick={addVerticalLine}
                  className="flex items-center gap-1 px-2 py-0.5 bg-gray-100 hover:bg-gray-200 rounded text-[11px] text-gray-800"
                >
                  <Plus className="w-3 h-3" /> Add Line
                </button>
              </div>
              {state.verticalLines.map(vl => (
                <div key={vl.id} className="p-2 border border-gray-200 rounded space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={vl.x}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          verticalLines: prev.verticalLines.map(item =>
                            item.id === vl.id ? { ...item, x: parseFloat(e.target.value) || 0 } : item
                          )
                        }))
                      }
                      className="w-16 px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                      title="x position"
                    />
                    <input
                      type="text"
                      value={vl.tickLabel}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          verticalLines: prev.verticalLines.map(item =>
                            item.id === vl.id ? { ...item, tickLabel: e.target.value } : item
                          )
                        }))
                      }
                      placeholder="Axis label"
                      className="flex-1 px-1.5 py-0.5 border border-gray-200 rounded text-xs font-mono"
                    />
                    <button
                      onClick={() =>
                        updateState(prev => ({
                          ...prev,
                          verticalLines: prev.verticalLines.filter(item => item.id !== vl.id)
                        }))
                      }
                      className="text-gray-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                    <input
                      type="text"
                      value={vl.topLabel}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          verticalLines: prev.verticalLines.map(item =>
                            item.id === vl.id ? { ...item, topLabel: e.target.value } : item
                          )
                        }))
                      }
                      placeholder="Top label (optional)"
                      className="flex-1 px-1.5 py-0.5 border border-gray-200 rounded text-xs font-mono"
                    />
                    <label className="flex items-center gap-1 cursor-pointer text-gray-700 shrink-0">
                      <input
                        type="checkbox"
                        checked={vl.fullHeight}
                        onChange={e =>
                          updateState(prev => ({
                            ...prev,
                            verticalLines: prev.verticalLines.map(item =>
                              item.id === vl.id ? { ...item, fullHeight: e.target.checked } : item
                            )
                          }))
                        }
                      />
                      Full ht
                    </label>
                  </div>
                </div>
              ))}
            </section>

            {/* Custom Interval Brackets */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-800">Interval Brackets</h3>
                <button
                  onClick={addBracket}
                  className="flex items-center gap-1 px-2 py-0.5 bg-gray-100 hover:bg-gray-200 rounded text-[11px] text-gray-800"
                >
                  <Plus className="w-3 h-3" /> Add Bracket
                </button>
              </div>
              {state.brackets.map(br => (
                <div key={br.id} className="p-2 border border-gray-200 rounded space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={br.label}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          brackets: prev.brackets.map(b =>
                            b.id === br.id ? { ...b, label: e.target.value } : b
                          )
                        }))
                      }
                      placeholder="Bracket label"
                      className="flex-1 px-1.5 py-0.5 border border-gray-200 rounded text-xs"
                    />
                    <button
                      onClick={() =>
                        updateState(prev => ({
                          ...prev,
                          brackets: prev.brackets.filter(b => b.id !== br.id)
                        }))
                      }
                      className="text-gray-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <input
                      type="number"
                      step="any"
                      value={br.a}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          brackets: prev.brackets.map(b =>
                            b.id === br.id ? { ...b, a: parseFloat(e.target.value) || 0 } : b
                          )
                        }))
                      }
                      className="px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                      title="Start x"
                    />
                    <input
                      type="number"
                      step="any"
                      value={br.b}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          brackets: prev.brackets.map(b =>
                            b.id === br.id ? { ...b, b: parseFloat(e.target.value) || 0 } : b
                          )
                        }))
                      }
                      className="px-1.5 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                      title="End x"
                    />
                    <select
                      value={br.position}
                      onChange={e =>
                        updateState(prev => ({
                          ...prev,
                          brackets: prev.brackets.map(b =>
                            b.id === br.id
                              ? { ...b, position: e.target.value as 'above' | 'below' }
                              : b
                          )
                        }))
                      }
                      className="px-1 py-0.5 border border-gray-200 rounded text-xs bg-white"
                    >
                      <option value="above">Above</option>
                      <option value="below">Below</option>
                    </select>
                  </div>
                </div>
              ))}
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
                Renders all curves, hatches, and brackets in crisp photocopy-safe grayscale.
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
                    min="6"
                    max="30"
                    step="0.5"
                    value={state.dimCm.width}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        dimCm: { ...prev.dimCm, width: Math.max(6, parseFloat(e.target.value) || 15) }
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-gray-600">Height (cm)</span>
                  <input
                    type="number"
                    min="4"
                    max="22"
                    step="0.5"
                    value={state.dimCm.height}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        dimCm: { ...prev.dimCm, height: Math.max(4, parseFloat(e.target.value) || 8.5) }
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
                  max="20"
                  step="0.5"
                  value={state.fontSizePt}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      fontSizePt: Math.max(7, parseFloat(e.target.value) || 11)
                    }))
                  }
                  className="w-16 px-2 py-0.5 border border-gray-200 rounded text-xs tabular-nums"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-gray-600">Hatch Spacing</span>
                  <input
                    type="number"
                    min="4"
                    max="18"
                    step="1"
                    value={state.patternSpacing}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        patternSpacing: Math.max(4, parseFloat(e.target.value) || 7)
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-gray-600">Hatch Weight</span>
                  <input
                    type="number"
                    min="0.5"
                    max="3"
                    step="0.1"
                    value={state.patternStrokeWidth}
                    onChange={e =>
                      updateState(prev => ({
                        ...prev,
                        patternStrokeWidth: Math.max(0.5, parseFloat(e.target.value) || 1.1)
                      }))
                    }
                    className="mt-0.5 w-full px-2 py-1 border border-gray-200 rounded text-xs tabular-nums"
                  />
                </label>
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
                Show Chart Title
              </label>
              {state.showTitle && (
                <input
                  type="text"
                  value={state.title}
                  onChange={e => updateState(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Normal Distribution (supports $LaTeX$)"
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
                  Show Legend Box
                </label>
                {state.showLegend && (
                  <button
                    onClick={() =>
                      updateState(prev => ({ ...prev, legendPos: { x: 14, y: 12 } }))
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
