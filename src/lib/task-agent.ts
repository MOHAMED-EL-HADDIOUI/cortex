import { streamChat } from "./llm-client"
import { readFile, writeFile, listDirectory } from "@/commands/fs"
import { normalizePath } from "./path-utils"
import type { LlmConfig } from "@/stores/cortex-store"
import { useActivityStore } from "@/stores/activity-store"
import { useCortexStore } from "@/stores/cortex-store"

interface AgentAction {
  type: string
  path?: string
  content?: string
}

export async function runTaskAgent(
  taskId: string,
  taskPrompt: string,
  projectPath: string,
  llmConfig: LlmConfig
) {
  const pp = normalizePath(projectPath)
  let context = `You are the Cortex Autonomous Task Agent. You have access to the user's local filesystem.
Your goal is to complete the user's task. 
You can use the following tools by outputting exact XML blocks:

1. List a directory:
<action type="list_dir">path/relative/to/project</action>

2. Read a file:
<action type="read_file">path/relative/to/project</action>

3. Write a file:
<action type="write_file" path="path/relative/to/project">
content goes here
</action>

4. Finish the task:
<action type="done">
Final summary of what you did.
</action>

IMPORTANT RULES:
- ALWAYS output exactly ONE action per turn.
- Wait for the system to respond with the result before issuing another action.
- Only output the XML block and brief thinking.
`

  const messages = [
    { role: "system", content: context },
    { role: "user", content: `Task: ${taskPrompt}` }
  ]

  let isDone = false
  const maxIterations = 10
  let iteration = 0

  while (!isDone && iteration < maxIterations) {
    iteration++
    let accumulated = ""

    useActivityStore.getState().updateItem(taskId, { detail: `Thinking (Step ${iteration})...` })

    await new Promise<void>((resolve, reject) => {
      streamChat(
        llmConfig,
        messages,
        {
          onToken: (token) => {
            accumulated += token
          },
          onDone: () => resolve(),
          onError: (err) => reject(err)
        }
      ).catch(reject)
    })

    messages.push({ role: "assistant", content: accumulated })

    // Parse the action
    const actionMatch = accumulated.match(/<action type="([^"]+)"(?: path="([^"]+)")?>([\s\S]*?)<\/action>/i)
    
    if (!actionMatch) {
      // If no action format, just stop.
      messages.push({ role: "user", content: "Error: No valid action tag found. Please use the <action> format." })
      continue
    }

    const [, type, pathAttr, content] = actionMatch
    const actionType = type.toLowerCase()
    const targetPath = pathAttr ? pathAttr : content.trim()

    if (actionType === "done") {
      isDone = true
      useActivityStore.getState().updateItem(taskId, { 
        status: "done", 
        detail: "Task completed successfully." 
      })
      break
    }

    let resultMsg = ""
    try {
      if (actionType === "list_dir") {
        useActivityStore.getState().updateItem(taskId, { detail: `Listing directory: ${targetPath}` })
        const fullPath = targetPath === "." ? pp : `${pp}/${targetPath}`
        const items = await listDirectory(fullPath)
        const itemNames = items.map(i => i.name + (i.is_dir ? "/" : "")).join("\n")
        resultMsg = `Directory listing for ${targetPath}:\n${itemNames || "(Empty directory)"}`
      } else if (actionType === "read_file") {
        useActivityStore.getState().updateItem(taskId, { detail: `Reading file: ${targetPath}` })
        const fileContent = await readFile(`${pp}/${targetPath}`)
        resultMsg = `File content of ${targetPath}:\n\`\`\`\n${fileContent}\n\`\`\``
      } else if (actionType === "write_file") {
        useActivityStore.getState().updateItem(taskId, { detail: `Writing file: ${pathAttr}` })
        await writeFile(`${pp}/${pathAttr}`, content)
        resultMsg = `Successfully wrote to ${pathAttr}`
        
        const currentItem = useActivityStore.getState().items.find(i => i.id === taskId)
        if (currentItem) {
          useActivityStore.getState().updateItem(taskId, {
            filesWritten: [...(currentItem.filesWritten || []), pathAttr]
          })
        }
        
        // Refresh file tree
        try {
          const tree = await listDirectory(pp)
          useCortexStore.getState().setFileTree(tree)
        } catch {}
      } else {
        resultMsg = `Error: Unknown action type '${actionType}'`
      }
    } catch (err) {
      resultMsg = `Error executing action: ${err instanceof Error ? err.message : String(err)}`
    }

    messages.push({ role: "user", content: resultMsg })
  }

  if (!isDone) {
    useActivityStore.getState().updateItem(taskId, { 
      status: "error", 
      detail: "Max iterations reached without <action type=\"done\">." 
    })
  }
}
