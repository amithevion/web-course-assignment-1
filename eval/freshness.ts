/** What a version was measured with, besides the model. Both are null without a model. */
export interface Measurement {
  promptVersion: string | null;
  /** A hash of how the model is called besides the prompt. */
  callSettings: string | null;
}

/** What a result file says about how its versions were measured. */
export interface Measured {
  model: string | null;
  versions: Record<string, Measurement>;
}

export interface Current {
  /** The default model. */
  model: string;
  /** Every version with a model. */
  versions: Record<string, Measurement>;
}

/**
 * The model versions of a committed result file that were measured with another prompt, other call
 * settings or another model than the current ones, each with the command that measures them again.
 */
export function staleResults(dataset: string, results: Measured, current: Current): string[] {
  return Object.entries(results.versions)
    .filter(([name]) => name !== 'rules')
    .filter(
      ([name, { promptVersion, callSettings }]) =>
        promptVersion !== current.versions[name]?.promptVersion ||
        callSettings !== current.versions[name]?.callSettings ||
        results.model !== current.model,
    )
    .map(
      ([name, { promptVersion, callSettings }]) =>
        `eval/results/${dataset}.json: ${name} was measured with prompt ${promptVersion}, call settings ${callSettings} and model ${results.model}, now they are ${current.versions[name]?.promptVersion}, ${current.versions[name]?.callSettings} and ${current.model}. Run \`npm run eval -- --dataset ${dataset}\` with OLLAMA_MODEL=${current.model} and commit the file.`,
    );
}
