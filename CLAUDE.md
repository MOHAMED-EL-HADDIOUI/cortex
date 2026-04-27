# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
npm run tauri dev          # Full app: Rust backend + frontend on port 1420
npm run dev                # Frontend only (no Tauri, for UI-only work)

# Testing
npm run test               # Vitest watch mode
npm run test:run           # Single run (CI)
npm run test:ui            # Browser-based test UI
npm run test:coverage      # Coverage report
npx vitest run src/lib/__tests__/search.test.ts  # Run a single test file

# Code quality
npm run lint               # ESLint (add --fix to auto-fix)
npm run type-check         # TypeScript strict mode

# Rust (run from src-tauri/)
cargo fmt                  # Format
cargo clippy               # Lint
cargo test                 # Test

# Production
npm run tauri build        # Platform-specific installer
```

## Critical Patterns

**Path normalization** — Always call `normalizePath()` from `@/lib/path-utils` before passing paths to Tauri commands or storing in state. Windows backslashes break cross-platform assumptions.

**Path imports** — Use `@/` alias everywhere: `import { useWikiStore } from "@/stores/wiki-store"`. Configured in both `tsconfig.json` and `vite.config.ts`.

**Unicode-safe slicing** — Use `[...str].slice(0, 100).join("")` not `str.slice(0, 100)`. Byte-based slicing breaks on non-ASCII filenames.

**Graph refresh** — After writing wiki files, call `bumpDataVersion()` in `wiki-store` to trigger graph and UI updates.

**LLM timeout** — 15-minute timeout in `llm-client.ts` is intentional for large-context ingest operations. Don't reduce it.

## Architecture

Cortex is a Tauri v2 desktop app that turns documents into an interlinked wiki using LLMs (Karpathy's "LLM Wiki" pattern). Knowledge is compiled once into persistent wiki pages rather than re-derived on every query like RAG.

### Three-Layer Data Model

```
Raw Sources (immutable user documents)
    → Wiki (LLM-generated markdown pages with [[wikilinks]])
    → Schema (purpose.md + schema.md that guide LLM behavior)
```

Three core operations: **Ingest** (source → wiki pages), **Query** (wiki → answer with citations), **Lint** (wiki health checks).

### Data Flow

```
User Action → React Component → Zustand Store → Tauri invoke() → Rust Backend → Filesystem/SQLite
                                      ↓
                                 LLM API (streaming)
                                      ↓
                                 onToken callback → UI update
