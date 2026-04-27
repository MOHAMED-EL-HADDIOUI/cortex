/**
 * Activity Feed Component
 *
 * Shows real-time activity stream of collaboration events.
 * Displays file edits, comments, and user actions.
 *
 * @component
 */

import React, { useEffect, useState } from 'react'
import { useAuditStore } from '@/stores/audit-store'

interface ActivityEvent {
  id: string
  type: 'edit' | 'comment' | 'join' | 'leave'
  userId: string
  userName: string
  timestamp: number
  details: string
}

interface ActivityFeedProps {
  projectPath: string
  maxEvents?: number
}

export const ActivityFeed: React.FC<ActivityFeedProps> = ({
  projectPath,
  maxEvents = 50
}) => {
  const [events, setEvents] = useState<ActivityEvent[]>([])
  const auditEntries = useAuditStore((s) => s.entries)

  useEffect(() => {
    // Map real audit entries to activity events
    const mapped: ActivityEvent[] = auditEntries
      .filter((e) => !projectPath || (e.details?.path && (e.details.path as string).includes(projectPath.split('/').pop() || '')))
      .slice(-maxEvents)
      .reverse()
      .map((entry, i) => {
        const actionType = entry.action === 'file.create' || entry.action === 'file.update'
          ? 'edit' as const
          : entry.action === 'user.login'
            ? 'join' as const
            : entry.action === 'user.logout'
              ? 'leave' as const
              : 'comment' as const

        return {
          id: entry.id || `audit-${i}`,
          type: actionType,
          userId: String(entry.userId || 'local'),
          userName: String(entry.userId || 'You'),
          timestamp: entry.timestamp,
          details: `${entry.action}${entry.details?.path ? ` — ${String(entry.details.path).split('/').pop()}` : ''}`,
        }
      })

    setEvents(mapped.length > 0 ? mapped : [
      {
        id: 'placeholder',
        type: 'join',
        userId: 'local',
        userName: 'You',
        timestamp: Date.now(),
        details: 'started session'
      }
    ])
  }, [projectPath, auditEntries, maxEvents])

  if (events.length === 0) {
    return (
      <div className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
        No recent activity
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {events.map((event) => (
        <div
          key={event.id}
          className="flex gap-3 p-2 rounded hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          {/* Event Icon */}
          <div className="flex-shrink-0 mt-1">
            {getEventIcon(event.type)}
          </div>

          {/* Event Details */}
          <div className="flex-1 min-w-0">
            <p className="text-sm">
              <span className="font-medium">{event.userName}</span>{' '}
              <span className="text-gray-600 dark:text-gray-400">
                {event.details}
              </span>
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {formatTimestamp(event.timestamp)}
            </p>
          </div>
        </div>
      ))}
    </div>
  )
}

function getEventIcon(type: ActivityEvent['type']): React.ReactNode {
  switch (type) {
    case 'edit':
      return (
        <svg className="w-4 h-4 text-blue-500" fill="currentColor" viewBox="0 0 20 20">
          <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
        </svg>
      )
    case 'comment':
      return (
        <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
        </svg>
      )
    case 'join':
      return (
        <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
          <path d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6zM16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z" />
        </svg>
      )
    case 'leave':
      return (
        <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
          <path d="M11 6a3 3 0 11-6 0 3 3 0 016 0zM14 17a6 6 0 00-12 0h12zM13 8a1 1 0 100 2h4a1 1 0 100-2h-4z" />
        </svg>
      )
  }
}

function formatTimestamp(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'just now'
}
