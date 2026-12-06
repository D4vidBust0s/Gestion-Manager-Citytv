# Módulo Inquiries — plan de implementación

> **Estado:** propuesta para aprobación. No hay código de este módulo todavía.
> **Fecha:** 2026-12-06
> **Alcance:** GM Citytv (frontend de este repo) + contrato de API en GM-RestApi.
> **Regla que manda:** `docs/CONTEXTO-GM.md` y `rules.md`. Este documento propone; no reemplaza decisiones.
> **Aprobaciones:** las cuatro decisiones de alcance fueron aprobadas por David el 2026-12-06 (ver §12).
>
> **Estado de implementación (2026-12-06):** F0, F1 y F3 ejecutadas.
>
> - **Backend (GM-RestApi):** `GET /api/inquiries/catalog`, `POST /api/inquiries/:id/run`, `POST /api/inquiries/custom`, `GET /api/inquiries/custom/meta` y `GET /api/inquiries/custom/history`. Registro de 12 consultas P1 en `src/utils/inquiryRegistry.js`, parser de solo lectura en `src/utils/inquiryCustomQuery.js`, auditoría `InquiryAudit`, middleware `requireInquiryAccess` y flag `INQUIRIES_CUSTOM_ENABLED` (activo en desarrollo, apagado en producción si no se declara).
> - **Frontend (Gestion-Manager):** rutas `/inquiries` y `/inquiries/custom`, catálogo por familias, selector de periodo y áreas, modal de resultados, exportación Excel/PDF con import dinámico, página Custom query con bloqueo de escritura y de campos excluidos, y pruebas `test:inquiries`.
> - **Pendiente:** 27 consultas P2/P3, usuario Mongo dedicado con rol `read`, JWT/token para Custom fuera de la VPN, pruebas de integración del backend y revisión visual en navegador.

---

## 1. Objetivo

Convertir **Inquiries** en el módulo de consulta del sistema, sin ninguna capacidad de escritura:

1. Un **catálogo de consultas organizado por áreas/familias** (Personal, Programación, Consolidación, Ausencias, Rotaciones, Requerimientos/Equipos, Activos, Sistema) más un bloque de **consultas genéricas de todos los grupos**.
2. Toda consulta exige **rango de fechas o periodo** (con presets) antes de ejecutarse.
3. El resultado se muestra en una **modal única, bien especificada**, con totales, búsqueda y metadatos.
4. Desde esa modal se puede **exportar siempre a Excel y a PDF**, con los mismos datos y parámetros que se ven.
5. Una página adicional **Custom query** (solo Administrador) para lanzar una consulta MongoDB escrita a mano, de **solo lectura**, auditada, con límites duros y sin posibilidad de actualizar ni eliminar.
6. **Solo horas.** Todas las consultas miden turnos, minutos y horas dentro del **periodo de evaluación**. El catálogo no incluye campos fuera del alcance del módulo.

**No objetivo:** editar datos, reemplazar las pantallas operativas ni convertirse en un cliente Mongo genérico.

---

## 2. Estado actual verificado

| Hallazgo | Evidencia |
|---|---|
| El sidebar ya tiene el grupo **Inquiries** con “Main” (placeholder) y “Balancer”. | `src/Components/Sidebar-Section/Sidebar.jsx:381-410` |
| No existe ruta `/inquiries`; “Main” es un `<a href="#">`. | `src/pages/MainPage/MainPage.jsx:309-339` |
| No existe carpeta `src/pages/Inquiries/`. | — |
| No hay librerías de Excel ni PDF. La única exportación es CSV a mano en Programmer. | `src/pages/Programmer/ProgrammerContent.jsx:705-776` |
| Toda salida HTTP pasa por `src/api/*` y `VITE_API_URL`; hay headers `x-user-id` / `x-user-role` (sin token firmado). | `src/api/client.js:24-56` |
| Roles canónicos: Administrador, Ingeniero, Almacenista, Produccion. Almacenista no entra a GM Citytv. | `src/config/roles.js`, `src/config/access.js` |
| Convención visual: `BaseOperations2` para ventanas internas, tarjetas y tablas con `#00094B` primario y `#EB464B` de acento. | `BaseOperations2.jsx`, `RequirementsContent.css` |
| El backend es **GM-RestApi**, repo aparte (fuera de este workspace). Los endpoints nuevos se implementan allá. | `docs/CONTEXTO-GM.md:70-73` |

**Consecuencia de diseño:** el frontend define la experiencia y el contrato; el catálogo real y la ejecución viven en el backend para que las consultas sean rápidas, auditables y reutilizables. El cliente no arma agregaciones complejas ni recorre colecciones completas.

---

## 3. Principios no negociables

1. **Read-only de punta a punta.** La UI no ofrece acciones de escritura y la API solo expone lecturas. En Custom query, el control definitivo es un **usuario de MongoDB con rol `read`**, no el parser.
2. **Periodo obligatorio.** Ninguna consulta corre sin `desde` y `hasta` válidos (o un periodo predefinido). El botón “Consultar” permanece deshabilitado si el rango es inválido o supera el máximo permitido.
3. **Un solo motor de exportación.** Tabla, Excel y PDF consumen el mismo `dataset` normalizado; lo que se ve es lo que se exporta.
4. **Catálogo gobernado por el backend.** El frontend puede cachear metadatos, pero la fuente de verdad de qué consultas existen y qué permisos tienen es la API.
5. **Extensión, no refactor.** Se agregan páginas, componentes, servicios y utilidades; a los archivos existentes solo se les añaden la ruta y los ítems del sidebar.
6. **Reproducibilidad.** Cada ejecución y cada archivo exportado llevan consulta, periodo, filtros, usuario y fecha/hora de generación.
7. **Campos excluidos.** Una lista negra técnica compartida bloquea los campos fuera del alcance del módulo en el catálogo, las exportaciones y Custom query. El techo de la información es **minutos/horas trabajadas y porcentajes de cumplimiento** dentro del periodo de evaluación.
8. **Periodo de evaluación.** El corte temporal canónico es el periodo definido en `rules` (`DiaPeriod` + `Dia`), el mismo que usa hoy Balancer (`calcularRango` en `src/utils/balancer.js`). “Periodo” en este módulo significa periodo de evaluación, no un corte calendario arbitrario.

