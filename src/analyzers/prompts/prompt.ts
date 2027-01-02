import { createHash } from 'node:crypto';
import { LlmRequest } from '../../contracts/analysis';

export interface Prompt {
  version: string;
  messages(review: string): LlmRequest['messages'];
}

// The `<` of our delimiter tags and of the control tokens of Llama (`<|`) and Gemma.
const TAG_START = /<(?=\||\s*\/?\s*review|(?:start|end)_of_turn>)/gi;

/** The review as data: it can neither close the block nor start a turn of the model. */
export const reviewMessage = (review: string) =>
  `<review>\n${review.replace(TAG_START, '(')}\n</review>`;

/** The version holds a hash of the messages without a review, so any change of them changes it. */
export function createPrompt(name: string, messages: Prompt['messages']): Prompt {
  const hash = createHash('sha256')
    .update(JSON.stringify(messages('')))
    .digest('hex');
  return { version: `${name}-${hash.slice(0, 8)}`, messages };
}
