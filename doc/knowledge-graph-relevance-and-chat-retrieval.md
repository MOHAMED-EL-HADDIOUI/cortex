# Knowledge Graph Relevance Calculation and Chat Intelligent Retrieval

> Architecture Design Document | 2026-04-08

## 1. Background

Current Chat retrieval issues:
- Search uses full sentence string matching (`includes`), no tokenization, low recall rate
- Only returns directly matched pages, doesn't utilize existing `[[wikilink]]` relationship network
- No budget control, may exceed LLM context window
- Knowledge graph data is completely unused in retrieval

Goal: Use graph relationship data for "relationship expansion search" and control total content sent to LLM through token budget.

## 2. Relevance Calculation Model

### 2.1 Design Principles

- Adapt to current scale (tens to hundreds of wiki pages)
- No external dependencies (no vector database or graph database needed)
- Leverage our system's unique signals (`sources[]` frontmatter)
- Calculation done in frontend TypeScript (no Rust-side participation needed)

### 2.2 Four-Signal Model

```
relevance(A, B) = w1 × directLink + w2 × sourceOverlap + w3 × commonNeighbors + w4 × typeAffinity
```

#### Signal 1: Direct Link (Weight 3.0)

Strongest signal. `[[B]]` appearing in A's content indicates the author (LLM) considers them directly related.

```typescript
// A → B direction link count
const forwardLinks = countWikilinks(pageA.content, pageB.id) // 0, 1, 2, ...
// B → A direction link count
const backwardLinks = countWikilinks(pageB.content, pageA.id)
// Bidirectional references are stronger than unidirectional
const directLink = forwardLinks * 3.0 + backwardLinks * 3.0
```

#### Signal 2: Source Overlap (Weight 4.0)

**Our system's unique advantage**. Each wiki page's frontmatter records `sources: ["raw-filename"]`. Two pages from the same uploaded document are almost certainly highly related.

```typescript
// Intersection of A and B's sources fields
const sharedSources = intersection(pageA.sources, pageB.sources)
const sourceOverlap = sharedSources.length * 4.0
```

Example: `anthropic.md` and `distillation.md` both have `sources: ["2603.25723v1.pdf"]`, source overlap = 4.0.

#### Signal 3: Common Neighbors (Adamic-Adar Variant, Weight 1.5)

If both A and B link to the same node C, they may be related. However, if C is a "popular" node (linked by many pages), this signal is weaker; if C is a "niche" node, the signal is stronger.

```typescript
const commonNeighbors = getCommonNeighbors(A, B)
const adamicAdar = commonNeighbors.reduce((sum, neighbor) => {
  const degree = getNodeDegree(neighbor) // Neighbor's total link count
  return sum + 1 / Math.log(Math.max(degree, 2))
}, 0)
const commonNeighborScore = adamicAdar * 1.5
```

#### Signal 4: Type Affinity (Weight 1.0)

Different page types have different default affinity levels:

```typescript
const TYPE_AFFINITY: Record<string, Record<string, number>> = {
  entity: { concept: 1.2, entity: 0.8, source: 1.0, synthesis: 1.0 },
  concept: { entity: 1.2, concept: 0.8, source: 1.0, synthesis: 1.2 },
  source: { entity: 1.0, concept: 1.0, source: 0.5, query: 0.8 },
  query: { concept: 1.0, entity: 0.8, synthesis: 1.0, source: 0.8 },
  synthesis: { concept: 1.2, entity: 1.0, source: 1.0, query: 1.0 },
}
```

### 2.3 Composite Score

```typescript
function calculateRelevance(A: WikiPage, B: WikiPage, graph: GraphData): number {
  const directLink = countDirectLinks(A, B) * 3.0
  const sourceOverlap = countSourceOverlap(A, B) * 4.0
  const commonNeighborScore = adamicAdarScore(A, B, graph) * 1.5
  const typeAffinity = getTypeAffinity(A.type, B.type) * 1.0

  return directLink + sourceOverlap + commonNeighborScore + typeAffinity
}
```

## 3. Chat Intelligent Retrieval Process

### 3.1 New Process (Replacing Current Simple Search)

