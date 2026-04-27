/**
 * Cursor Overlay Component
 *
 * Renders remote user cursors on top of the editor.
 * Shows cursor position and user name label.
 *
 * @component
 */

import React from 'react'
import { Collaborator } from '@/lib/collaboration-client'

interface CursorOverlayProps {
  collaborators: Collaborator[]
  editorRef: React.RefObject<HTMLElement>
}

export const CursorOverlay: React.FC<CursorOverlayProps> = ({
  collaborators,
  editorRef
}) => {
  if (!editorRef.current) return null

  return (
    <div className="cursor-overlay absolute inset-0 pointer-events-none z-10">
      {collaborators.map((collaborator) => {
        if (!collaborator.cursor) return null

        // Calculate cursor position
        const position = calculateCursorPosition(
          editorRef.current!,
          collaborator.cursor.line,
          collaborator.cursor.column
        )

        if (!position) return null

        return (
          <div
            key={collaborator.userId}
            className="absolute"
            style={{
              left: `${position.x}px`,
              top: `${position.y}px`,
              transform: 'translateX(-1px)'
            }}
          >
            {/* Cursor line */}
            <div
              className="w-0.5 h-5 animate-pulse"
              style={{ backgroundColor: collaborator.color }}
            />

            {/* User name label */}
            <div
              className="absolute top-0 left-2 px-2 py-0.5 rounded text-xs text-white whitespace-nowrap shadow-lg"
              style={{ backgroundColor: collaborator.color }}
            >
              {collaborator.userName}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/**
 * Calculate pixel position of cursor from line/column
 */
function calculateCursorPosition(
  editor: HTMLElement,
  line: number,
  column: number
): { x: number; y: number } | null {
  try {
    // Get editor's bounding rect
    const editorRect = editor.getBoundingClientRect()

    // Find the line element
    const lineElement = editor.querySelector(`[data-line="${line}"]`)
    if (!lineElement) return null

    const lineRect = lineElement.getBoundingClientRect()

    // Estimate column position (rough approximation)
    // In production, use proper text measurement
    const charWidth = 8 // Average character width in pixels
    const x = lineRect.left - editorRect.left + (column * charWidth)
    const y = lineRect.top - editorRect.top

    return { x, y }
  } catch (error) {
    console.error('Failed to calculate cursor position:', error)
    return null
  }
}
