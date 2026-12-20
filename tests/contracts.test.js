import { describe, it } from 'node:test';
import assert from 'node:assert';
import * as dimensions from '../skills/dimensions/index.js';
import * as questions from '../skills/questions/flow.js';
import * as subtract from '../skills/critique/subtract.js';
import * as genericReport from '../skills/critique/generic-report.js';
import * as vanilla from '../skills/adapters/vanilla.js';
import * as react from '../skills/adapters/react.js';
import * as vue from '../skills/adapters/vue.js';
import * as svelte from '../skills/adapters/svelte.js';

const SKILLS = [
  { name: 'taste-dimensions', module: dimensions, id: 'taste-dimensions', main: 'comboFromAnswers' },
  { name: 'taste-questions', module: questions, id: 'taste-questions', main: 'runQuestionFlow' },
  { name: 'critique-subtract', module: subtract, id: 'critique-subtract', main: 'SubtractSkill' },
  { name: 'critique-generic-report', module: genericReport, id: 'critique-generic-report', main: 'generateGenericReport' },
  { name: 'adapter-vanilla', module: vanilla, id: 'adapter-vanilla', main: 'generate' },
  { name: 'adapter-react', module: react, id: 'adapter-react', main: 'generate' },
  { name: 'adapter-vue', module: vue, id: 'adapter-vue', main: 'generate' },
  { name: 'adapter-svelte', module: svelte, id: 'adapter-svelte', main: 'generate' },
];

describe('skill contracts', () => {
  for (const skill of SKILLS) {
    it(`${skill.name} exports a non-empty string id`, () => {
      assert.strictEqual(typeof skill.module.id, 'string', `${skill.name}: id must be a string`);
      assert.ok(skill.module.id.length > 0, `${skill.name}: id must be non-empty`);
      assert.strictEqual(skill.module.id, skill.id, `${skill.name}: id should match its contract`);
    });

    it(`${skill.name} exports a non-empty string version`, () => {
      assert.strictEqual(typeof skill.module.version, 'string', `${skill.name}: version must be a string`);
      assert.ok(skill.module.version.length > 0, `${skill.name}: version must be non-empty`);
    });

    it(`${skill.name} exposes its main function (${skill.main})`, () => {
      assert.strictEqual(
        typeof skill.module[skill.main],
        'function',
        `${skill.name}: ${skill.main} must be a function`,
      );
    });
  }
});
