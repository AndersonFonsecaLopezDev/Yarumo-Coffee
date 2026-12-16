'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import Image from 'next/image'
import type { MenuItem, MenuItemOptionChoice, MenuItemOptionGroup } from '@/lib/types'
import { ProductPlaceholder } from '@/components/ProductPlaceholder'
import { ArCubeIcon, WhatsAppIcon } from '@/components/icons/CategoryIcons'
import { useI18n } from '@/lib/i18n'
import { useScrollLock } from '@/lib/use-scroll-lock'
import { formatCop } from '@/lib/format'

type GalleryModalProps = {
  item: MenuItem | null
  cartQty?: number
  onAddToCart?: (
    item: MenuItem,
    notes?: string,
    extraPrice?: number,
    choiceIds?: string[],
    choices?: MenuItemOptionChoice[],
  ) => void
  onUpdateQuantity?: (delta: number) => void
  onOpenAr?: (item: MenuItem) => void
  onClose: () => void
}

export default function GalleryModal({
  item,
  cartQty = 0,
  onAddToCart,
  onUpdateQuantity,
  onOpenAr,
  onClose,
}: GalleryModalProps) {
  const { t, language } = useI18n()
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [baristaNotes, setBaristaNotes] = useState<string>('')
  const [isAddedRecently, setIsAddedRecently] = useState(false)
  const [noteSavedNotice, setNoteSavedNotice] = useState(false)
  const [optionValidationError, setOptionValidationError] = useState('')
  const addedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const noteSavedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current)
      if (noteSavedTimeoutRef.current) clearTimeout(noteSavedTimeoutRef.current)
    }
  }, [])

  const [selectedChoicesByGroup, setSelectedChoicesByGroup] = useState<Record<string, string[]>>({})
  const [prevItemKey, setPrevItemKey] = useState<string | null>(null)

  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const swipeStateRef = useRef<{
    pointerId: number | null
    startX: number
    startY: number
    startTime: number
    lastX: number
    lockedAxis: 'x' | 'y' | null
  }>({ pointerId: null, startX: 0, startY: 0, startTime: 0, lastX: 0, lockedAxis: null })

  // Deduplicar URLs para evitar claves duplicadas en miniaturas
  const images = useMemo(() => {
    if (!item) return []
    return Array.from(new Set([item.image_url, ...(item.gallery_urls || [])].filter(Boolean) as string[]))
  }, [item])

  if (item?.id !== prevItemKey) {
    setPrevItemKey(item?.id ?? null)
    setActiveImageIndex(0)
    setBaristaNotes('')
    setOptionValidationError('')
    const initial: Record<string, string[]> = {}
    if (item?.option_groups) {
      for (const group of item.option_groups) {
        const activeChoices = group.choices || []
        if (group.kind === 'single' && group.required && activeChoices.length > 0) {
          initial[group.id] = [activeChoices[0].id]
        } else {
          initial[group.id] = []
        }
      }
    }
    setSelectedChoicesByGroup(initial)
  }

  const { extraDelta, selectedChoiceIds, selectedChoicesList } = useMemo(() => {
    let delta = 0
    const ids: string[] = []
    const choicesList: MenuItemOptionChoice[] = []
    if (!item?.option_groups) {
      return { extraDelta: 0, selectedChoiceIds: ids, selectedChoicesList: choicesList }
    }

    for (const group of item.option_groups) {
      const currentIds = selectedChoicesByGroup[group.id] || []
      for (const cId of currentIds) {
        const found = (group.choices || []).find((c: MenuItemOptionChoice) => c.id === cId)
        if (found) {
          delta += found.price_delta_cop
          ids.push(found.id)
          choicesList.push(found)
        }
      }
    }
    return { extraDelta: delta, selectedChoiceIds: ids, selectedChoicesList: choicesList }
  }, [item, selectedChoicesByGroup])

  const effectivePrice = (item?.price_cop || 0) + extraDelta

  useScrollLock(Boolean(item))

  useEffect(() => {
    if (!item) return

    previousFocusRef.current = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      const targetTag = (event.target as HTMLElement | null)?.tagName
      const isEditingField = targetTag === 'INPUT' || targetTag === 'TEXTAREA'

      if (event.key === 'Escape') {
        onClose()
      } else if (event.key === 'Tab') {
        const dialog = dialogRef.current
        if (!dialog) return
        const focusables = dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        if (focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey) {
          if (document.activeElement === first) {
            event.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
      } else if (!isEditingField && event.key === 'ArrowRight' && images.length > 1) {
        setActiveImageIndex((prev) => (prev + 1) % images.length)
      } else if (!isEditingField && event.key === 'ArrowLeft' && images.length > 1) {
        setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus()
    }
  }, [item, images.length, onClose])

  if (!item) return null

  function handleGalleryPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (images.length <= 1) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button')) return
    swipeStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      lastX: e.clientX,
      lockedAxis: null,
    }
  }

  function handleGalleryPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = swipeStateRef.current
    if (state.pointerId !== e.pointerId) return
    const dx = e.clientX - state.startX
    const dy = e.clientY - state.startY

    if (!state.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      if (Math.abs(dy) > Math.abs(dx)) {
        state.lockedAxis = 'y'
        return
      }
      state.lockedAxis = 'x'
      stageRef.current?.setPointerCapture?.(e.pointerId)
    }

    if (state.lockedAxis !== 'x') return
    state.lastX = e.clientX
    if (stageRef.current) {
      stageRef.current.dataset.swiping = 'true'
      stageRef.current.style.transform = `translate3d(${dx * 0.45}px, 0, 0)`
    }
  }

  function handleGalleryPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    const state = swipeStateRef.current
    if (state.pointerId !== e.pointerId) return
    state.pointerId = null

    const axis = state.lockedAxis
    state.lockedAxis = null
    if (stageRef.current) {
      delete stageRef.current.dataset.swiping
      stageRef.current.style.transform = ''
    }
    if (axis !== 'x') return

    const dx = state.lastX - state.startX
    const elapsed = Math.max(1, performance.now() - state.startTime)
    const velocity = Math.abs(dx) / elapsed

    if (Math.abs(dx) > 48 || velocity > 0.35) {
      if (dx < 0) {
        setActiveImageIndex((prev) => (prev + 1) % images.length)
      } else {
        setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length)
      }
    }
  }

  const displayName = language === 'en' && item.name_en ? item.name_en : item.name
  const displayDesc = language === 'en' && item.description_en ? item.description_en : item.description
  const currentImage = images[activeImageIndex] || images[0]

  function shareProductWhatsapp() {
    if (!item) return
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://yarumo-coffee.vercel.app'
    const link = `${origin}/producto/${item.id}`
    const prefix = t('share_product_text_prefix')
    const message = encodeURIComponent(`${prefix} ${displayName}: ${link}`)
    window.open(`https://api.whatsapp.com/send?text=${message}`, '_blank', 'noopener,noreferrer')
  }

  const effectiveMaxNotesLength = 150

  function handleAddWithCustomization() {
    if (!item || !onAddToCart) return

    // Validar grupos obligatorios (single y multi) antes de agregar al carrito
    if (item.option_groups) {
      for (const group of item.option_groups) {
        if (group.required && (group.choices?.length ?? 0) > 0) {
          const picked = selectedChoicesByGroup[group.id] || []
          if (picked.length === 0) {
            setOptionValidationError(
              language === 'en'
                ? `Please select a required option in "${group.name}".`
                : `Debes elegir al menos una opción en "${group.name}".`,
            )
            return
          }
        }
      }
    }

    setOptionValidationError('')
    const trimmedNotes = baristaNotes.trim().slice(0, effectiveMaxNotesLength)
    const hadNotes = trimmedNotes.length > 0

    // Pasar únicamente las notas libres del barista (las opciones viajan en selectedChoiceIds/selectedChoicesList)
    onAddToCart(item, trimmedNotes, extraDelta, selectedChoiceIds, selectedChoicesList)

    setIsAddedRecently(true)
    if (addedTimeoutRef.current) clearTimeout(addedTimeoutRef.current)
    addedTimeoutRef.current = setTimeout(() => {
      setIsAddedRecently(false)
      addedTimeoutRef.current = null
    }, 1500)

    setBaristaNotes('')

    if (hadNotes) {
      setNoteSavedNotice(true)
      if (noteSavedTimeoutRef.current) clearTimeout(noteSavedTimeoutRef.current)
      noteSavedTimeoutRef.current = setTimeout(() => {
        setNoteSavedNotice(false)
        noteSavedTimeoutRef.current = null
      }, 2500)
    }
  }

  return (
    <div
      className="gallery-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gallery-item-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="gallery-modal-card gallery-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="gallery-viewport"
          onPointerDown={handleGalleryPointerDown}
          onPointerMove={handleGalleryPointerMove}
          onPointerUp={handleGalleryPointerEnd}
          onPointerCancel={handleGalleryPointerEnd}
        >
          <div ref={stageRef} className="gallery-swipe-stage">
            {images.length > 0 ? (
              <Image
                src={currentImage}
                alt={`${displayName} - ${activeImageIndex + 1}`}
                fill
                sizes="(max-width: 768px) 100vw, 640px"
                style={{ objectFit: 'cover' }}
                draggable={false}
                priority
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0 }}>
                <ProductPlaceholder category={item.category} />
              </div>
            )}
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            className="gallery-close-btn"
            onClick={onClose}
            aria-label={t('modal_close_aria')}
          >
            ✕
          </button>

          <span className="gallery-category-pill">{item.category}</span>

          {images.length > 1 && (
            <>
              <button
                type="button"
                className="gallery-nav-btn gallery-nav-prev"
                onClick={() => setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length)}
                aria-label={t('modal_prev_photo')}
              >
                ‹
              </button>
              <button
                type="button"
                className="gallery-nav-btn gallery-nav-next"
                onClick={() => setActiveImageIndex((prev) => (prev + 1) % images.length)}
                aria-label={t('modal_next_photo')}
              >
                ›
              </button>
              <span className="gallery-counter-pill">
                {activeImageIndex + 1} / {images.length}
              </span>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="gallery-thumbnails-strip">
            {images.map((imgUrl, idx) => (
              <button
                key={imgUrl}
                type="button"
                className={`gallery-thumb-btn ${idx === activeImageIndex ? 'active' : ''}`}
                onClick={() => setActiveImageIndex(idx)}
                aria-label={`${t('modal_thumb_aria_prefix')} ${idx + 1}`}
              >
                <Image
                  src={imgUrl}
                  alt={`${t('modal_thumb_aria_prefix')} ${idx + 1}`}
                  fill
                  sizes="64px"
                  style={{ objectFit: 'cover' }}
                />
              </button>
            ))}
          </div>
        )}

        <div className="gallery-details-body">
          <div className="gallery-title-row">
            <h2 id="gallery-item-title" className="gallery-title">
              {displayName}
            </h2>
          </div>

          {displayDesc && <p className="gallery-description">{displayDesc}</p>}

          {item.model_glb_url && onOpenAr && (
            <button
              type="button"
              className="gallery-ar-btn"
              onClick={() => onOpenAr(item)}
              aria-label={`${t('ar_btn_view_on_table_aria_prefix')} ${displayName}`}
            >
              <ArCubeIcon size={17} />
              <span>{t('ar_btn_view_on_table')}</span>
            </button>
          )}

          {optionValidationError && (
            <div className="admin-error" role="alert" style={{ marginTop: 12 }}>
              {optionValidationError}
            </div>
          )}

          {item.option_groups && item.option_groups.length > 0 && (
            <div className="gallery-options-container" style={{ marginTop: 16 }}>
              {item.option_groups.map((group: MenuItemOptionGroup) => {
                const currentSelected = selectedChoicesByGroup[group.id] || []
                return (
                  <div key={group.id} className="gallery-option-group">
                    <div className="gallery-option-header">
                      <span className="gallery-option-title">
                        {group.name}
                        {group.required && <span className="gallery-option-badge-required"> *</span>}
                      </span>
                      <span
                        className={
                          group.required ? 'gallery-option-badge-required' : 'gallery-option-badge-optional'
                        }
                      >
                        {group.required
                          ? group.kind === 'single'
                            ? t('modal_opt_choose_one')
                            : language === 'en'
                              ? 'Required'
                              : 'Obligatorio'
                          : t('modal_opt_optional')}
                      </span>
                    </div>

                    <div className="gallery-option-chips-wrap">
                      {(group.choices || []).map((choice: MenuItemOptionChoice) => {
                        const isSelected = currentSelected.includes(choice.id)
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => {
                              setOptionValidationError('')
                              setSelectedChoicesByGroup((prev) => {
                                if (group.kind === 'single') {
                                  const isAlready = (prev[group.id] || [])[0] === choice.id
                                  return {
                                    ...prev,
                                    [group.id]: !group.required && isAlready ? [] : [choice.id],
                                  }
                                }
                                const list = prev[group.id] || []
                                const nextList = list.includes(choice.id)
                                  ? list.filter((id) => id !== choice.id)
                                  : [...list, choice.id]
                                return { ...prev, [group.id]: nextList }
                              })
                            }}
                            className={`gallery-option-chip ${isSelected ? 'active' : ''}`}
                          >
                            <span>{choice.label}</span>
                            {choice.price_delta_cop > 0 && (
                              <span className="gallery-option-price-delta">
                                (+{formatCop(choice.price_delta_cop)})
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="gallery-barista-card">
            <div>
              <label htmlFor="gallery-barista-notes" className="gallery-barista-label">
                {t('modal_notes_label')}
              </label>
              <input
                id="gallery-barista-notes"
                name="modal-customer-notes"
                type="text"
                maxLength={effectiveMaxNotesLength}
                placeholder={t('modal_notes_ph')}
                value={baristaNotes}
                onChange={(e) => setBaristaNotes(e.target.value)}
                className="gallery-barista-input"
              />
              {noteSavedNotice && (
                <p className="gallery-barista-saved-notice" role="status" aria-live="polite">
                  ✓ {t('modal_barista_saved')}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="gallery-modal-footer">
          <div className="gallery-price-wrap">
            <span className="gallery-price-label">{t('modal_price')}</span>
            <strong className="gallery-price-value">{formatCop(effectivePrice)}</strong>
          </div>

          <div className="gallery-footer-actions">
            {onAddToCart && (
              <button
                type="button"
                className={`gallery-add-btn ${isAddedRecently ? 'is-added' : ''}`}
                onClick={handleAddWithCustomization}
                id="btn-modal-add-to-cart"
                aria-live="polite"
              >
                <span className="gallery-add-btn-labels">
                  <span data-hidden={isAddedRecently ? 'true' : undefined}>
                    + {cartQty > 0 ? t('modal_add_another') : t('modal_add_to_cart')}
                  </span>
                  <span data-hidden={!isAddedRecently ? 'true' : undefined}>
                    {t('modal_added_feedback')}
                  </span>
                </span>
              </button>
            )}

            {onUpdateQuantity && cartQty > 0 && (
              <div className="item-stepper" role="group" aria-label={`${t('stepper_modify_prefix')} ${displayName}`}>
                <button
                  type="button"
                  className="stepper-btn stepper-btn-minus"
                  onClick={() => onUpdateQuantity(-1)}
                  aria-label={`${t('stepper_minus_prefix')} ${displayName}`}
                >
                  −
                </button>
                <span className="stepper-qty" aria-live="polite">
                  {cartQty}
                </span>
                <button
                  type="button"
                  className="stepper-btn stepper-btn-plus"
                  onClick={() => onUpdateQuantity(1)}
                  disabled={cartQty >= 20}
                  aria-label={`${t('stepper_plus_prefix')} ${displayName}`}
                >
                  +
                </button>
              </div>
            )}

            <button
              type="button"
              className="item-share-btn"
              onClick={shareProductWhatsapp}
              aria-label={`${t('modal_share')}: ${displayName}`}
              title={`${t('modal_share')}: ${displayName}`}
            >
              <WhatsAppIcon size={20} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
