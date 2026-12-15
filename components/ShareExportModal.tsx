import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileCode2,
  FileText,
  Link2,
  Upload,
  X
} from 'lucide-react';
import {
  ActiveToolShareInfo,
  buildActiveToolShareInfo
} from '../utils/ai/urlState';
import {
  exportActiveToolProject,
  formatBytes,
  getActiveToolProjectSizeEstimate,
  importProjectFromFile,
  importProjectFromText,
  notifyProjectTransfer
} from '../utils/projectTransfer';

interface ShareExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  fallbackExportJson?: () => void;
}

export const ShareExportModal: React.FC<ShareExportModalProps> = ({
  isOpen,
  onClose,
  fallbackExportJson
}) => {
  const [linkCopied, setLinkCopied] = useState(false);
  const [pasteValue, setPasteValue] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const shareInfo: ActiveToolShareInfo | null = useMemo(
    () => (isOpen ? buildActiveToolShareInfo() : null),
    [isOpen]
  );

  const sizeInfo = useMemo(
    () => (isOpen ? getActiveToolProjectSizeEstimate() : null),
    [isOpen]
  );

  useEffect(() => {
    if (!isOpen) return;
    setLinkCopied(false);
    setImportError(null);
    setPasteValue('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyLink = async () => {
    if (!shareInfo?.url) return;
    try {
      await navigator.clipboard.writeText(shareInfo.url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareInfo.url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const handleDownloadTxt = () => {
    const ok = exportActiveToolProject('txt');
    if (ok) {
      notifyProjectTransfer({
        type: 'success',
        message: `Downloaded ${sizeInfo?.toolSlug || 'graph'}-project.txt`
      });
    }
  };

  const handleDownloadJson = () => {
    const ok = exportActiveToolProject('json');
    if (!ok && fallbackExportJson) {
      fallbackExportJson();
      return;
    }
    if (ok) {
      notifyProjectTransfer({
        type: 'success',
        message: `Downloaded ${sizeInfo?.toolSlug || 'graph'}-project.json`
      });
    }
  };

  const handleUploadFile = async (file: File) => {
    setImportError(null);
    const res = await importProjectFromFile(file, shareInfo?.appId);
    if (res.ok) {
      notifyProjectTransfer({
        type: 'success',
        message: res.switchedTool
          ? `Opened ${res.toolName || 'project'} from ${file.name}`
          : `Loaded ${res.toolName || 'project'} from ${file.name}`
      });
      onClose();
    } else {
      setImportError(res.error || 'Could not import that file.');
    }
  };

  const handleImportPaste = () => {
    setImportError(null);
    const res = importProjectFromText(pasteValue, shareInfo?.appId);
    if (res.ok) {
      notifyProjectTransfer({
        type: 'success',
        message: res.switchedTool
          ? `Opened ${res.toolName || 'project'}`
          : `Loaded ${res.toolName || 'project'}`
      });
      onClose();
    } else {
      setImportError(res.error || 'Could not parse the pasted link or project text.');
    }
  };

  const rec = shareInfo?.recommendation || 'link';
  const fileRecommended = rec === 'file';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[1px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-export-title"
        className="w-full max-w-lg rounded-xl bg-white border border-gray-200 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-gray-50/70">
          <div>
            <h2 id="share-export-title" className="text-sm font-semibold text-gray-900">
              Share or Export Project
            </h2>
            {shareInfo && (
              <p className="text-[11px] text-gray-500 mt-0.5">{shareInfo.toolName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-200/70 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Smart Size / Format Guidance */}
          {shareInfo && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
                fileRecommended
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : rec === 'either'
                  ? 'bg-blue-50/70 border-blue-200 text-blue-950'
                  : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              }`}
            >
              {fileRecommended ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <Link2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    rec === 'either' ? 'text-blue-600' : 'text-emerald-600'
                  }`}
                />
              )}
              <div className="min-w-0">
                <div className="font-semibold">
                  {shareInfo.hasSkippedLargeAssets
                    ? 'Includes an uploaded image — .txt file recommended'
                    : fileRecommended
                    ? `Large project (${shareInfo.urlLength.toLocaleString()} chars) — .txt file recommended`
                    : rec === 'either'
                    ? `Medium link (${shareInfo.urlLength.toLocaleString()} chars${
                        shareInfo.savingsPercent > 0
                          ? ` · ${shareInfo.savingsPercent}% shorter`
                          : ''
                      })`
                    : `Compact link ready (${shareInfo.urlLength.toLocaleString()} chars${
                        shareInfo.savingsPercent > 0
                          ? ` · ${shareInfo.savingsPercent}% shorter`
                          : ''
                      })`}
                </div>
                <p className="text-[11px] opacity-85 mt-0.5 leading-relaxed">
                  {shareInfo.hasSkippedLargeAssets
                    ? 'Background images are omitted from hyperlinks to keep URLs valid. Download a .txt file to preserve everything.'
                    : fileRecommended
                    ? 'Very long URLs can be truncated by browsers, Word, or chat apps. Download a .txt file to upload back to the site reliably.'
                    : rec === 'either'
                    ? 'Short enough for most browsers, or download a .txt file if you prefer sharing a file instead of a URL.'
                    : 'Compressed automatically for easy pasting into notes, emails, or documents.'}
                </p>
              </div>
            </div>
          )}

          {/* Option 1: Compact Hyperlink */}
          {shareInfo && (
            <div className="rounded-lg border border-gray-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                  <Link2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>Compact Hyperlink</span>
                </div>
                <span className="text-[11px] text-gray-500 font-mono">
                  {shareInfo.urlLength.toLocaleString()} chars
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareInfo.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 rounded-md border border-gray-300 bg-gray-50 px-2.5 py-1.5 text-[11px] font-mono text-gray-700 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    linkCopied
                      ? 'bg-emerald-600 text-white'
                      : fileRecommended
                      ? 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {linkCopied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          )}

          {/* Option 2: Download Project File (.txt / .json) */}
          <div className="rounded-lg border border-gray-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                <span>Download Project File</span>
              </div>
              <span className="text-[11px] text-gray-500">Best for larger graphs</span>
            </div>

            <p className="text-[11px] text-gray-500 leading-relaxed">
              Save a portable file you can re-upload from any page on this site to reopen and keep editing.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadTxt}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                  fileRecommended
                    ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download .txt</span>
                {sizeInfo && (
                  <span className="text-[10px] opacity-80">({formatBytes(sizeInfo.txtBytes)})</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Download .json</span>
                {sizeInfo && (
                  <span className="text-[10px] text-gray-500">({formatBytes(sizeInfo.jsonBytes)})</span>
                )}
              </button>
            </div>
          </div>

          {/* Option 3: Upload File or Paste Link / Export Text */}
          <div className="rounded-lg border border-gray-200 p-3.5 space-y-2.5 bg-gray-50/50">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
              <Upload className="w-3.5 h-3.5 text-gray-600" />
              <span>Open Saved Project (.txt, .json, or Link)</span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  void handleUploadFile(dropped);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-md border border-dashed px-3 py-3 text-center transition-colors ${
                isDraggingFile
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-gray-300 bg-white hover:border-blue-400 hover:bg-blue-50/30 text-gray-600'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.json,text/plain,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadFile(f);
                  e.target.value = '';
                }}
              />
              <div className="text-xs font-medium">
                Click to choose a <span className="font-mono">.txt</span> or{' '}
                <span className="font-mono">.json</span> file, or drop it here
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">
                Automatically switches to the matching graphing tool
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={pasteValue}
                onChange={(e) => {
                  setPasteValue(e.target.value);
                  if (importError) setImportError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && pasteValue.trim()) {
                    handleImportPaste();
                  }
                }}
                placeholder="Or paste a GraphMaker link or GM2:... text here"
                className="flex-1 min-w-0 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                disabled={!pasteValue.trim()}
                onClick={handleImportPaste}
                className={`shrink-0 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  pasteValue.trim()
                    ? 'bg-gray-800 text-white hover:bg-gray-900'
                    : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                }`}
              >
                Open
              </button>
            </div>

            {importError && (
              <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                {importError}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
