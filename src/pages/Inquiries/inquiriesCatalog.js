/**
 * Metadatos de respaldo del catálogo de Inquiries.
 *
 * La fuente de verdad es `GET /api/inquiries/catalog`. Este archivo permite
 * pintar la pantalla (y mostrar un aviso) si la API no responde, y aporta la
 * ficha de contexto que explica cada consulta y cómo interpretarla.
 */

export const FAMILIAS = [
  { id: "personal", nombre: "Personal", orden: 1, color: "#00094B" },
  { id: "programacion", nombre: "Programación", orden: 2, color: "#1A6B8A" },
  { id: "consolidacion", nombre: "Consolidación y horas", orden: 3, color: "#2E7D32" },
  { id: "ausencias", nombre: "Ausencias", orden: 4, color: "#B45309" },
  { id: "rotaciones", nombre: "Rotaciones", orden: 5, color: "#6D28D9" },
  { id: "requerimientos", nombre: "Requerimientos y equipos", orden: 6, color: "#890000" },
  { id: "activos", nombre: "Activos", orden: 7, color: "#0F766E" },
  { id: "sistema", nombre: "Sistema", orden: 8, color: "#475569" },
  { id: "generales", nombre: "Todos los grupos", orden: 9, color: "#334155" },
];

const AREA = { key: "grupoIds", tipo: "areas", multiple: true, label: "Áreas" };

