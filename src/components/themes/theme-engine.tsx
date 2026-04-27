import { useState, useCallback } from "react"
import { Palette, Save, RotateCcw, Copy, Eye } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useThemeStore } from "@/stores/theme-store"

interface ThemePreset {
  id: string
  name: string
  colors: Record<string, string>
  createdAt: number
}

const CSS_VARS = [
  { key: "--background", label: "Background", group: "Base" },
  { key: "--foreground", label: "Foreground", group: "Base" },
  { key: "--card", label: "Card", group: "Base" },
  { key: "--card-foreground", label: "Card Foreground", group: "Base" },
  { key: "--primary", label: "Primary", group: "Brand" },
  { key: "--primary-foreground", label: "Primary Foreground", group: "Brand" },
  { key: "--secondary", label: "Secondary", group: "Brand" },
  { key: "--secondary-foreground", label: "Secondary Foreground", group: "Brand" },
  { key: "--muted", label: "Muted", group: "Neutral" },
  { key: "--muted-foreground", label: "Muted Foreground", group: "Neutral" },
  { key: "--accent", label: "Accent", group: "Neutral" },
  { key: "--accent-foreground", label: "Accent Foreground", group: "Neutral" },
  { key: "--destructive", label: "Destructive", group: "Feedback" },
  { key: "--border", label: "Border", group: "Neutral" },
  { key: "--ring", label: "Ring", group: "Neutral" },
  { key: "--radius", label: "Radius", group: "Layout" },
]

const PRESET_THEMES: ThemePreset[] = [
  {
    id: "midnight", name: "Midnight Ocean", createdAt: Date.now(),
    colors: { "--primary": "210 100% 50%", "--background": "220 30% 5%", "--card": "220 25% 8%", "--accent": "210 30% 15%" },
  },
  {
    id: "forest", name: "Forest Green", createdAt: Date.now(),
    colors: { "--primary": "142 70% 45%", "--background": "150 20% 5%", "--card": "150 15% 8%", "--accent": "142 25% 15%" },
  },
  {
    id: "sunset", name: "Sunset Amber", createdAt: Date.now(),
    colors: { "--primary": "25 95% 55%", "--background": "20 20% 5%", "--card": "20 15% 8%", "--accent": "25 30% 15%" },
  },
  {
    id: "neon", name: "Neon Cyber", createdAt: Date.now(),
    colors: { "--primary": "280 100% 65%", "--background": "260 30% 4%", "--card": "260 25% 7%", "--accent": "280 30% 15%" },
  },
  {
    id: "rose", name: "Rose Gold", createdAt: Date.now(),
    colors: { "--primary": "350 80% 60%", "--background": "340 15% 5%", "--card": "340 12% 8%", "--accent": "350 20% 15%" },
  },
]

function hslToHex(hsl: string): string {
  try {
    const parts = hsl.trim().split(/\s+/)
    if (parts.length < 3) return "#888888"
    const h = parseFloat(parts[0])
    const s = parseFloat(parts[1]) / 100
    const l = parseFloat(parts[2]) / 100

    const c = (1 - Math.abs(2 * l - 1)) * s
    const x = c * (1 - Math.abs((h / 60) % 2 - 1))
    const m = l - c / 2
    let r = 0, g = 0, b = 0

    if (h < 60) { r = c; g = x }
    else if (h < 120) { r = x; g = c }
    else if (h < 180) { g = c; b = x }
    else if (h < 240) { g = x; b = c }
    else if (h < 300) { r = x; b = c }
    else { r = c; b = x }

    const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0")
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`
  } catch { return "#888888" }
}

export function ThemeEngine() {
  const [customColors, setCustomColors] = useState<Record<string, string>>({})
  const [savedThemes, setSavedThemes] = useState<ThemePreset[]>(PRESET_THEMES)
  const [themeName, setThemeName] = useState("")
  const [previewActive, setPreviewActive] = useState(false)

  const currentColors = CSS_VARS.reduce<Record<string, string>>((acc, v) => {
    const computed = getComputedStyle(document.documentElement).getPropertyValue(v.key).trim()
    acc[v.key] = customColors[v.key] || computed
    return acc
  }, {})

  const applyColor = useCallback((key: string, value: string) => {
    setCustomColors(prev => ({ ...prev, [key]: value }))
    document.documentElement.style.setProperty(key, value)
    setPreviewActive(true)
  }, [])

  const resetAll = useCallback(() => {
    for (const key of Object.keys(customColors)) {
      document.documentElement.style.removeProperty(key)
    }
    setCustomColors({})
    setPreviewActive(false)
  }, [customColors])

  const applyPreset = useCallback((preset: ThemePreset) => {
    resetAll()
    for (const [key, value] of Object.entries(preset.colors)) {
      document.documentElement.style.setProperty(key, value)
    }
    setCustomColors(preset.colors)
    setPreviewActive(true)
  }, [resetAll])

  const saveTheme = useCallback(() => {
    if (!themeName.trim()) return
    const theme: ThemePreset = {
      id: crypto.randomUUID(),
      name: themeName,
      colors: { ...customColors },
      createdAt: Date.now(),
    }
    setSavedThemes(prev => [theme, ...prev])
    setThemeName("")
  }, [themeName, customColors])

  const groups = [...new Set(CSS_VARS.map(v => v.group))]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            Theme Engine
          </h2>
          <p className="text-xs text-muted-foreground mt-1">Customize colors and create your own themes</p>
        </div>
        <div className="flex gap-2">
          {previewActive && (
            <Button variant="outline" size="sm" className="gap-1" onClick={resetAll}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* Presets */}
        <div>
          <h3 className="text-sm font-medium mb-3">Theme Presets</h3>
          <div className="grid grid-cols-5 gap-2">
            {savedThemes.map(t => (
              <button
                key={t.id}
                onClick={() => applyPreset(t)}
                className="flex flex-col items-center p-3 rounded-xl border hover:border-primary/50 transition-all hover:scale-105"
              >
                <div className="flex gap-1 mb-2">
                  {Object.values(t.colors).slice(0, 3).map((c, i) => (
                    <div key={i} className="w-4 h-4 rounded-full border" style={{ backgroundColor: hslToHex(c) }} />
                  ))}
                </div>
                <span className="text-[10px] font-medium truncate w-full text-center">{t.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Color editor */}
        {groups.map(group => (
          <div key={group}>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">{group}</h3>
            <div className="space-y-2">
              {CSS_VARS.filter(v => v.group === group).map(v => (
                <div key={v.key} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/30">
                  <div
                    className="w-8 h-8 rounded-lg border flex-shrink-0"
                    style={{ backgroundColor: v.key === "--radius" ? "transparent" : hslToHex(currentColors[v.key] || "0 0% 50%") }}
                  />
                  <div className="flex-1">
                    <label className="text-sm font-medium">{v.label}</label>
                    <code className="text-[10px] text-muted-foreground block">{v.key}</code>
                  </div>
                  <Input
                    className="w-44 text-xs font-mono h-8"
                    value={customColors[v.key] || ""}
                    placeholder={currentColors[v.key]}
                    onChange={e => applyColor(v.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Save custom theme */}
        {Object.keys(customColors).length > 0 && (
          <div className="flex gap-2 items-center p-4 bg-muted/20 rounded-xl border">
            <Input
              placeholder="Theme name..."
              value={themeName}
              onChange={e => setThemeName(e.target.value)}
              className="flex-1"
            />
            <Button size="sm" className="gap-1" onClick={saveTheme} disabled={!themeName.trim()}>
              <Save className="h-3.5 w-3.5" />
              Save Theme
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
