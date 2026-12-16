---
name: Yarumo Coffee
description: Menú digital y atención en mesa con estética editorial cafetera de origen
colors:
  forest-ink: "#18362f"
  forest-ink-light: "#254a41"
  parchment-cream: "#f7f1e8"
  paper: "#ffffff"
  paper-warm: "#fffbf5"
  botanical-lime: "#d9e86a"
  terracotta-orange: "#ef805b"
  sage-muted: "#60736d"
  night-surface: "#12211c"
  night-card: "#1b2f28"
  night-card-warm: "#20362e"
  night-muted: "#a3b8b1"
  warning-light: "#b45309"
  warning-dark: "#fbbf24"
typography:
  display:
    fontFamily: "Playfair Display, Georgia, Cambria, Times New Roman, serif"
    fontSize: "clamp(2.3rem, 1.9rem + 2.5vw, 3.8rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Playfair Display, Georgia, Cambria, Times New Roman, serif"
    fontSize: "clamp(1.5rem, 1.35rem + 0.8vw, 1.95rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Playfair Display, Georgia, Cambria, Times New Roman, serif"
    fontSize: "clamp(1.0625rem, 1rem + 0.35vw, 1.1875rem)"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(0.9375rem, 0.9rem + 0.2vw, 1rem)"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(0.75rem, 0.72rem + 0.15vw, 0.8125rem)"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "0.16em"
rounded:
  sm: "8px"
  md: "14px"
  lg: "20px"
  xl: "28px"
  full: "9999px"
spacing:
  sp-1: "4px"
  sp-2: "8px"
  sp-3: "12px"
  sp-4: "16px"
  sp-5: "20px"
  sp-6: "24px"
  sp-8: "32px"
  sp-10: "40px"
  sp-12: "48px"
components:
  button-primary:
    backgroundColor: "{colors.forest-ink}"
    textColor: "{colors.botanical-lime}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.forest-ink-light}"
    textColor: "{colors.botanical-lime}"
  button-cta-cart:
    backgroundColor: "{colors.terracotta-orange}"
    textColor: "{colors.paper}"
    rounded: "{rounded.full}"
    padding: "14px 22px"
  card-menu-item:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.lg}"
    padding: "16px 18px"
  chip-category:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.full}"
    padding: "8px 18px"
---

# Design System: Yarumo Coffee

## Overview

**Creative North Star: "Editorial Cafetera de Origen"**

Yarumo Coffee combina la calidez táctil de una carta impresa de café especial del Quindío con la inmediatez operativa de una web app móvil escaneada desde un QR en mesa. El contraste entre el verde bosque profundo (`#18362f`) y el papel crema (`#f7f1e8`) establece la jerarquía principal, mientras el lima botánico (`#d9e86a`) y el terracota (`#ef805b`) reservan la atención para acentos editoriales y acciones de pedido.

La interfaz prioriza velocidad de lectura en condiciones reales de cafetería (luz natural fuerte en modo claro, ambientes cálidos nocturnos en modo oscuro), targets táctiles generosos (`>= 44px`), cero saltos de layout al hidratar y gestos nativos 1:1 en carrito y galería.

**Key Characteristics:**
- Paleta orgánica de alto contraste en modo claro y oscuro, sincronizada con `<meta name="theme-color">`.
- Emparejamiento editorial **Playfair Display** (títulos) + **Plus Jakarta Sans** (UI, precios tabulares y controles).
- Movimiento contenido y compuesto en GPU (`--ease-out`, `--ease-drawer`) con soporte selectivo de `prefers-reduced-motion`.

## Colors

Paleta inspirada en el follaje del yarumo, el papel artesanal y el tueste cálido, con variantes semánticas dedicadas para modo claro y oscuro en `app/globals.css`.

### Primary
- **Forest Ink** (`#18362f` / `--ink`): Fondo del hero, texto principal en modo claro y acciones primarias.
- **Forest Ink Light** (`#254a41` / `--ink-light`): Estado hover en escritorio para botones primarios.

