import { invoke } from "@/lib/safe-invoke"

export interface CortexPage {
  id: number
  path: string
  title: string
  type: string
  content: string
  contentHash: string
  sources?: string[]
  tags?: string[]
  createdAt: number
  updatedAt: number
  wordCount: number
  tokenCount: number
}

export interface CortexLink {
  id: number
  sourcePageId: number
  targetPageId: number
  linkText?: string
  context?: string
}

export interface UsageRecord {
  id: number
  operation: string
  provider: string
  model: string
  inputTokens: number
  outputTokens: number
  costUsd: number
  filePath?: string
  timestamp: number
}

export interface GraphStats {
  totalPages: number
  totalLinks: number
  pagesByType: Array<[string, number]>
}

export interface SearchFilters {
  pageType?: string
  dateStart?: number
  dateEnd?: number
  limit?: number
}

/**
 * Initialize database for a project
 */
export async function initProjectDatabase(projectPath: string): Promise<void> {
  return invoke("db_init_project_database", { projectPath })
}

/**
 * Search Cortex pages using full-text search
 */
export async function searchCortex(query: string, limit = 50): Promise<CortexPage[]> {
  return invoke("db_search_cortex", { query, limit })
}

/**
 * Get all Cortex pages
 */
export async function getAllPages(): Promise<CortexPage[]> {
  return invoke("db_get_all_pages")
}

/**
 * Get Cortex pages by type
 */
export async function getPagesByType(pageType: string): Promise<CortexPage[]> {
  return invoke("db_get_pages_by_type", { pageType })
}

/**
 * Get a Cortex page by path
 */
export async function getPageByPath(path: string): Promise<CortexPage | null> {
  return invoke("db_get_page_by_path", { path })
}

/**
 * Sync a Cortex page from file to database
 */
export async function syncPage(
  path: string,
  title: string,
  pageType: string,
  content: string,
  sources?: string[],
  tags?: string[]
): Promise<boolean> {
  return invoke("db_sync_page", {
    path,
    title,
    pageType,
    content,
    sources,
    tags,
  })
}

/**
 * Sync Cortex links for a page
 */
export async function syncLinks(pagePath: string, content: string): Promise<void> {
  return invoke("db_sync_links", { pagePath, content })
}

/**
 * Get all Cortex links (for graph building)
 */
export async function getAllLinks(): Promise<CortexLink[]> {
  return invoke("db_get_all_links")
}

/**
 * Get links for a specific page
 */
export async function getPageLinks(pageId: number): Promise<CortexLink[]> {
  return invoke("db_get_page_links", { pageId })
}

/**
 * Delete a Cortex page
 */
export async function deletePage(path: string): Promise<void> {
  return invoke("db_delete_page", { path })
}

/**
 * Record token usage
 */
export async function recordUsage(
  operation: string,
  provider: string,
  model: string,
  inputTokens: number,
  outputTokens: number,
  costUsd: number,
  filePath?: string
): Promise<void> {
  return invoke("db_record_usage", {
    operation,
    provider,
    model,
    inputTokens,
    outputTokens,
    costUsd,
    filePath,
  })
}

/**
 * Get usage statistics for a time range
 */
export async function getUsageStats(
  startTime: number,
  endTime: number
): Promise<UsageRecord[]> {
  return invoke("db_get_usage_stats", { startTime, endTime })
}

/**
 * Get total cost for a time range
 */
export async function getTotalCost(startTime: number, endTime: number): Promise<number> {
  return invoke("db_get_total_cost", { startTime, endTime })
}

/**
 * Get graph statistics
 */
export async function getGraphStats(): Promise<GraphStats> {
  return invoke("db_get_graph_stats")
}

/**
 * Advanced search with filters
 */
export async function advancedSearch(
  query: string,
  filters: SearchFilters = {}
): Promise<CortexPage[]> {
  return invoke("db_advanced_search", {
    query,
    pageType: filters.pageType,
    dateStart: filters.dateStart,
    dateEnd: filters.dateEnd,
    limit: filters.limit,
  })
}

/**
 * Batch sync multiple pages (for initial sync or bulk updates)
 */
export async function batchSyncPages(
  pages: Array<{
    path: string
    title: string
    pageType: string
    content: string
    sources?: string[]
    tags?: string[]
  }>
): Promise<number> {
  const pagesData = pages.map((p) => [
    p.path,
    p.title,
    p.pageType,
    p.content,
    p.sources,
    p.tags,
  ])
  return invoke("db_batch_sync_pages", { pages: pagesData })
}
