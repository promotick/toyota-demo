---
name: zonacards-ui
description: Construye interfaces Angular 21 o 22 con el sistema de diseño Zonacards (@zonacards/ui). Úsala al crear o modificar pantallas, formularios, listados, tablas, dashboards, overlays o flujos móviles en un proyecto Angular que usa o va a usar @zonacards/ui, al instalar o configurar el paquete, o cuando el usuario mencione Zonacards, Giftealo, Enjoy o Motiva, "zc-*" o el sistema de diseño.
---

# Zonacards UI para Angular

`@zonacards/ui` es un sistema de diseño para Angular 21 y 22 (standalone, signals, zoneless, OnPush) con Tailwind v4, Transloco y primitivas de spartan/CDK. Cada componente es un punto de entrada propio, como Angular Material.

Tu trabajo con esta skill: **componer pantallas con componentes `zc-*` existentes y tokens del sistema**, no inventar UI. Si dudas entre crear algo y usar un componente, busca primero en [references/components.md](references/components.md).

> **Otras plataformas**: esta skill es solo para Angular. Los principios comunes (estados, textos, formato, accesibilidad, marcas) están en `zonacards-principles`; Android (Compose) e iOS (SwiftUI) en `zonacards-native`.

## Flujo de trabajo

1. **¿Está instalado?** Revisa `package.json`. Si falta, sigue [references/setup.md](references/setup.md) (instalación, estilos, assets, traducciones).
2. **Elige la plantilla de página** (sección "Pantallas") y **parte de su receta** en [references/recipes.md](references/recipes.md): listado, ficha, formulario, flujo de varios pasos y dashboard, ya compuestos con `zc-*` y comprobados contra la API. Casi toda pantalla nueva se parece a una de ellas.
3. **Elige componentes** con la tabla de decisión de abajo y el catálogo de [references/components.md](references/components.md). Antes de usar uno, mira su API exacta y un ejemplo real en [references/api.md](references/api.md): no adivines inputs.
4. **Cubre todos los estados**: cargando, vacío, sin resultados, error, y la vista móvil.
5. **Textos en i18n** del proyecto, montos y fechas con los helpers de `@zonacards/ui/core`.
6. **Verifica** con la lista de [references/checklist.md](references/checklist.md) antes de dar la tarea por terminada.

## Reglas que no se rompen

- **Imports por subruta**: `import { ButtonDirective } from '@zonacards/ui/button'`. Nunca `from '@zonacards/ui'` (el barril mete todo al bundle inicial) ni `@zonacards/ui/helm` (interno).
- **Tipografía con la escala**: `text-2xs`, `text-tiny`, `text-caption`, `text-body-sm`, `text-body`, `text-title-sm`, `text-title`, `text-heading`, `text-display-sm`, `text-display`, `text-display-lg` (tamaño e interlineado). Nunca `text-[13px]`. Capas con `z-(--z-*)` (`--z-sticky`, `--z-floating`, `--z-toast`…), nunca `z-[1100]`.
- **Solo tokens**: utilidades de Tailwind sobre tokens (`bg-surface`, `bg-surface-2`, `text-muted`, `border-border`, `text-primary`, `h-target`, `rounded-md`). Para campos, tarjetas, hojas y botones usa los nombres de forma por marca (`rounded-control`, `rounded-card`, `rounded-sheet`, `rounded-button`, `h-field`/`min-h-field`, `bg-field-bg`, `border-field-bd`): así una marca cambia la forma sin tocar el componente. Nunca hexadecimales, `px` sueltos de color, radios o alturas fijas, ni colores de Tailwind por defecto (`bg-blue-500`). Colores de marca: redefine `--brand-*` en CSS.
- **Nada nativo cuando hay componente**: no `<select>`, no `title=""` para ayudas, no `confirm()`/`alert()`, no `<dialog>` propio, no toasts propios, no emojis como íconos.
- **Íconos**: `<zc-icon name="s:nombre">` (Solar Linear; sufijo `-bold` para estado activo; `l:` Lucide solo si Solar no lo tiene). Banderas con `<zc-flag>`, logos de pago con `<zc-logo>`/`<zc-pay-badge>`.
- **Textos**: todo texto visible desde Transloco. En `computed()` usa `injectTranslate()` de `@zonacards/ui/core`, no `TranslocoService.translate()`. No guardes textos traducidos en datos dentro de un handler: guarda la causa y traduce al dibujar.
- **Formato**: montos con `formatMoney()` o `<zc-money>` (por defecto `display: 'auto'`: "CLP 12.345" donde el símbolo sería "$"; no lo cambies a `'symbol'` en vistas con varios países), fechas con `formatDate()`, relativas con `formatRelative()`, teléfonos con `formatPhone()`. Nunca a mano ni con `DatePipe`/`CurrencyPipe`. Fechas de calendario como ISO `aaaa-mm-dd` (`todayIso()`, `addDays()`).
- **Angular moderno**: standalone, `ChangeDetectionStrategy.OnPush`, signals, `input()`/`output()`/`model()`, `inject()`, `@if`/`@for`/`@defer`, `httpResource` (consulta `hasValue()` antes de `value()`).
- **Accesibilidad**: todo operable con teclado, foco visible, botones de solo ícono con `aria-label`, targets de 48 px (56 en táctil, ya resuelto con `h-target`), estado siempre con ícono + texto (nunca solo color).