### Secondary
- **Terracotta Orange** (`#ef805b` / `--orange`): CTA de pedido/carrito flotante, badges de mesa activa, totales y cursor de inputs (`caret-color`).
- **Botanical Lime** (`#d9e86a` / `--lime`): Énfasis tipográfico (`<em>` en hero), texto sobre verde oscuro, selección de texto (`::selection`) y precios/foco en modo oscuro.

### Neutral
- **Parchment Cream** (`#f7f1e8` / `--cream`): Superficie principal en modo claro.
- **Paper / Paper Warm** (`#ffffff`, `#fffbf5`): Tarjetas de producto, modales y superficies secundarias.
- **Sage Muted** (`#60736d` / `--muted`): Descripciones y metadatos en modo claro (`#a3b8b1` en modo oscuro).
- **Night Forest** (`#12211c`, `#1b2f28`, `#20362e`): Superficie y tarjetas en modo oscuro (`:root[data-theme="dark"]`).

### Semantic
- **Warning** (`#b45309` claro / `#fbbf24` oscuro): Avisos de conexión o QR vencido (`.service-card-warning`) usando borde completo y tinte suave, nunca barras laterales unilaterales.

## Typography

**Display Font:** `Playfair Display` (`--font-serif`, fallback `Georgia, Cambria, serif`) — aporta voz editorial de cafetería de especialidad en encabezados, títulos de producto y totales destacados.
**Body & UI Font:** `Plus Jakarta Sans` (`--font-sans`, fallback `-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif`) — legible en tamaños pequeños, botones y cifras.

### Hierarchy
- **Display** (`--text-hero`, 700, `line-height: 1.04`, `letter-spacing: -0.03em`): Solo titular principal del Hero; `text-wrap: balance`.
- **Headline** (`--text-2xl` / `--text-xl`, 700, `line-height: 1.1`): Secciones del catálogo, modales y tarjeta de servicio.
- **Title** (`--text-lg`, 700, `line-height: 1.25`): Nombres de producto en tarjetas (clamp a 2 líneas con `overflow-wrap: anywhere`).
- **Body** (`--text-base` / `--text-sm`, 400–600, `line-height: 1.5`): Descripciones con `text-wrap: pretty`.
- **Label / Eyebrow** (`--text-xs`, 800, uppercase, `letter-spacing: 0.16em`): Etiquetas de contexto y precios con `font-variant-numeric: tabular-nums`.

## Layout

- **Contenedores**: Máximo `1080px` en servicio en mesa y tracker; catálogo y footer fluidos con padding horizontal `5vw`–`6vw` en desktop y `16px` en móvil.
- **Escala de espaciado**: Base de `4px / 8px` (`--sp-1: 4px` hasta `--sp-12: 48px`).
- **Breakpoints principales**: `<= 768px` (stack de hero y servicio en columna), `<= 640px` (catálogo 1 columna, header compacto `64px`), `<= 480px` (botón flotante de carrito ancho completo con `safe-area-inset-bottom`, header iconos `44x44px`).
- **Estabilidad**: `scrollbar-gutter: stable` en `html` y `viewport-fit: cover` con `env(safe-area-inset-*)` en header, carrito y toasts.

## Elevation & Depth

Combinación de bordes finos (`--border`) con sombras cálidas tintadas de verde bosque (`rgba(24, 54, 47, ...)`) para distinguir superficie de fondo, tarjetas y overlays.

**Shadow Vocabulary:**
- `--shadow-sm`: `0 2px 6px rgba(24, 54, 47, 0.04)` — tarjetas en reposo, buscador y pills de categoría.
- `--shadow-md`: `0 8px 24px rgba(24, 54, 47, 0.08)` — elevación hover en escritorio y tracker de pedido.
- `--shadow-lg`: `0 16px 40px rgba(24, 54, 47, 0.12)` — tarjeta de servicio flotante y modales de confirmación.
- `--shadow-orange`: `0 8px 20px rgba(239, 128, 91, 0.28)` — botones primarios de servicio y envío de pedido.
- `--shadow-lime`: `0 8px 20px rgba(217, 232, 106, 0.32)` — CTA principal del hero sobre fondo oscuro.

