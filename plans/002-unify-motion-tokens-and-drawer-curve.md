# 002 — Unify easing tokens, drawer curve, and badge/cart timing

- **Status**: TODO
- **Commit**: dac4f0c
- **Severity**: MEDIUM
- **Category**: Cohesion & tokens / Easing & duration
- **Estimated scope**: 1 file (`app/globals.css`), ~8 targeted edits

## Problem

1. Five animations hardcode `cubic-bezier(0.16, 1, 0.3, 1)` instead of referencing shared tokens, while backdrops use the weak built-in `ease-out`.
2. `.cart-modal-dialog` is a full-height slide-over drawer (`cartSlideLeft 0.28s cubic-bezier(0.16, 1, 0.3, 1)`) rather than using the dedicated iOS-style drawer curve (`cubic-bezier(0.32, 0.72, 0, 1)`).
3. `.floating-cart-btn` enters over `0.35s` (exceeding the 300ms UI budget), and `.cart-badge-count` (`badgePop`) scales from `0.6` to `1.2` to `1`, which is overly bouncy for Yarumo Coffee's crisp editorial aesthetic.

Current code verbatim:

```css
/* app/globals.css:67-70 */
  --ease-snappy: cubic-bezier(0.16, 1, 0.3, 1);
  --transition-fast: 160ms var(--ease-snappy);
  --transition-normal: 240ms var(--ease-snappy);

/* app/globals.css:1621 */
  animation: floatIn 0.35s cubic-bezier(0.16, 1, 0.3, 1);

/* app/globals.css:1669-1676 */
  animation: badgePop 0.28s var(--ease-snappy);
@keyframes badgePop {
  0% { transform: scale(0.6); }
  60% { transform: scale(1.2); }
  100% { transform: scale(1); }
}

/* app/globals.css:1727, 1744 */
  animation: cartFadeIn 0.22s ease-out;
  animation: cartSlideLeft 0.28s cubic-bezier(0.16, 1, 0.3, 1);

/* app/globals.css:2215, 2238, 2948, 2960, 3387, 3405 */
  animation: galleryBackdropIn 0.2s ease-out;
  animation: galleryCardPop 0.24s cubic-bezier(0.16, 1, 0.3, 1);
  animation: fadeInModal 160ms ease-out;
  animation: scaleInModal 200ms cubic-bezier(0.16, 1, 0.3, 1);
```

## Target

```css
/* :root tokens in app/globals.css */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --ease-snappy: var(--ease-out);
  --transition-fast: 160ms var(--ease-out);
  --transition-normal: 240ms var(--ease-out);

/* .floating-cart-btn */
  animation: floatIn 240ms var(--ease-out);

/* .cart-badge-count */
  animation: badgePop 180ms var(--ease-out);
@keyframes badgePop {
  0% { transform: scale(0.9); opacity: 0.7; }
  100% { transform: scale(1); opacity: 1; }
}

/* .cart-modal-overlay & .cart-modal-dialog */
  animation: cartFadeIn 220ms var(--ease-out);
  animation: cartSlideLeft 320ms var(--ease-drawer);

/* .gallery-modal-overlay, .ar-modal-overlay, .confirm-modal-overlay */
  animation: galleryBackdropIn 200ms var(--ease-out);
  animation: fadeInModal 160ms var(--ease-out);

/* .gallery-modal-card, .ar-modal-card, .confirm-modal-content */
  animation: galleryCardPop 240ms var(--ease-out);
  animation: scaleInModal 200ms var(--ease-out);
```

## Repo conventions to follow

- All design tokens live in `:root` at the top of `app/globals.css`. Keep `--ease-snappy: var(--ease-out);` as an alias so any existing reference continues to work.

## Steps

1. Add `--ease-out`, `--ease-in-out`, and `--ease-drawer` to `:root` in `app/globals.css` and alias `--ease-snappy` to `var(--ease-out)`.
2. Update `.floating-cart-btn` animation duration to `240ms var(--ease-out)`.
3. Update `.cart-badge-count` and `@keyframes badgePop` to `180ms var(--ease-out)` scaling from `0.9` to `1`.
4. Update `.cart-modal-dialog` to `cartSlideLeft 320ms var(--ease-drawer)`.
5. Replace hardcoded `cubic-bezier(0.16, 1, 0.3, 1)` and bare `ease-out` in modal/drawer animations with `var(--ease-out)`.

## Boundaries

- Do NOT modify React components or markup.
- Do NOT remove or rename `--ease-snappy` (keep it aliased).
- Do NOT add new dependencies.

## Verification

- **Mechanical**: `npm run typecheck`, `npm run lint`, and `npm run build` pass. Grep `cubic-bezier\(0\.16` in `app/globals.css` returns 0 matches.
- **Feel check**:
  - Add an item to the cart: confirm `.floating-cart-btn` enters briskly (<= 240ms) and `.cart-badge-count` settles cleanly without cartoonish bounce.
  - Open the cart drawer at 10% playback in DevTools Animations panel: confirm the drawer decelerates smoothly like a native sheet (`--ease-drawer`).
  - Open GalleryModal, ProductArModal, and ConfirmModal: confirm consistent crisp deceleration across all three.
- **Done when**: All modal/drawer/badge animations use shared tokens and feel cohesive at 10% and 100% playback.
