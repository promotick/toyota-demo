# Recetas de pantalla

Cinco pantallas completas armadas solo con `zc-*`. Cópialas como punto de partida y cambia los datos, no la estructura. Los bloques `html`
se comprueban solos (`node scripts/check-recipes.mjs`): cada `zc-*` y cada atributo existen en `references/manifest.json`, y pasan las
reglas de `zc-check`. El archivo real completo está citado en cada receta: ábrelo para ver el código TypeScript.

Reglas comunes a todas:
- Plantilla de página de `@zonacards/ui/templates` (`zc-list-page`, `zc-detail-page`, `zc-form-page`, `zc-dashboard-page`) y sus slots `zcPage*`.
- Toda vista tiene cuatro estados: **cargando** (skeleton), **vacío**, **sin resultados** y **error** (con referencia y reintento).
- Textos con `| transloco` (pantallas en `public/i18n`), montos con `<zc-money>` o `formatMoney`, fechas con `formatDate`. Nunca texto fijo.
- Estado = ícono + texto (`zc-badge`), nunca solo color. Espacios con `gap-(--space-*)`, no con la escala suelta entre bloques.

## 1. Listado (filtros, KPI, tarjetas en móvil y tabla en escritorio)

Cuándo: una colección con búsqueda, filtros, orden y paginación. Archivo real: `src/app/features/lotes/lotes.page.html`.

Estado en la URL (filtros, orden, página, vista) con funciones puras como `lotes-query.ts`; paginación, orden y conteos en el servidor;
móvil acumula páginas con "Cargar más". Acciones compartidas con la ficha en un servicio provisto por la página.

```html
<zc-list-page>
  <zc-page-header zcPageHeader [title]="'lotes.titulo' | transloco" [subtitle]="countText()" [crumbs]="crumbs()">
    <a zcButton routerLink="nuevo"><zc-icon name="s:add" [size]="16" />{{ 'lotes.nuevo' | transloco }}</a>
  </zc-page-header>

  <section zcPageKpis [attr.aria-label]="'lotes.kpiTitulo' | transloco">
    @for (s of states; track s) {
      <zc-kpi [label]="look[s].labelKey | transloco" [value]="counts()[s]" [filter]="true" [pressed]="kpiPressed(s)" (pressedChange)="toggleKpi(s)" />
    }
  </section>

  <zc-filter-bar zcPageFilters [searchLabel]="'lotes.buscarEtiqueta' | transloco" [query]="search()" (queryChange)="onSearch($event)"
    [chips]="chips()" [resultText]="resultText()" (removeChip)="removeChip($event)" (clearAll)="clearFilters()">
    <ng-template zcFilterMain>
      <zc-field [label]="'lotes.estado' | transloco">
        <zc-select [options]="stateOptions()" [multiple]="true" [value]="query().state" (valueChange)="setList('state', $event)" />
      </zc-field>
    </ng-template>
  </zc-filter-bar>

  @if (firstLoad()) {
    <zc-skeleton variant="card" />
  } @else if (error()) {
    <zc-state kind="error" icon="s:danger-circle" [title]="'lotes.error.titulo' | transloco" [text]="'lotes.error.texto' | transloco" [reference]="error()!.reference">
      <button zcButton variant="outline" (click)="retry()">{{ 'lotes.error.accion' | transloco }}</button>
    </zc-state>
  } @else if (!total()) {
    <zc-state icon="s:magnifier" [title]="'lotes.sinResultados.titulo' | transloco" [text]="'lotes.sinResultados.texto' | transloco">
      <button zcButton variant="outline" (click)="clearFilters()">{{ 'lotes.sinResultados.accion' | transloco }}</button>
    </zc-state>
  } @else {
    <zc-data-view [view]="view()" (viewChange)="setView($event)">
      <ng-template zcCardsView>
        <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
          @for (l of items(); track l.id) {
            <li class="min-w-0">
              <zc-card [title]="l.name" [subtitle]="'#' + l.id" icon="s:box" [link]="l.id">
                <zc-menu zcCardAside [label]="'lotes.acciones.de' | transloco: { id: l.id }" [items]="menuFor(l)" [dense]="true" (select)="onMenu($event, l)" />
                <zc-badge [tone]="look[l.state].tone" [icon]="asIcon(look[l.state].icon)">{{ stateLabel(l) }}</zc-badge>
                <div zcCardFooter><zc-flag [code]="l.country" /><span class="min-w-0 break-words">{{ l.giftcard }}</span></div>
              </zc-card>
            </li>
          }
        </ul>
      </ng-template>
      <ng-template zcTableView>
        <zc-data-table [caption]="'lotes.titulo' | transloco" [data]="items()" [columns]="columns()" [rowId]="rowId" [selectable]="true" [manualSort]="true" [(selection)]="selection">
          <zc-pagination zcTableFooter [total]="total()" [(page)]="page" [(pageSize)]="size" [pageSizes]="[25, 50, 100]" />
        </zc-data-table>
      </ng-template>
    </zc-data-view>
  }
</zc-list-page>
```

