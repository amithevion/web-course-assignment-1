/** What a result file says about how its versions were measured. */
export interface Measured {
  model: string | null;
  versions: Record<string, { promptVersion: string | null }>;
}

export interface Current {
  /** The default model. */
  model: string;
  /** The prompt version of every version with a model. */
  promptVersions: Record<string, string | null>;
}

/**
 * The model versions of a committed result file that were measured with another prompt or model
 * than the current ones, each with the command that measures them again.
 */
export function staleResults(dataset: string, results: Measured, current: Current): string[] {
  return Object.entries(results.versions)
    .filter(([name]) => name !== 'rules')
    .filter(
      ([name, { promptVersion }]) =>
        promptVersion !== current.promptVersions[name] || results.model !== current.model,
    )
    .map(
      ([name, { promptVersion }]) =>
        `eval/results/${dataset}.json: ${name} was measured with prompt ${promptVersion} and model ${results.model}, now they are ${current.promptVersions[name]} and ${current.model}. Run \`npm run eval -- --dataset ${dataset}\` with OLLAMA_MODEL=${current.model} and commit the file.`,
    );
}
