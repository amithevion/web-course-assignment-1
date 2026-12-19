// Shared types between the two halves. Pair contract section 3.2. The API sends the stored
// documents (the interfaces in `src/models/*_model.ts`), so there are no DTO types any more.
// A change here needs both partners' OK.

export type Role = 'user' | 'admin';

export const GENRES = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Thriller',
  'War',
  'Western',
] as const;
export type Genre = (typeof GENRES)[number];