---

## 4. Arquitectura de la pantalla

### 4.1 Rutas

| Ruta | Pantalla | Acceso |
|---|---|---|
| `/inquiries` | Inquiries → Main (catálogo + modal) | Administrador, Ingeniero, Producción |
| `/inquiries/custom` | Custom query (MongoDB) | Solo Administrador |
| `/balancer` | Sin cambios | Como hoy |

Cambios mínimos en archivos existentes:

- `src/pages/MainPage/MainPage.jsx`: dos `<Route>` nuevas.
- `src/Components/Sidebar-Section/Sidebar.jsx`: “Main” pasa de placeholder a `<Link to="/inquiries">`; se agrega “Custom query” visible solo para administrador; el estado activo del grupo incluye `/inquiries`.

### 4.2 Estructura de archivos propuesta

```
src/pages/Inquiries/
  InquiriesPage.jsx            // shell (BaseOperations2) + composición
  InquiriesContent.jsx         // cabecera, periodo global, buscador y familias
  InquiryFamilySection.jsx     // acordeón por área
  InquiryCard.jsx              // tarjeta de consulta (nombre, descripción, tags)
  InquiryConfigPanel.jsx       // filtros propios + periodo + áreas
  InquiryRunModal.jsx          // modal de resultados (sección 6)
  InquiryResultsTable.jsx      // tabla, totales y estados
  CustomQueryPage.jsx          // página MongoDB (sección 8)
  CustomQueryEditor.jsx        // editor de texto + ejemplos + validación
  CustomQueryResults.jsx       // tabla / JSON + exportación
  inquiriesCatalog.js          // familias, iconos y orden (fallback de metadatos)
  inquiryPeriods.js            // presets y validación de rango (puro, testeable)
  inquiryAccess.js             // familia → roles permitidos
  inquiries.css
src/api/inquiries.js           // catálogo, ejecución y custom
src/utils/export/
  dataset.js                   // normaliza columnas/filas/totales + nombre de archivo
  excel.js                     // SheetJS
  pdf.js                       // jsPDF + Autotable
  dataset.test.js
src/pages/Inquiries/inquiryPeriods.test.js
src/pages/Inquiries/inquiriesCatalog.test.js
```

### 4.3 Flujo de datos

```
Catálogo (GET /api/inquiries/catalog)
        │
        ▼
InquiriesPage ──► InquiryConfigPanel (periodo + filtros)
        │                       │
        │                       ▼
        │            POST /api/inquiries/:id/run
        │                       │
        ▼                       ▼
   InquiryCard            { columnas, filas, totales, meta }
                                │
                                ▼
                      InquiryRunModal ──► exportDataset()
                                          ├── Excel (.xlsx)
                                          └── PDF (.pdf)
```

- `useInquiryCatalog`: carga y cachea metadatos; si falla, usa `inquiriesCatalog.js` y muestra aviso.
- `useInquiryRun`: ejecuta, cancela (`AbortController`), expone `cargando | data | error` y evita dobles clics.
- `useCustomQuery`: estado del editor, historial local (últimas 20), ejecución y cancelación.

### 4.4 Lenguaje visual

- Contenedor: `BaseOperations2 titulo="Inquiries"` para integrarse con el shell (D-014).
- Fondo `#f4f7fc`, tarjetas blancas, borde `#e2e8f0`, sombra suave.
- Acento por familia (solo color de cabecera/ícono): Personal `#00094B`, Programación `#1A6B8A`, Consolidación `#2E7D32`, Ausencias `#B45309`, Rotaciones `#6D28D9`, Requerimientos `#890000`, Activos `#0F766E`, Sistema `#475569`.
- Tipografía y espaciados tomados de `RequirementsContent.css`; no se inventan escalas nuevas.
- Iconografía `react-icons/fi` (ya instalada).

---

## 5. Catálogo de consultas propuesto

### 5.1 Reglas comunes

- **Periodo:** toda consulta declara `requierePeriodo: true` y `tipoPeriodo: "rango" | "corte"`.
  - `rango`: filtra eventos cuya fecha cae entre `desde` y `hasta` (inclusivo, zona America/Bogota).
  - `corte`: la consulta es estructural (p. ej. plantilla); el periodo se interpreta como “vigente al día `hasta`”.
  - **Periodo de evaluación:** cuando la consulta mide horas, el rango por defecto es el periodo de evaluación vigente según `rules`, no un mes calendario ni un corte arbitrario.
- **Unidad de medida:** turnos, minutos, horas y porcentajes.
- **Horas programadas vs. horas laboradas:** las consultas distinguen lo programado (`shifts` + reglas de duración) de lo efectivamente laborado/consolidado (`MinutosConsolidados`, `EstadoConsolidacion`), siempre dentro del periodo de evaluación.
- **Campos excluidos (bloqueo duro):** lista negra técnica de campos fuera del alcance del módulo. El backend no los proyecta, el frontend no los pinta y la exportación no los incluye.
- **Áreas:** selector múltiple “Todas las áreas” por defecto; se traduce a `grupoIds[]`.
- **Presets:** Hoy, Ayer, Esta semana, Semana pasada, Este mes, Mes pasado, Últimos 30 días, Este año, Año anterior, **Periodo de evaluación** (según `rules`), Personalizado.
- **Límite duro:** rango máximo 366 días; filas máximas 5.000 con paginación server-side de 100.
- **Genéricas:** son las que no piden área y agregan “Todos los grupos”; también se pueden ejecutar con un área específica.

