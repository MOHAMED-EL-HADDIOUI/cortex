import { useState } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { Cloud, UploadCloud, DownloadCloud, Key, Shield, HardDrive, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { invoke } from "@/lib/safe-invoke"

export function CloudBackup() {
  const [accessKey, setAccessKey] = useState("")
  const [secretKey, setSecretKey] = useState("")
  const [bucket, setBucket] = useState("")
  const [region, setRegion] = useState("us-east-1")
  
  const [status, setStatus] = useState<"idle" | "syncing" | "success" | "error">("idle")
  const [logs, setLogs] = useState<string[]>([])
  const { vaultEnabled, vaultPassword } = useCortexStore()

  const log = (msg: string) => setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`])

  const handleBackup = async () => {
    if (!vaultEnabled || !vaultPassword) {
      log("Error: Vault encryption is not enabled. Cannot safely upload to cloud.")
      setStatus("error")
      return
    }
    if (!accessKey || !secretKey || !bucket) {
      log("Error: AWS Credentials missing.")
      setStatus("error")
      return
    }

    setStatus("syncing")
    log("Initializing secure S3 tunnel...")
    
    try {
      await invoke("s3_upload_vault", {
        accessKey,
        secretKey,
        bucket,
        region,
        vaultPassword
      })
      log("Successfully encrypted and uploaded vault to S3.")
      setStatus("success")
    } catch (err: any) {
      log(`Backup Failed: ${err}`)
      setStatus("error")
    }
  }

  const handleRestore = async () => {
    if (!vaultEnabled || !vaultPassword) {
      log("Error: Vault encryption is required to decrypt cloud backups.")
      setStatus("error")
      return
    }
    setStatus("syncing")
    log("Connecting to S3 bucket to pull backup...")
    try {
      await invoke("s3_download_vault", {
        accessKey,
        secretKey,
        bucket,
        region,
        vaultPassword
      })
      log("Successfully downloaded and decrypted vault from S3.")
      setStatus("success")
    } catch (err: any) {
      log(`Restore Failed: ${err}`)
      setStatus("error")
    }
  }

  return (
    <div className="flex flex-col h-full bg-background p-8 overflow-y-auto">
      <div className="max-w-4xl w-full mx-auto space-y-8">
        
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Cloud className="h-8 w-8 text-blue-500" />
            Cloud Backup Sync
          </h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Securely encrypt and sync your local knowledge vault to an AWS S3 bucket.
            Your vault is encrypted locally before transmission. S3 never sees plaintext.
          </p>
        </div>

        {/* Credentials Form */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-6 bg-muted/20 p-6 rounded-2xl border border-border/50">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Key className="h-5 w-5 text-amber-500" />
              S3 Credentials
            </h2>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground mb-1.5 block">Access Key ID</label>
                <Input 
                  type="text" 
                  value={accessKey} 
                  onChange={(e) => setAccessKey(e.target.value)} 
                  placeholder="AKIAIOSFODNN7EXAMPLE" 
                  className="bg-background/50 font-mono"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-muted-foreground mb-1.5 block">Secret Access Key</label>
                <Input 
                  type="password" 
                  value={secretKey} 
                  onChange={(e) => setSecretKey(e.target.value)} 
                  placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" 
                  className="bg-background/50 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-muted-foreground mb-1.5 block">Bucket Name</label>
                  <Input 
                    type="text" 
                    value={bucket} 
                    onChange={(e) => setBucket(e.target.value)} 
                    placeholder="cortex-vault-backup" 
                    className="bg-background/50"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground mb-1.5 block">Region</label>
                  <Input 
                    type="text" 
                    value={region} 
                    onChange={(e) => setRegion(e.target.value)} 
                    placeholder="us-east-1" 
                    className="bg-background/50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sync Actions */}
          <div className="space-y-6 bg-muted/20 p-6 rounded-2xl border border-border/50 flex flex-col justify-between">
            <div>
              <h2 className="text-xl font-semibold flex items-center gap-2 mb-4">
                <Shield className="h-5 w-5 text-emerald-500" />
                End-to-End Encrypted Sync
              </h2>
              <div className="bg-primary/10 border border-primary/20 rounded-lg p-4 text-sm text-primary mb-6">
                Vault Status: {vaultEnabled ? <strong>Encrypted</strong> : <strong>Unencrypted (Warning)</strong>}
              </div>
            </div>
            
            <div className="flex gap-4">
              <Button 
                onClick={handleBackup} 
                disabled={status === "syncing" || !vaultEnabled}
                className="flex-1 h-14 bg-blue-600 hover:bg-blue-700 font-semibold"
              >
                <UploadCloud className="mr-2 h-5 w-5" />
                Push Backup
              </Button>
              <Button 
                onClick={handleRestore} 
                disabled={status === "syncing" || !vaultEnabled}
                variant="outline"
                className="flex-1 h-14 font-semibold"
              >
                <DownloadCloud className="mr-2 h-5 w-5" />
                Pull Restore
              </Button>
            </div>
          </div>
        </div>

        {/* Sync Logs */}
        <div className="bg-[#0f0f13] border border-border/40 rounded-2xl overflow-hidden shadow-inner mt-4">
          <div className="bg-muted/30 px-4 py-2 border-b border-border/40 flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs font-mono font-medium text-muted-foreground uppercase tracking-wider">Sync Log</span>
            {status === "syncing" && <span className="ml-auto flex h-2 w-2 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span></span>}
            {status === "success" && <CheckCircle2 className="ml-auto h-4 w-4 text-emerald-500" />}
          </div>
          <div className="p-4 h-48 overflow-y-auto font-mono text-[11px] text-muted-foreground space-y-1 custom-scrollbar">
            {logs.length === 0 ? (
              <span className="text-muted-foreground/50 italic">Ready. Awaiting sync operations...</span>
            ) : (
              logs.map((l, i) => (
                <div key={i} className={`${l.includes('Error') || l.includes('Failed') ? 'text-rose-400' : l.includes('Successfully') ? 'text-emerald-400' : 'text-blue-300'}`}>
                  {l}
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  )
}
