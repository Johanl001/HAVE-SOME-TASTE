import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, resolveApiKey, TasteConfigError } from '../core/config.js';

describe('config loading', () => {
  const origEnv = { ...process.env };

  const clearTasteEnv = () => {
    const keys = [
      'ANTHROPIC_API_KEY',
      'OPENROUTER_API_KEY',
      'NVIDIA_API_KEY',
      'OPENAI_API_KEY',
      'LLM_API_KEY',
      'TASTE_LLM_PROVIDER',
      'TASTE_LLM_BASE_URL',
      'TASTE_MODEL',
      'TASTE_MAX_TOKENS',
      'TASTE_TEMPERATURE',
      'TASTE_OUTPUT_DIR',
      'TASTE_RETRIES',
      'TASTE_TIMEOUT',
    ];
    for (const k of keys) {
      delete process.env[k];
    }
  };

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in origEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, origEnv);
    clearTasteEnv();
  });

  it('has no global default model', async () => {
    clearTasteEnv();
    const config = await loadConfig({});
    assert.strictEqual(config.model, undefined);
    assert.strictEqual(config.maxTokens, 4000);
    assert.strictEqual(config.temperature, 0.7);
    assert.strictEqual(config.retries, 3);
    assert.strictEqual(config.timeout, 30000);
    assert.strictEqual(config.outputDir, 'taste-output');
  });

  it('does not assign the Anthropic model to non-Anthropic providers', async () => {
    clearTasteEnv();
    const config = await loadConfig({ llmProvider: 'nvidia' });
    assert.strictEqual(config.model, undefined);
    assert.strictEqual(config.llmProvider, 'nvidia');
  });

  it('env vars override defaults', async () => {
    clearTasteEnv();
    process.env.TASTE_MODEL = 'claude-3-opus';
    process.env.TASTE_TEMPERATURE = '0.9';
    const config = await loadConfig({});
    assert.strictEqual(config.model, 'claude-3-opus');
    assert.strictEqual(config.temperature, 0.9);
  });

  it('CLI flags override env vars and defaults', async () => {
    clearTasteEnv();
    process.env.TASTE_MODEL = 'claude-3-opus';
    const config = await loadConfig({ model: 'claude-3-haiku' });
    assert.strictEqual(config.model, 'claude-3-haiku');
  });

  describe('config files', () => {
    beforeEach((t) => {
      clearTasteEnv();
      const cwd = process.cwd();
      const dir = mkdtempSync(join(tmpdir(), 'taste config #'));
      t.after(() => {
        process.chdir(cwd);
        rmSync(dir, { recursive: true, force: true });
      });
      process.chdir(dir);
      writeFileSync('package.json', '{"type":"module"}');
    });

    it('layers CLI flags over the project file, environment, and defaults', async () => {
      process.env.TASTE_MAX_TOKENS = '1000';
      process.env.TASTE_RETRIES = '5';
      process.env.TASTE_TIMEOUT = '8000';
      writeFileSync('taste.config.js', 'export default { maxTokens: 2000, retries: 1 };');

      const config = await loadConfig({ retries: 0 });
      assert.strictEqual(config.retries, 0);
      assert.strictEqual(config.maxTokens, 2000);
      assert.strictEqual(config.timeout, 8000);
      assert.strictEqual(config.temperature, 0.7);
    });

    it('uses the requested relative path instead of the default file', async () => {
      writeFileSync('taste.config.js', 'export default { retries: 1 };');
      writeFileSync('custom.mjs', 'export default { retries: 2 };');

      const config = await loadConfig({ config: './custom.mjs' });
      assert.strictEqual(config.retries, 2);
    });

    it('falls back to the environment when no project file exists', async () => {
      process.env.TASTE_MODEL = 'local-model';
      const config = await loadConfig();
      assert.strictEqual(config.model, 'local-model');
      assert.strictEqual(config.maxTokens, 4000);
    });

    it('reports an invalid project file instead of using defaults', async () => {
      writeFileSync('taste.config.js', 'export default {');
      await assert.rejects(loadConfig(), (err) => {
        assert.ok(err instanceof TasteConfigError);
        assert.match(err.message, /taste\.config\.js/);
        return true;
      });
    });
  });

  it('resolveApiKey returns env key', () => {
    clearTasteEnv();
    process.env.ANTHROPIC_API_KEY = 'sk-test-123';
    assert.strictEqual(resolveApiKey({}), 'sk-test-123');
  });

  it('resolveApiKey selects the key for the configured provider', () => {
  process.env = {
    NVIDIA_API_KEY: 'nvidia-test',
    OPENROUTER_API_KEY: 'openrouter-test',
    OPENAI_API_KEY: 'openai-test',
  };

  assert.strictEqual(
    resolveApiKey({ llmProvider: 'openrouter' }),
    'openrouter-test'
  );
});

  it('resolveApiKey prioritizes an explicit API key', () => {
    process.env = {
      OPENROUTER_API_KEY: 'openrouter-test',
    };

    assert.strictEqual(
      resolveApiKey({
        llmProvider: 'openrouter',
        apiKey: 'explicit-test',
      }),
      'explicit-test'
    );
  });

  it('resolveApiKey returns empty string when the provider key is missing', () => {
    process.env = {};

    assert.strictEqual(
      resolveApiKey({ llmProvider: 'openrouter' }),
      ''
    );
  });

  it('resolveApiKey returns empty string when no key', () => {
    clearTasteEnv();
    assert.strictEqual(resolveApiKey({}), '');
  });
});