### 5.2 Familias y consultas

Prioridad: **P1** = primera entrega, **P2** = segunda entrega, **P3** = deseable.

> **Regla transversal:** ninguna definición lee ni devuelve campos de la lista negra técnica. En `payroll` solo se usan identificación, área, cargo, vinculación, fechas y estado. Los resultados máximos son conteos, minutos, horas y porcentajes.

#### A. Personal (PER)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| PER-01 | Plantilla vigente por área y cargo | ¿Cuántas personas hay por área/cargo al cierre del periodo? | Áreas, cargo, activo/inactivo, temporal | Área, cargo, activos, inactivos, temporales, total | `payroll` | P1 |
| PER-02 | Ingresos y retiros del periodo | ¿Quién entró y quién salió en el rango? | Áreas, tipo de vinculación | Trabajador, documento, área, cargo, fecha ingreso, fin de contrato estimado, estado | `payroll` + `rules` | P2 |
| PER-03 | Contratos por vencer | ¿Qué contratos temporales vencen en el rango? | Áreas, días de anticipación | Trabajador, área, fecha ingreso, fin de contrato, días restantes, semáforo | `payroll` + `rules` | P1 |
| PER-04 | Distribución por vinculación | ¿Proporción fijos vs. temporales por área? | Áreas | Área, fijos, temporales, % temporal | `payroll` | P2 |
| PER-05 | Personal sin asignación de balanceador | ¿Quién no tiene UserBalancer asociado? | Áreas | Trabajador, área, cargo, balanceador | `payroll` | P3 |

#### B. Programación (PRG)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| PRG-01 | Horas programadas por trabajador | ¿Cuántas horas tiene programadas cada persona en el rango? | Áreas, trabajador, tipo de evento | Trabajador, área, días programados, minutos, horas, vs. target | `shifts` + `programs` + `stacks` | P1 |
| PRG-02 | Horas por área y día | ¿Cómo se distribuye la programación día a día? | Áreas, días de semana | Fecha, área, personas, eventos, horas | `shifts` | P1 |
| PRG-03 | Personal sin programación | ¿Quién del área no tiene ningún turno en el rango? | Áreas | Trabajador, área, cargo, días sin turno | `payroll` − `shifts` | P1 |
| PRG-04 | Programación por tipo de evento | ¿Cuánto pesa Programa / Null / Custom / Programmer / Requerimiento? | Áreas, tipo | Tipo, eventos, minutos, % del total | `shifts.Type` | P2 |
| PRG-05 | Cobertura por esquema de rotación | ¿Qué esquemas se usaron y con cuánta gente? | Áreas, esquema | Esquema, área, turnos, personas, horas | `shifts.Id_Schema` + `rotations` | P2 |
| PRG-06 | Eventos del Programador de Turnos | ¿Qué eventos manuales hay y en qué estado? | Áreas, estado, prioridad | Código, evento, fecha, área, estado, personal requerido/asignado | `programmer` | P2 |
| PRG-07 | Requerimientos por área y estado | ¿Cómo va la demanda de las áreas? | Áreas, estado, prioridad | Código, nombre, área, fecha, prioridad, estado, días en estado | `requirements` | P1 |
| PRG-08 | Requerimientos sin personal completo | ¿Qué eventos aprobados siguen sin cubrir? | Áreas, estado | Código, evento, fecha, rol faltante, cubiertos/requeridos | `requirements.personal` | P1 |
| PRG-09 | Equipos reservados por evento | ¿Qué equipos comprometió cada área? | Áreas, categoría, fecha | Evento, área, equipo, placa, franja, estado | `requirements.equipos` + `equipment-assignments` | P2 |

> Duraciones: se reutiliza la lógica existente de `src/utils/plannerStack.js` (`duracionDeTurno`), hoy usada por Balancer y Consolidate. Para que el backend y el frontend coincidan, la definición de la consulta replica esa prioridad (Null 30 → Programa/Secondary/Requerimiento → Programmer → horas propias → plantilla).

#### C. Consolidación y horas (CON)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| CON-01 | Estado de consolidación por día y área | ¿Qué días están pendientes, validados o ajustados? | Áreas, estado | Fecha, área, trabajadores, validados, ajustados, no laborados, pendientes | `shifts.EstadoConsolidacion` | P1 |
| CON-02 | Programado vs. consolidado | ¿Dónde hubo ajustes y de cuántos minutos? | Áreas, umbral de diferencia | Trabajador, área, fecha, minutos programados, consolidados, diferencia | `shifts` | P1 |
| CON-03 | Cierres pendientes | ¿Qué días pasados siguen sin consolidar? | Áreas, días de antigüedad | Fecha, área, pendientes, responsable | `shifts` | P2 |
| CON-04 | Horas vs. target del periodo | ¿Quién va por encima o por debajo de su objetivo? | Áreas, trabajador | Trabajador, área, target, consolidado, diferencia, % cumplimiento | `shifts` + `rules` | P2 |
| CON-05 | Consolidaciones por usuario | ¿Quién cerró cada día? | Áreas, usuario | Fecha, área, usuario, validados, ajustados | `shifts.ConsolidadoPor` | P3 |

#### D. Ausencias (AUS)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| AUS-01 | Ausencias por tipo y área | ¿Cuántas ausencias de cada tipo hay en el rango? | Áreas, tipo | Tipo, área, registros, personas, días | `permissions`, `licenses`, `incapacitys`, `compensatories`, `breaks`, `recess` | P1 |
| AUS-02 | Ausencias activas y próximas | ¿Quién está ausente hoy o lo estará pronto? | Áreas, tipo, ventana | Trabajador, área, tipo, inicio, fin, días, estado | Las seis colecciones | P2 |
| AUS-03 | Ausencias sin sustituto | ¿Qué ausencias quedaron sin cubrir? | Áreas, tipo | Trabajador ausente, área, tipo, rango, sustituto, estado | Ausencias + `substitutions` | P1 |
| AUS-04 | Cruces de ausencias | ¿Un trabajador tiene dos ausencias solapadas? | Áreas | Trabajador, tipo A, rango A, tipo B, rango B, días de cruce | Las seis colecciones | P2 |
| AUS-05 | Ausentismo por área | ¿Qué porcentaje del tiempo planificado se perdió? | Áreas, tipo | Área, días planificados, días ausente, % ausentismo | `payroll` + ausencias + `shifts` | P2 |
| AUS-06 | Vacaciones y compensatorios programados | ¿Cómo se reparte el descanso en el rango? | Áreas, tipo | Trabajador, área, tipo, inicio, fin, días | `recess`, `compensatories` | P3 |

