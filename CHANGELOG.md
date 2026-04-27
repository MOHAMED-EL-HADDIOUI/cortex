# Changelog

All notable changes to Cortex will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-04-27

### Added
- **Core Architecture**
  - Tauri + React + Rust unified local-first architecture.
  - AES-GCM 256 military-grade encryption for all files prefixed with `vault:`.
  - Offline-first execution ensuring absolute data sovereignty.
  - Zustand-based high-performance state engines (`cortex-store`, `chat-store`, `research-store`, `review-store`).

- **AI & Intelligence**
  - Offline LLM interface via Ollama integration (Llama 3, Mistral, Phi-3).
  - Multi-Model Arena for side-by-side LLM split-pane comparison.
  - Hybrid RAG Semantic Search combining Vector and TF-IDF engines for precise document recall.
  - Autonomous Research Agent for background document analysis and reporting.
  - Inline AI Co-Writer embedded directly within the markdown editor for contextual drafting.
  - Transparent AI Audit Log for tracking all prompt histories, latency, and context window injections.

- **Productivity & Workflows**
  - 3D Knowledge Graph utilizing `react-force-graph-3d` to map markdown `[[wikilinks]]`.
  - Infinite Whiteboard Canvas using `ReactFlow` for visual brainstorming and node structuring.
  - Drag-and-drop Kanban Board for project and task management.
  - Code Snippet Library with one-click clipboard copying.
  - Markdown Table Generator for visual spreadsheet-to-markdown exporting.
  - Interactive Flashcard Study Mode utilizing spaced repetition logic.
  - Focus Pomodoro Timer for distraction-free deep work.
  - Bookmarks Manager for fast access to critical files.

- **Ecosystem & Polish**
  - Dynamic Workspace Dashboard with live session statistics and recent history.
  - Command Palette (⌘K) for immediate cross-application navigation.
  - Global Notification Center and IDE-like File Tabs.
  - Data Importer Pipeline capable of ingesting `.zip` archives from Obsidian, Notion, and Roam.
  - Premium Dark Mode UX utilizing `oklch` colors and dynamic custom scrollbars.
  - Fully integrated GitHub Actions cross-platform CI/CD pipeline (Windows, macOS, Linux).

### Changed
- Re-architected entire frontend from standard React templates to a highly optimized, domain-specific Zustand state model.
- Redesigned the primary navigation sidebar into grouped, scalable tool categories.

### Fixed
- Resolved all TypeScript compilation errors regarding module resolution and Lucide icon naming.
- Fixed overlay layout overflows in the notification center and sidebar.
