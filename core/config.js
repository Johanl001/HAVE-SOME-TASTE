/**
 * @contract
 * @id taste-config
 * @version 1.0.0
 * @input {Object} cliFlags
 * @output {Object} resolved config { model, maxTokens, temperature, retries, timeout, outputDir, llmProvider, llmBaseUrl, apiKey }
 * @failure {TasteConfigError} when config file fails to load (non-ENOENT)
 * @deterministic true
 */
import { readFileSync } from 'fs';
import { pathToFileURL } from 'url';
import { resolve as resolvePath } from 'path';

// Default configuration values.
const DEFAULTS = {
  // No global default model: each LLM provider chooses its own default
  // (see createLLM in taste.cli.js). Requiring --model where no safe
  // default exists prevents sending an Anthropic model to NVIDIA/OpenAI.
  maxTokens: 4000,
  temperature: 0.7,
  retries: 3,
  timeout: 30000,
  outputDir: 'taste-output',
  llmProvider: 'anthropic',
  llmBaseUrl: undefined,
};

// Map environment variable names to config keys.
const ENV_MAP = {
  ANTHROPIC_API_KEY: 'apiKey',
  TASTE_LLM_PROVIDER: 'llmProvider',
  TASTE_LLM_BASE_URL: 'llmBaseUrl',
  TASTE_MODEL: 'model',
  TASTE_MAX_TOKENS: 'maxTokens',
  TASTE_TEMPERATURE: 'temperature',
  TASTE_OUTPUT_DIR: 'outputDir',
  TASTE_RETRIES: 'retries',
  TASTE_TIMEOUT: 'timeout',
};

// Map LLM providers to their API key environment variables.
const PROVIDER_API_KEY_ENV = {
  anthropic: 'ANTHROPIC_API_KEY',
  nvidia: 'NVIDIA_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  openai: 'OPENAI_API_KEY',
};

export class TasteConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TasteConfigError';
  }
}

// Parse numeric env var, returning undefined if invalid/missing.
function parseNumEnv(value) {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? undefined : n;
}

// Load config from taste.config.js via dynamic import.
//
// ESM dynamic import requires a file:// URL; bare specifiers are treated as
// npm packages and absolute Windows paths throw ERR_UNSUPPORTED_ESM_URL_SCHEME.
// Converting via pathToFileURL(resolve(...)).href works on Windows, Linux, and macOS.
async function loadConfigFile(configPath) {
  try {
    // Convert to file:// URL for cross-platform ESM compatibility.
    const absPath = resolvePath(configPath);
    const fileUrl = pathToFileURL(absPath).href;
    const mod = await import(fileUrl);
    return mod.default || mod;
  } catch (err) {
    if (
      err.code === 'ERR_MODULE_NOT_FOUND' ||
      err.code === 'MODULE_NOT_FOUND' ||
      err.code === 'ENOENT'
    ) {
      return {};
    }
    throw new TasteConfigError(`Failed to load config from ${configPath}: ${err.message}`);
  }
}

// Resolve configuration from CLI flags > config file > env vars > defaults.
export async function loadConfig(cliFlags = {}) {
  const configPath = cliFlags.config || 'taste.config.js';
  const fileConfig = await loadConfigFile(configPath);

  const envConfig = {};
  for (const [envName, key] of Object.entries(ENV_MAP)) {
    const value = process.env[envName];
    if (value !== undefined) {
      envConfig[key] = key === 'maxTokens' || key === 'retries' || key === 'timeout' || key === 'temperature'
        ? parseNumEnv(value)
        : value;
    }
  }

  const resolved = { ...DEFAULTS };

  // Apply env vars.
  for (const [key, value] of Object.entries(envConfig)) {
    if (value !== undefined) resolved[key] = value;
  }

  // Apply config file values.
  for (const [key, value] of Object.entries(fileConfig)) {
    if (value !== undefined) resolved[key] = value;
  }

  // Apply CLI flags (highest priority).
  for (const [key, value] of Object.entries(cliFlags)) {
    if (key === 'config') continue;
    if (value !== undefined) resolved[key] = value;
  }

  // Normalize maxTokens to integer.
  if (resolved.maxTokens !== undefined) {
    resolved.maxTokens = Number(resolved.maxTokens);
  }

  return resolved;
}

// Resolve the effective API key from config (env or explicit).
// Explicit API keys take priority over provider-specific environment variables.
export function resolveApiKey(config, provider = config.llmProvider) {
  if (config.apiKey) return config.apiKey;

  if (!provider || provider === 'anthropic') {
    return process.env.ANTHROPIC_API_KEY || '';
  }

  const envName = PROVIDER_API_KEY_ENV[provider];

  return (envName && process.env[envName]) || process.env.LLM_API_KEY || '';
}

export default { loadConfig, resolveApiKey, TasteConfigError, DEFAULTS };
