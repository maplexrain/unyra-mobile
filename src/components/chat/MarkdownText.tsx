import { memo, useMemo, useState, type ReactNode } from 'react';
import {
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors } from '../../theme';
import { LatexFormula } from './LatexFormula';
import { splitMathSegments } from './latex';

const monoFont = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

type Tone = 'default' | 'muted';

interface Palette {
  color: string;
  muted: string;
  link: string;
  codeBg: string;
  quoteBar: string;
  rule: string;
  codeColor: string;
}

const LIGHT_PALETTE: Palette = {
  color: '#16210D',
  muted: 'rgba(22,33,13,0.72)',
  link: '#1D6B3A',
  codeBg: 'rgba(0,0,0,0.07)',
  quoteBar: 'rgba(22,33,13,0.28)',
  rule: 'rgba(22,33,13,0.16)',
  codeColor: '#1E2A14',
};

const DARK_PALETTE: Palette = {
  color: colors.text,
  muted: colors.muted,
  link: colors.accent,
  codeBg: 'rgba(0,0,0,0.055)',
  quoteBar: '#C9C9C9',
  rule: '#E1E1E1',
  codeColor: colors.text,
};

function openUrl(url: string): void {
  void Linking.openURL(url).catch(() => {});
}

function isWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[A-Za-z0-9]/.test(ch));
}

function renderInline(
  source: string,
  palette: Palette,
  depth = 0,
  keyPrefix = 'i',
): ReactNode[] {
  if (!source) return [];
  if (depth > 4) return [source];
  const out: ReactNode[] = [];
  let buffer = '';
  let index = 0;
  let key = 0;
  const flush = () => {
    if (!buffer) return;
    out.push(buffer);
    buffer = '';
  };
  const nextKey = () => `${keyPrefix}-${depth}-${key++}`;

  while (index < source.length) {
    const ch = source[index]!;
    const rest = source.slice(index);

    if (ch === '`') {
      const end = source.indexOf('`', index + 1);
      if (end > index + 1) {
        flush();
        out.push(
          <Text key={nextKey()} style={[inlineStyles.code, { backgroundColor: palette.codeBg, color: palette.codeColor }]}>
            {source.slice(index + 1, end)}
          </Text>,
        );
        index = end + 1;
        continue;
      }
    }

    if (ch === '[') {
      const match = /^\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/.exec(rest);
      if (match) {
        flush();
        const label = match[1]!;
        const url = match[2]!;
        out.push(
          <Text
            key={nextKey()}
            style={[inlineStyles.link, { color: palette.link }]}
            onPress={() => openUrl(url)}
            accessibilityRole="link"
          >
            {label}
          </Text>,
        );
        index += match[0].length;
        continue;
      }
    }

    if (ch === '*' && source[index + 1] === '*') {
      const end = source.indexOf('**', index + 2);
      if (end > index + 2) {
        flush();
        out.push(
          <Text key={nextKey()} style={inlineStyles.bold}>
            {renderInline(source.slice(index + 2, end), palette, depth + 1, nextKey())}
          </Text>,
        );
        index = end + 2;
        continue;
      }
    }

    if (ch === '~' && source[index + 1] === '~') {
      const end = source.indexOf('~~', index + 2);
      if (end > index + 2) {
        flush();
        out.push(
          <Text key={nextKey()} style={inlineStyles.strike}>
            {renderInline(source.slice(index + 2, end), palette, depth + 1, nextKey())}
          </Text>,
        );
        index = end + 2;
        continue;
      }
    }

    if (
      ch === '*' ||
      (ch === '_' && !isWordChar(source[index - 1]) && !isWordChar(source[index + 1]))
    ) {
      const end = source.indexOf(ch, index + 1);
      const inner = end > index + 1 ? source.slice(index + 1, end) : '';
      if (inner && !inner.startsWith(ch) && !/\n/.test(inner)) {
        flush();
        out.push(
          <Text key={nextKey()} style={inlineStyles.italic}>
            {renderInline(inner, palette, depth + 1, nextKey())}
          </Text>,
        );
        index = end + 1;
        continue;
      }
    }

    buffer += ch;
    index += 1;
  }
  flush();
  return out;
}

type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'code'; lang: string; text: string }
  | { type: 'list'; items: { marker: string; text: string; indent: number }[] }
  | { type: 'quote'; text: string }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'math'; tex: string }
  | { type: 'hr' };

