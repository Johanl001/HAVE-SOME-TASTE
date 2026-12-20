import { describe, it } from 'node:test';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
import * as fs from 'node:fs';
import * as path from 'path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const files = pkg.files || [];

// `npm pack` only ships the entries listed in package.json "files" (plus
// package.json/README/LICENSE). Verifying those entries resolve on disk is the
// sandbox-safe equivalent of `npm pack --dry-run`, since spawning npm is not
// available in every execution environment.
function entryExists(entry) {
  const full = path.join(ROOT, entry);
  if (entry.endsWith('/')) {
    return fs.existsSync(full) && fs.readdirSync(full).length > 0;
  }
  return fs.existsSync(full);
}

describe('packed artifact', () => {
  it('package.json "files" field lists the required package entries', () => {
    for (const required of [
      'taste.cli.js',
      'core/',
      'skills/',
      'config/',
    ]) {
      assert.ok(files.includes(required), `package.json files field should include ${required}`);
      assert.ok(entryExists(required), `packed artifact entry ${required} must resolve on disk`);
    }
  });

  it('packed artifact includes required files and excludes tests/', () => {
    for (const required of [
      'taste.cli.js',
      'core/engine.js',
      'core/writer.js',
      'skills/adapters/vanilla.js',
      'skills/dimensions/index.js',
    ]) {
      assert.ok(entryExists(required), `packed artifact should include ${required}`);
    }
    assert.ok(!files.includes('tests/'), 'packed artifact must not include tests/');
    assert.ok(!files.some((f) => f.startsWith('tests')), 'packed artifact must not include tests/');
  });

  it('each package.json exports entry target is importable', async () => {
    // The "." entry is the CLI itself, which runs main() on import — verify it
    // exists on disk instead. The subpath exports are pure modules we import.
    assert.ok(
      fs.existsSync(path.join(ROOT, 'taste.cli.js')),
      'exports entry "." (taste.cli.js) must exist',
    );
    for (const target of [
      'core/engine.js',
      'core/sampler.js',
      'core/cache.js',
      'core/config.js',
      'core/writer.js',
    ]) {
      const mod = await import(`../${target}`);
      assert.ok(mod && typeof mod === 'object', `exports entry ./... must import: ${target}`);
    }
  });
});
