/**
 * The first visible character of a name, whole. `slice(0, 1)` cuts an emoji in half (a lone
 * surrogate renders as a box) and drops the accent from a decomposed "É". This keeps the base
 * character with its combining marks, skin tone, variation selector and any ZWJ sequence.
 */
type Segmenter = new (locale?: string, options?: { granularity: 'grapheme' }) => {
  segment(input: string): Iterable<{ segment: string }>;
};

const Seg = (Intl as unknown as { Segmenter?: Segmenter }).Segmenter;

function joins(cp: number): boolean {
  return (
    (cp >= 0x0300 && cp <= 0x036f) || // combining diacritics
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    cp === 0xfe0e ||
    cp === 0xfe0f || // text / emoji presentation
    (cp >= 0x1f3fb && cp <= 0x1f3ff) || // skin tones
    (cp >= 0x0900 && cp <= 0x097f && (cp <= 0x0903 || (cp >= 0x093a && cp <= 0x094f) || cp === 0x0962 || cp === 0x0963)) // Devanagari matras
  );
}

export function firstGrapheme(value: string | null | undefined): string {
  const s = (value ?? '').trim();
  if (!s) return '';
  if (Seg) {
    for (const part of new Seg(undefined, { granularity: 'grapheme' }).segment(s)) return part.segment;
  }
  const chars = Array.from(s);
  let out = chars[0] ?? '';
  for (let i = 1; i < chars.length; i++) {
    const c = chars[i] as string;
    const cp = c.codePointAt(0) ?? 0;
    if (joins(cp)) {
      out += c;
    } else if (cp === 0x200d && i + 1 < chars.length) {
      out += c + chars[i + 1];
      i++;
    } else {
      break;
    }
  }
  return out;
}

/** The letter for an initial avatar: one whole character, upper-cased where that means anything. */
export function initialOf(value: string | null | undefined): string {
  return firstGrapheme(value).toLocaleUpperCase();
}
