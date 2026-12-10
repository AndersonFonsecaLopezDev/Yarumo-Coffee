'use client'

import { useRef } from 'react'

type FileUploadFieldProps = {
  id: string
  label: string
  accept?: string
  fileName: string | null
  disabled?: boolean
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
}

export function FileUploadField({
  id,
  label,
  accept = 'image/png,image/jpeg,image/webp',
  fileName,
  disabled = false,
  onChange,
}: FileUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="settings-file-field">
      <label htmlFor={id} className="settings-field-label">
        {label}
      </label>
      <div className="settings-file-control">
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={onChange}
          className="settings-file-native"
        />
        <button
          type="button"
          className="btn btn-outline settings-file-trigger"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          Seleccionar archivo
        </button>
        <span className="settings-file-name" data-testid={`${id}-filename`}>
          {fileName || 'Ningún archivo seleccionado'}
        </span>
      </div>
    </div>
  )
}
