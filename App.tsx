
import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import HomePage from './pages/Home';
import FunctionGrapher from './pages/FunctionGrapher';
import InequalityGrapher from './pages/InequalityGrapher';
import NumberLine from './pages/NumberLine';
import BoxPlots from './pages/BoxPlots';
import Histograms from './pages/Histograms';
import ScatterPlots from './pages/ScatterPlots';
import StemAndLeaf from './pages/StemAndLeaf';
import VisualQuartiles from './pages/VisualQuartiles';
import PieCharts from './pages/PieCharts';
import SegmentedBarCharts from './pages/SegmentedBarCharts';
import BarCharts from './pages/BarCharts';
import BoxBuilder from './pages/BoxBuilder';
import ShapeBuilder from './pages/ShapeBuilder';
import TreeDiagrams from './pages/TreeDiagrams';
import FrequencyTables from './pages/FrequencyTables';
import DotPlots from './pages/DotPlots';
import NetworkGrapher from './pages/NetworkGrapher';
import VennDiagrams from './pages/VennDiagrams';
import NormalDistributions from './pages/NormalDistributions';
import UnitCircle from './pages/UnitCircle';
import Calibration from './pages/developer/Calibration';
import TextCalibration from './pages/developer/TextCalibration';
import SurdTuningPage from './pages/developer/SurdTuningPage';
import PlotterTuningPage from './pages/developer/PlotterTuningPage';
import BracketTuningPage from './pages/developer/BracketTuningPage';
import ExportTestPage from './pages/developer/ExportTestPage';
import { Page } from './types';

import { ErrorBoundary } from './components/ErrorBoundary';
import { AIDeepLinkBanner } from './components/AIDeepLinkBanner';
import { useUISettings } from './hooks/useUISettings';
import { initAIUrlHydration, NAVIGATE_TOOL_EVENT } from './utils/ai/urlState';
import { TRANSFER_TOAST_EVENT, TransferToastPayload } from './utils/projectTransfer';
import { registerBrowserAIBridge } from './utils/ai/browserBridge';

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>(() => initAIUrlHydration() ?? Page.Home);
  const [transferToast, setTransferToast] = useState<TransferToastPayload | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentPageRef = useRef<Page>(currentPage);
  currentPageRef.current = currentPage;
  useUISettings();

  useEffect(() => {
    registerBrowserAIBridge({
      getCurrentPage: () => currentPageRef.current,
      navigateToPage: (page) => setCurrentPage(page)
    });
  }, []);

  useEffect(() => {
    const onNavigateTool = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.page) {
        setCurrentPage(detail.page as Page);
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
        return <HomePage onNavigate={setCurrentPage} />;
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
              onClick={() => setCurrentPage(Page.Home)}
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
      <Sidebar currentPage={currentPage} onNavigate={setCurrentPage} />
      <main className="flex-1 overflow-auto">
        <ErrorBoundary>
          {renderPage()}
        </ErrorBoundary>
      </main>
      <AIDeepLinkBanner />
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
