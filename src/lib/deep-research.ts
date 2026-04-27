import { webSearch } from "./web-search"
import { streamChat } from "./llm-client"
import { autoIngest } from "./ingest"
import { writeFile, readFile, listDirectory } from "@/commands/fs"
import { useCortexStore, type LlmConfig, type SearchApiConfig } from "@/stores/cortex-store"
import { useResearchStore } from "@/stores/research-store"
import { normalizePath } from "@/lib/path-utils"

let processing = false

/**
 * Queue a deep research task. Automatically starts processing if under concurrency limit.
 */
export function queueResearch(
  projectPath: string,
  topic: string,
  llmConfig: LlmConfig,
  searchConfig: SearchApiConfig,
  searchQueries?: string[],
): string {
  const store = useResearchStore.getState()
  const taskId = store.addTask(topic)
  // Store search queries on the task
  if (searchQueries && searchQueries.length > 0) {
    store.updateTask(taskId, { searchQueries })
  }
  // Ensure panel is open
  store.setPanelOpen(true)
  // Start processing on next tick to ensure React has rendered the panel
  setTimeout(() => {
    processQueue(projectPath, llmConfig, searchConfig)
  }, 50)
  return taskId
}

/**
 * Process queued tasks up to maxConcurrent limit.
 */
function processQueue(
  projectPath: string,
  llmConfig: LlmConfig,
  searchConfig: SearchApiConfig,
) {
  const store = useResearchStore.getState()
  const running = store.getRunningCount()
  const available = store.maxConcurrent - running

  for (let i = 0; i < available; i++) {
    const next = useResearchStore.getState().getNextQueued()
    if (!next) break
    executeResearch(projectPath, next.id, next.topic, llmConfig, searchConfig)
  }
}

