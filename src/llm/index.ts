// The only provider: checkEnv refuses any other LLM_PROVIDER at startup.
export { createOllamaClient as createLlmClient } from './ollama_client';
