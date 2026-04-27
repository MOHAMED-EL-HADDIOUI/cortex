import { create } from "zustand"
import { persist } from "zustand/middleware"

type Theme = "light" | "dark" | "system"

interface ThemeState {
  theme: Theme
  setTheme: (theme: Theme) => void
  resolvedTheme: "light" | "dark"
  updateResolvedTheme: () => void
}

// Get system theme preference
function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: "system",
      resolvedTheme: getSystemTheme(),

      setTheme: (theme: Theme) => {
        set({ theme })
        get().updateResolvedTheme()
      },

      updateResolvedTheme: () => {
        const { theme } = get()
        const resolved = theme === "system" ? getSystemTheme() : theme
        set({ resolvedTheme: resolved })

        // Apply theme to document
        if (resolved === "dark") {
          document.documentElement.classList.add("dark")
        } else {
          document.documentElement.classList.remove("dark")
        }
      },
    }),
    {
      name: "cortex-theme",
    }
  )
)

// Listen for system theme changes
if (typeof window !== "undefined") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    const store = useThemeStore.getState()
    if (store.theme === "system") {
      store.updateResolvedTheme()
    }
  })
}