## Qué componente usar

Más abajo, en la tabla, y en [references/components.md](references/components.md) están todos. Lo agregado después de la primera versión del catálogo, por necesidad:

| Necesitas | Usa |
| --- | --- |
| Departamento › provincia › distrito del Perú | `zc-ubigeo-select` (valor = código de distrito de 6 dígitos; `(located)` da las coordenadas) |
| Punto exacto en el mapa (entrega, local) | `zc-location-picker` sobre `zc-geo-map`; `[center]` desde el distrito elegido |
| Términos o privacidad y su aceptación | `zc-legal-sheet` + `zc-legal-consent` (el texto lo trae la app) |
| Ayuda y soporte con canales de contacto | `zc-support-sheet` |
| Introducción de la primera vez | `zc-intro-slides` (+ `zc-step-dots`) |
| Eliminar mi cuenta | `zc-delete-account` (la app envía el código y registra la solicitud) |
| Tamaño, peso e interletraje del texto | Solo los nombres de la escala: `text-2xs`, `text-tiny`, `text-caption`, `text-body-sm`, `text-body`, `text-title-sm`, `text-title`, `text-heading`, `text-display-sm`, `text-display`, `text-display-lg`; pesos `font-medium`/`font-semibold`/`font-bold`; interletraje `tracking-wide`/`wider`/`widest`/`tight` | `text-[13px]`, `text-sm`, `text-xs`, `text-xl` (escala de Tailwind), `leading-[18px]`, `tracking-[.04em]` |
| Hover, opción activa, selección y pulsado | `hover:bg-(--state-hover-bg)`, `bg-(--state-active-bg)` (opción activa con teclado), `bg-(--state-selected-bg)`, `active:enabled:scale-(--scale-pressed)` (0,97); sobre una barra de color, `hover:bg-[color-mix(in_srgb,currentColor_14%,transparent)]` | `hover:bg-surface-2` y `scale-[0.98]` sueltos |
| Proporción de una imagen o portada | `aspect-(--aspect-media)` 16:10 (foto por defecto), `aspect-(--aspect-wide)` 16:9 (video), `aspect-(--aspect-photo)` 4:3 (galería, miniatura), `aspect-(--aspect-banner)` 3:1 (franja de pase), `aspect-square` | `aspect-video`, `aspect-[16/10]` sueltos |
| Control deshabilitado y anillo de foco | `disabled:opacity-(--opacity-disabled)` (0,45 en todo el sistema) y la regla global `:focus-visible` (`--focus-ring-width`, `--focus-ring-offset`); con un binding, `[style.opacity]` | `opacity-45` y `opacity-50` sueltos, `outline-2` a mano |
| Punto de quiebre, tamaño de ícono, halo de foco y elevación | Quiebres `sm:` 640, `md:` 768, `lg:` 1024, `xl:` 1280; en TypeScript `minWidth('md')` y `belowWidth('md')` (`@zonacards/ui/core`). Íconos 16, 20, 24 o 32. Halo del campo `shadow-(--focus-halo)` (`--focus-halo-danger` con error). Elevación `shadow-1` (tarjetas) y `shadow-2` (lo flotante) | `matchMedia('(min-width: 768px)')` suelto, `shadow-[0_0_0_3px…]`, `shadow-md` |
| Texto que se publica (términos, políticas, contenido de la web) | `zc-rich-text` con `[previewable]="true"` (vista previa al costado desde 640 px, debajo en angosto): H2 y H3, listas con sublistas (Tab y Mayús+Tab), tablas; pegar de Word, Google Docs o una web conserva la estructura (`pasteToRichHtml`). El valor es HTML saneado (`sanitizeRichText`) y **el servidor debe volver a sanearlo** con `RICH_TEXT_ALLOWED` | un editor Markdown (el destino es HTML y quien edita no es técnico) |
| Calificación con estrellas | `zc-rating` (`label`, `[(value)]`, `readonly`, `allowHalf`, `size`, `count`, `showValue`): interactiva es un slider; de solo lectura acepta fracciones y se lee como imagen con su nota |
| Acciones sobre una selección múltiple | `zc-action-bar` (`[count]`, `[actions]` con `ActionBarAction`, `(action)`, `(cleared)`): flota abajo, se anuncia por voz y en angosto deja solo íconos; una acción deshabilitada explica el motivo. `zc-data-table` ya trae su propia barra |
| Importar filas desde Excel o CSV | `zc-bulk-import` con `BulkColumn`; errores por fila; el servidor vuelve a validar |
| Exportar un listado | `toCsv`, `toXlsx`/`toXlsxSheets`, `toPdf` de `@zonacards/ui/core` (nunca una librería) |
| Avisar de cambios sin guardar | `unsavedChangesGuard` en la ruta + `<zc-confirm-host />` en el shell; preguntas de sí o no por código: `ConfirmService.ask()` |

