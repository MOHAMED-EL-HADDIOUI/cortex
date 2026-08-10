import { invoke } from "@/lib/safe-invoke"
import * as dbClient from "./db-client"
import { normalizePath } from "./path-utils"

/**
 * Parse frontmatter from markdown content
 */
function parseFrontmatter(content: string): {
  frontmatter: Record<string, any>
  body: string
} {
  const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/
  const match = content.match(frontmatterRegex)

  if (!match) {
    return { frontmatter: {}, body: content }
  }

  const frontmatterText = match[1]
  const body = match[2]

  // Simple YAML parser for frontmatter
  const frontmatter: Record<string, any> = {}
  const lines = frontmatterText.split("\n")

  for (const line of lines) {
    const colonIndex = line.indexOf(":")
    if (colonIndex === -1) continue

    const key = line.substring(0, colonIndex).trim()
    let rawValue = line.substring(colonIndex + 1).trim()
    let finalValue: any = rawValue

    // Handle arrays (simple case: [item1, item2])
    if (rawValue.startsWith("[") && rawValue.endsWith("]")) {
      finalValue = rawValue
        .slice(1, -1)
        .split(",")
        .map((v) => v.trim().replace(/^["']|["']$/g, ""))
    }

    frontmatter[key] = finalValue
  }

  return { frontmatter, body }
}

/**
 * Sync a single Cortex page to the database
 */
export async function syncCortexPageToDb(
  projectPath: string,
  relativePath: string
): Promise<boolean> {
  try {
    const fullPath = normalizePath(`${projectPath}/${relativePath}`)
    const content = await invoke<string>("read_file", { path: fullPath })

    const { frontmatter, body } = parseFrontmatter(content)

    const title = frontmatter.title || relativePath.split("/").pop()?.replace(".md", "") || "Untitled"
    const pageType = frontmatter.type || "unknown"
    const sources = Array.isArray(frontmatter.sources) ? frontmatter.sources : []
    const tags = Array.isArray(frontmatter.tags) ? frontmatter.tags : []

    // Sync page to database
    const updated = await dbClient.syncPage(
      relativePath,
      title,
      pageType,
      content,
      sources.length > 0 ? sources : undefined,
      tags.length > 0 ? tags : undefined
    )

    // Sync links if page was updated
    if (updated) {
      await dbClient.syncLinks(relativePath, body)
    }

    return updated
  } catch (error) {
    console.error("Failed to sync page %s:", relativePath, error)
    return false
  }
}

/**
 * Sync all Cortex pages in a directory to the database
 */
export async function syncCortexDirectoryToDb(
  projectPath: string,
  CortexPath = "Cortex"
): Promise<{ synced: number; total: number }> {
  try {
    const fullCortexPath = normalizePath(`${projectPath}/${CortexPath}`)

    // Get all markdown files recursively
    const files = await invoke<any[]>("list_directory", { path: fullCortexPath })
    const markdownFiles = collectMarkdownFiles(files, CortexPath)

    let synced = 0
    for (const relativePath of markdownFiles) {
      const updated = await syncCortexPageToDb(projectPath, relativePath)
      if (updated) synced++
    }

    return { synced, total: markdownFiles.length }
  } catch (error) {
    console.error("Failed to sync Cortex directory:", error)
    return { synced: 0, total: 0 }
  }
}

/**
 * Recursively collect all markdown files from directory tree
 */
function collectMarkdownFiles(nodes: any[], basePath: string): string[] {
  const files: string[] = []

  for (const node of nodes) {
    if (!node.is_dir && node.name.endsWith(".md")) {
      files.push(normalizePath(`${basePath}/${node.name}`))
    } else if (node.is_dir && node.children) {
      const subFiles = collectMarkdownFiles(
        node.children,
        `${basePath}/${node.name}`
      )
      files.push(...subFiles)
    }
  }

  return files
}

/**
 * Initialize database for a project and perform initial sync
 */
export async function initializeProjectDatabase(
  projectPath: string
): Promise<{ synced: number; total: number }> {
  try {
    // Initialize database
    await dbClient.initProjectDatabase(projectPath)

    // Perform initial sync
    const result = await syncCortexDirectoryToDb(projectPath)

    console.log(
      `Database initialized: ${result.synced}/${result.total} pages synced`
    )

    return result
  } catch (error) {
    console.error("Failed to initialize project database:", error)
    throw error
  }
}

/**
 * Sync a page after ingest operation
 */
export async function syncPageAfterIngest(
  projectPath: string,
  pagePaths: string[]
): Promise<void> {
  for (const pagePath of pagePaths) {
    await syncCortexPageToDb(projectPath, pagePath)
  }
}

/**
 * Delete a page from the database
 */
export async function deletePageFromDb(relativePath: string): Promise<void> {
  try {
    await dbClient.deletePage(relativePath)
  } catch (error) {
    console.error("Failed to delete page %s from database:", relativePath, error)
  }
}

/**
 * Watch for file changes and sync to database
 * Note: This is a simplified version. For production, consider using a proper file watcher
 */
export class DatabaseSyncWatcher {
  private projectPath: string
  private syncInterval: number
  private intervalId?: number

  constructor(projectPath: string, syncIntervalMs = 5000) {
    this.projectPath = projectPath
    this.syncInterval = syncIntervalMs
  }

  start() {
    if (this.intervalId) return

    this.intervalId = window.setInterval(() => {
      this.checkAndSync()
    }, this.syncInterval)
  }

  stop() {
    if (this.intervalId) {
      window.clearInterval(this.intervalId)
      this.intervalId = undefined
    }
  }

  private async checkAndSync() {
    try {
      // This is a simple polling approach
      // In production, you might want to use a proper file watcher
      await syncCortexDirectoryToDb(this.projectPath)
    } catch (error) {
      console.error("Sync watcher error:", error)
    }
  }
}
