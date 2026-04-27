/**
 * Collaboration Panel Component
 *
 * Main panel for real-time collaboration features.
 * Shows active collaborators, activity feed, and collaboration settings.
 *
 * @component
 * @example
 * ```tsx
 * <CollaborationPanel
 *   projectPath={currentProject.path}
 *   isOpen={collaborationPanelOpen}
 *   onClose={() => setCollaborationPanelOpen(false)}
 * />
 * ```
 */

import React, { useEffect, useState } from 'react'
import { CollaborationClient, Collaborator } from '@/lib/collaboration-client'
import { useCortexStore } from '@/stores/cortex-store'
import { PresenceIndicator } from './PresenceIndicator'
import { ActivityFeed } from './ActivityFeed'
import { CollaborationSettings } from './CollaborationSettings'

interface CollaborationPanelProps {
  projectPath: string
  isOpen: boolean
  onClose: () => void
}

export const CollaborationPanel: React.FC<CollaborationPanelProps> = ({
  projectPath,
  isOpen,
  onClose
}) => {
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [client, setClient] = useState<CollaborationClient | null>(null)
  const { project } = useCortexStore()

  useEffect(() => {
    if (!isOpen || !project) return

    // Initialize collaboration client
    const collaborationClient = new CollaborationClient(
      project.id,
      'main', // Document ID (could be current file path)
      getCurrentUserId()
    )

    // Connect to WebSocket server
    collaborationClient.connect()
      .then(() => {
        setIsConnected(true)
        setClient(collaborationClient)
      })
      .catch((error) => {
        console.error('Failed to connect to collaboration server:', error)
      })

    // Listen for collaborator updates
    collaborationClient.on('presence', (message) => {
      setCollaborators(message.collaborators)
    })

    // Cleanup on unmount
    return () => {
      collaborationClient.disconnect()
    }
  }, [isOpen, project])

  if (!isOpen) return null

  return (
    <div className="collaboration-panel fixed right-0 top-0 h-full w-80 bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 shadow-lg z-50">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-800">
        <h2 className="text-lg font-semibold">Collaboration</h2>
        <button
          onClick={onClose}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded"
          aria-label="Close collaboration panel"
        >
          ×
        </button>
      </div>

      {/* Connection Status */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-green-500' : 'bg-red-500'
            }`}
          />
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {isConnected ? 'Connected' : 'Disconnected'}
          </span>
        </div>
      </div>

      {/* Active Collaborators */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-800">
        <h3 className="text-sm font-medium mb-3">
          Active Users ({collaborators.length})
        </h3>
        <PresenceIndicator collaborators={collaborators} />
      </div>

      {/* Activity Feed */}
      <div className="flex-1 overflow-y-auto p-4">
        <h3 className="text-sm font-medium mb-3">Recent Activity</h3>
        <ActivityFeed projectPath={projectPath} />
      </div>

      {/* Settings */}
      <div className="p-4 border-t border-gray-200 dark:border-gray-800">
        <CollaborationSettings
          isConnected={isConnected}
          onToggle={(enabled) => {
            if (enabled) {
              client?.connect()
            } else {
              client?.disconnect()
            }
          }}
        />
      </div>
    </div>
  )
}

// Helper function to get current user ID
function getCurrentUserId(): string {
  // Use a persistent ID stored in localStorage — seeded from a readable username
  let userId = localStorage.getItem('cortex_user_id')
  if (!userId) {
    // Generate a human-readable ID based on OS user or random
    const osUser = typeof navigator !== 'undefined' ? navigator.userAgent.split(/[()]/)[1]?.split(';')[0]?.trim() : null
    const base = osUser || 'User'
    userId = `${base}_${Math.random().toString(36).substr(2, 6)}`
    localStorage.setItem('cortex_user_id', userId)
  }
  return userId
}
