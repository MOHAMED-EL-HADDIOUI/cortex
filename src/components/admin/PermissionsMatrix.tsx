/**
 * Permissions Matrix Component
 *
 * Visual grid showing permissions for each role.
 * Displays what actions each role can perform.
 *
 * @component
 */

import React from 'react'
import { UserRole } from '@/stores/permissions-store'

interface Permission {
  action: string
  admin: boolean
  editor: boolean
  viewer: boolean
}

export const PermissionsMatrix: React.FC = () => {
  const permissions: Permission[] = [
    { action: 'View Cortex pages', admin: true, editor: true, viewer: true },
    { action: 'Search Cortex', admin: true, editor: true, viewer: true },
    { action: 'Query knowledge base', admin: true, editor: true, viewer: true },
    { action: 'Create Cortex pages', admin: true, editor: true, viewer: false },
    { action: 'Edit Cortex pages', admin: true, editor: true, viewer: false },
    { action: 'Delete Cortex pages', admin: true, editor: false, viewer: false },
    { action: 'Upload sources', admin: true, editor: true, viewer: false },
    { action: 'Delete sources', admin: true, editor: false, viewer: false },
    { action: 'Trigger ingest', admin: true, editor: true, viewer: false },
    { action: 'Manage users', admin: true, editor: false, viewer: false },
    { action: 'Change permissions', admin: true, editor: false, viewer: false },
    { action: 'View audit logs', admin: true, editor: false, viewer: false },
    { action: 'Export data', admin: true, editor: true, viewer: false },
    { action: 'Manage settings', admin: true, editor: false, viewer: false },
    { action: 'Delete project', admin: true, editor: false, viewer: false }
  ]

  const CheckIcon = () => (
    <svg className="w-5 h-5 text-green-500" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
        clipRule="evenodd"
      />
    </svg>
  )

  const XIcon = () => (
    <svg className="w-5 h-5 text-gray-300 dark:text-gray-700" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
        clipRule="evenodd"
      />
    </svg>
  )

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold">Permissions Matrix</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          Overview of what each role can do
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Action
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Admin
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Editor
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Viewer
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {permissions.map((permission, index) => (
              <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-900">
                <td className="px-6 py-4 text-sm">{permission.action}</td>
                <td className="px-6 py-4 text-center">
                  {permission.admin ? <CheckIcon /> : <XIcon />}
                </td>
                <td className="px-6 py-4 text-center">
                  {permission.editor ? <CheckIcon /> : <XIcon />}
                </td>
                <td className="px-6 py-4 text-center">
                  {permission.viewer ? <CheckIcon /> : <XIcon />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
