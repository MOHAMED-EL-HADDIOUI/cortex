import { create } from "zustand"
import { persist } from "zustand/middleware"

export type UserRole = "admin" | "editor" | "viewer"

export interface Permission {
  resource: string // "project", "file", "settings", etc.
  action: "read" | "write" | "delete" | "execute"
  granted: boolean
}

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  customPermissions?: Permission[]
  createdAt: number
  lastActive?: number
}

export interface ProjectPermissions {
  projectPath: string
  owner: string
  users: Record<string, UserRole> // userId -> role
  publicAccess?: UserRole // Allow public access with this role
}

interface PermissionsState {
  currentUser: User | null
  users: User[]
  projectPermissions: Map<string, ProjectPermissions>

  // Actions
  setCurrentUser: (user: User) => void
  addUser: (user: Omit<User, "id" | "createdAt">) => User
  updateUser: (userId: string, updates: Partial<User>) => void
  deleteUser: (userId: string) => void

  // Project permissions
  setProjectPermissions: (projectPath: string, permissions: ProjectPermissions) => void
  getProjectPermissions: (projectPath: string) => ProjectPermissions | null
  getUserRoleForProject: (projectPath: string, userId: string) => UserRole | null

  // Permission checks
  canRead: (projectPath: string, userId: string) => boolean
  canWrite: (projectPath: string, userId: string) => boolean
  canDelete: (projectPath: string, userId: string) => boolean
  canManageUsers: (projectPath: string, userId: string) => boolean
}

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    { resource: "*", action: "read", granted: true },
    { resource: "*", action: "write", granted: true },
    { resource: "*", action: "delete", granted: true },
    { resource: "*", action: "execute", granted: true },
  ],
  editor: [
    { resource: "file", action: "read", granted: true },
    { resource: "file", action: "write", granted: true },
    { resource: "project", action: "read", granted: true },
    { resource: "chat", action: "read", granted: true },
    { resource: "chat", action: "write", granted: true },
  ],
  viewer: [
    { resource: "file", action: "read", granted: true },
    { resource: "project", action: "read", granted: true },
    { resource: "chat", action: "read", granted: true },
  ],
}

export const usePermissionsStore = create<PermissionsState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      users: [],
      projectPermissions: new Map(),

      setCurrentUser: (user) => {
        set({ currentUser: user })
      },

      addUser: (userData) => {
        const user: User = {
          id: `user_${Date.now()}`,
          createdAt: Date.now(),
          ...userData,
        }

        set((state) => ({
          users: [...state.users, user],
        }))

        return user
      },

      updateUser: (userId, updates) => {
        set((state) => ({
          users: state.users.map((u) =>
            u.id === userId ? { ...u, ...updates } : u
          ),
        }))
      },

      deleteUser: (userId) => {
        set((state) => ({
          users: state.users.filter((u) => u.id !== userId),
        }))
      },

      setProjectPermissions: (projectPath, permissions) => {
        set((state) => {
          const newMap = new Map(state.projectPermissions)
          newMap.set(projectPath, permissions)
          return { projectPermissions: newMap }
        })
      },

      getProjectPermissions: (projectPath) => {
        return get().projectPermissions.get(projectPath) || null
      },

      getUserRoleForProject: (projectPath, userId) => {
        const permissions = get().projectPermissions.get(projectPath)
        if (!permissions) return null

        // Owner has admin role
        if (permissions.owner === userId) return "admin"

        // Check explicit user permissions
        return permissions.users[userId] || permissions.publicAccess || null
      },

      canRead: (projectPath, userId) => {
        const role = get().getUserRoleForProject(projectPath, userId)
        if (!role) return false

        const permissions = ROLE_PERMISSIONS[role]
        return permissions.some(
          (p) =>
            (p.resource === "*" || p.resource === "file" || p.resource === "project") &&
            p.action === "read" &&
            p.granted
        )
      },

      canWrite: (projectPath, userId) => {
        const role = get().getUserRoleForProject(projectPath, userId)
        if (!role) return false

        const permissions = ROLE_PERMISSIONS[role]
        return permissions.some(
          (p) =>
            (p.resource === "*" || p.resource === "file") &&
            p.action === "write" &&
            p.granted
        )
      },

      canDelete: (projectPath, userId) => {
        const role = get().getUserRoleForProject(projectPath, userId)
        if (!role) return false

        const permissions = ROLE_PERMISSIONS[role]
        return permissions.some(
          (p) =>
            (p.resource === "*" || p.resource === "file") &&
            p.action === "delete" &&
            p.granted
        )
      },

      canManageUsers: (projectPath, userId) => {
        const role = get().getUserRoleForProject(projectPath, userId)
        return role === "admin"
      },
    }),
    {
      name: "cortex-permissions",
    }
  )
)

/**
 * Check if current user has permission
 */
export function checkPermission(
  projectPath: string,
  action: "read" | "write" | "delete" | "manage"
): boolean {
  const { currentUser, getUserRoleForProject } = usePermissionsStore.getState()

  if (!currentUser) return false

  const role = getUserRoleForProject(projectPath, currentUser.id)
  if (!role) return false

  switch (action) {
    case "read":
      return ["admin", "editor", "viewer"].includes(role)
    case "write":
      return ["admin", "editor"].includes(role)
    case "delete":
      return role === "admin"
    case "manage":
      return role === "admin"
    default:
      return false
  }
}

/**
 * Require permission or throw error
 */
export function requirePermission(
  projectPath: string,
  action: "read" | "write" | "delete" | "manage"
): void {
  if (!checkPermission(projectPath, action)) {
    throw new Error(`Permission denied: ${action} access required`)
  }
}
