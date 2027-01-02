// The only provider: checkEnv refuses any other LLM_PROVIDER at startup.
export {
  createOllamaClient as createLlmClient,
  describeOllamaModel as describeLlm,
  ollamaBaseUrl as llmBaseUrl,
} from './ollama_client';