#### E. Rotaciones (ROT)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| ROT-01 | Personal sin rotación activa | ¿Quién no tiene rotación asignada? | Áreas | Trabajador, área, cargo, esquema | `rotationsmanager` vs `payroll` | P2 |
| ROT-02 | Rotaciones y esquemas por área | ¿Qué esquemas existen y cuántas horas semanales implican? | Áreas, esquema | Área, esquema, días, hora inicio, hora fin, horas/semana | `rotations` + `stacks` | P2 |
| ROT-03 | Rotaciones especiales por área y año | ¿Quién cubrió cada fecha especial? | Áreas, año, rotación | Área, rotación, fecha, trabajador, área real, notas | `special-rotations` | P2 |
| ROT-04 | Desviación rotación vs. realidad | ¿Se está cumpliendo la rotación? | Áreas, tolerancia | Trabajador, área, esquema esperado, turnos reales, coincidencia % | `rotationsmanager` + `shifts` | P3 |

#### F. Activos y equipos (ACT)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| ACT-01 | Inventario por estado | ¿Qué hay disponible, asignado, en mantenimiento o de baja al corte? | Categoría, subcategoría, ubicación, estado | Placa, categoría, subcategoría, ubicación, estado, motivo | `equipment` | P2 |
| ACT-02 | Mantenimientos del rango | ¿Qué mantenimientos se abrieron/cerraron y cuánto duraron? | Categoría, estado, técnico | Equipo, inicio, fin, duración, técnico, estado, pasos | `equipment` + mantenimientos | P2 |
| ACT-03 | Uso de equipos por área | ¿Qué equipos usó cada área y por cuánto tiempo? | Áreas, categoría | Área, evento, equipo, placa, inicio, fin, horas | `equipment-assignments` | P2 |
| ACT-04 | Equipos sin movimiento | ¿Qué equipos no se usaron en el rango? | Categoría, ubicación | Placa, categoría, ubicación, último uso, días sin uso | `equipment` + asignaciones | P3 |

#### G. Sistema (SIS) — solo Administrador

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| SIS-01 | Usuarios por rol y estado | ¿Quién puede entrar y con qué rol? | Rol, estado | Usuario, nombre, rol, estado, último acceso (si existe) | `users` (sin hash ni secretos) | P2 |
| SIS-02 | Actividad de consolidación | ¿Quién consolida y cuánto? | Usuario, áreas | Usuario, días cerrados, validados, ajustados, último cierre | `shifts` | P3 |

#### H. Generales — todos los grupos (GEN)

| ID | Consulta | Responde | Filtros | Columnas clave | Fuente | P |
|---|---|---|---|---|---|---|
| GEN-01 | Resumen ejecutivo del periodo | Una foto por área: plantilla, horas, ausencias y requerimientos | Áreas | Área, personas, horas programadas, horas consolidadas, ausencias, requerimientos, cumplimiento | Varias | P1 |
| GEN-02 | Comparativo contra el periodo anterior | ¿Mejoró o empeoró cada área? | Áreas, periodo base | Área, métrica, periodo actual, anterior, variación absoluta, % | Varias | P2 |
| GEN-03 | Ranking de horas por trabajador | ¿Quiénes acumulan más horas? | Áreas, top N | Puesto, trabajador, área, horas, vs. target | `shifts` | P2 |
| GEN-04 | Mapa de calor por día y área | ¿Dónde se concentra la carga? | Áreas | Fecha, área, horas, personas | `shifts` | P3 |

**Total propuesto: 39 consultas.** La primera entrega (P1) cubre 12 y ya demuestra el patrón completo.

### 5.3 Definición declarativa (backend)

Cada consulta se describe una sola vez y el frontend la renderiza:

```js
{
  id: "PRG-01",
  familia: "programacion",
  nombre: "Horas programadas por trabajador",
  descripcion: "Minutos y horas programadas por persona dentro del rango.",
  requierePeriodo: true,
  tipoPeriodo: "rango",
  roles: ["Administrador", "Ingeniero", "Produccion"],
  filtros: [
    { key: "grupoIds", tipo: "areas", multiple: true },
    { key: "trabajadorId", tipo: "personal", opcional: true },
    { key: "tipoEvento", tipo: "select", opciones: ["Programa", "Null", "Custom", "Programmer", "Requerimiento"] }
  ],
  columnas: [
    { key: "trabajador", label: "Trabajador", tipo: "texto" },
    { key: "area", label: "Área", tipo: "texto" },
    { key: "dias", label: "Días programados", tipo: "entero", alinear: "derecha" },
    { key: "minutos", label: "Minutos", tipo: "entero", alinear: "derecha", total: true },
    { key: "horas", label: "Horas", tipo: "decimal", alinear: "derecha", total: true }
  ],
  ordenPorDefecto: { key: "horas", dir: "desc" }
}
```

---

## 6. Modal de resultados — especificación

### 6.1 Estructura