| Necesitas | Usa | No uses |
| --- | --- | --- |
| Botón / acción | `button[zcButton]` variant `primary·secondary·outline·ghost·danger·danger-soft·link`, size `md·sm·icon·icon-sm`, `[loading]` | `<button>` con clases propias |
| Campo de texto | `<zc-field label hint error>` + `input[zcInput]` | inputs sueltos sin etiqueta |
| Campos especiales | `zc-money-field`, `zc-phone-field`, `zc-tax-id-field`, `zc-date-field`, `zc-date-range`, `zc-time-field`, `zc-number-field`, `zc-otp`, `zc-tags-field`, `zc-secret-field`, `commerce`→`zc-password-field` | `type="number"`/`type="date"` nativos, máscaras propias |
| Elegir de una lista | `zc-select` (≤ ~15 opciones, `[searchable]` si hay más), `zc-combobox`/`zc-autocomplete` (búsqueda remota), `zc-radio-group` (2–5 visibles, `variant="card"` para elegir con tarjetas), `zc-segmented` (2–4 vistas o periodos) | `<select>`, menús de spartan |
| Sí/No | `zc-switch` (efecto inmediato), `zc-checkbox` (se confirma al guardar) | |
| Acciones de una fila/objeto | `<zc-menu [items]>` (kebab) | dropdowns armados a mano |
| Confirmar / formulario corto | `<zc-modal>`; destructivo: `<zc-alert-dialog>` (con `confirmWord` si es irreversible) | `confirm()` |
| Detalle lateral, filtros | `<zc-drawer>` (bottom sheet en móvil) con `<div zcOverlayFooter>` | sheet sobre sheet |
| Ayuda contextual | `[zcTooltip]` (breve), `<zc-info-popover>` (con contenido) | `title` |
| Aviso tras una acción | `ToastService` (`@zonacards/ui/toast`) | otro toaster |
| Error de página/formulario | `<zc-alert tone="danger">` | toasts para errores que bloquean |
| Vacío / error de bloque | `<zc-state kind="empty·error" [reference]>` | texto suelto |
| Error de ruta (404/500) | `<zc-error-page>` | |
| Cargando | `<zc-skeleton>` con la forma del contenido; `<zc-spinner>` solo en botones/acciones | spinner de página completa |
| Listado de registros | `<zc-data-view>` (tarjetas en móvil, tabla ≥1024 px) + `<zc-filter-bar>` | `<table>` HTML |
| Separación entre campos, bloques, secciones o dentro de una tarjeta; margen y ancho de página (la escala suelta `gap-2`/`gap-3` solo para el micro-diseño interno de un componente) | Tokens semánticos: `gap-(--space-field)` (16, entre campos), `gap-(--space-field-x)` (20), `gap-(--space-block)` (16), `gap-(--space-page-block)` (16 → 24), `gap-(--space-card)`, `p-(--space-card-inset)` (16 → 20), `gap-(--space-section)` (40), `gap-(--space-group)` (12), `gap-(--space-inline)` (8), `px-(--margin-page)`, `py-(--margin-page-y)`, `max-w-(--content-max)` / `max-w-(--content-narrow)` | `gap-5`, `p-5`, `max-w-[1200px]` sueltos |
| Dejar columnas visibles al desplazar en horizontal | `pin: 'start'` o `pin: 'end'` en la `ZcColumn` (con `width`): se agrupan en su borde y se quedan fijas; la primera ya lo está en listados | `position: sticky` a mano |
| Tabla simple de detalle | `<zc-data-table [toolbar]="false" density="compact">` | |
| Tarjeta de registro | `<zc-card [link]>` con slots `zcCardMedia/Lead/Aside/Footer` | `<article>` a mano |
| Métrica | `<zc-kpi [trend] [delta]>`, `zc-sparkline`, `zc-bullet` (stock/meta) | |
| Gráfico / mapa por país | `<zc-chart kind>` / `<zc-map>` dentro de `@defer (on viewport)` | Chart.js, teselas para datos por país |
| Mapa de calles, ubicación de un local | `<zc-geo-map [points] [editable] (picked)>` (`@zonacards/ui/geo-map`, requiere `leaflet` y `styles/geo-map.css`) + campos de latitud/longitud | Leaflet directo en la app |
| Anti-bot en formulario público | `<zc-captcha provider="turnstile" [siteKey] [(token)]>`; validar el token en el servidor y `reset()` tras cada envío | campos "escribe el resultado" caseros |
| Activar 2FA (TOTP) | `<zc-mfa-setup [qrImage] [secret] [verify] [recoveryCodes]>` | QR generado en el navegador |
| Vista previa de giftcard en Wallet | `<zc-giftcard-pass os="google·apple" [pass]>` (`@zonacards/ui/wallet`; lealtad: `zc-wallet-pass`) | maquetas propias del pase |
| Jerarquía (categorías, clientes y locales, permisos) | `<zc-tree [nodes] label selection="single·checkbox·none" [(expanded)] [(selected)]>` | listas anidadas a mano |
| Lista y detalle lado a lado, editor y vista previa | `<zc-split storageKey>` con `[zcSplitStart]` y `[zcSplitEnd]` (se apila bajo 768 px) | dos columnas fijas |
| Atajo con clic derecho sobre una fila o tarjeta | `<zc-menu #m trigger="none">` + `[zcContextMenu]="m"` (y las mismas acciones en un ⋮ visible) | menú contextual como única vía |
| Mostrar JSON, respuestas de API, logs | `<zc-code-block [code] language="json·bash·http·text">` | `<pre>` con `JSON.stringify` |
| Copiar un ID, código, URL | `<zc-copy-button [value] label>` (claves secretas: `zc-secret-field`) | `navigator.clipboard` a mano |
| Miles de filas | `<zc-data-table [virtual]="true" maxHeight="480px">`; anchos ajustables con `[resizable]` y `[(widths)]` | paginar 2.000 filas en el cliente |
| Botones sobre una superficie de color primario (barra propia, banner de marca) | contenedor con clase `zc-on-primary`: los `zcButton` se invierten solos (primary blanco, el resto con texto claro) | forzar `text-white` en los botones |
| Acciones masivas en tarjetas | `<zc-data-view [selectable] [(selection)] [ids]>` + `ng-template zcBulkActions` | una barra propia |
| Tasa o porcentaje | `<zc-number-field [decimals]="2" suffix="%">` | input de texto |
| Gráfico dentro de un widget | `<zc-chart [frame]="false" height="160px">` | doble borde |
| Confirmación irreversible que no destruye | `<zc-alert-dialog confirmVariant="primary">` | botón rojo para aprobar o enviar |
| Estado de un registro | `<zc-badge [tone] [icon]>` con el look de `core` (`GIFTCARD_LOOK`, `APPROVAL_LOOK`) | badges de color sin ícono |
| Navegación | `zc-sidebar`, `zc-breadcrumbs`, `zc-tabs` (+ `TabPanelDirective`), `zc-subnav` (configuración), `zc-pagination` | |
| Flujo en pasos | `zc-stepper` + `zc-form-summary`; compra: `zc-checkout-steps` + `zc-cart` | |
| Reordenar | `zcSortable`/`zcSortableItem`/`zcSortableHandle` + "Subir/Bajar" en `zc-menu` | drag sin teclado |

