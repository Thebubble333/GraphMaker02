import React, { useState, useMemo, useEffect } from 'react';
import * as math from 'mathjs';
import { BaseGraphEngine } from '../utils/graphBase';
import { renderFunctionPlots, renderVerticalLines, renderFeatures, renderPoints, renderIntegrals, renderTangents } from '../utils/graphRenderers';
import { calculateTangentEquation, findSnapPoint, getDefaultOffset, preprocessMathExpression } from '../utils/mathAnalysis';
import { Settings, List, Sliders, Palette, PenTool, EyeOff, Trash2, Edit3, Tag, MoveUpRight, Plus, RefreshCcw, Circle } from 'lucide-react';

// Shared Components & Hooks
import { GraphToolbar } from '../components/GraphToolbar';
import { GraphContextMenu, ContextMenuItem } from '../components/GraphContextMenu';
import { useGraphInteraction } from '../hooks/useGraphInteraction';
import { useDragSystem } from '../hooks/useDragSystem';
import { calculateAxisLabelDrag, calculateAxisResize } from '../utils/dragStrategies';
import { useFunctionGrapherState } from '../hooks/useFunctionGrapherState';

import { FunctionList } from '../components/function-grapher/FunctionList';
import { FunctionTools } from '../components/function-grapher/FunctionTools';
import { WindowSettings } from '../components/settings/WindowSettings';
import { AppearanceSettings } from '../components/settings/AppearanceSettings';

interface ContextMenuState {
    x: number;
    y: number;
    mathX: number;
    mathY: number;
    targetType: 'function' | 'feature' | 'tangent' | 'integral' | 'vline' | 'point' | 'axis' | 'axis-label' | 'grid' | 'canvas';
    targetId?: string;
}

