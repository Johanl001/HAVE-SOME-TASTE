import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createServer } from 'http';

const CLI = path.join(process.cwd(), 'taste.cli.js');
const RUNTIME = process.execPath;

const SECRET_KEY = 'sk-test-secret-do-not-persist-abcdef1234567890';
const BASE_URL = 'http://127.0.0.1';

// Stub LLM server answering the OpenAI-compatible chat/completions endpoint
// with plain text (no code blocks, so the adapter falls back to its static
// template). The Anthropic adapter hardcodes api.anthropic.com, so the
// openai provider + --llm-base-url is used to route calls here.
//
// NOTE: the child CLI is spawned with async `spawn` (never spawnSync) so this
// process's event loop keeps running and the stub server can answer requests.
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
  return path.join(os.tmpdir(), `taste-secrets-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

function cleanup(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function stubFlags(extra) {
  return [
    'init', '--yes', '--preset', 'editorial',
    '--llm-provider', 'openai',
    '--llm-base-url', `${BASE_URL}:${port}`,
    '--output-dir', 'out',
    ...(extra || []),
  ];
}

function runCli(args, options = {}) {
  return new Promise((resolve) => {
    const cwd = options.cwd || makeTmpDir();
    if (!fs.existsSync(cwd)) {
      fs.mkdirSync(cwd, { recursive: true });
    }
    const env = { ...process.env };
    // Hermetic: never let a real key in the operator's environment leak into
    // the child process under test.
    delete env.ANTHROPIC_API_KEY;
    delete env.OPENAI_API_KEY;
    delete env.NVIDIA_API_KEY;
    delete env.OPENROUTER_API_KEY;
    delete env.LLM_API_KEY;
    Object.assign(env, options.env || {});
    const child = spawn(RUNTIME, [CLI, ...args], { cwd, env, encoding: 'utf8' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => {
      resolve({ status: code, stdout, stderr });
    });
  });
}

function readAllFiles(dir) {
  const contents = {};
  (function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else contents[path.relative(dir, full)] = fs.readFileSync(full, 'utf8');
    }
  })(dir);
  return contents;
}

function assertNoSecretEverywhere(result, outputDir, label) {
  assert.strictEqual(result.status, 0, `${label}: CLI should exit 0\nstderr: ${result.stderr}`);
  assert.ok(!result.stderr.includes(SECRET_KEY), `${label}: secret key leaked to stderr`);
  assert.ok(!result.stdout.includes(SECRET_KEY), `${label}: secret key leaked to stdout`);

  const conceptPath = path.join(outputDir, 'taste-concept.json');
  assert.ok(fs.existsSync(conceptPath), `${label}: taste-concept.json should exist`);
  const conceptText = fs.readFileSync(conceptPath, 'utf8');
  assert.ok(!conceptText.includes(SECRET_KEY), `${label}: secret key leaked into taste-concept.json`);
  const concept = JSON.parse(conceptText);
  assert.strictEqual(
    Object.prototype.hasOwnProperty.call(concept.config, 'apiKey'),
    false,
    `${label}: config.apiKey must not be persisted`,
  );

  const files = readAllFiles(outputDir);
  for (const [rel, content] of Object.entries(files)) {
    assert.ok(
      !content.includes(SECRET_KEY),
      `${label}: secret key leaked into generated file ${rel}`,
    );
  }
}

describe('API-key secrecy', () => {
  it('never persists the key when passed via --api-key flag', async () => {
    const dir = makeTmpDir();
    const outputDir = path.join(dir, 'out');
    try {
      const result = await runCli([...stubFlags(['--api-key', SECRET_KEY])], { cwd: dir });
      assertNoSecretEverywhere(result, outputDir, '--api-key flag');
    } finally {
      cleanup(dir);
    }
  });

  it('never persists the key when set via provider environment variable', async () => {
    const dir = makeTmpDir();
    const outputDir = path.join(dir, 'out');
    try {
      const result = await runCli(stubFlags(), {
        cwd: dir,
        env: { OPENAI_API_KEY: SECRET_KEY },
      });
      assertNoSecretEverywhere(result, outputDir, 'OPENAI_API_KEY env var');
    } finally {
      cleanup(dir);
    }
  });

  it('never persists the key when loaded from a .env file', async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '.env'), `OPENAI_API_KEY=${SECRET_KEY}\n`);
    const outputDir = path.join(dir, 'out');
    try {
      const result = await runCli(stubFlags(), { cwd: dir });
      assertNoSecretEverywhere(result, outputDir, '.env file');
    } finally {
      cleanup(dir);
    }
  });
});
