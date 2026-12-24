import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { TasteEngine } from '../../core/engine.js';
import { cacheClear } from '../../core/cache.js';
import { comboFromAnswers } from '../../skills/dimensions/index.js';

describe('TasteEngine loadConcept schema validation', () => {
  const tmpDir = join(process.cwd(), 'tmp-engine-test');
  let engine;

  afterEach(() => {
    cacheClear();
    try { rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  function writeConcept(overrides = {}) {
    const payload = {
      answers: { q1: { option: 'printed-book', dimension: 'typography' } },
      concept: 'a clean editorial concept',
      ...overrides,
    };
    const path = join(tmpDir, 'taste-concept.json');
    mkdirSync(tmpDir, { recursive: true });
    writeFileSync(path, JSON.stringify(payload), 'utf8');
    return path;
  }

  it('loads a valid concept file', () => {
    engine = new TasteEngine();
    const path = writeConcept();
    const payload = engine.loadConcept(path);
    assert.strictEqual(payload.concept, 'a clean editorial concept');
    assert.ok(payload.answers);
  });

  it('throws when concept is not a non-empty string', () => {
    engine = new TasteEngine();
    const path = writeConcept({ concept: '' });
    assert.throws(() => engine.loadConcept(path), /invalid concept/);
  });

  it('throws when answers is missing', () => {
    engine = new TasteEngine();
    const path = writeConcept({ answers: undefined });
    assert.throws(() => engine.loadConcept(path), /missing required field: answers/);
  });

  it('throws when file contains invalid JSON', () => {
    engine = new TasteEngine();
    mkdirSync(tmpDir, { recursive: true });
    const path = join(tmpDir, 'taste-concept.json');
    writeFileSync(path, '{ not valid json', 'utf8');
    assert.throws(() => engine.loadConcept(path));
  });

  it('runs interactive question flow when answers are provided', async () => {
    const { runQuestionFlow } = await import('../../skills/questions/flow.js');
    setTimeout(() => {
      process.stdin.emit('data', '1\n');
      setTimeout(() => {
        process.stdin.emit('data', '2\n');
        setTimeout(() => {
          process.stdin.emit('data', '3\n');
        }, 20);
      }, 20);
    }, 20);
    const answers = await runQuestionFlow();
    assert.strictEqual(answers.q1.optionId, 'printed-book');
    assert.strictEqual(answers.q2.optionId, 'monochrome-asymmetric');
    assert.strictEqual(answers.q3.optionId, 'bounce-glitch');
  });
});

describe('TasteEngine sampling temperature', () => {
  afterEach(() => {
    cacheClear();
  });

  function capturingLlm(text) {
    const calls = [];
    return {
      calls,
      call: async (_prompt, config) => {
        calls.push(config);
        return text;
      },
    };
  }

  const answers = {
    q1: { option: 'printed-book', dimension: 'typography' },
  };

  it('sends the configured temperature to the LLM in generateConcept', async () => {
    const llm = capturingLlm('a concept');
    const engine = new TasteEngine({ llm, config: { temperature: 0.2 } });
    await engine.generateConcept(answers);
    assert.ok(llm.calls.some((c) => c.temperature === 0.2), `expected temperature 0.2, got ${JSON.stringify(llm.calls)}`);
  });

  it('sends the configured temperature to the LLM in build', async () => {
    const llm = capturingLlm('<div>output</div>');
    const engine = new TasteEngine({ llm, config: { temperature: 0.9 } });
    await engine.build(answers, 'a concept');
    assert.ok(llm.calls.some((c) => c.temperature === 0.9), `expected temperature 0.9, got ${JSON.stringify(llm.calls)}`);
  });

  it('falls back to the default 0.7 temperature when none is configured', async () => {
    const llm = capturingLlm('a concept');
    const engine = new TasteEngine({ llm, config: {} });
    await engine.generateConcept(answers);
    assert.ok(llm.calls.some((c) => c.temperature === 0.7), `expected temperature 0.7, got ${JSON.stringify(llm.calls)}`);
  });
});

describe('buildPrompt design tokens', () => {
  const engine = new TasteEngine();
  const answers = {
    q1: { option: 'printed-book', dimension: 'typography' },
    q2: { option: 'muted-earth', dimension: 'color-logic' },
    q3: { option: 'none', dimension: 'motion' },
  };
  const combo = comboFromAnswers(answers);

  it('includes design tokens (colors, fonts, spacing) for every dimension', () => {
    const prompt = engine.buildPrompt(answers, 'a concept', null, combo);
    assert.ok(prompt.includes('fontHeading: serif'));
    assert.ok(prompt.includes('fontBody: serif'));
    assert.ok(prompt.includes('background: #f5f1e8'));
    assert.ok(prompt.includes('accent: #b06a3e'));
    assert.ok(prompt.includes('lineHeight: 1.6'));
    assert.ok(prompt.includes('padding: 2rem'));
  });

  it('sends more than labels and descriptions', () => {
    const prompt = engine.buildPrompt(answers, 'a concept', null, combo);
    assert.ok(prompt.includes('Printed book'));
    assert.ok(prompt.includes('Muted earth'));
    assert.ok(prompt.includes('fontHeading'));
    assert.ok(prompt.includes('background'));
    assert.ok(prompt.includes('palette'));
  });
});