interface MathFlowOptions {
  keyPrefix: string;
  text: string;
  palette: Palette;
  textStyle: StyleProp<TextStyle>;
  mathColor: string;
  mathFontSize: number;
  maxWidth: number;
  selectable: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Renders markdown inline content that contains LaTeX. Text segments stay as normal Text nodes
 * (so markdown emphasis/links/code keep working) and formulas become SVG nodes in a wrapping row.
 */
function renderMathFlow({
  keyPrefix,
  text,
  palette,
  textStyle,
  mathColor,
  mathFontSize,
  maxWidth,
  selectable,
  containerStyle,
}: MathFlowOptions): ReactNode | null {
  const segments = splitMathSegments(text);
  if (!segments.some((segment) => segment.type === 'math')) return null;

  const rows: ReactNode[][] = [[]];
  let rowIndex = 0;
  let partIndex = 0;
  const pushTextPart = (part: string) => {
    if (!part) return;
    const id = partIndex++;
    rows[rowIndex]!.push(
      <Text
        key={`${keyPrefix}-t${id}`}
        selectable={selectable}
        style={[textStyle, styles.inlineText]}
      >
        {renderInline(part, palette, 0, `${keyPrefix}-i${id}`)}
      </Text>,
    );
  };

  segments.forEach((segment, segmentIndex) => {
    if (segment.type === 'text') {
      const parts = segment.text.split('\n');
      parts.forEach((part, lineIndex) => {
        if (lineIndex > 0) {
          rowIndex += 1;
          rows.push([]);
        }
        pushTextPart(part);
      });
      return;
    }
    rows[rowIndex]!.push(
      <LatexFormula
        key={`${keyPrefix}-m${segmentIndex}`}
        tex={segment.tex}
        fontSize={mathFontSize}
        color={mathColor}
        display={segment.display}
        maxWidth={maxWidth}
      />,
    );
  });

  return (
    <View key={keyPrefix} style={[styles.inlineBlock, containerStyle]}>
      {rows.map((row, index) => (
        <View key={`${keyPrefix}-r${index}`} style={styles.inlineRow}>
          {row}
        </View>
      ))}
    </View>
  );
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(trimmed);
}

function parseMarkdown(raw: string): Block[] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let codeLines: string[] | null = null;
  let codeLang = '';
  let mathDelim: '$$' | '\\]' | null = null;
  let mathLines: string[] = [];
  let listItems: { marker: string; text: string; indent: number }[] | null = null;
  let quoteLines: string[] | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join('\n').trim();
    if (text) blocks.push({ type: 'paragraph', text });
    paragraph = [];
  };
  const flushList = () => {
    if (!listItems?.length) {
      listItems = null;
      return;
    }
    blocks.push({ type: 'list', items: listItems });
    listItems = null;
  };
  const flushQuote = () => {
    if (!quoteLines?.length) {
      quoteLines = null;
      return;
    }
    blocks.push({ type: 'quote', text: quoteLines.join('\n').trim() });
    quoteLines = null;
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;

    if (mathDelim) {
      const closeIndex = line.indexOf(mathDelim);
      if (closeIndex >= 0) {
        mathLines.push(line.slice(0, closeIndex));
        const tex = mathLines.join('\n').trim();
        if (tex) blocks.push({ type: 'math', tex });
        mathDelim = null;
        mathLines = [];
      } else {
        mathLines.push(line);
      }
      continue;
    }

    if (codeLines) {
      if (/^\s*```/.test(line)) {
        blocks.push({ type: 'code', lang: codeLang, text: codeLines.join('\n') });
        codeLines = null;
        codeLang = '';
      } else {
        codeLines.push(line);
      }
      continue;
    }

    const fence = /^\s*```\s*([A-Za-z0-9_+-]*)\s*$/.exec(line);
    if (fence) {
      flushAll();
      codeLines = [];
      codeLang = fence[1] ?? '';
      continue;
    }

    if (!line.trim()) {
      flushAll();
      continue;
    }

    const trimmedLine = line.trim();
    let openDelim: '$$' | '\\]' | null = null;
    let firstMathContent = '';
    if (trimmedLine.startsWith('$$')) {
      openDelim = '$$';
      firstMathContent = trimmedLine.slice(2);
    } else if (trimmedLine.startsWith('\\[')) {
      openDelim = '\\]';
      firstMathContent = trimmedLine.slice(2);
    }
    if (openDelim) {
      const closeIndex = firstMathContent.indexOf(openDelim);
      if (closeIndex >= 0) {
        const tex = firstMathContent.slice(0, closeIndex).trim();
        const after = firstMathContent.slice(closeIndex + openDelim.length).trim();
        if (tex && !after) {
          flushAll();
          blocks.push({ type: 'math', tex });
          continue;
        }
      } else {
        flushAll();
        mathDelim = openDelim;
        mathLines = [firstMathContent];
        continue;
      }
    }

    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      flushAll();
      blocks.push({ type: 'heading', level: heading[1]!.length, text: heading[2]!.trim() });
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushAll();
      blocks.push({ type: 'hr' });
      continue;
    }

    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1]!)
    ) {
      flushAll();
      const header = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.includes('|') && lines[i]!.trim()) {
        rows.push(splitTableRow(lines[i]!));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'table', header, rows });
      continue;
    }

    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      flushList();
      if (!quoteLines) quoteLines = [];
      quoteLines.push(quote[1]!);
      continue;
    }

    const list = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (list) {
      flushParagraph();
      flushQuote();
      if (!listItems) listItems = [];
      const indent = Math.min(3, Math.floor(list[1]!.replace(/\t/g, '  ').length / 2));
      let marker = list[2]!;
      let text = list[3]!;
      const task = /^\[([ xX])\]\s+(.*)$/.exec(text);
      if (task) {
        marker = task[1] === ' ' ? '☐' : '☑';
        text = task[2]!;
      } else if (/^\d/.test(marker)) {
        marker = marker.replace(/[.)]$/, '.');
      } else {
        marker = '•';
      }
      listItems.push({ marker, text, indent });
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(line);
  }

  if (codeLines) blocks.push({ type: 'code', lang: codeLang, text: codeLines.join('\n') });
  if (mathDelim) {
    flushAll();
    const opener = mathDelim === '$$' ? '$$' : '\\[';
    blocks.push({ type: 'paragraph', text: `${opener}${mathLines.join('\n')}` });
  }
  flushAll();
  return blocks;
}

