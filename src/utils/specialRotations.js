/*
  Utilidades puras de Special rotations.

  El calendario y la sugerencia se calculan en el cliente con estas funciones
  para mantener la pantalla reactiva sin duplicar llamadas a la API.
*/

const dosDigitos = (numero) => String(numero).padStart(2, "0");

export const normalizarTexto = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const slug = (valor) =>
  normalizarTexto(valor)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const claveRotacion = (nombre) => slug(nombre);

/**
 * Catálogo de nombres de rotación reutilizables entre grupos.
 *
 * El nombre no es único global: la misma "Fin de año" puede existir en varias
 * áreas. Aquí se agrupa por clave para ofrecerla una sola vez en el selector.
 */
export const agruparNombresRotacion = (
  rotaciones = [],
  { grupoActualId = null } = {}
) => {
  const mapa = new Map();

  for (const rotacion of Array.isArray(rotaciones) ? rotaciones : []) {
    const clave =
      String(rotacion?.clave ?? "").trim() ||
      claveRotacion(rotacion?.nombre);
    if (!clave) continue;

    const grupoId = String(
      rotacion?.grupoId ?? rotacion?.grupoID ?? ""
    ).trim();
    const anio = Number(rotacion?.anio);

    if (!mapa.has(clave)) {
      mapa.set(clave, {
        clave,
        nombre: String(rotacion?.nombre ?? "").trim(),
        ultimoAnio: Number.isFinite(anio) ? anio : 0,
        grupos: new Set(),
        anios: new Set(),
        enGrupoActual: false,
      });
    }

    const item = mapa.get(clave);
    if (!item.nombre) item.nombre = String(rotacion?.nombre ?? "").trim();
    if (Number.isFinite(anio)) {
      item.ultimoAnio = Math.max(item.ultimoAnio, anio);
      item.anios.add(anio);
    }
    if (grupoId) item.grupos.add(grupoId);
    if (grupoActualId && grupoId === String(grupoActualId)) {
      item.enGrupoActual = true;
    }
  }

  return [...mapa.values()]
    .map((item) => ({
      ...item,
      grupos: [...item.grupos],
      anios: [...item.anios].sort((a, b) => b - a),
    }))
    .sort((a, b) => {
      if (b.ultimoAnio !== a.ultimoAnio) return b.ultimoAnio - a.ultimoAnio;
      return a.nombre.localeCompare(b.nombre, "es");
    });
};

export const parseFecha = (valor) => {
  if (!valor) return null;

  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return null;
    return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate());
  }

  const soloDia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(valor).trim());
  if (soloDia) {
    const fecha = new Date(
      Number(soloDia[1]),
      Number(soloDia[2]) - 1,
      Number(soloDia[3])
    );
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }

  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return null;
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
};

/** Clave local YYYY-MM-DD, sin desfase UTC. */
export const claveDiaCalendario = (fecha) => {
  const valor = parseFecha(fecha);
  if (!valor) return "";

  return `${valor.getFullYear()}-${dosDigitos(valor.getMonth() + 1)}-${dosDigitos(
    valor.getDate()
  )}`;
};

export const fechaAInput = (fecha) => claveDiaCalendario(fecha);

export const parseFechaInput = (valor) => parseFecha(valor);

