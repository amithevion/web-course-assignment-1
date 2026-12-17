// Jest `setupFiles` entry: runs in every worker before a test file imports the config module.
import { forceTestEnv } from './test_env';

forceTestEnv();
