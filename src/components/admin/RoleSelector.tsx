/**
 * Role Selector Component
 *
 * Dropdown for selecting user roles (admin, editor, viewer).
 * Shows role descriptions and permissions.
 *
 * @component
 */

import React from 'react'
import { UserRole } from '@/stores/permissions-store'

interface RoleSelectorProps {
  currentRole: UserRole
  onChange: (role: UserRole) => void
  disabled?: boolean
}

export const RoleSelector: React.FC<RoleSelectorProps> = ({
  currentRole,
  onChange,
  disabled = false
}) => {
  const roles: Array<{ value: UserRole; label: string; description: string }> = [
    {
      value: 'admin',
      label: 'Admin',
      description: 'Full access to all features and settings'
    },
    {
      value: 'editor',
      label: 'Editor',
      description: 'Can create and edit content'
    },
    {
      value: 'viewer',
      label: 'Viewer',
      description: 'Read-only access'
    }
  ]

  const getRoleBadgeColor = (role: UserRole): string => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200'
      case 'editor':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
      case 'viewer':
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
    }
  }

  return (
    <div className="relative inline-block">
      <select
        value={currentRole}
        onChange={(e) => onChange(e.target.value as UserRole)}
        disabled={disabled}
        className={`
          px-3 py-1 rounded-full text-sm font-medium
          ${getRoleBadgeColor(currentRole)}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          border-0 focus:ring-2 focus:ring-blue-500
        `}
      >
        {roles.map((role) => (
          <option key={role.value} value={role.value}>
            {role.label}
          </option>
        ))}
      </select>
    </div>
  )
}
