import { invoke } from "@/lib/safe-invoke"
import { normalizePath } from "./path-utils"
import { writeFileBytes } from "@/commands/fs"
import JSZip from "jszip"

export interface BackupMetadata {
  id: string
  timestamp: number
  projectPath: string
  projectName: string
  size: number
  fileCount: number
  type: "full" | "incremental"
  description?: string
  isAutomatic: boolean
}

export interface BackupOptions {
  includeVersions?: boolean
  includeCache?: boolean
  includeClips?: boolean
  compress?: boolean
  description?: string
}

/**
 * Create a backup of the project
 */
export async function createBackup(
  projectPath: string,
  projectName: string,
  options: BackupOptions = {}
): Promise<BackupMetadata> {
  const {
    includeVersions = true,
    includeCache = false,
    includeClips = false,
    compress = true,
    description,
  } = options

  const backupId = `backup_${Date.now()}`
  const backupDir = `${normalizePath(projectPath)}/.cortex/backups/${backupId}`

  await invoke("create_directory", { path: backupDir })

  // Copy project files
  const filesToBackup = await getFilesToBackup(projectPath, {
    includeVersions,
    includeCache,
    includeClips,
  })

  let totalSize = 0
  let fileCount = 0

  for (const file of filesToBackup) {
    try {
      const content = await invoke<string>("read_file", { path: file.path })
      const relativePath = file.path.replace(normalizePath(projectPath) + "/", "")
      const backupPath = `${backupDir}/${relativePath}`

      // Create parent directories
      const parentDir = backupPath.substring(0, backupPath.lastIndexOf("/"))
      await invoke("create_directory", { path: parentDir })

      await invoke("write_file", { path: backupPath, content })

      totalSize += content.length
      fileCount++
    } catch (error) {
      console.warn("Failed to backup file %s:", file.path, error)
    }
  }

  // Create metadata
  const metadata: BackupMetadata = {
    id: backupId,
    timestamp: Date.now(),
    projectPath: normalizePath(projectPath),
    projectName,
    size: totalSize,
    fileCount,
    type: "full",
    description,
    isAutomatic: false,
  }

  // Save metadata
  const metadataPath = `${backupDir}/backup-metadata.json`
  await invoke("write_file", {
    path: metadataPath,
    content: JSON.stringify(metadata, null, 2),
  })

  // Compress if requested
  if (compress) {
    await compressBackup(backupDir)
  }

  return metadata
}

/**
 * List all backups for a project
 */
export async function listBackups(projectPath: string): Promise<BackupMetadata[]> {
  const backupsDir = `${normalizePath(projectPath)}/.cortex/backups`

  try {
    const entries = await invoke<any[]>("list_directory", { path: backupsDir })
    const backups: BackupMetadata[] = []

    for (const entry of entries) {
      if (entry.isDirectory) {
        try {
          const metadataPath = `${backupsDir}/${entry.name}/backup-metadata.json`
          const content = await invoke<string>("read_file", { path: metadataPath })
          backups.push(JSON.parse(content))
        } catch (error) {
          console.warn("Failed to read backup metadata for %s:", entry.name, error)
        }
      }
    }

    // Sort by timestamp descending
    backups.sort((a, b) => b.timestamp - a.timestamp)

    return backups
  } catch (error) {
    console.error("Failed to list backups:", error)
    return []
  }
}

/**
 * Restore a backup
 */
export async function restoreBackup(
  projectPath: string,
  backupId: string,
  options: {
    createBackupBeforeRestore?: boolean
    overwriteExisting?: boolean
  } = {}
): Promise<void> {
  const { createBackupBeforeRestore = true, overwriteExisting = true } = options

  // Create backup of current state before restoring
  if (createBackupBeforeRestore) {
    await createBackup(projectPath, "Pre-restore backup", {
      description: `Automatic backup before restoring ${backupId}`,
    })
  }

  const backupDir = `${normalizePath(projectPath)}/.cortex/backups/${backupId}`

  // Get all files in backup
  const files = await getAllFilesRecursive(backupDir)

  for (const file of files) {
    if (file.endsWith("backup-metadata.json")) continue

    try {
      const content = await invoke<string>("read_file", { path: file })
      const relativePath = file.replace(backupDir + "/", "")
      const targetPath = `${normalizePath(projectPath)}/${relativePath}`

      // Check if file exists
      if (!overwriteExisting) {
        try {
          await invoke<string>("read_file", { path: targetPath })
          continue // Skip if exists
        } catch {
          // File doesn't exist, proceed
        }
      }

      // Create parent directories
      const parentDir = targetPath.substring(0, targetPath.lastIndexOf("/"))
      await invoke("create_directory", { path: parentDir })

      await invoke("write_file", { path: targetPath, content })
    } catch (error) {
      console.warn("Failed to restore file %s:", file, error)
    }
  }
}

/**
 * Delete a backup
 */
export async function deleteBackup(projectPath: string, backupId: string): Promise<void> {
  const backupDir = `${normalizePath(projectPath)}/.cortex/backups/${backupId}`
  await invoke("delete_file", { path: backupDir })
}

/**
 * Create automatic scheduled backup
 */
export async function scheduleAutomaticBackup(
  projectPath: string,
  projectName: string,
  intervalHours: number
): Promise<void> {
  // Store schedule in project settings
  const scheduleConfig = {
    enabled: true,
    intervalHours,
    lastBackup: Date.now(),
    keepCount: 10, // Keep last 10 automatic backups
  }

  const configPath = `${normalizePath(projectPath)}/.cortex/backup-schedule.json`
  await invoke("write_file", {
    path: configPath,
    content: JSON.stringify(scheduleConfig, null, 2),
  })
}

