import React, { useState, useRef, useEffect } from 'react';
import {
    AlignStartVertical,
    AlignCenterVertical,
    AlignEndVertical,
    AlignStartHorizontal,
    AlignCenterHorizontal,
    AlignEndHorizontal,
    AlignHorizontalDistributeCenter,
    AlignVerticalDistributeCenter,
    ChevronDown,
    LucideIcon
} from 'lucide-react';
import { AlignmentAction } from '../../utils/networkLogic';

export interface AlignActionDescriptor {
    action: AlignmentAction;
    label: string;
    shortLabel: string;
    group: 'horizontal' | 'vertical' | 'distribute';
    minSelected: number;
    Icon: LucideIcon;
}

export const ALIGN_ACTION_ITEMS: AlignActionDescriptor[] = [
    {
        action: 'align-left',
        label: 'Align Left',
        shortLabel: 'Left',
        group: 'horizontal',
        minSelected: 2,
        Icon: AlignStartVertical
    },
    {
        action: 'align-center',
        label: 'Align Centre',
        shortLabel: 'Centre',
        group: 'horizontal',
        minSelected: 2,
        Icon: AlignCenterVertical
    },
    {
        action: 'align-right',
        label: 'Align Right',
        shortLabel: 'Right',
        group: 'horizontal',
        minSelected: 2,
        Icon: AlignEndVertical
    },
    {
        action: 'align-top',
        label: 'Align Top',
        shortLabel: 'Top',
        group: 'vertical',
        minSelected: 2,
        Icon: AlignStartHorizontal
    },
    {
        action: 'align-middle',
        label: 'Align Middle',
        shortLabel: 'Middle',
        group: 'vertical',
        minSelected: 2,
        Icon: AlignCenterHorizontal
    },
    {
        action: 'align-bottom',
        label: 'Align Bottom',
        shortLabel: 'Bottom',
        group: 'vertical',
        minSelected: 2,
        Icon: AlignEndHorizontal
    },
    {
        action: 'distribute-horizontal',
        label: 'Distribute Horizontally',
        shortLabel: 'Horizontal',
        group: 'distribute',
        minSelected: 3,
        Icon: AlignHorizontalDistributeCenter
    },
    {
        action: 'distribute-vertical',
        label: 'Distribute Vertically',
        shortLabel: 'Vertical',
        group: 'distribute',
        minSelected: 3,
        Icon: AlignVerticalDistributeCenter
    }
];

interface NetworkAlignDropdownProps {
    selectedCount: number;
    onAlign: (action: AlignmentAction) => void;
}

