import { Smartphone, QrCode, CloudCog, Wifi, Battery, SignalHigh } from "lucide-react"
import { Button } from "@/components/ui/button"

export function MobilePreview() {
  return (
    <div className="flex flex-col h-full items-center justify-center bg-muted/30 p-8">
      <div className="flex flex-col items-center max-w-2xl text-center mb-8">
        <div className="bg-primary/10 p-4 rounded-2xl mb-4">
          <Smartphone className="h-12 w-12 text-primary" />
        </div>
        <h2 className="text-3xl font-bold tracking-tight">Cortex Mobile Companion</h2>
        <p className="text-muted-foreground mt-2 max-w-md">
          Access your vault, chat with models, and capture ideas on the go. Everything is synced end-to-end.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-12 items-center">
        {/* Mobile Frame Simulation */}
        <div className="relative w-[320px] h-[640px] bg-[#0c0c0c] rounded-[3rem] border-[8px] border-[#222] shadow-2xl overflow-hidden flex flex-col">
          {/* Status Bar */}
          <div className="h-6 flex justify-between items-center px-6 pt-4">
            <span className="text-[10px] text-white font-medium">9:41</span>
            <div className="flex gap-1.5 items-center">
              <SignalHigh className="h-2.5 w-2.5 text-white" />
              <Wifi className="h-2.5 w-2.5 text-white" />
              <Battery className="h-2.5 w-2.5 text-white" />
            </div>
          </div>
          
          {/* Notch */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-[#222] rounded-b-2xl z-10" />

          {/* App Content Preview */}
          <div className="flex-1 bg-background mt-2 rounded-t-[2rem] p-4 flex flex-col gap-4 overflow-hidden">
            <div className="flex items-center justify-between border-b pb-2">
              <div className="h-4 w-20 bg-muted rounded" />
              <div className="h-6 w-6 bg-primary/20 rounded-full" />
            </div>
            <div className="space-y-3">
              <div className="h-24 w-full bg-primary/5 rounded-xl border border-primary/10" />
              <div className="h-4 w-[90%] bg-muted rounded" />
              <div className="h-4 w-[70%] bg-muted rounded" />
            </div>
            <div className="mt-auto h-12 w-full bg-muted rounded-full flex items-center px-4">
              <div className="h-2 w-full bg-background rounded opacity-50" />
            </div>
          </div>
        </div>

        {/* Sync Instructions */}
        <div className="flex flex-col gap-6 max-w-sm">
          <div className="bg-card border rounded-2xl p-6 shadow-sm">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <QrCode className="h-5 w-5 text-primary" />
              Quick Sync
            </h3>
            <div className="aspect-square bg-white p-4 rounded-xl mb-4 border flex items-center justify-center">
              <div className="w-full h-full bg-[url('https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=cortex-vault-sync-12345')] bg-contain bg-no-repeat bg-center opacity-80" />
            </div>
            <p className="text-xs text-muted-foreground text-center">
              Scan this code with the Cortex mobile app to authorize this device and begin syncing.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex gap-4 items-start">
              <div className="bg-blue-500/10 p-2 rounded-lg shrink-0">
                <CloudCog className="h-4 w-4 text-blue-500" />
              </div>
              <div>
                <div className="text-sm font-bold">Local-First Sync</div>
                <div className="text-xs text-muted-foreground">Uses P2P synchronization within your local network for maximum speed.</div>
              </div>
            </div>
            <Button className="w-full">Download App Store</Button>
            <Button variant="outline" className="w-full">Download APK</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