## 2. Ficha de una entidad (encabezado, estado, KPI, pestañas, actividad)

Cuándo: el detalle de un lote, cliente o solicitud. Archivo real: `src/app/features/lotes/lote-detail.page.html`.

Si la entidad no existe o el servicio falla, el encabezado se conserva con las migas y el cuerpo es un `zc-state`. Una acción de alto riesgo
no se ejecuta: crea una solicitud (maker-checker) y la ficha muestra el aviso "pendiente de aprobación" con quién la pidió y quién aprueba.

```html
<zc-detail-page>
  <zc-page-header zcPageHeader [title]="l.name" [subtitle]="subtitle()" [crumbs]="crumbs()" [live]="false">
    <zc-menu [label]="'lotes.acciones.de' | transloco: { id: l.id }" triggerVariant="outline" [items]="menu()" (select)="onMenu($event)" />
    <button zcButton variant="danger-soft" (click)="askVoid()"><zc-icon name="s:close-circle" [size]="16" />{{ 'lotes.acciones.anular' | transloco }}</button>
  </zc-page-header>

  <zc-tabs zcPageTabs [label]="'lotes.ficha.datos' | transloco" [tabs]="tabs()" [(value)]="tab">
    <div zcTabPanel="datos" class="grid grid-cols-[minmax(0,1fr)] gap-(--space-block)">
      <zc-badge [tone]="look().tone" [icon]="asIcon(look().icon)">{{ stateLabel(l) }}</zc-badge>
      @if (l.pendingVoid) {
        <zc-alert tone="warning" [title]="'lotes.aprobacion.titulo' | transloco">
          {{ 'lotes.aprobacion.texto' | transloco: { user: l.pendingVoid.requestedBy } }}
        </zc-alert>
      }
      <section class="grid grid-cols-[repeat(auto-fit,minmax(168px,1fr))] gap-3" [attr.aria-label]="'lotes.ficha.datos' | transloco">
        <zc-kpi [label]="'lotes.valor' | transloco" [value]="money(l)" icon="s:wallet-money" />
        <zc-kpi [label]="'lotes.disponibles' | transloco" [value]="l.available" icon="s:layers" />
      </section>
      <zc-progress [label]="'lotes.pctActivado' | transloco: { p: pct() }" [value]="l.activated" [max]="l.quantity" [valueText]="pct() + ' %'" />
      <zc-description-list [items]="dataItems()" />
    </div>
    <div zcTabPanel="envios" class="grid grid-cols-[minmax(0,1fr)] gap-3">
      <zc-data-table [caption]="'lotes.ficha.envios' | transloco" [data]="sendList()" [columns]="sendColumns()" [rowId]="sendId" [manualSort]="true" />
    </div>
  </zc-tabs>

  <div zcPageAside>
    <zc-timeline [label]="'lotes.ficha.actividad' | transloco" [items]="activity()" />
  </div>
</zc-detail-page>
```

## 3. Formulario de una sola página (validación al salir del campo, pie fijo)

Cuándo: crear o editar una entidad con pocos campos. Referencia del patrón: `src/app/features/catalogo/structure.section.html` (formulario completo).

La página implementa `hasUnsavedChanges()` y su ruta lleva `canDeactivate: [unsavedChangesGuard]`. El resumen de errores recibe el foco al
enviar y cada error enlaza con su campo. El servidor vuelve a validar.

```html
<zc-form-page>
  <zc-page-header zcPageHeader [title]="'clientes.nuevo.titulo' | transloco" [crumbs]="crumbs()" />

  <form class="grid grid-cols-[minmax(0,1fr)] gap-(--space-field)" novalidate (submit)="onSubmit($event)">
    <zc-form-summary [errors]="summaryErrors()" />
    <zc-field #fName [label]="'clientes.razonSocial' | transloco" [required]="true" [hint]="'clientes.razonSocialAyuda' | transloco" [error]="errName()">
      <input zcInput maxlength="120" autocomplete="organization" [formControl]="form.controls.name" />
    </zc-field>
    <zc-field [label]="'clientes.pais' | transloco" [required]="true" [error]="errCountry()">
      <zc-select [options]="countryOptions" [formControl]="form.controls.country" />
    </zc-field>
    <zc-field [label]="'clientes.telefono' | transloco" [optional]="true">
      <zc-phone-field [value]="phone()" (valueChange)="phone.set($event)" />
    </zc-field>
  </form>

  <div zcPageActions>
    <button zcButton variant="ghost" type="button" (click)="cancel()">{{ 'comun.cancelar' | transloco }}</button>
    <button zcButton type="submit" [loading]="saving()" (click)="onSubmit($event)">{{ 'clientes.nuevo.guardar' | transloco }}</button>
  </div>
</zc-form-page>
```

