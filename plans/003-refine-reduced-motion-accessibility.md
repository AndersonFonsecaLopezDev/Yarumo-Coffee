# 003 — Preserve opacity feedback under `prefers-reduced-motion`

- **Status**: TODO
- **Commit**: dac4f0c
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 1 file (`app/globals.css`), 1 block replacement

## Problem

The global `@media (prefers-reduced-motion: reduce)` rule in `app/globals.css:292-299` forces `0.01ms !important` on every animation and transition across the entire DOM. This eliminates helpful opacity/color state transitions (modals, toast, focus rings) and freezes the AR loading spinner (`.ar-spinner`), making the app appear broken rather than calmer for reduced-motion users.

Current code verbatim:

```css
/* app/globals.css:291-299 */
/* Global Reduced Motion */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

## Target

Drop spatial movement, transforms, and continuous decorative pulses, while preserving gentle `150ms ease` opacity/color feedback and keeping scroll instant:

```css
@keyframes reducedFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }

  .header-table-badge .table-indicator-dot,
  .header-table-badge .table-indicator-dot::after,
  .skeleton-card,
  .skeleton-line {
    animation: none;
  }

  .cart-modal-dialog,
  .gallery-modal-card,
  .ar-modal-card,
  .confirm-modal-content,
  .floating-cart-btn,
  .toast-notice,
  .cart-badge-count {
    animation: reducedFadeIn 150ms ease;
  }

  .item-card,
  .item-media img,
  .btn,
  .category-tab,
  .item-add-btn,
  .stepper-btn,
  .floating-cart-btn,
  .cart-submit-order-btn {
    transition-property: opacity, background-color, border-color, color;
    transition-duration: 150ms;
    transition-timing-function: ease;
  }
}
```

## Repo conventions to follow

- Reduced-motion rules live in `app/globals.css` right after `.skip-link`.

## Steps

1. Replace the `@media (prefers-reduced-motion: reduce)` block at `app/globals.css:291-299` with the `@keyframes reducedFadeIn` and targeted `@media (prefers-reduced-motion: reduce)` block from Target above.

## Boundaries

- Do NOT modify any `.tsx` files.
- Do NOT disable `.ar-spinner` rotation completely (a slow spinner indicates active 3D model loading, or leave it gentle).
- Do NOT add new dependencies.

## Verification

- **Mechanical**: `npm run typecheck`, `npm run lint`, and `npm run build` pass.
- **Feel check**:
  - In Chrome DevTools → Rendering → enable `prefers-reduced-motion: reduce`.
  - Open Cart drawer, Gallery modal, and Confirm modal: confirm there is zero sliding/scaling movement, while a gentle 150ms opacity fade remains.
  - Hover/tap buttons and cards: confirm color/background feedback remains without transform jumps.
- **Done when**: Reduced motion removes spatial movement while keeping subtle opacity/color state feedback.