Tonos (`Tone`): `success · warning · danger · info · accent · neutral`. Usa el tono por significado, no por gusto.

Estados de dominio: máquinas `*_TRANSITIONS` con `canTransition()` y apariencias `*_LOOK` (tono, ícono, texto) en `@zonacards/ui/core` para gift card, liquidación (con `observada` y `SETTLEMENT_OBSERVABLE`), aprobación, lote, envío y traslado. Un botón de acción aparece solo si la transición es válida; no definas estas máquinas en la app.

## Pantallas

Construye cada pantalla sobre una plantilla de `@zonacards/ui/templates` y sus slots:

- `zc-list-page`: `zcPageHeader`, `zcPageKpis`, `zcPageFilters`, contenido (`zc-data-view`), `zcPageFooter`.
- `zc-detail-page`: `zcPageHeader`, `zcPageTabs`, contenido, `zcPageAside` (resumen, acciones).
- `zc-form-page`: `zcPageHeader`, `zcPageSteps`, secciones de campos, `zcPageActions` (Cancelar + Guardar).
- `zc-dashboard-page`: `zcPageHeader`, `zcPageKpis`, gráficos en `@defer`.

Encabezado siempre con `<zc-page-header title subtitle [crumbs]>`; miniatura o avatar en `[zcHeaderLead]` y chips o fechas en `[zcHeaderMeta]` (no envuelvas el encabezado en otro contenedor). `zc-detail-page` sin `[zcPageAside]` usa todo el ancho. En el dashboard, la acción junto al título va en `ng-template zcWidgetAction`. Menú lateral en tablet como cajón: `<zc-sidebar tablet="drawer">`. Logo en el ingreso: `[zcAuthLogo]` dentro de `zc-auth`. Un `<zc-toaster />` una sola vez en el layout raíz.

