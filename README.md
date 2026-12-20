# Taste (`@dhanrajd_111/taste`)

An opinionated LLM point-of-view layer that produces distinct, high-craft frontend designs per user — instead of the statistical average every AI model defaults to.

Taste guides any LLM through a structured design pipeline: **3 vibe questions → deterministic token math → 1-line creative concept → code build → critique-and-subtract pass → atomic file write**. Every generated output passes through a mandatory subtraction pass to strip generic clichés before anything touches disk.

- **Zero runtime dependencies** — built purely on Node.js (`>=20`) built-ins and native `fetch` (Node 18 reached EOL in October 2025).
- **Multi-provider** — works out of the box with **Anthropic**, **OpenAI**, **NVIDIA NIM**, **OpenRouter**, or any OpenAI-compatible endpoint.
- **Stack-aware** — auto-detects **React**, **Vue**, **Svelte**, or falls back to **Vanilla HTML/CSS**.
- **Deterministic & safe** — reproducible design seeds, native `.env` loading, path-traversal protection, and two-phase atomic writes that never partially overwrite existing files.

---

## Installation & Quick Start

### Option 1: Run instantly with `npx` (no install required)

```bash
npx @dhanrajd_111/taste init
```

### Option 2: Install globally

```bash
npm install -g @dhanrajd_111/taste
taste init
```

### Option 3: Install in a project (for CLI or programmatic API)

```bash
npm install @dhanrajd_111/taste
```

### Option 4: Run from source

```bash
git clone https://github.com/Johanl001/HAVE-SOME-TASTE.git
cd HAVE-SOME-TASTE
node taste.cli.js init
```

---

## Setting Your API Key

Taste natively auto-loads a `.env` file from your current working directory (without overwriting existing environment variables).

### Using a `.env` file (Recommended)

Create a `.env` file in the directory where you run `taste`:

```ini
# Pick one provider key:
ANTHROPIC_API_KEY=sk-ant-...
# OPENAI_API_KEY=sk-...
# NVIDIA_API_KEY=nvapi-...
# OPENROUTER_API_KEY=sk-or-...
```

### Using shell environment variables

**PowerShell (Windows):**
```powershell
$env:NVIDIA_API_KEY = "nvapi-..."
taste init --llm-provider nvidia --model nvidia/nemotron-3-ultra-550b-a55b --timeout 120000
```

**Bash / Zsh (macOS / Linux):**
```bash
export OPENROUTER_API_KEY="sk-or-..."
taste init --llm-provider openrouter --model openrouter/free --timeout 120000
```

> **Note:** You can also pass `--api-key <key>` directly on the command line, though environment variables or `.env` files are recommended so keys do not appear in shell history or process tables.

