
import React from 'react';
import * as math from 'mathjs';
import { InequalityDef, FeaturePoint, InequalityType } from '../../types';
import { Plus, Trash2, Eye, EyeOff, RefreshCcw, Type, AlertCircle } from 'lucide-react';
import { parseAdvancedInequality, preprocessMathExpression } from '../../utils/mathAnalysis';
import { parseComplexLocus } from '../../utils/renderers/complexLoci';

interface InequalityListProps {
  inequalities: InequalityDef[];
  vertices: FeaturePoint[];
  onUpdate: (id: string, updates: Partial<InequalityDef>) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  showIntersection: boolean;
  onToggleIntersection: (val: boolean) => void;
  showFullBoundary: boolean;
  onToggleFullBoundary: (val: boolean) => void;
  onToggleVertex: (id: string) => void;
  onToggleVertexLabel: (id: string) => void;
  onResetVertex: (id: string) => void;
  highlightedId?: string | null;
}

export const InequalityList: React.FC<InequalityListProps> = ({
  inequalities, vertices, onUpdate, onRemove, onAdd, showIntersection, onToggleIntersection,
  showFullBoundary, onToggleFullBoundary, onToggleVertex, onToggleVertexLabel, onResetVertex,
  highlightedId
}) => {
  return (
    <div className="border-b border-gray-200">
        <div className="p-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Inequalities</h2>
            <button onClick={onAdd} className="p-1 hover:bg-gray-200 rounded text-purple-600" title="Add Inequality">
                <Plus size={16} />
            </button>
        </div>
        
        <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 space-y-3">
             <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input 
                    type="checkbox" checked={showIntersection}
                    onChange={(e) => onToggleIntersection(e.target.checked)}
                    className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                />
                Show Intersection Region Only
            </label>
            {showIntersection && (
                <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input 
                        type="checkbox" checked={!showFullBoundary}
                        onChange={(e) => onToggleFullBoundary(!e.target.checked)}
                        className="rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                    />
                    Clip Boundaries to Perimeter
                </label>
            )}
        </div>
        
        <div className="p-2 space-y-2">
            {inequalities.map(ineq => {
                const isHighlighted = highlightedId === `ineq-${ineq.id}`;
                const trimmed = ineq.expression.trim();
                const parsedComplex = ineq.type === 'complex' && trimmed ? parseComplexLocus(trimmed) : null;
                const parsedLinear = ineq.type === 'linear' && trimmed ? parseAdvancedInequality(trimmed) : [];
                let isValid = true;
                let invalidHint = 'Check expression syntax';
                if (trimmed) {
                    if (ineq.type === 'linear') {
                        isValid = parsedLinear.length > 0;
                        invalidHint = 'Try e.g. 2x + y <= 6 or 1 < x + y < 5';
                    } else if (ineq.type === 'complex') {
                        isValid = parsedComplex !== null;
                        invalidHint = 'Try e.g. |z-1| < 2, |z-1| <= |z-3|, or Arg(z) = pi/4';
                    } else {
                        try {
                            const { plotExpression } = preprocessMathExpression(trimmed);
                            if (!plotExpression.trim()) {
                                isValid = false;
                            } else {
                                math.compile(plotExpression);
                            }
                        } catch {
                            isValid = false;
                        }
                        invalidHint = ineq.type === 'x' ? 'Enter a valid x value or expression' : 'Check expression syntax (e.g. matching parentheses)';
                    }
                }

                let boundaryLabel: string;
                if (ineq.type === 'linear') {
                    boundaryLabel = 'Sandwich / Linear Mode';
                } else if (ineq.type === 'complex') {
                    if (!parsedComplex) {
                        boundaryLabel = 'Complex Locus Mode';
                    } else if (parsedComplex.type === 'sector' && parsedComplex.operator1 && parsedComplex.operator2) {
                        const s1 = parsedComplex.operator1 === '<' ? 'Dashed' : 'Solid';
                        const s2 = parsedComplex.operator2 === '<' ? 'Dashed' : 'Solid';
                        boundaryLabel = s1 === s2 ? `${s1} Boundaries` : `${s1} / ${s2} Boundaries`;
                    } else if (parsedComplex.operator === '=') {
                        boundaryLabel = 'Solid Locus';
                    } else {
                        boundaryLabel = ['<', '>'].includes(parsedComplex.operator) ? 'Dashed Boundary' : 'Solid Boundary';
                    }
                } else {
                    boundaryLabel = ['<', '>'].includes(ineq.operator) ? 'Dashed Boundary' : 'Solid Boundary';
                }

                return (
                    <div
                        key={ineq.id}
                        id={`sidebar-ineq-${ineq.id}`}
                        className={`bg-white border rounded-md p-3 shadow-sm transition-all duration-300 ${
                            isHighlighted
                                ? 'border-purple-500 ring-2 ring-purple-400 bg-purple-50/40'
                                : 'border-gray-200 hover:border-purple-300'
                        }`}
                    >
                        <div className="flex items-center gap-2 mb-2">
                            <select 
                                value={ineq.type}
                                onChange={(e) => onUpdate(ineq.id, { type: e.target.value as InequalityType })}
                                className="bg-gray-50 border border-gray-300 rounded text-[10px] font-bold px-1 py-1 shrink-0 uppercase tracking-tight"
                            >
                                <option value="y">y</option>
                                <option value="x">x</option>
                                <option value="linear">ADV</option>
                                <option value="complex">CPLX</option>
                            </select>
                            {ineq.type !== 'linear' && ineq.type !== 'complex' && (
                                <select 
                                    value={ineq.operator}
                                    onChange={(e) => onUpdate(ineq.id, { operator: e.target.value as any })}
                                    className="bg-gray-50 border border-gray-300 rounded text-sm font-mono px-1 py-1 shrink-0"
                                >
                                    <option value="<">&lt;</option>
                                    <option value="<=">≤</option>
                                    <option value=">">&gt;</option>
                                    <option value=">=">≥</option>
                                </select>
                            )}
                            <input 
                                type="text" 
                                value={ineq.expression}
                                onChange={(e) => onUpdate(ineq.id, { expression: e.target.value })}
                                placeholder={ineq.type === 'complex' ? '|z-1|<2 or Arg(z)=pi/4' : ineq.type === 'linear' ? 'm < ax+by < n' : ineq.type === 'x' ? 'constant' : 'f(x)'}
                                className={`flex-1 min-w-0 border rounded px-2 py-1 text-sm focus:outline-none ${
                                    !isValid
                                        ? 'border-red-300 bg-red-50/30 focus:border-red-500'
                                        : 'border-gray-300 focus:border-purple-500'
                                }`}
                            />
                            <button onClick={() => onUpdate(ineq.id, { visible: !ineq.visible })} className="text-gray-400 hover:text-gray-600 shrink-0" title={ineq.visible ? 'Hide' : 'Show'}>
                                {ineq.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                            </button>
                            <button onClick={() => onRemove(ineq.id)} className="text-gray-400 hover:text-red-500 shrink-0" title="Remove">
                                <Trash2 size={16} />
                            </button>
                        </div>
                        {!isValid && (
                            <div className="flex items-center gap-1 text-[10px] text-red-600 mb-2">
                                <AlertCircle size={11} className="shrink-0" />
                                <span>{invalidHint}</span>
                            </div>
                        )}
                        <div className="flex items-center gap-3">
                            <input 
                                type="color" value={ineq.color}
                                onChange={(e) => onUpdate(ineq.id, { color: e.target.value })}
                                className="w-8 h-8 p-0 border-0 rounded cursor-pointer shrink-0"
                                disabled={showIntersection}
                                style={{ opacity: showIntersection ? 0.3 : 1 }}
                            />
                            <span className="text-[10px] text-gray-400 italic">
                                {boundaryLabel}
                            </span>
                        </div>
                    </div>
                );
            })}
        </div>

        {showIntersection && vertices.length > 0 && (
            <div className="p-4 bg-gray-50 border-t border-gray-200">
                <h3 className="text-[10px] font-bold text-gray-400 uppercase mb-2">Region Corners</h3>
                <div className="space-y-1">
                    {vertices.map(v => {
                        const isVertHighlighted = highlightedId === `vertex-${v.id}`;
                        return (
                            <div
                                key={v.id}
                                id={`sidebar-vertex-${v.id}`}
                                className={`flex items-center justify-between text-xs bg-white border p-1.5 rounded group transition-all duration-300 ${
                                    isVertHighlighted
                                        ? 'border-purple-500 ring-2 ring-purple-400 bg-purple-50/40'
                                        : 'border-gray-100'
                                }`}
                            >
                                <span className="font-mono text-gray-600 truncate flex-1">{v.label}</span>
                                <div className="flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => onResetVertex(v.id)} className="text-gray-400 hover:text-blue-500" title="Reset Label Offset">
                                        <RefreshCcw size={10} />
                                    </button>
                                    <button onClick={() => onToggleVertexLabel(v.id)} className={`${v.showLabel ? 'text-purple-500' : 'text-gray-300'} hover:text-purple-700`} title="Toggle Coordinate Label">
                                        <Type size={12} />
                                    </button>
                                    <button onClick={() => onToggleVertex(v.id)} className={`${v.visible ? 'text-blue-500' : 'text-gray-300'} hover:text-blue-700`} title="Toggle Corner Point">
                                        {v.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        )}
    </div>
  );
};
