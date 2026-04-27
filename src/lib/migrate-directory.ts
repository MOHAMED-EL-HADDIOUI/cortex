import { invoke } from "@/lib/safe-invoke"
import { normalizePath } from "./path-utils"

/**
 * Migrate old .llm-Cortex directory to .cortex
 * This ensures backward compatibility for existing projects
 */
export async function migrateProjectDirectory(projectPath: string): Promise<{
  migrated: boolean
  message: string
}> {
  const pp = normalizePath(projectPath)
  const oldDir = `${pp}/.llm-Cortex`
  const newDir = `${pp}/.cortex`

  try {
    // Check if old directory exists
    const oldDirExists = await invoke<boolean>("path_exists", { path: oldDir }).catch(() => false)

    if (!oldDirExists) {
      return { migrated: false, message: "No migration needed" }
    }

    // Check if new directory already exists
    const newDirExists = await invoke<boolean>("path_exists", { path: newDir }).catch(() => false)

    if (newDirExists) {
      return { migrated: false, message: ".cortex directory already exists" }
    }

    // Rename .llm-Cortex to .cortex
    await invoke("rename_directory", {
      oldPath: oldDir,
      newPath: newDir
    })

    console.log(`✅ Migrated ${oldDir} → ${newDir}`)

    return {
      migrated: true,
      message: "Successfully migrated .llm-Cortex to .cortex"
    }
  } catch (error) {
    console.error("Migration failed:", error)
    return {
      migrated: false,
      message: `Migration failed: ${error}`
    }
  }
}

/**
 * Check if a path exists (helper for migration)
 */
async function pathExists(path: string): Promise<boolean> {
  try {
    await invoke("read_file", { path })
    return true
  } catch {
    return false
  }
}
