# Guía de Modelos 3D y Realidad Aumentada ("Ver en tu mesa") — Yarumo Coffee

Esta guía explica paso a paso cómo crear, optimizar y subir modelos 3D reales de los productos de **Yarumo Coffee** para la función **"Ver en tu mesa"** (Realidad Aumentada a escala real en iPhone y Android).

---

## 1. ¿Cómo funciona "Ver en tu mesa"?

Cuando un producto tiene un archivo `.glb` configurado, la carta digital muestra el botón **"Ver en tu mesa"**:

- **En celular Android (Chrome / Edge / Samsung Internet):** abre el visor 3D y, al tocar **"Ver en tu mesa"**, activa **WebXR** o **Google Scene Viewer** usando el archivo `.glb`.
- **En iPhone / iPad (Safari / Chrome iOS):** usa **AR Quick Look** con el archivo `.usdz` (si no se sube `.usdz`, `<model-viewer>` genera una conversión automática desde el `.glb`, aunque subir `.usdz` da mejores materiales y carga más rápida en iOS).
- **En computador de escritorio:** muestra el visor 3D interactivo (rotar y hacer zoom) junto al mensaje *"Abre esta página desde tu celular para verlo en tu mesa"*.

> **Modelo de prueba incluido:** el repositorio incluye `public/models/cappuccino-demo.glb` (285 KB, licencia CC0 / Dominio Público derivada de Khronos `glTF-Sample-Assets` / Poly Haven, comprimida con Draco y texturas WebP de 1024 px) vinculado al producto **Cappuccino** para verificar toda la infraestructura. Reemplázalo cuando escanees tu propia taza de Yarumo.

---

## 2. Qué productos conviene priorizar

No es necesario escanear toda la carta el primer día. Empieza con **5 a 8 productos estrella** con formas ricas, colores apetitosos y buen volumen en 3D:

### Alta prioridad (se ven espectaculares en 3D)
1. **Croissants** (Croissant almendrado, Croissant de Nutella, Croissant sencillo) — la textura hojaldrada escanea muy bien.
2. **Tortas y Brownies** (Torta de Almojábana, Cheesecake, Torta de Chocolate, Brownie con Nutella) — destacan el tamaño real de la porción.
3. **Pizzetas** (Pollo y Champiñones, Pepperoni, Napolitana) — el cliente aprecia el diámetro real (~28–30 cm) sobre su mesa.
4. **Cappuccino / Latte con arte latte** — icónico de la cafetería (taza cerámica opaca + espuma con diseño).
5. **Frappés / Limonada de coco / Malteadas con topping** — si tienen crema chantilly, salsas o escarchado opaco.
6. **Sándwich Yarumo** — con corte diagonal mostrando las capas interiores.

### Baja prioridad (evitar al principio)
- Botellas de agua, gaseosas o cervezas de vidrio transparente (la fotogrametría sufre con superficies transparentes o tipo espejo).
- Bebidas líquidas claras en vaso de vidrio sin espuma ni textura.

---

## 3. Cómo escanear productos reales (Fotogrametría / Gaussian Splat / NeRF)

### Herramientas recomendadas

| Herramienta | Dispositivos | Mejor para | Formatos de exportación |
| :--- | :--- | :--- | :--- |
| **Polycam** | iPhone / Android | Escaneo rápido en modo *Photo Mode* (fotogrametría) y recorte en la app | `.glb`, `.usdz` |
| **KIRI Engine** | iPhone / Android | Fotogrametría precisa y *3DGS-to-Mesh* (buena con texturas de panadería) | `.glb`, `.obj`, `.fbx` |
| **Luma AI** | iPhone / Android / Web | Capturas NeRF / Gaussian Splat con reflejos suaves (tazas esmaltadas) | `.glb`, `.usdz` |
| **Apple Object Capture** | iPhone Pro (LiDAR) + Mac | Máxima fidelidad de textura y escala automática en metros | `.usdz` (luego convertir a `.glb`) |

