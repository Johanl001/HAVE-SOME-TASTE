import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AnthropicLLM, AnthropicLLMError } from '../../core/llm/anthropic.js';

const origEnv = process.env.ANTHROPIC_API_KEY;
const origFetch = globalThis.fetch;

describe('AnthropicLLM', () => {
  it('throws when no API key provided', () => {
    delete process.env.ANTHROPIC_API_KEY;
    assert.throws(() => new AnthropicLLM({}), AnthropicLLMError);
  });

  it('uses claude-sonnet-5-6 as the default model', () => {
    delete process.env.ANTHROPIC_API_KEY;
    const llm = new AnthropicLLM({ apiKey: 'sk-test' });
    assert.strictEqual(llm.model, 'claude-sonnet-5-6');
  });

  it('accepts API key from constructor', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ content: [{ type: 'text', text: 'Hello' }] }),
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test' });
      const result = await llm.call('prompt');
      assert.strictEqual(result, 'Hello');
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('sends correct request shape', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    let capturedBody = null;
    let capturedHeaders = null;
    globalThis.fetch = async (url, opts) => {
      capturedBody = JSON.parse(opts.body);
      capturedHeaders = opts.headers;
      return {
        ok: true,
        status: 200,
        json: async () => ({ content: [{ type: 'text', text: 'ok' }] }),
      };
    };
    try {
      const llm = new AnthropicLLM({
        apiKey: 'sk-test',
        model: 'claude-3-haiku',
        maxTokens: 500,
        temperature: 0.5,
      });
      await llm.call('test prompt');
      assert.strictEqual(capturedHeaders['x-api-key'], 'sk-test');
      assert.strictEqual(capturedHeaders['anthropic-version'], '2023-06-01');
      assert.strictEqual(capturedBody.model, 'claude-3-haiku');
      assert.strictEqual(capturedBody.max_tokens, 500);
      assert.strictEqual(capturedBody.temperature, 0.5);
      assert.strictEqual(capturedBody.messages[0].content, 'test prompt');
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('retries on 429 rate limit then succeeds', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    let attempts = 0;
    globalThis.fetch = async () => {
      attempts++;
      if (attempts < 3) {
        return { ok: false, status: 429, statusText: 'rate limited', text: async () => '' };
      }
      return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'success' }] }) };
    };
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test', retries: 3, sleep: async () => {} });
      const result = await llm.call('prompt');
      assert.strictEqual(result, 'success');
      assert.strictEqual(attempts, 3);
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('throws on 401 unauthorized', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      statusText: 'unauthorized',
      text: async () => 'invalid api key',
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-bad' });
      await assert.rejects(
        llm.call('prompt'),
        (err) => err instanceof AnthropicLLMError && err.status === 401,
      );
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('parses multiple content blocks', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        content: [
          { type: 'text', text: 'Hello ' },
          { type: 'text', text: 'World' },
        ],
      }),
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test' });
      const result = await llm.call('prompt');
      assert.strictEqual(result, 'Hello World');
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('uses 4000 as the default maxTokens', () => {
    delete process.env.ANTHROPIC_API_KEY;
    const llm = new AnthropicLLM({ apiKey: 'sk-test' });
    assert.strictEqual(llm.maxTokens, 4000);
  });

  it('throws when output is truncated at max_tokens', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: 'text', text: 'partial output' }],
        stop_reason: 'max_tokens',
      }),
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test' });
      await assert.rejects(
        llm.call('prompt'),
        (err) => err instanceof AnthropicLLMError && /max_tokens|truncat/i.test(err.message),
      );
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('401 error advises checking the API key', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      statusText: 'unauthorized',
      text: async () => 'invalid credentials',
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-bad' });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof AnthropicLLMError &&
          err.status === 401 &&
          /API key|--api-key/i.test(err.message),
        'expected 401 error to advise checking the API key',
      );
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('404 error advises checking the model', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: false,
      status: 404,
      statusText: 'not found',
      text: async () => 'not found',
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test' });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof AnthropicLLMError &&
          err.status === 404 &&
          /model|--model/i.test(err.message),
        'expected 404 error to advise checking the model',
      );
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('429 error after retries advises waiting or retrying', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async () => ({
      ok: false,
      status: 429,
      statusText: 'too many requests',
      text: async () => 'too many requests',
    });
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test', retries: 1, sleep: async () => {} });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof AnthropicLLMError &&
          err.status === 429 &&
          /retry|--retries/i.test(err.message),
        'expected 429 error to advise waiting or retrying',
      );
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });

  it('timeout error advises increasing --timeout', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    globalThis.fetch = async (_url, opts) => {
      return new Promise((resolve, reject) => {
        const onAbort = () =>
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        if (opts.signal) {
          if (opts.signal.aborted) {
            onAbort();
            return;
          }
          opts.signal.addEventListener('abort', onAbort, { once: true });
        }
      });
    };
    try {
      const llm = new AnthropicLLM({ apiKey: 'sk-test', timeout: 50, sleep: async () => {} });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof AnthropicLLMError &&
          /--timeout|try increasing/i.test(err.message),
        'expected timeout error to advise increasing --timeout',
      );
    } finally {
      globalThis.fetch = origFetch;
      delete process.env.ANTHROPIC_API_KEY;
    }
  });
});
