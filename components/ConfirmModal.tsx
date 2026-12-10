'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

export type ConfirmOptions = {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

type ConfirmState = (ConfirmOptions & {
  resolve: (value: boolean) => void
}) | null

type ConfirmStore = {
  open: (options: ConfirmOptions) => Promise<boolean>
  confirmAction: () => void
  cancel: () => void
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => ConfirmState
  getServerSnapshot: () => ConfirmState
}

function createConfirmStore(): ConfirmStore {
  let state: ConfirmState = null
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  return {
    open(options: ConfirmOptions) {
      if (state) {
        state.resolve(false)
      }
      return new Promise<boolean>((resolve) => {
        state = { ...options, resolve }
        emit()
      })
    },
    confirmAction() {
      if (!state) return
      const current = state
      state = null
      emit()
      current.resolve(true)
    },
    cancel() {
      if (!state) return
      const current = state
      state = null
      emit()
      current.resolve(false)
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return state
    },
    getServerSnapshot() {
      return null
    },
  }
}

function ConfirmDialogModal({
  state,
  onCancel,
  onConfirm,
}: {
  state: ConfirmState
  onCancel: () => void
  onConfirm: () => void
}) {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null)
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!state) return

    const previouslyFocused = document.activeElement as HTMLElement | null
    const focusTarget = state.danger ? cancelBtnRef.current : confirmBtnRef.current
    focusTarget?.focus()

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        onCancel()
        return
      }
      if (e.key === 'Tab') {
        const focusables = [cancelBtnRef.current, confirmBtnRef.current].filter(
          (el): el is HTMLButtonElement => Boolean(el),
        )
        if (focusables.length < 2) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      previouslyFocused?.focus?.()
    }
  }, [state, onCancel])

  if (!state) return null

  return (
    <div
      className="confirm-modal-backdrop"
      data-confirm-modal="true"
      onClick={onCancel}
      role="presentation"
    >
      <div
        className="confirm-modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-modal-icon-wrap" data-danger={state.danger ? 'true' : 'false'}>
          {state.danger ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          )}
        </div>

        <div className="confirm-modal-body">
          <h3 id="confirm-modal-title">{state.title}</h3>
          <p id="confirm-modal-desc">{state.message}</p>
        </div>

        <div className="confirm-modal-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn btn-secondary confirm-btn-cancel"
            onClick={onCancel}
          >
            {state.cancelText || 'Cancelar'}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={`btn ${state.danger ? 'btn-danger confirm-btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {state.confirmText || 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  )
}

function ConfirmDialogHost({ store }: { store: ConfirmStore }) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot)
  return (
    <ConfirmDialogModal
      state={state}
      onCancel={store.cancel}
      onConfirm={store.confirmAction}
    />
  )
}

export function useConfirm() {
  const [store] = useState<ConfirmStore>(() => createConfirmStore())

  const confirm = useCallback(
    (options: ConfirmOptions): Promise<boolean> => store.open(options),
    [store],
  )

  const ConfirmDialog = useCallback(() => <ConfirmDialogHost store={store} />, [store])

  return { confirm, ConfirmDialog }
}
