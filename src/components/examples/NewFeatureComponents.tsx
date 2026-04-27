// Example UI Components for New Features

import React, { useState, useEffect } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { useAuditStore } from "@/stores/audit-store"
import { useAnalyticsStore } from "@/stores/analytics-store"
import { usePermissionsStore } from "@/stores/permissions-store"
import {
  getFileVersions,
  restoreVersion,
  diffVersions
} from "@/lib/version-control"
import {
  createBackup,
  listBackups,
  restoreBackup
} from "@/lib/backup"
import {
  advancedSearch
} from "@/lib/advanced-search"
import {
  loadSavedSearches,
  saveSearch
} from "@/lib/saved-searches"
import { exportCortex } from "@/lib/export"
import { pluginManager } from "@/lib/plugin-system"

/**
 * Version History Panel
 */
export function VersionHistoryPanel({ filePath }: { filePath: string }) {
  const { project } = useCortexStore()
  const [versions, setVersions] = useState([])
  const [selectedVersion, setSelectedVersion] = useState(null)
  const [diff, setDiff] = useState(null)

  useEffect(() => {
    if (project && filePath) {
      getFileVersions(project.path, filePath).then(setVersions)
    }
  }, [project, filePath])

  const handleRestore = async (versionId: string) => {
    if (confirm("Restore this version? Current version will be backed up.")) {
      await restoreVersion(project.path, filePath, versionId)
      alert("Version restored successfully")
    }
  }

  const handleCompare = (v1, v2) => {
    const diff = diffVersions(v1, v2)
    setDiff(diff)
  }

  return (
    <div className="version-history-panel">
      <h2>Version History</h2>
      <div className="versions-list">
        {versions.map((version) => (
          <div key={version.id} className="version-item">
            <div className="version-info">
              <span className="version-date">
                {new Date(version.timestamp).toLocaleString()}
              </span>
              <span className="version-author">{version.author}</span>
              <span className="version-message">{version.message}</span>
            </div>
            <div className="version-actions">
              <button onClick={() => setSelectedVersion(version)}>
                View
              </button>
              <button onClick={() => handleRestore(version.id)}>
                Restore
              </button>
            </div>
          </div>
        ))}
      </div>

      {selectedVersion && (
        <div className="version-preview">
          <h3>Version Preview</h3>
          <pre>{selectedVersion.content}</pre>
        </div>
      )}

      {diff && (
        <div className="version-diff">
          <h3>Changes</h3>
          <div className="diff-stats">
            <span className="additions">+{diff.additions}</span>
            <span className="deletions">-{diff.deletions}</span>
          </div>
          <div className="diff-content">
            {diff.changes.map((change, i) => (
              <div key={i} className={`diff-line diff-${change.type}`}>
                <span className="line-number">{change.lineNumber}</span>
                <span className="line-content">{change.content}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Advanced Search Panel
 */
export function AdvancedSearchPanel() {
  const { project } = useCortexStore()
  const [query, setQuery] = useState("")
  const [filters, setFilters] = useState({})
  const [booleanMode, setBooleanMode] = useState(false)
  const [results, setResults] = useState([])
  const [savedSearches, setSavedSearches] = useState([])

  useEffect(() => {
    if (project) {
      loadSavedSearches(project.path).then(setSavedSearches)
    }
  }, [project])

  const handleSearch = async () => {
    const results = await advancedSearch(project.path, {
      query,
      filters,
      booleanMode,
      maxResults: 50,
    })
    setResults(results)
  }

  const handleSaveSearch = async () => {
    const name = prompt("Enter search name:")
    if (name) {
      await saveSearch(project.path, {
        name,
        query,
        filters,
        booleanMode,
      })
      const updated = await loadSavedSearches(project.path)
      setSavedSearches(updated)
    }
  }

  return (
    <div className="advanced-search-panel">
      <div className="search-input">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search query..."
        />
        <label>
          <input
            type="checkbox"
            checked={booleanMode}
            onChange={(e) => setBooleanMode(e.target.checked)}
          />
          Boolean mode (AND/OR/NOT)
        </label>
      </div>

      <div className="search-filters">
        <h3>Filters</h3>
        <FilterPanel filters={filters} onChange={setFilters} />
      </div>

      <div className="search-actions">
        <button onClick={handleSearch}>Search</button>
        <button onClick={handleSaveSearch}>Save Search</button>
      </div>

      <div className="saved-searches">
        <h3>Saved Searches</h3>
        {savedSearches.map((search) => (
          <div
            key={search.id}
            className="saved-search-item"
            onClick={() => {
              setQuery(search.query)
              setFilters(search.filters || {})
              setBooleanMode(search.booleanMode || false)
            }}
          >
            <span className="search-name">{search.name}</span>
            <span className="search-count">Used {search.useCount} times</span>
          </div>
        ))}
      </div>

      <div className="search-results">
        <h3>Results ({results.length})</h3>
        {results.map((result) => (
          <div key={result.path} className="search-result">
            <h4>{result.title}</h4>
            <p className="result-excerpt">{result.excerpt}</p>
            <div className="result-highlights">
              {result.highlights.map((h, i) => (
                <span key={i} className="highlight">
                  {h}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Backup Management Panel
 */
export function BackupManagementPanel() {
  const { project } = useCortexStore()
  const [backups, setBackups] = useState([])
  const [intervalHours, setIntervalHours] = useState(24)

  useEffect(() => {
    if (project) {
      listBackups(project.path).then(setBackups)
    }
  }, [project])

  const handleCreateBackup = async () => {
    const description = prompt("Enter backup description (optional):")
    await createBackup(project.path, project.name, { description })
    const updated = await listBackups(project.path)
    setBackups(updated)
  }

  const handleRestore = async (backupId: string) => {
    if (
      confirm(
        "Restore this backup? Current state will be backed up first."
      )
    ) {
      await restoreBackup(project.path, backupId)
      alert("Backup restored successfully")
    }
  }

  return (
    <div className="backup-management-panel">
      <h2>Backup & Restore</h2>

      <div className="backup-actions">
        <button onClick={handleCreateBackup}>Create Backup Now</button>
      </div>

      <div className="backup-schedule">
        <h3>Automatic Backups</h3>
        <label>
          Interval (hours):
          <input
            type="number"
            value={intervalHours}
            onChange={(e) => setIntervalHours(Number(e.target.value))}
          />
        </label>
        <button>Schedule</button>
      </div>

      <div className="backups-list">
        <h3>Available Backups</h3>
        {backups.map((backup) => (
          <div key={backup.id} className="backup-item">
            <div className="backup-info">
              <span className="backup-date">
                {new Date(backup.timestamp).toLocaleString()}
              </span>
              <span className="backup-size">
                {(backup.size / 1024 / 1024).toFixed(2)} MB
              </span>
              <span className="backup-files">{backup.fileCount} files</span>
              {backup.description && (
                <span className="backup-description">
                  {backup.description}
                </span>
              )}
            </div>
            <div className="backup-actions">
              <button onClick={() => handleRestore(backup.id)}>
                Restore
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Analytics Dashboard
 */
export function AnalyticsDashboard() {
  const { project } = useCortexStore()
  const analytics = useAnalyticsStore()

  useEffect(() => {
    if (project) {
      analytics.loadMetrics(project.path)
    }
  }, [project])

  if (!analytics.metrics) {
    return <div>Loading analytics...</div>
  }

  const { metrics } = analytics

  return (
    <div className="analytics-dashboard">
      <h2>Analytics Dashboard</h2>

      <div className="metrics-grid">
        <div className="metric-card">
          <h3>Total Queries</h3>
          <div className="metric-value">{metrics.totalQueries}</div>
          <div className="metric-trend">
            {metrics.queriesPerDay.toFixed(1)} per day
          </div>
        </div>

        <div className="metric-card">
          <h3>Total Cost</h3>
          <div className="metric-value">${metrics.totalCost.toFixed(4)}</div>
        </div>

        <div className="metric-card">
          <h3>Total Tokens</h3>
          <div className="metric-value">
            {(metrics.totalTokens / 1000).toFixed(1)}K
          </div>
        </div>

        <div className="metric-card">
          <h3>Active Users</h3>
          <div className="metric-value">{metrics.activeUsers}</div>
        </div>
      </div>

      <div className="charts">
        <div className="chart">
          <h3>Query Trend</h3>
          <LineChart data={metrics.queryTrend} />
        </div>

        <div className="chart">
          <h3>Cost Trend</h3>
          <LineChart data={metrics.costTrend} />
        </div>
      </div>

      <div className="top-users">
        <h3>Top Users</h3>
        {metrics.topUsers.map((user) => (
          <div key={user.userId} className="user-item">
            <span>{user.userId}</span>
            <span>{user.actionCount} actions</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Plugin Manager Panel
 */
export function PluginManagerPanel() {
  const [plugins, setPlugins] = useState([])

  useEffect(() => {
    setPlugins(pluginManager.getPlugins())
  }, [])

  const handleToggle = async (pluginId: string, enabled: boolean) => {
    if (enabled) {
      await pluginManager.enablePlugin(pluginId)
    } else {
      await pluginManager.disablePlugin(pluginId)
    }
    setPlugins(pluginManager.getPlugins())
  }

  return (
    <div className="plugin-manager-panel">
      <h2>Plugin Manager</h2>

      <div className="plugins-list">
        {plugins.map((plugin) => (
          <div key={plugin.id} className="plugin-item">
            <div className="plugin-info">
              <h3>{plugin.name}</h3>
              <p>{plugin.description}</p>
              <span className="plugin-version">v{plugin.version}</span>
              <span className="plugin-author">by {plugin.author}</span>
            </div>
            <div className="plugin-actions">
              <label>
                <input
                  type="checkbox"
                  checked={plugin.enabled}
                  onChange={(e) =>
                    handleToggle(plugin.id, e.target.checked)
                  }
                />
                Enabled
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Audit Log Viewer
 */
export function AuditLogViewer() {
  const { project } = useCortexStore()
  const audit = useAuditStore()

  useEffect(() => {
    if (project) {
      audit.loadAuditLogs(project.path)
    }
  }, [project])

  return (
    <div className="audit-log-viewer">
      <h2>Audit Log</h2>

      <div className="audit-filters">
        <select
          onChange={(e) =>
            audit.setFilters({ action: e.target.value as any })
          }
        >
          <option value="">All Actions</option>
          <option value="file.create">File Create</option>
          <option value="file.update">File Update</option>
          <option value="file.delete">File Delete</option>
          <option value="ingest.complete">Ingest Complete</option>
          <option value="query.execute">Query Execute</option>
        </select>
      </div>

      <div className="audit-entries">
        {audit.entries.map((entry) => (
          <div key={entry.id} className="audit-entry">
            <span className="entry-timestamp">
              {new Date(entry.timestamp).toLocaleString()}
            </span>
            <span className="entry-action">{entry.action}</span>
            <span className="entry-user">{entry.userId}</span>
            <span
              className={`entry-status ${entry.success ? "success" : "error"}`}
            >
              {entry.success ? "✓" : "✗"}
            </span>
            {entry.duration && (
              <span className="entry-duration">{entry.duration}ms</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
