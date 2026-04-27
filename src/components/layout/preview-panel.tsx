import { useEffect, useCallback, useRef, useState } from "react"
import { X, Sparkles, Loader2 } from "lucide-react"
import { useCortexStore } from "@/stores/cortex-store"
import { readFile, writeFile } from "@/commands/fs"
import { getFileCategory, isBinary } from "@/lib/file-types"
import { CortexEditor } from "@/components/editor/cortex-editor"
import { FilePreview } from "@/components/editor/file-preview"
import { ReadingStats } from "@/components/editor/reading-stats"
import { getFileName } from "@/lib/path-utils"
import { streamChat } from "@/lib/llm-client"
import { Button } from "@/components/ui/button"

export function PreviewPanel() {
  const selectedFile = useCortexStore((s) => s.selectedFile)
  const fileContent = useCortexStore((s) => s.fileContent)
  const setFileContent = useCortexStore((s) => s.setFileContent)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const [isGenerating, setIsGenerating] = useState(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  
  // Track the *live* editor content so the AI knows what to continue
  const liveContentRef = useRef(fileContent)
  useEffect(() => { liveContentRef.current = fileContent }, [fileContent])

  useEffect(() => {
    if (!selectedFile) {
      setFileContent("")
      return
    }

    const category = getFileCategory(selectedFile)

    if (isBinary(category)) {
      setFileContent("")
      return
    }

    readFile(selectedFile)
      .then(setFileContent)
      .catch((err) => setFileContent(`Error loading file: ${err}`))
  }, [selectedFile, setFileContent])

  const handleSave = useCallback(
    (markdown: string) => {
      liveContentRef.current = markdown
      if (!selectedFile) return
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(() => {
        writeFile(selectedFile, markdown).catch((err) =>
          console.error("Failed to save:", err)
        )
      }, 1000)
    },
    [selectedFile]
  )

  const handleAiContinue = async () => {
    if (isGenerating || !selectedFile) return
    setIsGenerating(true)

    const textToContinue = liveContentRef.current
    let appendedText = ""

    try {
      await streamChat(
        llmConfig,
        [
          { role: "system", content: "You are an expert AI co-writer. Continue the user's text seamlessly. Do NOT repeat the existing text. Output ONLY the logical continuation. No pleasantries, no markdown blocks unless necessary." },
          { role: "user", content: textToContinue.slice(-4000) } // Send last 4000 chars as context
        ],
        {
          onToken: (token) => {
            appendedText += token
            setFileContent(textToContinue + appendedText)
          },
          onDone: () => {
            setIsGenerating(false)
            handleSave(textToContinue + appendedText)
          },
          onError: (err) => {
            console.error("AI Co-writer error:", err)
            setIsGenerating(false)
          }
        }
      )
    } catch (err) {
      console.error(err)
      setIsGenerating(false)
    }
  }

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  if (!selectedFile) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Select a file to preview
      </div>
    )
  }

  const category = getFileCategory(selectedFile)
  const fileName = getFileName(selectedFile)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="truncate text-xs text-muted-foreground" title={selectedFile}>
          {fileName}
        </span>
        <button
          onClick={() => setSelectedFile(null)}
          className="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="flex-1 min-w-0 overflow-auto relative group">
        {category === "markdown" ? (
          <>
            <CortexEditor
              key={selectedFile}
              content={fileContent}
              onSave={handleSave}
            />
            {/* Floating AI Co-Writer Button */}
            <div className="absolute bottom-6 right-8 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
              <Button 
                onClick={handleAiContinue} 
                disabled={isGenerating}
                className="rounded-full shadow-lg gap-2 bg-primary text-primary-foreground interactive-hover neon-glow"
              >
                {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isGenerating ? "Writing..." : "AI Co-Write"}
              </Button>
            </div>
          </>
        ) : (
          <FilePreview
            key={selectedFile}
            filePath={selectedFile}
            textContent={fileContent}
          />
        )}
      </div>
      <ReadingStats />
    </div>
  )
}
