'use client'

import type { ReactNode } from 'react'

type SettingsCardProps = {
  title: string
  description?: string
  error?: string
  success?: string
  children: ReactNode
  testId?: string
}

export function SettingsCard({
  title,
  description,
  error,
  success,
  children,
  testId,
}: SettingsCardProps) {
  return (
    <section className="card settings-card" data-testid={testId}>
      <div className="settings-card-header">
        <h3>{title}</h3>
        {description && <p className="settings-card-desc">{description}</p>}
        {error && (
          <div className="alert alert-error settings-card-alert" role="alert">
            {error}
          </div>
        )}
        {success && (
          <div className="alert alert-success settings-card-alert" role="status" aria-live="polite">
            {success}
          </div>
        )}
      </div>
      <div className="settings-card-body">{children}</div>
    </section>
  )
}
