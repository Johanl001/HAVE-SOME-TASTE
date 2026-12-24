import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createServer } from 'http';

const CLI = path.join(process.cwd(), 'taste.cli.js');
const runtime = process.execPath || 'node';

// Stub LLM server answering the OpenAI-compatible chat/completions endpoint
// with plain text (no code blocks -> static adapter template).
let server;
let port;
before(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      if (req.url !== '/chat/completions' || req.method !== 'POST') {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ message: { content: 'A distinct editorial design concept.' } }],
      }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

after(() => {
  server.close();
});

function makeTmpDir() {
  return path.join(os.tmpdir(), `taste-cli-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

function cleanup(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function spawnAsync(args, options = {}) {
  return new Promise((resolve) => {
    const cwd = options.cwd || makeTmpDir();
    if (!fs.existsSync(cwd)) {
      fs.mkdirSync(cwd, { recursive: true });
    }
    const env = { ...process.env, ...options.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.OPENAI_API_KEY;
    delete env.NVIDIA_API_KEY;
    delete env.OPENROUTER_API_KEY;
    delete env.LLM_API_KEY;
    const child = spawn(runtime, [CLI, ...args], { cwd, env, encoding: 'utf8' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => {
      resolve({ status: code, stdout, stderr });
    });
  });
}

describe('CLI', () => {
  it('shows help with --help', () => {
    const result = spawnSync(runtime, [CLI, '--help'], { encoding: 'utf8' });
    assert.strictEqual(result.status, 0);
    assert.ok(result.stdout.includes('Taste - LLM point-of-view layer'));
    assert.ok(result.stdout.includes('--api-key'));
    assert.ok(result.stdout.includes('--output-dir'));
    assert.ok(result.stdout.includes('--yes'));
    assert.ok(result.stdout.includes('--preset'));
    assert.ok(result.stdout.includes('--answers'));
    assert.ok(result.stdout.includes('taste init'));
  });

  it('runs init non-interactively with --preset (no stdin prompt)', () => {
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.OPENROUTER_API_KEY;
    delete env.NVIDIA_API_KEY;
    delete env.OPENAI_API_KEY;
    delete env.LLM_API_KEY;
    // timeout guard: if --preset accidentally prompts on stdin, this hangs.
    const result = spawnSync(runtime, [CLI, 'init', '--yes', '--preset', 'editorial'], {
      encoding: 'utf8',
      env,
      timeout: 10000,
    });
    assert.strictEqual(result.status, 1, `expected non-zero exit, got status=${result.status} signal=${result.signal}`);
    assert.ok(result.stderr.includes('API key'), `expected API key error, got: ${result.stderr}`);
  });

  it('shows version with --version', () => {
    const result = spawnSync(runtime, [CLI, '--version'], { encoding: 'utf8' });
    assert.strictEqual(result.status, 0);
    assert.ok(result.stdout.includes('1.0.0'));
  });

  it('exits with error when no API key for init', () => {
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.OPENROUTER_API_KEY;
    delete env.NVIDIA_API_KEY;
    delete env.OPENAI_API_KEY;
    delete env.LLM_API_KEY;
    const result = spawnSync(runtime, [CLI, 'init', '--yes'], {
      encoding: 'utf8',
      env,
    });
    assert.strictEqual(result.status, 1);
    assert.ok(result.stderr.includes('API key'));
  });

  it('rejects a different provider key when the selected provider key is missing', () => {
    const env = { ...process.env };

    delete env.ANTHROPIC_API_KEY;
    delete env.OPENROUTER_API_KEY;
    delete env.OPENAI_API_KEY;
    delete env.LLM_API_KEY;

    // A NVIDIA key must not be used for OpenRouter.
    env.NVIDIA_API_KEY = 'nvidia-test';

    const result = spawnSync(
      'node',
      [CLI, 'init', '--yes', '--llm-provider', 'openrouter'],
      { encoding: 'utf8', env },
    );

    assert.strictEqual(result.status, 1);
    assert.ok(result.stderr.includes('OPENROUTER_API_KEY'));
    assert.ok(result.stderr.includes('LLM_API_KEY'));
    assert.ok(
      result.stderr.includes(
        'API key is required for openrouter. Set OPENROUTER_API_KEY or LLM_API_KEY, or pass --api-key.'
      )
    );
  });

  it('shows help on unknown command', () => {
    const result = spawnSync(runtime, [CLI, 'frobnicate'], { encoding: 'utf8' });
    assert.strictEqual(result.status, 1);
    assert.ok(result.stdout.includes('Taste - LLM point-of-view layer'));
  });

  it('treats a boolean flag before the command as a flag, not the command value', () => {
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.OPENROUTER_API_KEY;
    delete env.NVIDIA_API_KEY;
    delete env.OPENAI_API_KEY;
    delete env.LLM_API_KEY;
    // `--yes` is boolean: it must not consume `init` as its value.
    const result = spawnSync(runtime, [CLI, '--yes', 'init'], { encoding: 'utf8', env });
    // Before fix: --yes consumed 'init' → no command → showHelp + exit 1.
    assert.ok(
      !result.stdout.includes('Taste - LLM point-of-view layer'),
      `expected no help text, got:\n${result.stdout}`,
    );
    assert.ok(result.stderr.includes('API key'), `expected API key error, got: ${result.stderr}`);
  });

  it('init --dry-run previews files without writing anything', async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    const outputDir = path.join(dir, 'out');
    try {
      const result = await spawnAsync([
        'init', '--yes', '--preset', 'editorial',
        '--llm-provider', 'openai', '--llm-base-url', `http://127.0.0.1:${port}`,
        '--output-dir', 'out', '--dry-run',
      '--api-key', 'sk-dry-run-test-key',
      ], { cwd: dir });
      assert.strictEqual(result.status, 0, `dry-run failed: ${result.stderr}`);
      assert.ok(result.stdout.includes('--dry-run: would write'));
      assert.ok(result.stdout.includes('taste-concept.json'));
      assert.ok(result.stdout.includes('index.html'));
      // Nothing was written to disk.
      assert.ok(!fs.existsSync(outputDir), 'dry-run must not create the output directory');
    } finally {
      cleanup(dir);
    }
  });

  it('dry-run warns when falling back to the static template', async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    try {
      const result = await spawnAsync([
        'init', '--yes', '--preset', 'editorial',
        '--llm-provider', 'openai', '--llm-base-url', `http://127.0.0.1:${port}`,
        '--output-dir', 'out', '--dry-run',
      '--api-key', 'sk-dry-run-test-key',
      ], { cwd: dir });
      assert.strictEqual(result.status, 0, result.stderr);
      assert.ok(
        result.stderr.includes('falling back to the static vanilla template'),
        `expected fallback warning, got stderr: ${result.stderr}`,
      );
    } finally {
      cleanup(dir);
    }
  });

  it('taste doctor runs offline and exits 0', async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    try {
      const result = await spawnAsync(['doctor'], { cwd: dir });
      assert.strictEqual(result.status, 0, `doctor failed: ${result.stderr}`);
      assert.ok(result.stdout.includes('Taste Doctor'));
      assert.ok(result.stdout.includes('Node version'));
      assert.ok(result.stdout.includes('Configuration loads'));
      assert.ok(result.stdout.includes('Output directory writable'));
    } finally {
      cleanup(dir);
    }
  });

  it('build ignores llmBaseUrl/outputDir/config from a concept file', async () => {
    // A concept file must not be able to redirect the API key via llmBaseUrl,
    // nor move output via outputDir, nor inject arbitrary config.
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    // Dead port: the concept file's llmBaseUrl must NOT be used.
    const conceptPath = path.join(dir, 'taste-concept.json');
    fs.writeFileSync(
      conceptPath,
      JSON.stringify({
        answers: {
          q1: { option: 'printed-book', dimension: 'typography', label: 'Printed book' },
          q2: { option: 'muted-earth', dimension: 'color-logic', label: 'Muted earth' },
          q3: { option: 'none', dimension: 'motion', label: 'None' },
        },
        concept: 'a distinct editorial design',
        config: {
          llmBaseUrl: `http://127.0.0.1:9999`,
          outputDir: path.join(dir, 'concept-out'),
          config: { foo: 'bar' },
        },
      }),
      'utf8',
    );
    try {
      const env = { ...process.env, TASTE_LLM_BASE_URL: `http://127.0.0.1:${port}`, TASTE_LLM_PROVIDER: 'openai' };
      delete env.ANTHROPIC_API_KEY;
      delete env.OPENAI_API_KEY;
      delete env.NVIDIA_API_KEY;
      delete env.OPENROUTER_API_KEY;
      delete env.LLM_API_KEY;
      const result = await spawnAsync(
        ['build', '--concept', 'taste-concept.json', '--api-key', 'test-key', '--yes'],
        { cwd: dir, env },
      );
      assert.strictEqual(
        result.status,
        0,
        `build must succeed using the env base URL, not the concept file's dead-port llmBaseUrl. stderr:\n${result.stderr}`,
      );
      assert.ok(result.stdout.includes('Build Complete'), result.stdout);
      // Files written to the default output dir (taste-output/), not the concept file's outputDir.
      assert.ok(
        fs.existsSync(path.join(dir, 'taste-output', 'index.html')),
        'index.html must be written to the default taste-output dir',
      );
      assert.ok(
        !fs.existsSync(path.join(dir, 'concept-out')),
        'concept file outputDir must have no effect',
      );
    } finally {
      cleanup(dir);
    }
  });

  it('prints relative written file paths with a relative --output-dir', async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    try {
      const result = await spawnAsync([
        'init', '--yes', '--preset', 'editorial',
        '--llm-provider', 'openai', '--llm-base-url', `http://127.0.0.1:${port}`,
        '--output-dir', 'out',
        '--api-key', 'sk-print-test-key',
      ], { cwd: dir });
      assert.strictEqual(result.status, 0, `init failed: ${result.stderr}`);
      assert.ok(fs.existsSync(path.join(dir, 'out', 'index.html')));
      assert.ok(fs.existsSync(path.join(dir, 'out', 'taste-concept.json')));
      // Written file paths must print relative to outputDir, not absolute/mangled.
      assert.ok(result.stdout.includes('  index.html'), `expected relative index.html, got:\n${result.stdout}`);
      assert.ok(result.stdout.includes('  taste-concept.json'), `expected relative taste-concept.json, got:\n${result.stdout}`);
      assert.ok(!result.stdout.includes(':\\'), `expected no absolute path leak, got:\n${result.stdout}`);
    } finally {
      cleanup(dir);
    }
  });

  it('critique overwrites its own report on re-run without --force', async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'Button.css'), '.btn { background: #007bff; }', 'utf8');
    try {
      const first = await spawnAsync(['critique', '--output-dir', 'taste-output'], { cwd: dir });
      assert.strictEqual(first.status, 0, `first critique failed: ${first.stderr}`);
      assert.ok(
        fs.existsSync(path.join(dir, 'taste-output', 'taste-report.json')),
        'report written on first critique run',
      );

      // Re-running critique must overwrite its own report instead of failing on the existing file.
      const second = await spawnAsync(['critique', '--output-dir', 'taste-output'], { cwd: dir });
      assert.strictEqual(second.status, 0, `second critique failed: ${second.stderr}`);
      assert.ok(
        fs.existsSync(path.join(dir, 'taste-output', 'taste-report.json')),
        'report still present after second critique run',
      );
    } finally {
      cleanup(dir);
    }
  });
});
