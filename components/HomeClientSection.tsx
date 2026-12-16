'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import TableServiceSection from './TableServiceSection'
import PromotionsSection, { type Promotion } from './PromotionsSection'
import MenuCatalog, { type MenuItem, type MenuCategory } from './MenuCatalog'

type HomeClientSectionProps = {
  initialMenu: MenuItem[]
  initialCategories: MenuCategory[]
  initialPromotions: Promotion[]
  whatsappDeliveryNumber: string
  initialItemId?: string
  estimatedWaitTime?: string
}

export default function HomeClientSection({
  initialMenu,
  initialCategories,
  initialPromotions,
  whatsappDeliveryNumber,
  initialItemId,
  estimatedWaitTime,
}: HomeClientSectionProps) {
  const [table, setTable] = useState<{ id: string; label: string } | null>(null)
  const [mesaToken, setMesaToken] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<string>('')
  const [requestedItemRequest, setRequestedItemRequest] = useState<{ id: string; nonce: number } | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleTableResolved = useCallback(
    (resolvedTable: { id: string; label: string } | null, token: string | null) => {
      setTable((prev) =>
        prev?.id === resolvedTable?.id && prev?.label === resolvedTable?.label ? prev : resolvedTable,
      )
      setMesaToken((prev) => (prev === token ? prev : token))
    },
    [],
  )

  const handleToastNotice = useCallback((msg: string) => {
    setToastMessage(msg)
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('')
      toastTimerRef.current = null
    }, 3000)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  // Si llega a la raíz un error, token o código de autenticación (correo, enlace o OAuth), redirigir
  useEffect(() => {
    if (typeof window === 'undefined') return
    const search = window.location.search
    const hash = window.location.hash
    const searchParams = new URLSearchParams(search)
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)

    const hasAuthError =
      searchParams.has('error') ||
      searchParams.has('error_code') ||
      hashParams.has('error') ||
      hashParams.has('error_code')

    if (hasAuthError) {
      window.location.replace('/staff' + search + hash)
      return
    }

    const hasAuthCode =
      (searchParams.has('code') && !searchParams.has('mesa')) || searchParams.has('token_hash')
    if (hasAuthCode) {
      window.location.replace('/auth/callback' + search)
      return
    }

    const hashType = hashParams.get('type')
    const hasAuthToken =
      hashParams.has('access_token') ||
      hashType === 'signup' ||
      hashType === 'recovery' ||
      hashType === 'invite' ||
      hashType === 'magiclink'

    if (hasAuthToken) {
      window.location.replace('/staff' + hash)
    }
  }, [])

  const handleSelectPromoProduct = useCallback((menuItemId: string) => {
    setRequestedItemRequest({ id: menuItemId, nonce: Date.now() })
  }, [])

  return (
    <>
      <TableServiceSection
        estimatedWaitTime={estimatedWaitTime}
        onTableResolved={handleTableResolved}
        onToastNotice={handleToastNotice}
      />

      <PromotionsSection
        promotions={initialPromotions}
        onSelectProduct={handleSelectPromoProduct}
      />

      <MenuCatalog
        initialMenu={initialMenu}
        initialCategories={initialCategories}
        table={table}
        mesaToken={mesaToken}
        whatsappDeliveryNumber={whatsappDeliveryNumber}
        initialItemId={initialItemId}
        requestedItemRequest={requestedItemRequest}
        estimatedWaitTime={estimatedWaitTime}
      />

      <div
        className="toast-notice"
        data-visible={toastMessage ? 'true' : 'false'}
        role="status"
        aria-live="polite"
        aria-hidden={!toastMessage}
      >
        <span>{toastMessage}</span>
      </div>
    </>
  )
}
