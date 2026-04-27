# Cortex Plugin Development Guide
## Version 0.3.0-alpha

**Target Audience**: Developers building custom extensions for Cortex  
**Prerequisites**: TypeScript, React, basic understanding of Cortex architecture

---

## Table of Contents

1. [Introduction](#introduction)
2. [Plugin Architecture](#plugin-architecture)
3. [Plugin Types](#plugin-types)
4. [Getting Started](#getting-started)
5. [LLM Provider Plugin](#llm-provider-plugin)
6. [Search Provider Plugin](#search-provider-plugin)
7. [Export Provider Plugin](#export-provider-plugin)
8. [UI Extension Plugin](#ui-extension-plugin)
9. [Command Provider Plugin](#command-provider-plugin)
10. [Testing Plugins](#testing-plugins)
11. [Publishing Plugins](#publishing-plugins)
12. [Best Practices](#best-practices)

---

## Introduction

Cortex's plugin system allows you to extend functionality without modifying core code. Plugins can:

- Add custom LLM providers (local models, custom APIs)
- Implement custom search algorithms
- Add new export formats
- Extend the UI with custom panels
- Add custom commands and shortcuts

**Plugin Lifecycle**:
```
Load → Initialize → Register → Active → Unload
```

---

## Plugin Architecture

### Plugin Interface

```typescript
// src/lib/plugin-system.ts
export interface Plugin {
  // Metadata
  id: string                    // Unique identifier (e.g., "my-llm-provider")
  name: string                  // Display name
  version: string               // Semantic version (e.g., "1.0.0")
  description: string           // Short description
  author: string                // Author name or organization
  enabled: boolean              // Whether plugin is active

  // Lifecycle hooks
  onLoad?: () => Promise<void>
  onUnload?: () => Promise<void>
  onProjectOpen?: (projectPath: string) => Promise<void>
  onProjectClose?: (projectPath: string) => Promise<void>

  // Extension points
  llmProvider?: LLMProviderPlugin
  searchProvider?: SearchProviderPlugin
  exportProvider?: ExportProviderPlugin
  uiExtension?: UIExtensionPlugin
  commandProvider?: CommandProviderPlugin
}
```

### Plugin Manager

The Plugin Manager handles plugin lifecycle:

```typescript
// src/lib/plugin-system.ts
export class PluginManager {
  private plugins: Map<string, Plugin> = new Map()

  async loadPlugin(plugin: Plugin): Promise<void>
  async unloadPlugin(pluginId: string): Promise<void>
  async enablePlugin(pluginId: string): Promise<void>
  async disablePlugin(pluginId: string): Promise<void>
  getPlugin(pluginId: string): Plugin | undefined
  getAllPlugins(): Plugin[]
}
```

---

## Plugin Types

### 1. LLM Provider Plugin

Add custom LLM backends (local models, custom APIs).

**Use Cases**:
- Local LLM inference (Ollama, LM Studio)
- Custom API endpoints
- Specialized models (medical, legal, etc.)
- Cost optimization (model routing)

### 2. Search Provider Plugin

Implement custom search algorithms.

**Use Cases**:
- Semantic search with embeddings
- Hybrid search (keyword + semantic)
- Domain-specific ranking
- External search integration

### 3. Export Provider Plugin

Add new export formats.

**Use Cases**:
- Custom document formats
- Integration with external tools
- Specialized formatting (LaTeX, AsciiDoc)
- Cloud storage export

### 4. UI Extension Plugin

Extend the UI with custom components.

**Use Cases**:
- Custom visualization panels
- Domain-specific widgets
- Integration dashboards
- Custom editors

### 5. Command Provider Plugin

Add custom commands and shortcuts.

**Use Cases**:
- Workflow automation
- Batch operations
- Custom transformations
- Integration triggers

---

## Getting Started

### Project Setup

```bash
# Create plugin directory
mkdir cortex-plugin-my-feature
cd cortex-plugin-my-feature

# Initialize npm project
npm init -y

# Install dependencies
npm install --save-dev typescript @types/react @types/node

# Install Cortex plugin SDK (when available)
npm install @cortex/plugin-sdk
```

### Plugin Structure

```
cortex-plugin-my-feature/
├── src/
│   ├── index.ts              # Plugin entry point
│   ├── provider.ts           # Provider implementation
│   └── components/           # UI components (if any)
│       └── MyPanel.tsx
├── package.json
├── tsconfig.json
└── README.md
```

### Basic Plugin Template

```typescript
// src/index.ts
import { Plugin } from '@cortex/plugin-sdk'

export const myPlugin: Plugin = {
  id: 'my-feature-plugin',
  name: 'My Feature Plugin',
  version: '1.0.0',
  description: 'Adds custom feature to Cortex',
  author: 'Your Name',
  enabled: true,

  async onLoad() {
    console.log('Plugin loaded')
  },

  async onUnload() {
    console.log('Plugin unloaded')
  },

  async onProjectOpen(projectPath: string) {
    console.log(`Project opened: ${projectPath}`)
  },

  async onProjectClose(projectPath: string) {
    console.log(`Project closed: ${projectPath}`)
  }
}

export default myPlugin
```

---

## LLM Provider Plugin

### Interface

```typescript
export interface LLMProviderPlugin {
  providerId: string            // Unique provider ID
  providerName: string          // Display name

  // Required: Stream chat completion
  streamChat: (
    config: LLMConfig,
    messages: ChatMessage[],
    callbacks: StreamCallbacks
  ) => Promise<void>

  // Optional: Get available models
  getModels?: () => Promise<string[]>

  // Optional: Validate configuration
  validateConfig?: (config: LLMConfig) => Promise<boolean>

  // Optional: Estimate cost
  estimateCost?: (
    inputTokens: number,
    outputTokens: number,
    model: string
  ) => number
}

interface LLMConfig {
  apiKey?: string
  endpoint?: string
  model: string
  temperature?: number
  maxTokens?: number
  [key: string]: any
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface StreamCallbacks {
  onToken: (token: string) => void
  onDone: () => void
  onError: (error: Error) => void
}
```

### Example: Local LLM Provider

```typescript
// src/local-llm-provider.ts
import { LLMProviderPlugin, LLMConfig, ChatMessage, StreamCallbacks } from '@cortex/plugin-sdk'

export const localLLMProvider: LLMProviderPlugin = {
  providerId: 'local-llm',
  providerName: 'Local LLM',

  async streamChat(
    config: LLMConfig,
    messages: ChatMessage[],
    callbacks: StreamCallbacks
  ): Promise<void> {
    try {
      const response = await fetch(`${config.endpoint}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          stream: true,
          temperature: config.temperature || 0.7,
          max_tokens: config.maxTokens || 4096,
        }),
      })

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader!.read()
        if (done) break

        const chunk = decoder.decode(value)
        const lines = chunk.split('\n').filter(line => line.trim())

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') {
              callbacks.onDone()
              return
            }

            try {
              const parsed = JSON.parse(data)
              const token = parsed.choices?.[0]?.delta?.content
              if (token) {
                callbacks.onToken(token)
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }

      callbacks.onDone()
    } catch (error) {
      callbacks.onError(error as Error)
    }
  },

  async getModels(): Promise<string[]> {
    const response = await fetch(`${config.endpoint}/v1/models`)
    const data = await response.json()
    return data.data.map((model: any) => model.id)
  },

  async validateConfig(config: LLMConfig): Promise<boolean> {
    try {
      const response = await fetch(`${config.endpoint}/v1/models`)
      return response.ok
    } catch {
      return false
    }
  },

  estimateCost(inputTokens: number, outputTokens: number, model: string): number {
    // Local models are free
    return 0
  }
}

// Plugin registration
export const plugin: Plugin = {
  id: 'local-llm-provider',
  name: 'Local LLM Provider',
  version: '1.0.0',
  description: 'Connect to local LLM servers (Ollama, LM Studio, etc.)',
  author: 'Cortex Team',
  enabled: true,
  llmProvider: localLLMProvider
}

export default plugin
```

### Usage

```typescript
// In Cortex settings
import localLLMPlugin from 'cortex-plugin-local-llm'

pluginManager.loadPlugin(localLLMPlugin)

// Now "local-llm" appears in provider dropdown
```

---

## Search Provider Plugin

### Interface

```typescript
export interface SearchProviderPlugin {
  providerId: string
  providerName: string

  // Required: Search implementation
  search: (
    projectPath: string,
    query: string,
    options: SearchOptions
  ) => Promise<SearchResult[]>

  // Optional: Index documents
  indexDocuments?: (
    projectPath: string,
    documents: Document[]
  ) => Promise<void>

  // Optional: Clear index
  clearIndex?: (projectPath: string) => Promise<void>
}

interface SearchOptions {
  limit?: number
  offset?: number
  filters?: Record<string, any>
  fuzzy?: boolean
}

interface SearchResult {
  path: string
  title: string
  score: number
  highlights?: string[]
  excerpt?: string
}

interface Document {
  path: string
  title: string
  content: string
  metadata: Record<string, any>
}
```

### Example: Semantic Search Provider

```typescript
// src/semantic-search-provider.ts
import { SearchProviderPlugin } from '@cortex/plugin-sdk'
import { embed, cosineSimilarity } from './embeddings'

export const semanticSearchProvider: SearchProviderPlugin = {
  providerId: 'semantic-search',
  providerName: 'Semantic Search',

  async search(projectPath, query, options) {
    // Get query embedding
    const queryEmbedding = await embed(query)

    // Load document embeddings from cache
    const embeddings = await loadEmbeddings(projectPath)

    // Calculate similarities
    const results = embeddings.map(doc => ({
      path: doc.path,
      title: doc.title,
      score: cosineSimilarity(queryEmbedding, doc.embedding),
      excerpt: doc.excerpt
    }))

    // Sort by score and apply limit
    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, options.limit || 20)
  },

  async indexDocuments(projectPath, documents) {
    const embeddings = await Promise.all(
      documents.map(async doc => ({
        path: doc.path,
        title: doc.title,
        embedding: await embed(doc.content),
        excerpt: doc.content.slice(0, 200)
      }))
    )

    await saveEmbeddings(projectPath, embeddings)
  },

  async clearIndex(projectPath) {
    await deleteEmbeddings(projectPath)
  }
}

export const plugin: Plugin = {
  id: 'semantic-search',
  name: 'Semantic Search',
  version: '1.0.0',
  description: 'Search using semantic similarity with embeddings',
  author: 'Cortex Team',
  enabled: true,
  searchProvider: semanticSearchProvider
}

export default plugin
```

---

## Export Provider Plugin

### Interface

```typescript
export interface ExportProviderPlugin {
  providerId: string
  providerName: string
  fileExtension: string         // e.g., "pdf", "docx"
  mimeType: string              // e.g., "application/pdf"

  // Required: Export implementation
  export: (
    projectPath: string,
    options: ExportOptions
  ) => Promise<ExportResult>

  // Optional: Validate options
  validateOptions?: (options: ExportOptions) => boolean
}

interface ExportOptions {
  outputPath: string
  includeAssets?: boolean
  includeFrontmatter?: boolean
  template?: string
  [key: string]: any
}

interface ExportResult {
  outputPath: string
  size: number
  pageCount?: number
  warnings?: string[]
}
```

### Example: LaTeX Export Provider

```typescript
// src/latex-export-provider.ts
import { ExportProviderPlugin } from '@cortex/plugin-sdk'
import { readFile, writeFile } from 'fs/promises'
import { glob } from 'glob'

export const latexExportProvider: ExportProviderPlugin = {
  providerId: 'latex-export',
  providerName: 'LaTeX Export',
  fileExtension: 'tex',
  mimeType: 'application/x-latex',

  async export(projectPath, options) {
    // Read all wiki pages
    const pages = await glob(`${projectPath}/wiki/**/*.md`)

    // Convert to LaTeX
    let latex = `\\documentclass{article}
\\usepackage{hyperref}
\\title{${options.title || 'Wiki Export'}}
\\author{Cortex}
\\date{\\today}

\\begin{document}
\\maketitle
\\tableofcontents
\\newpage

`

    for (const pagePath of pages) {
      const content = await readFile(pagePath, 'utf-8')
      const latexContent = convertMarkdownToLatex(content)
      latex += latexContent + '\n\n'
    }

    latex += '\\end{document}'

    // Write output
    await writeFile(options.outputPath, latex)

    return {
      outputPath: options.outputPath,
      size: Buffer.byteLength(latex),
      pageCount: pages.length
    }
  },

  validateOptions(options) {
    return !!options.outputPath && options.outputPath.endsWith('.tex')
  }
}

function convertMarkdownToLatex(markdown: string): string {
  // Simple conversion (use proper library in production)
  return markdown
    .replace(/^# (.+)$/gm, '\\section{$1}')
    .replace(/^## (.+)$/gm, '\\subsection{$1}')
    .replace(/^### (.+)$/gm, '\\subsubsection{$1}')
    .replace(/\*\*(.+?)\*\*/g, '\\textbf{$1}')
    .replace(/\*(.+?)\*/g, '\\textit{$1}')
    .replace(/\[\[(.+?)\]\]/g, '\\hyperref[$1]{$1}')
}

export const plugin: Plugin = {
  id: 'latex-export',
  name: 'LaTeX Export',
  version: '1.0.0',
  description: 'Export wiki to LaTeX format',
  author: 'Cortex Team',
  enabled: true,
  exportProvider: latexExportProvider
}

export default plugin
```

---

## UI Extension Plugin

### Interface

```typescript
export interface UIExtensionPlugin {
  extensionId: string
  extensionName: string

  // Panel registration
  panels?: PanelDefinition[]

  // Menu items
  menuItems?: MenuItem[]

  // Toolbar buttons
  toolbarButtons?: ToolbarButton[]
}

interface PanelDefinition {
  id: string
  title: string
  icon: string
  position: 'left' | 'right' | 'bottom'
  component: React.ComponentType<PanelProps>
}

interface PanelProps {
  projectPath: string
  isActive: boolean
  onClose: () => void
}
```

### Example: Custom Visualization Panel

```typescript
// src/visualization-panel.tsx
import React from 'react'
import { UIExtensionPlugin, PanelProps } from '@cortex/plugin-sdk'

const VisualizationPanel: React.FC<PanelProps> = ({ projectPath, isActive }) => {
  return (
    <div className="visualization-panel">
      <h2>Custom Visualization</h2>
      <p>Project: {projectPath}</p>
      {/* Your custom visualization here */}
    </div>
  )
}

export const visualizationExtension: UIExtensionPlugin = {
  extensionId: 'custom-visualization',
  extensionName: 'Custom Visualization',

  panels: [
    {
      id: 'visualization-panel',
      title: 'Visualization',
      icon: 'chart-bar',
      position: 'right',
      component: VisualizationPanel
    }
  ],

  menuItems: [
    {
      id: 'open-visualization',
      label: 'Open Visualization',
      shortcut: 'Ctrl+Shift+V',
      action: () => {
        // Open panel
      }
    }
  ]
}

export const plugin: Plugin = {
  id: 'custom-visualization',
  name: 'Custom Visualization',
  version: '1.0.0',
  description: 'Add custom visualization panel',
  author: 'Your Name',
  enabled: true,
  uiExtension: visualizationExtension
}

export default plugin
```

---

## Command Provider Plugin

### Interface

```typescript
export interface CommandProviderPlugin {
  providerId: string
  providerName: string

  // Command definitions
  commands: Command[]
}

interface Command {
  id: string
  name: string
  description: string
  shortcut?: string
  execute: (context: CommandContext) => Promise<void>
}

interface CommandContext {
  projectPath: string
  currentFile?: string
  selection?: string
  [key: string]: any
}
```

### Example: Batch Operations Plugin

```typescript
// src/batch-operations.ts
import { CommandProviderPlugin } from '@cortex/plugin-sdk'

export const batchOperationsProvider: CommandProviderPlugin = {
  providerId: 'batch-operations',
  providerName: 'Batch Operations',

  commands: [
    {
      id: 'batch-tag',
      name: 'Batch Add Tags',
      description: 'Add tags to multiple pages',
      shortcut: 'Ctrl+Shift+T',
      async execute(context) {
        const tags = await promptForTags()
        const pages = await selectPages(context.projectPath)

        for (const page of pages) {
          await addTagsToPage(page, tags)
        }
      }
    },
    {
      id: 'batch-export',
      name: 'Batch Export',
      description: 'Export multiple pages',
      async execute(context) {
        const pages = await selectPages(context.projectPath)
        const format = await promptForFormat()

        for (const page of pages) {
          await exportPage(page, format)
        }
      }
    }
  ]
}

export const plugin: Plugin = {
  id: 'batch-operations',
  name: 'Batch Operations',
  version: '1.0.0',
  description: 'Perform batch operations on wiki pages',
  author: 'Your Name',
  enabled: true,
  commandProvider: batchOperationsProvider
}

export default plugin
```

---

## Testing Plugins

### Unit Tests

```typescript
// src/__tests__/plugin.test.ts
import { describe, it, expect } from 'vitest'
import myPlugin from '../index'

describe('My Plugin', () => {
  it('should have correct metadata', () => {
    expect(myPlugin.id).toBe('my-plugin')
    expect(myPlugin.version).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it('should load successfully', async () => {
    await expect(myPlugin.onLoad?.()).resolves.not.toThrow()
  })

  it('should provide LLM functionality', () => {
    expect(myPlugin.llmProvider).toBeDefined()
    expect(myPlugin.llmProvider?.streamChat).toBeTypeOf('function')
  })
})
```

### Integration Tests

```typescript
// src/__tests__/integration.test.ts
import { PluginManager } from '@cortex/plugin-sdk'
import myPlugin from '../index'

describe('Plugin Integration', () => {
  let pluginManager: PluginManager

  beforeEach(() => {
    pluginManager = new PluginManager()
  })

  it('should load into plugin manager', async () => {
    await pluginManager.loadPlugin(myPlugin)
    expect(pluginManager.getPlugin(myPlugin.id)).toBeDefined()
  })

  it('should execute commands', async () => {
    await pluginManager.loadPlugin(myPlugin)
    const command = myPlugin.commandProvider?.commands[0]
    await expect(command?.execute({})).resolves.not.toThrow()
  })
})
```

---

## Publishing Plugins

### Package.json

```json
{
  "name": "cortex-plugin-my-feature",
  "version": "1.0.0",
  "description": "My custom Cortex plugin",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "keywords": ["cortex", "plugin", "llm"],
  "author": "Your Name",
  "license": "MIT",
  "peerDependencies": {
    "@cortex/plugin-sdk": "^0.3.0"
  },
  "files": [
    "dist",
    "README.md"
  ]
}
```

### Build

```bash
# Build plugin
npm run build

# Test plugin
npm test

# Publish to npm
npm publish
```

### Installation

Users can install your plugin:

```bash
# Install from npm
npm install cortex-plugin-my-feature

# Or from local directory
npm install /path/to/cortex-plugin-my-feature
```

Then load in Cortex:

```typescript
// In Cortex settings or config
import myPlugin from 'cortex-plugin-my-feature'
pluginManager.loadPlugin(myPlugin)
```

---

## Best Practices

### 1. Error Handling

Always handle errors gracefully:

```typescript
async streamChat(config, messages, callbacks) {
  try {
    // Your implementation
  } catch (error) {
    callbacks.onError(new Error(`Plugin error: ${error.message}`))
  }
}
```

### 2. Configuration Validation

Validate configuration before use:

```typescript
async validateConfig(config: LLMConfig): Promise<boolean> {
  if (!config.endpoint) return false
  if (!config.model) return false

  try {
    const response = await fetch(config.endpoint)
    return response.ok
  } catch {
    return false
  }
}
```

### 3. Resource Cleanup

Clean up resources in `onUnload`:

```typescript
async onUnload() {
  // Close connections
  await this.connection?.close()

  // Clear caches
  this.cache.clear()

  // Remove event listeners
  this.removeAllListeners()
}
```

### 4. Performance

- Cache expensive operations
- Use streaming for large data
- Implement pagination
- Avoid blocking the main thread

### 5. Security

- Validate all inputs
- Sanitize user data
- Use HTTPS for external requests
- Don't store sensitive data in plain text

### 6. Documentation

- Write clear README
- Document all configuration options
- Provide usage examples
- Include troubleshooting guide

---

## Example Plugins

### Official Plugins

- `@cortex/plugin-ollama`: Ollama integration
- `@cortex/plugin-semantic-search`: Semantic search with embeddings
- `@cortex/plugin-latex-export`: LaTeX export
- `@cortex/plugin-mermaid`: Mermaid diagram support

### Community Plugins

- `cortex-plugin-notion`: Notion integration
- `cortex-plugin-obsidian-sync`: Obsidian sync
- `cortex-plugin-anki`: Anki flashcard export
- `cortex-plugin-zotero`: Zotero integration

---

## Support

- **Documentation**: https://docs.cortex.ai/plugins
- **Examples**: https://github.com/cortex-plugins
- **Discord**: https://discord.gg/cortex
- **GitHub Issues**: https://github.com/MOHAMED-EL-HADDIOUI/cortex/issues

---

## Changelog

### v0.3.0-alpha (2026-04-21)
- Initial plugin system release
- Support for 5 plugin types
- Plugin manager implementation
- Example plugins

---

**Happy Plugin Development!** 🚀
