/**
 * Semantic Search Engine
 *
 * Provides TF-IDF based cosine similarity search over Cortex pages.
 * Works entirely offline using the local database — no external API needed.
 *
 * Features:
 *   - "Find Similar" pages to any given page
 *   - "Discover Connections" between unlinked but semantically related pages
 *   - Tag-based clustering suggestions
 */

import * as dbClient from "@/lib/db-client"

// ─── TF-IDF Types ────────────────────────────────────────────
interface TermFrequencies {
  [term: string]: number
}

interface TfIdfVector {
  pageId: number
  path: string
  title: string
  type: string
  terms: TermFrequencies
  magnitude: number
}

export interface SimilarPage {
  path: string
  title: string
  type: string
  similarity: number   // 0–1
  sharedTerms: string[]
}

export interface ConnectionSuggestion {
  sourcePath: string
  sourceTitle: string
  targetPath: string
  targetTitle: string
  similarity: number
  reason: string
}

export interface ClusterGroup {
  id: number
  label: string
  pages: Array<{ path: string; title: string }>
  topTerms: string[]
}

// ─── Stop words (multi-language) ─────────────────────────────
const STOP_WORDS = new Set([
  // English
  "the","is","a","an","and","or","but","not","in","on","at","to","for","of","with","by",
  "this","that","these","those","it","its","from","as","are","was","were","be","been","being",
  "have","has","had","do","does","did","will","would","could","should","may","might","shall",
  "can","about","above","after","before","between","into","through","during","until","against",
  "each","every","all","both","few","more","most","other","some","such","no","nor","only",
  "own","same","than","too","very","just","because","if","when","where","while","how","what",
  "which","who","whom","why","then","there","here","also","already","always","never",
  // French
  "le","la","les","un","une","des","de","du","au","aux","ce","cette","ces","il","elle",
  "ils","elles","nous","vous","mon","ma","mes","ton","ta","tes","son","sa","ses","notre",
  "votre","leur","leurs","qui","que","quoi","dont","où","est","sont","était","être","avoir",
  "fait","faire","dit","dans","sur","par","pour","avec","sans","sous","entre","vers","chez",
  "pas","plus","très","bien","aussi","encore","même","tout","tous","toute","toutes",
  // Code / noise
  "import","export","const","let","var","function","return","class","new","true","false",
  "null","undefined","type","interface","string","number","boolean","void","async","await",
])

// ─── Tokenizer ───────────────────────────────────────────────
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, "")      // strip code blocks
    .replace(/---[\s\S]*?---/g, "")       // strip frontmatter
    .replace(/\[\[([^\]]+)\]\]/g, "$1")   // unwrap wiki links
    .replace(/https?:\/\/\S+/g, "")       // strip URLs
    .replace(/[^a-z0-9àâäéèêëïîôùûüÿçæœ\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t))
}

function computeTf(tokens: string[]): TermFrequencies {
  const tf: TermFrequencies = {}
  for (const t of tokens) {
    tf[t] = (tf[t] || 0) + 1
  }
  // Normalize by document length
  const len = tokens.length || 1
  for (const t of Object.keys(tf)) {
    tf[t] = tf[t] / len
  }
  return tf
}

// ─── Cache ───────────────────────────────────────────────────
let cachedVectors: TfIdfVector[] = []
let cacheVersion = -1

/**
 * Build or refresh the TF-IDF index from the database.
 * Call this when dataVersion changes.
 */
export async function buildIndex(dataVersion: number): Promise<void> {
  if (dataVersion === cacheVersion && cachedVectors.length > 0) return

  const pages = await dbClient.getAllPages()
  const docFreq: { [term: string]: number } = {}

  // Pass 1: term frequencies per document + document frequencies
  const rawVectors: Array<{ pageId: number; path: string; title: string; type: string; tf: TermFrequencies }> = []

  for (const page of pages) {
    const tokens = tokenize(page.title + " " + page.content)
    const tf = computeTf(tokens)
    const uniqueTerms = new Set(Object.keys(tf))
    for (const term of uniqueTerms) {
      docFreq[term] = (docFreq[term] || 0) + 1
    }
    rawVectors.push({ pageId: page.id, path: page.path, title: page.title, type: page.type, tf })
  }

  const N = pages.length || 1

  // Pass 2: TF-IDF weighted vectors
  cachedVectors = rawVectors.map((v) => {
    const terms: TermFrequencies = {}
    let magSq = 0
    for (const [term, tfVal] of Object.entries(v.tf)) {
      const idf = Math.log(N / (docFreq[term] || 1))
      const weight = tfVal * idf
      if (weight > 0) {
        terms[term] = weight
        magSq += weight * weight
      }
    }
    return { pageId: v.pageId, path: v.path, title: v.title, type: v.type, terms, magnitude: Math.sqrt(magSq) }
  })

  cacheVersion = dataVersion
}

