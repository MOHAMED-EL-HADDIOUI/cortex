// WebSocket Collaboration Client
// Real-time collaboration with presence awareness and Yjs CRDT

import { useEffect, useRef, useState } from "react"

const WS_BASE_URL = "ws://localhost:3000/ws"

export interface Collaborator {
  userId: string
  userName: string
  color: string
  cursor?: { line: number; column: number }
  selection?: {
    start: { line: number; column: number }
    end: { line: number; column: number }
  }
}

export interface CollaborationMessage {
  type: string
  [key: string]: any
}

export class CollaborationClient {
  private ws: WebSocket | null = null
  private projectId: string
  private docId: string
  private userId: string
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectDelay = 1000
  private messageQueue: CollaborationMessage[] = []
  private listeners: Map<string, Set<(msg: CollaborationMessage) => void>> = new Map()

  constructor(projectId: string, docId: string, userId: string) {
    this.projectId = projectId
    this.docId = docId
    this.userId = userId
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const wsUrl = `${WS_BASE_URL}/${this.projectId}/${this.docId}`
      this.ws = new WebSocket(wsUrl)

      this.ws.onopen = () => {
        console.log("WebSocket connected")
        this.reconnectAttempts = 0

        // Send queued messages
        while (this.messageQueue.length > 0) {
          const msg = this.messageQueue.shift()
          if (msg) this.send(msg)
        }

        resolve()
      }

      this.ws.onmessage = (event) => {
        try {
          const message: CollaborationMessage = JSON.parse(event.data)
          this.handleMessage(message)
        } catch (error) {
          console.error("Failed to parse WebSocket message:", error)
        }
      }

      this.ws.onerror = (error) => {
        console.error("WebSocket error:", error)
        reject(error)
      }

      this.ws.onclose = () => {
        console.log("WebSocket closed")
        this.attemptReconnect()
      }
    })
  }

  private attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error("Max reconnection attempts reached")
      return
    }

    this.reconnectAttempts++
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1)

    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`)

    setTimeout(() => {
      this.connect().catch((error) => {
        console.error("Reconnection failed:", error)
      })
    }, delay)
  }

  send(message: CollaborationMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message))
    } else {
      // Queue message for later
      this.messageQueue.push(message)
    }
  }

  private handleMessage(message: CollaborationMessage) {
    // Notify listeners
    const listeners = this.listeners.get(message.type)
    if (listeners) {
      listeners.forEach((callback) => callback(message))
    }

    // Notify wildcard listeners
    const wildcardListeners = this.listeners.get("*")
    if (wildcardListeners) {
      wildcardListeners.forEach((callback) => callback(message))
    }
  }

  on(eventType: string, callback: (msg: CollaborationMessage) => void) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set())
    }
    this.listeners.get(eventType)!.add(callback)
  }

  off(eventType: string, callback: (msg: CollaborationMessage) => void) {
    const listeners = this.listeners.get(eventType)
    if (listeners) {
      listeners.delete(callback)
    }
  }

  // Send cursor position update
  updateCursor(line: number, column: number) {
    this.send({
      type: "Awareness",
      user_id: this.userId,
      user_name: `User ${this.userId.slice(0, 8)}`,
      color: "#2196F3",
      cursor: { line, column },
      selection: null,
    })
  }

  // Send selection update
  updateSelection(
    startLine: number,
    startColumn: number,
    endLine: number,
    endColumn: number
  ) {
    this.send({
      type: "Awareness",
      user_id: this.userId,
      user_name: `User ${this.userId.slice(0, 8)}`,
      color: "#2196F3",
      cursor: null,
      selection: {
        start: { line: startLine, column: startColumn },
        end: { line: endLine, column: endColumn },
      },
    })
  }

  // Send document update (Yjs)
  sendUpdate(update: Uint8Array) {
    this.send({
      type: "Update",
      update: Array.from(update),
    })
  }

  // Send comment
  sendComment(content: string, line: number, column: number) {
    this.send({
      type: "Comment",
      content,
      position: { line, column },
    })
  }

  disconnect() {
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
  }
}

// React hook for collaboration
export function useCollaboration(projectId: string, docId: string) {
  const [collaborators, setCollaborators] = useState<Map<string, Collaborator>>(new Map())
  const [isConnected, setIsConnected] = useState(false)
  const clientRef = useRef<CollaborationClient | null>(null)
  const userIdRef = useRef<string>(crypto.randomUUID())

  useEffect(() => {
    const client = new CollaborationClient(projectId, docId, userIdRef.current)
    clientRef.current = client

    // Connect to WebSocket
    client.connect()
      .then(() => setIsConnected(true))
      .catch((error) => {
        console.error("Failed to connect:", error)
        setIsConnected(false)
      })

    // Listen for user joined
    client.on("UserJoined", (msg) => {
      setCollaborators((prev) => {
        const next = new Map(prev)
        next.set(msg.user_id, {
          userId: msg.user_id,
          userName: msg.user_name,
          color: msg.color,
        })
        return next
      })
    })

    // Listen for user left
    client.on("UserLeft", (msg) => {
      setCollaborators((prev) => {
        const next = new Map(prev)
        next.delete(msg.user_id)
        return next
      })
    })

    // Listen for awareness updates
    client.on("Awareness", (msg) => {
      setCollaborators((prev) => {
        const next = new Map(prev)
        const existing = next.get(msg.user_id) || {
          userId: msg.user_id,
          userName: msg.user_name,
          color: msg.color,
        }
        next.set(msg.user_id, {
          ...existing,
          cursor: msg.cursor,
          selection: msg.selection,
        })
        return next
      })
    })

    // Cleanup
    return () => {
      client.disconnect()
    }
  }, [projectId, docId])

  return {
    client: clientRef.current,
    collaborators: Array.from(collaborators.values()),
    isConnected,
  }
}

// React component for displaying collaborators
export function CollaboratorsList({ collaborators }: { collaborators: Collaborator[] }) {
  return (
    <div className="flex items-center gap-2">
      {collaborators.map((collab) => (
        <div
          key={collab.userId}
          className="flex items-center gap-1 px-2 py-1 rounded-full text-xs"
          style={{ backgroundColor: `${collab.color}20`, color: collab.color }}
        >
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: collab.color }}
          />
          <span>{collab.userName}</span>
        </div>
      ))}
    </div>
  )
}

// React component for displaying remote cursors
export function RemoteCursors({ collaborators }: { collaborators: Collaborator[] }) {
  return (
    <>
      {collaborators.map((collab) => {
        if (!collab.cursor) return null

        return (
          <div
            key={collab.userId}
            className="absolute pointer-events-none"
            style={{
              top: `${collab.cursor.line * 20}px`, // Adjust based on line height
              left: `${collab.cursor.column * 8}px`, // Adjust based on char width
            }}
          >
            <div
              className="w-0.5 h-5 animate-pulse"
              style={{ backgroundColor: collab.color }}
            />
            <div
              className="absolute top-0 left-1 px-1 py-0.5 rounded text-xs text-white whitespace-nowrap"
              style={{ backgroundColor: collab.color }}
            >
              {collab.userName}
            </div>
          </div>
        )
      })}
    </>
  )
}

// React component for displaying remote selections
export function RemoteSelections({ collaborators }: { collaborators: Collaborator[] }) {
  return (
    <>
      {collaborators.map((collab) => {
        if (!collab.selection) return null

        const { start, end } = collab.selection
        const top = Math.min(start.line, end.line) * 20
        const height = (Math.abs(end.line - start.line) + 1) * 20

        return (
          <div
            key={collab.userId}
            className="absolute pointer-events-none"
            style={{
              top: `${top}px`,
              left: `${start.column * 8}px`,
              width: `${(end.column - start.column) * 8}px`,
              height: `${height}px`,
              backgroundColor: `${collab.color}30`,
              border: `1px solid ${collab.color}`,
            }}
          />
        )
      })}
    </>
  )
}
