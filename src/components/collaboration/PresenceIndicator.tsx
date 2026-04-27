/**
 * Presence Indicator Component
 *
 * Displays avatars and status of active collaborators.
 * Shows user names, colors, and current cursor positions.
 *
 * @component
 */

import React from 'react'
import { Collaborator } from '@/lib/collaboration-client'

interface PresenceIndicatorProps {
  collaborators: Collaborator[]
  maxVisible?: number
}

export const PresenceIndicator: React.FC<PresenceIndicatorProps> = ({
  collaborators,
  maxVisible = 5
}) => {
  const visibleCollaborators = collaborators.slice(0, maxVisible)
  const remainingCount = Math.max(0, collaborators.length - maxVisible)

  if (collaborators.length === 0) {
    return (
      <div className="text-sm text-gray-500 dark:text-gray-400">
        No active collaborators
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {/* Avatar Stack */}
      <div className="flex -space-x-2">
        {visibleCollaborators.map((collaborator) => (
          <div
            key={collaborator.userId}
            className="relative"
            title={collaborator.userName}
          >
            <div
              className="w-8 h-8 rounded-full border-2 border-white dark:border-gray-900 flex items-center justify-center text-white text-sm font-medium"
              style={{ backgroundColor: collaborator.color }}
            >
              {getInitials(collaborator.userName)}
            </div>
            {/* Active indicator */}
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-white dark:border-gray-900 rounded-full" />
          </div>
        ))}
        {remainingCount > 0 && (
          <div className="w-8 h-8 rounded-full border-2 border-white dark:border-gray-900 bg-gray-300 dark:bg-gray-700 flex items-center justify-center text-xs font-medium">
            +{remainingCount}
          </div>
        )}
      </div>

      {/* Collaborator List */}
      <div className="space-y-1">
        {visibleCollaborators.map((collaborator) => (
          <div
            key={collaborator.userId}
            className="flex items-center gap-2 p-2 rounded hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <div
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: collaborator.color }}
            />
            <span className="text-sm flex-1">{collaborator.userName}</span>
            {collaborator.cursor && (
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Line {collaborator.cursor.line}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// Helper function to get user initials
function getInitials(name: string): string {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}
