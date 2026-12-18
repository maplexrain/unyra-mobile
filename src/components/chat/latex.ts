import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';

export interface RenderedLatex {
  /** SVG markup containing currentColor fills so the caller can recolor it. */
  xml: string;
  widthEm: number;
  heightEm: number;
  depthEm: number;
}

export type MathSegment =
  | { type: 'text'; text: string }
  | { type: 'math'; tex: string; display: boolean };

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const texJax = new TeX({ packages: AllPackages });
const svgJax = new SVG({ fontCache: 'local' });
const html = mathjax.document('', { InputJax: texJax, OutputJax: svgJax });

const CACHE_LIMIT = 400;
const cache = new Map<string, RenderedLatex | null>();

function cleanSvg(inner: string, viewBox: string): string {
  const body = inner
    .replace(/\sdata-mml-node="[^"]*"/g, '')
    .replace(/\sdata-c="[^"]*"/g, '')
    .replace(/\saria-hidden="[^"]*"/g, '')
    .replace(/\srole="[^"]*"/g, '')
    .replace(/\sfocusable="[^"]*"/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${viewBox}">${body}</svg>`;
}

export function renderLatex(source: string, display: boolean): RenderedLatex | null {
  const tex = source.trim();
  if (!tex) return null;
  const key = `${display ? 'D' : 'I'}:${tex}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  let result: RenderedLatex | null = null;
  try {
    const node = html.convert(tex, { display, em: 16, ex: 8 });
    const raw = adaptor.outerHTML(node) ?? '';
    const svgMatch = /<svg\b[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/i.exec(raw);
    if (svgMatch) {
      const viewBox = svgMatch[1]!;
      const box = viewBox.trim().split(/\s+/).map(Number);
      if (box.length === 4 && box.every((n) => Number.isFinite(n))) {
        const [, minY, vbWidth, vbHeight] = box as [number, number, number, number];
        if (vbWidth > 0 && vbHeight > 0) {
          result = {
            xml: cleanSvg(svgMatch[2]!, viewBox),
            widthEm: vbWidth / 1000,
            heightEm: vbHeight / 1000,
            depthEm: Math.max(0, (minY + vbHeight) / 1000),
          };
        }
      }
    }
  } catch {
    result = null;
  }

  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, result);
  return result;
}

function findUnescaped(text: string, needle: string, from: number, stopAtNewline: boolean): number {
  let i = from;
  while (i < text.length) {
    if (stopAtNewline && text[i] === '\n') return -1;
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text.startsWith(needle, i)) return i;
    i += 1;
  }
  return -1;
}

/**
 * Splits markdown-ish text into plain text and LaTeX segments. Supports `$...$`, `$$...$$`,
 * `\(...\)` and `\[...\]`; fenced inline code spans and escaped dollars are left untouched.
 */
export function splitMathSegments(source: string): MathSegment[] {
  const segments: MathSegment[] = [];
  if (!source) return segments;
  let text = '';
  const pushText = () => {
    if (text) {
      segments.push({ type: 'text', text });
      text = '';
    }
  };
  const pushMath = (tex: string, display: boolean) => {
    const trimmed = tex.trim();
    if (!trimmed) {
      text += display ? `$$${tex}$$` : `$${tex}$`;
      return;
    }
    pushText();
    segments.push({ type: 'math', tex: trimmed, display });
  };

  let i = 0;
  while (i < source.length) {
    const ch = source[i]!;
    if (ch === '`') {
      const end = source.indexOf('`', i + 1);
      if (end > i) {
        text += source.slice(i, end + 1);
        i = end + 1;
        continue;
      }
    }
    if (ch === '\\') {
      const next = source[i + 1];
      if (next === '$') {
        text += '$';
        i += 2;
        continue;
      }
      if (next === '(') {
        const end = source.indexOf('\\)', i + 2);
        if (end >= 0) {
          const inner = source.slice(i + 2, end);
          if (inner.trim()) {
            pushMath(inner, false);
            i = end + 2;
            continue;
          }
        }
      }
      if (next === '[') {
        const end = source.indexOf('\\]', i + 2);
        if (end >= 0) {
          const inner = source.slice(i + 2, end);
          if (inner.trim()) {
            pushMath(inner, true);
            i = end + 2;
            continue;
          }
        }
      }
      text += ch;
      i += 1;
      continue;
    }
    if (ch === '$') {
      if (source[i + 1] === '$') {
        const end = findUnescaped(source, '$$', i + 2, false);
        if (end > i + 1) {
          const inner = source.slice(i + 2, end);
          if (inner.trim()) {
            pushMath(inner, true);
            i = end + 2;
            continue;
          }
        }
      } else {
        const first = source[i + 1];
        if (first && !/\s/.test(first)) {
          const end = findUnescaped(source, '$', i + 1, true);
          if (end > i + 1) {
            const inner = source.slice(i + 1, end);
            const beforeClose = source[end - 1];
            if (beforeClose && !/\s/.test(beforeClose)) {
              pushMath(inner, false);
              i = end + 1;
              continue;
            }
          }
        }
      }
      text += '$';
      i += 1;
      continue;
    }
    text += ch;
    i += 1;
  }
  pushText();
  return segments;
}