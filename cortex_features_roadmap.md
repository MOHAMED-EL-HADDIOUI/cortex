# Cortex — Global Feature Roadmap (40 Features)

> Based on a full audit of the current codebase: components, stores, libraries, and architecture.

---

## 🧠 AI & Intelligence (Features 1–8)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 1 | **Multi-Model Chat Routing** | Allow users to route a single conversation through multiple models simultaneously (e.g., GPT-4 + Claude side-by-side) and compare responses in a split view | High |
| 2 | **RAG Pipeline with Vector Embeddings** | Embed all ingested documents into a local vector database (e.g., `hnswlib` via WASM) for true semantic retrieval-augmented generation — the chat becomes context-aware of your entire knowledge base | High |
| 3 | **AI Agent Workflows (Multi-Step)** | Expand `task-agent.ts` into a full agent framework: define multi-step workflows where the AI can search, summarize, write, and review autonomously with human-in-the-loop approval gates | High |
| 4 | **Smart Document Summarization** | One-click summarize any ingested source file — generate abstracts, key takeaways, and entity extraction with cached results | Medium |
| 5 | **AI-Powered Canvas Auto-Layout** | Use LLM to intelligently arrange canvas nodes based on semantic relationships (group related concepts, create visual hierarchies) | Medium |
| 6 | **Prompt Templates Library** | Extend `templates.ts` into a full prompt template manager with categories, variables, versioning, and community sharing | Medium |
| 7 | **Conversation Memory & Context Window** | Implement persistent conversation memory across sessions — the AI remembers your previous discussions, preferences, and domain knowledge | Medium |
| 8 | **AI Writing Assistant** | Inline writing suggestions in the editor (grammar, style, tone adjustment, expand/compress text) powered by the configured LLM | Medium |

---

## 📊 Knowledge Graph & Visualization (Features 9–14)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 9 | **3D Knowledge Graph** | Upgrade `cortex-graph.ts` from 2D to an interactive 3D force-directed graph (Three.js / react-three-fiber) with zoom, orbit, and node clustering | High |
| 10 | **Temporal Graph Timeline** | Add a timeline slider to the knowledge graph showing how connections evolved over time — see your knowledge base grow historically | Medium |
| 11 | **Graph Filtering & Search** | Add real-time graph filtering by node type, tag, date range, and connection strength with animated transitions | Medium |
| 12 | **Concept Map Generation** | Auto-generate concept maps from any document or chat conversation — extract entities and relationships into a visual graph | Medium |
| 13 | **Graph Export (SVG/PNG/PDF)** | Export the current graph view as a high-resolution vector graphic or interactive HTML file for presentations | Low |
| 14 | **Community Detection** | Implement graph clustering algorithms to automatically identify knowledge communities and suggest missing connections | Medium |

---

## 🎨 Canvas & Editor (Features 15–20)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 15 | **Canvas Minimap** | Add a minimap overlay showing the full canvas with a viewport indicator for easy navigation in large boards | Medium |
| 16 | **Canvas Collaboration (Real-Time)** | Extend `collaboration-client.tsx` with real-time multi-cursor canvas editing — see teammates' cursors and selections live | High |
| 17 | **Canvas Drawing Tools** | Freehand pen, highlighter, shapes (rectangles, circles, arrows), and sticky notes directly on the canvas | Medium |
| 18 | **Rich Text Editor Upgrade** | Replace the basic editor with a full block-based editor (Notion-style) supporting tables, toggles, callouts, databases, and embedded media | High |
| 19 | **Canvas Templates** | Pre-built canvas templates: Mind Map, Kanban Board, Research Paper Layout, SWOT Analysis, Sprint Planning | Medium |
| 20 | **Drag-and-Drop File Ingestion** | Drag files directly onto the canvas to create source nodes — auto-ingest PDFs, images, audio, and web links with preview thumbnails | Medium |

---

