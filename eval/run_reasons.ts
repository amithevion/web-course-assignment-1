import dotenv from 'dotenv';
import { judgeReasons } from './reasons';

// JUDGE_MODEL and OLLAMA_BASE_URL may be in .env, as the settings of the server.
dotenv.config({ quiet: true });

void judgeReasons(process.argv.slice(2), {
  folder: 'eval',
  log: (line) => console.log(line),
}).then((code) => {
  process.exitCode = code;
});
