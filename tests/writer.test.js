import { describe, it } from 'node:test';
import assert from 'node:assert';
import { writeFiles, FileConflictError } from '../core/writer.js';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

function makeTmpDir() {
  return path.join(os.tmpdir(), `taste-writer-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

function cleanup(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe('file writer', () => {
  it('writes files to disk with parent directory creation', () => {
    const testDir = makeTmpDir();
    try {
      const written = writeFiles(
        [
          { path: 'sub/dir/index.html', content: '<html></html>' },
          { path: 'style.css', content: 'body {}' },
        ],
        { outputDir: testDir },
      );
      assert.strictEqual(written.length, 2);
      assert.ok(fs.existsSync(path.join(testDir, 'sub', 'dir', 'index.html')));
      assert.ok(fs.existsSync(path.join(testDir, 'style.css')));
      assert.strictEqual(
        fs.readFileSync(path.join(testDir, 'sub', 'dir', 'index.html'), 'utf8'),
        '<html></html>',
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('throws FileConflictError when file exists without --force', () => {
    const testDir = makeTmpDir();
    try {
      writeFiles([{ path: 'exists.txt', content: 'original' }], { outputDir: testDir });
      assert.throws(
        () => writeFiles([{ path: 'exists.txt', content: 'new' }], { outputDir: testDir }),
        FileConflictError,
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('never writes any file when a conflict exists (atomic two-phase write)', () => {
    const testDir = makeTmpDir();
    try {
      writeFiles([{ path: 'exists.txt', content: 'original' }], { outputDir: testDir });

      assert.throws(
        () =>
          writeFiles(
            [
              { path: 'new-file.txt', content: 'never written' },
              { path: 'exists.txt', content: 'new' },
            ],
            { outputDir: testDir },
          ),
        FileConflictError,
      );

      // The non-existent file must never have been written to disk.
      assert.ok(!fs.existsSync(path.join(testDir, 'new-file.txt')));
      // The conflicting file must remain untouched.
      assert.strictEqual(
        fs.readFileSync(path.join(testDir, 'exists.txt'), 'utf8'),
        'original',
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('overwrites existing files with --force', () => {
    const testDir = makeTmpDir();
    try {
      writeFiles([{ path: 'exists.txt', content: 'original' }], { outputDir: testDir });
      const written = writeFiles(
        [{ path: 'exists.txt', content: 'overwritten' }],
        { outputDir: testDir, force: true },
      );
      assert.strictEqual(written.length, 1);
      assert.strictEqual(
        fs.readFileSync(path.join(testDir, 'exists.txt'), 'utf8'),
        'overwritten',
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('rejects path traversal', () => {
    const testDir = makeTmpDir();
    try {
      assert.throws(
        () =>
          writeFiles([{ path: '../../outside.txt', content: 'x' }], { outputDir: testDir }),
        /traversal/,
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('throws on invalid file entry', () => {
    const testDir = makeTmpDir();
    try {
      assert.throws(
        () => writeFiles([{ path: 'bad.txt', content: 123 }], { outputDir: testDir }),
        /Invalid file entry/,
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('rejects writes through a symlinked directory escaping outputDir', (t) => {
    const testDir = makeTmpDir();
    const escapeDir = makeTmpDir();
    try {
      let symlinkSupported = true;
      try {
        fs.symlinkSync(escapeDir, path.join(testDir, 'link'));
      } catch {
        symlinkSupported = false;
      }
      if (!symlinkSupported) {
        t.skip('symlinks are not supported on this system');
        return;
      }
      assert.throws(
        () =>
          writeFiles([{ path: 'link/outside.txt', content: 'x' }], { outputDir: testDir }),
        /traversal/,
      );
      // Nothing was written outside the output directory.
      assert.ok(!fs.existsSync(path.join(escapeDir, 'outside.txt')));
    } finally {
      cleanup(testDir);
      cleanup(escapeDir);
    }
  });

  it('rejects writes through a broken symlink escaping outputDir', (t) => {
    const testDir = makeTmpDir();
    try {
      let symlinkSupported = true;
      try {
        // Dangling symlink: target does not exist, so realpath cannot resolve it.
        fs.symlinkSync('/nonexistent/target', path.join(testDir, 'link'));
      } catch {
        symlinkSupported = false;
      }
      if (!symlinkSupported) {
        t.skip('symlinks are not supported on this system');
        return;
      }
      assert.throws(
        () =>
          writeFiles([{ path: 'link/outside.txt', content: 'x' }], { outputDir: testDir }),
        /traversal/,
      );
    } finally {
      cleanup(testDir);
    }
  });

  it('allows writes through an outputDir symlink to a real directory', (t) => {
    const testDir = makeTmpDir();
    const aliasDir = makeTmpDir();
    try {
      fs.mkdirSync(testDir, { recursive: true });
      try {
        fs.symlinkSync(testDir, aliasDir);
      } catch {
        t.skip('symlinks are not supported on this system');
        return;
      }

      const written = writeFiles(
        [{ path: 'output.txt', content: 'written' }],
        { outputDir: aliasDir },
      );

      assert.strictEqual(written.length, 1);
      assert.strictEqual(
        fs.readFileSync(path.join(testDir, 'output.txt'), 'utf8'),
        'written',
      );
    } finally {
      cleanup(testDir);
      cleanup(aliasDir);
    }
  });

  it('propagates filesystem errors that are not ENOENT instead of swallowing them', () => {
    const testDir = makeTmpDir();
    fs.mkdirSync(testDir, { recursive: true });
    try {
      // A path through an existing file component cannot be resolved as a
      // directory; the error must surface rather than be treated as "missing".
      fs.writeFileSync(path.join(testDir, 'blocker'), 'not a dir');
      assert.throws(
        () =>
          writeFiles([{ path: 'blocker/nested.txt', content: 'x' }], { outputDir: testDir }),
        /Error/,
      );
      // Nothing was written by the failed batch: blocker is still the original file.
      assert.ok(fs.statSync(path.join(testDir, 'blocker')).isFile());
    } finally {
      cleanup(testDir);
    }
  });

  it('rolls back files written before a mid-batch write failure', () => {
    const testDir = makeTmpDir();
    fs.mkdirSync(testDir, { recursive: true });
    try {
      // `blocker` is a file, so the second write's target directory cannot be
      // created; the batch must fail after writing the first file.
      fs.writeFileSync(path.join(testDir, 'blocker'), 'not a dir');
      assert.throws(
        () =>
          writeFiles(
            [
              { path: 'first.txt', content: 'should be rolled back' },
              { path: 'blocker/second.txt', content: 'never committed' },
            ],
            { outputDir: testDir },
          ),
        /Error/,
      );

      // The first file must not remain on disk after the failed batch.
      assert.ok(!fs.existsSync(path.join(testDir, 'first.txt')));
      assert.ok(!fs.existsSync(path.join(testDir, 'blocker', 'second.txt')));
    } finally {
      cleanup(testDir);
    }
  });

  it('restores overwritten originals when a --force batch fails midway', () => {
    const testDir = makeTmpDir();
    try {
      writeFiles([{ path: 'exists.txt', content: 'original' }], { outputDir: testDir });

      // blocker is a file, so the second write's target directory cannot be created.
      fs.writeFileSync(path.join(testDir, 'blocker'), 'not a dir');

      assert.throws(
        () =>
          writeFiles(
            [
              { path: 'exists.txt', content: 'overwritten' },
              { path: 'blocker/second.txt', content: 'never committed' },
            ],
            { outputDir: testDir, force: true },
          ),
        /Error/,
      );

      // The overwritten original must be restored, not deleted.
      assert.strictEqual(
        fs.readFileSync(path.join(testDir, 'exists.txt'), 'utf8'),
        'original',
      );
    } finally {
      cleanup(testDir);
    }
  });
});
