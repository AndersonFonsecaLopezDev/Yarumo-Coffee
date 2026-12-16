# 001 — Replace `transition: all` and off-GPU `pulse-ring`

- **Status**: TODO
- **Commit**: dac4f0c
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 1 file (`app/globals.css`), ~9 targeted edits

## Problem

Eight interactive classes in `app/globals.css` use `transition: all var(--transition-fast)`, which animates unintended layout and paint properties off the GPU (including `width`, `height`, `padding`, and `box-shadow` changes during responsive or state updates). Additionally, `.header-table-badge .table-indicator-dot` runs an infinite `@keyframes pulse-ring` animating `box-shadow`, triggering repaint on every animation frame while a table session is active.

Current code verbatim:

```css
/* app/globals.css:190 — .btn */
  transition: all var(--transition-fast);

/* app/globals.css:419-431 — pulse-ring */
@keyframes pulse-ring {
  0% { box-shadow: 0 0 0 0 rgba(224, 90, 43, 0.45); }
  70% { box-shadow: 0 0 0 6px rgba(224, 90, 43, 0); }
  100% { box-shadow: 0 0 0 0 rgba(224, 90, 43, 0); }
}

/* app/globals.css:447 — .lang-toggle-btn */
  transition: all var(--transition-fast);

/* app/globals.css:1782 — .cart-modal-close */
  transition: all var(--transition-fast);

/* app/globals.css:2014 — .delivery-payment-btn */
  transition: all var(--transition-fast);

/* app/globals.css:2168 — .cart-submit-order-btn */
  transition: all var(--transition-fast);

/* app/globals.css:3089 — .gallery-option-chip */
  transition: all var(--transition-fast);

/* app/globals.css:3168 — .cart-clear-btn */
  transition: all var(--transition-fast);

/* app/globals.css:3219 — .item-share-btn */
  transition: all var(--transition-fast);
```

## Target

Every transition explicitly names only the properties it actually changes, keeping motion on composite-friendly `transform` and `opacity` plus inexpensive color/border transitions:

```css
/* .btn */
transition: transform 160ms var(--ease-out), background-color 160ms ease, border-color 160ms ease, color 160ms ease, opacity 160ms ease;

/* .lang-toggle-btn, .delivery-payment-btn, .gallery-option-chip, .cart-clear-btn */
transition: transform 160ms var(--ease-out), background-color 160ms ease, border-color 160ms ease, color 160ms ease;

/* .cart-modal-close, .cart-submit-order-btn, .item-share-btn */
transition: transform 160ms var(--ease-out), background-color 160ms ease, color 160ms ease, opacity 160ms ease;

/* pulse-ring on pseudo-element using transform + opacity only */
.header-table-badge .table-indicator-dot {
  position: relative;
}
.header-table-badge .table-indicator-dot::after {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  border: 2px solid rgba(224, 90, 43, 0.45);
  animation: pulse-ring 2s infinite cubic-bezier(0.23, 1, 0.32, 1);
  pointer-events: none;
}
@keyframes pulse-ring {
  0% { transform: scale(0.8); opacity: 0.9; }
  70% { transform: scale(1.9); opacity: 0; }
  100% { transform: scale(1.9); opacity: 0; }
}
```

## Repo conventions to follow

- Motion tokens live in `:root` in `app/globals.css:67-70`.
- Exemplar already using explicit properties: `.category-tab` (`app/globals.css:1091`) lists `transition: transform var(--transition-fast), background var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);`.

## Steps

1. In `app/globals.css`, replace each of the 8 `transition: all var(--transition-fast);` declarations (`.btn`, `.lang-toggle-btn`, `.cart-modal-close`, `.delivery-payment-btn`, `.cart-submit-order-btn`, `.gallery-option-chip`, `.cart-clear-btn`, `.item-share-btn`) with the explicit property lists in Target above.
2. In `app/globals.css`, refactor `@keyframes pulse-ring` and `.header-table-badge .table-indicator-dot` to animate `transform` and `opacity` on a `::after` pseudo-element instead of `box-shadow`.

## Boundaries

- Do NOT touch any `.tsx` files or DOM structure.
- Do NOT change hover/active colors or layout geometry.
- Do NOT add new dependencies.
- If line numbers have drifted since `dac4f0c`, locate by selector name; if a selector was removed, STOP and report.

## Verification

- **Mechanical**: `npm run typecheck`, `npm run lint`, and `npm run build` all pass with zero errors. Grep `transition:\s*all` in `app/globals.css` returns 0 matches.
- **Feel check**:
  - Open DevTools → Rendering → enable **Paint flashing** and open `/?mesa=1` so `.header-table-badge` is visible. Confirm the pulsing dot does NOT trigger continuous green paint flashes.
  - Press and hover `.btn`, `.cart-submit-order-btn`, and `.gallery-option-chip` at 10% playback speed in DevTools Animations panel and confirm smooth scale + color transitions without layout jitter.
- **Done when**: Zero `transition: all` remain in `app/globals.css`, `pulse-ring` runs compositor-only, and build passes.
