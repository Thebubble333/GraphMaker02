import { useState, useCallback, useEffect, useRef } from 'react';
import {
    AI_HYDRATE_EVENT,
    consumeAIHydration,
    HydrationMode,
    mergeLiveAIHydration,
    registerActiveToolState,
    resolveShareableToolByAppId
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

    // Lazy initial serialization (avoids JSON.stringify on every render)
    const initialSerializedRef = useRef<string | null>(null);
    if (initialSerializedRef.current === null) {
        initialSerializedRef.current = JSON.stringify(currentState);
    }

    const [history, setHistory] = useState<string[]>(() => [initialSerializedRef.current as string]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isDirty, setIsDirty] = useState(false);

    const historyRef = useRef<string[]>(history);
    const currentIndexRef = useRef<number>(currentIndex);
    historyRef.current = history;
    currentIndexRef.current = currentIndex;

    const lastSavedState = useRef<string | null>(initialSerializedRef.current);
    const lastCleanStateObjRef = useRef<T>(currentState);
    const isRestoring = useRef(false);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const quotaWarnedRef = useRef(false);

    const safePersist = useCallback((stateData: T) => {
        try {
            const payload = JSON.stringify({
                app: appId,
                version: version,
                data: stateData
            });
            localStorage.setItem(`ais_state_${appId}`, payload);
            quotaWarnedRef.current = false;
        } catch (e: any) {
            console.warn("Could not save state to localStorage", e);
            const isQuotaError =
                e?.name === 'QuotaExceededError' ||
                e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
                e?.code === 22 ||
                e?.code === 1014;
            if (isQuotaError && !quotaWarnedRef.current && typeof window !== 'undefined') {
                quotaWarnedRef.current = true;
                let hasEmbeddedImage = false;
                try {
                    const serialized = JSON.stringify(stateData);
                    hasEmbeddedImage = serialized.includes('data:image/');
                } catch {}
                window.dispatchEvent(new CustomEvent('graphmaker-transfer-toast', {
                    detail: {
                        type: 'error',
                        message: hasEmbeddedImage
                            ? 'Browser storage is full — large background images may not auto-save. Download a project file (.txt) to keep your work.'
                            : 'Browser storage is full — changes are kept in memory only. Download a project file (.txt) to back up your work.'
                    }
                }));
            }
        }
    }, [appId, version]);

    // Expose live & default state to the shared toolbar Share / Export controls
    useEffect(() => {
        return registerActiveToolState(
            appId,
            () => stateRef.current,
            () => JSON.parse(initialSerializedRef.current as string),
            version
        );
    }, [appId, version]);

    // Initial load: prioritize AI URL/bridge or cross-tool import hydration if active, otherwise fall back to localStorage
    useEffect(() => {
        const aiHydrated = consumeAIHydration<T>(appId, stateRef.current);
        if (aiHydrated !== null) {
            const stateStr = JSON.stringify(aiHydrated);
            historyRef.current = [stateStr];
            currentIndexRef.current = 0;
            setHistory([stateStr]);
            setCurrentIndex(0);
            lastSavedState.current = stateStr;
            lastCleanStateObjRef.current = aiHydrated;
            setIsDirty(false);

            isRestoring.current = true;
            onRestoreRef.current(aiHydrated);
            safePersist(aiHydrated);
            setTimeout(() => { isRestoring.current = false; }, 120);
            return;
        }

        const saved = localStorage.getItem(`ais_state_${appId}`);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (parsed && parsed.data !== undefined && (parsed.version === undefined || parsed.version === version)) {
                    const stateStr = JSON.stringify(parsed.data);
                    historyRef.current = [stateStr];
                    currentIndexRef.current = 0;
                    setHistory([stateStr]);
                    setCurrentIndex(0);
                    lastSavedState.current = stateStr;
                    lastCleanStateObjRef.current = parsed.data;
                    setIsDirty(false);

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
        historyRef.current = [initStr];
        currentIndexRef.current = 0;
        setHistory([initStr]);
        setCurrentIndex(0);
        lastSavedState.current = initStr;
        lastCleanStateObjRef.current = stateRef.current;
        setIsDirty(false);
    }, [appId, version, safePersist]);

    // Live hydration listener when importing a project file/link or calling window.GraphMakerAI.openTool on an already-mounted tool
    useEffect(() => {
        const handleAIHydrate = (event: Event) => {
            const detail = (event as CustomEvent).detail;
            if (!detail || detail.appId !== appId || !detail.payload) return;
            const mode: HydrationMode = detail.mode || 'ai';
            const merged = mergeLiveAIHydration<T>(
                appId,
                detail.payload,
                JSON.parse(initialSerializedRef.current as string),
                mode
            );
            if (merged !== null) {
                const prevStr = JSON.stringify(stateRef.current);
                const stateStr = JSON.stringify(merged);
                if (debounceTimer.current) clearTimeout(debounceTimer.current);
                if (prevStr !== stateStr) {
                    const nextHist = [prevStr, stateStr];
                    historyRef.current = nextHist;
                    currentIndexRef.current = 1;
                    setHistory(nextHist);
                    setCurrentIndex(1);
                } else {
                    historyRef.current = [stateStr];
                    currentIndexRef.current = 0;
                    setHistory([stateStr]);
                    setCurrentIndex(0);
                }
                lastSavedState.current = stateStr;
                lastCleanStateObjRef.current = merged;
                setIsDirty(false);
                isRestoring.current = true;
                onRestoreRef.current(merged);
                safePersist(merged);
                setTimeout(() => { isRestoring.current = false; }, 120);
            }
        };
        window.addEventListener(AI_HYDRATE_EVENT, handleAIHydrate);
        return () => window.removeEventListener(AI_HYDRATE_EVENT, handleAIHydrate);
    }, [appId, version, safePersist]);

    const takeSnapshot = useCallback(() => {
        if (isRestoring.current) return;
        
        const currentStateStr = JSON.stringify(stateRef.current);
        
        if (currentStateStr === lastSavedState.current) {
            lastCleanStateObjRef.current = stateRef.current;
            setIsDirty(false);
            return; // No change
        }

        const nextHistory = historyRef.current.slice(0, currentIndexRef.current + 1);
        nextHistory.push(currentStateStr);
        if (nextHistory.length > 50) {
            nextHistory.shift();
        }
        const nextIndex = nextHistory.length - 1;

        historyRef.current = nextHistory;
        currentIndexRef.current = nextIndex;
        setHistory(nextHistory);
        setCurrentIndex(nextIndex);
        
        lastSavedState.current = currentStateStr;
        lastCleanStateObjRef.current = stateRef.current;
        setIsDirty(false);
        
        // Auto-save to localStorage
        safePersist(JSON.parse(currentStateStr));
    }, [safePersist]);

    // Automatically detect changes and debounce a snapshot
    useEffect(() => {
        stateRef.current = currentState;
        
        if (isRestoring.current) return;

        if (currentState !== lastCleanStateObjRef.current) {
            if (debounceTimer.current) {
                clearTimeout(debounceTimer.current);
            }
            debounceTimer.current = setTimeout(() => {
                takeSnapshot();
            }, debounceMs);
            // Check dirtiness off the render path without looping on inline object literals
            try {
                const nextDirty = JSON.stringify(currentState) !== lastSavedState.current;
                setIsDirty(prev => (prev === nextDirty ? prev : nextDirty));
                if (!nextDirty) {
                    lastCleanStateObjRef.current = currentState;
                }
            } catch {
                // Ignore serialization errors for transient states
            }
        }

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
        let activeIndex = currentIndexRef.current;
        let activeHistory = historyRef.current;
        if (currentStateStr !== lastSavedState.current && !isRestoring.current) {
            activeHistory = activeHistory.slice(0, activeIndex + 1);
            activeHistory.push(currentStateStr);
            if (activeHistory.length > 50) {
                activeHistory.shift();
            }
            activeIndex = activeHistory.length - 1;
            historyRef.current = activeHistory;
            currentIndexRef.current = activeIndex;
            setHistory(activeHistory);
            setCurrentIndex(activeIndex);
            lastSavedState.current = currentStateStr;
            safePersist(JSON.parse(currentStateStr));
        }

        if (activeIndex > 0) {
            isRestoring.current = true;
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
            
            const newIndex = activeIndex - 1;
            currentIndexRef.current = newIndex;
            setCurrentIndex(newIndex);
            const stateToRestore = JSON.parse(activeHistory[newIndex]);
            lastSavedState.current = activeHistory[newIndex];
            lastCleanStateObjRef.current = stateToRestore;
            setIsDirty(false);
            onRestoreRef.current(stateToRestore);
            
            safePersist(stateToRestore);
            
            setTimeout(() => { isRestoring.current = false; }, 100);
        } else {
            lastCleanStateObjRef.current = stateRef.current;
            setIsDirty(false);
        }
    }, [safePersist]);

    const redo = useCallback(() => {
        const activeIndex = currentIndexRef.current;
        const activeHistory = historyRef.current;
        if (activeIndex < activeHistory.length - 1) {
            isRestoring.current = true;
            if (debounceTimer.current) clearTimeout(debounceTimer.current);

            const newIndex = activeIndex + 1;
            currentIndexRef.current = newIndex;
            setCurrentIndex(newIndex);
            const stateToRestore = JSON.parse(activeHistory[newIndex]);
            lastSavedState.current = activeHistory[newIndex];
            lastCleanStateObjRef.current = stateToRestore;
            setIsDirty(false);
            onRestoreRef.current(stateToRestore);
            
            safePersist(stateToRestore);
            
            setTimeout(() => { isRestoring.current = false; }, 100);
        }
    }, [safePersist]);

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
        return finalName;
    }, [appId, version, forceSnapshot]);

    const exportToFileRef = useRef(exportToFile);
    exportToFileRef.current = exportToFile;
    const appIdRef = useRef(appId);
    appIdRef.current = appId;

    // Stable global keyboard shortcuts (attach once; invoke latest undo/redo/save via refs)
    const undoRef = useRef(undo);
    const redoRef = useRef(redo);
    undoRef.current = undo;
    redoRef.current = redo;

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

            const key = e.key.toLowerCase();
            if (key === 'z' && !e.shiftKey) {
                e.preventDefault();
                undoRef.current();
            } else if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
                e.preventDefault();
                redoRef.current();
            } else if (key === 's' && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                const meta = resolveShareableToolByAppId(appIdRef.current);
                const slug = meta?.slug || appIdRef.current
                    .replace(/V\d+$/, '')
                    .replace(/([a-z])([A-Z])/g, '$1-$2')
                    .toLowerCase();
                const savedName = exportToFileRef.current(`${slug}-project.txt`);
                window.dispatchEvent(new CustomEvent('graphmaker-transfer-toast', {
                    detail: {
                        type: 'success',
                        message: `Saved ${savedName}`
                    }
                }));
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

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
        quotaWarnedRef.current = false;
        setTimeout(() => {
            forceSnapshot();
        }, 50);
    }, [appId, forceSnapshot]);
    
    return {
        forceSnapshot,
        recordNow: forceSnapshot,
        undo,
        redo,
        canUndo: currentIndex > 0 || isDirty,
        canRedo: currentIndex < history.length - 1 && history.length > 0,
        exportToFile,
        importFromFile,
        exportState: () => exportToFile(),
        importState: importFromFile,
        resetToDefaultSettings
    };
}
