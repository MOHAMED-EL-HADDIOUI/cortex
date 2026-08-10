/**
 * Plugin System for Cortex
 *
 * Allows extending Cortex with custom functionality:
 * - Custom LLM providers
 * - Custom search algorithms
 * - Custom export formats
 * - UI extensions
 * - Workflow automation
 */

export interface Plugin {
  id: string
  name: string
  version: string
  description: string
  author: string
  enabled: boolean

  // Plugin lifecycle hooks
  onLoad?: () => Promise<void>
  onUnload?: () => Promise<void>
  onProjectOpen?: (projectPath: string) => Promise<void>
  onProjectClose?: (projectPath: string) => Promise<void>

  // Feature extensions
  llmProvider?: LLMProviderPlugin
  searchProvider?: SearchProviderPlugin
  exportProvider?: ExportProviderPlugin
  uiExtension?: UIExtensionPlugin
  commandProvider?: CommandProviderPlugin
}

export interface LLMProviderPlugin {
  providerId: string
  providerName: string

  // Required methods
  streamChat: (
    config: any,
    messages: Array<{ role: string; content: string }>,
    callbacks: {
      onToken: (token: string) => void
      onDone: () => void
      onError: (error: Error) => void
    }
  ) => Promise<void>

  // Optional methods
  getModels?: () => Promise<string[]>
  estimateCost?: (inputTokens: number, outputTokens: number) => number
}

export interface SearchProviderPlugin {
  searchId: string
  searchName: string

  search: (
    projectPath: string,
    query: string,
    options?: any
  ) => Promise<Array<{
    path: string
    title: string
    score: number
    excerpt: string
  }>>
}

export interface ExportProviderPlugin {
  formatId: string
  formatName: string
  fileExtension: string

  export: (
    projectPath: string,
    outputPath: string,
    options?: any
  ) => Promise<void>
}

export interface UIExtensionPlugin {
  // Add custom panels
  panels?: Array<{
    id: string
    title: string
    icon: string
    component: React.ComponentType<any>
  }>

  // Add custom menu items
  menuItems?: Array<{
    id: string
    label: string
    icon?: string
    onClick: () => void
  }>

  // Add custom settings
  settings?: Array<{
    id: string
    label: string
    type: "text" | "number" | "boolean" | "select"
    defaultValue: any
    options?: any[]
  }>
}

export interface CommandProviderPlugin {
  commands: Array<{
    id: string
    name: string
    description: string
    execute: (args?: any) => Promise<void>
  }>
}

/**
 * Plugin Manager
 */
class PluginManager {
  private plugins: Map<string, Plugin> = new Map()
  private loadedPlugins: Set<string> = new Set()