```
User input question
    ↓
┌── Phase 1: Keyword Search ───────────────────────────┐
│  ① Tokenize: Split question into keywords (space + CJK)│
│  ② Search wiki/ and raw/sources/                    │
│  ③ Match method: Any keyword hit counts as match   │
│  ④ Sort by number of keyword hits                   │
│  ⑤ Return top 10 candidates                         │
└──────────────────────────────────────────────────────┘
    ↓
┌── Phase 2: Graph Relationship Expansion (1 level)──┐
│  For each page hit in Phase 1:                      │
│  ① Get direct neighbors from graph                 │
│  ② Calculate relevance score with each neighbor    │
│  ③ Take top 3 highest relevance neighbors as extension candidates│
│  ④ Deduplicate (already in Phase 1 not added again)│
└──────────────────────────────────────────────────────┘
    ↓
┌── Phase 3: Token Budget Control ───────────────────┐
│                                                     │
│  Total budget: 30,000 characters (~10,000 tokens)  │
│                                                     │
│  Priority queue (add by priority until budget exhausted):│
│  P0: Search direct hits (title match)              │
│  P1: Search direct hits (content match)            │
│  P2: Graph expansion (sort by relevance descending)│
│  P3: overview.md (fallback)                         │
│                                                     │
│  Each page:                                        │
│  - Large files truncated to 8,000 characters        │
│  - Cumulative characters exceed budget → stop adding│
│                                                     │
└──────────────────────────────────────────────────────┘
    ↓
┌── Phase 4: Assemble System Prompt ─────────────────┐
│  Fixed part:                                       │
│  - Rule instructions          ~500 characters       │
│  - purpose.md                 ~500 characters       │
│  - wiki/index.md              ~1000 characters      │
│                                                     │
│  Dynamic part (budget-controlled):                  │
│  - [1] Direct hit page A     ~3000 characters      │
│  - [2] Direct hit page B     ~2000 characters      │
│  - [3] Related extension page C ~4000 characters   │
│  - [4] Related extension page D ~2000 characters   │
│  - ...until budget exhausted                        │
│                                                     │
│  Conversation history budget:  ~5000 characters     │
│  - Recent N turns (newest to oldest, truncate old if exceeds budget)│
│                                                     │
│  Reserved LLM response space: ~4000 tokens         │
└──────────────────────────────────────────────────────┘
```

### 3.2 Keyword Search Improvement

Current issue: Whole sentence matching (`"什么是知识管理"` won't match pages containing `"知识"`)

Improvement: Tokenize then match each token

```typescript
function tokenizeQuery(query: string): string[] {
  // English: Split by space
  // Chinese: Character bigram or simple punctuation split
  // Remove stop words: 的、是、什么、the、is、what etc.
  const tokens = query
    .toLowerCase()
    .split(/[\s,，。！？、；：""''（）\(\)]+/)
    .filter(t => t.length > 1)  // Remove single characters
    .filter(t => !STOP_WORDS.has(t))

  return tokens
}

function searchScore(content: string, tokens: string[]): number {
  const lower = content.toLowerCase()
  let score = 0
  for (const token of tokens) {
    if (lower.includes(token)) score += 1
  }
  return score  // More tokens hit = higher score
}
```

### 3.3 Configuration Parameters

```typescript
interface RetrievalConfig {
  // Search
  maxSearchResults: 10          // Phase 1 max candidates

  // Graph expansion
  graphExpansionDepth: 1        // Expansion levels (only direct neighbors)
  maxNeighborsPerNode: 3        // Max 3 neighbors per node
  minRelevanceScore: 2.0        // Don't expand if relevance below this

  // Token budget
  totalContentBudget: 30000     // Total page content budget (characters)
  maxPageSize: 8000             // Max characters per page
  conversationBudget: 5000      // Conversation history budget (characters)

  // Signal weights
  weights: {
    directLink: 3.0
    sourceOverlap: 4.0
    commonNeighbor: 1.5
    typeAffinity: 1.0
  }
}
```

## 4. Data Structures

### 4.1 Graph Cache

```typescript
interface GraphCache {
  nodes: Map<string, {
    id: string
    title: string
    type: string
    path: string
    sources: string[]         // frontmatter sources field
    outLinks: Set<string>     // Outbound link target ids
    inLinks: Set<string>      // Inbound link source ids
  }>

  // Pre-computed relevance matrix (lazy, compute and cache on demand)
  relevanceCache: Map<string, Map<string, number>>
}
```

Graph cache in memory, rebuild when `dataVersion` changes.

### 4.2 Relationship with Existing wiki-graph.ts

Current `buildWikiGraph()` returns `{ nodes, edges }` for graph visualization. New retrieval system needs richer data (sources field, inbound/outbound link sets), so an enhanced graph building function:

```typescript
// Existing: For visualization
function buildWikiGraph(projectPath): { nodes: GraphNode[], edges: GraphEdge[] }

// New: For retrieval
function buildRetrievalGraph(projectPath): GraphCache
```

## 5. Implementation Plan

### Phase 1: Relevance Calculation Engine
- Create `src/lib/graph-relevance.ts`
- Implement four-signal model
- Implement `buildRetrievalGraph()`
- Relevance caching mechanism

### Phase 2: Search Improvement
- Improve `src/lib/search.ts` search algorithm
- Tokenized search replaces whole sentence matching
- Sort by token hit count

### Phase 3: Chat Retrieval Integration
- Modify `src/components/chat/chat-panel.tsx` `handleSend`
- Implement complete Phase 1-4 retrieval process
- Token budget control
- Graph expansion search

### Phase 4: Visualization Enhancement
- Graph View edge thickness reflects relevance
- Node hover shows "top 5 most related pages"
- Chat referenced pages highlighted in graph

## 6. Industry Benchmarks

| System | Relevance Algorithm | Our Correspondence |
|--------|---------------------|-------------------|
| Google Knowledge Graph | Personalized PageRank + Knowledge triples | Four-signal model (lighter weight) |
| Neo4j Recommendation Engine | Adamic-Adar + Path distance | Signal 3 (common neighbors) |
| Wikipedia | Link co-occurrence + Category hierarchy | Signal 1 (direct links) + Signal 4 (type affinity) |
| RAG Systems | Vector similarity | Signal 2 (source overlap) replaces vector search |
| Our unique advantage | — | Signal 2 (sources[] field) — precise document source tracing |