export const formatearFechaCorta = (fecha) => {
  const valor = parseFecha(fecha);
  if (!valor) return "--";

  return valor.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export const formatearFechaCompleta = (fecha) => {
  const valor = parseFecha(fecha);
  if (!valor) return "--";

  return valor.toLocaleDateString("es-CO", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

export const claveEvento = ({ etiqueta, fecha } = {}) => {
  const porEtiqueta = slug(etiqueta);
  if (porEtiqueta) return porEtiqueta;

  const valor = parseFecha(fecha);
  if (!valor) return "";
  return `${dosDigitos(valor.getMonth() + 1)}-${dosDigitos(valor.getDate())}`;
};

export const ordenarEventos = (eventos = []) =>
  [...(Array.isArray(eventos) ? eventos : [])].sort((a, b) => {
    const fechaA = parseFecha(a?.fecha)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const fechaB = parseFecha(b?.fecha)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    if (fechaA !== fechaB) return fechaA - fechaB;
    return String(a?.etiqueta ?? "").localeCompare(
      String(b?.etiqueta ?? ""),
      "es"
    );
  });

/** Matriz semanal de un mes (lunes a domingo). */
export const construirMatrizMes = (anio, mesIndice) => {
  const numeroAnio = Number(anio);
  const numeroMes = Number(mesIndice);

  if (!Number.isInteger(numeroAnio) || !Number.isInteger(numeroMes)) {
    return [];
  }
  if (numeroMes < 0 || numeroMes > 11) return [];

  const primero = new Date(numeroAnio, numeroMes, 1);
  const ultimoDia = new Date(numeroAnio, numeroMes + 1, 0).getDate();
  const desplazamiento = (primero.getDay() + 6) % 7; // lunes = 0

  const semanas = [];
  let semana = Array(7).fill(null);

  for (let i = 0; i < desplazamiento; i += 1) {
    semana[i] = null;
  }

  for (let dia = 1; dia <= ultimoDia; dia += 1) {
    const fecha = new Date(numeroAnio, numeroMes, dia);
    const indice = (desplazamiento + dia - 1) % 7;

    semana[indice] = {
      fecha,
      dia,
      clave: claveDiaCalendario(fecha),
    };

    if (indice === 6) {
      semanas.push(semana);
      semana = Array(7).fill(null);
    }
  }

  if (semana.some(Boolean)) semanas.push(semana);

  return semanas;
};

export const eventosPorDia = (eventos = []) => {
  const mapa = new Map();

  for (const evento of Array.isArray(eventos) ? eventos : []) {
    const clave = claveDiaCalendario(evento?.fecha);
    if (!clave) continue;

    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave).push(evento);
  }

  return mapa;
};

const PALETA = [
  "#EB464B",
  "#00094B",
  "#7ED957",
  "#701CF5",
  "#D97706",
  "#0E7490",
  "#BE185D",
  "#4D7C0F",
  "#7C3AED",
  "#B45309",
];

/** Color estable por trabajador para el calendario y la leyenda. */
export const colorPorTrabajador = (trabajadores = []) => {
  const mapa = {};

  const lista = (Array.isArray(trabajadores) ? trabajadores : [])
    .map((persona) => ({
      id: String(
        persona?._id ?? persona?.id ?? persona?.trabajadorId ?? ""
      ),
      nombre: `${persona?.nombres ?? persona?.Nombres ?? ""} ${
        persona?.apellidos ?? persona?.Apellidos ?? ""
      }`.trim(),
    }))
    .filter((persona) => persona.id)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  lista.forEach((persona, indice) => {
    mapa[persona.id] = PALETA[indice % PALETA.length];
  });

  return mapa;
};

const nombreDePersona = (persona) =>
  `${persona?.nombres ?? persona?.Nombres ?? ""} ${
    persona?.apellidos ?? persona?.Apellidos ?? ""
  }`.trim() ||
  String(persona?.nombre ?? persona?.trabajadorNombre ?? "").trim();

const idDePersona = (persona) =>
  String(persona?._id ?? persona?.id ?? persona?.trabajadorId ?? "");

const esBalancer = (persona) =>
  normalizarTexto(persona?.cargo ?? persona?.Cargo) === "userbalancer" ||
  /^userbalancer(-\d+)?$/.test(normalizarTexto(nombreDePersona(persona)));

const desplazarAnio = (fecha, anioDestino) => {
  const valor = parseFecha(fecha);
  if (!valor) return null;

  const dia = valor.getDate();
  const mes = valor.getMonth();
  const destino = Number(anioDestino);

  const fechaDestino = new Date(destino, mes, dia);
  if (Number.isNaN(fechaDestino.getTime())) return null;

  // 29 de febrero en un año no bisiesto se ajusta al 28.
  if (fechaDestino.getMonth() !== mes) {
    return new Date(destino, mes + 1, 0);
  }

  return fechaDestino;
};

export const copiarEventosAnioAnterior = (
  rotacionAnterior,
  anioDestino
) => {
  if (!rotacionAnterior) return [];

  const origen = Number(rotacionAnterior.anio);
  const destino = Number(anioDestino);
  const diferencia = Number.isFinite(origen) && Number.isFinite(destino)
    ? destino - origen
    : 0;

  return ordenarEventos(rotacionAnterior.eventos).map((evento) => {
    const fechaBase = parseFecha(evento?.fecha);
    const fecha = fechaBase
      ? desplazarAnio(fechaBase, fechaBase.getFullYear() + diferencia)
      : null;

    const etiqueta = String(evento?.etiqueta ?? "").trim();
    return {
      clave: claveEvento({ etiqueta, fecha }),
      etiqueta,
      fecha,
      trabajadorId: null,
      trabajadorNombre: "",
      notas: "",
    };
  });
};

/**
 * Convierte los festivos de /holidays en eventos de la rotación.
 * Por defecto solo toma diciembre del año destino y enero del siguiente,
 * que es la ventana típica de "Fin de año".
 */
export const eventosDesdeFestivos = (
  festivos,
  anioDestino,
  { soloFinDeAnio = true } = {}
) => {
  const anio = Number(anioDestino);
  const eventos = [];
  const vistos = new Set();

  const agregar = (fecha, etiqueta) => {
    const valor = parseFecha(fecha);
    if (!valor) return;

    const esVentana =
      soloFinDeAnio === false ||
      (valor.getFullYear() === anio && valor.getMonth() === 11) ||
      (valor.getFullYear() === anio + 1 && valor.getMonth() === 0);

    if (!esVentana) return;

    const textoEtiqueta = String(etiqueta ?? "").trim();
    const clave = claveEvento({ etiqueta: textoEtiqueta, fecha: valor });
    const claveDia = claveDiaCalendario(valor);
    const llave = `${claveDia}|${clave}`;

    if (!clave || vistos.has(llave)) return;
    vistos.add(llave);

    eventos.push({
      clave,
      etiqueta: textoEtiqueta,
      fecha: valor,
      trabajadorId: null,
      trabajadorNombre: "",
      notas: "",
    });
  };

  for (const registro of Array.isArray(festivos) ? festivos : []) {
    const mesRegistro = Number(registro?.Mes ?? registro?.mes);
    const anioRegistro = Number(registro?.Año ?? registro?.anio);
    const dias = Array.isArray(registro?.Dias)
      ? registro.Dias
      : Array.isArray(registro?.dias)
        ? registro.dias
        : [];

    for (const dia of dias) {
      const numeroDia = Number(dia?.dia ?? dia?.Dia);
      const fechaFull = dia?.fechaFull ?? dia?.fecha;
      let fecha = null;

      if (fechaFull) {
        fecha = parseFecha(fechaFull);
      }

      if (
        !fecha &&
        Number.isInteger(anioRegistro) &&
        Number.isInteger(mesRegistro) &&
        Number.isInteger(numeroDia)
      ) {
        fecha = new Date(anioRegistro, mesRegistro, numeroDia);
      }

      if (!fecha) continue;

      const etiqueta =
        String(dia?.motivo ?? "").trim() ||
        String(registro?.Nombre ?? registro?.nombre ?? "").trim() ||
        `Día ${numeroDia}`;

      agregar(fecha, etiqueta);
    }
  }

  return ordenarEventos(eventos);
};

/**
 * Compara las rotaciones de una misma temporada entre años.
 * Devuelve los años ordenados y las filas por clave de evento.
 */
export const construirComparacion = (rotaciones = []) => {
  const lista = (Array.isArray(rotaciones) ? rotaciones : []).filter(
    (rotacion) => rotacion && Number.isFinite(Number(rotacion.anio))
  );

  const anios = [
    ...new Set(lista.map((rotacion) => Number(rotacion.anio))),
  ].sort((a, b) => a - b);

  const filas = new Map();

  for (const rotacion of [...lista].sort(
    (a, b) => Number(a.anio) - Number(b.anio)
  )) {
    for (const evento of ordenarEventos(rotacion.eventos)) {
      const clave = claveEvento(evento);
      if (!clave) continue;

      if (!filas.has(clave)) {
        filas.set(clave, {
          clave,
          etiqueta: String(evento?.etiqueta ?? clave),
          fecha: parseFecha(evento?.fecha),
          porAnio: {},
        });
      }

      const fila = filas.get(clave);
      if (!fila.etiqueta && evento?.etiqueta) fila.etiqueta = evento.etiqueta;
      if (!fila.fecha) fila.fecha = parseFecha(evento?.fecha);

      fila.porAnio[Number(rotacion.anio)] = {
        etiqueta: String(evento?.etiqueta ?? ""),
        fecha: parseFecha(evento?.fecha),
        trabajadorId: String(
          evento?.trabajadorId?._id ??
            evento?.trabajadorId ??
            evento?.trabajador?._id ??
            ""
        ),
        trabajadorNombre: String(
          evento?.trabajadorNombre ??
            evento?.trabajador?.nombre ??
            ""
        ).trim(),
        notas: String(evento?.notas ?? ""),
      };
    }
  }

  const filasOrdenadas = [...filas.values()].sort((a, b) => {
    const fechaA = a.fecha?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const fechaB = b.fecha?.getTime() ?? Number.MAX_SAFE_INTEGER;
    if (fechaA !== fechaB) return fechaA - fechaB;
    return a.etiqueta.localeCompare(b.etiqueta, "es");
  });

  return { anios, filas: filasOrdenadas };
};

/**
 * Clave única de una asignación: trabajador + día calendario local.
 * Se usa para detectar que una persona no quede dos veces el mismo día.
 */
export const claveAsignacion = (trabajadorId, fecha) =>
  `${String(trabajadorId ?? "").trim()}|${claveDiaCalendario(fecha)}`;

export const indexarAsignaciones = (asignaciones = []) => {
  const mapa = new Map();

  for (const asignacion of Array.isArray(asignaciones) ? asignaciones : []) {
    const trabajadorId = String(
      asignacion?.trabajadorId ??
        asignacion?.trabajador?._id ??
        ""
    ).trim();
    if (!trabajadorId) continue;

    const clave = claveAsignacion(trabajadorId, asignacion?.fecha);
    if (!mapa.has(clave)) mapa.set(clave, asignacion);
  }

  return mapa;
};

/**
 * Busca una asignación existente del mismo trabajador en el mismo día.
 * Si la asignación pertenece a la rotación que se está editando, se ignora
 * porque esa rotación se valida completa en el formulario.
 */
export const buscarConflictoAsignacion = ({
  asignaciones = [],
  mapaAsignaciones = null,
  trabajadorId,
  fecha,
  rotacionIdActual = null,
}) => {
  const id = String(trabajadorId ?? "").trim();
  if (!id) return null;

  const mapa = mapaAsignaciones ?? indexarAsignaciones(asignaciones);
  const asignacion = mapa.get(claveAsignacion(id, fecha));
  if (!asignacion) return null;

  if (
    rotacionIdActual &&
    String(asignacion.rotacionId) === String(rotacionIdActual)
  ) {
    return null;
  }

  return asignacion;
};

const textoConflicto = (conflicto) =>
  `El trabajador ${
    conflicto?.trabajadorNombre || "seleccionado"
  } ya está asignado el ${formatearFechaCorta(
    conflicto?.fecha
  )} en ${conflicto?.grupoNombre || "otra área"} · ${
    conflicto?.rotacionNombre || "rotación especial"
  } ${conflicto?.anio || ""}`.trim();

/**
 * Valida todos los eventos del formulario:
 * - mismo trabajador dos veces el mismo día dentro de la rotación;
 * - mismo trabajador el mismo día en otra rotación/área.
 */
export const validarConflictosFormulario = ({
  eventos = [],
  asignaciones = [],
  mapaAsignaciones = null,
  rotacionIdActual = null,
}) => {
  const mapa = mapaAsignaciones ?? indexarAsignaciones(asignaciones);
  const vistos = new Set();
  const conflictos = [];

  for (const evento of Array.isArray(eventos) ? eventos : []) {
    const trabajadorId = String(
      evento?.trabajadorId?._id ??
        evento?.trabajadorId ??
        evento?.trabajador?._id ??
        ""
    ).trim();
    if (!trabajadorId) continue;

    const clave = claveAsignacion(trabajadorId, evento?.fecha);
    const nombre =
      String(evento?.trabajadorNombre ?? "").trim() || "El trabajador";

    if (vistos.has(clave)) {
      conflictos.push({
        localId: evento?._localId ?? null,
        mensaje: `${nombre} ya está asignado dos veces el ${formatearFechaCorta(
          evento?.fecha
        )} en esta rotación`,
        conflicto: null,
      });
      continue;
    }
    vistos.add(clave);

    const conflicto = buscarConflictoAsignacion({
      mapaAsignaciones: mapa,
      trabajadorId,
      fecha: evento?.fecha,
      rotacionIdActual,
    });

    if (conflicto) {
      conflictos.push({
        localId: evento?._localId ?? null,
        mensaje: textoConflicto({
          ...conflicto,
          trabajadorNombre: conflicto.trabajadorNombre || nombre,
        }),
        conflicto,
      });
    }
  }

  return conflictos;
};

/**
 * Sugerencia de responsables para una temporada.
 *
 * Prioriza a quien nunca hizo el evento, evita repetir al responsable del año
 * inmediatamente anterior y reparte la carga entre los trabajadores.
 */
export const construirSugerencia = ({
  eventos = [],
  historial = [],
  trabajadores = [],
  anioDestino,
  estaDisponible = null,
}) => {
  const destino = Number(anioDestino);
  const personas = Array.isArray(trabajadores) ? trabajadores : [];
  const activas = personas.filter((persona) => !esBalancer(persona) && persona?.activo !== false);
  const candidatos = (activas.length > 0 ? activas : personas.filter((persona) => !esBalancer(persona)))
    .map((persona) => ({
      id: idDePersona(persona),
      nombre: nombreDePersona(persona),
    }))
    .filter((persona) => persona.id);

  if (candidatos.length === 0) return {};

  const historialPorClave = new Map();
  const totalPorTrabajador = new Map();
  const ultimoAnioPorClave = new Map();

  for (const rotacion of Array.isArray(historial) ? historial : []) {
    const anio = Number(rotacion?.anio);
    if (!Number.isFinite(anio) || anio === destino) continue;

    for (const evento of Array.isArray(rotacion?.eventos)
      ? rotacion.eventos
      : []) {
      const clave = claveEvento(evento);
      const trabajadorId = String(
        evento?.trabajadorId?._id ??
          evento?.trabajadorId ??
          evento?.trabajador?._id ??
          ""
      );
      if (!clave || !trabajadorId) continue;

      if (!historialPorClave.has(clave)) historialPorClave.set(clave, []);
      historialPorClave.get(clave).push({
        anio,
        trabajadorId,
        trabajadorNombre: String(
          evento?.trabajadorNombre ??
            evento?.trabajador?.nombre ??
            ""
        ).trim(),
      });

      totalPorTrabajador.set(
        trabajadorId,
        (totalPorTrabajador.get(trabajadorId) ?? 0) + 1
      );

      const ultimo = ultimoAnioPorClave.get(clave);
      if (!ultimo || anio > ultimo.anio) {
        ultimoAnioPorClave.set(clave, { anio, trabajadorId });
      }
    }
  }

  // Carga de las asignaciones que ya tiene el formulario actual.
  const cargaSugerencia = new Map();
  for (const evento of Array.isArray(eventos) ? eventos : []) {
    const trabajadorId = String(evento?.trabajadorId ?? "");
    if (!trabajadorId) continue;
    cargaSugerencia.set(
      trabajadorId,
      (cargaSugerencia.get(trabajadorId) ?? 0) + 1
    );
  }

  const resultado = {};

  for (const evento of ordenarEventos(eventos)) {
    const clave = claveEvento(evento);
    if (!clave) continue;

    const anteriores = [...(historialPorClave.get(clave) ?? [])].sort(
      (a, b) => b.anio - a.anio
    );
    const anteriorInmediato = anteriores.find(
      (item) => item.anio === destino - 1
    );

    const disponibles =
      typeof estaDisponible === "function"
        ? candidatos.filter((candidato) =>
            estaDisponible(candidato.id, evento)
          )
        : candidatos;
    const sinDisponibles = disponibles.length === 0;
    const base = sinDisponibles ? candidatos : disponibles;

    const puntuados = base.map((candidato) => {
      const vecesEvento = anteriores.filter(
        (item) => item.trabajadorId === candidato.id
      ).length;
      const vecesTotales = totalPorTrabajador.get(candidato.id) ?? 0;
      const cargaActual = cargaSugerencia.get(candidato.id) ?? 0;
      const repiteAnterior =
        anteriorInmediato?.trabajadorId === candidato.id ? 1 : 0;

      return {
        ...candidato,
        vecesEvento,
        vecesTotales,
        cargaActual,
        repiteAnterior,
        score:
          vecesEvento * 1000 +
          repiteAnterior * 5000 +
          vecesTotales * 10 +
          cargaActual * 50,
      };
    });

    puntuados.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.nombre.localeCompare(b.nombre, "es");
    });

    const elegido = puntuados[0];
    if (!elegido) continue;

    const ultimo = ultimoAnioPorClave.get(clave);
    let motivo = "Sin historial: se sugiere para iniciar la rotación";

    if (anteriores.length > 0) {
      if (anteriorInmediato?.trabajadorId === elegido.id) {
        motivo = `Repite respecto a ${anteriorInmediato.anio}: no hay otra alternativa con menor carga`;
      } else if (elegido.vecesEvento === 0) {
        motivo = "No ha trabajado este evento";
      } else if (ultimo) {
        motivo = `Trabajó este evento en ${ultimo.anio}`;
      }
    }

    if (sinDisponibles) {
      motivo =
        "Todos los candidatos del grupo tienen otra asignación ese día; elige un sustituto de otra área";
    }

    resultado[clave] = {
      clave,
      trabajadorId: elegido.id,
      trabajadorNombre: elegido.nombre,
      motivo,
      sinDisponibles,
      historial: anteriores.map((item) => ({
        anio: item.anio,
        trabajadorNombre: item.trabajadorNombre,
      })),
    };

    cargaSugerencia.set(
      elegido.id,
      (cargaSugerencia.get(elegido.id) ?? 0) + 1
    );
  }

  return resultado;
};
