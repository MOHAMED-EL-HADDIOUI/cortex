import { streamChat } from "./llm-client"
import type { LlmConfig } from "@/stores/cortex-store"
import { useReviewStore } from "@/stores/review-store"

export interface InlineComment {
  line: number
  text: string
}

export async function runInlineReview(
  filePath: string,
  content: string,
  llmConfig: LlmConfig,
  onProgress: (comments: InlineComment[]) => void
) {
  const lines = content.split('\n')
  const numberedContent = lines.map((l, i) => `${i + 1}: ${l}`).join('\n')
  
  const systemPrompt = `You are an expert AI code and document reviewer.
Review the following file. The file is provided with line numbers.
If you have a comment, suggestion, or correction, output it using this exact XML format:

<comment line="NUMBER">
Your comment here.
</comment>

Only output the XML blocks. Keep your comments concise and helpful.`

  let accumulated = ""
  const comments: InlineComment[] = []

  await streamChat(llmConfig, [
    { role: "system", content: systemPrompt },
    { role: "user", content: `File: ${filePath}\n\n${numberedContent}` }
  ], {
    onToken: (token) => {
      accumulated += token
      
      // Parse all complete comment blocks
      const matches = Array.from(accumulated.matchAll(/<comment line="(\d+)">([\s\S]*?)<\/comment>/g))
      if (matches.length > comments.length) {
        const newComments = matches.map(m => ({
          line: parseInt(m[1], 10),
          text: m[2].trim()
        }))
        
        // Update comments array
        comments.length = 0
        comments.push(...newComments)
        onProgress([...comments])
      }
    },
    onDone: () => {
      // Add a general review item to the review-view
      useReviewStore.getState().addItems([{
        type: "suggestion",
        title: `Inline Review: ${filePath.split('/').pop()}`,
        description: `Generated ${comments.length} inline comments.`,
        sourcePath: filePath,
        affectedPages: [filePath],
        options: [{ label: "Dismiss", action: "Dismiss" }]
      }])
    },
    onError: (err) => {
      console.error("Inline review error:", err)
    }
  })
}
