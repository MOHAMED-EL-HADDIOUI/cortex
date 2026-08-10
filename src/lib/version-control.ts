import { invoke } from "@/lib/safe-invoke"
import { normalizePath } from "./path-utils"
import crypto from "crypto"

export interface FileVersion {
  id: string
  filePath: string
  content: string
  contentHash: string
  timestamp: number
  author?: string
  message?: string
  size: number
}

export interface VersionDiff {
  additions: number
  deletions: number
  changes: Array<{
    type: "add" | "delete" | "modify"
    lineNumber: number
    content: string
  }>
}

/**
 * Create a version snapshot of a file
 */
export async function createVersion(
  projectPath: string,
  filePath: string,
  message?: string,
  author?: string
): Promise<FileVersion> {
  const normalizedPath = normalizePath(filePath)
  const content = await invoke<string>("read_file", { path: normalizedPath })

  const contentHash = crypto
    .createHash("sha256")
    .update(content)
    .digest("hex")

  const version: FileVersion = {
    id: `v_${Date.now()}_${contentHash.slice(0, 8)}`,
    filePath: normalizedPath,
    content,
    contentHash,
    timestamp: Date.now(),
    author,
    message,
    size: content.length,
  }

  // Store version in .cortex/versions/{file-hash}/{version-id}.json
  const versionDir = `${normalizePath(projectPath)}/.cortex/versions/${contentHash.slice(0, 8)}`
  await invoke("create_directory", { path: versionDir })

  const versionPath = `${versionDir}/${version.id}.json`
  await invoke("write_file", {
    path: versionPath,
    content: JSON.stringify(version, null, 2),
  })

  // Update version index
  await updateVersionIndex(projectPath, normalizedPath, version)

  return version
}

/**
 * Get all versions of a file
 */
export async function getFileVersions(
  projectPath: string,
  filePath: string
): Promise<FileVersion[]> {
  const normalizedPath = normalizePath(filePath)
  const indexPath = `${normalizePath(projectPath)}/.cortex/versions/index.json`

  try {
    const indexContent = await invoke<string>("read_file", { path: indexPath })
    const index = JSON.parse(indexContent) as Record<string, string[]>

    const versionIds = index[normalizedPath] || []
    const versions: FileVersion[] = []

    for (const versionId of versionIds) {
      try {
        const hash = versionId.split("_")[2]
        const versionPath = `${normalizePath(projectPath)}/.cortex/versions/${hash}/${versionId}.json`
        const versionContent = await invoke<string>("read_file", { path: versionPath })
        versions.push(JSON.parse(versionContent))
      } catch (error) {
        console.warn("Failed to load version %s:", versionId, error)
      }
    }

    // Sort by timestamp descending
    versions.sort((a, b) => b.timestamp - a.timestamp)

    return versions
  } catch (error) {
    console.error("Failed to get file versions:", error)
    return []
  }
}

/**
 * Restore a file to a specific version
 */
export async function restoreVersion(
  projectPath: string,
  filePath: string,
  versionId: string
): Promise<void> {
  const versions = await getFileVersions(projectPath, filePath)
  const version = versions.find((v) => v.id === versionId)

  if (!version) {
    throw new Error(`Version ${versionId} not found`)
  }

  // Create a backup of current version before restoring
  await createVersion(projectPath, filePath, "Auto-backup before restore")

  // Restore the content
  await invoke("write_file", {
    path: normalizePath(filePath),
    content: version.content,
  })
}

/**
 * Compare two versions and generate diff
 */
export function diffVersions(oldVersion: FileVersion, newVersion: FileVersion): VersionDiff {
  const oldLines = oldVersion.content.split("\n")
  const newLines = newVersion.content.split("\n")

  const changes: VersionDiff["changes"] = []
  let additions = 0
  let deletions = 0

  // Simple line-by-line diff (can be enhanced with proper diff algorithm)
  const maxLines = Math.max(oldLines.length, newLines.length)

  for (let i = 0; i < maxLines; i++) {
    const oldLine = oldLines[i]
    const newLine = newLines[i]

    if (oldLine === undefined && newLine !== undefined) {
      changes.push({ type: "add", lineNumber: i + 1, content: newLine })
      additions++
    } else if (oldLine !== undefined && newLine === undefined) {
      changes.push({ type: "delete", lineNumber: i + 1, content: oldLine })
      deletions++
    } else if (oldLine !== newLine) {
      changes.push({ type: "modify", lineNumber: i + 1, content: newLine })
      additions++
      deletions++
    }
  }

  return { additions, deletions, changes }
}

