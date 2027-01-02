// The only provider: checkEnv refuses any other LLM_PROVIDER at startup.
export {
  createOllamaClient as createLlmClient,
  describeOllamaModel as describeLlm,
} from './ollama_client';
