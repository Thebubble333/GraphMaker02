import React from 'react';
import { TexEngine } from './textRenderer';

type LabelSegment =
  | { kind: 'math'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'accent'; accent: 'bar' | 'hat'; inner: string }
  | { kind: 'sim' }
  | { kind: 'space'; em: number };

const REL_START_RE = /^(\s*)(=|<|>|\\leq|\\geq|\\neq|\\approx)/;

function parseMathChunk(chunk: string, out: LabelSegment[]) {
  // Matches \bar{...}, \hat{...}, \mathrm{...}, \text{...}, \sim, or colon followed by space
  const tokenRe = /\\(bar|hat|mathrm|text)\{([^}]*)\}|\\sim\b|:\s+/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushMath = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    // If previous segment was an accent (e.g. \bar{x}) and this chunk starts with =, <, >, etc.,
    // preserve symmetric TeX relational spacing before the operator.
    const prev = out[out.length - 1];
    if (prev && prev.kind === 'accent' && REL_START_RE.test(trimmed)) {
      out.push({ kind: 'space', em: 0.24 });
    }
    out.push({ kind: 'math', text: trimmed });
  };

  while ((match = tokenRe.exec(chunk)) !== null) {
    if (match.index > lastIndex) {
      pushMath(chunk.slice(lastIndex, match.index));
    }
    const full = match[0];
    if (full.startsWith(':')) {
      out.push({ kind: 'math', text: ':' });
      out.push({ kind: 'space', em: 0.28 });
    } else if (full === '\\sim') {
      out.push({ kind: 'sim' });
    } else {
      const cmd = match[1];
      const arg = match[2];
      if (cmd === 'bar' || cmd === 'hat') {
        out.push({ kind: 'accent', accent: cmd, inner: arg });
      } else {
        // \mathrm{...} or \text{...} rendered upright in text mode
        out.push({ kind: 'text', text: arg });
      }
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < chunk.length) {
    pushMath(chunk.slice(lastIndex));
  }
}

function parseMixedLabel(input: string): LabelSegment[] {
  const segments: LabelSegment[] = [];
  const parts = input.split('$');
  parts.forEach((part, idx) => {
    if (!part) return;
    const isMath = idx % 2 === 1;
    if (isMath) {
      parseMathChunk(part, segments);
    } else {
      segments.push({ kind: 'text', text: part });
    }
  });
  return segments;
}

interface MeasuredSegment {
  seg: LabelSegment;
  width: number;
  ascent: number;
  descent: number;
  padLeft: number;
  padRight: number;
}

function measureSegments(
  texEngine: TexEngine,
  text: string,
  fontSize: number
): { items: MeasuredSegment[]; totalWidth: number; maxAscent: number; maxDescent: number } {
  const segs = parseMixedLabel(text);
  const items: MeasuredSegment[] = [];
  let totalWidth = 0;
  let maxAscent = fontSize * 0.65;
  let maxDescent = fontSize * 0.15;

  for (const seg of segs) {
    if (seg.kind === 'space') {
      const w = seg.em * fontSize;
      items.push({ seg, width: w, ascent: 0, descent: 0, padLeft: 0, padRight: 0 });
      totalWidth += w;
    } else if (seg.kind === 'sim') {
      const m = texEngine.measure('~', fontSize, 'text');
      const pad = fontSize * 0.24;
      items.push({
        seg,
        width: m.width,
        ascent: m.ascent,
        descent: m.descent,
        padLeft: pad,
        padRight: pad
      });
      totalWidth += m.width + pad * 2;
      maxAscent = Math.max(maxAscent, m.ascent);
      maxDescent = Math.max(maxDescent, m.descent);
    } else if (seg.kind === 'accent') {
      const m = texEngine.measure(seg.inner, fontSize, 'math');
      const extraAsc = seg.accent === 'hat' ? fontSize * 0.28 : fontSize * 0.18;
      const asc = m.ascent + extraAsc;
      items.push({
        seg,
        width: m.width,
        ascent: asc,
        descent: m.descent,
        padLeft: 0,
        padRight: fontSize * 0.04
      });
      totalWidth += m.width + fontSize * 0.04;
      maxAscent = Math.max(maxAscent, asc);
      maxDescent = Math.max(maxDescent, m.descent);
    } else {
      const mode = seg.kind === 'math' ? 'math' : 'text';
      const m = texEngine.measure(seg.text, fontSize, mode);
      items.push({
        seg,
        width: m.width,
        ascent: m.ascent,
        descent: m.descent,
        padLeft: 0,
        padRight: 0
      });
      totalWidth += m.width;
      maxAscent = Math.max(maxAscent, m.ascent);
      maxDescent = Math.max(maxDescent, m.descent);
    }
  }

  return { items, totalWidth, maxAscent, maxDescent };
}

