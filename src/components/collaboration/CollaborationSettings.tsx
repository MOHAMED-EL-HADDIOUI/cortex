/**
 * Collaboration Settings Component
 *
 * Settings panel for collaboration features.
 * Allows users to enable/disable collaboration, configure WebSocket URL, etc.
 *
 * @component
 */

import React, { useState } from 'react'

interface CollaborationSettingsProps {
  isConnected: boolean
  onToggle: (enabled: boolean) => void
}

export const CollaborationSettings: React.FC<CollaborationSettingsProps> = ({
  isConnected,
  onToggle
}) => {
  const [wsUrl, setWsUrl] = useState(
    localStorage.getItem('cortex_ws_url') || 'ws://localhost:3000/ws'
  )
  const [showAdvanced, setShowAdvanced] = useState(false)

  const handleSaveWsUrl = () => {
    localStorage.setItem('cortex_ws_url', wsUrl)
    // Reconnect with new URL
    if (isConnected) {
      onToggle(false)
      setTimeout(() => onToggle(true), 100)
    }
  }

  return (
    <div className="space-y-4">
      {/* Enable/Disable Toggle */}
      <div className="flex items-center justify-between">
        <label htmlFor="collaboration-toggle" className="text-sm font-medium">
          Enable Collaboration
        </label>
        <button
          id="collaboration-toggle"
          role="switch"
          aria-checked={isConnected}
          onClick={() => onToggle(!isConnected)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            isConnected ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              isConnected ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Advanced Settings */}
      <div>
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          {showAdvanced ? 'Hide' : 'Show'} Advanced Settings
        </button>

        {showAdvanced && (
          <div className="mt-3 space-y-3">
            {/* WebSocket URL */}
            <div>
              <label htmlFor="ws-url" className="block text-sm font-medium mb-1">
                WebSocket URL
              </label>
              <input
                id="ws-url"
                type="text"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-800 text-sm"
                placeholder="ws://localhost:3000/ws"
              />
              <button
                onClick={handleSaveWsUrl}
                className="mt-2 px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
              >
                Save & Reconnect
              </button>
            </div>

            {/* Auto-reconnect */}
            <div className="flex items-center justify-between">
              <label htmlFor="auto-reconnect" className="text-sm">
                Auto-reconnect
              </label>
              <input
                id="auto-reconnect"
                type="checkbox"
                defaultChecked
                className="rounded"
              />
            </div>

            {/* Show cursor positions */}
            <div className="flex items-center justify-between">
              <label htmlFor="show-cursors" className="text-sm">
                Show cursor positions
              </label>
              <input
                id="show-cursors"
                type="checkbox"
                defaultChecked
                className="rounded"
              />
            </div>

            {/* Show selections */}
            <div className="flex items-center justify-between">
              <label htmlFor="show-selections" className="text-sm">
                Show selections
              </label>
              <input
                id="show-selections"
                type="checkbox"
                defaultChecked
                className="rounded"
              />
            </div>
          </div>
        )}
      </div>

      {/* Connection Info */}
      {isConnected && (
        <div className="text-xs text-gray-500 dark:text-gray-400 pt-2 border-t border-gray-200 dark:border-gray-800">
          Connected to {wsUrl}
        </div>
      )}
    </div>
  )
}
