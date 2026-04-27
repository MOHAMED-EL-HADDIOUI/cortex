import { useState, useEffect } from "react"
import {
  FolderOpen, Plus, Clock, X, ShieldCheck, Cpu, Layout, Search,
  ChevronRight, ArrowRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { getRecentProjects, removeFromRecentProjects } from "@/lib/project-store"
import type { CortexProject } from "@/types/cortex"
import { useTranslation } from "react-i18next"

interface WelcomeScreenProps {
  onCreateProject: () => void
  onOpenProject: () => void
  onSelectProject: (project: CortexProject) => void
}

export function WelcomeScreen({
  onCreateProject,
  onOpenProject,
  onSelectProject,
}: WelcomeScreenProps) {
  const { t } = useTranslation()
  const [recentProjects, setRecentProjects] = useState<CortexProject[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getRecentProjects()
      .then(setRecentProjects)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  async function handleRemoveRecent(e: React.MouseEvent, path: string) {
    e.stopPropagation()
    await removeFromRecentProjects(path)
    const updated = await getRecentProjects()
    setRecentProjects(updated)
  }

  return (
    <div className="flex h-full w-full overflow-y-auto bg-background selection:bg-primary/20" role="main">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-6 py-16 lg:flex-row lg:items-start lg:py-24">
        
        {/* Left Section: Hero & Features */}
        <div className="flex flex-1 flex-col gap-10">
          <div className="space-y-4 text-left">
            <div className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary shadow-[0_0_15px_rgba(168,85,247,0.15)]">
              <span className="relative flex h-2 w-2 mr-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
              </span>
              v2.1.0 Production Ready
            </div>
            <h1 className="text-6xl font-extrabold tracking-tight lg:text-7xl">
              {t("app.title").split(" ")[0]} <span className="bg-gradient-to-r from-primary to-purple-500 bg-clip-text text-transparent">{t("app.title").split(" ")[1]}</span>
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground leading-relaxed">
              {t("app.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <FeatureCard 
              icon={ShieldCheck} 
              title={t("welcome.features.local.title")} 
              description={t("welcome.features.local.desc")}
              color="text-emerald-500"
            />
            <FeatureCard 
              icon={Cpu} 
              title={t("welcome.features.ai.title")} 
              description={t("welcome.features.ai.desc")}
              color="text-blue-500"
            />
            <FeatureCard 
              icon={Layout} 
              title={t("welcome.features.spatial.title")} 
              description={t("welcome.features.spatial.desc")}
              color="text-purple-500"
            />
            <FeatureCard 
              icon={Search} 
              title={t("welcome.features.research.title")} 
              description={t("welcome.features.research.desc")}
              color="text-amber-500"
            />
          </div>
        </div>

        {/* Right Section: Actions & Recents */}
        <div className="flex w-full flex-col gap-8 lg:w-[400px]">
          <div className="flex flex-col gap-3">
            <Button
              onClick={onCreateProject}
              size="lg"
              className="h-14 text-base font-semibold shadow-lg transition-transform hover:scale-[1.02]"
              aria-label="Create a new project"
            >
              <Plus className="mr-2 h-5 w-5" />
              {t("welcome.newProject")}
            </Button>
            <Button
              variant="outline"
              onClick={onOpenProject}
              size="lg"
              className="h-14 text-base font-medium transition-transform hover:scale-[1.02]"
              aria-label="Open an existing project"
            >
              <FolderOpen className="mr-2 h-5 w-5" />
              {t("welcome.openProject")}
            </Button>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between px-1">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <Clock className="h-4 w-4" />
                {t("welcome.recentProjects")}
              </h3>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl border bg-muted/50" />
                ))}
              </div>
            ) : recentProjects.length > 0 ? (
              <div className="flex flex-col gap-3" role="list" aria-label="Recent projects">
                {recentProjects.map((proj) => (
                  <button
                    key={proj.path}
                    onClick={() => onSelectProject(proj)}
                    className="group relative flex w-full flex-col gap-1 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/50 hover:bg-accent/50 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary"
                    role="listitem"
                  >
                    <div className="flex items-center justify-between">
                      <span className="truncate text-sm font-bold">{proj.name}</span>
                      <ChevronRight className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                    <span className="truncate text-[11px] text-muted-foreground font-mono opacity-70">
                      {proj.path}
                    </span>
                    <button
                      onClick={(e) => handleRemoveRecent(e, proj.path)}
                      className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-background border opacity-0 shadow-sm transition-all hover:bg-destructive hover:text-destructive-foreground group-hover:opacity-100"
                      aria-label={`Remove ${proj.name} from recent projects`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center">
                <div className="rounded-full bg-muted p-3 mb-3">
                  <ArrowRight className="h-5 w-5 text-muted-foreground/50" />
                </div>
                <p className="text-xs text-muted-foreground">
                  Your recent projects will appear here
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function FeatureCard({ icon: Icon, title, description, color }: { 
  icon: any, 
  title: string, 
  description: string,
  color: string 
}) {
  return (
    <div className="group relative flex flex-col gap-3 rounded-2xl border border-border/50 bg-card/20 backdrop-blur-sm p-6 transition-all duration-300 hover:bg-card/40 hover:-translate-y-1 hover:shadow-[0_10px_30px_-15px_rgba(168,85,247,0.3)] hover:border-primary/30 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
      <div className={`relative flex h-12 w-12 items-center justify-center rounded-xl bg-background/50 border shadow-sm transition-transform duration-300 group-hover:scale-110 ${color}`}>
        <Icon className="h-6 w-6" />
      </div>
      <div className="relative space-y-1.5 mt-2">
        <h4 className="font-bold text-sm tracking-wide">{title}</h4>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  )
}
