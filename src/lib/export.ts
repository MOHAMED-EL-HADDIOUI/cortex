import { invoke } from "@/lib/safe-invoke"
import { normalizePath } from "./path-utils"
import { readFile, listDirectory } from "@/commands/fs"
import { writeFileBytes } from "@/commands/fs"
import html2pdf from "html2pdf.js"

export type ExportFormat = "pdf" | "html" | "markdown" | "json" | "obsidian"

export interface ExportOptions {
  format: ExportFormat
  includeAssets?: boolean
  includeMetadata?: boolean
  includeGraph?: boolean
  includeIndex?: boolean
  template?: string
  outputPath: string
}

/**
 * Export Cortex to various formats
 */
export async function exportCortex(
  projectPath: string,
  options: ExportOptions
): Promise<void> {
  const { format, outputPath } = options

  switch (format) {
    case "markdown":
      await exportMarkdown(projectPath, options)
      break
    case "html":
      await exportHTML(projectPath, options)
      break
    case "json":
      await exportJSON(projectPath, options)
      break
    case "pdf":
      await exportPDF(projectPath, options)
      break
    case "obsidian":
      await exportObsidian(projectPath, options)
      break
    default:
      throw new Error(`Unsupported export format: ${format}`)
  }
}

/**
 * Export as Markdown archive
 */
async function exportMarkdown(
  projectPath: string,
  options: ExportOptions
): Promise<void> {
  const CortexDir = `${normalizePath(projectPath)}/cortex`
  const files = await getAllMarkdownFiles(CortexDir)

  const archive: Record<string, string> = {}

  for (const file of files) {
    const content = await readFile(file)
    const relativePath = file.replace(normalizePath(projectPath) + "/", "")
    archive[relativePath] = content
  }

  // Include metadata if requested
  if (options.includeMetadata) {
    const purpose = await readFile(`${normalizePath(projectPath)}/purpose.md`)
    const schema = await readFile(`${normalizePath(projectPath)}/schema.md`)
    archive["purpose.md"] = purpose
    archive["schema.md"] = schema
  }

  // Write as JSON containing all markdown files
  await invoke("write_file", {
    path: options.outputPath,
    content: JSON.stringify(archive, null, 2),
  })
}

/**
 * Export as HTML
 */