async function executeResearch(
  projectPath: string,
  taskId: string,
  topic: string,
  llmConfig: LlmConfig,
  searchConfig: SearchApiConfig,
) {
  const pp = normalizePath(projectPath)
  const store = useResearchStore.getState()

  try {
    // Step 1: Web search — use multiple queries if available, merge and deduplicate
    store.updateTask(taskId, { status: "searching" })

    const task = useResearchStore.getState().tasks.find((t) => t.id === taskId)
    const queries = task?.searchQueries && task.searchQueries.length > 0
      ? task.searchQueries
      : [topic]

    const allResults: import("./web-search").WebSearchResult[] = []
    const seenUrls = new Set<string>()

    for (const query of queries) {
      try {
        const results = await webSearch(query, searchConfig, 5)
        for (const r of results) {
          if (!seenUrls.has(r.url)) {
            seenUrls.add(r.url)
            allResults.push(r)
          }
        }
      } catch {
        // continue with other queries
      }
    }

    const webResults = allResults
    store.updateTask(taskId, { webResults })

    if (webResults.length === 0) {
      store.updateTask(taskId, { status: "done", synthesis: "No web results found." })
      onTaskFinished(pp, llmConfig, searchConfig)
      return
    }

    // Step 2: LLM synthesis
    store.updateTask(taskId, { status: "synthesizing" })

    const searchContext = webResults
      .map((r, i) => `[${i + 1}] **${r.title}** (${r.source})\n${r.snippet}`)
      .join("\n\n")

    // Read existing Cortex index to enable cross-referencing
    let cortexIndex = ""
    try {
      cortexIndex = await readFile(`${pp}/cortex/index.md`)
    } catch {
      // no index yet
    }

    const systemPrompt = [
      "You are a research assistant. Synthesize the web search results into a comprehensive Cortex page.",
      "",
      "## Language Rule",
      "- ALWAYS match the language of the research topic. If the topic is in Chinese, write in Chinese. If in English, write in English.",
      "",
      "## Cross-referencing (IMPORTANT)",
      "- The Cortex already has existing pages listed in the Cortex Index below.",
      "- When your synthesis mentions an entity or concept that exists in the Cortex, ALWAYS use [[CortexLink]] syntax to link to it.",
      "- For example, if the Cortex has an entity 'anthropic', write [[anthropic]] when mentioning it.",
      "- This is critical for connecting new research to existing knowledge in the graph.",
      "",
      "## Writing Rules",
      "- Organize into clear sections with headings",
      "- Cite web sources using [N] notation",
      "- Note contradictions or gaps",
      "- Suggest additional sources worth finding",
      "- Neutral, encyclopedic tone",
      "",
      cortexIndex ? `## Existing Cortex Index (link to these pages with [[CortexLink]])\n${cortexIndex}` : "",
    ].filter(Boolean).join("\n")

    let accumulated = ""

    await streamChat(
      llmConfig,
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Research topic: **${topic}**\n\n## Web Search Results\n\n${searchContext}\n\nSynthesize into a Cortex page.` },
      ],
      {
        onToken: (token) => {
          accumulated += token
          // Update synthesis progressively so UI shows real-time text
          useResearchStore.getState().updateTask(taskId, { synthesis: accumulated })
        },
        onDone: () => {},
        onError: (err) => {
          useResearchStore.getState().updateTask(taskId, {
            status: "error",
            error: err.message,
          })
        },
      },
    )

    // Check if errored during streaming
    if (useResearchStore.getState().tasks.find((t) => t.id === taskId)?.status === "error") {
      onTaskFinished(pp, llmConfig, searchConfig)
      return
    }

    const firstDraft = accumulated

    // Step 3: Critic / Reviewer Agent
    store.updateTask(taskId, { status: "reviewing" })

    const criticPrompt = [
      "You are a Senior Research Editor. Your job is to review a drafted research report against the original source materials.",
      "",
      "## Instructions",
      "1. Identify any claims in the draft that are NOT supported by the source snippets.",
      "2. Identify any important information from the source snippets that was omitted.",
      "3. Suggest structural or tonal improvements.",
      "4. Output a concise list of required edits. If the draft is perfect, just say 'Draft is perfect.'",
    ].join("\n")

    let reviewReport = ""
    await streamChat(
      llmConfig,
      [
        { role: "system", content: criticPrompt },
        { role: "user", content: `## Original Web Snippets\n\n${searchContext}\n\n## Drafted Report\n\n${firstDraft}` },
      ],
      {
        onToken: (token) => { reviewReport += token },
        onDone: () => {},
        onError: () => {}, // non-fatal
      }
    )

    // Step 4: Editor Agent
    store.updateTask(taskId, { status: "editing" })

    const editorPrompt = [
      "You are the Final Research Editor.",
      "Revise the drafted report according to the Critic's notes.",
      "Output ONLY the finalized markdown report. Do not include introductory text like 'Here is the revised report.'",
      "Ensure all CortexLink formatting [[LikeThis]] remains intact.",
    ].join("\n")

    let finalDraft = ""
    if (reviewReport.includes("Draft is perfect") || reviewReport.length < 20) {
       finalDraft = firstDraft
    } else {
      await streamChat(
        llmConfig,
        [
          { role: "system", content: editorPrompt },
          { role: "user", content: `## Original Draft\n\n${firstDraft}\n\n## Critic's Notes\n\n${reviewReport}\n\nProvide the final revised markdown report.` },
        ],
        {
          onToken: (token) => {
            finalDraft += token
            store.updateTask(taskId, { synthesis: finalDraft })
          },
          onDone: () => {},
          onError: () => { finalDraft = firstDraft }, // fallback to first draft
        }
      )
    }

    // Check if errored during streaming
    if (useResearchStore.getState().tasks.find((t) => t.id === taskId)?.status === "error") {
      onTaskFinished(pp, llmConfig, searchConfig)
      return
    }

    // Step 5: Save to Cortex
    store.updateTask(taskId, { status: "saving", synthesis: finalDraft })

    const date = new Date().toISOString().slice(0, 10)
    const slug = topic.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 50)
    const fileName = `research-${slug}-${date}.md`
    const filePath = `${pp}/cortex/queries/${fileName}`

    const references = webResults
      .map((r, i) => `${i + 1}. [${r.title}](${r.url}) — ${r.source}`)
      .join("\n")

    // Strip <think>/<thinking> blocks before saving
    const cleanedSynthesis = finalDraft
      .replace(/<think(?:ing)?>\s*[\s\S]*?<\/think(?:ing)?>\s*/gi, "")
      .replace(/<think(?:ing)?>\s*[\s\S]*$/gi, "") // unclosed thinking block
      .trimStart()

    const pageContent = [
      "---",
      `type: query`,
      `title: "Research: ${topic.replace(/"/g, '\\"')}"`,
      `created: ${date}`,
      `origin: deep-research`,
      `tags: [research]`,
      "---",
      "",
      `# Research: ${topic}`,
      "",
      cleanedSynthesis,
      "",
      "## References",
      "",
      references,
      "",
    ].join("\n")

    await writeFile(filePath, pageContent)
    const savedPath = `cortex/queries/${fileName}`

    useResearchStore.getState().updateTask(taskId, {
      status: "done",
      savedPath,
    })

    // Refresh tree
    try {
      const tree = await listDirectory(pp)
      useCortexStore.getState().setFileTree(tree)
      useCortexStore.getState().bumpDataVersion()
    } catch {
      // ignore
    }

    // Auto-ingest the research result to generate entities, concepts, cross-references
    autoIngest(pp, `${pp}/${savedPath}`, llmConfig).catch((err) => {
      console.error("Failed to auto-ingest research result:", err)
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    useResearchStore.getState().updateTask(taskId, {
      status: "error",
      error: message,
    })
  }

  onTaskFinished(pp, llmConfig, searchConfig)
}

function onTaskFinished(
  projectPath: string,
  llmConfig: LlmConfig,
  searchConfig: SearchApiConfig,
) {
  // Process next queued task
  setTimeout(() => processQueue(projectPath, llmConfig, searchConfig), 100)
}