/**
 * Check if automatic backup is due
 */
export async function checkAutomaticBackup(
  projectPath: string,
  projectName: string
): Promise<boolean> {
  try {
    const configPath = `${normalizePath(projectPath)}/.cortex/backup-schedule.json`
    const content = await invoke<string>("read_file", { path: configPath })
    const config = JSON.parse(content)

    if (!config.enabled) return false

    const timeSinceLastBackup = Date.now() - config.lastBackup
    const intervalMs = config.intervalHours * 60 * 60 * 1000

    if (timeSinceLastBackup >= intervalMs) {
      // Create automatic backup
      await createBackup(projectPath, projectName, {
        description: "Automatic scheduled backup",
      })

      // Update last backup time
      config.lastBackup = Date.now()
      await invoke("write_file", {
        path: configPath,
        content: JSON.stringify(config, null, 2),
      })

      // Prune old automatic backups
      await pruneAutomaticBackups(projectPath, config.keepCount)

      return true
    }

    return false
  } catch (error) {
    console.error("Failed to check automatic backup:", error)
    return false
  }
}

/**
 * Prune old automatic backups
 */
async function pruneAutomaticBackups(projectPath: string, keepCount: number): Promise<void> {
  const backups = await listBackups(projectPath)
  const automaticBackups = backups.filter((b) => b.isAutomatic)

  if (automaticBackups.length > keepCount) {
    const toDelete = automaticBackups.slice(keepCount)

    for (const backup of toDelete) {
      await deleteBackup(projectPath, backup.id)
    }
  }
}

/**
 * Get files to backup
 */
async function getFilesToBackup(
  projectPath: string,
  options: {
    includeVersions: boolean
    includeCache: boolean
    includeClips: boolean
  }
): Promise<Array<{ path: string; size: number }>> {
  const files: Array<{ path: string; size: number }> = []

  // Always include these
  const includeDirs = ["Cortex", "raw", "purpose.md", "schema.md"]

  // Conditionally include
  if (options.includeVersions) {
    includeDirs.push(".cortex/versions")
  }

  if (options.includeCache) {
    includeDirs.push(".cortex/ingest-cache.json")
  }

  if (options.includeClips) {
    includeDirs.push(".cortex/clips")
  }

  // Always include
  includeDirs.push(".cortex/chats")
  includeDirs.push(".cortex/review.json")
  includeDirs.push(".cortex/usage.json")

  for (const dir of includeDirs) {
    const fullPath = `${normalizePath(projectPath)}/${dir}`

    try {
      const stat = await invoke<any>("read_file", { path: fullPath })
      files.push({ path: fullPath, size: stat.length })
    } catch {
      // Try as directory
      try {
        const dirFiles = await getAllFilesRecursive(fullPath)
        for (const file of dirFiles) {
          const content = await invoke<string>("read_file", { path: file })
          files.push({ path: file, size: content.length })
        }
      } catch (error) {
        console.warn("Failed to backup %s:", dir, error)
      }
    }
  }

  return files
}

/**
 * Get all files recursively
 */
async function getAllFilesRecursive(dir: string): Promise<string[]> {
  const files: string[] = []

  try {
    const entries = await invoke<any[]>("list_directory", { path: dir })

    for (const entry of entries) {
      const fullPath = `${dir}/${entry.name}`

      if (entry.isDirectory) {
        const subFiles = await getAllFilesRecursive(fullPath)
        files.push(...subFiles)
      } else {
        files.push(fullPath)
      }
    }
  } catch (error) {
    console.warn("Failed to list directory %s:", dir, error)
  }

  return files
}

/**
 * Compress backup using jszip
 */
async function compressBackup(backupDir: string): Promise<void> {
  const zip = new JSZip()
  const files = await getAllFilesRecursive(backupDir)

  for (const file of files) {
    if (file.endsWith(".zip")) continue
    
    try {
      const bytes = await invoke<number[]>("read_file_bytes", { path: file })
      const relativePath = file.replace(backupDir + "/", "")
      zip.file(relativePath, new Uint8Array(bytes))
    } catch (err) {
      console.warn("Failed to add %s to zip:", file, err)
    }
  }

  const zipContent = await zip.generateAsync({ type: "uint8array" })
  const zipPath = `${backupDir}.zip`
  await writeFileBytes(zipPath, zipContent)
  
  // Optionally we could delete the uncompressed directory here:
  // await invoke("delete_file", { path: backupDir })
}

/**
 * Export backup to external location
 */
export async function exportBackup(
  projectPath: string,
  backupId: string,
  exportPath: string
): Promise<void> {
  const backupDir = `${normalizePath(projectPath)}/.cortex/backups/${backupId}`
  await invoke("copy_file", { source: backupDir, destination: exportPath })
}

/**
 * Import backup from external location
 */
export async function importBackup(
  projectPath: string,
  importPath: string
): Promise<BackupMetadata> {
  const backupId = `imported_${Date.now()}`
  const backupDir = `${normalizePath(projectPath)}/.cortex/backups/${backupId}`

  await invoke("copy_file", { source: importPath, destination: backupDir })

  // Read metadata
  const metadataPath = `${backupDir}/backup-metadata.json`
  const content = await invoke<string>("read_file", { path: metadataPath })
  return JSON.parse(content)
}
