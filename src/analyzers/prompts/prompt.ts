import { createHash } from 'node:crypto';
import { LlmRequest } from '../../contracts/analysis';

export interface Prompt {
  version: string;
  messages(review: string): LlmRequest['messages'];
}

/** The review as data: a delimiter tag inside it loses its `<`, so it cannot close the block. */
export const reviewMessage = (review: string) =>
  `<review>\n${review.replace(/<(?=\s*\/?\s*review)/gi, '(')}\n</review>`;

/** The version holds a hash of the messages without a review, so any change of them changes it. */
export function createPrompt(name: string, messages: Prompt['messages']): Prompt {
  const hash = createHash('sha256')
    .update(JSON.stringify(messages('')))
    .digest('hex');
  return { version: `${name}-${hash.slice(0, 8)}`, messages };
}