### Consejos de captura en cafetería (clave para un resultado apetitoso)
- **Luz difusa y uniforme:** usa luz natural junto a una ventana (sin sol directo que genere sombras duras). Evita flash.
- **Superficie mate:** coloca el producto sobre una mesa de madera mate o cartulina neutra (evita manteles brillantes o mesas de vidrio).
- **Trayectoria de fotos:** toma **60 a 100 fotos** rodeando el producto en 3 alturas:
  1. Anillo bajo (casi al nivel de la mesa, ~15°).
  2. Anillo medio (~45°).
  3. Vista cenital (~75°–85°, clave para arte latte, toppings y pizzetas).
- **Estabilidad:** asegúrate de que el producto no se mueva ni se derrita durante los 2–3 minutos de captura (para frappés o crema, ten todo listo antes de servir).
- **Referencia de escala:** coloca momentáneamente una regla o mide el diámetro real del plato/taza (en centímetros) para ajustar la escala exacta en Blender.

---

## 4. Limpieza, escala real y compresión

### Presupuesto de rendimiento (obligatorio)
- **Peso máximo `.glb`:** **3 MB** (objetivo ideal: **< 1.5 MB**).
- **Peso máximo `.usdz`:** **5 MB** (ideal **< 2.5 MB**).
- **Texturas:** máximo **1024 × 1024 px** (WebP o JPEG).
- **Compresión de geometría:** **Draco** o **Meshopt**.
- **Escala real en metros y base en `y = 0`:**

| Producto | Tamaño realista sugerido (en metros) |
| :--- | :--- |
| Taza de Cappuccino / Espresso doble | ~0.08 – 0.10 m de diámetro (plato ~0.14 m) |
| Croissant | ~0.13 – 0.16 m de largo |
| Porción de torta / Cheesecake | ~0.10 – 0.12 m de largo |
| Brownie | ~0.08 – 0.10 m de lado |
| Pizzeta personal | ~0.26 – 0.30 m de diámetro |
| Vaso Frappé 12–16 oz | ~0.14 – 0.18 m de alto |

### Paso A: Limpiar y escalar en Blender (gratuito)
1. Abre **Blender** e importa el archivo escaneado (`File → Import → glTF 2.0` o `.obj`).
2. Elimina restos de la mesa o fondo en *Edit Mode* para que quede únicamente el plato/producto.
3. Verifica las unidades en *Scene Properties → Units → Metric (Meters)*.
4. Presiona `N` para ver **Dimensions** y escala el objeto hasta que coincida con la medida real medida con regla (por ejemplo, `X = 0.14 m` para plato de cappuccino o `0.28 m` para pizzeta).
5. Aplica la escala: `Ctrl + A → Scale`.
6. **Apoya la base en `Y = 0` (en glTF el eje vertical es Y; en Blender es Z):**
   - Centra el objeto en `X = 0, Y = 0` (en Blender) y mueve la base inferior exactamente a `Z = 0` (al exportar a glTF con *+Y Up*, Blender lo convierte automáticamente en `Y = 0`).
7. Exporta: `File → Export → glTF 2.0 (.glb)` con *Format: glTF Binary (.glb)* y *+Y Up* activado.

### Paso B: Optimizar y comprimir con `gltf-transform`
Con Node.js instalado, ejecuta un solo comando para reducir texturas a 1024 px, convertirlas a WebP y aplicar compresión **Draco**:

```bash
npx @gltf-transform/cli optimize entrada.glb salida-optimizada.glb \
  --compress draco \
  --texture-compress webp \
  --texture-size 1024
```

Alternativa con **Meshopt** (muy rápida en celulares de gama media):

```bash
npx @gltf-transform/cli optimize entrada.glb salida-optimizada.glb \
  --compress meshopt \
  --texture-compress webp \
  --texture-size 1024
```