export const NetworkAlignDropdown: React.FC<NetworkAlignDropdownProps> = ({
    selectedCount,
    onAlign
}) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const handlePointerDown = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('mousedown', handlePointerDown);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('mousedown', handlePointerDown);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    const canAlign = selectedCount >= 2;

    const horizontalItems = ALIGN_ACTION_ITEMS.filter(i => i.group === 'horizontal');
    const verticalItems = ALIGN_ACTION_ITEMS.filter(i => i.group === 'vertical');
    const distributeItems = ALIGN_ACTION_ITEMS.filter(i => i.group === 'distribute');

    const renderMenuItem = (item: AlignActionDescriptor) => {
        const disabled = selectedCount < item.minSelected;
        const Icon = item.Icon;
        return (
            <button
                key={item.action}
                type="button"
                disabled={disabled}
                onClick={() => {
                    onAlign(item.action);
                    setOpen(false);
                }}
                title={
                    disabled
                        ? `Select at least ${item.minSelected} vertices to ${item.label.toLowerCase()}`
                        : item.label
                }
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center gap-2.5 transition-colors ${
                    disabled
                        ? 'text-gray-400 cursor-not-allowed'
                        : 'text-gray-700 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
            >
                <Icon
                    size={14}
                    className={disabled ? 'text-gray-300 shrink-0' : 'text-gray-500 shrink-0'}
                />
                <span className="flex-1 whitespace-nowrap">{item.label}</span>
                {disabled && item.minSelected === 3 && selectedCount === 2 && (
                    <span className="text-[10px] text-gray-400">3+</span>
                )}
            </button>
        );
    };

    return (
        <div ref={containerRef} className="relative flex items-center border-l pl-2">
            <button
                type="button"
                onClick={() => setOpen(prev => !prev)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                    open
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-300 shadow-xs'
                        : canAlign
                        ? 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50 shadow-xs'
                        : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200/70'
                }`}
                title="Align and distribute selected vertices (Shift+click or drag to select multiple)"
            >
                <AlignStartVertical size={13} />
                <span>Align</span>
                {canAlign && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-semibold leading-none">
                        {selectedCount}
                    </span>
                )}
                <ChevronDown size={12} className="opacity-70" />
            </button>

            {open && (
                <div className="absolute left-2 top-full mt-1.5 z-50 w-56 bg-white border border-gray-200 rounded-lg shadow-xl py-1.5 select-none">
                    <div className="px-3 py-1 border-b border-gray-100 mb-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-700">
                            Align &amp; Distribute
                        </div>
                        <div className="text-[10px] text-gray-400 mt-0.5">
                            {selectedCount === 0
                                ? 'Drag a box or Shift+click 2+ vertices'
                                : selectedCount === 1
                                ? '1 vertex selected — select 1+ more'
                                : `${selectedCount} vertices selected`}
                        </div>
                    </div>

                    <div className="py-0.5">{horizontalItems.map(renderMenuItem)}</div>
                    <div className="my-1 border-t border-gray-100" />
                    <div className="py-0.5">{verticalItems.map(renderMenuItem)}</div>
                    <div className="my-1 border-t border-gray-100" />
                    <div className="py-0.5">{distributeItems.map(renderMenuItem)}</div>
                </div>
            )}
        </div>
    );
};

interface NetworkAlignPanelProps {
    selectedCount: number;
    onAlign: (action: AlignmentAction) => void;
}

export const NetworkAlignPanel: React.FC<NetworkAlignPanelProps> = ({
    selectedCount,
    onAlign
}) => {
    const horizontalItems = ALIGN_ACTION_ITEMS.filter(i => i.group === 'horizontal');
    const verticalItems = ALIGN_ACTION_ITEMS.filter(i => i.group === 'vertical');
    const distributeItems = ALIGN_ACTION_ITEMS.filter(i => i.group === 'distribute');

    const renderButton = (item: AlignActionDescriptor) => {
        const disabled = selectedCount < item.minSelected;
        const Icon = item.Icon;
        return (
            <button
                key={item.action}
                type="button"
                disabled={disabled}
                onClick={() => onAlign(item.action)}
                title={
                    disabled
                        ? `Select at least ${item.minSelected} vertices to ${item.label.toLowerCase()}`
                        : item.label
                }
                className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded border text-[11px] font-medium transition-colors ${
                    disabled
                        ? 'bg-gray-50 text-gray-300 border-gray-100 cursor-not-allowed'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200'
                }`}
            >
                <Icon size={14} />
                <span className="leading-none">{item.shortLabel}</span>
            </button>
        );
    };

    return (
        <div className="space-y-2.5 pt-2 border-t border-gray-100">
            <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-500 uppercase">
                    Align &amp; Distribute
                </span>
                <span className="text-[10px] text-gray-400">{selectedCount} vertices</span>
            </div>

            <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1.5">
                    {horizontalItems.map(renderButton)}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                    {verticalItems.map(renderButton)}
                </div>
            </div>

            <div className="space-y-1">
                <span className="block text-[10px] font-semibold text-gray-400 uppercase">
                    Distribute Evenly
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                    {distributeItems.map(renderButton)}
                </div>
                {selectedCount < 3 && (
                    <p className="text-[10px] text-gray-400">
                        Select 3 or more vertices to distribute evenly.
                    </p>
                )}
            </div>
        </div>
    );
};
