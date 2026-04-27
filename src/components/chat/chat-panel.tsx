import { useCallback, useEffect, useRef, useState } from "react"
import { BookOpen, Plus, Trash2, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ChatMessage, StreamingMessage } from "./chat-message"
import { useSourceFiles } from "@/hooks/use-source-files"
import { ChatInput } from "./chat-input"
import { ModelSelector } from "./model-selector"
import { useChatStore, chatMessagesToLLM } from "@/stores/chat-store"
import { useCortexStore, type LlmConfig } from "@/stores/cortex-store"
import { useUsageStore } from "@/stores/usage-store"
import { streamChat, type ChatMessage as LLMMessage } from "@/lib/llm-client"
import { deleteFile, readFile } from "@/commands/fs"
import { countMessageTokens, estimateCost } from "@/lib/token-counter"
import { searchForRAG } from "@/lib/semantic-search"

// Store the page mapping from the last query so SourceFilesBar can show which pages were cited
export let lastQueryPages: { title: string; path: string }[] = []

function formatDate(timestamp: number): string {
  const d = new Date(timestamp)
  const now = new Date()
  const isToday = d.toDateString() === now.toDateString()
  if (isToday) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" })
}

function ConversationSidebar() {
  const conversations = useChatStore((s) => s.conversations)
  const activeConversationId = useChatStore((s) => s.activeConversationId)
  const messages = useChatStore((s) => s.messages)
  const createConversation = useChatStore((s) => s.createConversation)
  const deleteConversation = useChatStore((s) => s.deleteConversation)
  const setActiveConversation = useChatStore((s) => s.setActiveConversation)

  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)

  function getMessageCount(convId: string): number {
    return messages.filter((m) => m.conversationId === convId).length
  }

  return (
    <div className="flex h-full w-[200px] flex-shrink-0 flex-col border-r bg-muted/30">
      <div className="border-b p-2">
        <Button
          variant="outline"
          size="sm"
          className="w-full gap-2"
          onClick={() => createConversation()}
          aria-label="Create new conversation"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Chat
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto py-1" role="list" aria-label="Conversations">
        {sorted.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-muted-foreground/30" aria-hidden="true" />
            <p className="mt-2 text-xs text-muted-foreground">
              No conversations yet
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click "New Chat" to start
            </p>
          </div>
        ) : (
          sorted.map((conv) => {
            const isActive = conv.id === activeConversationId
            const msgCount = getMessageCount(conv.id)
            return (
              <div
                key={conv.id}
                role="listitem"
                className={`group relative mx-1 my-0.5 flex cursor-pointer flex-col rounded-md px-2 py-1.5 text-sm transition-colors ${
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-accent text-foreground"
                }`}
                onClick={() => setActiveConversation(conv.id)}
                onMouseEnter={() => setHoveredId(conv.id)}
                onMouseLeave={() => setHoveredId(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    setActiveConversation(conv.id)
                  }
                }}
                tabIndex={0}
                aria-label={`Conversation: ${conv.title}, ${msgCount} messages, ${isActive ? "active" : ""}`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="line-clamp-2 flex-1 text-xs font-medium leading-snug">
                    {conv.title}
                  </span>
                  {hoveredId === conv.id && (
                    <button
                      className="flex-shrink-0 rounded p-0.5 text-muted-foreground hover:text-destructive focus:outline-none focus:ring-2 focus:ring-destructive"
                      onClick={(e) => {
                        e.stopPropagation()
                        deleteConversation(conv.id)
                        const proj = useCortexStore.getState().project
                        if (proj) {
                          deleteFile(`${proj.path}/.cortex/chats/${conv.id}.json`).catch(() => {})
                        }
                      }}
                      aria-label={`Delete conversation: ${conv.title}`}
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <span>{formatDate(conv.updatedAt)}</span>
                  {msgCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{msgCount} msgs</span>
                    </>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

export function ChatPanel() {
  useSourceFiles()
  const activeConversationId = useChatStore((s) => s.activeConversationId)
  const conversations = useChatStore((s) => s.conversations)
  const isStreaming = useChatStore((s) => s.isStreaming)
  const streamingContent = useChatStore((s) => s.streamingContent)
  const addMessage = useChatStore((s) => s.addMessage)
  const setStreaming = useChatStore((s) => s.setStreaming)
  const appendStreamToken = useChatStore((s) => s.appendStreamToken)
  const finalizeStream = useChatStore((s) => s.finalizeStream)
  const createConversation = useChatStore((s) => s.createConversation)
  const setConversationModel = useChatStore((s) => s.setConversationModel)
  const setConversationProvider = useChatStore((s) => s.setConversationProvider)
  const maxHistoryMessages = useChatStore((s) => s.maxHistoryMessages)
  const addUsageRecord = useUsageStore((s) => s.addRecord)

  const allMessages = useChatStore((s) => s.messages)
  const activeMessages = activeConversationId
    ? allMessages.filter((m) => m.conversationId === activeConversationId)
    : []

  const project = useCortexStore((s) => s.project)
  const llmConfig = useCortexStore((s) => s.llmConfig)

  const abortRef = useRef<AbortController | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Get current conversation and its provider/model
  const activeConversation = conversations.find((c) => c.id === activeConversationId)
  const currentProvider = activeConversation?.provider || llmConfig.provider
  const currentModel = activeConversation?.model || llmConfig.model

  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100
    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [activeMessages, streamingContent])

  const handleSend = useCallback(
    async (userMessage: string, useRag: boolean) => {
      if (!project || !llmConfig.apiKey || !currentModel) {
        alert("Please configure LLM settings first")
        return
      }

      let convId = activeConversationId
      if (!convId) {
        convId = createConversation()
      }

      addMessage("user", userMessage)
      setStreaming(true)

      const startTime = Date.now()
      let inputTokens = 0
      let outputTokens = 0

      try {
        let systemPrompt = "You are a helpful AI assistant."
        let finalUserMessage = userMessage
        let references: { title: string; path: string }[] = []

        if (useRag) {
          const results = searchForRAG(userMessage, 3)
          if (results.length > 0) {
            // Read actual file contents
            for (const r of results) {
              try {
                r.content = await readFile(r.path)
              } catch {
                r.content = "Failed to load content"
              }
            }
            
            const contextText = results.map(r => `--- ${r.title} ---\n${r.content}`).join("\n\n")
            systemPrompt = `You are a helpful AI assistant. Use the following context from the user's knowledge base to answer the question. If the answer is not contained within the context, say so.\n\nCONTEXT:\n${contextText}`
            
            references = results.map(r => ({ title: r.title, path: r.path }))
            lastQueryPages = references
          }
        }

        const recentMessages = activeMessages.slice(-maxHistoryMessages)
        const llmMessages: LLMMessage[] = [
          { role: "system", content: systemPrompt },
          ...chatMessagesToLLM(recentMessages),
          { role: "user", content: finalUserMessage },
        ]

        inputTokens = countMessageTokens(llmMessages)

        abortRef.current = new AbortController()
        let fullResponse = ""

        await streamChat(
          { ...llmConfig, provider: currentProvider as LlmConfig["provider"], model: currentModel },
          llmMessages,
          {
            onToken: (token) => {
              fullResponse += token
              appendStreamToken(token)
            },
            onDone: () => {
              outputTokens = countMessageTokens([{ role: "assistant", content: fullResponse }])
              const duration = Date.now() - startTime
              const cost = estimateCost(inputTokens, outputTokens, currentProvider, currentModel)

              // Track usage
              addUsageRecord({
                projectPath: project.path,
                operation: "query",
                provider: currentProvider,
                model: currentModel,
                inputTokens,
                outputTokens,
                cost,
                duration,
              })

              finalizeStream(fullResponse, references)
              setStreaming(false)
              abortRef.current = null
            },
            onError: (error) => {
              console.error("Chat error:", error)
              finalizeStream(`Error: ${error.message}`)
              setStreaming(false)
              abortRef.current = null
            },
          },
          abortRef.current.signal
        )
      } catch (error) {
        console.error("Chat error:", error)
        setStreaming(false)
        abortRef.current = null
      }
    },
    [project, llmConfig, activeConversationId, activeMessages, maxHistoryMessages, createConversation, addMessage, setStreaming, appendStreamToken, finalizeStream, addUsageRecord]
  )

  const handleStop = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [])

  // Empty state
  if (!activeConversationId) {
    return (
      <div className="flex h-full flex-col">
        <ConversationSidebar />
        <div className="flex flex-1 items-center justify-center">
          <div className="text-center">
            <BookOpen className="mx-auto h-16 w-16 text-muted-foreground/30" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-semibold">No conversation selected</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Create a new chat or select an existing one to start
            </p>
            <Button
              className="mt-4"
              onClick={() => createConversation()}
              aria-label="Start new conversation"
            >
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              New Conversation
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full" role="main" aria-label="Chat interface">
      <ConversationSidebar />
      <div className="flex flex-1 flex-col">
        {/* Model selector header */}
        <div className="flex items-center justify-between border-b px-4 py-2 bg-muted/30">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Provider & Model:</span>
            <ModelSelector
              currentProvider={currentProvider}
              currentModel={currentModel}
              onProviderChange={(provider, defaultModel) => {
                if (activeConversationId) {
                  setConversationProvider(activeConversationId, provider, defaultModel)
                }
              }}
              onModelChange={(model) => {
                if (activeConversationId) {
                  setConversationModel(activeConversationId, model)
                }
              }}
            />
          </div>
          {activeConversation && (
            <span className="text-xs text-muted-foreground">
              {activeConversation.title}
            </span>
          )}
        </div>

        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-4"
          role="log"
          aria-live="polite"
          aria-label="Chat messages"
        >
          {activeMessages.length === 0 && !isStreaming && (
            <div className="flex h-full items-center justify-center">
              <div className="text-center">
                <MessageSquare className="mx-auto h-12 w-12 text-muted-foreground/30" aria-hidden="true" />
                <p className="mt-2 text-sm text-muted-foreground">
                  Start a conversation by typing a message below
                </p>
              </div>
            </div>
          )}
          {activeMessages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} />
          ))}
          {isStreaming && <StreamingMessage content={streamingContent} />}
          <div ref={bottomRef} />
        </div>



        <div className="border-t p-4">
          <ChatInput
            onSend={handleSend}
            onStop={handleStop}
            isStreaming={isStreaming}
            placeholder={isStreaming ? "Generating response..." : "Ask a question about your knowledge base..."}
          />
        </div>
      </div>
    </div>
  )
}
