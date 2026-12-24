/**
 * @contract
 * @id taste-sampler
 * @version 1.0.0
 * @input {Object} answers plus optional overrides
 * @output {Object} sampling config { temperature, top_p, top_k, max_tokens, seed, numericSeed }
 * @failure none (pure)
 * @deterministic true
 */
import { createHash } from 'crypto';

// Sampling parameters for LLM calls. Balanced for variety without chaos.
// temperature: 0.7 = creative but coherent.
// top_p: 0.9 = nucleus sampling, cuts the long tail of unlikely tokens.
// top_k: 40 = hard cap on candidate tokens per step.
export const DEFAULT_SAMPLING = {
  temperature: 0.7,
  top_p: 0.9,
  top_k: 40,
  max_tokens: 2000,
};

// Derive a deterministic seed from the user's answers so the same
// answer combination always produces the same draw, while different
// combinations produce different outputs.
//
// Keys are sorted at every nesting level so the hash is stable regardless
// of key insertion order, and every leaf value is included (a plain
// JSON.stringify(replacerArray) would drop nested keys).
function stableStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return (
    '{' +
    keys
      .map((k) => JSON.stringify(k) + ':' + stableStringify(value[k]))
      .join(',') +
    '}'
  );
}

export function deriveSeed(answers) {
  const payload = stableStringify(answers || {});
  return createHash('sha256').update(payload).digest('hex');
}

// Derive a signed 32-bit integer seed from the first 8 hex characters of
// deriveSeed(). OpenAI's /v1/chat/completions requires `seed` to be an int32,
// not a 64-char hex string.
export function deriveNumericSeed(answers) {
  const hex = deriveSeed(answers);
  return parseInt(hex.slice(0, 8), 16) | 0;
}

// Build a sampling config seeded from user answers.
export function samplingConfig(answers, overrides = {}) {
  const seed = deriveSeed(answers);
  const config = {
    ...DEFAULT_SAMPLING,
    seed,                                        // hex string for Anthropic
    numericSeed: parseInt(seed.slice(0, 8), 16) | 0, // int32 for OpenAI
  };
  // Undefined overrides do not replace the defaults, so an unset temperature
  // keeps the sampler default instead of becoming `undefined`.
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) config[key] = value;
  }
  return config;
}
