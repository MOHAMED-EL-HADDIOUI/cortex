import { invoke } from "@/lib/safe-invoke"
import { useCortexStore } from "@/stores/cortex-store"
import { encryptData, decryptData } from "@/lib/encryption"
import type { FileNode, CortexProject } from "@/types/cortex"

export async function readFile(path: string): Promise<string> {
  const content = await invoke<string>("read_file", { path })
  
  // Vault encryption logic based on filename prefix
  const filename = path.split(/[/\\]/).pop() || ""
  if (filename.startsWith("vault:") || filename.startsWith("vault_")) {
    try {
      // The Rust backend returns a string. But wait, vault_decrypt takes Vec<u8>.
      // Actually, since read_file returns UTF-8 string, if it's binary ciphertext, it might fail.
      // We should use read_file_bytes for encrypted files. Let's do that!
      const bytes = await invoke<number[]>("read_file_bytes", { path })
      return await invoke<string>("vault_decrypt", { payload: bytes })
    } catch (e) {
      console.warn("Failed to decrypt vault file:", path, e)
      return content
    }
  }
  return content
}

export async function readFileBytes(path: string): Promise<Uint8Array> {
  const bytes = await invoke<number[]>("read_file_bytes", { path })
  return new Uint8Array(bytes)
}

export async function writeFile(path: string, content: string): Promise<void> {
  const filename = path.split(/[/\\]/).pop() || ""
  if (filename.startsWith("vault:") || filename.startsWith("vault_")) {
    const encryptedBytes = await invoke<number[]>("vault_encrypt", { content })
    return invoke<void>("write_file_bytes", { path, content: encryptedBytes })
  }
  
  return invoke<void>("write_file", { path, content })
}

export async function writeFileBytes(path: string, content: Uint8Array): Promise<void> {
  return invoke<void>("write_file_bytes", { path, content: Array.from(content) })
}

export async function appendToFile(
  path: string,
  content: string
): Promise<void> {
  return invoke<void>("append_to_file", { path, content })
}

export async function listDirectory(path: string): Promise<FileNode[]> {
  return invoke<FileNode[]>("list_directory", { path })
}

export async function copyFile(
  source: string,
  destination: string
): Promise<void> {
  return invoke("copy_file", { source, destination })
}

export async function preprocessFile(path: string): Promise<string> {
  return invoke<string>("preprocess_file", { path })
}

export async function deleteFile(path: string): Promise<void> {
  return invoke("delete_file", { path })
}

export async function findRelatedCortexPages(
  projectPath: string,
  sourceName: string
): Promise<string[]> {
  return invoke<string[]>("find_related_cortex_pages", { projectPath, sourceName })
}

export async function createDirectory(path: string): Promise<void> {
  return invoke<void>("create_directory", { path })
}

export async function createProject(
  name: string,
  path: string,
): Promise<CortexProject> {
  return invoke<CortexProject>("create_project", { name, path })
}

export async function openProject(path: string): Promise<CortexProject> {
  return invoke<CortexProject>("open_project", { path })
}
