import { Page } from '../../types';
import {
  resolveToolSpec,
  resolveToolByAppId,
  normalizeToolPayload,
  syncWindowAndConfig
} from './toolRegistry';
import { validateToolPayload, ValidationIssue } from './validator';

export interface ParsedAIRequest {
  slug: string;
  page: Page;
  appId: string;
  payload: Record<string, any> | null;
}

export interface AIDeepLinkDiagnostics {
  url: string;
  toolParam: string | null;
  resolvedSlug: string | null;
  rawConfigParam: string | null;
  parsedPayload: Record<string, any> | null;
  issues: ValidationIssue[];
}

interface ShareableToolMeta {
  slug: string;
  aliases: string[];
  page: Page;
  appId: string;
  isAITool: boolean;
}

const EXTRA_SHAREABLE_TOOLS: ShareableToolMeta[] = [
  {
    slug: 'normal-distributions',
    aliases: ['normal', 'normal-distribution', 'NormalDistributions', 'Normal Distributions'],
    page: Page.NormalDistributions,
    appId: 'NormalDistributions',
    isAITool: false
  },
  {
    slug: 'unit-circle',
    aliases: ['unitcircle', 'UnitCircle', 'Unit Circle'],
    page: Page.UnitCircle,
    appId: 'UnitCircle',
    isAITool: false
  }
];

function resolveShareableTool(identifier: string): ShareableToolMeta | undefined {
  const aiSpec = resolveToolSpec(identifier);
  if (aiSpec) {
    return {
      slug: aiSpec.slug,
      aliases: aiSpec.aliases,
      page: aiSpec.page,
      appId: aiSpec.appId,
      isAITool: true
    };
  }
  const norm = identifier.trim().toLowerCase();
  return EXTRA_SHAREABLE_TOOLS.find(
    (t) =>
      t.slug === norm ||
      t.appId.toLowerCase() === norm ||
      t.page.toLowerCase() === norm ||
      t.aliases.some((a) => a.toLowerCase() === norm)
  );
}

function resolveShareableToolByAppId(appId: string): ShareableToolMeta | undefined {
  const aiSpec = resolveToolByAppId(appId);
  if (aiSpec) {
    return {
      slug: aiSpec.slug,
      aliases: aiSpec.aliases,
      page: aiSpec.page,
      appId: aiSpec.appId,
      isAITool: true
    };
  }
  return EXTRA_SHAREABLE_TOOLS.find((t) => t.appId === appId);
}

export const AI_HYDRATE_EVENT = 'graphmaker-ai-hydrate';
export const AI_DIAGNOSTICS_EVENT = 'graphmaker-ai-diagnostics';

interface PendingHydrationEntry {
  payload: Record<string, any>;
  mode: 'ai' | 'share';
}

interface ActiveToolStateProvider {
  appId: string;
  getCurrentState: () => any;
  getInitialState: () => any;
}

let pendingHydrations: Record<string, PendingHydrationEntry> = {};
let activeDeepLinkUrlParsed = false;
let latestDiagnostics: AIDeepLinkDiagnostics | null = null;
let activeToolProvider: ActiveToolStateProvider | null = null;

export function registerActiveToolState(
  appId: string,
  getCurrentState: () => any,
  getInitialState: () => any
): () => void {
  const entry: ActiveToolStateProvider = { appId, getCurrentState, getInitialState };
  activeToolProvider = entry;
  return () => {
    if (activeToolProvider === entry) {
      activeToolProvider = null;
    }
  };
}

export function getAIDeepLinkDiagnostics(): AIDeepLinkDiagnostics | null {
  return latestDiagnostics;
}

function setDiagnostics(diag: AIDeepLinkDiagnostics | null) {
  latestDiagnostics = diag;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AI_DIAGNOSTICS_EVENT, { detail: diag }));
  }
}

function base64UrlEncode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function isPlainObject(val: unknown): val is Record<string, any> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Computes a minimal recursive diff of `current` relative to `initial` so shared
 * URLs stay compact and easy for humans or AI to inspect and edit.
 * Skips oversized embedded data URIs (e.g. uploaded background images > 4KB).
 */
function computeStateDiff(current: any, initial: any): any {
  if (current === initial) return undefined;
  if (typeof current === 'string' && current.startsWith('data:') && current.length > 4096) {
    return undefined;
  }
  if (!isPlainObject(current) || !isPlainObject(initial)) {
    try {
      if (JSON.stringify(current) === JSON.stringify(initial)) return undefined;
    } catch {
      // fall through
    }
    return current;
  }

  const diff: Record<string, any> = {};
  let hasChanges = false;
  for (const key of Object.keys(current)) {
    const val = current[key];
    // Avoid embedding large base64 background images directly in the URL
    if (key === 'bgImage' && isPlainObject(val) && typeof val.url === 'string' && val.url.startsWith('data:') && val.url.length > 4096) {
      continue;
    }
    const sub = computeStateDiff(val, initial[key]);
    if (sub !== undefined) {
      diff[key] = sub;
      hasChanges = true;
    }
  }
  return hasChanges ? diff : undefined;
}