// ─── Cosine Similarity ──────────────────────────────────────
function cosineSimilarity(a: TfIdfVector, b: TfIdfVector): number {
  if (a.magnitude === 0 || b.magnitude === 0) return 0
  let dot = 0
  // Iterate over the smaller vector for efficiency
  const [smaller, larger] = Object.keys(a.terms).length <= Object.keys(b.terms).length ? [a, b] : [b, a]
  for (const term of Object.keys(smaller.terms)) {
    if (larger.terms[term]) {
      dot += smaller.terms[term] * larger.terms[term]
    }
  }
  return dot / (a.magnitude * b.magnitude)
}

function getSharedTerms(a: TfIdfVector, b: TfIdfVector, maxTerms = 5): string[] {
  const shared: Array<{ term: string; weight: number }> = []
  for (const term of Object.keys(a.terms)) {
    if (b.terms[term]) {
      shared.push({ term, weight: a.terms[term] + b.terms[term] })
    }
  }
  shared.sort((x, y) => y.weight - x.weight)
  return shared.slice(0, maxTerms).map((s) => s.term)
}

// ─── Public API ─────────────────────────────────────────────

/**
 * Find pages semantically similar to a given page path.
 */
export function findSimilar(pagePath: string, maxResults = 10): SimilarPage[] {
  const source = cachedVectors.find((v) => v.path === pagePath)
  if (!source) return []

  const scored: SimilarPage[] = []
  for (const candidate of cachedVectors) {
    if (candidate.path === pagePath) continue
    const sim = cosineSimilarity(source, candidate)
    if (sim > 0.05) {
      scored.push({
        path: candidate.path,
        title: candidate.title,
        type: candidate.type,
        similarity: Math.round(sim * 1000) / 1000,
        sharedTerms: getSharedTerms(source, candidate),
      })
    }
  }

  scored.sort((a, b) => b.similarity - a.similarity)
  return scored.slice(0, maxResults)
}

/**
 * Discover potential connections between pages that are NOT currently linked
 * but are semantically similar.
 */
export async function discoverConnections(
  minSimilarity = 0.15,
  maxSuggestions = 20,
): Promise<ConnectionSuggestion[]> {
  // Get existing links to exclude them
  const existingLinks = await dbClient.getAllLinks()
  const linkedPairs = new Set<string>()
  for (const link of existingLinks) {
    linkedPairs.add(`${link.sourcePageId}-${link.targetPageId}`)
    linkedPairs.add(`${link.targetPageId}-${link.sourcePageId}`)
  }

  // Build a page ID -> vector index
  const idToIdx = new Map<number, number>()
  cachedVectors.forEach((v, i) => idToIdx.set(v.pageId, i))

  const suggestions: ConnectionSuggestion[] = []

  for (let i = 0; i < cachedVectors.length; i++) {
    for (let j = i + 1; j < cachedVectors.length; j++) {
      const a = cachedVectors[i]
      const b = cachedVectors[j]
      if (linkedPairs.has(`${a.pageId}-${b.pageId}`)) continue

      const sim = cosineSimilarity(a, b)
      if (sim >= minSimilarity) {
        const shared = getSharedTerms(a, b, 3)
        suggestions.push({
          sourcePath: a.path,
          sourceTitle: a.title,
          targetPath: b.path,
          targetTitle: b.title,
          similarity: Math.round(sim * 1000) / 1000,
          reason: `Shared concepts: ${shared.join(", ")}`,
        })
      }
    }
  }

  suggestions.sort((a, b) => b.similarity - a.similarity)
  return suggestions.slice(0, maxSuggestions)
}