## Shapes

- **Tarjetas y contenedores**: `--radius-lg` (`20px`) para tarjetas de menú y servicio; `--radius-xl` (`28px`) para modales de galería y AR.
- **Botones de formulario e inputs**: `--radius-md` (`14px`) / `--radius-sm` (`8px`).
- **Controles táctiles, chips, pills y CTA flotante**: `--radius-full` (`9999px`).
- **Ventana editorial de foto en Hero**: arco superior orgánico `border-radius: 140px 140px 24px 24px` (`120px 120px 20px 20px` en móvil).

## Components

- **Buttons (`.btn`, `.item-add-btn`, `.service-btn`, `.cart-submit-order-btn`)**: Controles con feedback inmediato `:active { transform: scale(0.97) }`, `:hover` encapsulado en `@media (hover: hover) and (pointer: fine)`, `touch-action: manipulation`, `user-select: none` y anillo `:focus-visible` de `2px solid var(--border-focus)`.
- **Category Chips (`.category-tab`)**: Píldoras horizontales en tira con `overscroll-behavior-x: contain`, estado activo invertido (`--ink` / `--lime`).
- **Product Card (`.item-card`)**: Imagen `4/3` (`16/10` en móvil) o `ProductPlaceholder`, título clamp 2 líneas, descripción clamp 2 líneas, footer flexible con precio `tabular-nums` y swap fluido a `.item-stepper` (`min-height: 44px`).
- **Order Cart Drawer (`.cart-modal-dialog`)**: Panel lateral `min(480px, 100%)` × `100dvh`, entrada con `--ease-drawer` (`320ms`), arrastre horizontal 1:1 hacia la derecha para cerrar, `overscroll-behavior: contain` y padding `safe-area`.
- **Gallery & AR Modals (`.gallery-modal-card`, `.ar-modal-card`)**: Modales centrados `max-height: min(90dvh, 820px)`, swipe horizontal 1:1 entre fotos en galería, botón de agregar con etiquetas apiladas en grid (sin cambio de ancho) y visor `@google/model-viewer` en AR.
- **Inputs (`.search-input-wrap`, `.delivery-input`, `.gallery-barista-input`)**: Mínimo `16px` en `@media (pointer: coarse)` para evitar auto-zoom en iOS Safari, `caret-color: var(--orange)` y pistas `enterKeyHint` / `inputMode` / `autoComplete`.

## Do's and Don'ts

### Do:
- **Do** usar los tokens semánticos (`--surface`, `--surface-card`, `--text`, `--text-muted`, `--border`, `--warning*`) para garantizar paridad entre modo claro y oscuro.
- **Do** encapsular cualquier `:hover` con `transform` o elevación dentro de `@media (hover: hover) and (pointer: fine)` y ofrecer feedback `:active` (`scale(0.97)`).
- **Do** aplicar `font-variant-numeric: tabular-nums` en todos los precios, contadores y totales, y `min-width: 0` + `overflow-wrap: anywhere` en filas flex con texto dinámico.
- **Do** usar `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`) para UI y `--ease-drawer` (`cubic-bezier(0.32, 0.72, 0, 1)`) para drawers, animando solo `transform` y `opacity`.

### Don't:
- **Don't** usar `transition: all`, animar `box-shadow` / `top` / `background-position`, ni usar `@keyframes` en toasts o superficies interrumpibles.
- **Don't** renderizar `null` antes de hidratar componentes visibles en el header o above-the-fold (reserva siempre el espacio real para evitar CLS).
- **Don't** poner fuentes menores a `16px` en inputs sobre dispositivos táctiles ni deshabilitar zoom con `user-scalable=no`.
- **Don't** usar barras unilaterales (`border-left: 4px solid ...`) en tarjetas redondeadas ni colores hexadecimales sueltos fuera de `:root`.
