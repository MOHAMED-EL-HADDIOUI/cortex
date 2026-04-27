import { useState, useEffect, useRef } from "react"
import { Users, Wifi, Key, Share2, Server, Globe2, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import * as Y from "yjs"
import { WebsocketProvider } from "y-websocket"
import { useCortexStore } from "@/stores/cortex-store"

export function CollaborationPanel() {
  const [roomId, setRoomId] = useState("")
  const [serverUrl, setServerUrl] = useState("ws://localhost:1234")
  const [status, setStatus] = useState<"disconnected" | "connecting" | "connected">("disconnected")
  const [peers, setPeers] = useState<number>(0)
  const { fileContent, setFileContent } = useCortexStore()
  
  const ydocRef = useRef<Y.Doc | null>(null)
  const providerRef = useRef<WebsocketProvider | null>(null)
  const ytextRef = useRef<Y.Text | null>(null)
  
  const connectCRDT = () => {
    if (!roomId) return
    setStatus("connecting")
    
    // Initialize Yjs Document
    const ydoc = new Y.Doc()
    ydocRef.current = ydoc
    
    // Connect to Y-Websocket signaling server
    const provider = new WebsocketProvider(serverUrl, `cortex-vault-${roomId}`, ydoc)
    providerRef.current = provider
    
    // Get shared text type
    const ytext = ydoc.getText("cortex-editor")
    ytextRef.current = ytext
    
    // Listen to network status
    provider.on("status", (event: { status: string }) => {
      setStatus(event.status as any)
    })
    
    // Listen to peers
    provider.awareness.on("change", () => {
      setPeers(Array.from(provider.awareness.getStates().keys()).length)
    })
    
    // Two-way binding between Yjs and Zustand
    ytext.observe(() => {
      const newText = ytext.toString()
      if (useCortexStore.getState().fileContent !== newText) {
        setFileContent(newText)
      }
    })
    
    // Initial sync
    if (ytext.toString() === "" && fileContent) {
      ytext.insert(0, fileContent)
    }
  }

  const disconnectCRDT = () => {
    if (providerRef.current) {
      providerRef.current.disconnect()
      providerRef.current.destroy()
    }
    if (ydocRef.current) {
      ydocRef.current.destroy()
    }
    setStatus("disconnected")
    setPeers(0)
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => disconnectCRDT()
  }, [])

  return (
    <div className="h-full border-l bg-muted/10 p-4 flex flex-col w-80 shadow-[-5px_0_15px_rgba(0,0,0,0.05)]">
      <div className="flex items-center gap-2 mb-6">
        <div className={`p-2 rounded-lg ${status === 'connected' ? 'bg-emerald-500/20' : 'bg-primary/20'}`}>
          <Users className={`h-5 w-5 ${status === 'connected' ? 'text-emerald-500' : 'text-primary'}`} />
        </div>
        <h2 className="font-bold">Collab Vaults</h2>
      </div>

      <div className="space-y-4 flex-1">
        <div className="bg-background/50 p-4 rounded-xl border border-border/50">
          <p className="text-xs text-muted-foreground mb-4">
            Real-time peer-to-peer editing using Yjs CRDTs. Edits are merged deterministically without conflicts.
          </p>

          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1 block">Signaling Server</label>
              <div className="relative">
                <Server className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  value={serverUrl} 
                  onChange={(e) => setServerUrl(e.target.value)} 
                  className="pl-9 h-9 text-xs" 
                  disabled={status !== 'disconnected'}
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1 block">Vault Room ID</label>
              <div className="relative">
                <Key className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input 
                  value={roomId} 
                  onChange={(e) => setRoomId(e.target.value)} 
                  placeholder="Secret-Room-Key" 
                  className="pl-9 h-9 text-xs font-mono"
                  disabled={status !== 'disconnected'}
                />
              </div>
            </div>
            
            {status === "disconnected" ? (
              <Button onClick={connectCRDT} disabled={!roomId} className="w-full h-9 bg-primary hover:bg-primary/90">
                <Globe2 className="h-4 w-4 mr-2" /> Connect
              </Button>
            ) : (
              <Button onClick={disconnectCRDT} variant="destructive" className="w-full h-9">
                Disconnect
              </Button>
            )}
          </div>
        </div>

        <div className="bg-background/50 p-4 rounded-xl border border-border/50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-muted-foreground uppercase">Network Status</span>
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                {status === 'connecting' && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${status === 'connected' ? 'bg-emerald-500' : status === 'connecting' ? 'bg-amber-500' : 'bg-rose-500'}`}></span>
              </span>
              <span className="text-xs capitalize font-medium">{status}</span>
            </div>
          </div>
          
          <div className="flex items-center justify-between py-2 border-t border-border/30 mt-2">
            <span className="text-xs text-muted-foreground flex items-center gap-2">
              <Wifi className="h-3 w-3" /> Active Peers
            </span>
            <span className="text-xs font-mono bg-muted px-2 py-0.5 rounded-full">{peers}</span>
          </div>
        </div>
        
        <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl mt-4 flex gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[10px] text-amber-500/90 leading-relaxed">
            Warning: Collaborative sync bypasses local vault encryption. Ensure you are using a secure, trusted signaling server before broadcasting your keystrokes.
          </p>
        </div>
      </div>
    </div>
  )
}
