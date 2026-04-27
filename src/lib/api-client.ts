// API Client for Cortex REST API
// Frontend utility for making authenticated API requests

const API_BASE_URL = "http://localhost:3000/api"

interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  timestamp: number
}

// Authentication tokens
let accessToken: string | null = null
let refreshToken: string | null = null

// Set authentication tokens
export function setAuthTokens(access: string, refresh: string) {
  accessToken = access
  refreshToken = refresh
  localStorage.setItem("cortex_access_token", access)
  localStorage.setItem("cortex_refresh_token", refresh)
}

// Get authentication tokens
export function getAuthTokens() {
  if (!accessToken) {
    accessToken = localStorage.getItem("cortex_access_token")
    refreshToken = localStorage.getItem("cortex_refresh_token")
  }
  return { accessToken, refreshToken }
}

// Clear authentication tokens
export function clearAuthTokens() {
  accessToken = null
  refreshToken = null
  localStorage.removeItem("cortex_access_token")
  localStorage.removeItem("cortex_refresh_token")
}

// Make authenticated API request
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const { accessToken } = getAuthTokens()

  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  }

  if (accessToken) {
    headers["Authorization"] = `Bearer ${accessToken}`
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })

  if (response.status === 401) {
    // Token expired, try to refresh
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      // Retry request with new token
      return apiRequest(endpoint, options)
    } else {
      clearAuthTokens()
      throw new Error("Authentication required")
    }
  }

  const data: ApiResponse<T> = await response.json()

  if (!data.success) {
    throw new Error(data.error || "API request failed")
  }

  return data.data as T
}

// Refresh access token
async function refreshAccessToken(): Promise<boolean> {
  const { refreshToken } = getAuthTokens()
  if (!refreshToken) return false

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })

    const data: ApiResponse<{
      access_token: string
      refresh_token: string
    }> = await response.json()

    if (data.success && data.data) {
      setAuthTokens(data.data.access_token, data.data.refresh_token)
      return true
    }
  } catch (error) {
    console.error("Token refresh failed:", error)
  }

  return false
}

// Authentication API
export const authApi = {
  async login(email: string, password: string) {
    const data = await apiRequest<{
      access_token: string
      refresh_token: string
      user: { id: string; email: string; role: string }
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    })

    setAuthTokens(data.access_token, data.refresh_token)
    return data.user
  },

  async register(email: string, password: string, name: string) {
    return apiRequest<{ id: string; email: string; role: string }>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ email, password, name }),
      }
    )
  },

  async logout() {
    const { refreshToken } = getAuthTokens()
    if (refreshToken) {
      await apiRequest("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
    }
    clearAuthTokens()
  },
}

// Projects API
export const projectsApi = {
  async list() {
    return apiRequest<Array<{
      id: string
      name: string
      description: string
      created_at: number
    }>>("/projects")
  },

  async get(projectId: string) {
    return apiRequest<{
      id: string
      name: string
      description: string
      owner_id: string
      created_at: number
    }>(`/projects/${projectId}`)
  },

  async create(name: string, description: string, template: string) {
    return apiRequest<{ id: string }>("/projects", {
      method: "POST",
      body: JSON.stringify({ name, description, template }),
    })
  },

  async update(projectId: string, updates: { name?: string; description?: string }) {
    return apiRequest(`/projects/${projectId}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    })
  },

  async delete(projectId: string) {
    return apiRequest(`/projects/${projectId}`, {
      method: "DELETE",
    })
  },
}

// Cortex API
export const CortexApi = {
  async listPages(projectId: string) {
    return apiRequest<Array<{
      path: string
      title: string
      type: string
      updated_at: number
    }>>(`/projects/${projectId}/cortex`)
  },

  async getPage(projectId: string, pagePath: string) {
    return apiRequest<{
      path: string
      title: string
      content: string
      type: string
      metadata: Record<string, any>
    }>(`/projects/${projectId}/cortex/${encodeURIComponent(pagePath)}`)
  },

  async updatePage(
    projectId: string,
    pagePath: string,
    content: string,
    metadata?: Record<string, any>
  ) {
    return apiRequest(`/projects/${projectId}/cortex/${encodeURIComponent(pagePath)}`, {
      method: "PUT",
      body: JSON.stringify({ content, metadata }),
    })
  },

  async deletePage(projectId: string, pagePath: string) {
    return apiRequest(`/projects/${projectId}/cortex/${encodeURIComponent(pagePath)}`, {
      method: "DELETE",
    })
  },
}

// Search API
export const searchApi = {
  async search(projectId: string, query: string) {
    return apiRequest<Array<{
      path: string
      title: string
      score: number
      excerpt: string
    }>>(`/projects/${projectId}/search?q=${encodeURIComponent(query)}`)
  },

  async advancedSearch(
    projectId: string,
    query: string,
    filters: {
      types?: string[]
      tags?: string[]
      dateFrom?: Date
      dateTo?: Date
    }
  ) {
    return apiRequest<Array<{
      path: string
      title: string
      score: number
      excerpt: string
      highlights: string[]
    }>>(`/projects/${projectId}/search/advanced`, {
      method: "POST",
      body: JSON.stringify({ query, filters }),
    })
  },
}

// Ingest API
export const ingestApi = {
  async ingestFile(projectId: string, filePath: string) {
    return apiRequest<{ job_id: string }>(`/projects/${projectId}/ingest`, {
      method: "POST",
      body: JSON.stringify({ file_path: filePath }),
    })
  },

  async getIngestStatus(projectId: string, jobId: string) {
    return apiRequest<{
      status: "running" | "completed" | "failed"
      progress: number
      files_written: string[]
      error?: string
    }>(`/projects/${projectId}/ingest/status/${jobId}`)
  },
}

// Collaboration API
export const collaborationApi = {
  async listCollaborators(projectId: string) {
    return apiRequest<Array<{
      user_id: string
      user_name: string
      role: string
      last_accessed: number
    }>>(`/projects/${projectId}/collaborators`)
  },

  async addCollaborator(projectId: string, email: string, role: string) {
    return apiRequest(`/projects/${projectId}/collaborators`, {
      method: "POST",
      body: JSON.stringify({ email, role }),
    })
  },

  async removeCollaborator(projectId: string, userId: string) {
    return apiRequest(`/projects/${projectId}/collaborators/${userId}`, {
      method: "DELETE",
    })
  },
}

// Webhooks API
export const webhooksApi = {
  async list(projectId: string) {
    return apiRequest<Array<{
      id: string
      url: string
      events: string[]
      is_active: boolean
      created_at: number
    }>>(`/projects/${projectId}/webhooks`)
  },

  async create(projectId: string, url: string, events: string[]) {
    return apiRequest<{ id: string; secret: string }>(`/projects/${projectId}/webhooks`, {
      method: "POST",
      body: JSON.stringify({ url, events }),
    })
  },

  async delete(projectId: string, webhookId: string) {
    return apiRequest(`/projects/${projectId}/webhooks/${webhookId}`, {
      method: "DELETE",
    })
  },
}