## 🔍 Search & Research (Features 21–26)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 21 | **Federated Search** | Search across all data sources simultaneously: local files, chat history, canvas nodes, web results, and connected databases | High |
| 22 | **Saved Search Dashboards** | Extend `saved-searches.ts` into persistent search dashboards with auto-refresh, alerting when new results match saved queries | Medium |
| 23 | **Citation Manager** | Auto-generate citations (APA, MLA, Chicago, BibTeX) from ingested sources and insert them into documents with one click | Medium |
| 24 | **Research Paper Finder** | Integrate with arXiv, Semantic Scholar, and Google Scholar APIs to search, preview, and ingest academic papers directly | Medium |
| 25 | **Web Clipper Extension** | Browser extension that clips web pages, highlighted text, or screenshots directly into Cortex with auto-tagging | High |
| 26 | **Comparative Analysis Tool** | Select multiple documents and ask the AI to compare, contrast, and synthesize findings into a structured report | Medium |

---

## 🔐 Security & Data (Features 27–31)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 27 | **End-to-End Encryption** | Encrypt all local project data at rest using AES-256 with a user master password — zero-knowledge architecture | High |
| 28 | **Granular Permissions (RBAC)** | Extend `permissions-store.ts` with role-based access control: Owner, Editor, Viewer, Commenter roles per project/canvas | Medium |
| 29 | **Audit Log Dashboard** | Visual dashboard for `audit-logger.ts` — timeline view of all actions, exportable compliance reports, anomaly detection | Medium |
| 30 | **Automated Backups to Cloud** | Extend `backup.ts` to support scheduled backups to S3, Google Drive, Dropbox, or OneDrive with versioned snapshots | Medium |
| 31 | **Data Redaction Tool** | AI-powered PII detection and redaction — automatically identify and mask sensitive information before sharing documents | Medium |

---

## 📱 Platform & UX (Features 32–36)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 32 | **Command Palette (⌘K)** | Global command palette for instant access to any action: switch views, run agents, search, create nodes, change settings | Medium |
| 33 | **Custom Themes Engine** | Extend `theme-store.ts` with a full theme editor: custom color palettes, font selection, accent colors, and community theme marketplace | Medium |
| 34 | **Keyboard Shortcuts Manager** | Configurable keyboard shortcuts for all actions with a visual shortcut map overlay and conflict detection | Medium |
| 35 | **Mobile Companion App** | React Native companion app for quick capture: voice notes, photos, web clips that sync to the desktop Cortex instance | High |
| 36 | **Offline-First Sync** | Full offline capability with conflict-free replicated data types (CRDTs) for seamless sync when connectivity returns | High |

---

## 📈 Analytics & Productivity (Features 37–40)

| # | Feature | Description | Complexity |
|---|---------|-------------|------------|
| 37 | **Knowledge Health Score** | Dashboard showing knowledge base health: coverage gaps, stale documents, orphaned nodes, connection density metrics | Medium |
| 38 | **Usage Analytics Dashboard** | Extend `analytics-store.ts` and `usage-store.ts` into a visual dashboard: token spend over time, model performance comparison, cost forecasting | Medium |
| 39 | **Pomodoro / Focus Timer** | Built-in focus timer with AI-powered session summaries: "In this 25-minute session, you researched X and created Y connections" | Low |
| 40 | **Daily Digest / Morning Brief** | AI-generated daily briefing: new connections discovered, documents that need review, research threads to continue, usage summary | Medium |

---

## Priority Matrix

```mermaid
quadrantChart
    title Feature Priority (Impact vs Effort)
    x-axis Low Effort --> High Effort
    y-axis Low Impact --> High Impact
    quadrant-1 "Do First"
    quadrant-2 "Plan Carefully"
    quadrant-3 "Quick Wins"
    quadrant-4 "Defer"
    "Command Palette": [0.3, 0.85]
    "Prompt Templates": [0.35, 0.7]
    "Graph Export": [0.2, 0.5]
    "Focus Timer": [0.15, 0.4]
    "RAG Pipeline": [0.85, 0.95]
    "3D Graph": [0.8, 0.75]
    "Agent Workflows": [0.9, 0.9]
    "E2E Encryption": [0.75, 0.7]
    "Smart Summarize": [0.4, 0.8]
    "Canvas Minimap": [0.35, 0.6]
    "Daily Digest": [0.45, 0.65]
    "Usage Dashboard": [0.5, 0.7]
```

---

> [!TIP]
> **Recommended starting order:** Command Palette → Prompt Templates → Smart Summarization → RAG Pipeline → Canvas Minimap → Usage Dashboard → Agent Workflows
