const QUOTE_PAIRS = ['""', "''", '“”', '‘’', '„“', '«»'];
const ELLIPSIS = /^(?:\.{3}|…)|(?:\.{3}|…)$/g;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;
// A letter, a digit or an emoji.
const CONTENT = /[\p{L}\p{N}\p{Extended_Pictographic}\p{Regional_Indicator}]/u;
// Hebrew is left out: its prefixes are written as part of the next word.
const LATIN_WORD = /[\p{Script=Latin}\p{N}]/u;

// What a model changes when it copies: case, spacing, the style of quotes, dashes and
// ellipses, and invisible marks.
const normalize = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u200B-\u200F]|\uFE0F/g, '')
    .replace(/[‘’‚‛\u05F3]/g, "'")
    .replace(/[“”„‟«»\u05F4]/g, '"')
    .replace(/[‐-―−\u05BE]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ');

const splitsWord = (text: string, at: number) =>
  LATIN_WORD.test(text.charAt(at - 1)) && LATIN_WORD.test(text.charAt(at));

/** Whether an occurrence of the part starts and ends between words. */
function occurs(part: string, source: string): boolean {
  if (!CONTENT.test(part)) return false;
  const wanted = normalize(part).trim();
  for (let at = source.indexOf(wanted); at !== -1; at = source.indexOf(wanted, at + 1)) {
    if (!splitsWord(source, at) && !splitsWord(source, at + wanted.length)) return true;
  }
  return false;
}

/** The quote without the quotation marks and ellipses around it. */
function unwrap(quote: string, found: (part: string) => boolean): string {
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
  return rest;
}

/** The quote as it is stored, or null when the review does not hold it. */
export function groundedQuote(quote: string, review: string): string | null {
  const source = normalize(review);
  const found = (part: string) => occurs(part, source);
  let rest = unwrap(quote, found);
  // A model often ends a quote with punctuation of its own.
  if (!found(rest)) rest = unwrap(rest.replace(TRAILING_PUNCTUATION, ''), found);
  return found(rest) ? rest : null;
}
