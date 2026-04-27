/**
 * Selection Highlight Component
 *
 * Renders remote user text selections with colored highlights.
 *
 * @component
 */

import React from 'react'
import { Collaborator } from '@/lib/collaboration-client'

interface SelectionHighlightProps {
  collaborators: Collaborator[]
  editorRef: React.RefObject<HTMLElement>
}

export const SelectionHighlight: React.FC<SelectionHighlightProps> = ({
  collaborators,
  editorRef
}) => {
  if (!editorRef.current) return null

  return (
    <div className="selection-overlay absolute inset-0 pointer-events-none z-5">
      {collaborators.map((collaborator) => {
        if (!collaborator.selection) return null

        const { start, end } = collaborator.selection

        // Calculate selection rectangles
        const rects = calculateSelectionRects(
          editorRef.current!,
          start.line,
          start.column,
          end.line,
          end.column
        )

        return (
          <React.Fragment key={collaborator.userId}>
            {rects.map((rect, index) => (
              <div
                key={`${collaborator.userId}-${index}`}
                className="absolute"
                style={{
                  left: `${rect.x}px`,
                  top: `${rect.y}px`,
                  width: `${rect.width}px`,
                  height: `${rect.height}px`,
                  backgroundColor: collaborator.color,
                  opacity: 0.2
                }}
              />
            ))}
          </React.Fragment>
        )
      })}
    </div>
  )
}

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Calculate rectangles for text selection
 */
function calculateSelectionRects(
  editor: HTMLElement,
  startLine: number,
  startColumn: number,
  endLine: number,
  endColumn: number
): Rect[] {
  const rects: Rect[] = []
  const editorRect = editor.getBoundingClientRect()
  const charWidth = 8 // Average character width
  const lineHeight = 20 // Average line height

  try {
    if (startLine === endLine) {
      // Single line selection
      const lineElement = editor.querySelector(`[data-line="${startLine}"]`)
      if (!lineElement) return []

      const lineRect = lineElement.getBoundingClientRect()
      rects.push({
        x: lineRect.left - editorRect.left + (startColumn * charWidth),
        y: lineRect.top - editorRect.top,
        width: (endColumn - startColumn) * charWidth,
        height: lineHeight
      })
    } else {
      // Multi-line selection
      for (let line = startLine; line <= endLine; line++) {
        const lineElement = editor.querySelector(`[data-line="${line}"]`)
        if (!lineElement) continue

        const lineRect = lineElement.getBoundingClientRect()
        const lineText = lineElement.textContent || ''

        let startCol = 0
        let endCol = lineText.length

        if (line === startLine) startCol = startColumn
        if (line === endLine) endCol = endColumn

        rects.push({
          x: lineRect.left - editorRect.left + (startCol * charWidth),
          y: lineRect.top - editorRect.top,
          width: (endCol - startCol) * charWidth,
          height: lineHeight
        })
      }
    }
  } catch (error) {
    console.error('Failed to calculate selection rects:', error)
  }

  return rects
}