async function exportHTML(
  projectPath: string,
  options: ExportOptions
): Promise<void> {
  const CortexDir = `${normalizePath(projectPath)}/cortex`
  const files = await getAllMarkdownFiles(CortexDir)

  let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Cortex Export</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 800px; margin: 0 auto; padding: 2rem; }
    h1 { color: #1a1a1a; border-bottom: 2px solid #e5e5e5; padding-bottom: 0.5rem; }
    h2 { color: #333; margin-top: 2rem; }
    pre { background: #f5f5f5; padding: 1rem; border-radius: 4px; overflow-x: auto; }
    code { background: #f5f5f5; padding: 0.2rem 0.4rem; border-radius: 3px; }
    a { color: #0066cc; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .page { margin-bottom: 3rem; border-bottom: 1px solid #e5e5e5; padding-bottom: 2rem; }
    .metadata { color: #666; font-size: 0.9rem; margin-bottom: 1rem; }
  </style>
</head>
<body>
  <h1>Cortex Export</h1>
  <nav>
    <h2>Table of Contents</h2>
    <ul>
`

  // Generate table of contents
  for (const file of files) {
    const title = file.split("/").pop()?.replace(".md", "") || ""
    const anchor = title.toLowerCase().replace(/\s+/g, "-")
    html += `      <li><a href="#${anchor}">${title}</a></li>\n`
  }

  html += `    </ul>
  </nav>
  <main>
`

  // Convert each markdown file to HTML
  for (const file of files) {
    const content = await readFile(file)
    const { frontmatter, body } = parseFrontmatter(content)
    const title = frontmatter.title || file.split("/").pop()?.replace(".md", "") || ""
    const anchor = title.toLowerCase().replace(/\s+/g, "-")

    html += `    <article class="page" id="${anchor}">
      <h2>${title}</h2>
`

    if (options.includeMetadata && frontmatter) {
      html += `      <div class="metadata">
        ${frontmatter.type ? `<span>Type: ${frontmatter.type}</span> | ` : ""}
        ${frontmatter.date ? `<span>Date: ${frontmatter.date}</span>` : ""}
      </div>
`
    }

    // Simple markdown to HTML conversion (basic)
    const htmlContent = markdownToHTML(body)
    html += `      ${htmlContent}
    </article>
`
  }

  html += `  </main>
</body>
</html>`

  await invoke("write_file", {
    path: options.outputPath,
    content: html,
  })
}

/**
 * Export as JSON
 */
async function exportJSON(
  projectPath: string,
  options: ExportOptions
): Promise<void> {
  const CortexDir = `${normalizePath(projectPath)}/cortex`
  const files = await getAllMarkdownFiles(CortexDir)

  const pages = []

  for (const file of files) {
    const content = await readFile(file)
    const { frontmatter, body } = parseFrontmatter(content)

    pages.push({
      path: file.replace(normalizePath(projectPath) + "/", ""),
      title: frontmatter.title || "",
      type: frontmatter.type || "",
      content: body,
      metadata: frontmatter,
    })
  }

  const exportData = {
    version: "1.0",
    exportDate: new Date().toISOString(),
    projectPath: normalizePath(projectPath),
    pages,
  }

  if (options.includeMetadata) {
    const purpose = await readFile(`${normalizePath(projectPath)}/purpose.md`)
    const schema = await readFile(`${normalizePath(projectPath)}/schema.md`)
    exportData["purpose"] = purpose
    exportData["schema"] = schema
  }

  await invoke("write_file", {
    path: options.outputPath,
    content: JSON.stringify(exportData, null, 2),
  })
}

/**
 * Export as PDF using html2pdf.js
 */
async function exportPDF(
  projectPath: string,
  options: ExportOptions
): Promise<void> {
  // First get the HTML string
  const CortexDir = `${normalizePath(projectPath)}/cortex`
  const files = await getAllMarkdownFiles(CortexDir)

  let htmlContent = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 800px; margin: 0 auto; padding: 2rem;">
      <h1 style="color: #1a1a1a; border-bottom: 2px solid #e5e5e5; padding-bottom: 0.5rem;">Cortex Export</h1>
  `

  for (const file of files) {
    const content = await readFile(file)
    const { frontmatter, body } = parseFrontmatter(content)
    const title = frontmatter.title || file.split("/").pop()?.replace(".md", "") || ""
    
    htmlContent += `
      <div style="margin-bottom: 3rem; border-bottom: 1px solid #e5e5e5; padding-bottom: 2rem; page-break-inside: avoid;">
        <h2 style="color: #333; margin-top: 2rem;">${title}</h2>
    `

    if (options.includeMetadata && frontmatter) {
      htmlContent += `
        <div style="color: #666; font-size: 0.9rem; margin-bottom: 1rem;">
          ${frontmatter.type ? `<span>Type: ${frontmatter.type}</span> | ` : ""}
          ${frontmatter.date ? `<span>Date: ${frontmatter.date}</span>` : ""}
        </div>
      `
    }

    htmlContent += `
        ${markdownToHTML(body)}
      </div>
    `
  }
  
  htmlContent += `</div>`

  const worker = html2pdf().from(htmlContent).set({
    margin: 10,
    filename: 'export.pdf',
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2 },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  })

  const pdfArrayBuffer = await worker.output('arraybuffer')
  await writeFileBytes(options.outputPath, new Uint8Array(pdfArrayBuffer))
}

/**
 * Export as Obsidian vault
 */
async function exportObsidian(
  projectPath: string,
  options: ExportOptions
): Promise<void> {
  const outputDir = options.outputPath

  // Create output directory structure
  await invoke("create_directory", { path: outputDir })
  await invoke("create_directory", { path: `${outputDir}/cortex` })

  // Copy all Cortex files
  const CortexDir = `${normalizePath(projectPath)}/cortex`
  const files = await getAllMarkdownFiles(CortexDir)

  for (const file of files) {
    const content = await readFile(file)
    const relativePath = file.replace(CortexDir + "/", "")
    const outputPath = `${outputDir}/cortex/${relativePath}`

    // Create parent directories
    const parentDir = outputPath.substring(0, outputPath.lastIndexOf("/"))
    await invoke("create_directory", { path: parentDir })

    await invoke("write_file", { path: outputPath, content })
  }

  // Copy assets if requested
  if (options.includeAssets) {
    const assetsDir = `${normalizePath(projectPath)}/raw/assets`
    try {
      await invoke("copy_file", {
        source: assetsDir,
        destination: `${outputDir}/assets`,
      })
    } catch (error) {
      console.warn("No assets to copy:", error)
    }
  }

  // Create .obsidian config
  const obsidianConfig = {
    "app.json": {
      useMarkdownLinks: false,
      newLinkFormat: "shortest",
      attachmentFolderPath: "assets",
      showFrontmatter: true,
    },
    "appearance.json": {
      baseFontSize: 16,
      theme: "obsidian",
    },
  }

  await invoke("create_directory", { path: `${outputDir}/.obsidian` })

  for (const [filename, config] of Object.entries(obsidianConfig)) {
    await invoke("write_file", {
      path: `${outputDir}/.obsidian/${filename}`,
      content: JSON.stringify(config, null, 2),
    })
  }
}

/**
 * Get all markdown files recursively
 */
async function getAllMarkdownFiles(dir: string): Promise<string[]> {
  const files: string[] = []

  try {
    const entries = await listDirectory(dir)

    for (const entry of entries) {
      const fullPath = `${dir}/${entry.name}`

      if (entry.isDirectory) {
        const subFiles = await getAllMarkdownFiles(fullPath)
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
 * Simple YAML parser
 */
function parseYaml(yaml: string): any {
  const result: any = {}
  const lines = yaml.split("\n")

  for (const line of lines) {
    const match = line.match(/^(\w+):\s*(.*)$/)
    if (match) {
      const [, key, value] = match
      result[key] = value.startsWith("[") ? JSON.parse(value) : value
    }
  }

  return result
}

/**
 * Simple markdown to HTML converter
 */
function markdownToHTML(markdown: string): string {
  let html = markdown

  // Headers
  html = html.replace(/^### (.*$)/gim, "<h3>$1</h3>")
  html = html.replace(/^## (.*$)/gim, "<h2>$1</h2>")
  html = html.replace(/^# (.*$)/gim, "<h1>$1</h1>")

  // Bold
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")

  // Italic
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>")

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')

  // CortexLinks
  html = html.replace(/\[\[([^\]]+)\]\]/g, '<a href="#$1">$1</a>')

  // Code blocks
  html = html.replace(/```([\s\S]*?)```/g, "<pre><code>$1</code></pre>")

  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>")

  // Paragraphs
  html = html.replace(/\n\n/g, "</p><p>")
  html = `<p>${html}</p>`

  return html
}