## 4. Flujo de varios pasos (wizard)

Cuándo: una tarea larga con pasos que dependen unos de otros (nuevo cliente, nuevo lote, alta de comercio). Referencia: `src/app/features/catalogo/structure.section.html` (stepper) y los organismos de checkout.

Un paso por vez; Atrás nunca pierde lo escrito; el último paso es un resumen para revisar; el foco va al título del paso nuevo. Al salir sin
guardar se pregunta con `ConfirmService`.

```html
<zc-form-page>
  <zc-page-header zcPageHeader [title]="'clientes.nuevo.titulo' | transloco" [crumbs]="crumbs()" />
  <zc-stepper zcPageSteps [label]="'clientes.nuevo.titulo' | transloco" [steps]="steps" [current]="step()" />

  @switch (step()) {
    @case (0) {
      <zc-field [label]="'clientes.razonSocial' | transloco" [required]="true" [error]="errName()">
        <input zcInput [formControl]="form.controls.name" />
      </zc-field>
    }
    @case (1) {
      <zc-field [label]="'clientes.correo' | transloco" [required]="true" [error]="errEmail()">
        <input zcInput type="email" autocomplete="email" [formControl]="form.controls.email" />
      </zc-field>
    }
    @default {
      <zc-description-list [items]="summary()" />
      <zc-alert tone="info" [title]="'clientes.nuevo.auditoria' | transloco">{{ 'clientes.nuevo.auditoriaTexto' | transloco }}</zc-alert>
    }
  }

  <div zcPageActions>
    <button zcButton variant="ghost" [disabled]="step() === 0 || saving()" (click)="back()">{{ 'comun.atras' | transloco }}</button>
    <button zcButton [loading]="saving()" (click)="next()">{{ (isLast() ? 'clientes.nuevo.crear' : 'comun.continuar') | transloco }}</button>
  </div>
</zc-form-page>
```

## 5. Dashboard (periodo, KPI con tendencia, gráficos, alertas)

Cuándo: la portada de un rol. Referencia: `src/app/features/catalogo/cards-templates.section.ts` (KPI con tendencia) y `data.section.html` (gráficos).

Los gráficos van dentro de `@defer (on viewport)` (su código pesa y no debe entrar al bundle inicial). Cada gráfico lleva título que dice lo
que se ve, estado de carga y de error con reintento, y una alternativa en texto para lectores de pantalla (la trae el componente).

```html
<zc-dashboard-page>
  <zc-page-header zcPageHeader [title]="'inicio.titulo' | transloco" [subtitle]="periodText()">
    <zc-date-range [value]="period()" (valueChange)="setPeriod($event)" />
  </zc-page-header>

  <section zcPageKpis [attr.aria-label]="'inicio.kpis' | transloco">
    @for (k of kpis(); track k.label) {
      <zc-kpi [label]="k.label" [value]="k.value" [icon]="k.icon" [delta]="k.delta" [deltaLabel]="'inicio.vsPeriodo' | transloco" [trend]="k.trend" [invert]="k.invert" />
    }
  </section>

  @defer (on viewport) {
    <zc-chart kind="line" [title]="'inicio.graficos.redenciones' | transloco" [data]="trend()" [loading]="chartLoading()" [error]="chartError()" reference="ZC-91C0-7F2A" (retry)="retryChart()" />
    <zc-chart kind="bar-h" [title]="'inicio.graficos.clientes' | transloco" [data]="topClients()" [loading]="chartLoading()" [error]="chartError()" (retry)="retryChart()" />
  } @placeholder {
    <zc-skeleton variant="block" class="h-[240px]" />
  }

  <div zcPageAside>
    <zc-alert tone="warning" [title]="'inicio.alertas.vencen' | transloco">{{ 'inicio.alertas.vencenTexto' | transloco: { n: expiring() } }}</zc-alert>
  </div>
</zc-dashboard-page>
```
