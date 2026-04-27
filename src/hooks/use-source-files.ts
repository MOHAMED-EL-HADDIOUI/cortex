import { useEffect } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { listDirectory } from "@/commands/fs"
import type { FileNode } from "@/types/cortex"
import { normalizePath } from "@/lib/path-utils"

// Module-level cache of source file names
export let cachedSourceFiles: string[] = []

export function useSourceFiles() {
  const project = useCortexStore((s) => s.project)

  useEffect(() => {
    if (!project) return
    const pp = normalizePath(project.path)
    listDirectory(`${pp}/raw/sources`)
      .then((tree) => {
        cachedSourceFiles = flattenNames(tree)
      })
      .catch(() => {
        cachedSourceFiles = []
      })
  }, [project])

  return cachedSourceFiles
}

export function flattenNames(nodes: FileNode[]): string[] {
  const names: string[] = []
  for (const node of nodes) {
    if (node.is_dir && node.children) {
      names.push(...flattenNames(node.children))
    } else if (!node.is_dir) {
      names.push(node.name)
    }
  }
  return names
}
