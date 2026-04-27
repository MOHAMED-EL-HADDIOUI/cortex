import { useState, useEffect, useMemo } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { BookOpen, Clock, Type, BarChart2, Hash, AlignLeft } from "lucide-react"

/**
 * A compact reading/writing stats bar that appears at the bottom of the editor.
 * Shows word count, character count, reading time, paragraph count, and readability.
 */
export function ReadingStats() {
  const fileContent = useCortexStore((s) => s.fileContent)
  const selectedFile = useCortexStore((s) => s.selectedFile)

  const stats = useMemo(() => {
    if (!fileContent) {
      return { words: 0, chars: 0, lines: 0, paragraphs: 0, readingTime: 0, readability: "N/A" }
    }

    const text = fileContent
    const words = text.split(/\s+/).filter(Boolean).length
    const chars = text.length
    const lines = text.split("\n").length
    const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
    const readingTime = Math.max(1, Math.ceil(words / 200))

    // Simple readability score (avg words per sentence)
    const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length
    const avgWordsPerSentence = sentences > 0 ? words / sentences : 0
    let readability = "N/A"
    if (words > 20) {
      if (avgWordsPerSentence < 10) readability = "Very Easy"
      else if (avgWordsPerSentence < 15) readability = "Easy"
      else if (avgWordsPerSentence < 20) readability = "Moderate"
      else if (avgWordsPerSentence < 25) readability = "Hard"
      else readability = "Very Hard"
    }

    return { words, chars, lines, paragraphs, readingTime, readability }
  }, [fileContent])

  if (!selectedFile) return null

  return (
    <div className="flex items-center gap-4 px-3 py-1 border-t bg-muted/20 text-[10px] text-muted-foreground select-none">
      <div className="flex items-center gap-1" title="Word Count">
        <Type className="h-3 w-3" />
        <span>{stats.words.toLocaleString()} words</span>
      </div>
      <div className="flex items-center gap-1" title="Character Count">
        <Hash className="h-3 w-3" />
        <span>{stats.chars.toLocaleString()} chars</span>
      </div>
      <div className="flex items-center gap-1" title="Lines">
        <AlignLeft className="h-3 w-3" />
        <span>{stats.lines} lines</span>
      </div>
      <div className="flex items-center gap-1" title="Paragraphs">
        <BarChart2 className="h-3 w-3" />
        <span>{stats.paragraphs} ¶</span>
      </div>
      <div className="flex items-center gap-1" title="Estimated Reading Time">
        <Clock className="h-3 w-3" />
        <span>{stats.readingTime} min read</span>
      </div>
      <div className="flex items-center gap-1" title="Readability">
        <BookOpen className="h-3 w-3" />
        <span className={
          stats.readability === "Very Easy" || stats.readability === "Easy"
            ? "text-emerald-500"
            : stats.readability === "Moderate"
            ? "text-amber-500"
            : stats.readability === "Hard" || stats.readability === "Very Hard"
            ? "text-rose-500"
            : ""
        }>
          {stats.readability}
        </span>
      </div>
    </div>
  )
}
