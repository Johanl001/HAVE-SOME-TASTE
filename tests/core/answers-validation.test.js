import { describe, it } from 'node:test';
import assert from 'node:assert';
import { validateAnswers } from '../../taste.cli.js';
import { TasteConfigError } from '../../core/config.js';

const validAnswers = {
  q1: { option: 'printed-book' },
  q2: { option: 'monochrome' },
  q3: { option: 'none' },
};

describe('validateAnswers', () => {
  it('returns valid answers unchanged', () => {
    assert.deepStrictEqual(validateAnswers(validAnswers), validAnswers);
  });

  it('throws when answers is not an object', () => {
    assert.throws(() => validateAnswers(null), TasteConfigError);
    assert.throws(() => validateAnswers('not an object'), TasteConfigError);
    assert.throws(() => validateAnswers([1, 2]), TasteConfigError);
  });

  it('throws when a required question is missing', () => {
    assert.throws(
      () => validateAnswers({ q1: { option: 'printed-book' }, q3: { option: 'none' } }),
      TasteConfigError,
    );
  });

  it('throws when a question option is unknown for its dimension', () => {
    assert.throws(
      () =>
        validateAnswers({ q1: { option: 'not-a-real-option' }, q2: { option: 'monochrome' }, q3: { option: 'none' } }),
      TasteConfigError,
    );
  });
});
