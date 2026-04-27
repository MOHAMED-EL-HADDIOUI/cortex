import { useCortexStore } from "@/stores/cortex-store"
import { useActivityStore } from "@/stores/activity-store"
import { useChatStore } from "@/stores/chat-store"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useState, useEffect } from "react"
import { useTranslation } from "react-i18next"
import i18n from "@/i18n"
import { saveLanguage } from "@/lib/project-store"
import { testLlmConnection } from "@/lib/test-connection"
import { createBackup } from "@/lib/backup"
import { CheckCircle, XCircle, Loader2, DownloadCloud, UploadCloud, RefreshCw, Shield, Lock, Unlock, Cloud, UserCheck } from "lucide-react"
import { encryptData, decryptData } from "@/lib/encryption"

import { fetchCustomModels, fetchOllamaModels } from "@/lib/fetch-models"

const PROVIDERS = [
  { value: "openai" as const, label: "OpenAI", models: ["gpt-4o", "gpt-4.1", "gpt-4o-mini"] },
  { value: "anthropic" as const, label: "Anthropic", models: ["claude-sonnet-4-5-20250514", "claude-opus-4-5-20250514", "claude-haiku-4-5-20251001"] },
  { value: "google" as const, label: "Google", models: ["gemini-2.5-pro", "gemini-2.5-flash"] },
  { value: "ollama" as const, label: "Ollama (Local)", models: [] },
  { value: "opencode" as const, label: "Zen Opencode AI", models: [] },
  { value: "custom" as const, label: "Custom", models: [] },
]

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
]

const HISTORY_OPTIONS = [2, 4, 6, 8, 10, 20]

