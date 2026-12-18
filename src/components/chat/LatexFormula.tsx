import { memo, useMemo } from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { renderLatex } from './latex';

export interface LatexFormulaProps {
  tex: string;
  fontSize: number;
  color: string;
  display?: boolean;
  maxWidth?: number;
}

export const LatexFormula = memo(function LatexFormula({
  tex,
  fontSize,
  color,
  display = false,
  maxWidth,
}: LatexFormulaProps) {
  const rendered = useMemo(() => renderLatex(tex, display), [tex, display]);
  const xml = useMemo(
    () => (rendered ? rendered.xml.replace(/currentColor/g, color) : ''),
    [rendered, color],
  );

  if (!rendered || !xml) {
    return (
      <Text style={{ color, fontSize, fontStyle: 'italic' }}>
        {display ? `$$${tex}$$` : `$${tex}$`}
      </Text>
    );
  }

  let width = rendered.widthEm * fontSize;
  let height = rendered.heightEm * fontSize;
  if (maxWidth && width > maxWidth) {
    const scale = maxWidth / width;
    width = maxWidth;
    height *= scale;
  }
  width = Math.max(1, Math.round(width * 100) / 100);
  height = Math.max(1, Math.round(height * 100) / 100);

  return (
    <View style={{ width, height }} pointerEvents="none">
      <SvgXml xml={xml} width={width} height={height} override={{ width, height }} />
    </View>
  );
});