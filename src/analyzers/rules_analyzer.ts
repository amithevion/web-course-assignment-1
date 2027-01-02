import { Aspect, ASPECTS, AspectLabel, Findings, ReviewAnalyzer } from '../contracts/analysis';

// The baseline: word lists and a few rules, in English only. The words come from general knowledge
// and from the dev reviews, never from the test reviews.

// Not \b, which takes the é of "cliché" for the end of a word.
const words = (list: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${list.trim().replace(/\s*\n\s*/g, '|')})(?![\\p{L}\\p{N}])`,
    'giu',
  );

const ASPECT_WORDS: Record<Aspect, RegExp> = {
  acting: words(`
    acting|actors?|actress(?:es)?|performances?|performers?|cast|casting|portrayals?|chemistry
    lead|leads|role|roles`),
  plot: words(`
    plot|subplots?|story|stories|storyline|storytelling|script|screenplay|writing|narrative|pacing
    twists?|ending|characters?|dialogues?`),
  directing: words('directing|directed|directs|direction|directors?|film-?makers?'),
  cinematography: words(`
    cinematography|cinematographer|camera ?work|camera|photography|visuals?|visually|lighting
    shots?|frames?|filmed`),
  music: words('music|musical|soundtrack|score|scored|songs?|composer'),
};

const POSITIVE = words(`
  amazing|amazingly|beautiful|beautifully|believable|best|blast|brilliant|brilliantly|charming
  clever|compelling|convincing|delightful|engaging|enjoy|enjoyed|enjoyable|excellent|exceptional
  fantastic|fascinating|flawless|fresh|fun|funny|good|gorgeous|great|gripping|heartfelt|hilarious
  impressive|incredible|inspired|joy|liked|love|loved|lovely|loves|magnificent|masterful|masterpiece
  memorable|mesmeri[sz]ing|moving|original|outstanding|perfect|perfectly|powerful|recommend
  remarkable|satisfying|(?:make|makes|making|made) sense|smart|solid|spectacular|strong|stunning
  superb|superbly|terrific|thrilling|tight|touching|unforgettable|warm|(?<!as )well|witty|wonderful
  wonderfully`);

const NEGATIVE = words(`
  annoying|awful|awkward|bad|badly|bland|bore|bored|boring|cheap|clich[eé]s?|clich[eé]d|clumsy
  confused|confusing|disappointed|disappointing|disappointment|disaster|drags|dreadful|dull|fails?
  failed|falls (?:apart|flat)|flat|flawed|forced|forgettable|generic|goes nowhere|hate|hated
  horrible|incoherent|(?:make|makes|making|made) no sense|laughable|lazy|lifeless|mess|messy
  mediocre|money back|overlong|padded|painful|plot holes?|pointless|poor|poorly|predictable
  ridiculous|rushed|silly|slow|stupid|tedious|terrible|terribly|tiresome|unbelievable|unconvincing
  uninspired|unwatchable|waste|wasted|weak|wooden|worse|worst`);

const LUKEWARM = words('average|decent|fine|nothing special|ok|okay|passable|so-so|watchable');

// One of these in the three words before an opinion turns it around: "not bad", "isn't very good".
const NEGATION =
  /(?:\b(?:not|never|no(?! doubt)|nothing|hardly|barely|without|cannot)|n['’]t)(?! (?:only|just)\b)(?:\s+[^\s]+){0,2}\s+$/i;

// Phrases that usually tell what happens after the setup.
const SPOILER_PHRASES = [
  /(?<=\bit )turn(?:s|ed) out(?= (?:that|the|he|she|they|his|her)\b)/i,
  /\b(?:dies|is killed|gets killed) (?:at|in) the (?:very )?(?:end|ending|finale|last scene)\b/i,
  /\bthe (?:real )?(?:killer|murderer|culprit|thief) (?:is|was)(?= (?:the|his|her|their|actually|really)\b)/i,
  /\bthe (?:big |final )?(?:twist|reveal|revelation|secret) (?:is |was )?that\b/i,
  /\b(?:is|was|be) the one who\b/i,
  /\b(?:finds?|found) out (?:that|who|he|she|they)\b/i,
  /\b(?:has|had|have) been dead\b/i,
  /\ball along\b(?! the)/i,
];

const SENTENCE_END = /[.!?…]+["'”’)]*(?:\s+|$)|\n+/g;
const CLAUSE_END =
  /[,;:]\s+(?:(?:but|though|although|however|yet|while)\s+)?|\s+(?:but|though|although|however|yet|while)\s+|\s+[-–—]+\s+|—/gi;

/** A part of the review, as its place in the text, so that a quote is always an exact copy. */
interface Part {
  start: number;
  end: number;
}

interface Opinion {
  praise: number;
  blame: number;
  lukewarm: boolean;
}

interface Clause extends Part {
  sentence: number;
  aspects: Aspect[];
  opinion: Opinion;
}

function split(text: string, { start, end }: Part, separator: RegExp): Part[] {
  const parts: Part[] = [];
  let from = start;
  for (const match of text.slice(start, end).matchAll(separator)) {
    parts.push({ start: from, end: start + match.index });
    from = start + match.index + match[0].length;
  }
  return [...parts, { start: from, end }];
}

const aspectsIn = (part: string) =>
  ASPECTS.filter((aspect) => part.search(ASPECT_WORDS[aspect]) >= 0);

function opinionIn(part: string): Opinion {
  let praise = 0;
  let blame = 0;
  const count = (list: RegExp, positive: boolean) => {
    for (const { index } of part.matchAll(list)) {
      if (NEGATION.test(part.slice(0, index)) === positive) blame += 1;
      else praise += 1;
    }
  };
  count(POSITIVE, true);
  count(NEGATIVE, false);
  return { praise, blame, lukewarm: part.search(LUKEWARM) >= 0 };
}

const hasOpinion = ({ praise, blame, lukewarm }: Opinion) => praise + blame > 0 || lukewarm;
const judges = (part: string) => aspectsIn(part).length > 0 && hasOpinion(opinionIn(part));

/** Cuts at an "and" only between two full opinions: not in "slow and boring" or "music and plot". */
function splitAtAnd(text: string, clause: Part): Part[] {
  const parts: Part[] = [];
  let { start } = clause;
  for (const next of split(text, clause, /\s+and\s+/gi).slice(1)) {
    const before = text.slice(start, next.start).replace(/\s+and\s+$/i, '');
    if (!judges(before) || !judges(text.slice(next.start, next.end))) continue;
    parts.push({ start, end: start + before.length });
    start = next.start;
  }
  return [...parts, { start, end: clause.end }];
}

function clausesOf(text: string): Clause[] {
  return split(text, { start: 0, end: text.length }, SENTENCE_END).flatMap((sentence, at) =>
    split(text, sentence, CLAUSE_END)
      .flatMap((clause) => splitAtAnd(text, clause))
      .map(({ start, end }) => {
        const part = text.slice(start, end);
        return { start, end, sentence: at, aspects: aspectsIn(part), opinion: opinionIn(part) };
      }),
  );
}

const add = (opinions: Opinion[]): Opinion => ({
  praise: opinions.reduce((sum, { praise }) => sum + praise, 0),
  blame: opinions.reduce((sum, { blame }) => sum + blame, 0),
  lukewarm: opinions.some(({ lukewarm }) => lukewarm),
});

function labelOf({ praise, blame, lukewarm }: Opinion): AspectLabel {
  if (lukewarm || (praise > 0 && blame > 0)) return 'mixed';
  return praise > 0 ? 'positive' : 'negative';
}

function judge(text: string, clauses: Clause[], aspect: Aspect): Findings['aspects'][Aspect] {
  const about = clauses.filter((one) => one.aspects.includes(aspect) && hasOpinion(one.opinion));
  const first = about[0];
  if (!first) return { label: 'not_mentioned', quote: null };
  // A quote is one piece of the text: all that the first sentence says about the aspect.
  const last = about.filter(({ sentence }) => sentence === first.sentence).at(-1)!;
  return {
    label: labelOf(add(about.map(({ opinion }) => opinion))),
    quote: text.slice(first.start, last.end).trim(),
  };
}

/** Mixed when the smaller side is at least half of the larger one. */
function sentimentOf({ praise, blame }: Opinion): Findings['sentiment'] {
  if (praise + blame === 0) return 'neutral';
  if (Math.min(praise, blame) * 2 >= Math.max(praise, blame)) return 'mixed';
  return praise > blame ? 'positive' : 'negative';
}

function spoilerIn(text: string): Findings['spoiler'] {
  for (const phrase of SPOILER_PHRASES) {
    const match = phrase.exec(text);
    if (!match) continue;
    const reason = `The words "${match[0].trim()}" usually tell what happens later in the story.`;
    return { hasSpoiler: true, reason };
  }
  return { hasSpoiler: false, reason: '' };
}

function findingsOf(text: string): Findings {
  const clauses = clausesOf(text);
  return {
    aspects: Object.fromEntries(
      ASPECTS.map((aspect) => [aspect, judge(text, clauses, aspect)]),
    ) as Findings['aspects'],
    spoiler: spoilerIn(text),
    sentiment: sentimentOf(add(clauses.map(({ opinion }) => opinion))),
  };
}

/** Version A: no model, so the same review always gives the same answer, at once. */
export const createRulesAnalyzer = (): ReviewAnalyzer => ({
  name: 'rules',
  async analyze(text) {
    return {
      findings: findingsOf(text),
      model: null,
      promptVersion: null,
      attempts: 1,
      rejectedQuotes: 0,
      promptTokens: 0,
      outputTokens: 0,
    };
  },
});
