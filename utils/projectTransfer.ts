import {
  decodeConfigParam,
  deflateBase64UrlDecode,
  deflateBase64UrlEncode,
  extractRawUrlParamsFromSearchAndHash,
  getActiveToolProvider,
  HydrationMode,
  navigateAndHydrateTool,
  resolveShareableTool,
  resolveShareableToolByAppId
} from './ai/urlState';

export const PROJECT_TXT_START_MARKER = '---GRAPHMAKER-DATA-START---';
export const PROJECT_TXT_END_MARKER = '---GRAPHMAKER-DATA-END---';
export const PROJECT_TXT_PREFIX = 'GM2:';
export const TRANSFER_TOAST_EVENT = 'graphmaker-transfer-toast';

export interface TransferToastPayload {
  type: 'success' | 'error' | 'info';
  message: string;
}

export function notifyProjectTransfer(toast: TransferToastPayload) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TRANSFER_TOAST_EVENT, { detail: toast }));
  }
}

export interface ParsedProjectTransfer {
  ok: true;
  toolSlug: string;
  toolName: string;
  appId: string;
  payload: Record<string, any>;
  mode: HydrationMode;
}

export interface ProjectTransferError {
  ok: false;
  error: string;
}

export type ProjectTransferParseResult = ParsedProjectTransfer | ProjectTransferError;

export interface ProjectImportResult {
  ok: boolean;
  toolName?: string;
  toolSlug?: string;
  switchedTool?: boolean;
  error?: string;
}