```
┌──────────────────────────────────────────────────────────────────────┐
│ INQUIRIES · PROGRAMACIÓN                              [Solo lectura] │
│ Horas programadas por trabajador                            [✕]      │
│ 01/12/2026 – 06/12/2026 · Todas las áreas · 3 filtros aplicados      │
├──────────────────────────────────────────────────────────────────────┤
│ [Buscar en resultados…]  [Columnas ▾] [Densidad]  [Excel] [PDF] [⋯]  │
├──────────────────────────────────────────────────────────────────────┤
│ Trabajador            Área        Días   Minutos   Horas             │
│ ──────────────────────────────────────────────────────────────────── │
│ Ana Brenda            Emisión       5      1.800    30,0             │
│ …                                                                    │
├──────────────────────────────────────────────────────────────────────┤
│ 42 filas · Generado 06/12/2026 17:20 · Fuente: shifts, programs      │
└──────────────────────────────────────────────────────────────────────┘
```

- **Portal** a `document.body`, `role="dialog"`, `aria-modal="true"`, foco atrapado, `Esc` cierra.
- Tamaño: `min(94vw, 1400px)` × `min(90vh, 900px)`; en pantallas pequeñas ocupa 100%.
- Cabecera fija; cuerpo con scroll propio; toolbar fija; pie fijo.
- **Chips** de periodo, áreas y filtros; si hay muchos, “+N filtros” con tooltip.
- **Badge “Solo lectura”** visible siempre.
- **Ficha de contexto** bajo la barra de herramientas: “Sobre esta consulta” (qué calcula) y “Cómo interpretarla” (reglas de lectura). Viaja también al PDF.
- **Cerrar** pide confirmación solo si hay una ejecución en curso.

### 6.2 Tabla

- Cabecera `sticky`; primera columna (nombre/trabajador) `sticky` en horizontal.
- Tipos: texto, entero, decimal (2), porcentaje, fecha, fecha-hora, estado (badge), booleano (Sí/No), nulo (`—`).
- Números alineados a la derecha; totales en el pie para columnas marcadas `total`.
- Filas zebra; hover; alto compacto/cómodo.
- Búsqueda local por texto en todas las columnas (sin reconsultar).
- Selector de columnas visibles (persistido por consulta en `localStorage`).
- Sin celdas editables, sin menús de acción, sin doble clic que navegue.

### 6.3 Estados

| Estado | Qué se ve |
|---|---|
| Cargando | Esqueleto de tabla + “Consultando…” + botón Cancelar |
| Vacío | Ícono, “No hay datos para este periodo”, botón “Ajustar periodo” |
| Error | Mensaje legible del backend, código de soporte, botón “Reintentar” |
| Parcial | Banner amarillo “N de M fuentes respondieron; el resultado puede estar incompleto” |
| Truncado | Banner “Se muestran 5.000 de N filas; exporta o acota el periodo” |

### 6.4 Reglas de la modal

- Se abre solo con una respuesta exitosa (o con error, para mostrar el detalle).
- No permite cambiar filtros desde dentro: “Ajustar consulta” cierra la modal y devuelve el foco al panel.
- El botón de exportar se deshabilita si no hay filas.
- El título y el nombre del archivo usan el mismo slug de la consulta.

---

## 7. Exportación Excel y PDF

### 7.1 Librerías

| Formato | Librería | Carga |
|---|---|---|
| Excel `.xlsx` | SheetJS `xlsx` 0.20.x (instalada desde el CDN oficial, no la 0.18 de npm) | `import()` dinámico al hacer clic |
| PDF `.pdf` | `jspdf` + `jspdf-autotable` | `import()` dinámico al hacer clic |

Motivo: no engordar el bundle inicial y mantener una sola ruta de exportación. Si más adelante se superan 5.000 filas con frecuencia, se evalúa un endpoint de exportación server-side (fase 2).

### 7.2 Contrato `dataset`

```js
{
  consulta: { id, nombre, familia, periodo: { desde, hasta }, areas: [], filtros: {} },
  columnas: [{ key, label, tipo, alinear, total }],
  filas: [],
  totales: {},
  meta: { generadoEn, generadoPor, fuente, filasTotales }
}
```

`src/utils/export/dataset.js` es puro: normaliza valores, aplica formatos, calcula totales y arma el nombre:

```
GM-Inquiries_PRG-01_2026-12-01_2026-12-06_20261206-1720.xlsx
```

### 7.3 Excel

- Hoja **Datos**: encabezado congelado, autofiltro, anchos calculados, formatos numéricos (`#,##0`, `#,##0.00`), fecha `dd/mm/yyyy`, fila de totales en negrita.
- Hoja **Parámetros**: consulta, descripción, periodo, áreas, filtros, usuario, fecha/hora, versión del sistema.
- Colores de cabecera `#00094B` con texto blanco; sin macros.
- Nombre de archivo según 7.2.

### 7.4 PDF

- A4 horizontal, márgenes 12 mm.
- Encabezado: logo GM, “GM Citytv — Inquiries”, nombre de la consulta, periodo y filtros.
- Antes de la tabla se imprime la **ficha de contexto** de la consulta: qué calcula y cómo interpretarla.
- Tabla con `jspdf-autotable`: cabecera repetida por página, filas zebra, totales al final.
- Pie: “Generado por {usuario} · {fecha hora} · Página X de Y” + leyenda “Documento de consulta — no modifica datos”.
- Máximo 5.000 filas por documento; si se excede, se avisa y se sugiere acotar el periodo.

### 7.5 Comportamiento

- Se exportan las **columnas visibles** y el orden actual; la hoja “Parámetros” deja constancia.
- Todos los archivos incluyen `dataset.marca` (**Powered by David Bustos**) en el pie del PDF, en la hoja Parámetros y en las propiedades del documento. Los exportadores nuevos deben reutilizar ese campo.
- Antes de generar el archivo se ejecuta una **verificación de campos excluidos**: si el dataset contiene alguna clave de la lista negra, se aborta la exportación y se registra el incidente.
- `toast.success("Excel generado")` / `toast.error(...)`; nunca se descarga un archivo vacío.
- Pruebas unitarias sobre `dataset.js` (totales, nulos, fechas, nombre de archivo); el render de PDF/Excel se valida manualmente.

