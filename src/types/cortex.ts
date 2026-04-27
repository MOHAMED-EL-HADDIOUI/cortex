export interface CortexProject {
  name: string
  path: string
}

export interface FileNode {
  name: string
  path: string
  is_dir: boolean
  children?: FileNode[]
}

export interface CortexPage {
  path: string
  content: string
  frontmatter: Record<string, unknown>
}
