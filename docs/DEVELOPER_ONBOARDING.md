# Developer Onboarding Guide
## Welcome to Cortex Development Team! 🚀

**Version**: 0.3.0-alpha  
**Last Updated**: 2026-04-21

---

## Table of Contents

1. [Welcome](#welcome)
2. [First Day Setup](#first-day-setup)
3. [Development Environment](#development-environment)
4. [Codebase Tour](#codebase-tour)
5. [Development Workflow](#development-workflow)
6. [Testing Strategy](#testing-strategy)
7. [Code Review Process](#code-review-process)
8. [Common Tasks](#common-tasks)
9. [Troubleshooting](#troubleshooting)
10. [Resources](#resources)

---

## Welcome

Welcome to the Cortex team! Cortex is an AI-native knowledge management platform that turns documents into an organized, interlinked wiki using LLMs. You're joining us at an exciting time as we complete v0.3.0 with enterprise features.

**What makes Cortex unique**:
- LLM-powered wiki building (not just RAG)
- Source traceability with graph intelligence
- Real-time collaboration
- Cross-platform (Desktop + Mobile)

**Team Culture**:
- Remote-first, async communication
- Code quality over speed
- User-centric design
- Open source mindset

---

## First Day Setup

### Prerequisites

Before you start, ensure you have:

- **Node.js 20+** (LTS version)
- **Rust 1.75+** (latest stable)
- **Git** (with SSH keys configured)
- **VS Code** or your preferred IDE
- **Docker Desktop** (for local services)

### Step 1: Clone Repository

```bash
# Clone the repo
git clone git@github.com:MOHAMED-EL-HADDIOUI/cortex.git
cd cortex

# Create your feature branch
git checkout -b feature/your-name-onboarding
```

### Step 2: Install Dependencies

```bash
# Install Node dependencies
npm install

# Install Rust dependencies (from src-tauri/)
cd src-tauri
cargo build
cd ..
```

### Step 3: Environment Setup

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your settings
# Add your LLM API keys (optional for development)
```

### Step 4: Start Development Server

```bash
# Terminal 1: Start Tauri dev server
npm run tauri dev

# Terminal 2: Run tests in watch mode
npm run test

# Terminal 3: Type checking
npm run type-check -- --watch
```

### Step 5: Verify Setup

1. App should open automatically
2. Create a test project
3. Import a sample document
4. Run a query
5. Check that tests pass: `npm run test:run`

**Expected Result**: App runs without errors, tests pass ✅

---

## Development Environment

### Recommended VS Code Extensions

```json
{
  "recommendations": [
    "rust-lang.rust-analyzer",
    "tauri-apps.tauri-vscode",
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "bradlc.vscode-tailwindcss",
    "vitest.explorer"
  ]
}
```

### VS Code Settings

```json
{
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "typescript.tsdk": "node_modules/typescript/lib",
  "rust-analyzer.checkOnSave.command": "clippy"
}
```

### Git Configuration

```bash
# Set up commit signing (recommended)
git config --global commit.gpgsign true

# Set up pre-commit hooks
npm run prepare
```

---

## Codebase Tour

### High-Level Architecture

```
┌─────────────────────────────────────────────────┐
│                  React Frontend                  │
│  (TypeScript, React 19, Tailwind CSS v4)        │
├─────────────────────────────────────────────────┤
│              Zustand State Management            │
│  (wiki-store, chat-store, permissions-store)    │
├─────────────────────────────────────────────────┤
│                 Tauri Commands                   │
│         (IPC Bridge: Frontend ↔ Backend)        │
├─────────────────────────────────────────────────┤
│                  Rust Backend                    │
│  (File I/O, PDF/DOCX parsing, HTTP servers)    │
├─────────────────────────────────────────────────┤
│                  Filesystem                      │
│  (Wiki files, sources, cache, config)          │
└─────────────────────────────────────────────────┘
```

### Key Directories

```
src/
├── components/          # React UI components
│   ├── layout/         # App shell, panels, sidebars
│   ├── chat/           # Chat interface
│   ├── graph/          # Knowledge graph viz
│   ├── collaboration/  # Real-time collab (NEW in v0.3.0)
│   └── ui/             # shadcn/ui primitives
│
├── lib/                # Core business logic
│   ├── ingest.ts       # Two-step LLM ingest
│   ├── search.ts       # Tokenized search + graph
│   ├── llm-client.ts   # Multi-provider LLM client
│   ├── wiki-graph.ts   # Graph building + Louvain
│   └── collaboration-client.ts  # WebSocket client
│
├── stores/             # Zustand state stores
│   ├── wiki-store.ts   # Global app state
│   ├── chat-store.ts   # Conversations
│   └── permissions-store.ts  # User permissions
│
└── test/               # Test utilities
    └── setup.ts        # Vitest configuration

src-tauri/
├── src/
│   ├── commands/       # Tauri commands (FS, project)
│   ├── api/            # REST API modules (v0.3.0)
│   ├── clip_server.rs  # Chrome extension server
│   └── api_server.rs   # REST API server (v0.3.0)
│
└── Cargo.toml          # Rust dependencies
```

### Data Flow Example: Ingest

```typescript
// 1. User drops file in UI
<SourcesPanel onFileDrop={handleFileDrop} />

// 2. Component calls ingest function
import { autoIngest } from '@/lib/ingest'
await autoIngest(projectPath, filePath, llmConfig)

// 3. Ingest reads file via Tauri command
const content = await invoke('read_file', { path: filePath })

// 4. Two-step LLM process
// Step 1: Analysis
const analysis = await streamLLM(analysisPrompt)

// Step 2: Generation
const wikiFiles = await streamLLM(generationPrompt)

// 5. Write files via Tauri command
await invoke('write_file', { path, content })

// 6. Update UI state
useWikiStore.getState().bumpDataVersion()
```

---

## Development Workflow

### Branch Strategy

```
main                    # Production-ready code
├── develop            # Integration branch
│   ├── feature/collab-ui      # Your feature branch
│   ├── feature/permissions    # Another feature
│   └── bugfix/search-crash    # Bug fix
```

### Feature Development Process

1. **Create Branch**
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/your-feature-name
   ```

2. **Develop**
   - Write code
   - Write tests
   - Update documentation
   - Test manually

3. **Pre-Commit Checks**
   ```bash
   npm run lint
   npm run type-check
   npm run test:run
   cd src-tauri && cargo fmt && cargo clippy && cargo test
   ```

4. **Commit**
   ```bash
   git add .
   git commit -m "feat(collaboration): add presence indicators"
   ```

5. **Push & Create PR**
   ```bash
   git push origin feature/your-feature-name
   # Create PR on GitHub
   ```

### Commit Message Convention

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

**Types**:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `style`: Code style (formatting, no logic change)
- `refactor`: Code refactoring
- `test`: Adding/updating tests
- `chore`: Maintenance tasks

**Examples**:
```
feat(collaboration): add real-time cursor positions
fix(search): handle empty query gracefully
docs(api): update REST API reference
test(ingest): add cache invalidation tests
```

---

## Testing Strategy

### Test Pyramid

```
        /\
       /  \      E2E Tests (10%)
      /────\     - Playwright
     /      \    - Full user flows
    /────────\   Integration Tests (30%)
   /          \  - Component + API
  /────────────\ Unit Tests (60%)
 /              \ - Pure functions
/________________\ - Utilities
```

### Writing Tests

**Unit Test Example**:
```typescript
// src/lib/__tests__/path-utils.test.ts
import { describe, it, expect } from 'vitest'
import { normalizePath } from '../path-utils'

describe('normalizePath', () => {
  it('converts backslashes to forward slashes', () => {
    expect(normalizePath('C:\\Users\\file.txt'))
      .toBe('C:/Users/file.txt')
  })

  it('handles already normalized paths', () => {
    expect(normalizePath('/home/user/file.txt'))
      .toBe('/home/user/file.txt')
  })
})
```

**Component Test Example**:
```typescript
// src/components/__tests__/PresenceIndicator.test.tsx
import { render, screen } from '@testing-library/react'
import { PresenceIndicator } from '../collaboration/PresenceIndicator'

describe('PresenceIndicator', () => {
  it('shows collaborator count', () => {
    const collaborators = [
      { userId: '1', userName: 'Alice', color: '#ff0000' },
      { userId: '2', userName: 'Bob', color: '#00ff00' }
    ]

    render(<PresenceIndicator collaborators={collaborators} />)
    expect(screen.getByText(/2/)).toBeInTheDocument()
  })
})
```

### Running Tests

```bash
# Watch mode (interactive)
npm run test

# Single run (CI)
npm run test:run

# Coverage report
npm run test:coverage

# UI mode (browser-based)
npm run test:ui

# Run specific test file
npm run test path-utils

# Run tests matching pattern
npm run test -- --grep="normalizePath"
```

---

## Code Review Process

### Before Requesting Review

- [ ] All tests pass locally
- [ ] Code is formatted (ESLint + Prettier)
- [ ] TypeScript has no errors
- [ ] Manual testing completed
- [ ] Documentation updated
- [ ] No console.log() left in code
- [ ] No commented-out code
- [ ] Commit messages follow convention

### PR Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] Manual testing completed

## Screenshots (if UI changes)
[Add screenshots here]

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Documentation updated
- [ ] No new warnings
```

### Review Guidelines

**As Author**:
- Keep PRs small (< 400 lines)
- Provide context in description
- Respond to feedback promptly
- Don't take feedback personally

**As Reviewer**:
- Review within 24 hours
- Be constructive and specific
- Ask questions, don't demand
- Approve when ready, don't nitpick

---

## Common Tasks

### Task 1: Add New Tauri Command

```rust
// 1. Add function to src-tauri/src/commands/fs.rs
#[tauri::command]
pub fn my_new_command(param: String) -> Result<String, String> {
    // Implementation
    Ok("result".to_string())
}

// 2. Register in src-tauri/src/lib.rs
.invoke_handler(tauri::generate_handler![
    commands::fs::my_new_command,  // Add this line
    // ... other commands
])

// 3. Use in frontend
import { invoke } from '@tauri-apps/api/core'
const result = await invoke<string>('my_new_command', { param: 'value' })
```

### Task 2: Add New Zustand Store

```typescript
// 1. Create src/stores/my-store.ts
import { create } from 'zustand'

interface MyState {
  data: string
  setData: (data: string) => void
}

export const useMyStore = create<MyState>((set) => ({
  data: '',
  setData: (data) => set({ data })
}))

// 2. Use in component
import { useMyStore } from '@/stores/my-store'

function MyComponent() {
  const { data, setData } = useMyStore()
  return <div>{data}</div>
}
```

### Task 3: Add New UI Component

```typescript
// 1. Create src/components/my-feature/MyComponent.tsx
import React from 'react'

interface MyComponentProps {
  title: string
}

export const MyComponent: React.FC<MyComponentProps> = ({ title }) => {
  return (
    <div className="p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
    </div>
  )
}

// 2. Export from index
// src/components/my-feature/index.ts
export { MyComponent } from './MyComponent'

// 3. Use in app
import { MyComponent } from '@/components/my-feature'
<MyComponent title="Hello" />
```

### Task 4: Add New LLM Provider

```typescript
// 1. Add to src/lib/llm-providers.ts
export const PROVIDERS = {
  // ... existing providers
  mynewprovider: {
    endpoint: 'https://api.mynewprovider.com/v1/chat',
    headers: (apiKey) => ({
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    }),
    buildRequestBody: (model, messages) => ({
      model,
      messages,
      stream: true
    }),
    parseStreamChunk: (line) => {
      // Parse SSE format
      if (line.startsWith('data: ')) {
        const data = JSON.parse(line.slice(6))
        return data.content || null
      }
      return null
    }
  }
}

// 2. Add pricing to src/lib/token-counter.ts
export const MODEL_PRICING = {
  // ... existing models
  'mynewprovider/model-name': {
    input: 0.01,   // per 1M tokens
    output: 0.03
  }
}

// 3. Update settings UI to show new provider
```

---

## Troubleshooting

### Issue: Port 1420 already in use

```bash
# Kill existing process
npx kill-port 1420

# Or change port in vite.config.ts
server: { port: 1421 }
```

### Issue: Rust compilation fails

```bash
# Update Rust toolchain
rustup update

# Clean and rebuild
cd src-tauri
cargo clean
cargo build
```

### Issue: Tests failing locally but passing in CI

```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install

# Check Node version matches CI (20+)
node --version
```

### Issue: Hot reload not working

```bash
# Restart dev server
# Ctrl+C to stop
npm run tauri dev

# If still not working, clear Vite cache
rm -rf node_modules/.vite
```

### Issue: TypeScript errors after pulling latest

```bash
# Reinstall dependencies
npm install

# Restart TypeScript server in VS Code
# Cmd/Ctrl + Shift + P → "TypeScript: Restart TS Server"
```

---

## Resources

### Documentation

- **CLAUDE.md**: Complete codebase guide
- **API_REFERENCE.md**: REST API documentation
- **PLUGIN_DEVELOPMENT_GUIDE.md**: Plugin development
- **IMPLEMENTATION_PLAN_Q2_2026.md**: Current roadmap

### External Resources

- [Tauri Documentation](https://tauri.app/v2/guides/)
- [React 19 Documentation](https://react.dev/)
- [Zustand Documentation](https://zustand-demo.pmnd.rs/)
- [Vitest Documentation](https://vitest.dev/)
- [Tailwind CSS v4](https://tailwindcss.com/)

### Team Communication

- **Slack**: #cortex-dev channel
- **GitHub Discussions**: For design decisions
- **GitHub Issues**: For bugs and features
- **Weekly Sync**: Mondays 10am PT (async recording available)

### Getting Help

1. **Check documentation** (CLAUDE.md, API docs)
2. **Search GitHub issues** (might be already reported)
3. **Ask in Slack** (#cortex-dev)
4. **Pair programming** (schedule with senior dev)
5. **Create GitHub discussion** (for design questions)

---

## Your First Contribution

### Suggested First Tasks

Pick one of these to get familiar with the codebase:

1. **Easy**: Fix a typo in documentation
2. **Easy**: Add a test for an existing utility function
3. **Medium**: Add a new keyboard shortcut
4. **Medium**: Improve error message in a component
5. **Hard**: Implement a small feature from the backlog

### First Week Goals

- [ ] Complete environment setup
- [ ] Read CLAUDE.md thoroughly
- [ ] Run the app and explore features
- [ ] Make your first commit (even if small)
- [ ] Review 2-3 PRs from teammates
- [ ] Attend weekly sync meeting
- [ ] Ask at least 3 questions in Slack

---

## Welcome Aboard! 🎉

You're now ready to start contributing to Cortex. Remember:

- **Ask questions** - No question is too small
- **Take your time** - Quality over speed
- **Have fun** - We're building something amazing!

If you have any questions or need help, reach out in #cortex-dev on Slack.

**Happy coding!** 💻

---

**Document Version**: 1.0  
**Last Updated**: 2026-04-21  
**Maintained by**: Engineering Team
