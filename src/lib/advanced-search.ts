import { searchCortex, tokenizeQuery } from "./search"
import { readFile, listDirectory } from "@/commands/fs"
import { normalizePath } from "./path-utils"

export interface SearchFilters {
  types?: string[]           // Filter by page type
  tags?: string[]            // Filter by tags
  dateFrom?: Date            // Created/modified after
  dateTo?: Date              // Created/modified before
  sources?: string[]         // Filter by source files
  hasLinks?: boolean         // Has outgoing links
  isOrphan?: boolean         // No incoming links
  minSize?: number           // Minimum content size
  maxSize?: number           // Maximum content size
  author?: string            // Filter by author
}

export interface AdvancedSearchOptions {
  query: string
  filters?: SearchFilters
  booleanMode?: boolean      // Enable AND/OR/NOT operators
  regex?: boolean            // Enable regex search
  caseSensitive?: boolean    // Case-sensitive search
  wholeWord?: boolean        // Match whole words only
  maxResults?: number
}

export interface SearchResult {
  path: string
  title: string
  type: string
  score: number
  excerpt: string
  highlights: string[]
  metadata: {
    size: number
    modified: number
    tags?: string[]
    sources?: string[]
  }
}

/**
 * Advanced search with filters and boolean operators
 */
export async function advancedSearch(
  projectPath: string,
  options: AdvancedSearchOptions
): Promise<SearchResult[]> {
  const { query, filters, booleanMode, regex, caseSensitive, wholeWord, maxResults = 50 } = options

  // Parse boolean query if enabled
  const searchTerms = booleanMode ? parseBooleanQuery(query) : { include: [query], exclude: [] }

  // Get all Cortex files
  const CortexDir = `${normalizePath(projectPath)}/cortex`
  const allFiles = await getAllCortexFiles(CortexDir)

  const results: SearchResult[] = []

  for (const filePath of allFiles) {
    try {
      const content = await readFile(filePath)
      const { frontmatter, body } = parseFrontmatter(content)

      // Apply filters
      if (!matchesFilters(frontmatter, filters)) {
        continue
      }

      // Calculate search score
      const score = calculateSearchScore(
        body,
        searchTerms,
        { regex, caseSensitive, wholeWord }
      )

      if (score > 0) {
        const excerpt = extractExcerpt(body, searchTerms.include[0], 200)
        const highlights = extractHighlights(body, searchTerms.include)

        results.push({
          path: filePath,
          title: frontmatter.title || getFileName(filePath),
          type: frontmatter.type || "unknown",
          score,
          excerpt,
          highlights,
          metadata: {
            size: body.length,
            modified: frontmatter.date ? new Date(frontmatter.date).getTime() : Date.now(),
            tags: frontmatter.tags,
            sources: frontmatter.sources,
          },
        })
      }
    } catch (error) {
      console.warn("Failed to search file %s:", filePath, error)
    }
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score)

  return results.slice(0, maxResults)
}

/**
 * Parse boolean query (AND, OR, NOT)
 */