---

## 8. Página Custom query (MongoDB)

### 8.1 Propósito

Permitir al Administrador resolver una consulta mixta que el catálogo no cubre, **sin abrir la puerta a escrituras**. Es una herramienta de diagnóstico y de reporting puntual, no un cliente de base de datos.

### 8.2 Experiencia

```
┌──────────────────────────────────────────────────────────────────────┐
│ Custom query                                    [Solo lectura] [Admin]│
│ Consulta directa a MongoDB. Queda auditada. No permite escribir.     │
├──────────────────────────────────────────────────────────────────────┤
│ Colección: [shifts ▾]   Ejemplos ▾   Límite: [100 ▾]   [Ejecutar ⌘⏎] │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ db.shifts.find({                                                 │ │
│ │   Fecha_clave: { $gte: "2026-12-01", $lte: "2026-12-06" }        │ │
│ │ }).sort({ Fecha_clave: -1 }).limit(100)                          │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│ Ayuda: find, aggregate, countDocuments, distinct · sin $out/$merge   │
├──────────────────────────────────────────────────────────────────────┤
│ [Tabla] [JSON]        87 filas · 42 ms · truncado                    │
│ …                                                                    │
│ [Excel] [PDF] [Copiar JSON]                                          │
└──────────────────────────────────────────────────────────────────────┘
```

- **Editor**: `textarea` monoespaciado con resaltado simple y numeración; sin dependencias nuevas. Atajos: `Ctrl/Cmd + Enter` ejecuta, `Shift + Enter` salto de línea.
- **Validación previa en cliente** (solo UX): detección de verbos de escritura (`update`, `delete`, `insert`, `drop`, `$out`, `$merge`), de campos excluidos y de comillas sin cerrar. La decisión real es del backend.
- **Campos excluidos:** si la consulta menciona un campo de la lista negra técnica, se rechaza con un mensaje genérico. No se enmascaran: se bloquean.
- **Ejemplos** desplegables: últimos turnos, personal por área, ausencias del mes, requerimientos aprobados, inventario por estado. Ningún ejemplo usa campos excluidos.
- **Historial local**: últimas 20 consultas del usuario en `localStorage` (texto, fecha, filas, ms). No se sincroniza entre equipos.
- **Resultados**: pestaña Tabla (misma tabla y exportación de la sección 6/7) y pestaña JSON (con copiar). Aviso visible si `truncado`.
- **Estados**: cargando (con Cancelar), error con `codigo` y mensaje, vacío.
- **Nunca** se muestra el `_id` como enlace ni se permite editar celdas.

### 8.3 Contrato de API

```
POST /api/inquiries/custom
Headers: x-user-id, x-user-role (los actuales)
Body:
{
  "consulta": "db.shifts.find({...}).sort({...}).limit(100)",
  "limite": 100
}

200:
{
  "coleccion": "shifts",
  "operacion": "find",
  "columnas": [{ "key": "ID_user", "label": "ID_user", "tipo": "texto" }],
  "filas": [ ... ],
  "total": 100,
  "truncado": true,
  "ms": 42,
  "advertencias": ["Se enmascararon campos sensibles"]
}

400: { "codigo": "CONSULTA_NO_PERMITIDA", "message": "..." }
400: { "codigo": "CAMPOS_NO_PERMITIDOS", "message": "La consulta contiene campos que no están permitidos en este módulo" }
403: { "codigo": "SIN_PERMISO", "message": "Solo el Administrador puede ejecutar consultas personalizadas" }
429: { "codigo": "DEMASIADAS_CONSULTAS", "message": "..." }
504: { "codigo": "TIEMPO_EXCEDIDO", "message": "..." }
```

