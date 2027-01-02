import { groundedQuote } from '../../analyzers/grounding';

describe('groundedQuote (E05-REQ-15)', () => {
  test.each([
    ['other case', 'great ACTING', 'Great acting, really.'],
    ['other spacing', 'great acting', 'Great \n\t acting.'],
    ['a straight apostrophe for a curly one', "it's great", 'It’s great.'],
    ['curly double quotes for straight ones', 'a “true” classic', 'Truly a "true" classic.'],
    ['a hyphen for a dash', 'well-made - truly', 'It is well‑made — truly.'],
    ['composed letters for decomposed ones', 'café scene', 'The café scene.'],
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
