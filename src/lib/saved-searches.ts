import { invoke } from "@/lib/safe-invoke"
import { normalizePath } from "./path-utils"
import type { SearchFilters } from "./advanced-search"

export interface SavedSearch {
  id: string
  name: string
  query: string
  filters?: SearchFilters
  booleanMode?: boolean
  regex?: boolean
  caseSensitive?: boolean
  wholeWord?: boolean
  createdAt: number
  lastUsed?: number
  useCount: number
  tags?: string[]
  description?: string
}

/**
 * Save a search
 */
export async function saveSearch(
  projectPath: string,
  search: Omit<SavedSearch, "id" | "createdAt" | "useCount">
): Promise<SavedSearch> {
  const savedSearch: SavedSearch = {
    id: `search_${Date.now()}`,
    createdAt: Date.now(),
    useCount: 0,
    ...search,
  }

  const searches = await loadSavedSearches(projectPath)
  searches.push(savedSearch)

  await saveSavedSearches(projectPath, searches)

  return savedSearch
}

/**
 * Load all saved searches
 */
export async function loadSavedSearches(projectPath: string): Promise<SavedSearch[]> {
  const searchesPath = `${normalizePath(projectPath)}/.cortex/saved-searches.json`

  try {
    const content = await invoke<string>("read_file", { path: searchesPath })
    return JSON.parse(content)
  } catch (error) {
    return []
  }
}

/**
 * Update a saved search
 */
export async function updateSavedSearch(
  projectPath: string,
  searchId: string,
  updates: Partial<SavedSearch>
): Promise<void> {
  const searches = await loadSavedSearches(projectPath)
  const index = searches.findIndex((s) => s.id === searchId)

  if (index === -1) {
    throw new Error(`Saved search ${searchId} not found`)
  }

  searches[index] = { ...searches[index], ...updates }

  await saveSavedSearches(projectPath, searches)
}

/**
 * Delete a saved search
 */
export async function deleteSavedSearch(
  projectPath: string,
  searchId: string
): Promise<void> {
  const searches = await loadSavedSearches(projectPath)
  const filtered = searches.filter((s) => s.id !== searchId)

  await saveSavedSearches(projectPath, filtered)
}

/**
 * Increment use count for a saved search
 */
export async function incrementSearchUseCount(
  projectPath: string,
  searchId: string
): Promise<void> {
  const searches = await loadSavedSearches(projectPath)
  const search = searches.find((s) => s.id === searchId)

  if (search) {
    search.useCount += 1
    search.lastUsed = Date.now()
    await saveSavedSearches(projectPath, searches)
  }
}

/**
 * Get most used searches
 */
export async function getMostUsedSearches(
  projectPath: string,
  limit: number = 5
): Promise<SavedSearch[]> {
  const searches = await loadSavedSearches(projectPath)

  return searches
    .sort((a, b) => b.useCount - a.useCount)
    .slice(0, limit)
}

/**
 * Get recently used searches
 */
export async function getRecentSearches(
  projectPath: string,
  limit: number = 5
): Promise<SavedSearch[]> {
  const searches = await loadSavedSearches(projectPath)

  return searches
    .filter((s) => s.lastUsed)
    .sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0))
    .slice(0, limit)
}

/**
 * Search saved searches by name or tags
 */
export async function searchSavedSearches(
  projectPath: string,
  query: string
): Promise<SavedSearch[]> {
  const searches = await loadSavedSearches(projectPath)
  const lowerQuery = query.toLowerCase()

  return searches.filter(
    (s) =>
      s.name.toLowerCase().includes(lowerQuery) ||
      s.description?.toLowerCase().includes(lowerQuery) ||
      s.tags?.some((tag) => tag.toLowerCase().includes(lowerQuery))
  )
}

/**
 * Export saved searches
 */
export async function exportSavedSearches(
  projectPath: string,
  outputPath: string
): Promise<void> {
  const searches = await loadSavedSearches(projectPath)

  await invoke("write_file", {
    path: outputPath,
    content: JSON.stringify(searches, null, 2),
  })
}

/**
 * Import saved searches
 */
export async function importSavedSearches(
  projectPath: string,
  importPath: string,
  merge: boolean = true
): Promise<void> {
  const content = await invoke<string>("read_file", { path: importPath })
  const importedSearches = JSON.parse(content) as SavedSearch[]

  if (merge) {
    const existingSearches = await loadSavedSearches(projectPath)

    // Merge, avoiding duplicates by name
    const existingNames = new Set(existingSearches.map((s) => s.name))

    for (const search of importedSearches) {
      if (!existingNames.has(search.name)) {
        existingSearches.push(search)
      }
    }

    await saveSavedSearches(projectPath, existingSearches)
  } else {
    await saveSavedSearches(projectPath, importedSearches)
  }
}

/**
 * Save searches to file
 */
async function saveSavedSearches(
  projectPath: string,
  searches: SavedSearch[]
): Promise<void> {
  const searchesPath = `${normalizePath(projectPath)}/.cortex/saved-searches.json`

  await invoke("write_file", {
    path: searchesPath,
    content: JSON.stringify(searches, null, 2),
  })
}
