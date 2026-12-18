/**
 * Chunk a long Markdown document so the reader can paint the first screen immediately.
 *
 * A teaching document is often tens of thousands of characters: rendering it as one tree of
 * thousands of `<Text>` nodes blocks the JS thread for seconds on a phone, and that shows up as
 * "opening a teaching document is way too slow". Splitting at blank lines outside fenced code keeps
 * every block intact (a paragraph, list, table or fence is never cut in half), and each chunk goes
 * through its own memoized `MarkdownText`, so appending the next chunk only parses that chunk.
 */
const FENCE = /^\s*(```|~~~)/;

export function splitMarkdownChunks(text: string, target = 4000): string[] {
  if (!text) return [];
  if (text.length <= target) return [text];

  const lines = text.split('\n');
  const chunks: string[] = [];
  let buffer: string[] = [];
  let length = 0;
  let fence: string | null = null;

  const flush = () => {
    if (!buffer.length) return;
    chunks.push(buffer.join('\n'));
    buffer = [];
    length = 0;
  };

  for (const line of lines) {
    const fenceHit = FENCE.exec(line);
    if (fence) {
      buffer.push(line);
      length += line.length + 1;
      if (fenceHit && fenceHit[1] === fence) fence = null;
      continue;
    }
    if (fenceHit) {
      fence = fenceHit[1] ?? '```';
      buffer.push(line);
      length += line.length + 1;
      continue;
    }
    buffer.push(line);
    length += line.length + 1;
    // Prefer a blank line as the seam; if a document has none, fall back to any line boundary once
    // the chunk is clearly oversized, so a single giant paragraph cannot stall the whole screen.
    const blank = line.trim().length === 0;
    if (length >= target && (blank || length >= target * 3)) flush();
  }
  flush();

  // Fold a tiny tail into the previous chunk: a two-line last chunk is not worth its own render pass.
  if (chunks.length > 1) {
    const tail = chunks[chunks.length - 1]!;
    if (tail.trim().length < 200) {
      chunks[chunks.length - 2] = `${chunks[chunks.length - 2]!}\n${tail}`;
      chunks.pop();
    }
  }
  return chunks;
}