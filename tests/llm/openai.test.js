import { describe, it } from 'node:test';
import assert from 'node:assert';
import { OpenAILLM, OpenAILLMError } from '../../core/llm/openai.js';

const origFetch = globalThis.fetch;

function restoreFetch() {
  globalThis.fetch = origFetch;
}

describe('OpenAILLM', () => {
  it('throws when no API key provided', () => {
    restoreFetch();
    assert.throws(() => new OpenAILLM({}), OpenAILLMError);
  });

  it('sends correct request shape with integer seed', async () => {
    let capturedBody = null;
    let capturedHeaders = null;
    let capturedUrl = null;
    globalThis.fetch = async (url, opts) => {
      capturedUrl = url;
      capturedHeaders = opts.headers;
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
      };
    };
    try {
      const llm = new OpenAILLM({
        apiKey: 'sk-test',
        model: 'gpt-4o-mini',
        maxTokens: 500,
        temperature: 0.5,
      });
      await llm.call('test prompt', { numericSeed: 12345 });
      assert.strictEqual(capturedHeaders.Authorization, 'Bearer sk-test');
      assert.strictEqual(capturedBody.model, 'gpt-4o-mini');
      assert.strictEqual(capturedBody.max_tokens, 500);
      assert.strictEqual(capturedBody.temperature, 0.5);
      assert.strictEqual(capturedBody.messages[0].content, 'test prompt');
      // OpenAI requires a 32-bit integer seed, not a hex string.
      assert.strictEqual(capturedBody.seed, 12345);
      assert.ok(Number.isInteger(capturedBody.seed));
      assert.ok(capturedUrl.includes('/chat/completions'));
    } finally {
      restoreFetch();
    }
  });

  it('retries on 429 rate limit then succeeds', async () => {
    let attempts = 0;
    globalThis.fetch = async () => {
      attempts++;
      if (attempts < 3) {
        return { ok: false, status: 429, statusText: 'rate limited', text: async () => '' };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'success' } }] }),
      };
    };
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-test', retries: 3, sleep: async () => {} });
      const result = await llm.call('prompt');
      assert.strictEqual(result, 'success');
      assert.strictEqual(attempts, 3);
    } finally {
      restoreFetch();
    }
  });

  it('throws on 401 unauthorized', async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      statusText: 'unauthorized',
      text: async () => 'invalid api key',
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-bad' });
      await assert.rejects(
        llm.call('prompt'),
        (err) => err instanceof OpenAILLMError && err.status === 401,
      );
    } finally {
      restoreFetch();
    }
  });

  it('supports custom llmBaseUrl for alternative providers', async () => {
    let capturedUrl = null;
    globalThis.fetch = async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
      };
    };
    try {
      const llm = new OpenAILLM({
        apiKey: 'sk-test',
        provider: 'openrouter',
        llmBaseUrl: 'https://openrouter.ai/api/v1',
      });
      await llm.call('prompt');
      assert.ok(
        capturedUrl.startsWith('https://openrouter.ai/api/v1/chat/completions'),
        `unexpected url: ${capturedUrl}`,
      );
    } finally {
      restoreFetch();
    }
  });

  it('uses 4000 as the default maxTokens', () => {
    delete process.env.OPENAI_API_KEY;
    const llm = new OpenAILLM({ apiKey: 'sk-test' });
    assert.strictEqual(llm.maxTokens, 4000);
  });

  it('throws when output is truncated at finish_reason length', async () => {
    delete process.env.OPENAI_API_KEY;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: 'partial output' }, finish_reason: 'length' }],
      }),
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-test' });
      await assert.rejects(
        llm.call('prompt'),
        (err) => err instanceof OpenAILLMError && /truncat|token limit/i.test(err.message),
      );
    } finally {
      restoreFetch();
      delete process.env.OPENAI_API_KEY;
    }
  });

  it('never treats reasoning text as generated output', async () => {
    delete process.env.OPENAI_API_KEY;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { reasoning: 'hidden chain-of-thought', content: '' } }],
      }),
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-test' });
      await assert.rejects(
        llm.call('prompt'),
        (err) => err instanceof OpenAILLMError,
      );
    } finally {
      restoreFetch();
      delete process.env.OPENAI_API_KEY;
    }
  });

  it('returns message content when both reasoning and content are present', async () => {
    delete process.env.OPENAI_API_KEY;
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { reasoning: 'hidden chain-of-thought', content: 'real output' } }],
      }),
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-test' });
      const result = await llm.call('prompt');
      assert.strictEqual(result, 'real output');
    } finally {
      restoreFetch();
      delete process.env.OPENAI_API_KEY;
    }
  });

  it('401 error advises checking the API key', async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      statusText: 'unauthorized',
      text: async () => 'invalid credentials',
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-bad', provider: 'openai' });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof OpenAILLMError &&
          err.status === 401 &&
          /API key|--api-key/i.test(err.message),
        'expected 401 error to advise checking the API key',
      );
    } finally {
      restoreFetch();
    }
  });

  it('404 error advises checking the model', async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status: 404,
      statusText: 'not found',
      text: async () => 'not found',
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-test', provider: 'openai' });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof OpenAILLMError &&
          err.status === 404 &&
          /model|--model/i.test(err.message),
        'expected 404 error to advise checking the model',
      );
    } finally {
      restoreFetch();
    }
  });

  it('429 error after retries advises waiting or retrying', async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status: 429,
      statusText: 'too many requests',
      text: async () => 'too many requests',
    });
    try {
      const llm = new OpenAILLM({ apiKey: 'sk-test', provider: 'openai', retries: 1, sleep: async () => {} });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof OpenAILLMError &&
          err.status === 429 &&
          /retry|--retries/i.test(err.message),
        'expected 429 error to advise waiting or retrying',
      );
    } finally {
      restoreFetch();
    }
  });

  it('timeout error advises increasing --timeout', async () => {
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
      const llm = new OpenAILLM({
        apiKey: 'sk-test',
        provider: 'openai',
        timeout: 50,
        sleep: async () => {},
      });
      await assert.rejects(
        llm.call('prompt'),
        (err) =>
          err instanceof OpenAILLMError &&
          /--timeout|try increasing/i.test(err.message),
        'expected timeout error to advise increasing --timeout',
      );
    } finally {
      restoreFetch();
    }
  });
});
