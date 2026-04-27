import { useState, useEffect } from "react"
import { RefreshCw, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fetchCustomModels, fetchOllamaModels } from "@/lib/fetch-models"
import { useCortexStore } from "@/stores/cortex-store"

interface ModelSelectorProps {
  currentProvider: string
  currentModel: string
  onProviderChange: (provider: string, defaultModel: string) => void
  onModelChange: (model: string) => void
}

// Provider definitions
const PROVIDERS = [
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "google", label: "Google" },
  { value: "ollama", label: "Ollama" },
  { value: "opencode", label: "Zen Opencode AI" },
  { value: "custom", label: "Custom" },
]

// Common models per provider (static fallback)
const PROVIDER_MODELS: Record<string, string[]> = {
  openai: [
    "gpt-4o",
    "gpt-4o-mini",
    "gpt-4-turbo",
    "gpt-4",
    "gpt-3.5-turbo",
  ],
  anthropic: [
    "claude-3-5-sonnet-20241022",
    "claude-3-5-haiku-20241022",
    "claude-3-opus-20240229",
    "claude-3-sonnet-20240229",
    "claude-3-haiku-20240307",
  ],
  google: [
    "gemini-2.0-flash-exp",
    "gemini-1.5-pro",
    "gemini-1.5-flash",
  ],
  ollama: [
    "llama3.2",
    "llama3.1",
    "mistral",
    "qwen2.5",
    "deepseek-r1",
  ],
  opencode: [],
  custom: [],
}

export function ModelSelector({ currentProvider, currentModel, onProviderChange, onModelChange }: ModelSelectorProps) {
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const [dynamicModels, setDynamicModels] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Determine which models to show
  const staticModels = PROVIDER_MODELS[currentProvider] || []
  const models = dynamicModels.length > 0 ? dynamicModels : staticModels

  // Fetch models when provider changes to custom, opencode, or ollama
  useEffect(() => {
    if (currentProvider === "custom" || currentProvider === "ollama" || currentProvider === "opencode") {
      fetchModels()
    } else {
      setDynamicModels([])
      setError(null)
    }
  }, [currentProvider])

  const fetchModels = async () => {
    setIsLoading(true)
    setError(null)

    try {
      if (currentProvider === "custom") {
        if (!llmConfig.customEndpoint) {
          setError("Custom endpoint not configured")
          setIsLoading(false)
          return
        }
        const modelList = await fetchCustomModels(llmConfig.customEndpoint, llmConfig.apiKey)
        const modelIds = modelList.map((m) => m.id)
        setDynamicModels(modelIds)

        // If current model is not in the list, select the first one
        if (modelIds.length > 0 && !modelIds.includes(currentModel)) {
          onModelChange(modelIds[0])
        }
      } else if (currentProvider === "ollama") {
        if (!llmConfig.ollamaUrl) {
          setError("Ollama URL not configured")
          setIsLoading(false)
          return
        }
        const modelList = await fetchOllamaModels(llmConfig.ollamaUrl)
        const modelIds = modelList.map((m) => m.id)
        setDynamicModels(modelIds)

        // If current model is not in the list, select the first one
        if (modelIds.length > 0 && !modelIds.includes(currentModel)) {
          onModelChange(modelIds[0])
        }
      } else if (currentProvider === "opencode") {
        const url = (llmConfig.opencodeUrl || "http://127.0.0.1:4096").replace(/\/$/, "")
        const modelList = await fetchCustomModels(url, llmConfig.apiKey)
        const modelIds = modelList.map((m) => m.id)
        setDynamicModels(modelIds)

        if (modelIds.length > 0 && !modelIds.includes(currentModel)) {
          onModelChange(modelIds[0])
        }
      }
    } catch (err) {
      console.error("Failed to fetch models:", err)
      setError(err instanceof Error ? err.message : "Failed to fetch models")
      // Fall back to static models
      setDynamicModels([])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      {/* Provider selector */}
      <select
        value={currentProvider}
        onChange={(e) => {
          const newProvider = e.target.value
          const defaultModel = PROVIDER_MODELS[newProvider]?.[0] || ""
          onProviderChange(newProvider, defaultModel)
        }}
        className="h-7 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
        aria-label="Select provider"
      >
        {PROVIDERS.map((provider) => (
          <option key={provider.value} value={provider.value}>
            {provider.label}
          </option>
        ))}
      </select>

      {/* Model selector */}
      {models.length > 0 ? (
        <select
          value={currentModel}
          onChange={(e) => onModelChange(e.target.value)}
          className="h-7 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label="Select model"
          disabled={isLoading}
        >
          {models.map((model) => (
            <option key={model} value={model}>
              {model}
            </option>
          ))}
        </select>
      ) : (
        <div className="text-xs text-muted-foreground px-2">
          {currentModel || "No model selected"}
        </div>
      )}

      {/* Refresh button for dynamic providers */}
      {(currentProvider === "custom" || currentProvider === "ollama" || currentProvider === "opencode") && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={fetchModels}
          disabled={isLoading}
          title="Refresh models list"
          aria-label="Refresh models list"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </Button>
      )}

      {/* Error message */}
      {error && (
        <div className="text-xs text-destructive" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}
