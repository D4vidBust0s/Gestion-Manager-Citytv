/**
 * Periodos de Inquiries.
 *
 * Todo el módulo trabaja con rangos inclusivos en la zona del navegador
 * (America/Bogota). El periodo de evaluación sale de `rules` (`DiaPeriod` +
 * `Dia`), igual que el corte que usa Balancer.
 */

const MS_DIA = 86400000;

export const PRESETS = [
  { id: "hoy", label: "Hoy" },
  { id: "ayer", label: "Ayer" },
  { id: "semana", label: "Esta semana" },
  { id: "semana-pasada", label: "Semana pasada" },
  { id: "mes", label: "Este mes" },
  { id: "mes-pasado", label: "Mes pasado" },
  { id: "ultimos-30", label: "Últimos 30 días" },
  { id: "anio", label: "Este año" },
  { id: "anio-anterior", label: "Año anterior" },
  { id: "evaluacion", label: "Periodo de evaluación" },
  { id: "personalizado", label: "Personalizado" },
];

const aFecha = (valor) => {
  if (!valor) return null;
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const local = new Date(`${valor}T00:00:00`);
    return Number.isNaN(local.getTime()) ? null : local;
  }
  const fecha = valor instanceof Date ? new Date(valor) : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
};

export const isoDia = (fecha) => {
  if (!fecha) return "";
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
};

export const hoyIso = () => isoDia(new Date());

const sumarDias = (fecha, dias) => {
  const copia = new Date(fecha.getTime());
  copia.setDate(copia.getDate() + dias);
  return copia;
};

const inicioSemana = (fecha) => {
  const copia = new Date(fecha.getTime());
  const dia = copia.getDay();
  const desplazamiento = dia === 0 ? -6 : 1 - dia;
  return sumarDias(copia, desplazamiento);
};

const inicioMes = (fecha) =>
  new Date(fecha.getFullYear(), fecha.getMonth(), 1);

const finMes = (fecha) =>
  new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0);

/** Rango del periodo de evaluación según la última regla. */
export const periodoEvaluacion = (reglas) => {
  if (!Array.isArray(reglas) || reglas.length === 0) {
    const hoy = new Date();
    return { desde: isoDia(inicioMes(hoy)), hasta: isoDia(finMes(hoy)) };
  }

  const regla = reglas[reglas.length - 1];
  const inicio = aFecha(regla?.DiaPeriod);
  const dias = Number(regla?.Dia);

  if (!inicio || !Number.isFinite(dias) || dias <= 0) {
    const hoy = new Date();
    return { desde: isoDia(inicioMes(hoy)), hasta: isoDia(finMes(hoy)) };
  }

  return { desde: isoDia(inicio), hasta: isoDia(sumarDias(inicio, dias)) };
};

/**
 * Calcula el rango de un preset. `reglas` es opcional y solo se usa para
 * "evaluacion".
 */
export const rangoDePreset = (preset, { hoy = new Date(), reglas } = {}) => {
  const base = new Date(hoy.getTime());
  const anio = base.getFullYear();

  switch (preset) {
    case "hoy":
      return { desde: isoDia(base), hasta: isoDia(base) };
    case "ayer": {
      const ayer = sumarDias(base, -1);
      return { desde: isoDia(ayer), hasta: isoDia(ayer) };
    }
    case "semana": {
      const inicio = inicioSemana(base);
      return { desde: isoDia(inicio), hasta: isoDia(sumarDias(inicio, 6)) };
    }
    case "semana-pasada": {
      const inicio = sumarDias(inicioSemana(base), -7);
      return { desde: isoDia(inicio), hasta: isoDia(sumarDias(inicio, 6)) };
    }
    case "mes":
      return { desde: isoDia(inicioMes(base)), hasta: isoDia(finMes(base)) };
    case "mes-pasado": {
      const referencia = new Date(anio, base.getMonth() - 1, 1);
      return {
        desde: isoDia(inicioMes(referencia)),
        hasta: isoDia(finMes(referencia)),
      };
    }
    case "ultimos-30":
      return { desde: isoDia(sumarDias(base, -29)), hasta: isoDia(base) };
    case "anio":
      return { desde: `${anio}-01-01`, hasta: `${anio}-12-31` };
    case "anio-anterior":
      return { desde: `${anio - 1}-01-01`, hasta: `${anio - 1}-12-31` };
    case "evaluacion":
      return periodoEvaluacion(reglas);
    default:
      return { desde: isoDia(inicioMes(base)), hasta: isoDia(finMes(base)) };
  }
};

export const diasDelRango = (desde, hasta) => {
  const inicio = aFecha(`${desde}T00:00:00`);
  const fin = aFecha(`${hasta}T00:00:00`);
  if (!inicio || !fin) return 0;
  return Math.round((fin - inicio) / MS_DIA) + 1;
};

/** Devuelve un mensaje de error o null si el rango es válido. */
export const validarRango = (desde, hasta) => {
  const inicio = aFecha(`${desde}T00:00:00`);
  const fin = aFecha(`${hasta}T00:00:00`);

  if (!desde || !hasta) return "Selecciona la fecha inicial y la final";
  if (!inicio || !fin) return "El periodo no es válido";
  if (inicio > fin) return "La fecha inicial no puede ser mayor que la final";

  const dias = Math.round((fin - inicio) / MS_DIA);
  if (dias > 366) return "El rango máximo es de 366 días";

  return null;
};

export const formatearFecha = (valor) => {
  const fecha = aFecha(valor);
  if (!fecha) return "—";
  return fecha.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

export const etiquetaPeriodo = (desde, hasta) => {
  if (!desde || !hasta) return "Sin periodo";
  return `${formatearFecha(desde)} – ${formatearFecha(hasta)}`;
};
