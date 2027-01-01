
import React, { Suspense, lazy, useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import HomePage from './pages/Home';
import { Page } from './types';

import { ErrorBoundary } from './components/ErrorBoundary';
import { useUISettings } from './hooks/useUISettings';

const AIDeepLinkBanner = lazy(() =>
  import('./components/AIDeepLinkBanner').then((m) => ({ default: m.AIDeepLinkBanner }))
);

const FunctionGrapher = lazy(() => import('./pages/FunctionGrapher'));
const InequalityGrapher = lazy(() => import('./pages/InequalityGrapher'));
const NumberLine = lazy(() => import('./pages/NumberLine'));
const BoxPlots = lazy(() => import('./pages/BoxPlots'));
const Histograms = lazy(() => import('./pages/Histograms'));
const ScatterPlots = lazy(() => import('./pages/ScatterPlots'));
const StemAndLeaf = lazy(() => import('./pages/StemAndLeaf'));
const VisualQuartiles = lazy(() => import('./pages/VisualQuartiles'));
const PieCharts = lazy(() => import('./pages/PieCharts'));
const SegmentedBarCharts = lazy(() => import('./pages/SegmentedBarCharts'));
const BarCharts = lazy(() => import('./pages/BarCharts'));
const BoxBuilder = lazy(() => import('./pages/BoxBuilder'));
const ShapeBuilder = lazy(() => import('./pages/ShapeBuilder'));
const TreeDiagrams = lazy(() => import('./pages/TreeDiagrams'));
const FrequencyTables = lazy(() => import('./pages/FrequencyTables'));
const DotPlots = lazy(() => import('./pages/DotPlots'));
const NetworkGrapher = lazy(() => import('./pages/NetworkGrapher'));
const VennDiagrams = lazy(() => import('./pages/VennDiagrams'));
const NormalDistributions = lazy(() => import('./pages/NormalDistributions'));
const UnitCircle = lazy(() => import('./pages/UnitCircle'));
const Calibration = lazy(() => import('./pages/developer/Calibration'));
const TextCalibration = lazy(() => import('./pages/developer/TextCalibration'));
const SurdTuningPage = lazy(() => import('./pages/developer/SurdTuningPage'));
const PlotterTuningPage = lazy(() => import('./pages/developer/PlotterTuningPage'));
const BracketTuningPage = lazy(() => import('./pages/developer/BracketTuningPage'));
const ExportTestPage = lazy(() => import('./pages/developer/ExportTestPage'));

const NAVIGATE_TOOL_EVENT = 'graphmaker-navigate-tool';
const TRANSFER_TOAST_EVENT = 'graphmaker-transfer-toast';

const PAGE_STORAGE_APP_ID: Partial<Record<Page, string>> = {
  [Page.FunctionGrapher]: 'FunctionGrapher',
  [Page.InequalityGrapher]: 'InequalityGrapher',
  [Page.NumberLine]: 'NumberLine',
  [Page.BoxPlots]: 'box-plots',
  [Page.Histograms]: 'histograms',
  [Page.ScatterPlots]: 'scatter-plots',
  [Page.StemAndLeaf]: 'stem-and-leaf',
  [Page.VisualQuartiles]: 'visual-quartiles',
  [Page.PieCharts]: 'pie-charts',
  [Page.SegmentedBars]: 'segmented-bar-charts',
  [Page.BarCharts]: 'bar-charts',
  [Page.DotPlots]: 'dot-plots',
  [Page.FrequencyTables]: 'frequency-tables',
  [Page.NetworkGrapher]: 'NetworkGrapher',
  [Page.VennDiagrams]: 'VennDiagrams',
  [Page.TreeDiagrams]: 'TreeDiagrams',
  [Page.ShapeBuilder]: 'ShapeBuilderV2',
  [Page.BoxBuilder]: 'BoxBuilder',
  [Page.NormalDistributions]: 'NormalDistributions',
  [Page.UnitCircle]: 'UnitCircle'
};

interface TransferToastPayload {
  type: 'success' | 'error' | 'info';
  message: string;
}

const PAGE_TO_SLUG: Partial<Record<Page, string>> = {
  [Page.FunctionGrapher]: 'function-grapher',
  [Page.InequalityGrapher]: 'inequality-grapher',
  [Page.NumberLine]: 'number-line',
  [Page.BoxPlots]: 'box-plots',
  [Page.Histograms]: 'histograms',
  [Page.ScatterPlots]: 'scatter-plots',
  [Page.StemAndLeaf]: 'stem-and-leaf',
  [Page.VisualQuartiles]: 'visual-quartiles',
  [Page.PieCharts]: 'pie-charts',
  [Page.SegmentedBars]: 'segmented-bar-charts',
  [Page.BarCharts]: 'bar-charts',
  [Page.DotPlots]: 'dot-plots',
  [Page.FrequencyTables]: 'frequency-tables',
  [Page.NetworkGrapher]: 'network-grapher',
  [Page.VennDiagrams]: 'venn-diagrams',
  [Page.TreeDiagrams]: 'tree-diagrams',
  [Page.ShapeBuilder]: 'shape-builder',
  [Page.BoxBuilder]: 'box-builder',
  [Page.NormalDistributions]: 'normal-distributions',
  [Page.UnitCircle]: 'unit-circle',
  [Page.DeveloperCalibration]: 'dev-calibration',
  [Page.TextCalibration]: 'dev-text-calibration',
  [Page.SurdTuning]: 'dev-surd-tuning',
  [Page.BracketTuning]: 'dev-bracket-tuning',
  [Page.PlotterTuning]: 'dev-plotter-tuning',
  [Page.ExportTest]: 'dev-export-test'
};

const SLUG_TO_PAGE: Record<string, Page> = Object.entries(PAGE_TO_SLUG).reduce(
  (acc, [page, slug]) => {
    if (slug) acc[slug] = page as Page;
    return acc;
  },
  {} as Record<string, Page>
);

function getInitialPageFromUrl(): Page {
  if (typeof window === 'undefined') return Page.Home;
  try {
    const params = new URLSearchParams(window.location.search);
    const toolParam = (params.get('tool') || params.get('t') || params.get('page') || '').trim().toLowerCase();
    if (toolParam && SLUG_TO_PAGE[toolParam]) {
      return SLUG_TO_PAGE[toolParam];
    }
  } catch {
    // Ignore malformed URLs
  }
  return Page.Home;
}

function hasUrlDeepLinkParams(): boolean {
  if (typeof window === 'undefined') return false;
  const combined = `${window.location.search}${window.location.hash}`;
  return /(?:[?&#])(config|data|z)=/i.test(combined);
}

const App: React.FC = () => {
  const [hasDeepLink] = useState<boolean>(() => hasUrlDeepLinkParams());
  const [currentPage, setCurrentPage] = useState<Page>(() => getInitialPageFromUrl());
  const [transferToast, setTransferToast] = useState<TransferToastPayload | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentPageRef = useRef<Page>(currentPage);
  currentPageRef.current = currentPage;
  useUISettings();

  const navigateToPage = (page: Page, historyMode: 'push' | 'replace' | 'none' = 'push') => {
    setCurrentPage(page);
    if (typeof window === 'undefined' || historyMode === 'none') return;
    try {
      const url = new URL(window.location.href);
      const slug = PAGE_TO_SLUG[page];
      if (slug) {
        url.searchParams.set('tool', slug);
      } else {
        url.searchParams.delete('tool');
        url.searchParams.delete('t');
        url.searchParams.delete('page');
      }
      // Clear deep-link payload params when user explicitly navigates away
      if (historyMode === 'push') {
        url.searchParams.delete('z');
        url.searchParams.delete('config');
        url.searchParams.delete('data');
        if (url.hash && /tool=|config=|data=|z=/i.test(url.hash)) {
          url.hash = '';
        }
      }
      const nextHref = `${url.pathname}${url.search}${url.hash}`;
      const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextHref !== currentHref) {
        if (historyMode === 'replace') {
          window.history.replaceState({ page }, '', nextHref);
        } else {
          window.history.pushState({ page }, '', nextHref);
        }
      }
    } catch {
      // Ignore history API restrictions
    }
  };

  // Sync browser Back/Forward buttons
  useEffect(() => {
    const onPopState = () => {
      const next = getInitialPageFromUrl();
      setCurrentPage(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate deep-link URL params on demand without pulling mathjs into Home boot
  useEffect(() => {
    if (!hasDeepLink) return;
    let cancelled = false;
    import('./utils/ai/urlState').then(({ initAIUrlHydration }) => {
      if (cancelled) return;
      const targetPage = initAIUrlHydration();
      if (targetPage) {
        navigateToPage(targetPage, 'replace');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasDeepLink]);

  // Register window.GraphMakerAI after initial paint so cold startup stays fast
  useEffect(() => {
    const timer = setTimeout(() => {
      import('./utils/ai/browserBridge').then(({ registerBrowserAIBridge }) => {
        registerBrowserAIBridge({
          getCurrentPage: () => currentPageRef.current,
          navigateToPage: (page) => navigateToPage(page, 'replace')
        });
      });
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onNavigateTool = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.page) {
        navigateToPage(detail.page as Page, 'push');
      }
    };
    const onTransferToast = (event: Event) => {
      const detail = (event as CustomEvent).detail as TransferToastPayload | undefined;
      if (!detail?.message) return;
      setTransferToast(detail);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setTransferToast(null), 4000);
    };
    window.addEventListener(NAVIGATE_TOOL_EVENT, onNavigateTool);
    window.addEventListener(TRANSFER_TOAST_EVENT, onTransferToast);
    return () => {
      window.removeEventListener(NAVIGATE_TOOL_EVENT, onNavigateTool);
      window.removeEventListener(TRANSFER_TOAST_EVENT, onTransferToast);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const renderPage = () => {
    switch (currentPage) {
      case Page.Home:
        return <HomePage onNavigate={(p) => navigateToPage(p, 'push')} />;
      case Page.FunctionGrapher:
        return <FunctionGrapher />;
      case Page.InequalityGrapher:
        return <InequalityGrapher />;
      case Page.NumberLine:
        return <NumberLine />;
      case Page.BoxPlots:
        return <BoxPlots />;
      case Page.Histograms:
        return <Histograms />;
      case Page.ScatterPlots:
        return <ScatterPlots />;
      case Page.StemAndLeaf:
        return <StemAndLeaf />;
      case Page.VisualQuartiles:
        return <VisualQuartiles />;
      case Page.PieCharts:
        return <PieCharts />;
      case Page.SegmentedBars:
        return <SegmentedBarCharts />;
      case Page.BarCharts:
        return <BarCharts />;
      case Page.BoxBuilder:
        return <BoxBuilder />;
      case Page.ShapeBuilder:
        return <ShapeBuilder />;
      case Page.TreeDiagrams:
        return <TreeDiagrams />;
      case Page.FrequencyTables:
        return <FrequencyTables />;
      case Page.DotPlots:
        return <DotPlots />;
      case Page.NetworkGrapher:
        return <NetworkGrapher />;
      case Page.VennDiagrams:
        return <VennDiagrams />;
      case Page.NormalDistributions:
        return <NormalDistributions />;
      case Page.UnitCircle:
        return <UnitCircle />;
      case Page.DeveloperCalibration:
        return <Calibration />;
      case Page.TextCalibration:
        return <TextCalibration />;
      case Page.SurdTuning:
        return <SurdTuningPage />;
      case Page.BracketTuning:
        return <BracketTuningPage />;
      case Page.PlotterTuning:
        return <PlotterTuningPage />;
      case Page.ExportTest:
        return <ExportTestPage />;
      default:
        return (
          <div className="p-8 text-center text-gray-500">
            <h2 className="text-2xl font-bold mb-4">{currentPage}</h2>
            <p>This tool is under construction in the React migration.</p>
            <button 
              onClick={() => navigateToPage(Page.Home, 'push')}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Back to Home
            </button>
          </div>
        );
    }
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      <Sidebar currentPage={currentPage} onNavigate={(p) => navigateToPage(p, 'push')} />
      <main className="flex-1 overflow-auto">
        <ErrorBoundary
          resetKey={currentPage}
          toolName={currentPage !== Page.Home ? currentPage : undefined}
          onResetToolData={
            PAGE_STORAGE_APP_ID[currentPage]
              ? () => {
                  const appId = PAGE_STORAGE_APP_ID[currentPage];
                  if (!appId) return;
                  try {
                    localStorage.removeItem(`ais_state_${appId}`);
                  } catch {
                    // Ignore storage errors
                  }
                  window.dispatchEvent(new CustomEvent(TRANSFER_TOAST_EVENT, {
                    detail: {
                      type: 'info',
                      message: `Cleared saved local data for ${currentPage}.`
                    }
                  }));
                }
              : undefined
          }
          onBackToHome={currentPage !== Page.Home ? () => navigateToPage(Page.Home, 'push') : undefined}
        >
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                Loading tool…
              </div>
            }
          >
            {renderPage()}
          </Suspense>
        </ErrorBoundary>
      </main>
      {hasDeepLink && (
        <Suspense fallback={null}>
          <AIDeepLinkBanner />
        </Suspense>
      )}
      {transferToast && (
        <div
          role="status"
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-lg border shadow-lg text-xs font-medium transition-all ${
            transferToast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : transferToast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-white border-gray-200 text-gray-800'
          }`}
        >
          <span>{transferToast.message}</span>
          <button
            type="button"
            onClick={() => setTransferToast(null)}
            className="opacity-60 hover:opacity-100 text-xs px-1"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