Endpoints de apoyo:

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/inquiries/catalog` | Catálogo (id, familia, nombre, descripción, filtros, columnas, roles) |
| POST | `/api/inquiries/:id/run` | Ejecuta una consulta del catálogo |
| GET | `/api/inquiries/custom/meta` | Colecciones permitidas, campos enmascarados y operadores admitidos |
| GET | `/api/inquiries/custom/history` | Auditoría (solo Administrador), paginada |

### 8.4 Gramática permitida

```
db.<coleccion>.find(<filtro>, [proyeccion])[.sort(<orden>)][.skip(n)][.limit(n)]
db.<coleccion>.aggregate([<etapas>])[.limit(n)]      // límite se fuerza igual
db.<coleccion>.countDocuments(<filtro>)
db.<coleccion>.distinct("<campo>", [<filtro>])
```

- Solo JSON estricto dentro de los paréntesis (comillas dobles, sin funciones, sin `new Date()`, sin `ISODate()`; las fechas se pasan como string ISO).
- **Prohibido**: `$where`, `$function`, `$accumulator`, `$out`, `$merge`, `$unionWith`, `$graphLookup`, `$lookup` a colecciones no permitidas, `mapReduce`, `eval`, `runCommand`.
- **Campos excluidos** en filtros, proyecciones, `$project`, `$group`, `$addFields` y `$lookup`: el parser consulta la lista negra técnica antes de ejecutar.
- Se fuerza `limit ≤ 500`, `maxTimeMS ≤ 10.000`, `allowDiskUse: false`, proyección de campos sensibles.

### 8.5 Capas de seguridad

| # | Capa | Implementación |
|---|---|---|
| 1 | **Usuario Mongo de solo lectura** | Cadena de conexión dedicada con rol `read` sobre la base. Es la garantía real. |
| 2 | Rol verificado en BD | El backend ignora `x-user-role` y consulta el rol real del `x-user-id`; solo `Administrador`. |
| 3 | Feature flag | `INQUIRIES_CUSTOM_ENABLED=true/false`; apagado por entorno si no se usa. |
| 4 | Allowlist de colecciones | Lista explícita; fuera `users`, `system.*`, auditoría y cualquier colección con secretos. |
| 5 | Parser estricto | Tokenizador propio, sin `eval` ni `Function`; solo la gramática de 8.4. |
| 6 | Lista negra de operadores | Rechazo con `400` y mensaje claro. |
| 7 | Enmascarado de campos | `pin`, `password`, `hash`, `salt`, `token`, `secret`, `foto` (data URL) fuera por defecto. |
| 8 | **Campos excluidos** | Rechazo de la consulta si referencia cualquier campo de la lista negra; además, purga de esos campos en la respuesta antes de serializar. |
| 9 | Límites duros | 500 filas, 10 s, 1 MB de respuesta; error claro si se excede. |
| 10 | Rate limit | 10 ejecuciones/minuto por usuario. |
| 11 | Auditoría | Colección `InquiryAudit`: usuario, rol, IP, consulta, hash, colección, operación, filas, ms, error, fecha. Retención 90 días. |
| 12 | Red | Opcional: VPN/IP allowlist para `/api/inquiries/custom`. |

> **Advertencia de seguridad que debe quedar registrada:** hoy la identidad viaja en headers que el cliente controla (`x-user-id`). Para una consulta arbitraria a MongoDB eso no es suficiente. Antes de habilitar la página en producción se debe cumplir al menos: usuario Mongo `read`, feature flag y allowlist; idealmente, sesión firmada (JWT) o token de servicio para este endpoint.

### 8.6 Auditoría y observabilidad

- Cada ejecución se registra aunque falle (código de error incluido).
- Vista de auditoría para el Administrador: últimas 100 ejecuciones, filtro por usuario y fecha, y exportación.
- Métricas sugeridas: ejecuciones/día, tiempo p95, consultas rechazadas por regla.

---

## 9. Navegación y permisos

| Elemento | Administrador | Ingeniero | Producción |
|---|---|---|---|
| Inquiries → Main | ✅ | ✅ | ✅ |
| Familias PER, PRG, CON, AUS, ROT, ACT, GEN | ✅ | ✅ | ✅ |
| Familia SIS | ✅ | ❌ | ❌ |
| Custom query (menú + ruta) | ✅ | ❌ | ❌ |

- Guard de ruta `AdminOnly` (nuevo componente pequeño) que redirige a `/inquiries` con aviso, no a 404.
- El ítem “Users” del sidebar sigue con su lógica actual (`esAdministrador`); se reutiliza el mismo patrón.
- **Producción** ve todas las familias operativas (PER, PRG, CON, AUS, ROT, ACT y GEN), pero no **Sistema** ni **Custom query**. Aprobado el 2026-12-06.
- El backend vuelve a validar el rol en cada ejecución: la UI no es la frontera de seguridad.

---

## 10. Fases de implementación

| Fase | Contenido | Días | Entregable verificable |
|---|---|---|---|
| **F0 — Backend** | Repo GM-RestApi: `/api/inquiries/catalog`, `/run`, definiciones P1, usuario Mongo `read`, auditoría base | 4 | `curl` devuelve catálogo y ejecuta PRG-01 |
| **F1 — Shell + P1** | Rutas, sidebar, página, periodo, tarjetas, modal, exportador, 12 consultas P1 | 6 | Se ejecuta cada P1, se exporta Excel y PDF válidos |
| **F2 — Catálogo completo** | Las 27 consultas restantes (PER/PRG/CON/AUS/ROT/ACT/GEN/SIS) | 8 | 39 consultas disponibles y probadas |
| **F3 — Custom query** | Endpoint seguro, parser, página, auditoría, historial | 5 | Intento de `updateOne`/`$out` rechazado y auditado |
| **F4 — QA y cierre** | Pruebas unitarias, lint, build, revisión visual, documentación | 3 | `npm run lint`, `npm test:*`, build y acta de pruebas |

**Total estimado: 26 días hábiles** (≈ 5 semanas), con F1 usable al final de la semana 2.

### Criterios de aceptación globales

1. Ninguna consulta se ejecuta sin periodo válido; el rango máximo se respeta.
2. La modal muestra filas, totales, metadatos y estados vacío/error/cargando.
3. Excel y PDF se generan con los datos visibles, parámetros y fecha/hora; abren sin reparaciones.
4. Un usuario no administrador no ve ni alcanza `/inquiries/custom` (menú y ruta).
5. En Custom query, `update`, `delete`, `insert`, `drop`, `$out`, `$merge` y `$where` responden `400` con mensaje claro.
6. Todo intento custom queda en `InquiryAudit`, exitoso o fallido.
7. No hay ninguna petición de escritura desde el módulo (verificable en Network).
8. Ninguna consulta, columna, total ni archivo exportado contiene campos de la lista negra; una consulta custom que los mencione responde `400 CAMPOS_NO_PERMITIDOS`.
9. `npm run lint` sin warnings y build de producción correcto.

---

## 11. Pruebas

### Unitarias (node --test, patrón actual)

- `inquiryPeriods.test.js`: presets, rangos inválidos, cruce de año, zona horaria, máximo de 366 días.
- `inquiriesCatalog.test.js`: ids únicos, toda consulta declara periodo, familias y roles válidos, columnas con `key` única y **cero columnas de la lista negra**.
- `dataset.test.js`: totales, nulos, decimales, fechas, nombre de archivo, columnas ocultas y **rechazo de datasets con campos excluidos**.

Script nuevo: `"test:inquiries": "node --test src/pages/Inquiries/*.test.js src/utils/export/*.test.js"`.

### Integración / manual

- Matriz rol × pantalla (Administrador, Ingeniero, Producción).
- Ejecutar cada consulta con: rango de un día, un mes, un año; todas las áreas y un área.
- Exportar con 0 filas, 1 fila y 5.000 filas; abrir en Excel y Acrobat.
- Custom: consultas válidas de cada tipo; intentos maliciosos; colección no permitida; timeout; cancelación.
- Verificación explícita: ninguna pantalla, modal, tabla, PDF ni Excel muestra campos de la lista negra; una consulta que los mencione se rechaza en cliente y en servidor.
- Regresión: Balancer, Programmer y Requirements siguen funcionando; sidebar no cambia de comportamiento.

---

## 12. Riesgos y decisiones abiertas

| Riesgo / decisión | Impacto | Propuesta |
|---|---|---|
| **Identidad por headers** es falsificable | Alto en Custom query | Usuario Mongo `read` + flag + allowlist ya; JWT/token de servicio antes de producción |
| Backend en otro repo | Dependencia de coordinación | F0 como fase separada con contrato congelado en este documento |
| Diferencias de nombres de campo entre colecciones (mayúsculas/minúsculas) | Consultas frágiles | Normalizador en las definiciones; probar contra datos reales |
| Volumen y tiempos de agregación | Timeouts | Índices por fecha/área, `maxTimeMS`, paginación, caché corta (60 s) opcional |
| SheetJS 0.18 de npm con vulnerabilidades | Seguridad | Instalar 0.20.x desde el CDN oficial y fijar versión |
| Peso de librerías de exportación | Bundle | Import dinámico; nunca en el chunk inicial |
| Zona horaria | Cortes de día incorrectos | Rangos en America/Bogota, fechas ISO sin hora; pruebas de borde |
| **Exposición accidental de campos excluidos** | Alto: contradice el alcance del módulo | Lista negra compartida (backend, exportación y catálogo), prueba automática y revisión de cada definición |
| Superficie de ataque de Custom query | Alto | **Resuelto parcialmente:** flag por entorno + red interna; falta JWT/token antes de exponerla fuera de la VPN |

### Decisiones aprobadas el 2026-12-06

| # | Decisión | Elección |
|---|---|---|
| 1 | Backend GM-RestApi | **Se implementa F0 en esta misma sesión**; el repo está accesible. Confirmar ruta/workspace al iniciar. |
| 2 | Alcance del rol Producción | **Todas las familias operativas excepto Sistema y Custom query.** |
| 3 | Exportación | **Aprobado** agregar `xlsx` (0.20.x desde el CDN oficial), `jspdf` y `jspdf-autotable`, con import dinámico. |
| 4 | Entorno de Custom query | **Feature flag `INQUIRIES_CUSTOM_ENABLED`, solo red interna / VPN + IP allowlist.** Apagada por defecto en producción. |

**Siguiente paso:** iniciar F0 con la ruta del repo GM-RestApi y el nombre de la base de datos. Sin esos dos datos no se puede escribir el endpoint ni probar contra datos reales.

---

## 13. Anexos

### 13.1 Presets de periodo

| Preset | Desde | Hasta |
|---|---|---|
| Hoy | hoy | hoy |
| Ayer | ayer | ayer |
| Esta semana | lunes | domingo |
| Semana pasada | lunes −7 | domingo −7 |
| Este mes | día 1 | último día |
| Mes pasado | día 1 mes −1 | último día mes −1 |
| Últimos 30 días | hoy −29 | hoy |
| Este año | 1 ene | 31 dic |
| Año anterior | 1 ene −1 | 31 dic −1 |
| Periodo de evaluación | según `rules` | según `rules` |

### 13.2 Ejemplos de consultas para Custom

```js
// Últimos turnos de un área
db.shifts.find({
  Fecha_clave: { $gte: "2026-12-01", $lte: "2026-12-06" }
}).sort({ Fecha_clave: -1 }).limit(100)