Ejemplo mínimo de listado:

```ts
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { TranslocoPipe } from '@jsverse/transloco';
import { ListPageComponent, PageHeaderSlot, PageFiltersSlot } from '@zonacards/ui/templates';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { DataViewComponent, DataTableComponent, FilterBarComponent, CardsViewDirective, TableViewDirective, CellDefDirective, FilterMainDirective, FilterMoreDirective, ZcColumn } from '@zonacards/ui/table';
import { StateComponent } from '@zonacards/ui/state';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';

@Component({
  selector: 'app-orders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe, ListPageComponent, PageHeaderSlot, PageFiltersSlot, PageHeaderComponent,
    DataViewComponent, DataTableComponent, FilterBarComponent, CardsViewDirective, TableViewDirective,
    CellDefDirective, FilterMainDirective, FilterMoreDirective, StateComponent, ButtonDirective, IconComponent,
  ],
  templateUrl: './orders.html',
})
export class Orders {
  readonly query = signal('');
  readonly view = signal<'cards' | 'table'>('cards');
  readonly orders = httpResource<Order[]>(() => `/api/orders?q=${encodeURIComponent(this.query())}`);
  readonly items = computed(() => (this.orders.hasValue() ? this.orders.value() : []));
  readonly columns: ZcColumn<Order>[] = [/* … */];
}
```

