// The work of the seed script (Half B), which `scripts/seed.ts` runs. It creates the admin from ADMIN_EMAIL and ADMIN_PASSWORD
// in .env, one demo member, sample movies and a few reviews. It is safe to run again: what
// already exists is kept, and the admin's role is set back to admin.
//
// It never builds the app, so it registers both halves' ports itself (pair contract 3.5), and it
// adds reviews through the reviews controller's rule so every movie's rating totals are right.
import dotenv from 'dotenv';
import os from 'node:os';
import mongoose from 'mongoose';
import { Genre } from '../src/contracts/dto';
import reviewController from '../src/controllers/review_controller';
import Movie from '../src/models/movie_model';
import User from '../src/models/user_model';
import { registerHalfBPorts } from '../src/services/register_half_b_ports';
import { registerHalfAPorts } from '../src/services/register_ports';
import { userAdmin } from '../src/services/user_service';

export const DEMO_MEMBER = {
  name: 'Demo Member',
  email: 'member@example.com',
  password: 'Member123',
};

interface SeedMovie {
  title: string;
  releaseYear: number;
  genres: Genre[];
  director: string;
  actors: string[];
  description: string;
}

export const SEED_MOVIES: SeedMovie[] = [
  {
    title: 'Arrival',
    releaseYear: 2016,
    genres: ['Drama', 'Sci-Fi'],
    director: 'Denis Villeneuve',
    actors: ['Amy Adams', 'Jeremy Renner', 'Forest Whitaker'],
    description: 'A linguist works to communicate with visitors from another world.',
  },
  {
    title: 'The Matrix',
    releaseYear: 1999,
    genres: ['Action', 'Sci-Fi'],
    director: 'Lana Wachowski',
    actors: ['Keanu Reeves', 'Carrie-Anne Moss', 'Laurence Fishburne'],
    description: 'A hacker learns that the world he lives in is a simulation.',
  },
  {
    title: 'Casablanca',
    releaseYear: 1942,
    genres: ['Drama', 'Romance', 'War'],
    director: 'Michael Curtiz',
    actors: ['Humphrey Bogart', 'Ingrid Bergman'],
    description:
      'A nightclub owner must choose between love and helping a resistance leader escape.',
  },
  {
    title: 'Spirited Away',
    releaseYear: 2001,
    genres: ['Animation', 'Fantasy', 'Family'],
    director: 'Hayao Miyazaki',
    actors: ['Rumi Hiiragi', 'Miyu Irino'],
    description: 'A girl must work in a spirit bathhouse to free her parents.',
  },
  {
    title: 'Parasite',
    releaseYear: 2019,
    genres: ['Comedy', 'Drama', 'Thriller'],
    director: 'Bong Joon-ho',
    actors: ['Song Kang-ho', 'Choi Woo-shik', 'Park So-dam'],
    description: 'A poor family schemes its way into the household of a wealthy one.',
  },
  {
    title: 'Paddington 2',
    releaseYear: 2017,
    genres: ['Comedy', 'Family', 'Adventure'],
    director: 'Paul King',
    actors: ['Ben Whishaw', 'Hugh Grant', 'Sally Hawkins'],
    description: 'Paddington takes on odd jobs to buy a present and is framed for a theft.',
  },
];

/** [movie title, rating, text] by the admin and by the demo member. */
const ADMIN_REVIEWS: [string, number, string][] = [
  ['Arrival', 5, 'Smart, patient and moving.'],
  ['The Matrix', 4, 'Still sharp after all these years.'],
  ['Parasite', 5, 'Every scene turns the screw a little more.'],
];
const MEMBER_REVIEWS: [string, number, string][] = [
  ['Arrival', 4, 'Slow, but the ending lands.'],
  ['Casablanca', 5, 'A classic for a reason.'],
  ['Paddington 2', 5, 'Pure joy.'],
];

export interface SeedSummary {
  adminId: string;
  memberId: string;
  moviesCreated: number;
  reviewsCreated: number;
}

/** Finds a user by email, or creates them; the role is always set to the one asked for. */
async function ensureUser(name: string, email: string, password: string, role: 'user' | 'admin') {
  const created = await userAdmin.createUser({ name, email, password, role });
  if ('user' in created) return String(created.user._id);
  const existing = await User.findOne({ email: email.trim().toLowerCase() });
  if (existing == null) throw new Error(`Could not create ${email}: ${created.error}`);
  await userAdmin.setRole(String(existing._id), role);
  return String(existing._id);
}

/** Seeds an already connected database. Exported so the integration test can run it. */
export async function seed(): Promise<SeedSummary> {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before seeding.');
  }
  registerHalfAPorts();
  registerHalfBPorts();
  await Promise.all([Movie.init(), User.init()]);

  const adminId = await ensureUser('Admin', adminEmail, adminPassword, 'admin');
  const memberId = await ensureUser(
    DEMO_MEMBER.name,
    DEMO_MEMBER.email,
    DEMO_MEMBER.password,
    'user',
  );

  let moviesCreated = 0;
  const movieIds = new Map<string, string>();
  for (const movie of SEED_MOVIES) {
    let doc = await Movie.findOne({ title: movie.title, releaseYear: movie.releaseYear });
    if (doc == null) {
      doc = await new Movie({ ...movie, createdBy: adminId }).save();
      moviesCreated += 1;
    }
    movieIds.set(movie.title, doc._id.toHexString());
  }

  let reviewsCreated = 0;
  const review = async (
    actorId: string,
    role: 'user' | 'admin',
    rows: [string, number, string][],
  ) => {
    for (const [title, rating, text] of rows) {
      const result = await reviewController.createReview(
        { _id: actorId, role },
        { movie: movieIds.get(title)!, rating, text },
      );
      // A review that already exists answers a failure; that is the rerun case, not an error.
      if ('value' in result) reviewsCreated += 1;
    }
  };
  await review(adminId, 'admin', ADMIN_REVIEWS);
  await review(memberId, 'user', MEMBER_REVIEWS);

  return { adminId, memberId, moviesCreated, reviewsCreated };
}

/** Connects, seeds, prints a summary and closes the connection, also when the seed fails. */
export async function main(): Promise<void> {
  dotenv.config({ quiet: true });
  await mongoose.connect(process.env.MONGO_URI as string, { runtimeAdapters: { os } });
  try {
    const summary = await seed();
    console.log(
      `Seeded: admin ${process.env.ADMIN_EMAIL}, member ${DEMO_MEMBER.email} (password ${DEMO_MEMBER.password}), ` +
        `${summary.moviesCreated} new movies, ${summary.reviewsCreated} new reviews.`,
    );
  } finally {
    await mongoose.connection.close();
  }
}