/**
 * Simple K-Means-like clustering of pages by semantic similarity.
 */
export function clusterPages(numClusters = 5): ClusterGroup[] {
  if (cachedVectors.length < numClusters) {
    return [{ id: 0, label: "All Pages", pages: cachedVectors.map((v) => ({ path: v.path, title: v.title })), topTerms: [] }]
  }

  // Initialize cluster centroids by picking evenly spaced vectors
  const step = Math.floor(cachedVectors.length / numClusters)
  const centroids: TermFrequencies[] = []
  for (let k = 0; k < numClusters; k++) {
    centroids.push({ ...cachedVectors[k * step].terms })
  }

  // Assign pages to nearest centroid (3 iterations)
  let assignments = new Array<number>(cachedVectors.length).fill(0)

  for (let iter = 0; iter < 3; iter++) {
    // Assignment step
    for (let i = 0; i < cachedVectors.length; i++) {
      let bestK = 0
      let bestSim = -1
      for (let k = 0; k < numClusters; k++) {
        const centVec: TfIdfVector = { pageId: -1, path: "", title: "", type: "", terms: centroids[k], magnitude: vecMag(centroids[k]) }
        const sim = cosineSimilarity(cachedVectors[i], centVec)
        if (sim > bestSim) {
          bestSim = sim
          bestK = k
        }
      }
      assignments[i] = bestK
    }

    // Update step: recompute centroids
    for (let k = 0; k < numClusters; k++) {
      const members = cachedVectors.filter((_, i) => assignments[i] === k)
      if (members.length === 0) continue
      const newCentroid: TermFrequencies = {}
      for (const member of members) {
        for (const [term, weight] of Object.entries(member.terms)) {
          newCentroid[term] = (newCentroid[term] || 0) + weight / members.length
        }
      }
      centroids[k] = newCentroid
    }
  }

  // Build groups
  const groups: ClusterGroup[] = []
  for (let k = 0; k < numClusters; k++) {
    const members = cachedVectors.filter((_, i) => assignments[i] === k)
    if (members.length === 0) continue

    // Top terms for label
    const termWeights: { [t: string]: number } = {}
    for (const m of members) {
      for (const [term, w] of Object.entries(m.terms)) {
        termWeights[term] = (termWeights[term] || 0) + w
      }
    }
    const topTerms = Object.entries(termWeights)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([t]) => t)

    groups.push({
      id: k,
      label: topTerms.slice(0, 3).join(" / "),
      pages: members.map((m) => ({ path: m.path, title: m.title })),
      topTerms,
    })
  }

  return groups
}

function vecMag(terms: TermFrequencies): number {
  let sq = 0
  for (const w of Object.values(terms)) sq += w * w
  return Math.sqrt(sq)
}

/**
 * RAG Support: Find the most semantically relevant pages for a user query.
 * Uses the TF-IDF index to match query terms against indexed pages.
 */
export function searchForRAG(query: string, maxResults = 3): Array<{ path: string; title: string; content: string }> {
  if (cachedVectors.length === 0) return []
  
  const tokens = tokenize(query)
  if (tokens.length === 0) return []
  
  const queryTf = computeTf(tokens)
  const queryVector: TfIdfVector = {
    pageId: -1,
    path: "",
    title: "",
    type: "query",
    terms: queryTf, // Not strictly TF-IDF weighted, but works for cosine similarity
    magnitude: vecMag(queryTf)
  }
  
  const scored = cachedVectors.map(candidate => ({
    candidate,
    similarity: cosineSimilarity(queryVector, candidate)
  })).filter(s => s.similarity > 0)
  
  scored.sort((a, b) => b.similarity - a.similarity)
  
  // We need to fetch the actual content since vectors only have TF weights
  // Note: Since this is synchronous, we return the paths and let the caller fetch content
  // if they don't have it in memory. In a real RAG setup, the vector DB would return chunks.
  // For now, we return the top N matching vectors' paths and titles.
  return scored.slice(0, maxResults).map(s => ({
    path: s.candidate.path,
    title: s.candidate.title,
    content: "" // The caller will need to read the file content using these paths
  }))
}

/**
 * Get the total number of indexed pages.
 */
export function getIndexSize(): number {
  return cachedVectors.length
}