```html
<zc-list-page>
  <zc-page-header zcPageHeader [title]="'pedidos.titulo' | transloco">
    <button zcButton><zc-icon name="s:add-circle" [size]="16" />{{ 'pedidos.crear' | transloco }}</button>
  </zc-page-header>
  <zc-filter-bar zcPageFilters [searchLabel]="'pedidos.buscar' | transloco" [(query)]="query">
    <ng-template zcFilterMain><!-- zc-field + zc-select principales --></ng-template>
    <ng-template zcFilterMore><!-- filtros secundarios (van al drawer) --></ng-template>
  </zc-filter-bar>
  @if (orders.error()) {
    <zc-state kind="error" [reference]="ref()" />
  } @else {
    <zc-data-view [(view)]="view">
      <ng-template zcCardsView><!-- @for de <zc-card [link]> --></ng-template>
      <ng-template zcTableView>
        <zc-data-table [caption]="'pedidos.titulo' | transloco" [data]="items()" [columns]="columns" [loading]="orders.isLoading()">
          <ng-template zcCell="status" [zcCellOf]="items()" let-o><zc-badge [tone]="look(o).tone">…</zc-badge></ng-template>
        </zc-data-table>
      </ng-template>
    </zc-data-view>
  }
</zc-list-page>
```

Los slots `zcPage*` son directivas exportadas por `@zonacards/ui/templates` (`PageHeaderSlot`, `PageKpisSlot`, `PageFiltersSlot`, `PageFooterSlot`, `PageTabsSlot`, `PageAsideSlot`, `PageStepsSlot`, `PageActionsSlot`): impórtalas junto con la plantilla. Celdas personalizadas con `CellDefDirective` (`zcCell`), vistas con `CardsViewDirective`/`TableViewDirective`, filtros con `FilterMainDirective`/`FilterMoreDirective` (todas en `@zonacards/ui/table`). Los nombres exactos de clases exportadas pueden variar: confirma en `node_modules/@zonacards/ui/<entrada>/index.d.ts` antes de importar.

## Estados obligatorios de toda vista

| Estado | Cómo |
| --- | --- |
| Cargando | `zc-skeleton` con la forma final (o `[loading]` de `zc-data-view`/`zc-data-table`) |
| Vacío (no hay datos) | `zc-state kind="empty"` con acción principal ("Crear la primera…") |
| Sin resultados (filtros) | `zc-state kind="empty"` con "Limpiar filtros" |
| Error | `zc-state kind="error" [reference]` con "Reintentar" (`resource.reload()`) |
| Éxito de acción | toast `success`; error de acción: toast `danger` o `zc-alert` si bloquea |

## Formularios

- Reactive forms tipados. Validación con `zcValidators` y mensaje con `fieldError()` (`@zonacards/ui/core`); el error se pasa a `<zc-field [error]>`.
- Etiqueta siempre visible. `placeholder` solo como ejemplo de formato (`nombre@empresa.com`, `dd/mm/aaaa`); instrucciones van en `hint`.
- Marca lo opcional (`optional`) en vez de lo obligatorio cuando la mayoría es obligatorio.
- Botón de envío `[loading]` mientras guarda; al terminar, toast y navegar o cerrar.
- Controles propios dentro de `zc-field`: inyecta `FieldComponent` y usa `controlId`, `labelId`, `messageId`.

## Responsive y móvil

- Diseña desde 360 px. Listados en tarjetas en móvil (lo hace `zc-data-view`), filtros en `zc-drawer` con pie "Limpiar" + "Ver resultados".
- Nunca un sheet sobre otro: los selectores dentro de un overlay abren una subpantalla con Volver (ya lo resuelven `Panel` y los overlays).
- Grids de layout con `grid-cols-[minmax(0,1fr)]` o `minmax(0,…)`; KPIs con `grid-cols-[repeat(auto-fit,minmax(128px,1fr))]`; grillas de tarjetas con `grid-cols-[repeat(auto-fill,minmax(var(--card-w),1fr))]` (`--card-w-sm`, `--card-w`, `--card-w-lg`).
- Tablas: `ZcColumn` con `width`, `minWidth` y `grow`; por defecto una sola columna (la primera) se lleva el sobrante y las demás se ajustan al contenido.
- Componentes que viven en paneles angostos deciden por contenedor (`@container`, `@min-[…]:`), no por ventana.
- Áreas con scroll horizontal llevan `zcScrollArea`. Prefiere saltos de línea a truncar.
- App móvil: `zc-mobile-bar`, `zc-bottom-nav`, `zc-pull-refresh`, `zc-swipe-item` (con las mismas acciones en ⋮), `zc-pin-pad`, `zc-scanner`.

