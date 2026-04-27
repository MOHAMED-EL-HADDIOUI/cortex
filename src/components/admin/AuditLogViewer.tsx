/**
 * Audit Log Viewer Component
 *
 * Displays comprehensive audit trail of all system activities.
 * Supports filtering, searching, and exporting for compliance.
 *
 * @component
 */

import React, { useState, useMemo } from 'react'
import { useAuditStore, AuditLog } from '@/stores/audit-store'

interface AuditLogViewerProps {
  projectPath?: string
}

export const AuditLogViewer: React.FC<AuditLogViewerProps> = ({ projectPath }) => {
  const { logs, clearLogs, exportLogs } = useAuditStore()
  const [searchQuery, setSearchQuery] = useState('')
  const [filterAction, setFilterAction] = useState<string>('all')
  const [filterUser, setFilterUser] = useState<string>('all')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')

  // Filter logs
  const filteredLogs = useMemo(() => {
    let filtered = logs

    // Filter by project
    if (projectPath) {
      filtered = filtered.filter(log =>
        log.resource.startsWith(projectPath)
      )
    }

    // Filter by action
    if (filterAction !== 'all') {
      filtered = filtered.filter(log => log.action === filterAction)
    }

    // Filter by user
    if (filterUser !== 'all') {
      filtered = filtered.filter(log => log.userId === filterUser)
    }

    // Filter by date range
    if (dateFrom) {
      const fromTimestamp = new Date(dateFrom).getTime()
      filtered = filtered.filter(log => log.timestamp >= fromTimestamp)
    }
    if (dateTo) {
      const toTimestamp = new Date(dateTo).getTime()
      filtered = filtered.filter(log => log.timestamp <= toTimestamp)
    }

    // Search
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(log =>
        log.action.toLowerCase().includes(query) ||
        log.resource.toLowerCase().includes(query) ||
        log.userId.toLowerCase().includes(query) ||
        JSON.stringify(log.details).toLowerCase().includes(query)
      )
    }

    return filtered.sort((a, b) => b.timestamp - a.timestamp)
  }, [logs, projectPath, filterAction, filterUser, dateFrom, dateTo, searchQuery])

  // Get unique actions and users for filters
  const uniqueActions = useMemo(() =>
    Array.from(new Set(logs.map(log => log.action))),
    [logs]
  )
  const uniqueUsers = useMemo(() =>
    Array.from(new Set(logs.map(log => log.userId))),
    [logs]
  )

  const handleExport = (format: 'json' | 'csv') => {
    exportLogs(filteredLogs, format)
  }

  const handleClearLogs = () => {
    if (confirm('Are you sure you want to clear all audit logs? This cannot be undone.')) {
      clearLogs()
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Audit Log</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            {filteredLogs.length} of {logs.length} entries
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => handleExport('csv')}
            className="px-3 py-1 border border-gray-300 dark:border-gray-700 rounded hover:bg-gray-50 dark:hover:bg-gray-900 text-sm"
          >
            Export CSV
          </button>
          <button
            onClick={() => handleExport('json')}
            className="px-3 py-1 border border-gray-300 dark:border-gray-700 rounded hover:bg-gray-50 dark:hover:bg-gray-900 text-sm"
          >
            Export JSON
          </button>
          <button
            onClick={handleClearLogs}
            className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
          >
            Clear Logs
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Search */}
          <div className="lg:col-span-2">
            <label htmlFor="search" className="block text-sm font-medium mb-1">
              Search
            </label>
            <input
              id="search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search logs..."
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 text-sm"
            />
          </div>

          {/* Action Filter */}
          <div>
            <label htmlFor="action" className="block text-sm font-medium mb-1">
              Action
            </label>
            <select
              id="action"
              value={filterAction}
              onChange={(e) => setFilterAction(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 text-sm"
            >
              <option value="all">All Actions</option>
              {uniqueActions.map(action => (
                <option key={action} value={action}>{action}</option>
              ))}
            </select>
          </div>

          {/* User Filter */}
          <div>
            <label htmlFor="user" className="block text-sm font-medium mb-1">
              User
            </label>
            <select
              id="user"
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 text-sm"
            >
              <option value="all">All Users</option>
              {uniqueUsers.map(user => (
                <option key={user} value={user}>{user}</option>
              ))}
            </select>
          </div>

          {/* Date Range */}
          <div className="lg:col-span-2 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="dateFrom" className="block text-sm font-medium mb-1">
                From
              </label>
              <input
                id="dateFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 text-sm"
              />
            </div>
            <div>
              <label htmlFor="dateTo" className="block text-sm font-medium mb-1">
                To
              </label>
              <input
                id="dateTo"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 text-sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Log Entries */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Timestamp
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Action
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Resource
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-900">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {log.userId}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`
                      px-2 py-1 rounded-full text-xs font-medium
                      ${getActionBadgeColor(log.action)}
                    `}>
                      {log.action}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400 max-w-xs truncate">
                    {log.resource}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                    <details className="cursor-pointer">
                      <summary className="text-blue-600 dark:text-blue-400 hover:underline">
                        View Details
                      </summary>
                      <pre className="mt-2 p-2 bg-gray-100 dark:bg-gray-800 rounded text-xs overflow-x-auto">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredLogs.length === 0 && (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">
            No audit logs found matching your filters.
          </div>
        )}
      </div>
    </div>
  )
}

function getActionBadgeColor(action: string): string {
  if (action.includes('create')) {
    return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
  }
  if (action.includes('update') || action.includes('edit')) {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
  }
  if (action.includes('delete')) {
    return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
  }
  return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
}