export function measureNormalLabel(
  texEngine: TexEngine,
  text: string,
  fontSize: number
): { width: number; height: number; ascent: number; descent: number } {
  const { totalWidth, maxAscent, maxDescent } = measureSegments(texEngine, text, fontSize);
  return {
    width: totalWidth,
    height: maxAscent + maxDescent,
    ascent: maxAscent,
    descent: maxDescent
  };
}

/**
 * Renders mixed text + math labels with full support for \bar{...}, \hat{...},
 * \sim, \mathrm{...}, and \text{...} on top of TexEngine.
 */
export function renderNormalLabel(
  texEngine: TexEngine,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color: string,
  align: 'start' | 'middle' | 'end' = 'start',
  hasBackground: boolean = false
): React.ReactNode[] {
  const { items, totalWidth, maxAscent, maxDescent } = measureSegments(texEngine, text, fontSize);

  let startX = x;
  if (align === 'middle') startX -= totalWidth / 2;
  else if (align === 'end') startX -= totalWidth;

  const els: React.ReactNode[] = [];
  if (hasBackground && totalWidth > 0) {
    els.push(
      React.createElement('rect', {
        key: `nl-bg-${x.toFixed(1)}-${y.toFixed(1)}`,
        x: startX - 2.5,
        y: y - maxAscent - 2,
        width: totalWidth + 5,
        height: maxAscent + maxDescent + 4,
        rx: 2,
        fill: '#ffffff',
        fillOpacity: 0.88
      })
    );
  }

  let cursorX = startX;
  items.forEach((item, idx) => {
    const seg = item.seg;
    cursorX += item.padLeft;

    if (seg.kind === 'math') {
      els.push(
        React.createElement(
          'g',
          { key: `nl-m-${idx}` },
          texEngine.renderToSVG(seg.text, cursorX, y, fontSize, color, 'start', false, 'math')
        )
      );
    } else if (seg.kind === 'text') {
      els.push(
        React.createElement(
          'g',
          { key: `nl-t-${idx}` },
          texEngine.renderToSVG(seg.text, cursorX, y, fontSize, color, 'start', false, 'text')
        )
      );
    } else if (seg.kind === 'sim') {
      els.push(
        React.createElement(
          'g',
          { key: `nl-sim-${idx}` },
          texEngine.renderToSVG('~', cursorX, y, fontSize, color, 'start', false, 'text')
        )
      );
    } else if (seg.kind === 'accent') {
      const m = texEngine.measure(seg.inner, fontSize, 'math');
      const isTall = /[A-Z0-9bdfhklt]/.test(seg.inner);
      const glyphTop = y - (isTall ? fontSize * 0.72 : fontSize * 0.50);
      const italicShift = fontSize * 0.08;
      const strokeW = Math.max(0.8, fontSize * 0.062);

      els.push(
        React.createElement(
          'g',
          { key: `nl-acc-${idx}` },
          texEngine.renderToSVG(seg.inner, cursorX, y, fontSize, color, 'start', false, 'math')
        )
      );

      if (seg.accent === 'bar') {
        const barY = glyphTop - fontSize * 0.09;
        els.push(
          React.createElement('line', {
            key: `nl-bar-${idx}`,
            x1: cursorX + italicShift,
            y1: barY,
            x2: cursorX + m.width + italicShift * 0.6,
            y2: barY,
            stroke: color,
            strokeWidth: strokeW,
            strokeLinecap: 'round'
          })
        );
      } else {
        const cx = cursorX + m.width / 2 + italicShift;
        const halfW = Math.max(m.width * 0.42, fontSize * 0.22);
        const baseY = glyphTop - fontSize * 0.05;
        const peakY = baseY - fontSize * 0.16;
        els.push(
          React.createElement('path', {
            key: `nl-hat-${idx}`,
            d: `M ${(cx - halfW).toFixed(2)} ${baseY.toFixed(2)} L ${cx.toFixed(2)} ${peakY.toFixed(2)} L ${(cx + halfW).toFixed(2)} ${baseY.toFixed(2)}`,
            fill: 'none',
            stroke: color,
            strokeWidth: strokeW,
            strokeLinecap: 'round',
            strokeLinejoin: 'round'
          })
        );
      }
    }

    cursorX += item.width + item.padRight;
  });

  return els;
}
