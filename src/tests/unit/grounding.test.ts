import { groundedQuote } from '../../analyzers/grounding';

describe('groundedQuote (E05-REQ-15)', () => {
  test.each([
    ['other case', 'great ACTING', 'Great acting, really.'],
    ['other spacing', 'great acting', 'Great \n\t acting.'],
    ['a straight apostrophe for a curly one', "it's great", 'It’s great.'],
    ['curly double quotes for straight ones', 'a “true” classic', 'Truly a "true" classic.'],
    ['a hyphen for a dash', 'well-made - truly', 'It is well‑made — truly.'],
    ['composed letters for decomposed ones', 'caf\u00e9 scene', 'The cafe\u0301 scene.'],
    ['decomposed letters for composed ones', 'cafe\u0301 scene', 'The caf\u00e9 scene.'],
    ['a straight apostrophe for a geresh', "ג'ק", 'ג\u05f3ק משחק'],
    ['a straight quote for gershayim', 'הדו"ח', 'הדו\u05f4ח מצוין'],
    ['a hyphen for a maqaf', 'בית-ספר', 'בית\u05beספר'],
    ['three dots for an ellipsis', 'slow... then', 'slow\u2026 then'],
    ['an ellipsis for three dots', 'slow\u2026 then', 'slow... then'],
    ['no direction marks', 'משחק מצוין', '\u200fמשחק\u200e מצוין'],
    ['no zero width space', 'great acting', 'great\u200b acting'],
    ['an emoji without its variation selector', '❤ this film', 'I ❤\ufe0f this film'],
  ])('accepts %s, and keeps the quote as it came', (_case, quote, review) => {
    expect(groundedQuote(quote, review)).toBe(quote);
  });

  test.each([
    ['space around it', '  great acting '],
    ['straight double quotes', '"great acting"'],
    ['curly double quotes', '“great acting”'],
    ['single quotes', "'great acting'"],
    ['curly single quotes', '‘great acting’'],
    ['angle quotes', '«great acting»'],
    ['an ellipsis on each side', '...great acting…'],
    ['an ellipsis inside quotes', '"… great acting ..."'],
    ['quotes inside an ellipsis', '...“great acting”...'],
  ])('strips %s', (_case, quote) => {
    expect(groundedQuote(quote, 'Such great acting here.')).toBe('great acting');
  });

  test.each([
    ['marks of two titles', '"Heat" beats "Ronin"', 'For me "Heat" beats "Ronin" easily.'],
    ['an ellipsis in the middle', 'slow... then great', 'It was slow... then great.'],
  ])('keeps %s', (_case, quote, review) => {
    expect(groundedQuote(quote, review)).toBe(quote);
  });

  test.each([
    ['single quotes around an apostrophe', "'it's great'", "I think it's great.", "it's great"],
    ['double quotes around others', '"a "true" classic"', 'A "true" classic.', 'a "true" classic'],
  ])('strips %s', (_case, quote, review, expected) => {
    expect(groundedQuote(quote, review)).toBe(expected);
  });

  test.each([
    ['a full stop', 'great acting.'],
    ['other punctuation', 'great acting?!;:,'],
    ['a full stop inside quotes', '"great acting."'],
    ['a full stop after quotes', '“great acting”.'],
  ])('drops %s that the review does not have', (_case, quote) => {
    expect(groundedQuote(quote, 'Such great acting here')).toBe('great acting');
  });

  test('keeps the punctuation that the review has', () => {
    expect(groundedQuote('great acting!', 'Such great acting!')).toBe('great acting!');
  });

  test.each([
    ['inside a word', 'act', 'A fact-based film.'],
    ['at the start of a longer word', 'act', 'The actors.'],
    ['at the end of a longer word', 'act', 'A pact.'],
    ['inside an accented word', 'caf', 'The café.'],
    ['inside a number', '1', 'A 10 of a film.'],
    ['punctuation only', '!', 'Wow!'],
    ['marks and symbols only', '- = +', 'a - = + b'],
  ])('refuses a quote that is %s', (_case, quote, review) => {
    expect(groundedQuote(quote, review)).toBeNull();
  });

  test.each([
    ['a later occurrence that is a whole word', 'act', 'A fact: the last act drags.'],
    ['a word before a hyphen', 'fact', 'A fact-based film.'],
    ['a Hebrew word behind a prefix', 'משחק', 'והמשחק מצוין'],
    ['an emoji alone', '👍', 'Seen it 👍'],
    ['a flag alone', '🇮🇱', 'From 🇮🇱.'],
  ])('accepts %s', (_case, quote, review) => {
    expect(groundedQuote(quote, review)).toBe(quote);
  });

  test.each([
    ['words that are not in the review', 'superb music'],
    ['words from two places', 'great here'],
    ['nothing', ''],
    ['only space', '   '],
    ['only marks', '""'],
    ['only an ellipsis', '“…”'],
    ['one quotation mark', '"'],
  ])('refuses %s', (_case, quote) => {
    expect(groundedQuote(quote, 'Such great acting here.')).toBeNull();
  });
});
