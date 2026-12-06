# Special rotations — rotaciones de fechas especiales

> Módulo de **GM Citytv** para registrar quién cubrió cada fecha especial de una
> temporada (por ejemplo “Fin de año”) y comparar esa rotación entre años.
> No reemplaza a `Rotations` ni a `RotationsManager`: esos siguen siendo la
> rotación operativa del planner.

## 1. Para qué sirve

- Crear una rotación con nombre por **grupo** y **año**.
- Registrar, por cada día especial, la etiqueta (Navidad, Fin de año, Reyes), la
  fecha y el trabajador que lo cubrió.
- Consultar la rotación en **calendario** (vista mes y vista año).
- Comparar calendarios y responsables entre años.
- Recibir una **sugerencia** para el año nuevo que evita repetir al responsable
  del año anterior y reparte la carga.

El año de la rotación es una etiqueta de temporada. Una rotación “Fin de año
2026” puede incluir 24/12/2026, 31/12/2026 y 06/01/2027.

## 2. Modelo

Colección `SpecialRotation`:

```js
{
  grupoId, grupoNombre,
  anio, nombre, clave,
  eventos: [{
    clave, etiqueta, fecha,
    trabajadorId, trabajadorNombre,
    trabajadorGrupoId, trabajadorGrupoNombre,
    notas
  }],
  revision,
  creadoPor, creadoPorId,
  actualizadoPor, actualizadoPorId,
  createdAt, updatedAt
}
```

- `clave`: nombre normalizado sin tildes. Se usa para comparar la misma
  temporada entre años.
- `evento.clave`: etiqueta normalizada. Es única dentro de la rotación.
- Índice único: `{ grupoId, anio, clave }`.
- `trabajadorNombre` se guarda como snapshot para conservar el historial aunque
  la persona cambie de nombre, quede inactiva o sea eliminada.
- `trabajadorGrupoId` y `trabajadorGrupoNombre` guardan el **área real del
  trabajador**, que puede ser distinta del grupo de la rotación (sustituto).

## 2.1 Sustitutos de otra área y conflicto por fecha

El selector **TRABAJADOR** muestra el grupo actual primero y luego las demás
áreas. Una rotación de Luminotécnicos puede asignar un día a alguien de
Sonidistas, por ejemplo.

Regla de conflicto:

- Un trabajador no puede quedar asignado **dos veces el mismo día calendario**,
  sin importar el área, la rotación, el año o la etiqueta del evento.
- La validación se hace en la pantalla (aviso y bloqueo de Guardar) y en la API
  (`409` con detalle de área/rotación).
- La misma persona en otra fecha sí se permite.
- La misma fecha con otra persona sí se permite.

La pantalla no consulta vacaciones automáticamente: el administrador decide
quién está disponible y elige el sustituto. La validación de conflicto evita
que esa persona quede dos veces el mismo día.

## 2.2 Nombres reutilizables entre áreas

El nombre de una rotación especial es único **por grupo y año**, no a nivel
global. Por eso “Fin de año” puede existir en Luminotécnicos, Sonidistas o
cualquier otra área sin duplicar registros.

La pantalla ofrece en el selector **ROTACIÓN** todos los nombres existentes de
todas las áreas. Si un nombre todavía no existe en el grupo actual, aparece con
la marca “otra área” y al seleccionarlo se prepara un borrador para ese grupo.

Además, el botón **Reutilizar de otra área** permite copiar la estructura de
eventos (etiquetas y fechas, ajustadas al año de destino) desde la misma
rotación de otra área. Los responsables quedan sin asignar para que el
administrador decida la nueva rotación.

## 3. API

Base: `/api/special-rotations`

| Método | Ruta | Uso |
|---|---|---|
| GET | `/` | Listado por `grupoId`, `anio` o `q` |
| GET | `/years?grupoId=` | Años disponibles |
| GET | `/group/:grupoId` | Todas las rotaciones del grupo |
| GET | `/asignaciones` | Asignaciones planas de todas las áreas (validación de fecha) |
| GET | `/:id` | Una rotación |
| POST | `/` | Crear (requiere rol gestor) |
| PUT | `/:id` | Actualizar con `revision` (requiere rol gestor) |
| DELETE | `/:id` | Eliminar (requiere rol gestor) |

La actualización es atómica por `revision`. Si otra sesión guardó antes, la API
responde `409` y la interfaz pide recargar.

Los cambios se anuncian por Socket.IO como `special-rotations:changed`.

## 4. Sugerencia

La sugerencia se calcula en el cliente con `construirSugerencia`:

1. Toma los trabajadores activos del grupo (si no hay, usa los históricos).
2. Cuenta cuántas veces cada persona hizo cada evento.
3. Penaliza repetir al responsable del año inmediatamente anterior.
4. Penaliza la carga histórica y la cantidad de eventos ya sugeridos en la
   temporada actual.
5. Excluye a quien ya tenga otra asignación ese mismo día en otra área.
6. Asigna en orden de fecha y desempata por nombre.

El resultado es una **recomendación**. El administrador debe aplicarla y guardar;
nunca se escriben turnos ni cambios automáticos en el planner.

**Año de la sugerencia:**

- Si la rotación visible está **guardada** (por ejemplo, Fin de año 2026), la
  sugerencia se calcula para el **año siguiente** (2027), con las fechas
  desplazadas y los responsables propuestos.
- Si la rotación visible es un **borrador nuevo** (por ejemplo, 2027 sin
  guardar), la sugerencia se calcula para **ese mismo año** usando los años
  anteriores.
- El botón **Preparar {año}** abre un borrador con las fechas y responsables
  sugeridos. Si el año siguiente ya existe, se abre y se aplica la sugerencia a
  los eventos que coincidan.

## 5. Calendario

`SpecialRotationCalendar` es un componente propio (sin librerías nuevas):

- **Vista mes:** calendario grande con navegación anterior/siguiente. Permite
  avanzar a enero del año siguiente.
- **Vista año:** 12 mini-calendarios y enero siguiente si hay eventos allí.
- Cada día especial muestra el color e iniciales del responsable.
- El calendario y la tabla comparten estado: agregar, editar o eliminar una
  fecha se refleja en ambos.
- En comparación se usan dos calendarios lado a lado con navegación de mes
  sincronizada.

## 6. Ejemplo

Grupo **Luminotécnicos**:

| Año | Evento | Fecha | Responsable |
|---|---|---|---|
| 2026 | Navidad | 24/12/2026 | David Bustos |
| 2026 | Fin de año | 31/12/2026 | Fernando Gómez |
| 2026 | Reyes | 06/01/2027 | Erik Rojas |

Al crear “Fin de año 2027”, la pantalla muestra los calendarios de 2026 y 2027,
la tabla comparativa y una sugerencia que no repite a David, Fernando y Erik en
el mismo evento si hay alternativas.
