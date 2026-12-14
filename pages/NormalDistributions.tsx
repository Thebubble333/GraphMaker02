import React, { useState, useCallback, useMemo } from 'react';
import { EyeOff, Edit3, Trash2, Layers, RotateCcw, ArrowUpRight, Type } from 'lucide-react';
import { CM_TO_PX } from '../constants';
import { GraphToolbar } from '../components/GraphToolbar';
import { GraphContextMenu, ContextMenuItem } from '../components/GraphContextMenu';
import { useGraphInteraction } from '../hooks/useGraphInteraction';
import { useDragSystem } from '../hooks/useDragSystem';
import { useHistory } from '../hooks/useHistory';
import { NormalState, CurveDef, NormalContextMenuState } from '../utils/normalTypes';
import {
  DEFAULT_NORMAL_STATE,
  NORMAL_PRESETS,
  buildHypothesisTestRegions
} from '../utils/normalPresets';
import { NormalCanvas } from '../components/normal/NormalCanvas';
import { NormalSidebar } from '../components/normal/NormalSidebar';

const NormalDistributions: React.FC = () => {
  const [state, setState] = useState<NormalState>(DEFAULT_NORMAL_STATE);
  const [activeTab, setActiveTab] = useState<'curves' | 'shading' | 'axes' | 'style'>('curves');
  const [contextMenu, setContextMenu] = useState<NormalContextMenuState | null>(null);
  const [tickEditModal, setTickEditModal] = useState<{ tickKey: string; value: string } | null>(null);

  const {
    forceSnapshot,
    undo,
    redo,
    canUndo,
    canRedo,
    exportToFile,
    importFromFile
  } = useHistory<NormalState>({
    appId: 'NormalDistributions',
    version: 1,
    currentState: state,
    onRestore: restored => {
      setState({
        ...DEFAULT_NORMAL_STATE,
        ...restored
      });
    }
  });

  const updateState = useCallback((updater: (prev: NormalState) => NormalState) => {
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
  } = useGraphInteraction('normal-svg', widthPixels, heightPixels, state.dimCm.width, false, false, 16);

  const { onMouseDown, onMouseMove, onMouseUp } = useDragSystem(previewScale);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const found = NORMAL_PRESETS.find(p => p.id === presetId);
      if (!found) return;
      forceSnapshot();
      setState(found.build());
    },
    [forceSnapshot]
  );

  const handleSyncHypothesisTest = useCallback(
    (
      nextHtPatch?: Partial<NormalState['hypothesisTest']>,
      nextCurves?: [CurveDef, CurveDef],
      nextBw?: boolean
    ) => {
      forceSnapshot();
      setState(prev => {
        const curves = nextCurves ?? prev.curves;
        const ht = { ...prev.hypothesisTest, ...(nextHtPatch ?? {}) };
        const bw = nextBw !== undefined ? nextBw : prev.bwExamMode;
        const built = buildHypothesisTestRegions(curves[0], curves[1], ht, bw);
        return {
          ...prev,
          curves,
          hypothesisTest: ht,
          bwExamMode: bw,
          regions: built.regions,
          brackets: built.brackets,
          showLegend: ht.active ? true : prev.showLegend
        };
      });
    },
    [forceSnapshot]
  );

  const handleToggleBwExamMode = useCallback(
    (enabled: boolean) => {
      forceSnapshot();
      setState(prev => {
        if (prev.hypothesisTest.active) {
          const built = buildHypothesisTestRegions(
            prev.curves[0],
            prev.curves[1],
            prev.hypothesisTest,
            enabled
          );
          return {
            ...prev,
            bwExamMode: enabled,
            regions: built.regions,
            brackets: built.brackets
          };
        }
        return { ...prev, bwExamMode: enabled };
      });
    },
    [forceSnapshot]
  );

  const handleResetDefault = useCallback(() => {
    forceSnapshot();
    setState(DEFAULT_NORMAL_STATE);
  }, [forceSnapshot]);

  const handleClearRegions = useCallback(() => {
    forceSnapshot();
    setState(prev => ({
      ...prev,
      regions: [],
      brackets: [],
      verticalLines: [],
      empirical: {
        ...prev.empirical,
        enabled: false,
        selectedBands: [false, false, false, false, false, false, false, false]
      },
      hypothesisTest: { ...prev.hypothesisTest, active: false }
    }));
  }, [forceSnapshot]);

  // Drag handlers for canvas labels & legend
  const handleDragRegionLabel = useCallback(
    (regionId: string, which: 'main' | 'right', e: React.MouseEvent) => {
      if (cropMode) return;
      const target = state.regions.find(r => r.id === regionId);
      if (!target) return;
      const initial =
        which === 'right'
          ? target.labelOffsetRight ?? { x: -target.labelOffset.x, y: target.labelOffset.y }
          : target.labelOffset;

      onMouseDown(
        e,
        { x: initial.x, y: initial.y },
        (dx, dy, init) => {
          setState(prev => ({
            ...prev,
            regions: prev.regions.map(r => {
              if (r.id !== regionId) return r;
              const nextOffset = { x: init.x + dx, y: init.y + dy };
              return which === 'right'
                ? { ...r, labelOffsetRight: nextOffset }
                : { ...r, labelOffset: nextOffset };
            })
          }));
        },
        () => forceSnapshot(),
        'region-label'
      );
    },
    [cropMode, state.regions, onMouseDown, forceSnapshot]
  );

  const handleDragCurveLabel = useCallback(
    (curveId: 'c1' | 'c2', e: React.MouseEvent) => {
      if (cropMode) return;
      const idx = curveId === 'c1' ? 0 : 1;
      const initial = state.curves[idx].labelOffset;
      onMouseDown(
        e,
        { x: initial.x, y: initial.y },
        (dx, dy, init) => {
          setState(prev => {
            const nextCurves: [CurveDef, CurveDef] = [...prev.curves] as [CurveDef, CurveDef];
            nextCurves[idx] = {
              ...nextCurves[idx],
              labelOffset: { x: init.x + dx, y: init.y + dy }
            };
            return { ...prev, curves: nextCurves };
          });
        },
        () => forceSnapshot(),
        'curve-label'
      );
    },
    [cropMode, state.curves, onMouseDown, forceSnapshot]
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
        'legend'
      );
    },
    [cropMode, state.legendPos, onMouseDown, forceSnapshot]
  );

  const openContextMenu = useCallback(
    (
      e: React.MouseEvent,
      targetType: NormalContextMenuState['targetType'],
      opts?: { targetId?: string; tickKey?: string }
    ) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        targetType,
        targetId: opts?.targetId,
        tickKey: opts?.tickKey
      });
    },
    []
  );

  const contextMenuItems = useMemo((): { title: string; subtitle?: string; items: ContextMenuItem[] } | null => {
    if (!contextMenu) return null;

    if (contextMenu.targetType === 'region' && contextMenu.targetId) {
      const reg = state.regions.find(r => r.id === contextMenu.targetId);
      if (!reg) return null;
      return {
        title: reg.name,
        subtitle: 'Shaded Region',
        items: [
          {
            label: 'Edit in Shading Tab',
            icon: <Layers className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => setActiveTab('shading')
          },
          {
            label: reg.labelPlacement === 'callout' ? 'Place Label Inside' : 'Switch to Callout Arrow',
            icon: <ArrowUpRight className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                regions: prev.regions.map(r =>
                  r.id === reg.id
                    ? {
                        ...r,
                        labelPlacement: r.labelPlacement === 'callout' ? 'inside' : 'callout',
                        labelOffset:
                          r.labelPlacement === 'inside' ? { x: 24, y: -36 } : { x: 0, y: 0 }
                      }
                    : r
                )
              }));
            }
          },
          {
            label: 'Reset Label Position',
            icon: <RotateCcw className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                regions: prev.regions.map(r =>
                  r.id === reg.id
                    ? { ...r, labelOffset: { x: 0, y: 0 }, labelOffsetRight: undefined }
                    : r
                )
              }));
            }
          },
          {
            label: 'Hide Region',
            icon: <EyeOff className="w-3.5 h-3.5" />,
            dividerBefore: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                regions: prev.regions.map(r => (r.id === reg.id ? { ...r, visible: false } : r))
              }));
            }
          },
          {
            label: 'Delete Region',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                regions: prev.regions.filter(r => r.id !== reg.id)
              }));
            }
          }
        ]
      };
    }

    if (contextMenu.targetType === 'tick' && contextMenu.tickKey) {
      const key = contextMenu.tickKey;
      const existing = state.axis.tickOverrides[key] ?? '';
      return {
        title: 'Axis Tick',
        subtitle: key,
        items: [
          {
            label: 'Rename Tick Label (e.g. $k$)',
            icon: <Type className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => setTickEditModal({ tickKey: key, value: existing === '__HIDDEN__' ? '' : existing })
          },
          {
            label: 'Hide This Tick',
            icon: <EyeOff className="w-3.5 h-3.5" />,
            onClick: () => {
              forceSnapshot();
              updateState(prev => ({
                ...prev,
                axis: {
                  ...prev.axis,
                  tickOverrides: { ...prev.axis.tickOverrides, [key]: '__HIDDEN__' }
                }
              }));
            }
          },
          {
            label: 'Reset Tick Override',
            icon: <RotateCcw className="w-3.5 h-3.5" />,
            dividerBefore: true,
            onClick: () => {
              forceSnapshot();
              updateState(prev => {
                const next = { ...prev.axis.tickOverrides };
                delete next[key];
                return { ...prev, axis: { ...prev.axis, tickOverrides: next } };
              });
            }
          }
        ]
      };
    }

    if (contextMenu.targetType === 'curve' && contextMenu.targetId) {
      return {
        title: contextMenu.targetId === 'c1' ? 'Curve 1 (Primary)' : 'Curve 2 (Compare)',
        items: [
          {
            label: 'Edit Curve Parameters',
            icon: <Edit3 className="w-3.5 h-3.5" />,
            primary: true,
            onClick: () => setActiveTab('curves')
          },
          {
            label: 'Reset Peak Label Offset',
            icon: <RotateCcw className="w-3.5 h-3.5" />,
            onClick: () => {
              const idx = contextMenu.targetId === 'c1' ? 0 : 1;
              updateState(prev => {
                const nextCurves = [...prev.curves] as [CurveDef, CurveDef];
                nextCurves[idx] = { ...nextCurves[idx], labelOffset: { x: 0, y: 0 } };
                return { ...prev, curves: nextCurves };
              });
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
            onClick: () => updateState(prev => ({ ...prev, legendPos: { x: 14, y: 12 } }))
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
      title: 'Normal Distribution',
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
          label: 'Open Shading Controls',
          onClick: () => setActiveTab('shading')
        }
      ]
    };
  }, [contextMenu, state, forceSnapshot, updateState, handleAutoCrop, handleToggleBwExamMode]);

  return (
    <div
      className="flex h-full w-full overflow-hidden bg-gray-100"
      onMouseMove={e => {
        if (handleCropMouseMove(e)) return;
        onMouseMove(e);
      }}
      onMouseUp={() => {
        handleCropMouseUp();
        onMouseUp();
      }}
    >
      {/* Left Configuration Sidebar */}
      <NormalSidebar
        state={state}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        updateState={updateState}
        forceSnapshot={forceSnapshot}
        onApplyPreset={handleApplyPreset}
        onSyncHypothesisTest={handleSyncHypothesisTest}
        onToggleBwExamMode={handleToggleBwExamMode}
      />

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Toolbar */}
        <header className="bg-white border-b border-gray-200 px-4 py-2 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 flex items-baseline gap-2">
            <h2 className="text-sm font-bold text-gray-800 truncate">Normal Distributions</h2>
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
            onExportState={() => exportToFile('normal-distribution')}
            onImportState={importFromFile}
            onClearAll={handleClearRegions}
            onResetDefaultSettings={handleResetDefault}
          />
        </header>

        {/* Interactive Canvas Stage */}
        <div
          ref={containerRef}
          className="flex-1 overflow-auto flex items-center justify-center p-8 bg-slate-100/80"
        >
          <NormalCanvas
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
            onDragRegionLabel={handleDragRegionLabel}
            onDragCurveLabel={handleDragCurveLabel}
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

      {/* Inline Tick Rename Dialog (no browser prompt) */}
      {tickEditModal && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setTickEditModal(null)}
        >
          <div
            className="bg-white rounded-lg shadow-xl border border-gray-200 p-4 w-80 space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-gray-900">Rename Axis Tick</h3>
            <p className="text-xs text-gray-500">
              Supports LaTeX inside dollar signs, e.g. <span className="font-mono">$k$</span>,{' '}
              <span className="font-mono">$\\mu + 2\\sigma$</span>, or{' '}
              <span className="font-mono">$c$</span>.
            </p>
            <input
              type="text"
              autoFocus
              value={tickEditModal.value}
              onChange={e => setTickEditModal({ ...tickEditModal, value: e.target.value })}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  forceSnapshot();
                  updateState(prev => ({
                    ...prev,
                    axis: {
                      ...prev.axis,
                      tickOverrides: {
                        ...prev.axis.tickOverrides,
                        [tickEditModal.tickKey]: tickEditModal.value
                      }
                    }
                  }));
                  setTickEditModal(null);
                } else if (e.key === 'Escape') {
                  setTickEditModal(null);
                }
              }}
              placeholder="$k$"
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-xs font-mono focus:outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setTickEditModal(null)}
                className="px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  forceSnapshot();
                  updateState(prev => ({
                    ...prev,
                    axis: {
                      ...prev.axis,
                      tickOverrides: {
                        ...prev.axis.tickOverrides,
                        [tickEditModal.tickKey]: tickEditModal.value
                      }
                    }
                  }));
                  setTickEditModal(null);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Save Tick
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NormalDistributions;
