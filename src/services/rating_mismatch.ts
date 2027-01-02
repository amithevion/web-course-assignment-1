import { Sentiment } from '../contracts/analysis';

/** Whether the numeric rating (1 to 5) contradicts the overall sentiment of the text. */
export function ratingMismatch(rating: number, sentiment: Sentiment): boolean {
  return (rating >= 4 && sentiment === 'negative') || (rating <= 2 && sentiment === 'positive');
}
