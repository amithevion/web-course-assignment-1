import dotenv from 'dotenv';
import { createAnalyzer } from '../src/analyzers';
import { describeLlm } from '../src/llm';
import { evaluate } from './evaluate';
import { score } from './metrics';

// OLLAMA_MODEL and the other settings may be in .env, as for the server.
dotenv.config({ quiet: true });

void evaluate(process.argv.slice(2), {
  createAnalyzer,
  score,
  describeModel: describeLlm,
  clock: { now: () => performance.now(), date: () => new Date() },
  folder: 'eval',
  log: (line) => console.log(line),
}).then((code) => {
  process.exitCode = code;
});
