import { describe, it } from 'node:test';
import assert from 'node:assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { FileConflictError } from '../../core/writer.js';
import { checkInitConflicts } from '../../taste.cli.js';

const { dirname, join } = path;

function makeTmpDir() {
  return path.join(os.tmpdir(), `taste-init-conflict-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

function writeFile(dir, rel, content) {
  const full = join(dir, rel);
  fs.mkdirSync(dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function removeDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

describe('checkInitConflicts', () => {
  it('throws FileConflictError when taste-concept.json already exists and --force is not set', () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    writeFile(dir, 'taste-concept.json', '{}');
    try {
      assert.throws(
        () => checkInitConflicts({ outputDir: dir, stack: 'vanilla', force: false }),
        FileConflictError,
      );
    } finally {
      removeDir(dir);
    }
  });

  it('does not throw when no output files exist', () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    try {
      assert.doesNotThrow(() => checkInitConflicts({ outputDir: dir, stack: 'vanilla', force: false }));
    } finally {
      removeDir(dir);
    }
  });

  it('does not throw when --force is set even if files exist', () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    writeFile(dir, 'taste-concept.json', '{}');
    writeFile(dir, 'index.html', '<html></html>');
    try {
      assert.doesNotThrow(() => checkInitConflicts({ outputDir: dir, stack: 'vanilla', force: true }));
    } finally {
      removeDir(dir);
    }
  });

  it('detects the adapter primary output file as a conflict', () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    writeFile(dir, 'src/TastePage.jsx', 'x');
    try {
      assert.throws(
        () => checkInitConflicts({ outputDir: dir, stack: 'react', force: false }),
        FileConflictError,
      );
    } finally {
      removeDir(dir);
    }
  });
});
