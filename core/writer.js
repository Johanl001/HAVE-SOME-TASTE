/**
 * @contract
 * @id taste-writer
 * @version 1.0.0
 * @input {Object[]} files [{ path, content }], { outputDir, force }
 * @output {string[]} written absolute file paths
 * @failure {FileConflictError} when a conflict exists without --force; {Error} on unsafe path / FS errors
 * @deterministic true
 */
import { lstatSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'fs';
import { dirname, join, normalize, resolve, sep } from 'path';

// Error thrown when a file already exists and --force is not set.
export class FileConflictError extends Error {
  constructor(paths) {
    super(`File(s) already exist. Use --force to overwrite: ${paths.join(', ')}`);
    this.name = 'FileConflictError';
    this.paths = paths;
  }
}

// Ensure a path does not escape the output directory (path traversal safety).
//
// `resolve()`-based containment is not enough on its own: a symlinked
// directory component between outputDir and the target can redirect a write
// outside the output directory even when the resolved path looks contained.
// We therefore walk each path component below outputDir with `lstat` (which
// does not follow symlinks) and reject any symlink. Unlike `realpath`,
// `lstat` also catches broken/dangling symlinks whose targets don't exist,
// which `realpath` would silently treat as literal path components.
function isSafePath(outputDir, targetPath) {
  const outputDirResolved = resolve(normalize(outputDir));
  const targetResolved = resolve(normalize(join(outputDirResolved, targetPath)));

  if (!isContained(outputDirResolved, targetResolved)) return false;

  // Reject any symlinked path component below outputDir.
  let current = outputDirResolved;
  const relative = targetResolved.slice(outputDirResolved.length).replace(/^[/\\]+/, '');
  for (const part of relative.split(sep)) {
    if (!part) continue;
    current = join(current, part);
    try {
      if (lstatSync(current).isSymbolicLink()) return false;
    } catch (err) {
      if (err.code === 'ENOENT') continue; // not yet created — nothing to reject
      throw err;
    }
  }
  return true;
}

function isContained(parentPath, childPath) {
  return childPath === parentPath || childPath.startsWith(parentPath + sep);
}

// Write generated files to disk using a two-phase atomic write pattern.
//
// files: array of { path, content }
// options: { outputDir, force }
// Returns: array of written absolute file paths.
//
// Phase 1 validates every path and detects all conflicts without writing any
// bytes. If conflicts exist and --force is not set, FileConflictError is thrown
// with zero bytes written, so the workspace is never left partially corrupted.
// `statSync` failures are treated as "file does not exist" only for ENOENT;
// other errors (e.g. EACCES) propagate as distinct filesystem errors.
// Phase 2 creates directories and commits all files to disk. If a write fails
// midway, every file already committed in this batch is removed (best effort)
// before the original error is rethrown.
export function writeFiles(files, { outputDir = process.cwd(), force = false } = {}) {
  // Phase 1: Validate ALL files before writing ANY bytes.
  const planned = [];
  const conflicts = [];

  for (const file of files) {
    if (!file.path || typeof file.content !== 'string') {
      throw new Error(`Invalid file entry: ${JSON.stringify(file)}`);
    }

    if (!isSafePath(outputDir, file.path)) {
      throw new Error(`Unsafe file path (traversal detected): ${file.path}`);
    }

    const fullPath = resolve(normalize(join(outputDir, file.path)));
    planned.push({ fullPath, content: file.content, relativePath: file.path });

    try {
      statSync(fullPath);
      conflicts.push(file.path);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        // File does not exist — safe to write.
        continue;
      }
      throw new Error(`Cannot access ${fullPath}: ${err.message}`);
    }
  }

  // Abort before ANY disk mutation if conflicts exist.
  if (conflicts.length > 0 && !force) {
    throw new FileConflictError(conflicts);
  }

  // Phase 2: Commit all files (conflicts are overwritten when --force is set).
  const written = [];
  try {
    for (const item of planned) {
      mkdirSync(dirname(item.fullPath), { recursive: true });
      writeFileSync(item.fullPath, item.content, 'utf8');
      written.push(item.fullPath);
    }
  } catch (err) {
    // Roll back everything written so far in this batch so a partial failure
    // cannot leave confusing or unsafe output behind.
    for (const path of written) {
      try { unlinkSync(path); } catch {}
    }
    throw err;
  }

  return written;
}

export default { writeFiles, FileConflictError };
