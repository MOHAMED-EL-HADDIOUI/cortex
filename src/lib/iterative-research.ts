/**
 * Iterative Deep Research Agent (V2.0)
 *
 * Unlike the single-pass V1, this version:
 *   1. Performs an initial research pass
 *   2. Runs a "Gap Analyzer" agent to find missing information
 *   3. Automatically launches follow-up web searches to fill gaps
 *   4. Produces a final, comprehensive synthesis
 *
 * The entire pipeline streams progress to the research store for live UI updates.
 */

import { webSearch, type WebSearchResult } from "./web-search"
import { streamChat } from "./llm-client"
import { writeFile, readFile, listDirectory } from "@/commands/fs"
import { useCortexStore, type LlmConfig, type SearchApiConfig } from "@/stores/cortex-store"
import { useResearchStore } from "@/stores/research-store"
import { normalizePath } from "@/lib/path-utils"
import { autoIngest } from "@/lib/ingest"

/**
 * Queue an iterative deep research task.
 */
export function queueIterativeResearch(
  projectPath: string,
  topic: string,
  llmConfig: LlmConfig,
  searchConfig: SearchApiConfig,
  maxIterations = 2,
): string {
  const store = useResearchStore.getState()
  const taskId = store.addTask(`[Deep] ${topic}`)
  store.updateTask(taskId, { searchQueries: [topic] })
  store.setPanelOpen(true)

  setTimeout(() => {
    executeIterativeResearch(projectPath, taskId, topic, llmConfig, searchConfig, maxIterations).catch((err) => {
      console.error("Iterative research failed:", err)
      useResearchStore.getState().updateTask(taskId, { status: "error", error: String(err) })
    })
  }, 50)

  return taskId
}