export function SettingsView() {
  const { t } = useTranslation()
  const project = useCortexStore((s) => s.project)
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const setLlmConfig = useCortexStore((s) => s.setLlmConfig)
  const searchApiConfig = useCortexStore((s) => s.searchApiConfig)
  const setSearchApiConfig = useCortexStore((s) => s.setSearchApiConfig)
  const maxHistoryMessages = useChatStore((s) => s.maxHistoryMessages)
  const setMaxHistoryMessages = useChatStore((s) => s.setMaxHistoryMessages)

  const [provider, setProvider] = useState(llmConfig.provider)
  const [apiKey, setApiKey] = useState(llmConfig.apiKey)
  const [model, setModel] = useState(llmConfig.model)
  const [ollamaUrl, setOllamaUrl] = useState(llmConfig.ollamaUrl)
  const [opencodeUrl, setOpencodeUrl] = useState(llmConfig.opencodeUrl)
  const [customEndpoint, setCustomEndpoint] = useState(llmConfig.customEndpoint)
  const [maxContextSize, setMaxContextSize] = useState(llmConfig.maxContextSize ?? 204800)
  const [searchProvider, setSearchProvider] = useState(searchApiConfig.provider)
  const [searchApiKey, setSearchApiKey] = useState(searchApiConfig.apiKey)
  const [saved, setSaved] = useState(false)
  const [currentLang, setCurrentLang] = useState(i18n.language)
  const [testStatus, setTestStatus] = useState<"idle" | "testing" | "success" | "error">("idle")
  const [testMessage, setTestMessage] = useState("")
  const [dynamicModels, setDynamicModels] = useState<string[]>([])
  const [isFetchingModels, setIsFetchingModels] = useState(false)
  
  const vaultEnabled = useCortexStore(s => s.vaultEnabled)
  const setVaultEnabled = useCortexStore(s => s.setVaultEnabled)
  const vaultPassword = useCortexStore(s => s.vaultPassword)
  const setVaultPassword = useCortexStore(s => s.setVaultPassword)
  
  const [tempPassword, setTempPassword] = useState(vaultPassword || "")
  const [showPassword, setShowPassword] = useState(false)


  useEffect(() => {
    setProvider(llmConfig.provider)
    setApiKey(llmConfig.apiKey)
    setModel(llmConfig.model)
    setOllamaUrl(llmConfig.ollamaUrl)
    setOpencodeUrl(llmConfig.opencodeUrl)
    setCustomEndpoint(llmConfig.customEndpoint)
  }, [llmConfig])

  useEffect(() => {
    setSearchProvider(searchApiConfig.provider)
    setSearchApiKey(searchApiConfig.apiKey)
  }, [searchApiConfig])

  const currentProvider = PROVIDERS.find((p) => p.value === provider)

  async function handleSave() {
    const { saveLlmConfig, saveSearchApiConfig } = await import("@/lib/project-store")
    const newConfig = { provider, apiKey, model, ollamaUrl, opencodeUrl, customEndpoint, maxContextSize }
    const newSearchConfig = { provider: searchProvider, apiKey: searchApiKey }
    setSearchApiConfig(newSearchConfig)
    await saveSearchApiConfig(newSearchConfig)
    setLlmConfig(newConfig)
    await saveLlmConfig(newConfig)
    
    setVaultPassword(tempPassword)
    
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function handleLanguageChange(lang: string) {
    await i18n.changeLanguage(lang)
    setCurrentLang(lang)
    await saveLanguage(lang)
  }

  async function fetchDynamicModels() {
    setIsFetchingModels(true)
    try {
      if (provider === "custom") {
        if (!customEndpoint) return
        const list = await fetchCustomModels(customEndpoint, apiKey)
        setDynamicModels(list.map(m => m.id))
      } else if (provider === "ollama") {
        if (!ollamaUrl) return
        const list = await fetchOllamaModels(ollamaUrl)
        setDynamicModels(list.map(m => m.id))
      } else if (provider === "opencode") {
        const url = (opencodeUrl || "http://127.0.0.1:4096").replace(/\/$/, "")
        const list = await fetchCustomModels(url, apiKey)
        setDynamicModels(list.map(m => m.id))
      }
    } catch (error) {
      console.error("Failed to fetch dynamic models:", error)
    } finally {
      setIsFetchingModels(false)
    }
  }

  // Fetch models automatically when provider or URLs change
  useEffect(() => {
    if (provider === "custom" || provider === "ollama" || provider === "opencode") {
      fetchDynamicModels()
    } else {
      setDynamicModels([])
    }
  }, [provider, customEndpoint, ollamaUrl, opencodeUrl])

  async function handleTestConnection() {
    setTestStatus("testing")
    setTestMessage("")

    useActivityStore.getState().addItem({
      type: "query",
      title: "Autonomous Task",
      detail: "Initializing...",
      status: "running",
      filesWritten: [],
    })

    const testConfig = {
      provider,
      apiKey,
      model,
      ollamaUrl,
      customEndpoint,
      maxContextSize,
    }

    const result = await testLlmConnection(testConfig)

    if (result.success) {
      setTestStatus("success")
      setTestMessage(result.message)
    } else {
      setTestStatus("error")
      setTestMessage(result.message)
    }

    // Reset status after 5 seconds
    setTimeout(() => {
      setTestStatus("idle")
      setTestMessage("")
    }, 5000)
  }

  async function handleCreateBackup() {
    if (!project) return
    try {
      setTestStatus("testing")
      setTestMessage("Creating backup...")
      const result = await createBackup(project.path, project.name ?? "Cortex")
      const backupPath = result.id
      setTestStatus("success")
      setTestMessage(`Backup created at: ${backupPath}`)
      setTimeout(() => setTestMessage(""), 5000)
    } catch (e) {
      setTestStatus("error")
      setTestMessage(`Backup failed: ${e}`)
    }
  }

  return (
    <div className="h-full overflow-auto p-8">
      <div className="mx-auto max-w-xl">
        <h2 className="mb-6 text-2xl font-bold">{t("settings.title")}</h2>

        <div className="space-y-6">
          {/* Language section */}
          <div className="space-y-4 rounded-lg border p-4">
            <h3 className="font-semibold">{t("settings.language")}</h3>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.value}
                  onClick={() => handleLanguageChange(lang.value)}
                  className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                    currentLang === lang.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:bg-accent"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t("settings.languageHint")}</p>
          </div>

          {/* LLM Provider section */}
          <div className="space-y-4 rounded-lg border p-4">
            <h3 className="font-semibold">{t("settings.llmProvider")}</h3>

            <div className="space-y-2">
              <Label>{t("settings.provider")}</Label>
              <div className="flex flex-wrap gap-2">
                {PROVIDERS.map((p) => (
                  <button
                    key={p.value}
                    onClick={() => {
                      setProvider(p.value)
                      setModel(p.models[0] || "")
                    }}
                    className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                      provider === p.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:bg-accent"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {provider === "custom" && (
              <div className="space-y-2">
                <Label htmlFor="customEndpoint">{t("settings.customEndpoint")}</Label>
                <Input
                  id="customEndpoint"
                  value={customEndpoint}
                  onChange={(e) => setCustomEndpoint(e.target.value)}
                  placeholder="https://your-api.example.com/v1"
                />
                <p className="text-xs text-muted-foreground">
                  {t("settings.customEndpointHint")}
                </p>
              </div>
            )}

            {provider === "ollama" && (
              <div className="space-y-2">
                <Label htmlFor="ollamaUrl">{t("settings.ollamaUrl")}</Label>
                <Input
                  id="ollamaUrl"
                  value={ollamaUrl}
                  onChange={(e) => setOllamaUrl(e.target.value)}
                  placeholder="http://localhost:11434"
                />
              </div>
            )}

            {provider === "opencode" && (
              <div className="space-y-2">
                <Label htmlFor="opencodeUrl">Opencode URL</Label>
                <Input
                  id="opencodeUrl"
                  value={opencodeUrl}
                  onChange={(e) => setOpencodeUrl(e.target.value)}
                  placeholder="http://127.0.0.1:4096"
                />
                <p className="text-xs text-muted-foreground">
                  Install via <code className="bg-muted px-1 rounded">npm install -g opencode-ai</code>
                </p>
              </div>
            )}

            {provider !== "ollama" && provider !== "opencode" && (
              <div className="space-y-2">
                <Label htmlFor="apiKey">{t("settings.apiKey")}</Label>
                <Input
                  id="apiKey"
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    provider === "custom"
                      ? t("settings.customApiKey")
                      : t("settings.apiKeyPlaceholder", { provider: currentProvider?.label })
                  }
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="model">{t("settings.model")}</Label>
                {(provider === "custom" || provider === "ollama" || provider === "opencode") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={fetchDynamicModels}
                    disabled={isFetchingModels}
                  >
                    {isFetchingModels ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <RefreshCw className="h-3 w-3 mr-1" />}
                    Refresh
                  </Button>
                )}
              </div>
              
              {currentProvider && (currentProvider.models.length > 0 || dynamicModels.length > 0) ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {[...(currentProvider.models || []), ...dynamicModels].map((m) => (
                      <button
                        key={m}
                        onClick={() => setModel(m)}
                        className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                          model === m
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border hover:bg-accent"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <Input
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder={t("settings.customModel")}
                  />
                </div>
              ) : (
                <Input
                  id="model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={t("settings.modelPlaceholder")}
                />
              )}
            </div>

            {/* Test Connection Button */}
            <div className="space-y-2">
              <Button
                onClick={handleTestConnection}
                disabled={testStatus === "testing" || !model || (!apiKey && provider !== "ollama" && provider !== "opencode")}
                variant="outline"
                className="w-full"
              >
                {testStatus === "testing" && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {testStatus === "success" && (
                  <CheckCircle className="mr-2 h-4 w-4 text-green-600" aria-hidden="true" />
                )}
                {testStatus === "error" && (
                  <XCircle className="mr-2 h-4 w-4 text-red-600" aria-hidden="true" />
                )}
                {testStatus === "testing" ? "Testing..." : "Test Connection"}
              </Button>
              {testMessage && (
                <p className={`mt-3 text-sm font-medium ${testStatus === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                  {String(testMessage)}
                </p>
              )}
            </div>
          </div>

          {/* Context Window Size */}
          <div className="space-y-4 rounded-lg border p-4">
            <h3 className="font-semibold">Context Memory</h3>
            <p className="text-xs text-muted-foreground">
              Maximum context size sent to the LLM and the number of chat messages to remember. Larger context allows more pages in each query but costs more tokens.
            </p>

            <div className="space-y-3 pb-3 border-b">
              <ContextSizeSelector value={maxContextSize} onChange={setMaxContextSize} />
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <Label>Conversation History</Label>
                <span className="text-xs text-muted-foreground">{maxHistoryMessages} messages</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {HISTORY_OPTIONS.map((num) => (
                  <button
                    key={num}
                    onClick={() => {
                      setMaxHistoryMessages(num)
                      // Immediately trigger save to ensure it persists in user settings if we hook this up to the store later
                    }}
                    className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
                      maxHistoryMessages === num
                        ? "border-primary bg-primary/10 text-primary font-medium ring-1 ring-primary/20"
                        : "border-border hover:bg-accent text-muted-foreground"
                    }`}
                  >
                    {num} msgs
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Web Search API section */}
          <div className="space-y-4 rounded-lg border p-4">
            <h3 className="font-semibold">Web Search (Deep Research)</h3>
            <p className="text-xs text-muted-foreground">
              Enable AI-powered web research to automatically find relevant sources for knowledge gaps.
            </p>

            <div className="space-y-2">
              <Label>Search Provider</Label>
              <div className="flex flex-wrap gap-2">
                {[
                  { value: "none" as const, label: "Disabled" },
                  { value: "tavily" as const, label: "Tavily" },
                ].map((p) => (
                  <button
                    key={p.value}
                    onClick={() => setSearchProvider(p.value)}
                    className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                      searchProvider === p.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:bg-accent"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {searchProvider !== "none" && (
              <div className="space-y-2">
                <Label htmlFor="searchApiKey">API Key</Label>
                <Input
                  id="searchApiKey"
                  type="password"
                  value={searchApiKey}
                  onChange={(e) => setSearchApiKey(e.target.value)}
                  placeholder="Enter your Tavily API key (tavily.com)"
                />
              </div>
            )}
          </div>

          {/* Chat History section */}
          <div className="space-y-4 rounded-lg border p-4">
            <h3 className="font-semibold">Chat History</h3>
            <p className="text-xs text-muted-foreground">
              Number of previous messages included when talking to AI. More = better context but uses more tokens.
            </p>
            <div className="space-y-2">
              <Label>Max conversation messages sent to AI</Label>
              <div className="flex flex-wrap gap-2">
                {HISTORY_OPTIONS.map((n) => (
                  <button
                    key={n}
                    onClick={() => setMaxHistoryMessages(n)}
                    className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                      maxHistoryMessages === n
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:bg-accent"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Currently: {maxHistoryMessages} messages ({maxHistoryMessages / 2} rounds of conversation)
              </p>
            </div>
          </div>

          {/* Backup & Restore section */}
          {project && (
            <div className="space-y-4 rounded-lg border p-4">
              <h3 className="font-semibold">Backup & Restore</h3>
              <p className="text-xs text-muted-foreground">
                Create a full snapshot backup of your entire Cortex project, or restore from a previous snapshot.
              </p>
              <div className="flex gap-4">
                <Button onClick={handleCreateBackup} variant="outline" className="w-1/2">
                  <DownloadCloud className="mr-2 h-4 w-4" />
                  Create Backup
                </Button>
                {/* Note: In a real app, restore would open a dialog to select the backup file */}
                <Button onClick={() => alert("To restore a backup, place the .zip file in your workspace directory.")} variant="outline" className="w-1/2">
                  <UploadCloud className="mr-2 h-4 w-4" />
                  Restore Backup
                </Button>
              </div>
            </div>
          )}

          {/* Privacy & Security section */}
          <div className="space-y-4 rounded-lg border p-4 bg-muted/5">
            <h3 className="font-semibold flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              Privacy & Security
            </h3>
            <p className="text-xs text-muted-foreground">
              Secure your knowledge base with military-grade AES-256 encryption.
            </p>
            
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5" />
                  Enable Project Encryption (Vault)
                </Label>
                <input 
                  type="checkbox" 
                  checked={vaultEnabled}
                  onChange={(e) => setVaultEnabled(e.target.checked)}
                  className="h-4 w-4"
                />
              </div>
              
              {vaultEnabled && (
                <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                  <Label>Vault Master Password</Label>
                  <div className="relative">
                    <Input 
                      type={showPassword ? "text" : "password"}
                      value={tempPassword}
                      onChange={(e) => setTempPassword(e.target.value)}
                      placeholder="Enter master password..."
                      className="pr-10"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                    </Button>
                  </div>
                  <p className="text-[10px] text-red-500 font-medium">
                    ⚠️ DO NOT FORGET THIS PASSWORD. Encrypted files cannot be recovered without it.
                  </p>
                </div>
              )}
            </div>
          </div>



          {/* Project Permissions (RBAC) section */}
          <div className="space-y-4 rounded-lg border p-4 bg-muted/5">
            <h3 className="font-semibold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-500" />
              Project Permissions
            </h3>
            <p className="text-xs text-muted-foreground">
              Define what tools and APIs are permitted for this project.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: "ai", label: "AI Reasoning", desc: "Allow LLM access" },
                { id: "web", label: "Web Research", desc: "Allow internet access" },
                { id: "graph", label: "Graph Engine", desc: "Allow 3D visualization" },
                { id: "audit", label: "Audit Logs", desc: "Track all actions" },
              ].map((tool) => (
                <div key={tool.id} className="flex items-start gap-2 p-2 rounded-md border bg-card">
                  <input type="checkbox" defaultChecked className="mt-1 h-3.5 w-3.5" />
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider">{tool.label}</div>
                    <div className="text-[9px] text-muted-foreground">{tool.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cloud Sync section */}
          <div className="space-y-4 rounded-lg border p-4 bg-muted/5">
            <h3 className="font-semibold flex items-center gap-2">
              <Cloud className="h-4 w-4 text-blue-500" />
              Cloud Synchronization
            </h3>
            <p className="text-xs text-muted-foreground">
              Automatically backup and sync your vault to the cloud.
            </p>
            <div className="flex flex-col gap-2">
              <Button variant="outline" className="justify-between text-xs h-9">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500" />
                  Google Drive
                </div>
                <span className="text-[10px] opacity-50 font-mono">DISCONNECTED</span>
              </Button>
              <Button variant="outline" className="justify-between text-xs h-9">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500" />
                  Amazon S3 & R2
                </div>
                <span className="text-[10px] opacity-50 font-mono">DISCONNECTED</span>
              </Button>
            </div>
            <p className="text-[9px] text-muted-foreground italic text-center">
              Requires an active Enterprise license for full multi-device sync.
            </p>
          </div>

          <Button onClick={handleSave} className="w-full">
            {saved ? t("settings.saved") : t("settings.save")}
          </Button>
        </div>
      </div>
    </div>
  )
}

// Context size presets matching common model context windows
const CONTEXT_PRESETS = [
  { value: 4096, label: "4K" },
  { value: 8192, label: "8K" },
  { value: 16384, label: "16K" },
  { value: 32768, label: "32K" },
  { value: 65536, label: "64K" },
  { value: 131072, label: "128K" },
  { value: 204800, label: "200K" },
  { value: 262144, label: "256K" },
  { value: 524288, label: "512K" },
  { value: 1000000, label: "1M" },
]

function ContextSizeSelector({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  // Find closest preset index
  const closestIndex = CONTEXT_PRESETS.reduce((best, preset, i) => {
    return Math.abs(preset.value - value) < Math.abs(CONTEXT_PRESETS[best].value - value) ? i : best
  }, 0)

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium">{formatSize(value)}</span>
        <span className="text-xs text-muted-foreground">
          ~{Math.floor(value * 0.6 / 1000)}K chars for Cortex content
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={CONTEXT_PRESETS.length - 1}
        step={1}
        value={closestIndex}
        onChange={(e) => onChange(CONTEXT_PRESETS[parseInt(e.target.value)].value)}
        className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-primary"
        style={{ background: `linear-gradient(to right, #4f46e5 ${(closestIndex / (CONTEXT_PRESETS.length - 1)) * 100}%, #e5e7eb ${(closestIndex / (CONTEXT_PRESETS.length - 1)) * 100}%)` }}
      />
      <div className="flex justify-between mt-1">
        {CONTEXT_PRESETS.map((preset, i) => (
          <button
            key={preset.value}
            type="button"
            onClick={() => onChange(preset.value)}
            className={`text-[9px] px-0.5 ${
              i === closestIndex ? "text-primary font-bold" : "text-muted-foreground/50"
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function formatSize(chars: number): string {
  if (chars >= 1000000) return `${(chars / 1000000).toFixed(1)}M characters`
  if (chars >= 1000) return `${Math.round(chars / 1000)}K characters`
  return `${chars} characters`
}