/**
 * Update version index
 */
async function updateVersionIndex(
  projectPath: string,
  filePath: string,
  version: FileVersion
): Promise<void> {
  const indexPath = `${normalizePath(projectPath)}/.cortex/versions/index.json`

  let index: Record<string, string[]> = {}

  try {
    const content = await invoke<string>("read_file", { path: indexPath })
    index = JSON.parse(content)
  } catch (error) {
    // Index doesn't exist yet, create new
  }

  if (!index[filePath]) {
    index[filePath] = []
  }

  index[filePath].unshift(version.id)

  // Keep only last 50 versions per file
  if (index[filePath].length > 50) {
    index[filePath] = index[filePath].slice(0, 50)
  }

  await invoke("write_file", {
    path: indexPath,
    content: JSON.stringify(index, null, 2),
  })
}

/**
 * Delete old versions (keep only last N versions per file)
 */
export async function pruneOldVersions(
  projectPath: string,
  keepCount: number = 10
): Promise<number> {
  const indexPath = `${normalizePath(projectPath)}/.cortex/versions/index.json`

  try {
    const content = await invoke<string>("read_file", { path: indexPath })
    const index = JSON.parse(content) as Record<string, string[]>

    let prunedCount = 0

    for (const [filePath, versionIds] of Object.entries(index)) {
      if (versionIds.length > keepCount) {
        const toDelete = versionIds.slice(keepCount)

        for (const versionId of toDelete) {
          try {
            const hash = versionId.split("_")[2]
            const versionPath = `${normalizePath(projectPath)}/.cortex/versions/${hash}/${versionId}.json`
            await invoke("delete_file", { path: versionPath })
            prunedCount++
          } catch (error) {
            console.warn("Failed to delete version %s:", versionId, error)
          }
        }

        index[filePath] = versionIds.slice(0, keepCount)
      }
    }

    // Update index
    await invoke("write_file", {
      path: indexPath,
      content: JSON.stringify(index, null, 2),
    })

    return prunedCount
  } catch (error) {
    console.error("Failed to prune old versions:", error)
    return 0
  }
}

/**
 * Get version statistics
 */
export async function getVersionStats(projectPath: string): Promise<{
  totalVersions: number
  totalSize: number
  fileCount: number
  oldestVersion: number
  newestVersion: number
}> {
  const indexPath = `${normalizePath(projectPath)}/.cortex/versions/index.json`

  try {
    const content = await invoke<string>("read_file", { path: indexPath })
    const index = JSON.parse(content) as Record<string, string[]>

    let totalVersions = 0
    let totalSize = 0
    let oldestVersion = Date.now()
    let newestVersion = 0

    for (const versionIds of Object.values(index)) {
      totalVersions += versionIds.length

      for (const versionId of versionIds) {
        try {
          const hash = versionId.split("_")[2]
          const versionPath = `${normalizePath(projectPath)}/.cortex/versions/${hash}/${versionId}.json`
          const versionContent = await invoke<string>("read_file", { path: versionPath })
          const version = JSON.parse(versionContent) as FileVersion

          totalSize += version.size
          oldestVersion = Math.min(oldestVersion, version.timestamp)
          newestVersion = Math.max(newestVersion, version.timestamp)
        } catch (error) {
          // Skip corrupted versions
        }
      }
    }

    return {
      totalVersions,
      totalSize,
      fileCount: Object.keys(index).length,
      oldestVersion,
      newestVersion,
    }
  } catch (error) {
    return {
      totalVersions: 0,
      totalSize: 0,
      fileCount: 0,
      oldestVersion: 0,
      newestVersion: 0,
    }
  }
}
