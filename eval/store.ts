import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { AnalyzerName } from '../src/contracts/analysis';
import { CaseRun } from './types';

/** Runs are reused only when all of this is the same. */
export interface Identity {
  /** The hash of the dataset. */
  dataset: string;
  version: AnalyzerName;
  promptVersion: string | null;
  model: string | null;
  digest: string | null;
}

/** One line of the file of saved runs. */
export interface SavedRun extends Identity {
  serverVersion: string | null;
  commit: string | null;
  at: string;
  run: CaseRun & { message?: string };
}

/**
 * Reads the saved runs and leaves out a line that a kill cut short. Lines are only ever added:
 * runs of other settings stay in the file.
 */
export function readRuns(file: string): SavedRun[] {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  // End a cut line, so that the next run does not become part of it.
  if (text && !text.endsWith('\n')) appendFileSync(file, '\n');
  return text.split('\n').flatMap((line) => {
    try {
      const saved = JSON.parse(line) as SavedRun | null;
      return saved?.run ? [saved] : [];
    } catch {
      return [];
    }
  });
}

export function appendRun(file: string, saved: SavedRun): void {
  mkdirSync(dirname(file), { recursive: true });
  // `flush` puts the line on the disk: a flat battery loses nothing that has ended.
  appendFileSync(file, `${JSON.stringify(saved)}\n`, { flush: true });
}

/** Writes beside the file and renames, so that the file is never left half written. */
export function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}