const FunctionGrapher: React.FC = () => {
  // Use the extracted state hook
  const {
      config, setConfig,
      functions, setFunctions,
      points, setPoints,
      verticalLines,
      integrals,
      tangents, setTangents,
      features, setFeatures,
      intersectionSelection,
      dimCm, setDimCm,
      isFixedSize, setIsFixedSize,
      showExactValues, setShowExactValues,
      windowSettings, setWindowSettings,
      bgImage, setBgImage,
      globalScope,
      
      undo, redo, canUndo, canRedo, exportToFile, importFromFile, handleResetDefaultSettings,

      handleLoadPreset,
      addFunction, updateFunction, removeFunction, updateFunctionDomain, toggleDomainInclusive,
      addTangent, updateTangent, removeTangent, decoupleTangent,
      addIntegral, updateIntegral, removeIntegral,
      addVerticalLine, updateVerticalLine, removeVerticalLine,
      addPoint, updatePoint, removePoint,
      updateFeatures,
      handleSettingChange,
      togglePiX, togglePiY,
      toggleExactX, toggleExactY,
      toggleIntersectionSelection
  } = useFunctionGrapherState();

  const [activeTab, setActiveTab] = useState<'data' | 'tools' | 'window' | 'style'>('data');
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [pickingIntegralId, setPickingIntegralId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);

  const engine = useMemo(() => new BaseGraphEngine(config), [config]);

  // Use Shared Interaction Hooks
  const {
      previewScale, setPreviewScale,
      exportDpi, setExportDpi,
      cropMode, setCropMode,
      selectionBox, customViewBox, hasInitialCrop,
      containerRef,
      handleAutoCrop, handleResetView, handleZoomOutCanvas, handleExportPNG, handleCopy, isCopied, handleExportSVG,
      handleCropMouseDown, handleCropMouseMove, handleCropMouseUp
  } = useGraphInteraction('graph-svg', engine.widthPixels, engine.heightPixels, dimCm.width, false, false, config.cropPadding);

  // Close pocket picker on Escape
  useEffect(() => {
      if (!pickingIntegralId) return;
      const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Escape') {
              setPickingIntegralId(null);
          }
      };
      window.addEventListener('keydown', onKey);
      return () => {
          window.removeEventListener('keydown', onKey);
      };
  }, [pickingIntegralId]);

  const focusSidebarItem = (tab: 'data' | 'tools' | 'window' | 'style', itemId: string) => {
      setActiveTab(tab);
      setHighlightedItemId(itemId);
      setTimeout(() => {
          const el = document.getElementById(`sidebar-${itemId}`) || document.getElementById(itemId);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      setTimeout(() => setHighlightedItemId(null), 2200);
  };

  // --- DRAG SYSTEM INTEGRATION ---
  const { onMouseDown, onMouseMove, onMouseUp } = useDragSystem(previewScale);

  // 1. Axis Label Drag Handler
  const handleAxisLabelDragStart = (axis: 'x' | 'y', e: React.MouseEvent) => {
      if (cropMode) return;
      const initialOffsets = {
          xx: config.offsetXAxisLabelX, xy: config.offsetXAxisLabelY,
          yx: config.offsetYAxisLabelX, yy: config.offsetYAxisLabelY
      };
      
      onMouseDown(e, initialOffsets, (dx, dy, init, ev) => {
          const updates = calculateAxisLabelDrag(config, dx, dy, axis, init, { alt: ev.altKey, ctrl: ev.ctrlKey || ev.metaKey });
          setConfig(prev => ({ ...prev, ...updates }));
      }, undefined, 'axis-label');
  };

  // 2. Axis Resize (Arrow) Drag Handler
  const handleArrowDragStart = (axis: 'x' | 'y', side: 'positive' | 'negative', e: React.MouseEvent) => {
      if (cropMode) return;
      const initRange = { x: config.xRange, y: config.yRange };
      
      onMouseDown(e, initRange, (dx, dy, init, ev) => {
          const updates = calculateAxisResize(axis, dx, dy, engine.scaleX, engine.scaleY, init, side, ev.shiftKey);
          if (Object.keys(updates).length > 0) {
              setWindowSettings(prev => ({ ...prev, ...updates }));
          }
      }, undefined, 'axis-resize');
  };

  // 3. Feature Label Drag Handler
  const handleFeatureLabelDragStart = (id: string, e: React.MouseEvent) => {
      if (cropMode) return;
      const feat = features.find(f => f.id === id);
      if (!feat) return;

      onMouseDown(e, { ...feat.customLabelOffset }, (dx, dy, init) => {
          setFeatures(prev => prev.map(f => {
              if (f.id === id) {
                  return { ...f, customLabelOffset: { x: init.x + dx, y: init.y + dy } };
              }
              return f;
          }));
      }, undefined, 'feature-label');
  };

  // 4. Tangent Drag Handler (Updates Position + Recalculates Derived Function)
  const handleTangentDragStart = (id: string, e: React.MouseEvent) => {
      if (cropMode) return;
      const t = tangents.find(tan => tan.id === id);
      if (!t) return;

      const startX = t.x;

      onMouseDown(e, { startX }, (dx, _dy, init, ev) => {
          if (!engine.scaleX) return;
          const mathDx = dx / engine.scaleX;
          let newX = init.startX + mathDx;
          if (!isFinite(newX)) return;

          if (ev.shiftKey) {
              const funcFeatures = features.filter(f => f.functionId === t.functionId);
              const threshold = 10 / engine.scaleX;
              const gridStep = config.piXAxis ? Math.PI / 2 : config.majorStep[0];
              const snapped = findSnapPoint(newX, funcFeatures, gridStep, threshold);
              if (isFinite(snapped)) newX = snapped;
          }

          setTangents(prev => prev.map(tan => tan.id === id ? { ...tan, x: newX } : tan));
          
          if (t.derivedFunctionId) {
              const sourceFunc = functions.find(f => f.id === t.functionId);
              const eqn = sourceFunc ? calculateTangentEquation(sourceFunc.expression, newX, t.mode, globalScope) : null;
              const nextExpr = eqn ?? '';
              setFunctions(prev => prev.map(f => (f.id === t.derivedFunctionId && f.expression !== nextExpr) ? { ...f, expression: nextExpr } : f));
          }
      }, undefined, 'tangent-drag');
  };

  // 5. Origin Label Drag Handler
  const handleOriginLabelDragStart = (e: React.MouseEvent) => {
      if (cropMode) return;
      const initOffset = config.originLabelOffset || { x: 0, y: 0 };
      
      onMouseDown(e, initOffset, (dx, dy, init) => {
          setConfig(prev => ({
              ...prev,
              originLabelOffset: { x: init.x + dx, y: init.y + dy }
          }));
      }, undefined, 'origin-label');
  };

  // 6. Custom Point Label Drag Handler
  const handlePointLabelDragStart = (id: string, e: React.MouseEvent) => {
      if (cropMode) return;
      const pt = points.find(p => p.id === id);
      if (!pt) return;
      const initOffset = pt.customLabelOffset || { x: 0, y: 0 };

      onMouseDown(e, { x: initOffset.x, y: initOffset.y }, (dx, dy, init) => {
          setPoints(prev => prev.map(p =>
              p.id === id ? { ...p, customLabelOffset: { x: init.x + dx, y: init.y + dy } } : p
          ));
      }, undefined, 'point-label');
  };

  const evaluateMathValue = (expr: string | number): number => {
      if (typeof expr === 'number') return isFinite(expr) ? expr : 0;
      try {
          const val = math.evaluate(preprocessMathExpression(expr).parsed, globalScope);
          return typeof val === 'number' && isFinite(val) ? val : 0;
      } catch {
          return 0;
      }
  };

  // 7. Custom Point Marker Drag Handler (Shift snaps to grid step)
  const handlePointDragStart = (id: string, e: React.MouseEvent) => {
      if (cropMode) return;
      const pt = points.find(p => p.id === id);
      if (!pt) return;
      const startX = evaluateMathValue(pt.x);
      const startY = evaluateMathValue(pt.y);

      onMouseDown(e, { startX, startY }, (dx, dy, init, ev) => {
          if (!engine.scaleX || !engine.scaleY) return;
          let nextX = init.startX + dx / engine.scaleX;
          let nextY = init.startY - dy / engine.scaleY;
          if (!isFinite(nextX) || !isFinite(nextY)) return;

          if (ev.shiftKey) {
              const stepX = (config.piXAxis ? Math.PI / 2 : config.majorStep[0]) / Math.max(1, config.subdivisions[0] || 2);
              const stepY = (config.piYAxis ? Math.PI / 2 : config.majorStep[1]) / Math.max(1, config.subdivisions[1] || 2);
              if (stepX > 0) nextX = Math.round(nextX / stepX) * stepX;
              if (stepY > 0) nextY = Math.round(nextY / stepY) * stepY;
          }

          const fmt = (n: number) => String(Number(n.toFixed(2)));
          updatePoint(id, { x: fmt(nextX), y: fmt(nextY) });
      }, undefined, 'point-drag');
  };

  // 8. Vertical Line Drag Handler (Shift snaps to grid step)
  const handleVLineDragStart = (id: string, e: React.MouseEvent) => {
      if (cropMode) return;
      const vl = verticalLines.find(v => v.id === id);
      if (!vl) return;
      const startX = evaluateMathValue(vl.x);

      onMouseDown(e, { startX }, (dx, _dy, init, ev) => {
          if (!engine.scaleX) return;
          let nextX = init.startX + dx / engine.scaleX;
          if (!isFinite(nextX)) return;

          if (ev.shiftKey) {
              const stepX = (config.piXAxis ? Math.PI / 2 : config.majorStep[0]) / Math.max(1, config.subdivisions[0] || 2);
              if (stepX > 0) nextX = Math.round(nextX / stepX) * stepX;
          }

          updateVerticalLine(id, { x: String(Number(nextX.toFixed(2))) });
      }, undefined, 'vline-drag');
  };

  // Convert mouse event on SVG to math coordinates
  const getMathCoordsFromMouse = (e: React.MouseEvent): { x: number; y: number } | null => {
      const svgEl = document.getElementById('graph-svg') as SVGSVGElement | null;
      if (!svgEl) return null;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const vb = svgEl.viewBox.baseVal;
      const vbX = vb && vb.width > 0 ? vb.x : 0;
      const vbY = vb && vb.height > 0 ? vb.y : 0;
      const vbW = vb && vb.width > 0 ? vb.width : engine.widthPixels;
      const vbH = vb && vb.height > 0 ? vb.height : engine.heightPixels;

      const svgX = vbX + ((e.clientX - rect.left) / rect.width) * vbW;
      const svgY = vbY + ((e.clientY - rect.top) / rect.height) * vbH;
      const [mathX, mathY] = engine.screenToMath(svgX, svgY);
      return { x: mathX, y: mathY };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
      if (pickingIntegralId && e.button === 0) {
          e.stopPropagation();
          const coords = getMathCoordsFromMouse(e);
          if (coords && isFinite(coords.x) && isFinite(coords.y)) {
              updateIntegral(pickingIntegralId, {
                  seedPoint: { x: Number(coords.x.toFixed(4)), y: Number(coords.y.toFixed(4)) },
                  shadingMode: 'auto'
              });
          }
          setPickingIntegralId(null);
          return;
      }
      handleCropMouseDown(e);
  };

  // Right-click handler on SVG canvas
  const handleCanvasContextMenu = (e: React.MouseEvent) => {
      e.preventDefault();
      const coords = getMathCoordsFromMouse(e) || { x: 0, y: 0 };
      const targetEl = (e.target as HTMLElement).closest('[data-target-type]') as HTMLElement | null;
      const targetType = (targetEl?.getAttribute('data-target-type') as ContextMenuState['targetType']) || 'canvas';
      const targetId = targetEl?.getAttribute('data-target-id') || undefined;

      setContextMenu({
          x: e.clientX,
          y: e.clientY,
          mathX: Number(coords.x.toFixed(2)),
          mathY: Number(coords.y.toFixed(2)),
          targetType,
          targetId
      });
  };

  // Global Mouse Handlers
  const handleGlobalMouseMove = (e: React.MouseEvent) => {
      if (handleCropMouseMove(e)) return;
      onMouseMove(e);
  };

  const handleGlobalMouseUp = () => {
      handleCropMouseUp();
      onMouseUp();
  };

  const gridArea = engine.getGridBoundaries();

  // Helper to render background image (with rotation support)
  const renderBgImage = () => {
      if (!bgImage) return null;
      const [xPx, yPxTop] = engine.mathToScreen(bgImage.x, bgImage.y);
      const [_, yPxBottom] = engine.mathToScreen(bgImage.x, bgImage.y - bgImage.height);
      const widthPx = bgImage.width * engine.scaleX;
      const heightPx = Math.abs(yPxBottom - yPxTop);
      const cx = xPx + widthPx / 2;
      const cy = yPxTop + heightPx / 2;

      return (
          <image 
              href={bgImage.url}
              x={xPx}
              y={yPxTop}
              width={widthPx}
              height={heightPx}
              opacity={bgImage.opacity}
              transform={bgImage.rotation ? `rotate(${bgImage.rotation}, ${cx}, ${cy})` : undefined}
              preserveAspectRatio="none"
          />
      );
  };

  return (
    <div className="flex h-full flex-col bg-gray-50" onMouseMove={handleGlobalMouseMove} onMouseUp={handleGlobalMouseUp}>
      <header className="flex items-center justify-between px-4 py-2 bg-white border-b border-gray-200 shadow-2xs z-10 shrink-0 gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 bg-blue-50 text-blue-600 rounded-md shrink-0"><Settings className="w-4 h-4" /></div>
          <h1 className="text-base font-semibold text-gray-800 truncate">Function Grapher</h1>
        </div>
        
        <GraphToolbar 
            previewScale={previewScale} setPreviewScale={setPreviewScale}
            exportDpi={exportDpi} onDpiChange={setExportDpi}
            cropMode={cropMode} setCropMode={setCropMode}
            onResetView={handleResetView} onZoomOutCanvas={handleZoomOutCanvas} onAutoCrop={handleAutoCrop}
            onExportPNG={handleExportPNG} onCopy={handleCopy} isCopied={isCopied} onExportSVG={handleExportSVG}
            onExportData={() => exportToFile('function_grapher.json')}
            onImportData={importFromFile}
            onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo}
            onDefaultSettings={handleResetDefaultSettings}
        />
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-96 bg-white border-r border-gray-200 flex flex-col h-full z-20 shrink-0">
          <div className="flex border-b border-gray-200 bg-white shrink-0">
            <button onClick={() => setActiveTab('data')} className={`flex-1 py-2.5 text-xs font-medium flex justify-center items-center gap-1.5 transition-colors ${activeTab === 'data' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}><List size={14} /> Data</button>
            <button onClick={() => setActiveTab('tools')} className={`flex-1 py-2.5 text-xs font-medium flex justify-center items-center gap-1.5 transition-colors ${activeTab === 'tools' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}><PenTool size={14} /> Tools</button>
            <button onClick={() => setActiveTab('window')} className={`flex-1 py-2.5 text-xs font-medium flex justify-center items-center gap-1.5 transition-colors ${activeTab === 'window' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}><Sliders size={14} /> Window</button>
            <button onClick={() => setActiveTab('style')} className={`flex-1 py-2.5 text-xs font-medium flex justify-center items-center gap-1.5 transition-colors ${activeTab === 'style' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}><Palette size={14} /> Style</button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar">
              {activeTab === 'data' && (
                  <FunctionList 
                      functions={functions} features={features} verticalLines={verticalLines} points={points}
                      showExactValues={showExactValues} onToggleExactValues={setShowExactValues}
                      onUpdateFunction={updateFunction} onRemoveFunction={removeFunction} onAddFunction={addFunction}
                      onUpdateFeatures={updateFeatures}
                      onUpdateDomain={updateFunctionDomain} 
                      onAddVLine={() => addVerticalLine()} onUpdateVLine={updateVerticalLine} onRemoveVLine={removeVerticalLine}
                      onAddPoint={() => addPoint()} onUpdatePoint={updatePoint} onRemovePoint={removePoint}
                      onToggleDomainInclusive={toggleDomainInclusive}
                      intersectionSelection={intersectionSelection}
                      onToggleIntersectionSelection={toggleIntersectionSelection}
                      highlightedId={highlightedItemId}
                  />
              )}
              {activeTab === 'tools' && (
                  <FunctionTools 
                      functions={functions}
                      verticalLines={verticalLines}
                      xRange={config.xRange}
                      yRange={config.yRange}
                      integrals={integrals} onAddIntegral={addIntegral} onUpdateIntegral={updateIntegral} onRemoveIntegral={removeIntegral}
                      pickingIntegralId={pickingIntegralId} onSetPickingIntegralId={setPickingIntegralId}
                      tangents={tangents} onAddTangent={() => addTangent()} onUpdateTangent={updateTangent} onRemoveTangent={removeTangent} onDecoupleTangent={decoupleTangent}
                      showExactValues={showExactValues} onToggleExactValues={setShowExactValues} onLoadPreset={handleLoadPreset}
                      bgImage={bgImage} onUpdateBgImage={setBgImage}
                      globalScope={globalScope}
                      highlightedId={highlightedItemId}
                  />
              )}
              {activeTab === 'window' && <WindowSettings dimCm={dimCm} setDimCm={setDimCm} isFixedSize={isFixedSize} setIsFixedSize={setIsFixedSize} windowSettings={windowSettings} onSettingChange={handleSettingChange} config={config} setConfig={setConfig} toggleExactX={toggleExactX} toggleExactY={toggleExactY} />}
              {activeTab === 'style' && <AppearanceSettings config={config} setConfig={setConfig} togglePiX={togglePiX} togglePiY={togglePiY} toggleExactX={toggleExactX} toggleExactY={toggleExactY} />}
          </div>
        </aside>

        <main className="flex-1 bg-neutral-100 overflow-hidden relative flex flex-col">
          <div ref={containerRef} className="flex-1 overflow-auto flex p-4 bg-neutral-100 cursor-crosshair canvas-viewport">
            <div
              className="m-auto shrink-0"
              style={{
                width: engine.widthPixels * previewScale,
                height: engine.heightPixels * previewScale,
              }}
            >
              <div 
                  className={`bg-white shadow-xl transition-opacity duration-150 ease-in-out relative ${cropMode || pickingIntegralId ? 'cursor-crosshair' : 'cursor-default'}`} 
                  style={{ 
                     width: engine.widthPixels,
                     height: engine.heightPixels,
                     transform: `scale(${previewScale})`, 
                     transformOrigin: 'top left',
                     opacity: hasInitialCrop ? 1 : 0 
                  }}
                  onMouseDown={handleCanvasMouseDown}
                  onContextMenu={handleCanvasContextMenu}
                  onMouseMove={(e) => {
                      const coords = getMathCoordsFromMouse(e);
                      if (coords && isFinite(coords.x) && isFinite(coords.y)) {
                          setCursorCoords(coords);
                      }
                  }}
                  onMouseLeave={() => setCursorCoords(null)}
              >
                <svg 
                    id="graph-svg" 
                    width={engine.widthPixels} 
                    height={engine.heightPixels} 
                    viewBox={customViewBox || `0 0 ${engine.widthPixels} ${engine.heightPixels}`} 
                    xmlns="http://www.w3.org/2000/svg" 
                    style={{ display: 'block' }}
                >
                  <defs>
                     <clipPath id="master-grid-clip">
                        <rect 
                          x={config.clipContentX === false ? -5000 : gridArea.xStart} 
                          y={config.clipContentY === false ? -5000 : gridArea.yStart} 
                          width={config.clipContentX === false ? 10000 + engine.widthPixels : gridArea.xEnd - gridArea.xStart} 
                          height={config.clipContentY === false ? 10000 + engine.heightPixels : gridArea.yEnd - gridArea.yStart} 
                        />
                     </clipPath>
                  </defs>
                  <rect x="0" y="0" width={engine.widthPixels} height={engine.heightPixels} fill="white" />
                  <g className="image-layer">{renderBgImage()}</g>
                  <g className="grid-layer">{engine.renderGrid()}</g>
                  <g className="axis-layer">
                    {engine.renderAxes(
                        (axis, side, e) => handleArrowDragStart(axis, side, e)
                    )}
                  </g>
                  <g className="axis-labels-layer">
                      {engine.renderLabels(
                          (e) => handleAxisLabelDragStart('x', e),
                          (e) => handleAxisLabelDragStart('y', e),
                          handleOriginLabelDragStart
                      )}
                  </g>
                  <g className="clipped-math-content" clipPath="url(#master-grid-clip)">
                    {!config.studentMode && (
                        <>
                            {renderIntegrals(engine, integrals, functions, globalScope, verticalLines)}
                            {renderVerticalLines(engine, verticalLines, globalScope, handleVLineDragStart)}
                            {renderFunctionPlots(engine, functions, globalScope)}
                            {renderTangents(engine, tangents, functions, handleTangentDragStart, globalScope)}
                        </>
                    )}
                  </g>
                  <g className="features-layer">
                    {!config.studentMode && renderFeatures(
                      engine, 
                      features.filter(ft => {
                         const func = functions.find(f => f.id === ft.functionId);
                         return func ? func.visible : true; 
                      }), 
                      handleFeatureLabelDragStart
                    )}
                  </g>
                  <g className="points-layer">
                    {!config.studentMode && renderPoints(engine, points, globalScope, handlePointLabelDragStart, handlePointDragStart)}
                  </g>

                  {/* Crop Overlay inside SVG to match coordinates visually */}
                  {cropMode && selectionBox && (
                      <rect 
                          x={selectionBox.x} y={selectionBox.y} 
                          width={selectionBox.w} height={selectionBox.h}
                          fill="rgba(59, 130, 246, 0.2)"
                          stroke="#2563eb"
                          strokeWidth={2 / previewScale}
                          strokeDasharray={`${5/previewScale},${5/previewScale}`}
                          pointerEvents="none"
                      />
                  )}
                </svg>
              </div>
            </div>
          </div>

          {/* Live Cursor Coordinate Readout */}
          {cursorCoords && (
              <div className="absolute bottom-3 right-4 bg-white/90 backdrop-blur-sm border border-gray-200 px-2.5 py-1 rounded shadow-sm text-xs font-mono text-gray-600 pointer-events-none">
                  x: {cursorCoords.x.toFixed(2)}, y: {cursorCoords.y.toFixed(2)}
              </div>
          )}

          {pickingIntegralId && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white px-4 py-2 rounded-full shadow-lg text-xs font-semibold flex items-center gap-2">
                  <span>Click inside any enclosed region on the graph to shade that pocket</span>
                  <button
                      onClick={() => setPickingIntegralId(null)}
                      className="px-2 py-0.5 bg-blue-700 hover:bg-blue-800 rounded-full text-[10px]"
                  >
                      Cancel
                  </button>
              </div>
          )}

          {cropMode && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white px-4 py-2 rounded-full shadow-lg text-sm font-bold animate-pulse pointer-events-none">
                  Drag to Crop Graph
              </div>
          )}

          {/* Right-Click Context Menu */}
          {contextMenu && (() => {
              const items: ContextMenuItem[] = [];
              let title = contextMenu.targetType === 'canvas' ? 'Graph Canvas' : `${contextMenu.targetType} Actions`;

              if (contextMenu.targetType === 'function' && contextMenu.targetId) {
                  const fn = functions.find(f => f.id === contextMenu.targetId);
                  if (fn) {
                      title = fn.isParametric ? 'Parametric Curve' : `Function: y = ${fn.expression || 'f(x)'}`;
                      items.push({
                          label: 'Edit Curve in Sidebar',
                          icon: <Edit3 size={13} />,
                          accent: true,
                          onClick: () => focusSidebarItem('data', `func-${fn.id}`)
                      });
                      if (!fn.isParametric && !fn.locked) {
                          items.push({
                              label: `Add Tangent at x = ${contextMenu.mathX}`,
                              icon: <MoveUpRight size={13} />,
                              accent: true,
                              onClick: () => {
                                  addTangent(contextMenu.mathX, fn.id, 'tangent');
                                  setActiveTab('tools');
                              }
                          });
                          items.push({
                              label: `Add Normal at x = ${contextMenu.mathX}`,
                              icon: <MoveUpRight size={13} />,
                              onClick: () => {
                                  addTangent(contextMenu.mathX, fn.id, 'normal');
                                  setActiveTab('tools');
                              }
                          });
                      }
                      items.push({
                          label: 'Hide Curve',
                          icon: <EyeOff size={13} />,
                          dividerBefore: true,
                          onClick: () => updateFunction(fn.id, { visible: false })
                      });
                      if (!fn.locked) {
                          items.push({
                              label: 'Delete Function',
                              icon: <Trash2 size={13} />,
                              danger: true,
                              onClick: () => removeFunction(fn.id)
                          });
                      }
                  }
              } else if (contextMenu.targetType === 'feature' && contextMenu.targetId) {
                  const ft = features.find(f => f.id === contextMenu.targetId);
                  if (ft) {
                      title = `Feature (${ft.type.replace(/-/g, ' ')})`;
                      items.push({
                          label: 'Locate in Sidebar',
                          icon: <Edit3 size={13} />,
                          accent: true,
                          onClick: () => focusSidebarItem('data', `func-${ft.functionId}`)
                      });
                      items.push({
                          label: ft.showLabel ? 'Hide Coordinate Label' : 'Show Coordinate Label',
                          icon: <Tag size={13} />,
                          onClick: () => updateFeatures([ft.id], { showLabel: !ft.showLabel })
                      });
                      if (ft.showLabel) {
                          items.push({
                              label: 'Reset Label Position',
                              icon: <RefreshCcw size={13} />,
                              onClick: () => updateFeatures([ft.id], { customLabelOffset: getDefaultOffset(ft.type) })
                          });
                      }
                      items.push({
                          label: 'Hide Feature Point',
                          icon: <EyeOff size={13} />,
                          danger: true,
                          dividerBefore: true,
                          onClick: () => updateFeatures([ft.id], { visible: false })
                      });
                  }
              } else if (contextMenu.targetType === 'tangent' && contextMenu.targetId) {
                  const tan = tangents.find(t => t.id === contextMenu.targetId);
                  if (tan) {
                      title = tan.mode === 'normal' ? 'Normal Line' : 'Tangent Line';
                      items.push({
                          label: 'Edit in Tools Sidebar',
                          icon: <Edit3 size={13} />,
                          accent: true,
                          onClick: () => focusSidebarItem('tools', `tangent-${tan.id}`)
                      });
                      items.push({
                          label: tan.mode === 'tangent' ? 'Switch to Normal Line' : 'Switch to Tangent Line',
                          icon: <MoveUpRight size={13} />,
                          onClick: () => updateTangent(tan.id, { mode: tan.mode === 'tangent' ? 'normal' : 'tangent' })
                      });
                      items.push({
                          label: tan.showPoint ? 'Hide Tangency Point' : 'Show Tangency Point',
                          icon: <Circle size={13} />,
                          onClick: () => updateTangent(tan.id, { showPoint: !tan.showPoint })
                      });
                      items.push({
                          label: 'Hide Line',
                          icon: <EyeOff size={13} />,
                          dividerBefore: true,
                          onClick: () => updateTangent(tan.id, { visible: false })
                      });
                      items.push({
                          label: 'Delete Tangent',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => removeTangent(tan.id)
                      });
                  }
              } else if (contextMenu.targetType === 'integral' && contextMenu.targetId) {
                  title = 'Shaded Region';
                  items.push({
                      label: 'Edit Shaded Region in Tools',
                      icon: <Edit3 size={13} />,
                      accent: true,
                      onClick: () => focusSidebarItem('tools', `integral-${contextMenu.targetId}`)
                  });
                  items.push({
                      label: `Focus Pocket at (${contextMenu.mathX}, ${contextMenu.mathY})`,
                      icon: <Plus size={13} />,
                      accent: true,
                      onClick: () => updateIntegral(contextMenu.targetId!, {
                          seedPoint: { x: contextMenu.mathX, y: contextMenu.mathY },
                          shadingMode: 'auto'
                      })
                  });
                  items.push({
                      label: 'Hide Shaded Region',
                      icon: <EyeOff size={13} />,
                      dividerBefore: true,
                      onClick: () => updateIntegral(contextMenu.targetId!, { visible: false })
                  });
                  items.push({
                      label: 'Delete Shaded Region',
                      icon: <Trash2 size={13} />,
                      danger: true,
                      onClick: () => removeIntegral(contextMenu.targetId!)
                  });
              } else if (contextMenu.targetType === 'vline' && contextMenu.targetId) {
                  const vl = verticalLines.find(v => v.id === contextMenu.targetId);
                  title = vl ? `Vertical Line (x = ${vl.x})` : 'Vertical Line';
                  items.push({
                      label: 'Edit Vertical Line in Sidebar',
                      icon: <Edit3 size={13} />,
                      accent: true,
                      onClick: () => focusSidebarItem('data', `vline-${contextMenu.targetId}`)
                  });
                  items.push({
                      label: 'Hide Vertical Line',
                      icon: <EyeOff size={13} />,
                      dividerBefore: true,
                      onClick: () => updateVerticalLine(contextMenu.targetId!, { visible: false })
                  });
                  items.push({
                      label: 'Delete Vertical Line',
                      icon: <Trash2 size={13} />,
                      danger: true,
                      onClick: () => removeVerticalLine(contextMenu.targetId!)
                  });
              } else if (contextMenu.targetType === 'point' && contextMenu.targetId) {
                  const pt = points.find(p => p.id === contextMenu.targetId);
                  if (pt) {
                      title = pt.label ? `Custom Point: ${pt.label}` : `Custom Point (${pt.x}, ${pt.y})`;
                      items.push({
                          label: 'Edit Point in Sidebar',
                          icon: <Edit3 size={13} />,
                          accent: true,
                          onClick: () => focusSidebarItem('data', `point-${pt.id}`)
                      });
                      if (pt.label) {
                          items.push({
                              label: pt.showLabel === false ? 'Show Point Label' : 'Hide Point Label',
                              icon: <Tag size={13} />,
                              onClick: () => updatePoint(pt.id, { showLabel: pt.showLabel === false ? true : false })
                          });
                      }
                      if ((pt.customLabelOffset?.x || 0) !== 0 || (pt.customLabelOffset?.y || 0) !== 0) {
                          items.push({
                              label: 'Reset Label Position',
                              icon: <RefreshCcw size={13} />,
                              onClick: () => updatePoint(pt.id, { customLabelOffset: { x: 0, y: 0 } })
                          });
                      }
                      items.push({
                          label: pt.style === 'filled' ? 'Switch to Hollow Circle' : 'Switch to Filled Dot',
                          icon: <Circle size={13} />,
                          onClick: () => updatePoint(pt.id, { style: pt.style === 'filled' ? 'hollow' : 'filled' })
                      });
                      items.push({
                          label: 'Hide Point',
                          icon: <EyeOff size={13} />,
                          dividerBefore: true,
                          onClick: () => updatePoint(pt.id, { visible: false })
                      });
                      items.push({
                          label: 'Delete Point',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => removePoint(pt.id)
                      });
                  }
              } else if (contextMenu.targetType === 'axis' || contextMenu.targetType === 'axis-label' || contextMenu.targetType === 'grid') {
                  title = contextMenu.targetType === 'axis-label'
                      ? (contextMenu.targetId === 'x' ? 'X-Axis Label' : contextMenu.targetId === 'y' ? 'Y-Axis Label' : 'Origin Label')
                      : contextMenu.targetType === 'axis'
                      ? (contextMenu.targetId === 'x' ? 'X-Axis' : 'Y-Axis')
                      : 'Grid & Axes';
                  items.push({
                      label: 'Edit Axis Range & Steps (Window)',
                      icon: <Sliders size={13} />,
                      accent: true,
                      onClick: () => setActiveTab('window')
                  });
                  items.push({
                      label: 'Edit Axis & Grid Appearance (Style)',
                      icon: <Palette size={13} />,
                      onClick: () => setActiveTab('style')
                  });
                  if (config.yRange[0] > 0 || config.yRange[1] < 0) {
                      items.push({
                          label: config.breakYAxis ? 'Hide Broken Y-Axis Symbol' : 'Show Broken Y-Axis Symbol',
                          icon: <Sliders size={13} />,
                          onClick: () => setConfig(prev => ({ ...prev, breakYAxis: !prev.breakYAxis }))
                      });
                  }
                  if (contextMenu.targetType === 'axis-label') {
                      items.push({
                          label: 'Reset Label Position',
                          icon: <RefreshCcw size={13} />,
                          onClick: () => {
                              if (contextMenu.targetId === 'x') {
                                  setConfig(prev => ({ ...prev, offsetXAxisLabelX: 0, offsetXAxisLabelY: 0 }));
                              } else if (contextMenu.targetId === 'y') {
                                  setConfig(prev => ({ ...prev, offsetYAxisLabelX: 0, offsetYAxisLabelY: 0 }));
                              } else if (contextMenu.targetId === 'origin') {
                                  setConfig(prev => ({ ...prev, originLabelOffset: { x: 0, y: 0 } }));
                              }
                          }
                      });
                  }
                  items.push({
                      label: `Add Point at (${contextMenu.mathX}, ${contextMenu.mathY})`,
                      icon: <Plus size={13} />,
                      accent: true,
                      dividerBefore: true,
                      onClick: () => {
                          const newId = addPoint(String(contextMenu.mathX), String(contextMenu.mathY));
                          focusSidebarItem('data', `point-${newId}`);
                      }
                  });
              } else {
                  title = 'Graph Canvas';
                  items.push({
                      label: `Add Point at (${contextMenu.mathX}, ${contextMenu.mathY})`,
                      icon: <Plus size={13} />,
                      accent: true,
                      onClick: () => {
                          const newId = addPoint(String(contextMenu.mathX), String(contextMenu.mathY));
                          focusSidebarItem('data', `point-${newId}`);
                      }
                  });
                  items.push({
                      label: `Add Vertical Line at x = ${contextMenu.mathX}`,
                      icon: <Plus size={13} />,
                      onClick: () => {
                          const newId = addVerticalLine(String(contextMenu.mathX));
                          focusSidebarItem('data', `vline-${newId}`);
                      }
                  });
                  items.push({
                      label: 'Add New Function f(x)',
                      icon: <Plus size={13} />,
                      onClick: () => {
                          addFunction('function');
                          setActiveTab('data');
                      }
                  });
                  items.push({
                      label: 'Edit Window & Axes Range',
                      icon: <Sliders size={13} />,
                      dividerBefore: true,
                      onClick: () => setActiveTab('window')
                  });
                  items.push({
                      label: 'Edit Grid & Style Settings',
                      icon: <Palette size={13} />,
                      onClick: () => setActiveTab('style')
                  });
              }

              return (
                  <GraphContextMenu
                      x={contextMenu.x}
                      y={contextMenu.y}
                      title={title}
                      subtitle={`(${contextMenu.mathX}, ${contextMenu.mathY})`}
                      items={items}
                      onClose={() => setContextMenu(null)}
                  />
              );
          })()}
        </main>
      </div>
    </div>
  );
};

export default FunctionGrapher;