export interface MarkdownTextProps {
  text: string;
  light?: boolean;
  compact?: boolean;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  selectable?: boolean;
}

/**
 * Lightweight Markdown renderer for mobile bubbles/cards: headings, lists, quotes, fenced code,
 * tables, rules, inline bold / italic / strike / code / links. Keeps its own block parser so no
 * extra native dependency is required.
 */
export const MarkdownText = memo(function MarkdownText({
  text,
  light = false,
  compact = false,
  tone = 'default',
  style,
  selectable = true,
}: MarkdownTextProps) {
  const palette = light ? LIGHT_PALETTE : DARK_PALETTE;
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  const { width: windowWidth } = useWindowDimensions();
  const [layoutWidth, setLayoutWidth] = useState(0);
  if (!blocks.length) return null;
  const bodyColor = tone === 'muted' ? palette.muted : palette.color;
  const fontSize = compact ? 13 : 15;
  const lineHeight = compact ? 19 : 22;
  const maxWidth = Math.max(120, layoutWidth > 0 ? layoutWidth : windowWidth - 64);
  const baseText: StyleProp<TextStyle> = [
    { color: bodyColor, fontSize, lineHeight },
    style,
  ];
  const handleLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - layoutWidth) > 0.5) setLayoutWidth(next);
  };

  return (
    <View style={styles.root} onLayout={handleLayout}>
      {blocks.map((block, index) => {
        const key = `b-${index}`;
        if (block.type === 'heading') {
          const size = block.level <= 1 ? 19 : block.level === 2 ? 17 : block.level === 3 ? 15.5 : 14.5;
          const headingStyle: StyleProp<TextStyle> = [
            { color: bodyColor, fontSize: size, lineHeight: size + 6, fontWeight: '700' },
            style,
          ];
          const flow = renderMathFlow({
            keyPrefix: key,
            text: block.text,
            palette,
            textStyle: headingStyle,
            mathColor: bodyColor,
            mathFontSize: size,
            maxWidth,
            selectable,
          });
          if (flow) return flow;
          return (
            <Text key={key} selectable={selectable} style={headingStyle}>
              {renderInline(block.text, palette, 0, key)}
            </Text>
          );
        }
        if (block.type === 'paragraph') {
          const flow = renderMathFlow({
            keyPrefix: key,
            text: block.text,
            palette,
            textStyle: baseText,
            mathColor: bodyColor,
            mathFontSize: fontSize,
            maxWidth,
            selectable,
          });
          if (flow) return flow;
          return (
            <Text key={key} selectable={selectable} style={baseText}>
              {renderInline(block.text, palette, 0, key)}
            </Text>
          );
        }
        if (block.type === 'math') {
          return (
            <View key={key} style={styles.mathBlock}>
              <LatexFormula
                tex={block.tex}
                fontSize={compact ? 14.5 : 16}
                color={bodyColor}
                display
                maxWidth={maxWidth}
              />
            </View>
          );
        }
        if (block.type === 'code') {
          return (
            <View key={key} style={[styles.codeBlock, { backgroundColor: palette.codeBg }]}>
              <Text selectable={selectable} style={[styles.codeText, { color: palette.codeColor }]}>
                {block.text}
              </Text>
            </View>
          );
        }
        if (block.type === 'quote') {
          const quoteFlow = renderMathFlow({
            keyPrefix: `${key}-q`,
            text: block.text,
            palette,
            textStyle: [baseText, { color: palette.muted }],
            mathColor: palette.muted,
            mathFontSize: fontSize,
            maxWidth,
            selectable,
          });
          return (
            <View key={key} style={[styles.quote, { borderLeftColor: palette.quoteBar }]}>
              {quoteFlow ?? (
                <Text selectable={selectable} style={[baseText, { color: palette.muted }]}>
                  {renderInline(block.text, palette, 0, key)}
                </Text>
              )}
            </View>
          );
        }
        if (block.type === 'hr') {
          return <View key={key} style={[styles.hr, { backgroundColor: palette.rule }]} />;
        }
        if (block.type === 'list') {
          return (
            <View key={key} style={styles.list}>
              {block.items.map((item, itemIndex) => {
                const itemPrefix = `${key}-${itemIndex}`;
                const itemFlow = renderMathFlow({
                  keyPrefix: itemPrefix,
                  text: item.text,
                  palette,
                  textStyle: baseText,
                  mathColor: bodyColor,
                  mathFontSize: fontSize,
                  maxWidth,
                  selectable,
                  containerStyle: [styles.listText, styles.inlineBlock],
                });
                return (
                  <View
                    key={itemPrefix}
                    style={[styles.listItem, { marginLeft: item.indent * 14 }]}
                  >
                    <Text selectable={false} style={[baseText, styles.listMarker]}>
                      {item.marker}
                    </Text>
                    {itemFlow ?? (
                      <Text selectable={selectable} style={[baseText, styles.listText]}>
                        {renderInline(item.text, palette, 0, itemPrefix)}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          );
        }
        return (
          <View key={key} style={[styles.table, { borderColor: palette.rule }]}>
            <View style={[styles.tableRow, { backgroundColor: palette.codeBg }]}>
              {block.header.map((cell, cellIndex) => {
                const cellPrefix = `${key}-h-${cellIndex}`;
                const headerStyle: StyleProp<TextStyle> = [
                  styles.tableText,
                  { color: bodyColor, fontWeight: '700' },
                ];
                const flow = renderMathFlow({
                  keyPrefix: cellPrefix,
                  text: cell,
                  palette,
                  textStyle: headerStyle,
                  mathColor: bodyColor,
                  mathFontSize: 12.5,
                  maxWidth,
                  selectable,
                });
                return (
                  <View key={`h-${cellIndex}`} style={[styles.tableCell, { borderColor: palette.rule }]}>
                    {flow ?? (
                      <Text selectable={selectable} style={headerStyle}>
                        {renderInline(cell, palette, 0, cellPrefix)}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
            {block.rows.map((row, rowIndex) => (
              <View key={`r-${rowIndex}`} style={styles.tableRow}>
                {block.header.map((_, cellIndex) => {
                  const cellPrefix = `${key}-r-${rowIndex}-${cellIndex}`;
                  const cellText = row[cellIndex] ?? '';
                  const cellStyle: StyleProp<TextStyle> = [
                    styles.tableText,
                    { color: bodyColor },
                  ];
                  const flow = renderMathFlow({
                    keyPrefix: cellPrefix,
                    text: cellText,
                    palette,
                    textStyle: cellStyle,
                    mathColor: bodyColor,
                    mathFontSize: 12.5,
                    maxWidth,
                    selectable,
                  });
                  return (
                    <View key={`c-${cellIndex}`} style={[styles.tableCell, { borderColor: palette.rule }]}>
                      {flow ?? (
                        <Text selectable={selectable} style={cellStyle}>
                          {renderInline(cellText, palette, 0, cellPrefix)}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
});

const inlineStyles = StyleSheet.create({
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  strike: {
    textDecorationLine: 'line-through',
  },
  code: {
    fontFamily: monoFont,
    fontSize: 12.5,
    borderRadius: 4,
  },
  link: {
    textDecorationLine: 'underline',
  },
});

const styles = StyleSheet.create({
  root: {
    gap: 6,
  },
  mathBlock: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  inlineBlock: {
    alignSelf: 'stretch',
  },
  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  inlineText: {
    flexShrink: 1,
    minWidth: 0,
  },
  codeBlock: {
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  codeText: {
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
  },
  quote: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    paddingVertical: 1,
  },
  hr: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 2,
  },
  list: {
    gap: 4,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  listMarker: {
    minWidth: 14,
    fontWeight: '700',
  },
  listText: {
    flex: 1,
    minWidth: 0,
  },
  table: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
  },
  tableCell: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tableText: {
    fontSize: 12,
    lineHeight: 17,
  },
});