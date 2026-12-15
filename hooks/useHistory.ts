import { useState, useCallback, useEffect, useRef } from 'react';
import {
    AI_HYDRATE_EVENT,
    consumeAIHydration,
    HydrationMode,
    mergeLiveAIHydration,
    registerActiveToolState
} from '../utils/ai/urlState';
import {
    buildProjectJsonContent,
    buildProjectTxtContent,
    importProjectFromFile
} from '../utils/projectTransfer';

export interface HistoryConfig<T> {
    appId: string;
    version: number;
    currentState: T;
    onRestore: (state: T) => void;
    debounceMs?: number;
}

export function useHistory<T>(
    configOrAppId: HistoryConfig<T> | string,
    maybeCurrentState?: T,
    maybeOnRestore?: (state: T) => void
) {
    const isObj = typeof configOrAppId === 'object' && configOrAppId !== null;
    const appId: string = isObj ? (configOrAppId as HistoryConfig<T>).appId : (configOrAppId as string);
    const version = isObj ? ((configOrAppId as HistoryConfig<T>).version ?? 1) : 1;
    const currentState = isObj ? (configOrAppId as HistoryConfig<T>).currentState : (maybeCurrentState as T);
    const onRestore = isObj ? (configOrAppId as HistoryConfig<T>).onRestore : (maybeOnRestore as (state: T) => void);
    const debounceMs = isObj ? ((configOrAppId as HistoryConfig<T>).debounceMs ?? 500) : 500;
    
    const stateRef = useRef(currentState);
    const onRestoreRef = useRef(onRestore);
    onRestoreRef.current = onRestore;
    const initialSerialized = useRef<string>(JSON.stringify(currentState));
    const [history, setHistory] = useState<string[]>(() => [initialSerialized.current]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const lastSavedState = useRef<string | null>(initialSerialized.current);
    const isRestoring = useRef(false);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Expose live & default state to the shared toolbar Share / Export controls
    useEffect(() => {
        return registerActiveToolState(
            appId,
            () => stateRef.current,
            () => JSON.parse(initialSerialized.current),
            version
        );
    }, [appId, version]);

    // Initial load: prioritize AI URL/bridge or cross-tool import hydration if active, otherwise fall back to localStorage
    useEffect(() => {
        const aiHydrated = consumeAIHydration<T>(appId, stateRef.current);
        if (aiHydrated !== null) {
            const stateStr = JSON.stringify(aiHydrated);
            setHistory([stateStr]);
            setCurrentIndex(0);
            lastSavedState.current = stateStr;

            isRestoring.current = true;
            onRestoreRef.current(aiHydrated);
            try {
                localStorage.setItem(`ais_state_${appId}`, JSON.stringify({
                    app: appId,
                    version: version,
                    data: aiHydrated
                }));
            } catch {}
            setTimeout(() => { isRestoring.current = false; }, 120);
            return;
        }

        const saved = localStorage.getItem(`ais_state_${appId}`);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (parsed && parsed.data !== undefined && (parsed.version === undefined || parsed.version === version)) {
                    const stateStr = JSON.stringify(parsed.data);
                    setHistory([stateStr]);
                    setCurrentIndex(0);
                    lastSavedState.current = stateStr;

                    isRestoring.current = true;
                    onRestoreRef.current(parsed.data);
                    setTimeout(() => { isRestoring.current = false; }, 100);
                    return;
                }
            } catch (e) {
                console.error("Failed to load state", e);
            }
        }
        // If no valid saved state exists in localStorage, record initial state as index 0
        const initStr = JSON.stringify(stateRef.current);
        setHistory([initStr]);
        setCurrentIndex(0);
        lastSavedState.current = initStr;
    }, [appId, version]);

    // Live hydration listener when importing a project file/link or calling window.GraphMakerAI.openTool on an already-mounted tool
    useEffect(() => {
        const handleAIHydrate = (event: Event) => {
            const detail = (event as CustomEvent).detail;
            if (!detail || detail.appId !== appId || !detail.payload) return;
            const mode: HydrationMode = detail.mode || 'ai';
            const merged = mergeLiveAIHydration<T>(
                appId,
                detail.payload,
                JSON.parse(initialSerialized.current),
                mode
            );
            if (merged !== null) {
                const prevStr = JSON.stringify(stateRef.current);
                const stateStr = JSON.stringify(merged);
                if (debounceTimer.current) clearTimeout(debounceTimer.current);
                if (prevStr !== stateStr) {
                    setHistory([prevStr, stateStr]);
                    setCurrentIndex(1);
                } else {
                    setHistory([stateStr]);
                    setCurrentIndex(0);
                }
                lastSavedState.current = stateStr;
                isRestoring.current = true;
                onRestoreRef.current(merged);
                try {
                    localStorage.setItem(`ais_state_${appId}`, JSON.stringify({
                        app: appId,
                        version: version,
                        data: merged
                    }));
                } catch {}
                setTimeout(() => { isRestoring.current = false; }, 120);
            }
        };
        window.addEventListener(AI_HYDRATE_EVENT, handleAIHydrate);
        return () => window.removeEventListener(AI_HYDRATE_EVENT, handleAIHydrate);
    }, [appId, version]);

    const takeSnapshot = useCallback(() => {
        if (isRestoring.current) return;
        
        const currentStateStr = JSON.stringify(stateRef.current);
        
        if (currentStateStr === lastSavedState.current) {
            return; // No change
        }

        setHistory(prev => {
            const newHistory = prev.slice(0, currentIndex + 1);
            newHistory.push(currentStateStr);
            if (newHistory.length > 50) {
                newHistory.shift();
                return newHistory;
            }
            return newHistory;
        });
        
        setCurrentIndex(prev => {
            const newLength = prev + 1;
            return newLength >= 50 ? 49 : newLength;
        });
        
        lastSavedState.current = currentStateStr;
        
        // Auto-save to localStorage
        try {
            localStorage.setItem(`ais_state_${appId}`, JSON.stringify({
                app: appId,
                version: version,
                data: JSON.parse(currentStateStr)
            }));
        } catch (e) {
            console.warn("Could not save state to localStorage", e);
        }
    }, [currentIndex, appId, version]);

    // Automatically detect changes and debounce a snapshot
    useEffect(() => {
        stateRef.current = currentState;
        
        if (isRestoring.current) return;

        if (debounceTimer.current) {
            clearTimeout(debounceTimer.current);
        }

        debounceTimer.current = setTimeout(() => {
            takeSnapshot();
        }, debounceMs);

        return () => {
            if (debounceTimer.current) {
                clearTimeout(debounceTimer.current);
            }
        };
    }, [currentState, takeSnapshot, debounceMs]);

    // Force snapshot for immediate actions
    const forceSnapshot = useCallback(() => {
        if (debounceTimer.current) {
            clearTimeout(debounceTimer.current);
        }
        takeSnapshot();
    }, [takeSnapshot]);

    const undo = useCallback(() => {
        // If there are unsaved changes, snapshot them first before undoing
        const currentStateStr = JSON.stringify(stateRef.current);
        let activeIndex = currentIndex;
        let activeHistory = history;
        if (currentStateStr !== lastSavedState.current) {
            if (!isRestoring.current) {
                activeHistory = activeHistory.slice(0, activeIndex + 1);
                activeHistory.push(currentStateStr);
                if (activeHistory.length > 50) {
                    activeHistory.shift();
                }
                activeIndex = activeHistory.length - 1;
                setHistory(activeHistory);
                setCurrentIndex(activeIndex);
                lastSavedState.current = currentStateStr;
                try {
                    localStorage.setItem(`ais_state_${appId}`, JSON.stringify({
                        app: appId,
                        version: version,
                        data: JSON.parse(currentStateStr)
                    }));
                } catch {}
            }
        }

        if (activeIndex > 0) {
            isRestoring.current = true;
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
            
            const newIndex = activeIndex - 1;
            setCurrentIndex(newIndex);
            const stateToRestore = JSON.parse(activeHistory[newIndex]);
            lastSavedState.current = activeHistory[newIndex];
            onRestore(stateToRestore);
            
            try {
                localStorage.setItem(`ais_state_${appId}`, JSON.stringify({
                    app: appId,
                    version: version,
                    data: stateToRestore
                }));
            } catch {}
            
            setTimeout(() => { isRestoring.current = false; }, 100);
        }
    }, [currentIndex, history, appId, version, onRestore]);

    const redo = useCallback(() => {
        if (currentIndex < history.length - 1) {
            isRestoring.current = true;
            if (debounceTimer.current) clearTimeout(debounceTimer.current);

            const newIndex = currentIndex + 1;
            setCurrentIndex(newIndex);
            const stateToRestore = JSON.parse(history[newIndex]);
            lastSavedState.current = history[newIndex];
            onRestore(stateToRestore);
            
            try {
                localStorage.setItem(`ais_state_${appId}`, JSON.stringify({
                    app: appId,
                    version: version,
                    data: stateToRestore
                }));
            } catch {}
            
            setTimeout(() => { isRestoring.current = false; }, 100);
        }
    }, [currentIndex, history, appId, version, onRestore]);

    // Global keyboard shortcuts (Ctrl+Z / Cmd+Z for Undo, Ctrl+Y / Cmd+Shift+Z for Redo)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target) {
                const tag = target.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
                    return;
                }
            }
            const isMod = e.ctrlKey || e.metaKey;
            if (!isMod) return;

            if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
                e.preventDefault();
                undo();
            } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || (e.key.toLowerCase() === 'y' && !e.shiftKey)) {
                e.preventDefault();
                redo();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [undo, redo]);

    const exportToFile = useCallback((filename?: string) => {
        forceSnapshot();
        const isTxt = typeof filename === 'string' && filename.toLowerCase().endsWith('.txt');
        const built = isTxt
            ? buildProjectTxtContent(appId, version, stateRef.current)
            : buildProjectJsonContent(appId, version, stateRef.current, filename);
        const finalName = isTxt && filename ? filename : built.filename;
        const mimeType = isTxt ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8';
        const blob = new Blob([built.content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = finalName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, [appId, version, forceSnapshot]);

    const importFromFile = useCallback((file: File) => {
        importProjectFromFile(file, appId).then((res) => {
            if (res.ok) {
                const label = res.toolName || appId;
                window.dispatchEvent(new CustomEvent('graphmaker-transfer-toast', {
                    detail: {
                        type: 'success',
                        message: res.switchedTool
                            ? `Opened ${label} project from ${file.name}`
                            : `Loaded ${label} project from ${file.name}`
                    }
                }));
            } else {
                window.dispatchEvent(new CustomEvent('graphmaker-transfer-toast', {
                    detail: {
                        type: 'error',
                        message: res.error || 'Could not import project file.'
                    }
                }));
            }
        });
    }, [appId]);

    const resetToDefaultSettings = useCallback(() => {
        try {
            localStorage.removeItem(`ais_state_${appId}`);
        } catch {}
        setTimeout(() => {
            forceSnapshot();
        }, 50);
    }, [appId, forceSnapshot]);

    const hasUnsavedChanges = lastSavedState.current !== null && JSON.stringify(currentState) !== lastSavedState.current;
    
    return {
        forceSnapshot,
        recordNow: forceSnapshot,
        undo,
        redo,
        canUndo: currentIndex > 0 || hasUnsavedChanges,
        canRedo: currentIndex < history.length - 1 && history.length > 0,
        exportToFile,
        importFromFile,
        exportState: () => exportToFile(),
        importState: importFromFile,
        resetToDefaultSettings
    };
}