/**
 * Recursively merges a partial share-link snapshot onto a tool's base default state
 * while preserving exact arrays and user-dragged coordinates/offsets.
 */
function deepMergeState(base: any, patch: any): any {
  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return patch !== undefined ? patch : base;
  }
  const result: Record<string, any> = { ...base };
  for (const [key, val] of Object.entries(patch)) {
    if (val === undefined) continue;
    if (isPlainObject(val) && isPlainObject(result[key])) {
      result[key] = deepMergeState(result[key], val);
    } else {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Decodes either plain JSON string or Base64URL-encoded JSON (with optional `b64:` prefix).
 */
export function decodeConfigParam(raw: string | null): Record<string, any> | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();

  // 1. Explicit b64: prefix
  if (trimmed.startsWith('b64:')) {
    try {
      const jsonStr = base64UrlDecode(trimmed.slice(4));
      const parsed = JSON.parse(jsonStr);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  // 2. Plain JSON (preferred for human/LLM readability)
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  // 3. Fallback: try raw Base64URL
  try {
    const jsonStr = base64UrlDecode(trimmed);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Encodes a GitHub Pages deep-link URL for any tool and configuration payload.
 */
export function encodeDeepLinkUrl(
  baseUrl: string,
  toolIdentifier: string,
  payload?: Record<string, any>,
  options?: { source?: 'share' | 'ai' }
): string {
  const spec = resolveShareableTool(toolIdentifier);
  if (!spec) {
    throw new Error(`Unknown GraphMaker tool: "${toolIdentifier}"`);
  }

  const normalizedBase = baseUrl.replace(/\?.*$/, '').replace(/#.*$/, '');
  const params = new URLSearchParams();
  params.set('tool', spec.slug);

  if (payload && Object.keys(payload).length > 0) {
    const jsonStr = JSON.stringify(payload);
    if (jsonStr.length <= 1200) {
      params.set('config', jsonStr);
    } else {
      params.set('config', `b64:${base64UrlEncode(jsonStr)}`);
    }
  }

  if (options?.source === 'share') {
    params.set('src', 'share');
  }

  return `${normalizedBase}?${params.toString()}`;
}

/**
 * Generates a compact, editable shareable URL for whichever graphing tool is currently active.
 * Works across browsers, later sessions, and AI round-tripping.
 */
export function buildActiveToolShareUrl(baseUrl?: string): string | null {
  if (!activeToolProvider) return null;
  const spec = resolveShareableToolByAppId(activeToolProvider.appId);
  if (!spec) return null;

  const current = activeToolProvider.getCurrentState();
  const initial = activeToolProvider.getInitialState();
  const diff = computeStateDiff(current, initial);
  const payload = isPlainObject(diff) ? diff : {};

  const resolvedBase =
    baseUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '');

  return encodeDeepLinkUrl(resolvedBase, spec.slug, payload, { source: 'share' });
}

function extractRawUrlParams(): {
  toolParam: string | null;
  configParam: string | null;
  srcParam: string | null;
} {
  if (typeof window === 'undefined') return { toolParam: null, configParam: null, srcParam: null };

  const params = new URLSearchParams(window.location.search);
  let toolParam = params.get('tool') || params.get('page');
  let configParam = params.get('config') || params.get('data');
  let srcParam = params.get('src');

  // Also support hash query params (#?tool=... or #tool=...)
  if (!toolParam && !configParam && window.location.hash) {
    const hashStr = window.location.hash.replace(/^#\??/, '');
    const hashParams = new URLSearchParams(hashStr);
    toolParam = hashParams.get('tool') || hashParams.get('page');
    configParam = hashParams.get('config') || hashParams.get('data');
    srcParam = hashParams.get('src');
  }

  return { toolParam, configParam, srcParam };
}

/**
 * Parses URL search/hash parameters in the browser to determine if an AI deep-link is active.
 */
export function parseCurrentUrlAIRequest(): ParsedAIRequest | null {
  if (typeof window === 'undefined') return null;

  const { toolParam, configParam } = extractRawUrlParams();
  if (!toolParam) return null;
  const spec = resolveShareableTool(toolParam);
  if (!spec) return null;

  const payload = decodeConfigParam(configParam);
  return {
    slug: spec.slug,
    page: spec.page,
    appId: spec.appId,
    payload
  };
}

/**
 * Seeds the hydration bus once on initial browser page load if URL parameters are present.
 * Also validates any incoming deep-link payload and stores diagnostics if issues are found.
 */
export function initAIUrlHydration(): Page | null {
  if (activeDeepLinkUrlParsed) return null;
  activeDeepLinkUrlParsed = true;

  if (typeof window === 'undefined') return null;
  const { toolParam, configParam, srcParam } = extractRawUrlParams();
  if (!toolParam && !configParam) return null;

  const url = window.location.href;
  const issues: ValidationIssue[] = [];
  const isShareSnapshot = srcParam === 'share';

  if (!toolParam) {
    issues.push({
      severity: 'error',
      path: 'tool',
      message: 'Deep-link URL included a "config" parameter without a "tool" slug (e.g. ?tool=function-grapher&config=...).'
    });
    setDiagnostics({
      url,
      toolParam: null,
      resolvedSlug: null,
      rawConfigParam: configParam,
      parsedPayload: decodeConfigParam(configParam),
      issues
    });
    return null;
  }

  const spec = resolveShareableTool(toolParam);
  if (!spec) {
    issues.push({
      severity: 'error',
      path: 'tool',
      message: `Unknown tool slug "${toolParam}". See /llms.txt for valid tool slugs.`
    });
    setDiagnostics({
      url,
      toolParam,
      resolvedSlug: null,
      rawConfigParam: configParam,
      parsedPayload: decodeConfigParam(configParam),
      issues
    });
    return null;
  }

  let payload: Record<string, any> | null = null;
  if (configParam && configParam.trim()) {
    payload = decodeConfigParam(configParam);
    if (!payload) {
      issues.push({
        severity: 'error',
        path: 'config',
        message: 'Could not parse the "config" parameter as valid JSON or Base64URL-encoded JSON (check URL encoding and matching braces).'
      });
    } else if (!isShareSnapshot && spec.isAITool) {
      const validation = validateToolPayload(spec.slug, payload);
      issues.push(...validation.issues);
    }
  }

  if (issues.length > 0) {
    setDiagnostics({
      url,
      toolParam,
      resolvedSlug: spec.slug,
      rawConfigParam: configParam,
      parsedPayload: payload,
      issues
    });
  } else {
    setDiagnostics(null);
  }

  if (payload) {
    pendingHydrations[spec.appId] = {
      payload,
      mode: isShareSnapshot ? 'share' : 'ai'
    };
  }
  return spec.page;
}

/**
 * Queues a payload for a tool and dispatches a live hydration event if that tool is already mounted.
 */
export function dispatchAIHydration(toolIdentifier: string, payload: Record<string, any>) {
  const spec = resolveShareableTool(toolIdentifier);
  if (!spec) return;

  pendingHydrations[spec.appId] = { payload, mode: 'ai' };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(AI_HYDRATE_EVENT, {
        detail: { appId: spec.appId, slug: spec.slug, payload }
      })
    );
  }
}

function hydrateSharePayload<T>(slug: string, rawPayload: Record<string, any>, baseState: T): T {
  const clonedBase = JSON.parse(JSON.stringify(baseState));
  const merged = deepMergeState(clonedBase, rawPayload);

  // Fill gentle defaults if an AI appended simplified items to a shared Function Grapher link
  if (slug === 'function-grapher') {
    if (Array.isArray(merged.points)) {
      merged.points = merged.points.map((p: any, idx: number) => ({
        id: p.id || `pt-${idx + 1}`,
        color: '#000000',
        size: 4,
        style: 'filled',
        label: '',
        showLabel: true,
        customLabelOffset: { x: 0, y: 0 },
        visible: true,
        ...p
      }));
    }
    if (Array.isArray(merged.arrows)) {
      merged.arrows = merged.arrows.map((a: any, idx: number) => ({
        id: a.id || `arr-${idx + 1}`,
        color: '#000000',
        strokeWidth: 1.5,
        lineType: 'solid',
        headStyle: 'end',
        headSize: 8,
        curve: 0,
        visible: true,
        ...a
      }));
    }
  }

  syncWindowAndConfig(merged, rawPayload);
  return merged as T;
}

/**
 * Consumes any pending AI or share-link hydration payload for a given useHistory appId
 * and merges it onto the tool's base default state.
 */
export function consumeAIHydration<T>(appId: string, baseState: T): T | null {
  const entry = pendingHydrations[appId];
  if (!entry) return null;

  delete pendingHydrations[appId];
  const spec = resolveShareableToolByAppId(appId);
  if (!spec) return null;

  if (entry.mode === 'share' || !spec.isAITool) {
    return hydrateSharePayload(spec.slug, entry.payload, baseState);
  }

  return normalizeToolPayload(spec.slug, entry.payload, baseState as Record<string, any>) as T;
}

/**
 * Merges a live event payload for a mounted tool without clearing unrelated pending tools.
 */
export function mergeLiveAIHydration<T>(appId: string, payload: Record<string, any>, baseState: T): T | null {
  const spec = resolveShareableToolByAppId(appId);
  if (!spec) return null;
  if (!spec.isAITool) {
    return hydrateSharePayload(spec.slug, payload, baseState);
  }
  return normalizeToolPayload(spec.slug, payload, baseState as Record<string, any>) as T;
}
