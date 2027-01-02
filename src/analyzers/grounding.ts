const QUOTE_PAIRS = ['""', "''", '“”', '‘’', '„“', '«»'];
const ELLIPSIS = /^(?:\.{3}|…)|(?:\.{3}|…)$/g;

// What a model changes when it copies: case, spacing, the style of quotes and dashes.
const normalize = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ');

/**
 * The quote without the quotation marks and ellipses around it, or null when the review does
 * not hold it.
 */
export function groundedQuote(quote: string, review: string): string | null {
  const source = normalize(review);
  const found = (part: string) => source.includes(normalize(part));
  let rest = quote.trim();
  let previous: string;
  do {
    previous = rest;
    rest = rest.replace(ELLIPSIS, '').trim();
    const pair = QUOTE_PAIRS.find(
      (marks) => rest.startsWith(marks[0]!) && rest.endsWith(marks[1]!),
    );
    if (!pair) continue;
    const inner = rest.slice(1, -1);
    // With the same marks inside, the outer two may belong to two phrases: "Heat" and "Ronin".
    const marksInside = [...pair].some((mark) => inner.includes(mark));
    if (!marksInside || !found(rest)) rest = inner.trim();
  } while (rest !== previous);
  return rest && found(rest) ? rest : null;
}
