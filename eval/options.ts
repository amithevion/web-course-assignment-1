import { parseArgs } from 'node:util';
import { AnalyzerName, ANALYZERS } from '../src/contracts/analysis';

const DATASETS = ['dev', 'test'] as const;

export interface Options {
  dataset: (typeof DATASETS)[number];
  versions: AnalyzerName[];
  limit: number | null;
}

const USAGE = `Usage: npm run eval -- [--dataset dev|test] [--versions ${ANALYZERS}] [--limit N]`;
const WINDOWS_HINT = 'In PowerShell, quote the two dashes: npm run eval "--" --dataset dev';

function parse(args: string[], env: NodeJS.ProcessEnv): Options {
  // Without the `--` npm takes the options itself, and the defaults would run instead.
  // With a lost `--versions` npm prints version numbers instead, and this code never runs.
  if (env.npm_config_dataset || env.npm_config_limit) {
    throw new Error(`npm took the options for itself. ${WINDOWS_HINT}`);
  }
  const { values } = parseArgs({
    args,
    options: {
      dataset: { type: 'string', default: 'dev' },
      versions: { type: 'string', default: ANALYZERS.join() },
      limit: { type: 'string' },
    },
  });
  const dataset = DATASETS.find((name) => name === values.dataset);
  if (!dataset) {
    throw new Error(`--dataset must be ${DATASETS.join(' or ')}, not "${values.dataset}".`);
  }
  const versions = values.versions.split(',').map((version) => version.trim());
  const unknown = versions.find((version) => !ANALYZERS.includes(version as AnalyzerName));
  if (unknown !== undefined) {
    throw new Error(
      `--versions must name versions from ${ANALYZERS.join(', ')}, not "${unknown}".`,
    );
  }
  if (values.limit !== undefined && !/^[1-9]\d*$/.test(values.limit)) {
    throw new Error(`--limit must be a whole number from 1, not "${values.limit}".`);
  }
  return {
    dataset,
    versions: [...new Set(versions as AnalyzerName[])],
    limit: values.limit === undefined ? null : Number(values.limit),
  };
}

/** Throws on an unknown option or value, with the usage in the message. */
export function parseOptions(args: string[], env = process.env): Options {
  try {
    return parse(args, env);
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${USAGE}`, { cause: error });
  }
}