function parseBooleanQuery(query: string): {
  include: string[]
  exclude: string[]
  requireAll?: boolean
} {
  const include: string[] = []
  const exclude: string[] = []
  let requireAll = false

  // Split by operators
  const parts = query.split(/\s+(AND|OR|NOT)\s+/i)

  let currentOperator = "OR"

  for (const part of parts) {
    const upper = part.toUpperCase()

    if (upper === "AND" || upper === "OR" || upper === "NOT") {
      currentOperator = upper
      if (upper === "AND") requireAll = true
    } else {
      const term = part.trim().replace(/^["']|["']$/g, "") // Remove quotes

      if (currentOperator === "NOT") {
        exclude.push(term)
      } else {
        include.push(term)
      }
    }
  }

  return { include, exclude, requireAll }
}

/**
 * Check if frontmatter matches filters
 */
function matchesFilters(frontmatter: any, filters?: SearchFilters): boolean {
  if (!filters) return true

  // Type filter
  if (filters.types && filters.types.length > 0) {
    if (!filters.types.includes(frontmatter.type)) {
      return false
    }
  }

  // Tags filter
  if (filters.tags && filters.tags.length > 0) {
    const pageTags = frontmatter.tags || []
    if (!filters.tags.some((tag) => pageTags.includes(tag))) {
      return false
    }
  }

  // Date filter
  if (filters.dateFrom || filters.dateTo) {
    const pageDate = frontmatter.date ? new Date(frontmatter.date).getTime() : 0

    if (filters.dateFrom && pageDate < filters.dateFrom.getTime()) {
      return false
    }

    if (filters.dateTo && pageDate > filters.dateTo.getTime()) {
      return false
    }
  }

  // Sources filter
  if (filters.sources && filters.sources.length > 0) {
    const pageSources = frontmatter.sources || []
    if (!filters.sources.some((source) => pageSources.includes(source))) {
      return false
    }
  }

  // Author filter
  if (filters.author) {
    if (frontmatter.author !== filters.author) {
      return false
    }
  }

  return true
}

/**
 * Calculate search score with advanced options
 */
function calculateSearchScore(
  content: string,
  searchTerms: { include: string[]; exclude: string[]; requireAll?: boolean },
  options: { regex?: boolean; caseSensitive?: boolean; wholeWord?: boolean }
): number {
  let score = 0
  const text = options.caseSensitive ? content : content.toLowerCase()

  // Check exclude terms first
  for (const term of searchTerms.exclude) {
    const searchTerm = options.caseSensitive ? term : term.toLowerCase()
    if (text.includes(searchTerm)) {
      return 0 // Exclude this result
    }
  }

  // Check include terms
  let matchedTerms = 0

  for (const term of searchTerms.include) {
    const searchTerm = options.caseSensitive ? term : term.toLowerCase()

    if (options.regex) {
      try {
        // Intentional raw-regex search mode; the pattern is user input on a local desktop app.
        // nosemgrep: detect-non-literal-regexp
        const regex = new RegExp(searchTerm, options.caseSensitive ? "g" : "gi")
        const matches = text.match(regex)
        if (matches) {
          score += matches.length * 10
          matchedTerms++
        }
      } catch (error) {
        // Invalid regex, fall back to literal search
        if (text.includes(searchTerm)) {
          score += 10
          matchedTerms++
        }
      }
    } else if (options.wholeWord) {
      // searchTerm is escaped with escapeRegex() first, so the regex contains no metacharacters.
      // nosemgrep: detect-non-literal-regexp
      const regex = new RegExp(`\\b${escapeRegex(searchTerm)}\\b`, options.caseSensitive ? "g" : "gi")
      const matches = text.match(regex)
      if (matches) {
        score += matches.length * 10
        matchedTerms++
      }
    } else {
      const count = text.split(searchTerm).length - 1
      if (count > 0) {
        score += count * 10
        matchedTerms++
      }
    }
  }

  // If requireAll (AND operator), all terms must match
  if (searchTerms.requireAll && matchedTerms < searchTerms.include.length) {
    return 0
  }

  return score
}

/**
 * Extract excerpt around search term
 */
function extractExcerpt(content: string, searchTerm: string, maxLength: number): string {
  const lowerContent = content.toLowerCase()
  const lowerTerm = searchTerm.toLowerCase()

  const index = lowerContent.indexOf(lowerTerm)

  if (index === -1) {
    return content.slice(0, maxLength) + (content.length > maxLength ? "..." : "")
  }

  const start = Math.max(0, index - maxLength / 2)
  const end = Math.min(content.length, index + searchTerm.length + maxLength / 2)

  let excerpt = content.slice(start, end)

  if (start > 0) excerpt = "..." + excerpt
  if (end < content.length) excerpt = excerpt + "..."

  return excerpt
}

/**
 * Extract highlighted snippets
 */
function extractHighlights(content: string, searchTerms: string[]): string[] {
  const highlights: string[] = []
  const lowerContent = content.toLowerCase()

  for (const term of searchTerms) {
    const lowerTerm = term.toLowerCase()
    let index = 0

    while ((index = lowerContent.indexOf(lowerTerm, index)) !== -1) {
      const start = Math.max(0, index - 50)
      const end = Math.min(content.length, index + term.length + 50)

      let snippet = content.slice(start, end)
      if (start > 0) snippet = "..." + snippet
      if (end < content.length) snippet = snippet + "..."

      highlights.push(snippet)

      index += term.length

      if (highlights.length >= 3) break
    }

    if (highlights.length >= 3) break
  }

  return highlights
}

/**
 * Get all Cortex files recursively
 */
async function getAllCortexFiles(dir: string): Promise<string[]> {
  const files: string[] = []

  try {
    const entries = await listDirectory(dir)

    for (const entry of entries) {
      const fullPath = `${dir}/${entry.name}`

      if (entry.isDirectory) {
        const subFiles = await getAllCortexFiles(fullPath)
        files.push(...subFiles)
      } else if (entry.name.endsWith(".md")) {
        files.push(fullPath)
      }
    }
  } catch (error) {
    console.warn("Failed to list directory %s:", dir, error)
  }

  return files
}

/**
 * Parse frontmatter from markdown
 */
function parseFrontmatter(content: string): { frontmatter: any; body: string } {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)

  if (!match) {
    return { frontmatter: {}, body: content }
  }

  try {
    const frontmatter = parseYaml(match[1])
    return { frontmatter, body: match[2] }
  } catch (error) {
    return { frontmatter: {}, body: content }
  }
}

/**
 * Simple YAML parser for frontmatter
 */
function parseYaml(yaml: string): any {
  const result: any = {}
  const lines = yaml.split("\n")

  for (const line of lines) {
    const match = line.match(/^(\w+):\s*(.*)$/)
    if (match) {
      const [, key, value] = match

      // Handle arrays
      if (value.startsWith("[")) {
        result[key] = JSON.parse(value)
      } else {
        result[key] = value
      }
    }
  }

  return result
}

/**
 * Escape regex special characters
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Get filename from path
 */
function getFileName(path: string): string {
  return path.split("/").pop()?.replace(".md", "") || ""
}
