import React from 'react';
import { TexEngine } from './textRenderer';
import { renderNormalLabel, measureNormalLabel } from './normalText';

/**
 * Normalizes trigonometry LaTeX shortcuts (\sin, \cos, \tan, \sec, ^\circ, \circ, °, \,)
 * inside $...$ math segments so teachers get crisp textbook upright operators and visible degree signs.
 * Note: MathLayoutEngine's math tokenizer omits '°', so converting degree signs inside math
 * chunks to \text{°} routes them through normalText's upright text segment renderer.
 */
export function normalizeTrigLatex(input: string): string {
  const parts = input.split('$');
  if (parts.length <= 1) {
    return input.replace(/\^\{\\circ\}|\^\\circ|\\circ/g, '°');
  }

  return parts
    .map((part, idx) => {
      const isMath = idx % 2 === 1;
      if (!isMath) {
        return part.replace(/\^\{\\circ\}|\^\\circ|\\circ/g, '°');
      }
      return part
        .replace(/\^\{\\circ\}|\^\\circ|\\circ|°/g, '\\text{°}')
        .replace(/\\(sin|cos|tan|sec|csc|cot)(?=\s*(?:\\[a-zA-Z]|[a-zA-Z0-9]))/g, '\\mathrm{$1}~')
        .replace(/\\(sin|cos|tan|sec|csc|cot)\b/g, '\\mathrm{$1}')
        .replace(/\\,/g, '~');
    })
    .join('$');
}

export function measureTrigLabel(
  texEngine: TexEngine,
  text: string,
  fontSize: number
): { width: number; height: number; ascent: number; descent: number } {
  return measureNormalLabel(texEngine, normalizeTrigLatex(text), fontSize);
}

export function renderTrigLabel(
  texEngine: TexEngine,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color: string,
  align: 'start' | 'middle' | 'end' = 'middle',
  hasBackground: boolean = false
): React.ReactNode[] {
  return renderNormalLabel(
    texEngine,
    normalizeTrigLatex(text),
    x,
    y,
    fontSize,
    color,
    align,
    hasBackground
  );
}