export const CONSULTAS_FALLBACK = [
  {
    id: "PER-01",
    familia: "personal",
    nombre: "Plantilla por área y cargo",
    descripcion:
      "Personas activas, inactivas y temporales por área y cargo al cierre del periodo.",
    detalle:
      "Cuenta las personas registradas en nómina agrupadas por área y cargo, usando el estado activo/inactivo y la marca de temporal. El corte es la fecha final del periodo: no reconstruye ingresos ni retiros históricos.",
    comoLeer: [
      "Activos + inactivos = total del área y cargo.",
      "Temporales es un subconjunto del personal, no una categoría aparte.",
      "Un total en 0 puede significar que el área no tiene personal cargado.",
    ],
    tipoPeriodo: "corte",
    filtros: [AREA],
  },
  {
    id: "PER-03",
    familia: "personal",
    nombre: "Contratos por vencer",
    descripcion:
      "Contratos temporales cuyo fin cae dentro del rango, con días restantes.",
    detalle:
      "Toma los trabajadores marcados como temporales y calcula el fin de contrato sumando los días de rules (DiasPeriodo) a la fecha de ingreso. Solo muestra los contratos cuyo fin cae dentro del rango consultado.",
    comoLeer: [
      "Días restantes se mide contra la fecha final del rango, no contra hoy.",
      "El fin de contrato es una estimación: si cambió la regla, se recalcula con el valor vigente.",
      "Revisa los contratos vencidos o con pocos días para programar la renovación.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "PRG-01",
    familia: "programacion",
    nombre: "Horas programadas por trabajador",
    descripcion:
      "Turnos, minutos y horas programadas por persona dentro del periodo.",
    detalle:
      "Suma los turnos guardados en shifts por trabajador dentro del rango. La duración sale de las horas propias del turno; si no existen, del horario del programa y, para turnos Null, de 30 minutos.",
    comoLeer: [
      "Días programados cuenta fechas distintas con al menos un turno.",
      "Horas = minutos / 60, redondeado a dos decimales.",
      "Es programación, no consolidación: no descuenta ausencias ni ajustes posteriores.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "PRG-02",
    familia: "programacion",
    nombre: "Horas por área y día",
    descripcion:
      "Distribución diaria de personas, eventos y horas programadas.",
    detalle:
      "Agrupa los turnos por fecha y área. Personas cuenta trabajadores únicos del día; eventos cuenta turnos; minutos y horas suman la duración calculada de cada turno.",
    comoLeer: [
      "Una persona puede aparecer en varios turnos del mismo día.",
      "Los días sin filas no tuvieron programación para esa área.",
      "Sirve para detectar picos de carga y días con poca cobertura.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "PRG-03",
    familia: "programacion",
    nombre: "Personal sin programación",
    descripcion: "Trabajadores activos que no tienen ningún turno en el rango.",
    detalle:
      "Cruza el personal activo con los turnos del rango y muestra quién no tiene ningún turno registrado. No considera ausencias: una persona de vacaciones también aparecerá.",
    comoLeer: [
      "Días sin turno es el total de días del rango.",
      "Verifica primero si la persona está de vacaciones, incapacidad o permiso.",
      "Un área con muchas filas puede indicar falta de programación o de cargue de turnos.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "PRG-07",
    familia: "programacion",
    nombre: "Requerimientos por área y estado",
    descripcion: "Solicitudes de Requirements agrupadas por área y estado.",
    detalle:
      "Cuenta las solicitudes de requirements cuya fecha de evento cae dentro del rango, agrupadas por área y estado del ciclo de vida.",
    comoLeer: [
      "Cada fila es un área + estado; la columna total suma las solicitudes.",
      "Aprobada y Agendado son estados operativos distintos.",
      "Pendiente y En revisión aún no comprometen personal ni equipos.",
    ],
    tipoPeriodo: "rango",
    filtros: [
      AREA,
      {
        key: "estado",
        tipo: "select",
        label: "Estado",
        opciones: ["Pendiente", "En revisión", "Aprobada", "Agendado", "Rechazada"],
      },
    ],
  },
  {
    id: "PRG-08",
    familia: "programacion",
    nombre: "Requerimientos sin personal completo",
    descripcion:
      "Solicitudes aprobadas o agendadas con cupos de personal sin cubrir.",
    detalle:
      "Revisa las solicitudes aprobadas o agendadas y compara, por rol, los cupos pedidos contra los asignados. Muestra solo las que tienen faltantes.",
    comoLeer: [
      "Faltantes = cupos requeridos menos personas asignadas.",
      "Roles faltantes indica qué perfiles aún no están cubiertos.",
      "Un requerimiento puede estar aprobado y seguir sin personal completo.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "CON-01",
    familia: "consolidacion",
    nombre: "Estado de consolidación",
    descripcion:
      "Turnos validados, ajustados, no laborados y pendientes por día y área.",
    detalle:
      "Agrupa los turnos por fecha y área según EstadoConsolidacion: Validado, Ajustado, NoLaborado o Pendiente. Cada turno cuenta una vez.",
    comoLeer: [
      "Pendientes son turnos que aún no pasaron por consolidación.",
      "Ajustados tuvieron cambios de minutos u observaciones.",
      "No laborados no generan horas para el periodo.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "CON-02",
    familia: "consolidacion",
    nombre: "Programado vs. consolidado",
    descripcion:
      "Diferencias en horas entre la programación y la consolidación real.",
    detalle:
      "Compara, por trabajador y día, los minutos programados con los minutos consolidados. Si no hay snapshot consolidado, usa lo programado cuando el turno está Validado.",
    comoLeer: [
      "Diferencia positiva: se consolidó más tiempo del programado.",
      "Diferencia negativa: se consolidó menos o el turno sigue pendiente.",
      "Revisa los Ajustados: son los que explican cambios de horas.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "AUS-01",
    familia: "ausencias",
    nombre: "Ausencias por tipo y área",
    descripcion:
      "Permisos, descansos, vacaciones, licencias, incapacidades y compensatorios.",
    detalle:
      "Reúne permisos, descansos, vacaciones, licencias, incapacidades y compensatorios cuyo rango se cruza con el periodo. Agrupa por tipo y área del trabajador.",
    comoLeer: [
      "Registros cuenta documentos; personas cuenta trabajadores únicos.",
      "Días recorta cada ausencia al rango consultado.",
      "Una ausencia que cruza el rango cuenta solo los días dentro de él.",
    ],
    tipoPeriodo: "rango",
    filtros: [
      AREA,
      {
        key: "tipo",
        tipo: "select",
        label: "Tipo",
        opciones: [
          "Permiso",
          "Descanso",
          "Vacaciones",
          "Licencia",
          "Incapacidad",
          "Compensatorio",
        ],
      },
    ],
  },
  {
    id: "AUS-03",
    familia: "ausencias",
    nombre: "Ausencias sin sustituto",
    descripcion: "Ausencias del rango que no tienen una sustitución registrada.",
    detalle:
      "Lista las ausencias del rango que no tienen una sustitución registrada en substitutions para el mismo trabajador y una fecha dentro de la ausencia.",
    comoLeer: [
      "Sustituto muestra — cuando no hay reemplazo registrado.",
      "Días es la duración completa de la ausencia, no solo el cruce con el rango.",
      "Una ausencia puede tener sustituto en unos días y en otros no.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
  {
    id: "GEN-01",
    familia: "generales",
    nombre: "Resumen ejecutivo del periodo",
    descripcion:
      "Por área: personas activas, horas programadas, consolidadas y requerimientos.",
    detalle:
      "Consolida por área las personas activas, las horas programadas, las horas consolidadas y los requerimientos del periodo. Es una foto general, no un detalle por trabajador.",
    comoLeer: [
      "Cumplimiento % = horas consolidadas / horas programadas del área.",
      "Si no hay horas programadas, el cumplimiento se muestra en 0.",
      "Úsalo para comparar áreas; para el detalle baja a las consultas específicas.",
    ],
    tipoPeriodo: "rango",
    filtros: [AREA],
  },
];

const DETALLES_POR_ID = new Map(
  CONSULTAS_FALLBACK.map((consulta) => [
    consulta.id,
    { detalle: consulta.detalle, comoLeer: consulta.comoLeer },
  ])
);

/** Agrega la ficha de contexto a las consultas que llegan de la API. */
export const enriquecerConsultas = (consultas = []) =>
  consultas.map((consulta) => ({
    ...consulta,
    ...(DETALLES_POR_ID.get(consulta.id) ?? {}),
  }));

export const agruparPorFamilia = (consultas = [], familias = FAMILIAS) =>
  [...familias]
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
    .map((familia) => ({
      ...familia,
      consultas: consultas
        .filter((consulta) => consulta.familia === familia.id)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    }))
    .filter((familia) => familia.consultas.length > 0);
