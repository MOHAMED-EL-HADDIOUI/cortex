/**
 * Project Access Control Component
 *
 * Manage per-project permissions for users.
 * Shows which users have access to which projects.
 *
 * @component
 */

import React, { useState } from 'react'
import { usePermissionsStore, UserRole } from '@/stores/permissions-store'
import { useCortexStore } from '@/stores/cortex-store'

export const ProjectAccessControl: React.FC = () => {
  const { project } = useCortexStore()
  const {
    users,
    projectPermissions,
    setProjectPermissions,
    getUserRoleForProject
  } = usePermissionsStore()

  const [publicAccess, setPublicAccess] = useState<UserRole | undefined>(
    projectPermissions.get(project?.path || '')?.publicAccess
  )

  if (!project) {
    return (
      <div className="p-8 text-center text-gray-500 dark:text-gray-400">
        No project selected
      </div>
    )
  }

  const currentProjectPermissions = projectPermissions.get(project.path)

  const handleTogglePublicAccess = (enabled: boolean) => {
    if (enabled) {
      setPublicAccess('viewer')
      setProjectPermissions(project.path, {
        ...currentProjectPermissions!,
        publicAccess: 'viewer'
      })
    } else {
      setPublicAccess(undefined)
      setProjectPermissions(project.path, {
        ...currentProjectPermissions!,
        publicAccess: undefined
      })
    }
  }

  const handleChangeUserRole = (userId: string, role: UserRole | null) => {
    const updatedUsers = { ...currentProjectPermissions?.users }

    if (role === null) {
      delete updatedUsers[userId]
    } else {
      updatedUsers[userId] = role
    }

    setProjectPermissions(project.path, {
      ...currentProjectPermissions!,
      users: updatedUsers
    })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h3 className="text-lg font-semibold">Project Access Control</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          Manage who can access "{project.name}"
        </p>
      </div>

      {/* Public Access */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-medium">Public Access</h4>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              Allow anyone with the link to view this project
            </p>
          </div>
          <button
            role="switch"
            aria-checked={!!publicAccess}
            onClick={() => handleTogglePublicAccess(!publicAccess)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              publicAccess ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                publicAccess ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {publicAccess && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <label className="block text-sm font-medium mb-2">
              Public Access Level
            </label>
            <select
              value={publicAccess}
              onChange={(e) => setPublicAccess(e.target.value as UserRole)}
              className="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900"
            >
              <option value="viewer">Viewer - Read only</option>
              <option value="editor">Editor - Can edit</option>
            </select>
          </div>
        )}
      </div>

      {/* User Access */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <h4 className="font-medium">User Access</h4>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Manage individual user permissions
          </p>
        </div>

        <div className="divide-y divide-gray-200 dark:divide-gray-700">
          {users.map((user) => {
            const userRole = getUserRoleForProject(project.path, user.id)

            return (
              <div key={user.id} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white font-medium">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-medium">{user.name}</div>
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                      {user.email}
                    </div>
                  </div>
                </div>

                <select
                  value={userRole || 'none'}
                  onChange={(e) =>
                    handleChangeUserRole(
                      user.id,
                      e.target.value === 'none' ? null : (e.target.value as UserRole)
                    )
                  }
                  className="px-3 py-1 border border-gray-300 dark:border-gray-700 rounded bg-white dark:bg-gray-900 text-sm"
                >
                  <option value="none">No Access</option>
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