Verifica que `salida-optimizada.glb` pese **menos de 1.5 MB** (nunca más de 3 MB).

---

## 5. Conversión a `.usdz` para iPhone (AR Quick Look)

Para que la experiencia en iPhone cargue al instante y respete iluminación y escala real:

### Opción 1: Apple Reality Converter (macOS, recomendada)
1. Descarga **Reality Converter** desde el portal gratuito de Apple Developer.
2. Arrastra `salida-optimizada.glb` dentro de Reality Converter.
3. Revisa que los materiales, sombras y escala se vean correctos en la vista previa.
4. Ve a `File → Export...` y guarda como `producto.usdz`.

### Opción 2: Línea de comandos `usdzconvert` (macOS)
Con Apple USDZ Tools instalado:

```bash
usdzconvert salida-optimizada.glb producto.usdz
```

### Opción 3: Sin Mac (Windows / Linux)
- Si escaneaste con **Polycam** o **Luma AI**, exporta directamente ambos archivos: `.glb` y `.usdz` desde la misma captura.
- También puedes usar **Blender 4+** (`File → Export → Universal Scene Description (.usd/.usdz)`) o dejar el campo `.usdz` vacío temporalmente: `<model-viewer>` convertirá el `.glb` al vuelo en iOS.

---

## 6. Subir los modelos a Yarumo Coffee

### Forma recomendada: desde el panel `/staff`
1. Ingresa a `/staff` con cuenta de administrador (`owner` o `manager`).
2. Ve a la pestaña **Menú** y haz clic en **Editar** en el producto deseado.
3. Abre la sección desplegable **Realidad Aumentada 3D ("Ver en tu mesa") — Opcional**.
4. Sube tu archivo `.glb` (y opcionalmente `.usdz` y un póster).
   - El panel sube automáticamente los archivos al bucket público **`product-models`** en Supabase Storage con cabeceras de caché (`Cache-Control: max-age=31536000`).
5. Haz clic en **Actualizar**. En pocos segundos el botón **"Ver en tu mesa"** aparecerá en la tarjeta y en el detalle del producto.

### Forma alternativa: directo en Supabase Storage
1. Entra al panel de Supabase → **Storage → `product-models`**.
2. Sube el archivo con `Cache-Control: 31536000`.
3. Copia la URL pública y pégala en el campo `model_glb_url` / `model_usdz_url` del producto en `/staff`.

---

## 7. Cómo consultar qué productos generan más interés en AR

Cada vez que un cliente abre el visor 3D (`ar_open`) o activa la cámara AR (`ar_launch`), el sitio registra un evento en la tabla `public.ar_analytics_events`. Puedes consultar el ranking desde **Supabase SQL Editor**:

```sql
select
  m.name as producto,
  count(*) filter (where e.event_type = 'ar_open') as aperturas_3d,
  count(*) filter (where e.event_type = 'ar_launch') as lanzamientos_ar,
  round(
    100.0 * count(*) filter (where e.event_type = 'ar_launch')
    / nullif(count(*) filter (where e.event_type = 'ar_open'), 0),
    1
  ) as tasa_conversion_ar_pct
from public.ar_analytics_events e
join public.menu_items m on m.id = e.menu_item_id
where e.created_at >= now() - interval '30 days'
group by m.id, m.name
order by aperturas_3d desc;
```

---

## 8. Lista de verificación antes de publicar un modelo nuevo

- [ ] Peso del `.glb` menor a 3 MB (ideal < 1.5 MB).
- [ ] Texturas máximo 1024 px y compresión Draco/Meshopt aplicada.
- [ ] Probado sobre una mesa real en **iPhone (Safari)** y **Android (Chrome)**.
- [ ] El tamaño sobre la mesa coincide con el producto físico real (`ar-scale="fixed"`).
- [ ] La base apoya sobre la mesa sin flotar ni hundirse (`y = 0`).
- [ ] El producto tiene también una buena foto principal (`image_url`) como póster y respaldo.
