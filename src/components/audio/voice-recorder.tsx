/**
 * Voice Recorder V2.0 — Smart Voice Memo Ingestion
 *
 * Features:
 *   - Real-time audio waveform visualization
 *   - Whisper transcription via OpenAI API
 *   - AI-powered smart processing: auto-categorize as Note, Task, or Idea
 *   - Auto-ingest into the Cortex knowledge base
 *   - Premium glassmorphism UI with neon glow effects
 */

import { useState, useRef, useEffect, useCallback } from "react"
import { Mic, Square, Loader2, Brain, ListTodo, Lightbulb, FileText, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { writeFile } from "@/commands/fs"
import { normalizePath } from "@/lib/path-utils"
import { autoIngest } from "@/lib/ingest"
import { streamChat } from "@/lib/llm-client"

type MemoType = "note" | "task" | "idea"

interface ProcessedMemo {
  type: MemoType
  title: string
  content: string
  tags: string[]
}

export function VoiceRecorder({ onComplete }: { onComplete: () => void }) {
  const project = useCortexStore((s) => s.project)
  const llmConfig = useCortexStore((s) => s.llmConfig)

  const [isRecording, setIsRecording] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingStage, setProcessingStage] = useState("")
  const [duration, setDuration] = useState(0)
  const [processedMemo, setProcessedMemo] = useState<ProcessedMemo | null>(null)

  // Audio
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Waveform
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animFrameRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)

  // Draw waveform
  const drawWaveform = useCallback(() => {
    if (!canvasRef.current || !analyserRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const analyser = analyserRef.current
    const bufferLength = analyser.frequencyBinCount
    const dataArray = new Uint8Array(bufferLength)
    analyser.getByteTimeDomainData(dataArray)

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Gradient stroke
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0)
    gradient.addColorStop(0, "#a855f7")
    gradient.addColorStop(0.5, "#6366f1")
    gradient.addColorStop(1, "#06b6d4")

    ctx.lineWidth = 2
    ctx.strokeStyle = gradient
    ctx.beginPath()

    const sliceWidth = canvas.width / bufferLength
    let x = 0

    for (let i = 0; i < bufferLength; i++) {
      const v = dataArray[i] / 128.0
      const y = (v * canvas.height) / 2

      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)

      x += sliceWidth
    }

    ctx.lineTo(canvas.width, canvas.height / 2)
    ctx.stroke()

    // Glow effect
    ctx.shadowColor = "#a855f7"
    ctx.shadowBlur = 8
    ctx.stroke()
    ctx.shadowBlur = 0

    animFrameRef.current = requestAnimationFrame(drawWaveform)
  }, [])

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })

      // Set up audio analysis for waveform
      const audioCtx = new AudioContext()
      audioCtxRef.current = audioCtx
      const source = audioCtx.createMediaStreamSource(stream)
      const analyser = audioCtx.createAnalyser()
      analyser.fftSize = 2048
      source.connect(analyser)
      analyserRef.current = analyser

      const recorder = new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      chunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: "audio/webm" })
        stream.getTracks().forEach((track) => track.stop())
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
        if (audioCtxRef.current) audioCtxRef.current.close()
        await processAudio(audioBlob)
      }

      recorder.start()
      setIsRecording(true)
      setDuration(0)
      setProcessedMemo(null)
      timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000)

      // Start waveform animation
      drawWaveform()
    } catch (err) {
      console.error("Microphone access denied or error:", err)
      alert("Could not access microphone. Please check permissions.")
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }

  const processAudio = async (blob: Blob) => {
    if (!project || !llmConfig.apiKey) {
      alert("OpenAI API key is required for voice transcription. Please set it in Settings.")
      return
    }

    setIsProcessing(true)
    try {
      // Stage 1: Transcription
      setProcessingStage("Transcribing audio...")
      const formData = new FormData()
      formData.append("file", blob, "memo.webm")
      formData.append("model", "whisper-1")

      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${llmConfig.apiKey}` },
        body: formData,
      })

      if (!res.ok) throw new Error("Transcription failed")
      const data = await res.json()
      const transcript = data.text

      if (!transcript || transcript.trim() === "") {
        throw new Error("No speech detected.")
      }

      // Stage 2: Smart Processing — classify and structure
      setProcessingStage("Analyzing content...")

      let classificationResult = ""
      await streamChat(
        llmConfig,
        [
          {
            role: "system",
            content: `You are a knowledge management assistant. Analyze the following voice memo transcript and classify it.
Output a JSON object (no markdown wrapping) with these fields:
- "type": one of "note", "task", or "idea"
- "title": a concise title (max 60 chars)
- "content": the cleaned-up, well-formatted content in Markdown
- "tags": array of 2-4 relevant tags (lowercase, no #)

Rules:
- If the transcript mentions things to do, deadlines, or action items → "task"
- If it expresses a new concept, hypothesis, or creative thought → "idea"
- Otherwise → "note"
- Clean up filler words, repetitions, and grammatical errors
- Preserve the original language of the transcript`,
          },
          { role: "user", content: `Transcript: "${transcript}"` },
        ],
        {
          onToken: (t) => { classificationResult += t },
          onDone: () => {},
          onError: (err) => { console.error("Classification error:", err) },
        },
      )

      // Parse classification
      let parsed: ProcessedMemo
      try {
        // Strip any markdown code fences
        const cleaned = classificationResult
          .replace(/```json\n?/g, "")
          .replace(/```\n?/g, "")
          .trim()
        parsed = JSON.parse(cleaned) as ProcessedMemo
      } catch {
        // Fallback: treat as note with raw transcript
        parsed = {
          type: "note",
          title: `Voice Memo ${new Date().toLocaleString()}`,
          content: transcript,
          tags: ["voice-memo"],
        }
      }

      setProcessedMemo(parsed)

      // Stage 3: Save to Cortex
      setProcessingStage("Saving to knowledge base...")
      const pp = normalizePath(project.path)
      const dateStr = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
      const slug = parsed.title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 40)
      const filename = `${slug}-${dateStr}.md`

      const typeDir = parsed.type === "task" ? "tasks" : parsed.type === "idea" ? "ideas" : "notes"
      const destPath = `${pp}/cortex/${typeDir}/${filename}`

      const pageContent = [
        "---",
        `type: ${parsed.type}`,
        `title: "${parsed.title.replace(/"/g, '\\"')}"`,
        `origin: voice-memo`,
        `created: ${new Date().toISOString().slice(0, 10)}`,
        `tags: [${parsed.tags.map((t) => `${t}`).join(", ")}]`,
        "---",
        "",
        `# ${parsed.title}`,
        "",
        parsed.content,
        "",
        "---",
        `*Recorded via Voice Memo on ${new Date().toLocaleString()}*`,
        "",
      ].join("\n")

      await writeFile(destPath, pageContent)

      // Stage 4: Auto-ingest
      setProcessingStage("Indexing into knowledge graph...")
      autoIngest(pp, destPath, llmConfig).catch(console.error)

      setTimeout(() => onComplete(), 1500)
    } catch (err) {
      console.error("Audio processing error:", err)
      alert("Failed to process audio: " + err)
    } finally {
      setIsProcessing(false)
      setProcessingStage("")
    }
  }

  // Cleanup
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {})
    }
  }, [])

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0")
    const s = (secs % 60).toString().padStart(2, "0")
    return `${m}:${s}`
  }

  const typeIcons: Record<MemoType, typeof FileText> = {
    note: FileText,
    task: ListTodo,
    idea: Lightbulb,
  }

  const typeColors: Record<MemoType, string> = {
    note: "text-purple-400",
    task: "text-emerald-400",
    idea: "text-amber-400",
  }

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border bg-card/80 backdrop-blur-md p-5 shadow-lg relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 via-transparent to-cyan-500/5 pointer-events-none" />

      {/* Title */}
      <div className="flex items-center gap-2 text-sm font-medium relative z-10">
        <Brain className="h-4 w-4 text-purple-400" />
        <span>Smart Voice Memo</span>
      </div>

      {/* Waveform */}
      {isRecording && (
        <div className="w-full relative z-10">
          <canvas
            ref={canvasRef}
            width={280}
            height={50}
            className="w-full h-12 rounded-lg bg-black/20"
          />
          <div className="text-center text-xs text-muted-foreground mt-1 font-mono">
            {formatTime(duration)}
          </div>
        </div>
      )}

      {/* Processing stages */}
      {isProcessing && (
        <div className="flex flex-col items-center gap-2 relative z-10">
          <div className="relative">
            <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
            <div className="absolute inset-0 rounded-full animate-ping bg-primary/10" style={{ animationDuration: "2s" }} />
          </div>
          <span className="text-xs text-muted-foreground animate-pulse">{processingStage}</span>
        </div>
      )}

      {/* Success state */}
      {processedMemo && !isProcessing && (
        <div className="w-full rounded-lg border border-border/50 bg-background/50 p-3 relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-medium text-emerald-400">Saved to Cortex</span>
          </div>
          <div className="flex items-center gap-2">
            {(() => {
              const Icon = typeIcons[processedMemo.type]
              return <Icon className={`h-4 w-4 ${typeColors[processedMemo.type]}`} />
            })()}
            <span className="text-sm font-medium truncate">{processedMemo.title}</span>
          </div>
          <div className="flex flex-wrap gap-1 mt-2">
            {processedMemo.tags.map((tag) => (
              <span
                key={tag}
                className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Record button */}
      {!isProcessing && !processedMemo && (
        <div className="relative z-10">
          {isRecording ? (
            <Button
              variant="destructive"
              size="icon"
              className="h-14 w-14 rounded-full shadow-lg shadow-red-500/20 transition-all"
              onClick={stopRecording}
            >
              <Square className="h-5 w-5 fill-current" />
            </Button>
          ) : (
            <div className="relative group">
              <div className="absolute inset-0 rounded-full bg-primary/20 animate-pulse group-hover:bg-primary/30 transition-colors" style={{ margin: "-4px" }} />
              <Button
                variant="default"
                size="icon"
                className="h-14 w-14 rounded-full shadow-lg shadow-primary/20 relative z-10 transition-transform hover:scale-105"
                onClick={startRecording}
              >
                <Mic className="h-6 w-6" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Description */}
      <div className="text-center text-[11px] text-muted-foreground/60 max-w-xs relative z-10 leading-relaxed">
        {isRecording
          ? "Click stop when finished. Your memo will be automatically transcribed, categorized, and indexed."
          : processedMemo
          ? "Your voice memo has been processed and added to your knowledge base."
          : "Record a voice memo. AI will transcribe, classify (note/task/idea), and ingest it automatically."}
      </div>
    </div>
  )
}