// Horas por área en el periodo
db.shifts.aggregate([
  { $match: { Fecha_clave: { $gte: "2026-12-01", $lte: "2026-12-06" } } },
  { $group: { _id: "$Area", turnos: { $sum: 1 } } },
  { $sort: { turnos: -1 } }
])

// Requerimientos aprobados sin personal completo
db.requirements.find({
  estado: { $in: ["Aprobada", "Agendado"] },
  "personal.asignados": { $size: 0 }
}).limit(100)
```

> Los nombres exactos de colecciones y campos se confirman en F0 contra la base real; los ejemplos se ajustan antes de publicar la página.

### 13.3 Decisiones propuestas para `CONTEXTO-GM.md`

| # | Decisión | Estado |
|---|---|---|
| D-050 | **Inquiries** es el módulo de consulta de GM Citytv: solo lectura, toda consulta exige periodo y todo resultado se exporta a Excel y PDF. | Aprobada 2026-12-06 |
| D-051 | El catálogo de consultas vive en el backend y se agrupa por familias; el frontend solo lo presenta. | Aprobada 2026-12-06 |
| D-052 | **Custom query** es exclusiva del Administrador, de solo lectura, con usuario Mongo `read`, allowlist, límites duros y auditoría obligatoria. | Aprobada 2026-12-06 |
| D-053 | **Inquiries aplica una lista negra de campos** fuera del alcance del módulo. El catálogo, las exportaciones y Custom query rechazan esos campos antes de ejecutar la consulta o generar el archivo. | Aprobada 2026-12-06 |
| D-054 | El rol **Producción** accede a todas las familias operativas de Inquiries (Personal, Programación, Consolidación, Ausencias, Rotaciones, Activos y Generales), pero no a **Sistema** ni a **Custom query**. | Aprobada 2026-12-06 |
| D-055 | La exportación de Inquiries se genera **en el cliente** con `xlsx`, `jspdf` y `jspdf-autotable`, cargados por import dinámico; no se agregan al bundle inicial. | Aprobada 2026-12-06 |
| D-056 | **Custom query** se habilita con el flag `INQUIRIES_CUSTOM_ENABLED` y solo en red interna/VPN con IP allowlist; apagada por defecto en producción. Antes de exponerla fuera de la VPN exige JWT o token de servicio. | Aprobada 2026-12-06 |

---

*Fin del plan.*