```

### Storage: Hybrid File + SQLite

**Files** (source of truth, human-readable, git-friendly):
- Wiki pages: `wiki/*.md` with YAML frontmatter
- Chat history: `.cortex/chats/*.json`
- Review queue: `.cortex/review.json`
- Settings: Tauri Store (platform-specific encrypted storage)

**SQLite** (performance layer at `.cortex/cortex.db`):
- FTS5 full-text search index over wiki pages
- Graph edges cached in `wiki_links` table
- Token usage tracking, activity log, community detection cache
- Initialized per-project via `db_init_project_database` Tauri command
- Schema: `src-tauri/src/db/schema.sql`

### Ingest Pipeline (Two-Step Chain-of-Thought)

`src/lib/ingest.ts` — Two sequential LLM calls for quality:
1. **Analysis**: LLM reads source → structured analysis (entities, concepts, connections)
2. **Generation**: LLM takes analysis → generates wiki pages, updates index/log/overview

Incremental: SHA256 hash of source content skips unchanged files (`src/lib/ingest-cache.ts`).

### Query Pipeline (4-Phase Retrieval)

`src/lib/search.ts` + `src/lib/graph-relevance.ts`:
1. **Tokenized search** — word splitting, stop words, title bonus
2. **Graph expansion** — 4-signal relevance model (direct links ×3, source overlap ×4, Adamic-Adar ×1.5, type affinity ×1)
3. **Budget control** — configurable context window, proportional allocation (60% wiki, 20% chat, 5% index, 15% system)
4. **Context assembly** — numbered pages, LLM cites by number [1], [2]

### LLM Client

`src/lib/llm-client.ts` + `src/lib/llm-providers.ts` — Single streaming interface for OpenAI, Anthropic, Google, Ollama, and custom endpoints. Each provider has different SSE parsing. Dynamic model fetching for Custom/Ollama providers.

### State Management

Zustand stores in `src/stores/`:
- `wiki-store.ts` — project state, config, active view, `dataVersion` for cache invalidation
- `chat-store.ts` — multi-conversation persistence
- `review-store.ts` — async human-in-the-loop review queue
- `activity-store.ts` — real-time operation progress
- `usage-store.ts` — token/cost tracking (persisted to localStorage)
- `theme-store.ts` — theme preference (persisted, system/light/dark)

### Tauri Commands (Rust → Frontend)

Registered in `src-tauri/src/lib.rs`. Key groups:
- **FS**: `read_file`, `write_file`, `list_directory`, `copy_file`, `delete_file`, `preprocess_file` (PDF/DOCX/Excel extraction), `create_directory`, `path_exists`, `rename_directory`
- **Project**: `create_project`, `open_project`
- **Database**: `db_search_wiki`, `db_sync_page`, `db_sync_links`, `db_get_all_pages`, `db_get_all_links`, `db_advanced_search`, `db_batch_sync_pages`, `db_init_project_database`, and others
- **HTTP**: `fetch_json`

Note: `append_file` command exists in `src-tauri/src/commands/append_file.rs` but is **not registered** in the invoke handler.

### Chrome Extension Clip Server

`src-tauri/src/clip_server.rs` — tiny_http server on `127.0.0.1:19827`. Receives `POST /clip` from the Chrome Web Clipper extension, writes markdown to `.cortex/clips/`. Rate limited to 60 req/min, localhost-only.

### Project Templates

5 templates (Research, Reading, Personal Growth, Business, General) defined in `src/lib/templates.ts`. Each pre-configures `purpose.md` (goals, scope) and `schema.md` (page types, structure rules) that guide LLM behavior.

## Testing

- **Framework**: Vitest + React Testing Library + jsdom
- **Test setup**: `src/test/setup.ts` — mocks Tauri `invoke`, `dialog`, `Store`, and `window.matchMedia`
- **Test location**: `src/lib/__tests__/*.test.ts`
- **Rust tests**: `cd src-tauri && cargo test`

## Gotchas

- **Vite port**: 1420 with `strictPort: true`. If the port is occupied, dev server will fail rather than pick another port.
- **Frontmatter**: Wiki pages have YAML frontmatter — always parse before reading content.
- **Rust preprocessing cache**: PDF/DOCX extraction cached in `{source_dir}/.cache/`. Clear if you get corrupt extraction results.
- **Store persistence**: `theme-store` and `usage-store` use Zustand `persist()` middleware → data in localStorage.
- **Streaming differences**: Each LLM provider has a different SSE format — changes to streaming logic must account for all providers in `llm-providers.ts`.

## v0.3.0-alpha Enterprise Features

Code exists in the repo but is **not fully integrated** into the running application:

- **REST API server** (`src-tauri/src/api_server.rs`, port 19828) — code exists but `api_server` module is not imported or started in `lib.rs`
- **Collaboration** (`src/lib/collaboration-client.ts`, `src-tauri/src/api/collaboration.rs`) — WebSocket protocol defined, UI components in `src/components/collaboration/`
- **Plugin system** (`src/lib/plugin-system.ts`) — extension point architecture
- **Export** (`src/lib/export.ts`) — markdown, HTML, JSON, PDF, Obsidian formats
- **Backup/restore** (`src/lib/backup.ts`), **version control** (`src/lib/version-control.ts`), **audit logging** (`src/lib/audit-logger.ts`)
- **Permissions** (`src/stores/permissions-store.ts`), **analytics** (`src/stores/analytics-store.ts`)
- **Docker Compose** (`docker-compose.yml`) and **Kubernetes** (`k8s/deployment.yaml`) configs exist but reference Dockerfiles that are not in the repo
- **Mobile** (`mobile/`) — design document only (README.md), no source code