function wrapLines(str: string, width = 100): string {
  const lines: string[] = [];
  for (let i = 0; i < str.length; i += width) {
    lines.push(str.slice(i, i + width));
  }
  return lines.join('\n');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Builds a compact, portable plain-text (.txt) GraphMaker project file.
 * Preserves the complete state (including any uploaded background images or large datasets).
 */
export function buildProjectTxtContent(
  appId: string,
  version: number,
  data: any
): { content: string; filename: string; byteLength: number } {
  const spec = resolveShareableToolByAppId(appId);
  const toolSlug = spec?.slug || appId.toLowerCase();
  const toolName = spec?.name || appId;

  const envelope = {
    app: appId,
    tool: toolSlug,
    version,
    data
  };

  const compressed = deflateBase64UrlEncode(JSON.stringify(envelope));
  const encodedBody = wrapLines(`${PROJECT_TXT_PREFIX}${compressed}`, 100);

  const content = [
    'GraphMaker Suite Project File',
    `Tool: ${toolName} (${toolSlug})`,
    `Exported: ${new Date().toISOString()}`,
    'Upload this .txt file on any page of GraphMaker Suite to reopen and edit.',
    '',
    PROJECT_TXT_START_MARKER,
    encodedBody,
    PROJECT_TXT_END_MARKER,
    ''
  ].join('\n');

  const byteLength = new TextEncoder().encode(content).length;
  return {
    content,
    filename: `${toolSlug}-project.txt`,
    byteLength
  };
}

/**
 * Builds a human-readable .json GraphMaker project file.
 */
export function buildProjectJsonContent(
  appId: string,
  version: number,
  data: any,
  customFilename?: string
): { content: string; filename: string; byteLength: number } {
  const spec = resolveShareableToolByAppId(appId);
  const toolSlug = spec?.slug || appId.toLowerCase();
  const envelope = {
    app: appId,
    tool: toolSlug,
    version,
    data
  };
  const content = JSON.stringify(envelope, null, 2);
  const byteLength = new TextEncoder().encode(content).length;
  const filename =
    customFilename && customFilename.trim()
      ? customFilename.endsWith('.json')
        ? customFilename
        : `${customFilename}.json`
      : `${toolSlug}-project.json`;
  return { content, filename, byteLength };
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getActiveToolProjectSizeEstimate(): {
  txtBytes: number;
  jsonBytes: number;
  toolSlug: string;
  toolName: string;
} | null {
  const provider = getActiveToolProvider();
  if (!provider) return null;
  const spec = resolveShareableToolByAppId(provider.appId);
  const data = provider.getCurrentState();
  const txt = buildProjectTxtContent(provider.appId, provider.version, data);
  const json = buildProjectJsonContent(provider.appId, provider.version, data);
  return {
    txtBytes: txt.byteLength,
    jsonBytes: json.byteLength,
    toolSlug: spec?.slug || provider.appId,
    toolName: spec?.name || provider.appId
  };
}

export function exportActiveToolProject(format: 'txt' | 'json' = 'txt'): boolean {
  const provider = getActiveToolProvider();
  if (!provider) return false;

  const data = provider.getCurrentState();
  if (format === 'txt') {
    const { content, filename } = buildProjectTxtContent(provider.appId, provider.version, data);
    triggerFileDownload(content, filename, 'text/plain;charset=utf-8');
    return true;
  }

  const { content, filename } = buildProjectJsonContent(provider.appId, provider.version, data);
  triggerFileDownload(content, filename, 'application/json;charset=utf-8');
  return true;
}

function tryParseUrlString(text: string): ProjectTransferParseResult | null {
  const trimmed = text.trim();
  let search = '';
  let hash = '';

  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch) {
    try {
      const parsedUrl = new URL(urlMatch[0]);
      search = parsedUrl.search;
      hash = parsedUrl.hash;
    } catch {
      return null;
    }
  } else if (trimmed.startsWith('?') || trimmed.startsWith('#')) {
    const hashIdx = trimmed.indexOf('#');
    if (trimmed.startsWith('?')) {
      search = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
      hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
    } else {
      hash = trimmed;
    }
  } else {
    return null;
  }

  const { toolParam, configParam, srcParam, isCompactShare } =
    extractRawUrlParamsFromSearchAndHash(search, hash);

  if (!toolParam) return null;

  const spec = resolveShareableTool(toolParam);
  if (!spec) {
    return {
      ok: false,
      error: `Unknown GraphMaker tool "${toolParam}" in link.`
    };
  }

  if (!configParam) {
    return {
      ok: true,
      toolSlug: spec.slug,
      toolName: spec.name,
      appId: spec.appId,
      payload: {},
      mode: 'share'
    };
  }

  const payload = decodeConfigParam(configParam);
  if (!payload) {
    return {
      ok: false,
      error:
        'Could not decode that GraphMaker link — it may have been cut off or corrupted when copied.'
    };
  }

  return {
    ok: true,
    toolSlug: spec.slug,
    toolName: spec.name,
    appId: spec.appId,
    payload,
    mode: isCompactShare || srcParam === 'share' ? 'share' : 'ai'
  };
}

function parseEnvelopeObject(
  parsed: any,
  fallbackAppId?: string
): ProjectTransferParseResult {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Project data must be a valid GraphMaker object.' };
  }

  // Case 1: Standard GraphMaker export envelope { app, tool?, version?, data }
  if (parsed.data !== undefined && (parsed.app || parsed.tool)) {
    const spec =
      (parsed.app && resolveShareableToolByAppId(String(parsed.app))) ||
      (parsed.tool && resolveShareableTool(String(parsed.tool))) ||
      (parsed.app && resolveShareableTool(String(parsed.app)));

    if (!spec) {
      return {
        ok: false,
        error: `Unrecognized GraphMaker tool "${parsed.tool || parsed.app}" in project file.`
      };
    }

    return {
      ok: true,
      toolSlug: spec.slug,
      toolName: spec.name,
      appId: spec.appId,
      payload: parsed.data,
      mode: 'full'
    };
  }

  // Case 2: Gallery / AI payload envelope { tool, payload }
  if (parsed.tool && parsed.payload && typeof parsed.payload === 'object') {
    const spec = resolveShareableTool(String(parsed.tool));
    if (!spec) {
      return {
        ok: false,
        error: `Unrecognized GraphMaker tool "${parsed.tool}" in project file.`
      };
    }
    return {
      ok: true,
      toolSlug: spec.slug,
      toolName: spec.name,
      appId: spec.appId,
      payload: parsed.payload,
      mode: 'ai'
    };
  }

  // Case 3: Raw tool state JSON when imported directly into an active tool
  if (fallbackAppId) {
    const spec = resolveShareableToolByAppId(fallbackAppId);
    if (spec) {
      return {
        ok: true,
        toolSlug: spec.slug,
        toolName: spec.name,
        appId: spec.appId,
        payload: parsed,
        mode: 'full'
      };
    }
  }

  return {
    ok: false,
    error: 'This file is missing GraphMaker tool metadata. Export a .txt or .json file from any tool first.'
  };
}

