import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  EyeOff,
  Edit3,
  Trash2,
  RotateCcw,
  Type,
  Compass,
  Square,
  Triangle,
  Sliders
} from 'lucide-react';
import { CM_TO_PX } from '../constants';
import { GraphToolbar } from '../components/GraphToolbar';
import { GraphContextMenu, ContextMenuItem } from '../components/GraphContextMenu';
import { useGraphInteraction } from '../hooks/useGraphInteraction';
import { useDragSystem } from '../hooks/useDragSystem';
import { useHistory } from '../hooks/useHistory';
import {
  UnitCircleState,
  UnitCircleContextMenuState
} from '../utils/unitCircleTypes';
import {
  DEFAULT_UNIT_CIRCLE_STATE,
  UNIT_CIRCLE_PRESETS,
  makeBaseAngle
} from '../utils/unitCirclePresets';
import { STANDARD_ANGLES, radToDeg } from '../utils/unitCircleMath';
import { UnitCircleCanvas } from '../components/unit-circle/UnitCircleCanvas';
import { UnitCircleSidebar } from '../components/unit-circle/UnitCircleSidebar';

const UnitCircle: React.FC = () => {
  const [state, setState] = useState<UnitCircleState>(DEFAULT_UNIT_CIRCLE_STATE);
  const [activeTab, setActiveTab] = useState<'angles' | 'circle' | 'quadrants' | 'style'>('angles');
  const [contextMenu, setContextMenu] = useState<UnitCircleContextMenuState | null>(null);
  const [labelEditModal, setLabelEditModal] = useState<{
    stdIndex: number;
    field: 'coordLabel' | 'angleLabel';
    value: string;
  } | null>(null);

  // Active drag state for dragging a spotlight ray terminal dot around the circle
  const rayDragRef = useRef<{
    angleId: string;
    cx: number;
    cy: number;
    baseTurnsDeg: number;
    isNegative: boolean;
  } | null>(null);

  const {
    forceSnapshot,
    undo,
    redo,
    canUndo,
    canRedo,
    exportToFile,
    importFromFile
  } = useHistory<UnitCircleState>({
    appId: 'UnitCircle',
    version: 1,
    currentState: state,
    onRestore: restored => {
      setState({
        ...DEFAULT_UNIT_CIRCLE_STATE,
        ...restored
      });
    }
  });

  const updateState = useCallback((updater: (prev: UnitCircleState) => UnitCircleState) => {
    setState(prev => updater(prev));
  }, []);

  const widthPixels = Math.round(state.dimCm.width * CM_TO_PX);
  const heightPixels = Math.round(state.dimCm.height * CM_TO_PX);

  const {
    previewScale,
    setPreviewScale,
    exportDpi,
    setExportDpi,
    cropMode,
    setCropMode,
    selectionBox,
    customViewBox,
    containerRef,
    handleAutoCrop,
    handleResetView,
    handleZoomOutCanvas,
    handleFitToScreen,
    handleExportPNG,
    handleExportSVG,
    handleCopy,
    isCopied,
    handleCropMouseDown,
    handleCropMouseMove,
    handleCropMouseUp
  } = useGraphInteraction(
    'unit-circle-svg',
    widthPixels,
    heightPixels,
    state.dimCm.width,
    false,
    false,
    18
  );

  const { onMouseDown, onMouseMove, onMouseUp } = useDragSystem(previewScale);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const found = UNIT_CIRCLE_PRESETS.find(p => p.id === presetId);
      if (!found) return;
      forceSnapshot();
      setState(found.build());
    },
    [forceSnapshot]
  );

  const handleToggleBwExamMode = useCallback(
    (enabled: boolean) => {
      forceSnapshot();
      setState(prev => ({ ...prev, bwExamMode: enabled }));
    },
    [forceSnapshot]
  );

  const handleResetDefault = useCallback(() => {
    forceSnapshot();
    setState(DEFAULT_UNIT_CIRCLE_STATE);
  }, [forceSnapshot]);

  const handleClearCanvas = useCallback(() => {
    forceSnapshot();
    setState(prev => ({
      ...prev,
      angles: [],
      guides: [],
      standardPoints: {
        ...prev.standardPoints,
        enabled: false
      },
      quadrants: {
        ...prev.quadrants,
        enabled: false
      }
    }));
  }, [forceSnapshot]);

  // Interactive drag of terminal point around the unit circle
  const handleDragAnglePoint = useCallback(
    (angleId: string, cx: number, cy: number, e: React.MouseEvent) => {
      if (cropMode) return;
      e.preventDefault();
      e.stopPropagation();
      const target = state.angles.find(a => a.id === angleId);
      if (!target) return;

      const isNegative = target.deg < 0;
      const fullTurns = Math.trunc(target.deg / 360);
      rayDragRef.current = {
        angleId,
        cx,
        cy,
        baseTurnsDeg: fullTurns * 360,
        isNegative
      };
      document.body.style.userSelect = 'none';
    },
    [cropMode, state.angles]
  );

  const handleRayDragMove = useCallback((e: React.MouseEvent) => {
    const active = rayDragRef.current;
    if (!active) return false;
    const svg = document.getElementById('unit-circle-svg') as unknown as SVGSVGElement | null;
    if (!svg) return false;
    const ctm = svg.getScreenCTM();
    if (!ctm) return false;

    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const svgPt = pt.matrixTransform(ctm.inverse());

    const dx = svgPt.x - active.cx;
    const dy = active.cy - svgPt.y; // math +y is upward
    let deg = radToDeg(Math.atan2(dy, dx));
    if (deg < 0) deg += 360;

    // Snap to 15-deg increments (gives all 30/45/60/90 standard angles), or 1-deg with Shift
    const snap = e.shiftKey ? 1 : 15;
    let snapped = Math.round(deg / snap) * snap;
    if (snapped >= 360) snapped = 0;

    let finalDeg: number;
    if (active.isNegative) {
      const negRem = snapped === 0 ? 0 : snapped - 360;
      finalDeg = active.baseTurnsDeg + negRem;
    } else {
      finalDeg = active.baseTurnsDeg + snapped;
    }

    setState(prev => ({
      ...prev,
      angles: prev.angles.map(a => (a.id === active.angleId ? { ...a, deg: finalDeg } : a))
    }));
    return true;
  }, []);

  const handleRayDragUp = useCallback(() => {
    if (rayDragRef.current) {
      rayDragRef.current = null;
      document.body.style.userSelect = '';
      forceSnapshot();
    }
  }, [forceSnapshot]);

  // Drag handlers for labels & legend
  const handleDragAngleLabel = useCallback(
    (angleId: string, which: 'point' | 'arc', e: React.MouseEvent) => {
      if (cropMode) return;
      const target = state.angles.find(a => a.id === angleId);
      if (!target) return;
      const initial = which === 'point' ? target.pointLabelOffset : target.arcLabelOffset;
      onMouseDown(
        e,
        { x: initial.x, y: initial.y },
        (dx, dy, init) => {
          setState(prev => ({
            ...prev,
            angles: prev.angles.map(a => {
              if (a.id !== angleId) return a;
              const nextOff = { x: init.x + dx, y: init.y + dy };
              return which === 'point'
                ? { ...a, pointLabelOffset: nextOff }
                : { ...a, arcLabelOffset: nextOff };
            })
          }));
        },
        () => forceSnapshot(),
        `uc-angle-${which}`
      );
    },
    [cropMode, state.angles, onMouseDown, forceSnapshot]
  );

  const handleDragStdLabel = useCallback(
    (stdIndex: number, which: 'coord' | 'angle', e: React.MouseEvent) => {
      if (cropMode) return;
      const ov = state.standardPoints.overrides[stdIndex];
      const initial =
        which === 'coord'
          ? ov?.coordOffset ?? { x: 0, y: 0 }
          : ov?.angleOffset ?? { x: 0, y: 0 };
      onMouseDown(
        e,
        { x: initial.x, y: initial.y },
        (dx, dy, init) => {
          setState(prev => {
            const cur = prev.standardPoints.overrides[stdIndex] ?? {};
            const nextOff = { x: init.x + dx, y: init.y + dy };
            return {
              ...prev,
              standardPoints: {
                ...prev.standardPoints,
                overrides: {
                  ...prev.standardPoints.overrides,
                  [stdIndex]:
                    which === 'coord'
                      ? { ...cur, coordOffset: nextOff }
                      : { ...cur, angleOffset: nextOff }
                }
              }
            };
          });
        },
        () => forceSnapshot(),
        `uc-std-${which}`
      );
    },
    [cropMode, state.standardPoints.overrides, onMouseDown, forceSnapshot]
  );

  const handleDragLegend = useCallback(
    (e: React.MouseEvent) => {
      if (cropMode) return;
      onMouseDown(
        e,
        { x: state.legendPos.x, y: state.legendPos.y },
        (dx, dy, init) => {
          setState(prev => ({
            ...prev,
            legendPos: { x: init.x + dx, y: init.y + dy }
          }));
        },
        () => forceSnapshot(),
        'uc-legend'
      );
    },
    [cropMode, state.legendPos, onMouseDown, forceSnapshot]
  );

  const openContextMenu = useCallback(
    (
      e: React.MouseEvent,
      targetType: UnitCircleContextMenuState['targetType'],
      opts?: { stdIndex?: number; angleId?: string; guideId?: string }
    ) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        targetType,
        stdIndex: opts?.stdIndex,
        angleId: opts?.angleId,
        guideId: opts?.guideId
      });
    },
    []
  );

  const contextMenuItems = useMemo((): {
    title: string;
    subtitle?: string;
    items: ContextMenuItem[];
  } | null => {
    if (!contextMenu) return null;

    if (contextMenu.targetType === 'std-point' && contextMenu.stdIndex !== undefined) {
      const idx = contextMenu.stdIndex;
      const info = STANDARD_ANGLES[idx];
      const ov = state.standardPoints.overrides[idx] ?? {};
      return {
        title: `Standard Point (${info.deg}°)`,
        subtitle: 'Unit Circle Reference',
        items: [
          {
            label: ov.coordBlank ? 'Restore Exact Coordinate' : 'Blank Out Coordinate (Exam Box)',
            icon: <Square className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                standardPoints: {
                  ...prev.standardPoints,
                  overrides: {
                    ...prev.standardPoints.overrides,
                    [idx]: { ...ov, coordBlank: !ov.coordBlank }
                  }
                }
              }));
            }
          },
          {
            label: ov.angleBlank ? 'Restore Angle Marker' : 'Blank Out Angle Marker (Exam Box)',
            icon: <Square className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                standardPoints: {
                  ...prev.standardPoints,
                  overrides: {
                    ...prev.standardPoints.overrides,
                    [idx]: { ...ov, angleBlank: !ov.angleBlank }
                  }
                }
              }));
            }
          },
          {
            label: 'Custom Coordinate Label...',
            icon: <Type className="w-3.5 h-3.5" />,
            onClick: () =>
              setLabelEditModal({
                stdIndex: idx,
                field: 'coordLabel',
                value: ov.coordLabel ?? ''
              })
          },
          {
            label: 'Add Spotlight Ray & Triangle Here',
            icon: <Triangle className="w-3.5 h-3.5" />,
            dividerBefore: true,
            onClick: () => {
              forceSnapshot();
              const created = makeBaseAngle({
                id: `ang-${Date.now()}`,
                name: `${info.deg}° Spotlight`,
                deg: info.deg
              });
              updateState(prev => ({ ...prev, angles: [...prev.angles, created] }));
              setActiveTab('angles');
            }
          },
          {
            label: 'Reset This Point',
            icon: <RotateCcw className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => {
                const next = { ...prev.standardPoints.overrides };
                delete next[idx];
                return {
                  ...prev,
                  standardPoints: { ...prev.standardPoints, overrides: next }
                };
              });
            }
          },
          {
            label: 'Hide This Point',
            icon: <EyeOff className="w-3.5 h-3.5" />,
            danger: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => {
                const nextActive = [...prev.standardPoints.activeIndices];
                nextActive[idx] = false;
                return {
                  ...prev,
                  standardPoints: { ...prev.standardPoints, activeIndices: nextActive }
                };
              });
            }
          }
        ]
      };
    }

    if (contextMenu.targetType === 'angle' && contextMenu.angleId) {
      const ang = state.angles.find(a => a.id === contextMenu.angleId);
      if (!ang) return null;
      return {
        title: ang.name,
        subtitle: `${ang.deg}°`,
        items: [
          {
            label: 'Edit in Angles Tab',
            icon: <Edit3 className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => setActiveTab('angles')
          },
          {
            label: ang.showRefTriangle ? 'Hide Reference Triangle' : 'Show Reference Triangle',
            icon: <Triangle className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                angles: prev.angles.map(a =>
                  a.id === ang.id ? { ...a, showRefTriangle: !a.showRefTriangle } : a
                )
              }));
            }
          },
          {
            label: ang.showTanProjection ? 'Hide tan θ Projection' : 'Show tan θ Projection (x = 1)',
            icon: <Compass className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                angles: prev.angles.map(a =>
                  a.id === ang.id ? { ...a, showTanProjection: !a.showTanProjection } : a
                )
              }));
            }
          },
          {
            label: 'Reset Label Offsets',
            icon: <RotateCcw className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                angles: prev.angles.map(a =>
                  a.id === ang.id
                    ? {
                        ...a,
                        pointLabelOffset: { x: 0, y: 0 },
                        arcLabelOffset: { x: 0, y: 0 }
                      }
                    : a
                )
              }));
            }
          },
          {
            label: 'Delete Angle',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            dividerBefore: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                angles: prev.angles.filter(a => a.id !== ang.id)
              }));
            }
          }
        ]
      };
    }

    if (contextMenu.targetType === 'quadrant') {
      return {
        title: 'Quadrant Labels',
        items: [
          {
            label: 'Customize ASTC / CAST',
            icon: <Sliders className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => setActiveTab('quadrants')
          },
          {
            label:
              state.quadrants.placement === 'inside'
                ? 'Move Labels to Outer Corners'
                : 'Move Labels Inside Circle',
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                quadrants: {
                  ...prev.quadrants,
                  placement: prev.quadrants.placement === 'inside' ? 'corners' : 'inside'
                }
              }));
            }
          },
          {
            label: 'Hide Quadrant Labels',
            icon: <EyeOff className="w-3.5 h-3.5" />,
            danger: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                quadrants: { ...prev.quadrants, enabled: false }
              }));
            }
          }
        ]
      };
    }

    if (contextMenu.targetType === 'guide' && contextMenu.guideId) {
      const gId = contextMenu.guideId;
      return {
        title: 'Trig Guide Line',
        items: [
          {
            label: 'Edit in Angles Tab',
            icon: <Edit3 className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => setActiveTab('angles')
          },
          {
            label: 'Delete Guide Line',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                guides: prev.guides.filter(g => g.id !== gId)
              }));
            }
          }
        ]
      };
    }

    if (contextMenu.targetType === 'legend') {
      return {
        title: 'Legend',
        items: [
          {
            label: 'Reset Position',
            icon: <RotateCcw className="w-3.5 h-3.5" />,
            onClick: () => updateState(prev => ({ ...prev, legendPos: { x: 14, y: 14 } }))
          },
          {
            label: 'Hide Legend',
            icon: <EyeOff className="w-3.5 h-3.5" />,
            danger: true,
            onClick: () => updateState(prev => ({ ...prev, showLegend: false }))
          }
        ]
      };
    }

    return {
      title: 'Unit Circle',
      items: [
        {
          label: 'Auto-Crop Canvas',
          onClick: handleAutoCrop
        },
        {
          label: state.bwExamMode ? 'Switch to Color Mode' : 'Switch to B&W Exam Print',
          onClick: () => handleToggleBwExamMode(!state.bwExamMode)
        },
        {
          label: 'Add Spotlight Angle',
          onClick: () => {
            forceSnapshot();
            updateState(prev => ({
              ...prev,
              angles: [...prev.angles, makeBaseAngle({ id: `ang-${Date.now()}` })]
            }));
            setActiveTab('angles');
          }
        }
      ]
    };
  }, [contextMenu, state, forceSnapshot, updateState, handleAutoCrop, handleToggleBwExamMode]);

  return (
    <div
      className="flex h-full w-full overflow-hidden bg-gray-100"
      onMouseMove={e => {
        if (handleCropMouseMove(e)) return;
        if (handleRayDragMove(e)) return;
        onMouseMove(e);
      }}
      onMouseUp={() => {
        handleCropMouseUp();
        handleRayDragUp();
        onMouseUp();
      }}
    >
      {/* Left Configuration Sidebar */}
      <UnitCircleSidebar
        state={state}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        updateState={updateState}
        forceSnapshot={forceSnapshot}
        onApplyPreset={handleApplyPreset}
        onToggleBwExamMode={handleToggleBwExamMode}
      />

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Toolbar */}
        <header className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 flex items-baseline gap-2">
            <h2 className="text-sm font-bold text-gray-800 truncate">
              Unit Circle &amp; Exact Trigonometry
            </h2>
            <span className="text-xs text-amber-700 whitespace-nowrap shrink-0">· Draft / Testing</span>
          </div>

          <GraphToolbar
            previewScale={previewScale}
            setPreviewScale={setPreviewScale}
            cropMode={cropMode}
            setCropMode={setCropMode}
            onResetView={handleResetView}
            onZoomOutCanvas={handleZoomOutCanvas}
            onAutoCrop={handleAutoCrop}
            onFitToScreen={handleFitToScreen}
            onExportPNG={handleExportPNG}
            onExportSVG={handleExportSVG}
            onCopy={handleCopy}
            isCopied={isCopied}
            exportDpi={exportDpi}
            onDpiChange={setExportDpi}
            onUndo={undo}
            onRedo={redo}
            canUndo={canUndo}
            canRedo={canRedo}
            onExportState={() => exportToFile('unit-circle')}
            onImportState={importFromFile}
            onClearAll={handleClearCanvas}
            onResetDefaultSettings={handleResetDefault}
          />
        </header>

        {/* Interactive Canvas Stage */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto flex items-center justify-center p-8 bg-slate-100/80"
        >
          <UnitCircleCanvas
            state={state}
            widthPixels={widthPixels}
            heightPixels={heightPixels}
            previewScale={previewScale}
            cropMode={cropMode}
            selectionBox={selectionBox}
            customViewBox={customViewBox}
            handleSvgMouseDown={e => {
              if (cropMode) {
                handleCropMouseDown(e);
              }
            }}
            handleSvgContextMenu={e => openContextMenu(e, 'canvas')}
            openContextMenu={openContextMenu}
            onDragAnglePoint={handleDragAnglePoint}
            onDragAngleLabel={handleDragAngleLabel}
            onDragStdLabel={handleDragStdLabel}
            onDragLegend={handleDragLegend}
          />
        </div>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && contextMenuItems && (
        <GraphContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={contextMenuItems.title}
          subtitle={contextMenuItems.subtitle}
          items={contextMenuItems.items}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* Inline Custom Label Dialog (no browser prompt) */}
      {labelEditModal && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setLabelEditModal(null)}
        >
          <div
            className="bg-white rounded-lg shadow-xl border border-gray-200 p-4 w-80 space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-gray-900">
              Custom Label ({STANDARD_ANGLES[labelEditModal.stdIndex].deg}°)
            </h3>
            <p className="text-xs text-gray-500">
              Supports LaTeX inside dollar signs, e.g.{' '}
              <span className="font-mono">$P(a, b)$</span> or{' '}
              <span className="font-mono">$(\box, \frac&#123;1&#125;&#123;2&#125;)$</span>. Leave
              empty to restore automatic exact label.
            </p>
            <input
              type="text"
              autoFocus
              value={labelEditModal.value}
              onChange={e =>
                setLabelEditModal({ ...labelEditModal, value: e.target.value })
              }
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  forceSnapshot();
                  updateState(prev => {
                    const cur = prev.standardPoints.overrides[labelEditModal.stdIndex] ?? {};
                    const nextOv = { ...cur, coordBlank: false };
                    if (labelEditModal.value.trim()) {
                      nextOv[labelEditModal.field] = labelEditModal.value;
                    } else {
                      delete nextOv[labelEditModal.field];
                    }
                    return {
                      ...prev,
                      standardPoints: {
                        ...prev.standardPoints,
                        overrides: {
                          ...prev.standardPoints.overrides,
                          [labelEditModal.stdIndex]: nextOv
                        }
                      }
                    };
                  });
                  setLabelEditModal(null);
                } else if (e.key === 'Escape') {
                  setLabelEditModal(null);
                }
              }}
              placeholder="$P(a, b)$"
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-xs font-mono focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setLabelEditModal(null)}
                className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  forceSnapshot();
                  updateState(prev => {
                    const cur = prev.standardPoints.overrides[labelEditModal.stdIndex] ?? {};
                    const nextOv = { ...cur, coordBlank: false };
                    if (labelEditModal.value.trim()) {
                      nextOv[labelEditModal.field] = labelEditModal.value;
                    } else {
                      delete nextOv[labelEditModal.field];
                    }
                    return {
                      ...prev,
                      standardPoints: {
                        ...prev.standardPoints,
                        overrides: {
                          ...prev.standardPoints.overrides,
                          [labelEditModal.stdIndex]: nextOv
                        }
                      }
                    };
                  });
                  setLabelEditModal(null);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Save Label
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UnitCircle;