  /**
   * Register a plugin
   */
  async registerPlugin(plugin: Plugin): Promise<void> {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin ${plugin.id} is already registered`)
    }

    this.plugins.set(plugin.id, plugin)

    if (plugin.enabled) {
      await this.loadPlugin(plugin.id)
    }
  }

  /**
   * Load a plugin
   */
  async loadPlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)

    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    if (this.loadedPlugins.has(pluginId)) {
      console.warn(`Plugin ${pluginId} is already loaded`)
      return
    }

    try {
      if (plugin.onLoad) {
        await plugin.onLoad()
      }

      this.loadedPlugins.add(pluginId)
      console.log(`Plugin ${pluginId} loaded successfully`)
    } catch (error) {
      console.error("Failed to load plugin %s:", pluginId, error)
      throw error
    }
  }

  /**
   * Unload a plugin
   */
  async unloadPlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)

    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    if (!this.loadedPlugins.has(pluginId)) {
      console.warn(`Plugin ${pluginId} is not loaded`)
      return
    }

    try {
      if (plugin.onUnload) {
        await plugin.onUnload()
      }

      this.loadedPlugins.delete(pluginId)
      console.log(`Plugin ${pluginId} unloaded successfully`)
    } catch (error) {
      console.error("Failed to unload plugin %s:", pluginId, error)
      throw error
    }
  }

  /**
   * Get all plugins
   */
  getPlugins(): Plugin[] {
    return Array.from(this.plugins.values())
  }

  /**
   * Get loaded plugins
   */
  getLoadedPlugins(): Plugin[] {
    return Array.from(this.loadedPlugins)
      .map((id) => this.plugins.get(id))
      .filter((p): p is Plugin => p !== undefined)
  }

  /**
   * Get plugins by type
   */
  getLLMProviders(): LLMProviderPlugin[] {
    return this.getLoadedPlugins()
      .filter((p) => p.llmProvider)
      .map((p) => p.llmProvider!)
  }

  getSearchProviders(): SearchProviderPlugin[] {
    return this.getLoadedPlugins()
      .filter((p) => p.searchProvider)
      .map((p) => p.searchProvider!)
  }

  getExportProviders(): ExportProviderPlugin[] {
    return this.getLoadedPlugins()
      .filter((p) => p.exportProvider)
      .map((p) => p.exportProvider!)
  }

  getUIExtensions(): UIExtensionPlugin[] {
    return this.getLoadedPlugins()
      .filter((p) => p.uiExtension)
      .map((p) => p.uiExtension!)
  }

  getCommandProviders(): CommandProviderPlugin[] {
    return this.getLoadedPlugins()
      .filter((p) => p.commandProvider)
      .map((p) => p.commandProvider!)
  }

  /**
   * Enable a plugin
   */
  async enablePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)

    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    plugin.enabled = true
    await this.loadPlugin(pluginId)
  }

  /**
   * Disable a plugin
   */
  async disablePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId)

    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`)
    }

    plugin.enabled = false
    await this.unloadPlugin(pluginId)
  }

  /**
   * Trigger project open event
   */
  async triggerProjectOpen(projectPath: string): Promise<void> {
    for (const plugin of this.getLoadedPlugins()) {
      if (plugin.onProjectOpen) {
        try {
          await plugin.onProjectOpen(projectPath)
        } catch (error) {
          console.error("Plugin %s failed on project open:", plugin.id, error)
        }
      }
    }
  }

  /**
   * Trigger project close event
   */
  async triggerProjectClose(projectPath: string): Promise<void> {
    for (const plugin of this.getLoadedPlugins()) {
      if (plugin.onProjectClose) {
        try {
          await plugin.onProjectClose(projectPath)
        } catch (error) {
          console.error("Plugin %s failed on project close:", plugin.id, error)
        }
      }
    }
  }
}

// Singleton instance
export const pluginManager = new PluginManager()

/**
 * Example plugin: Custom LLM Provider
 */
export const exampleLLMPlugin: Plugin = {
  id: "custom-llm-provider",
  name: "Custom LLM Provider",
  version: "1.0.0",
  description: "Example custom LLM provider plugin",
  author: "Cortex Team",
  enabled: false,

  llmProvider: {
    providerId: "custom",
    providerName: "Custom Provider",

    streamChat: async (config, messages, callbacks) => {
      // Custom implementation
      callbacks.onToken("Example token")
      callbacks.onDone()
    },

    getModels: async () => {
      return ["custom-model-1", "custom-model-2"]
    },

    estimateCost: (inputTokens, outputTokens) => {
      return (inputTokens * 0.001 + outputTokens * 0.002) / 1000
    },
  },
}

/**
 * Example plugin: Custom Search Provider
 */
export const exampleSearchPlugin: Plugin = {
  id: "semantic-search",
  name: "Semantic Search",
  version: "1.0.0",
  description: "Semantic search using embeddings",
  author: "Cortex Team",
  enabled: false,

  searchProvider: {
    searchId: "semantic",
    searchName: "Semantic Search",

    search: async (projectPath, query, options) => {
      // Custom semantic search implementation
      return []
    },
  },
}

/**
 * Load plugins from configuration
 */
export async function loadPluginsFromConfig(): Promise<void> {
  try {
    const configStr = localStorage.getItem("cortex_plugins")
    if (!configStr) return
    const config = JSON.parse(configStr) as string[]
    
    // In a real app we would dynamically import. For now we will enable registered plugins
    // that are in the config array.
    for (const pluginId of config) {
      if (pluginManager.getPlugins().find(p => p.id === pluginId)) {
        await pluginManager.enablePlugin(pluginId)
      }
    }
  } catch (err) {
    console.error("Failed to load plugin configuration:", err)
  }
}

/**
 * Save plugin configuration
 */
export async function savePluginConfig(): Promise<void> {
  try {
    const enabledPlugins = pluginManager.getLoadedPlugins().map(p => p.id)
    localStorage.setItem("cortex_plugins", JSON.stringify(enabledPlugins))
  } catch (err) {
    console.error("Failed to save plugin configuration:", err)
  }
}