/**
 * Parses a GraphMaker .txt project file, .json project file, bare GM2 token, or shareable URL.
 */
export function parseProjectTransferText(
  rawText: string,
  fallbackAppId?: string
): ProjectTransferParseResult {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'The file or pasted text is empty.' };
  }

  // 1. Check for ---GRAPHMAKER-DATA-START--- ... ---GRAPHMAKER-DATA-END--- block
  const startIdx = trimmed.indexOf(PROJECT_TXT_START_MARKER);
  if (startIdx >= 0) {
    const afterStart = trimmed.slice(startIdx + PROJECT_TXT_START_MARKER.length);
    const endIdx = afterStart.indexOf(PROJECT_TXT_END_MARKER);
    const body = (endIdx >= 0 ? afterStart.slice(0, endIdx) : afterStart).replace(/\s+/g, '');
    if (body.startsWith(PROJECT_TXT_PREFIX)) {
      try {
        const jsonStr = deflateBase64UrlDecode(body.slice(PROJECT_TXT_PREFIX.length));
        const parsed = JSON.parse(jsonStr);
        return parseEnvelopeObject(parsed, fallbackAppId);
      } catch {
        return {
          ok: false,
          error: 'Could not decode the GraphMaker .txt file. Make sure the file was not modified or truncated.'
        };
      }
    }
  }

  // 2. Bare GM2:... token (possibly line-wrapped)
  const gm2Match = trimmed.match(/GM2:([A-Za-z0-9_\-\s]+)/);
  if (gm2Match) {
    try {
      const compactToken = gm2Match[1].replace(/\s+/g, '');
      const jsonStr = deflateBase64UrlDecode(compactToken);
      const parsed = JSON.parse(jsonStr);
      return parseEnvelopeObject(parsed, fallbackAppId);
    } catch {
      return {
        ok: false,
        error: 'Could not decode that GM2 project code. Check that the full text was copied.'
      };
    }
  }

  // 3. Shareable hyperlink (either pasted directly or saved inside a .txt file)
  const urlParsed = tryParseUrlString(trimmed);
  if (urlParsed) {
    return urlParsed;
  }

  // 4. Plain JSON (.json file or pasted JSON)
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parseEnvelopeObject(parsed, fallbackAppId);
    } catch {
      return {
        ok: false,
        error: 'Could not parse JSON. Check that the file is a valid GraphMaker .txt or .json export.'
      };
    }
  }

  return {
    ok: false,
    error: 'Unrecognized format. Upload a GraphMaker .txt or .json project file, or paste a GraphMaker share link.'
  };
}

/**
 * Parses and loads a GraphMaker project from text (file contents or pasted link/code),
 * automatically navigating to the right tool if needed.
 */
export function importProjectFromText(
  rawText: string,
  fallbackAppId?: string
): ProjectImportResult {
  const parsed = parseProjectTransferText(rawText, fallbackAppId);
  if (!parsed.ok) {
    const errResult = parsed as ProjectTransferError;
    return { ok: false, error: errResult.error };
  }

  return navigateAndHydrateTool(parsed.toolSlug, parsed.payload, parsed.mode);
}

/**
 * Reads an uploaded .txt or .json File and loads it into the appropriate GraphMaker tool.
 */
export async function importProjectFromFile(
  file: File,
  fallbackAppId?: string
): Promise<ProjectImportResult> {
  try {
    const text = await file.text();
    return importProjectFromText(text, fallbackAppId);
  } catch {
    return { ok: false, error: 'Could not read the selected file.' };
  }
}