async function executeIterativeResearch(
  projectPath: string,
  taskId: string,
  topic: string,
  llmConfig: LlmConfig,
  searchConfig: SearchApiConfig,
  maxIterations: number,
): Promise<void> {
  const pp = normalizePath(projectPath)
  const store = useResearchStore.getState

  let allResults: WebSearchResult[] = []
  const seenUrls = new Set<string>()
  let currentDraft = ""

  // ────── Iteration Loop ──────
  for (let iteration = 0; iteration <= maxIterations; iteration++) {
    const isFirstPass = iteration === 0

    // Step 1: Determine search queries
    let queries: string[]
    if (isFirstPass) {
      queries = [topic]
      // Also generate sub-queries using LLM
      store().updateTask(taskId, { status: "searching" })

      try {
        let subQueryText = ""
        await streamChat(
          llmConfig,
          [
            {
              role: "system",
              content: "Generate 3 focused web search queries to thoroughly research the given topic. Output ONLY the queries, one per line. No numbering, no explanation.",
            },
            { role: "user", content: `Topic: ${topic}` },
          ],
          {
            onToken: (t) => { subQueryText += t },
            onDone: () => {},
            onError: () => {},
          },
        )
        const generated = subQueryText
          .split("\n")
          .map((q) => q.trim())
          .filter((q) => q.length > 5 && q.length < 200)
        queries = [topic, ...generated.slice(0, 3)]
      } catch {
        queries = [topic]
      }
    } else {
      // Gap Analysis: Ask LLM what's missing from the current draft
      store().updateTask(taskId, { status: "searching" })

      let gapText = ""
      await streamChat(
        llmConfig,
        [
          {
            role: "system",
            content:
              "You are a research gap analyzer. Given the current draft research document, identify 2-3 specific areas where information is missing, unclear, or needs deeper investigation. For each gap, provide a precise web search query that would help fill it. Output ONLY the search queries, one per line. No numbering, no explanation.",
          },
          { role: "user", content: `## Topic\n${topic}\n\n## Current Draft\n${currentDraft.slice(0, 4000)}` },
        ],
        {
          onToken: (t) => { gapText += t },
          onDone: () => {},
          onError: () => {},
        },
      )

      queries = gapText
        .split("\n")
        .map((q) => q.trim())
        .filter((q) => q.length > 5 && q.length < 200)
        .slice(0, 3)

      if (queries.length === 0) break // No more gaps found
    }

    // Step 2: Execute web searches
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
        // continue
      }
    }

    store().updateTask(taskId, { webResults: allResults })

    if (allResults.length === 0) {
      store().updateTask(taskId, { status: "done", synthesis: "No web results found for this topic." })
      return
    }

    // Step 3: Synthesize
    store().updateTask(taskId, { status: "synthesizing" })

    const searchContext = allResults
      .map((r, i) => `[${i + 1}] **${r.title}** (${r.source})\n${r.snippet}`)
      .join("\n\n")

    // Read existing Cortex index for cross-referencing
    let cortexIndex = ""
    try {
      cortexIndex = await readFile(`${pp}/cortex/index.md`)
    } catch {
      // no index yet
    }

    const iterLabel = isFirstPass ? "" : ` (Iteration ${iteration + 1}: filling identified gaps)`

    const systemPrompt = [
      `You are a senior research analyst.${iterLabel}`,
      "",
      "## Language Rule",
      "- ALWAYS match the language of the research topic.",
      "",
      "## Cross-referencing (IMPORTANT)",
      "- Use [[CortexLink]] syntax to link to existing pages in the Cortex index.",
      "",
      "## Writing Rules",
      "- Comprehensive, well-structured Markdown",
      "- Cite web sources using [N] notation",
      "- Note contradictions, gaps, and confidence levels",
      "- Neutral, encyclopedic tone",
      "",
      isFirstPass ? "" : `## Previous Draft\nImprove upon and expand the following draft:\n${currentDraft.slice(0, 6000)}`,
      cortexIndex ? `## Existing Cortex Index\n${cortexIndex.slice(0, 2000)}` : "",
    ]
      .filter(Boolean)
      .join("\n")

    let accumulated = ""
    await streamChat(
      llmConfig,
      [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Research topic: **${topic}**\n\n## Web Search Results\n\n${searchContext}\n\nProduce a comprehensive Cortex page.`,
        },
      ],
      {
        onToken: (token) => {
          accumulated += token
          store().updateTask(taskId, { synthesis: accumulated })
        },
        onDone: () => {},
        onError: (err) => {
          store().updateTask(taskId, { status: "error", error: err.message })
        },
      },
    )

    // Check for error
    if (store().tasks.find((t) => t.id === taskId)?.status === "error") return

    currentDraft = accumulated
  }

  // ────── Final Review & Polish ──────
  store().updateTask(taskId, { status: "reviewing" })

  let reviewReport = ""
  await streamChat(
    llmConfig,
    [
      {
        role: "system",
        content:
          "You are a Senior Research Editor. Review the report for factual accuracy, logical coherence, and completeness. If edits are needed, list them concisely. Otherwise say 'Draft is perfect.'",
      },
      { role: "user", content: `## Report\n\n${currentDraft.slice(0, 8000)}` },
    ],
    {
      onToken: (t) => { reviewReport += t },
      onDone: () => {},
      onError: () => {},
    },
  )

  // Apply review if needed
  if (!reviewReport.includes("Draft is perfect") && reviewReport.length > 20) {
    store().updateTask(taskId, { status: "editing" })
    let finalDraft = ""
    await streamChat(
      llmConfig,
      [
        {
          role: "system",
          content:
            "Revise the report according to the editor's notes. Output ONLY the finalized markdown. Preserve all [[CortexLink]] formatting.",
        },
        {
          role: "user",
          content: `## Draft\n\n${currentDraft}\n\n## Editor Notes\n\n${reviewReport}\n\nProvide the final revised report.`,
        },
      ],
      {
        onToken: (token) => {
          finalDraft += token
          store().updateTask(taskId, { synthesis: finalDraft })
        },
        onDone: () => {},
        onError: () => { finalDraft = currentDraft },
      },
    )
    currentDraft = finalDraft
  }

  // ────── Save to Cortex ──────
  store().updateTask(taskId, { status: "saving", synthesis: currentDraft })

  const date = new Date().toISOString().slice(0, 10)
  const slug = topic
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 50)
  const fileName = `deep-research-${slug}-${date}.md`
  const filePath = `${pp}/cortex/queries/${fileName}`

  const references = allResults.map((r, i) => `${i + 1}. [${r.title}](${r.url}) — ${r.source}`).join("\n")

  const cleanedSynthesis = currentDraft
    .replace(/<think(?:ing)?>\s*[\s\S]*?<\/think(?:ing)?>\s*/gi, "")
    .replace(/<think(?:ing)?>\s*[\s\S]*$/gi, "")
    .trimStart()

  const pageContent = [
    "---",
    `type: query`,
    `title: "Deep Research: ${topic.replace(/"/g, '\\"')}"`,
    `created: ${date}`,
    `origin: iterative-deep-research`,
    `tags: [research, deep-research]`,
    "---",
    "",
    `# Deep Research: ${topic}`,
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

  store().updateTask(taskId, { status: "done", savedPath })

  // Refresh tree
  try {
    const tree = await listDirectory(pp)
    useCortexStore.getState().setFileTree(tree)
    useCortexStore.getState().bumpDataVersion()
  } catch {
    // ignore
  }

  // Auto-ingest
  autoIngest(pp, `${pp}/${savedPath}`, llmConfig).catch(console.error)
}