API-key resolution order: `--api-key` flag > provider-specific environment variable (`ANTHROPIC_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, or `LLM_API_KEY`).

---

## Providers & Recommended Models

| Provider | `--llm-provider` | API Key Env Var | Default Base URL |
|---|---|---|---|
| Anthropic *(default)* | `anthropic` | `ANTHROPIC_API_KEY` | `https://api.anthropic.com/v1` |
| OpenAI | `openai` | `OPENAI_API_KEY` | `https://api.openai.com/v1` |
| NVIDIA NIM | `nvidia` | `NVIDIA_API_KEY` | `https://integrate.api.nvidia.com/v1` |
| OpenRouter | `openrouter` | `OPENROUTER_API_KEY` | `https://openrouter.ai/api/v1` |
| Custom OpenAI-compatible | any other string | `LLM_API_KEY` | custom via `--llm-base-url` |

### Free / Fast Provider Tips

- **NVIDIA NIM (`nvapi-...`):**
  - High-craft coding/design: `--llm-provider nvidia --model nvidia/nemotron-3-ultra-550b-a55b --timeout 120000`
  - Fast responses (3–5s): `--llm-provider nvidia --model nvidia/nemotron-3.5-lightning-30b-a3b`
- **OpenRouter (`sk-or-...`):**
  - Use `--model openrouter/free` (OpenRouter's free router) or a specific active `:free` slug, and raise `--timeout 120000` (or `TASTE_TIMEOUT=120000`) to accommodate free-tier latency.

---

## How the Workflow Works

```text
  [1. 3-Question Quiz] ──▶ [2. Deterministic Seed & 6 Dimensions] ──▶ [3. Concept Line]
                                                                              │
  [6. Atomic Disk Write] ◀── [5. Critique & Subtract] ◀── [4. Draft Build] ◀──┘ (confirm y/n)
```

1. **Three Vibe Questions (`skills/questions/flow.js`):**
   - *How should it feel to read?* (Printed book / Trading terminal / Editorial magazine)
   - *How should it look at a glance?* (Muted earth / Monochrome / Pastel system)
   - *How should it move?* (None / Subtle fade / Bouncy glitch)
2. **Deterministic Sampler & Dimensions (`core/sampler.js`, `skills/dimensions/`):**
   - Converts answers into a stable SHA-256 hex seed (and signed 32-bit `numericSeed` for OpenAI-compatible APIs).
   - Maps answers to 6 dimensions (`typography`, `color-logic`, `motion`, `layout`, `voice`, and seeded `wildcard`) and validates against forbidden pairs (`brutalist + muted-earth`, `trading-terminal + handwritten-letter`).
3. **Concept Proposal:** Generates a single-sentence design concept (max 12 words) and asks for confirmation (`--yes` skips the prompt).
4. **Build Pass (`core/engine.js`):** Generates code constrained by the concept and dimension tokens, with in-memory caching for identical draws and `<project_context>` delimiters against prompt injection.
5. **Critique-and-Subtract Pass (`skills/critique/subtract.js`):** Reviews the draft to remove generic decoration, redundant shadows, and cliché defaults.
6. **Extract, Adapt & Write (`core/parser.js`, `skills/adapters/`, `core/writer.js`):**
   - Extracts generated files (supports ` ```lang file=path `, ` ```lang:path `, `### File: path`, and inner file comments like `<!-- index.html -->`), or falls back to the detected framework template.
   - Prepends a generated-code review header and writes atomically (validates all paths and conflicts before writing a single byte).

---

## Commands

### `taste init [options]`

Runs the interactive 3-question flow, proposes a concept, builds files, and saves `taste-concept.json`.

```bash
taste init --output-dir ./my-site
```

### `taste build [options]`

Rebuilds output from an existing `taste-concept.json` without re-running the question flow. Automatically inherits the saved `llmProvider`, `model`, and `timeout` from the concept file (CLI flags still override).

```bash
taste build --concept ./my-site/taste-concept.json --output-dir ./my-site --force
```

### `taste critique [options]`

Works **offline without an API key**. Walks your project (up to 500 files, 512 KB max per file, max depth 20) and writes `taste-report.json` flagging generic design patterns such as `#007bff` bootstrap buttons, default system font stacks, generic card shadows, rounded-corner defaults, centered 1200px wrappers, stock photo placeholders, and lorem ipsum.

```bash
taste critique --output-dir ./reports
```

### `taste doctor [options]`

Offline environment diagnostic. Reports Node version, config validity, provider API-key presence (redacted), and output-dir writability. Exits non-zero only on hard failures — a missing API key is a `WARN` because `taste critique` works offline. Network is probed only with the explicit `--check-network` flag.

```bash
# Offline environment check (no network)
taste doctor

# Also probe provider base URL reachability (5s timeout)
taste doctor --check-network
```

---

## Non-Interactive / CI Mode

Skip stdin prompts using `--yes` combined with `--preset` or `--answers`:

```bash
# Built-in presets: editorial | brutalist | minimal
taste init --yes --preset editorial --output-dir ./dist

# Custom answers JSON file
taste init --yes --answers ./answers.json --output-dir ./dist
```

---

## CLI Options Reference

| Flag | Short | Description | Default |
|---|---|---|---|
| `--api-key <key>` | `-k` | LLM API key | From env / `.env` |
| `--model <name>` | `-m` | Model identifier | `claude-3-5-sonnet-20241022` (Anthropic) / `gpt-4o-mini` (OpenAI-compatible) |
| `--llm-provider <p>` | `-p` | `anthropic`, `openai`, `nvidia`, `openrouter`, or custom | `anthropic` |
| `--llm-base-url <url>` | `-u` | Custom base URL for OpenAI-compatible providers | Provider default |
| `--max-tokens <n>` | | Max output tokens (`1`–`100000`) | `2000` |
| `--temperature <n>` | | Sampling temperature (`0`–`2`) | `0.7` |
| `--timeout <ms>` | | Request timeout in milliseconds (`>= 1000`) | `30000` |
| `--output-dir <dir>` | `-o` | Target directory for generated files | Current directory |
| `--concept <path>` | | Path to saved `taste-concept.json` (for `taste build`) | `taste-concept.json` |
| `--force` | `-f` | Overwrite existing files without throwing `FileConflictError` | `false` |
| `--dry-run` | | Preview the files that would be written without writing anything | `false` |
| `--yes` | `-y` | Auto-confirm generated concept | `false` |
| `--preset <name>` | | Non-interactive preset: `editorial`, `brutalist`, or `minimal` | — |
| `--answers <path.json>` | | Load answers from a JSON file | — |
| `--config <path>` | | Path to `taste.config.js` | `./taste.config.js` |
| `--verbose` | `-v` | Enable debug logging to stderr | `false` |
| `--check-network` | | (`taste doctor`) Probe the provider base URL for network reachability | `false` |
| `--help` | `-h` | Show CLI help | — |
| `--version` | | Print version (`1.0.0`) | — |

---

## Configuration File & Precedence

Configuration resolves in the following order (highest wins):

**CLI flags > `taste.config.js` > Environment variables (`.env` / shell) > Built-in defaults**

Create a `taste.config.js` in your project root:

```js
export default {
  llmProvider: 'nvidia',
  model: 'nvidia/nemotron-3-ultra-550b-a55b',
  temperature: 0.7,
  maxTokens: 2000,
  timeout: 120000,
  outputDir: './dist',
};
```

Supported environment variables:
`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `LLM_API_KEY`, `TASTE_LLM_PROVIDER`, `TASTE_LLM_BASE_URL`, `TASTE_MODEL`, `TASTE_MAX_TOKENS`, `TASTE_TEMPERATURE`, `TASTE_OUTPUT_DIR`, `TASTE_RETRIES`, `TASTE_TIMEOUT`, `TASTE_VERBOSE`.

---

## Stack Detection & Output Adapters

Taste inspects `package.json` in the working directory and selects the matching adapter:

| Detected Dependency | Fallback Template Output |
|---|---|
| `react` | `src/TastePage.jsx` + `src/TastePage.css` |
| `vue` | `src/TastePage.vue` |
| `svelte` | `src/TastePage.svelte` |
| *(none / vanilla)* | `index.html` + `style.css` |

When the LLM returns code blocks with explicit file paths or file header comments, those extracted files are written directly; otherwise, Taste falls back to the token-populated framework template above.

---

## Programmatic API

`@dhanrajd_111/taste` exports its core modules for use directly in Node.js scripts:

```js
import { TasteEngine } from '@dhanrajd_111/taste/engine';
import { samplingConfig, deriveSeed } from '@dhanrajd_111/taste/sampler';
import { loadConfig, resolveApiKey } from '@dhanrajd_111/taste/config';
import { writeFiles } from '@dhanrajd_111/taste/writer';
import { cacheGet, cacheSet, cacheStats } from '@dhanrajd_111/taste/cache';
```

---

## Project Structure

```text
├── taste.cli.js          # CLI entry point, flag validation, .env loader, commands
├── core/
│   ├── engine.js         # Main orchestrator (questions -> concept -> build -> critique)
│   ├── sampler.js        # Deterministic SHA-256 & int32 seed derivation
│   ├── cache.js          # In-memory prompt/result cache & context compression
│   ├── config.js         # Cross-platform ESM config & API key resolution
│   ├── parser.js         # Multi-format LLM code block & file path extractor
│   ├── writer.js         # Two-phase atomic file writer with path-traversal guards
│   ├── logger.js         # Structured stderr logger (--verbose / TASTE_VERBOSE)
│   └── llm/
│       ├── anthropic.js  # Anthropic Messages API adapter (prompt caching + retries)
│       └── openai.js     # OpenAI-compatible adapter (OpenAI, NVIDIA NIM, OpenRouter)
├── skills/
│   ├── questions/        # Interactive 3-question CLI flow
│   ├── dimensions/       # 6 design dimensions + compatibility rules
│   ├── critique/         # Subtract pass & offline generic-marker detector
│   └── adapters/         # Vanilla, React, Vue, and Svelte code adapters
├── config/               # JSON schema for generated rule files
├── docs/                 # Architecture specs, audit reports, and playbooks
└── tests/                # 18 test suites (125 tests) using stub LLMs
```

---

## Running Tests

No API key is required — all tests run against deterministic stub LLMs:

```bash
npm test
```

Currently **125 tests across 18 suites** covering configuration precedence, Windows/Unix ESM loading, seed determinism, design compatibility, caching, parser extraction, atomic file writing, CLI flags, secret redaction, and provider adapters.

---

## Contributing & License

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

Licensed under the [MIT License](LICENSE).
