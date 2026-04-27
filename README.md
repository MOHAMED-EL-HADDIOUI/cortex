<div align="center">
  <img src="src/assets/logo.png" alt="Cortex Logo" width="120" height="120" />
  <h1>Cortex V2.0</h1>
  <p><strong>The Ultimate Local-First AI Productivity & Knowledge Suite</strong></p>

  <p>
    <a href="https://github.com/cortex/cortex/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/cortex/cortex?style=flat-square"></a>
    <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square"></a>
    <img alt="Platform" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey?style=flat-square">
  </p>
</div>

---

## 🧠 What is Cortex?

Cortex is an enterprise-grade, local-first intelligence environment built on **Tauri**, **React**, and **Rust**. It completely bridges the gap between secure local knowledge management and bleeding-edge AI capabilities. 

**Zero Cloud. Zero Subscriptions. Absolute Data Sovereignty.**

Everything from your markdown notes to your Vector embeddings and LLM inferencing happens entirely on your physical hardware. 

---

## ✨ Flagship Features

### 🔒 Military-Grade Vault Encryption
Prefix any file with `vault:` and Cortex’s Rust backend automatically encrypts it at rest using **AES-GCM-256** cryptography. Your secrets are decrypted entirely in-memory only when actively viewed.

### 🤖 Local AI & Multi-Model Arena
Connect natively to **Ollama** to run Llama-3, Mistral, and Phi-3 completely offline. Compare model outputs side-by-side in the Multi-Model Arena, or summon the **Autonomous Research Agent** to analyze documents in the background.

### 🔍 Hybrid RAG Semantic Search
Stop relying on keyword matching. Cortex indexes your entire vault locally into a Vector + TF-IDF hybrid engine, retrieving semantically related paragraphs from your notes and injecting them directly into your AI’s context window.

### 🗺️ Visual Knowledge & Brainstorming
Explore your vault via a stunning, physics-based **3D Knowledge Graph**, or map out complex architectures on the **Infinite Whiteboard Canvas** utilizing drag-and-drop nodes and freehand drawing.

### 🛠️ The Ultimate Developer Workflow
- **Kanban Boards**: Drag-and-drop project management.
- **Snippet Library**: Save and search reusable code blocks.
- **Markdown Tables**: Scaffold complex tables visually.
- **Interactive Flashcards**: Learn via spaced repetition.
- **Data Importer**: Migrate seamlessly from Obsidian, Notion, or Roam.

---

## 🚀 Quick Start (One-Command Install)

Download the latest `.exe`, `.dmg`, or `.AppImage` directly from our [Releases Page](https://github.com/cortex/cortex/releases) and double-click to run. No sign-ups required.

### Local Development

Want to build Cortex from source? Ensure you have **Node.js 20+** and the **Rust stable toolchain** installed.

```bash
# Clone the repository
git clone https://github.com/your-username/cortex.git
cd cortex

# Install dependencies
npm install

# Run the development server
npm run tauri dev

# Compile the production binaries
npm run tauri build
```

---

## 🤝 Contributing

Cortex is built by the community, for the community. Whether it's adding new tools to the sidebar, optimizing the Rust backend, or fixing bugs, we welcome all PRs! Please review our [Contributing Guidelines](CONTRIBUTING.md) to get started.

## 📄 License

Cortex is open-sourced software licensed under the [MIT license](LICENSE).

---

<div align="center">
  <i>If Cortex has revolutionized your workflow, consider supporting its continued development!</i><br>
  <b>[❤️ Sponsor Cortex on GitHub or Patreon]</b>
</div>
