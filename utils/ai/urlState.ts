import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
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

export interface ShareableToolMeta {
  slug: string;
  name: string;
  aliases: string[];
  page: Page;
  appId: string;
  isAITool: boolean;
}

export interface ActiveToolShareInfo {
  toolSlug: string;
  toolName: string;
  appId: string;
  url: string;
  urlLength: number;
  legacyUrlLength: number;
  savingsPercent: number;
  hasSkippedLargeAssets: boolean;
  recommendation: 'link' | 'either' | 'file';
}

export const SHARE_URL_SHORT_MAX = 1500;
export const SHARE_URL_LONG_MAX = 3500;

const EXTRA_SHAREABLE_TOOLS: ShareableToolMeta[] = [
  {
    slug: 'normal-distributions',
    name: 'Normal Distributions',
    aliases: ['normal', 'normal-distribution', 'NormalDistributions', 'Normal Distributions'],
    page: Page.NormalDistributions,
    appId: 'NormalDistributions',
    isAITool: false
  },
  {
    slug: 'unit-circle',
    name: 'Unit Circle',
    aliases: ['unitcircle', 'UnitCircle', 'Unit Circle'],
    page: Page.UnitCircle,
    appId: 'UnitCircle',
    isAITool: false
  }
];

export function resolveShareableTool(identifier: string): ShareableToolMeta | undefined {
  if (!identifier || !identifier.trim()) return undefined;
  const aiSpec = resolveToolSpec(identifier);
  if (aiSpec) {
    return {
      slug: aiSpec.slug,
      name: aiSpec.name,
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

export function resolveShareableToolByAppId(appId: string): ShareableToolMeta | undefined {
  if (!appId) return undefined;
  const aiSpec = resolveToolByAppId(appId);
  if (aiSpec) {
    return {
      slug: aiSpec.slug,
      name: aiSpec.name,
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
export const NAVIGATE_TOOL_EVENT = 'graphmaker-navigate-tool';

export type HydrationMode = 'ai' | 'share' | 'full';

interface PendingHydrationEntry {
  payload: Record<string, any>;
  mode: HydrationMode;
}

export interface ActiveToolStateProvider {
  appId: string;
  version: number;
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
  getInitialState: () => any,
  version = 1
): () => void {
  const entry: ActiveToolStateProvider = { appId, version, getCurrentState, getInitialState };
  activeToolProvider = entry;
  return () => {
    if (activeToolProvider === entry) {
      activeToolProvider = null;
    }
  };
}

export function getActiveToolProvider(): ActiveToolStateProvider | null {
  return activeToolProvider;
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

export function bytesToBase64Url(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  let bin = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    bin += String.fromCharCode(...chunk);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(b64: string): Uint8Array {
  const cleaned = b64.replace(/\s+/g, '');
  const padded =
    cleaned.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((cleaned.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function base64UrlEncode(str: string): string {
  return bytesToBase64Url(strToU8(str));
}

function base64UrlDecode(b64: string): string {
  return strFromU8(base64UrlToBytes(b64));
}

export function deflateBase64UrlEncode(str: string): string {
  const compressed = deflateSync(strToU8(str), { level: 9 });
  return bytesToBase64Url(compressed);
}

export function deflateBase64UrlDecode(b64: string): string {
  const compressed = base64UrlToBytes(b64);
  const decompressed = inflateSync(compressed);
  return strFromU8(decompressed);
}

function isPlainObject(val: unknown): val is Record<string, any> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Strips IEEE-754 floating-point trailing noise (e.g. 0.30000000000000004 -> 0.3)
 * and omits undefined keys to maximize link compactness without losing meaningful precision.
 */
function sanitizeForCompactShare(val: any): any {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return val;
    if (Number.isInteger(val)) return val;
    return Number(val.toPrecision(12));
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeForCompactShare);
  }
  if (isPlainObject(val)) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined) continue;
      out[k] = sanitizeForCompactShare(v);
    }
    return out;
  }
  return val;
}

/**
 * Computes a minimal recursive diff of `current` relative to `initial` so shared
 * URLs stay compact and easy for humans or AI to inspect and edit.
 * Skips oversized embedded data URIs (e.g. uploaded background images > 4KB).
 */
function computeStateDiff(
  current: any,
  initial: any,
  meta?: { skippedLargeAssets: boolean }
): any {
  if (current === initial) return undefined;
  if (typeof current === 'string' && current.startsWith('data:') && current.length > 4096) {
    if (meta) meta.skippedLargeAssets = true;
    return undefined;
  }
  if (!isPlainObject(current) || !isPlainObject(initial)) {
    try {
      if (JSON.stringify(current) === JSON.stringify(initial)) return undefined;
    } catch {
      // fall through
    }
    return sanitizeForCompactShare(current);
  }

  const diff: Record<string, any> = {};
  let hasChanges = false;
  for (const key of Object.keys(current)) {
    const val = current[key];
    // Avoid embedding large base64 background images directly in the URL
    if (
      key === 'bgImage' &&
      isPlainObject(val) &&
      typeof val.url === 'string' &&
      val.url.startsWith('data:') &&
      val.url.length > 4096
    ) {
      if (meta) meta.skippedLargeAssets = true;
      continue;
    }
    const sub = computeStateDiff(val, initial[key], meta);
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
 * Decodes compressed (`z:`), Base64URL (`b64:`), or plain JSON config strings.
 */
export function decodeConfigParam(raw: string | null): Record<string, any> | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();

  // 1. Explicit z: prefix (raw DEFLATE + Base64URL)
  if (trimmed.startsWith('z:')) {
    try {
      const jsonStr = deflateBase64UrlDecode(trimmed.slice(2));
      const parsed = JSON.parse(jsonStr);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  // 2. Explicit b64: prefix (legacy uncompressed Base64URL)
  if (trimmed.startsWith('b64:')) {
    try {
      const jsonStr = base64UrlDecode(trimmed.slice(4));
      const parsed = JSON.parse(jsonStr);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  // 3. Plain JSON (preferred for human/LLM readability)
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }

  // 4. Fallback: try raw Base64URL, then compressed raw DEFLATE Base64URL
  try {
    const jsonStr = base64UrlDecode(trimmed);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    // fall through
  }

  try {
    const jsonStr = deflateBase64UrlDecode(trimmed);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Legacy uncompressed URL builder used only for computing compression savings metrics.
 */
function buildLegacyShareUrl(baseUrl: string, slug: string, payload: Record<string, any>): string {
  const normalizedBase = baseUrl.replace(/\?.*$/, '').replace(/#.*$/, '');
  const params = new URLSearchParams();
  params.set('tool', slug);
  if (payload && Object.keys(payload).length > 0) {
    const jsonStr = JSON.stringify(payload);
    if (jsonStr.length <= 1200) {
      params.set('config', jsonStr);
    } else {
      params.set('config', `b64:${base64UrlEncode(jsonStr)}`);
    }
  }
  params.set('src', 'share');
  return `${normalizedBase}?${params.toString()}`;
}

/**
 * Encodes a deep-link URL for any tool and configuration payload.
 * Share links (`source: 'share'`) always use compact DEFLATE compression (`?tool=<slug>&z=<b64url>`).
 * AI links stay human-readable JSON up to 1,200 chars, then compact with `config=z:<b64url>`.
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
  const hasPayload = Boolean(payload && Object.keys(payload).length > 0);

  if (options?.source === 'share') {
    if (!hasPayload) {
      return `${normalizedBase}?tool=${encodeURIComponent(spec.slug)}`;
    }
    const jsonStr = JSON.stringify(payload);
    const compressedToken = deflateBase64UrlEncode(jsonStr);
    const compressedUrl = `${normalizedBase}?tool=${encodeURIComponent(spec.slug)}&z=${compressedToken}`;

    // If an ultra-tiny payload happens to be shorter as plain JSON, pick the shorter one
    const plainParams = new URLSearchParams();
    plainParams.set('tool', spec.slug);
    plainParams.set('config', jsonStr);
    plainParams.set('src', 'share');
    const plainUrl = `${normalizedBase}?${plainParams.toString()}`;

    return compressedUrl.length <= plainUrl.length ? compressedUrl : plainUrl;
  }

  const params = new URLSearchParams();
  params.set('tool', spec.slug);

  if (hasPayload) {
    const jsonStr = JSON.stringify(payload);
    if (jsonStr.length <= 1200) {
      params.set('config', jsonStr);
    } else {
      params.set('config', `z:${deflateBase64UrlEncode(jsonStr)}`);
    }
  }

  return `${normalizedBase}?${params.toString()}`;
}

/**
 * Generates a compact shareable URL + length/compression diagnostics for whichever tool is active.
 */
export function buildActiveToolShareInfo(baseUrl?: string): ActiveToolShareInfo | null {
  if (!activeToolProvider) return null;
  const spec = resolveShareableToolByAppId(activeToolProvider.appId);
  if (!spec) return null;

  const current = activeToolProvider.getCurrentState();
  const initial = activeToolProvider.getInitialState();
  const meta = { skippedLargeAssets: false };
  const diff = computeStateDiff(current, initial, meta);
  const payload = isPlainObject(diff) ? diff : {};

  const resolvedBase =
    baseUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '');

  const url = encodeDeepLinkUrl(resolvedBase, spec.slug, payload, { source: 'share' });
  const legacyUrl = buildLegacyShareUrl(resolvedBase, spec.slug, payload);
  const urlLength = url.length;
  const legacyUrlLength = legacyUrl.length;
  const savingsPercent =
    legacyUrlLength > urlLength
      ? Math.round(((legacyUrlLength - urlLength) / legacyUrlLength) * 100)
      : 0;

  let recommendation: 'link' | 'either' | 'file' = 'link';
  if (meta.skippedLargeAssets || urlLength > SHARE_URL_LONG_MAX) {
    recommendation = 'file';
  } else if (urlLength > SHARE_URL_SHORT_MAX) {
    recommendation = 'either';
  }

  return {
    toolSlug: spec.slug,
    toolName: spec.name,
    appId: spec.appId,
    url,
    urlLength,
    legacyUrlLength,
    savingsPercent,
    hasSkippedLargeAssets: meta.skippedLargeAssets,
    recommendation
  };
}

/**
 * Generates a compact, editable shareable URL for whichever graphing tool is currently active.
 * Works across browsers, later sessions, and AI round-tripping.
 */
export function buildActiveToolShareUrl(baseUrl?: string): string | null {
  return buildActiveToolShareInfo(baseUrl)?.url ?? null;
}

export function extractRawUrlParamsFromSearchAndHash(
  search: string,
  hash: string
): {
  toolParam: string | null;
  configParam: string | null;
  srcParam: string | null;
  isCompactShare: boolean;
} {
  const params = new URLSearchParams(search);
  let toolParam = params.get('tool') || params.get('t') || params.get('page');
  let zParam = params.get('z');
  let configParam = zParam ? `z:${zParam}` : params.get('config') || params.get('data');
  let srcParam = params.get('src');
  let isCompactShare = Boolean(zParam);

  // Also support hash query params (#?tool=... or #tool=...)
  if (!toolParam && !configParam && hash) {
    const hashStr = hash.replace(/^#\??/, '');
    const hashParams = new URLSearchParams(hashStr);
    toolParam = hashParams.get('tool') || hashParams.get('t') || hashParams.get('page');
    zParam = hashParams.get('z');
    configParam = zParam ? `z:${zParam}` : hashParams.get('config') || hashParams.get('data');
    srcParam = hashParams.get('src');
    isCompactShare = Boolean(zParam);
  }

  return { toolParam, configParam, srcParam, isCompactShare };
}

function extractRawUrlParams() {
  if (typeof window === 'undefined') {
    return { toolParam: null, configParam: null, srcParam: null, isCompactShare: false };
  }
  return extractRawUrlParamsFromSearchAndHash(window.location.search, window.location.hash);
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
  const { toolParam, configParam, srcParam, isCompactShare } = extractRawUrlParams();
  if (!toolParam && !configParam) return null;

  const url = window.location.href;
  const issues: ValidationIssue[] = [];
  const isShareSnapshot = isCompactShare || srcParam === 'share';

  if (!toolParam) {
    issues.push({
      severity: 'error',
      path: 'tool',
      message:
        'Deep-link URL included a configuration parameter without a "tool" slug (e.g. ?tool=function-grapher&config=...).'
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
        message:
          'Could not decode the shared link configuration. The link may have been truncated — try exporting and uploading a .txt project file instead.'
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
export function dispatchAIHydration(
  toolIdentifier: string,
  payload: Record<string, any>,
  mode: HydrationMode = 'ai'
) {
  const spec = resolveShareableTool(toolIdentifier);
  if (!spec) return;

  pendingHydrations[spec.appId] = { payload, mode };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(AI_HYDRATE_EVENT, {
        detail: { appId: spec.appId, slug: spec.slug, payload, mode }
      })
    );
  }
}

/**
 * Navigates the app to a tool page and loads the provided payload into it.
 */
export function navigateAndHydrateTool(
  toolIdentifier: string,
  payload: Record<string, any>,
  mode: HydrationMode = 'full'
): { ok: boolean; toolName?: string; toolSlug?: string; switchedTool?: boolean; error?: string } {
  const spec = resolveShareableTool(toolIdentifier);
  if (!spec) {
    return { ok: false, error: `Unknown GraphMaker tool "${toolIdentifier}".` };
  }

  const isAlreadyActive = activeToolProvider?.appId === spec.appId;

  if (isAlreadyActive) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(AI_HYDRATE_EVENT, {
          detail: { appId: spec.appId, slug: spec.slug, payload, mode }
        })
      );
    }
    return { ok: true, toolName: spec.name, toolSlug: spec.slug, switchedTool: false };
  }

  pendingHydrations[spec.appId] = { payload, mode };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(NAVIGATE_TOOL_EVENT, {
        detail: { page: spec.page, slug: spec.slug, appId: spec.appId }
      })
    );
  }
  return { ok: true, toolName: spec.name, toolSlug: spec.slug, switchedTool: true };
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
 * Consumes any pending AI, share-link, or imported project hydration payload for a given useHistory appId
 * and merges it onto the tool's base default state (or restores directly for full project exports).
 */
export function consumeAIHydration<T>(appId: string, baseState: T): T | null {
  const entry = pendingHydrations[appId];
  if (!entry) return null;

  delete pendingHydrations[appId];
  const spec = resolveShareableToolByAppId(appId);
  if (!spec) return null;

  if (entry.mode === 'full') {
    return entry.payload as T;
  }

  if (entry.mode === 'share' || !spec.isAITool) {
    return hydrateSharePayload(spec.slug, entry.payload, baseState);
  }

  return normalizeToolPayload(spec.slug, entry.payload, baseState as Record<string, any>) as T;
}

/**
 * Merges a live event payload for a mounted tool without clearing unrelated pending tools.
 */
export function mergeLiveAIHydration<T>(
  appId: string,
  payload: Record<string, any>,
  baseState: T,
  mode: HydrationMode = 'ai'
): T | null {
  const spec = resolveShareableToolByAppId(appId);
  if (!spec) return null;
  if (mode === 'full') {
    return payload as T;
  }
  if (mode === 'share' || !spec.isAITool) {
    return hydrateSharePayload(spec.slug, payload, baseState);
  }
  return normalizeToolPayload(spec.slug, payload, baseState as Record<string, any>) as T;
}