## Temas y marcas

- **Forma y estilo por marca**: `--shape-control`, `--shape-card`, `--shape-sheet`, `--shape-button`, `--shape-field-h`, `--field-bg` y `--field-bd` se sobrescriben en un bloque `:root[data-brand="miMarca"]` (la marca `enjoy` es el ejemplo). Los valores por defecto son los de Zonacards. Las mismas variables viajan a Android e iOS.
- Oscuro: clase `dark` en `<html>`. Marca: `data-brand="giftealo|enjoy|motiva"` en `<html>` (sin atributo = Zonacards).
- Si falta un color o tamaño, crea un token en el CSS del proyecto (`--mi-token`) y úsalo con `bg-(--mi-token)`; nunca un valor fijo en el componente.

## Movimiento

- Los componentes ya traen su movimiento (overlays, menús, pestañas, segmentado, botones, acordeón): no les agregues animaciones.
- Para movimiento propio usa los tokens: duraciones `--dur-fast` (120 ms, presión y checks), `--dur-base` (200 ms, menús y pestañas), `--dur-slow` (280 ms, sheets y drawers), `--dur-exit` (160 ms); curvas `ease-standard`, `ease-enter` (frena al entrar) y `ease-exit` (acelera al salir). Ej.: `transition-colors duration-(--dur-base) ease-standard`.
- Anima un solo elemento y solo `transform` y `opacity`; nunca ancho, alto, márgenes ni colores de un elemento que se mueve. Las salidas, más cortas que las entradas. Con "reducir movimiento" los tokens valen 1 ms.
- Salidas propias con `animateOut`, `sheetOut`, `drawerOut`, `modalOut` o `popoverOut` de `@zonacards/ui/core`; indicador deslizante con `placeIndicator`.

## Errores comunes (y la corrección)

- Un listener de plantilla que devuelve `false` hace `preventDefault()` (Escape deja de cerrar): usa métodos `void`.
- `zc-tabs` sin `TabPanelDirective` rompe `aria-controls`.
- Tooltip en botón deshabilitado: envuélvelo en un contenedor `tabindex="0"` con `[&>button]:pointer-events-none`.
- Clases con corchetes (`shadow-[…]`) no van en `[class.x]`: arma el string en un método y usa `[class]`.
- Plantilla dibujada dentro de un overlay con `ngTemplateOutlet`: pasa `injector: overlay.childInjector`.
- Modales sin ícono junto al título; lo destructivo se marca con el botón `danger`.
- Un componente de ancho fijo usa `w-full max-w-[…]`, nunca `w-[…]`.
- Variables de plantilla (`#box`) con nombre distinto a las propiedades del componente.

## Referencias

- [references/components.md](references/components.md): catálogo completo por punto de entrada, con selectores y cuándo usar cada uno.
- [references/api.md](references/api.md): API de cada componente (inputs con tipo y valor por defecto, models, outputs, métodos) con un ejemplo real del catálogo, y las funciones de `core`.
- [references/recipes.md](references/recipes.md): cinco pantallas completas (listado, ficha, formulario, flujo de varios pasos, dashboard) con el archivo real de donde salen.
- [references/manifest.json](references/manifest.json): el contenido de api.md en JSON (inputs, models, outputs, slots, métodos y "para / no para") para herramientas.
- [references/setup.md](references/setup.md): instalación y configuración en un proyecto nuevo.
- [references/checklist.md](references/checklist.md): revisión antes de terminar.
- README del paquete: `node_modules/@zonacards/ui/README.md`. Tipos y API exactos: `node_modules/@zonacards/ui/<entrada>/index.d.ts`.
