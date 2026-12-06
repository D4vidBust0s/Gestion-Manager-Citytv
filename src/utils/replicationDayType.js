/**
 * Regla de "Replicar programación" del MainPlanner.
 *
 * La programación de fin de semana y la de entre semana son regímenes
 * distintos: un día destino solo puede heredarse de un día origen del mismo
 * tipo. Nunca se replica de entre semana a fin de semana ni al revés.
 */

import { aFecha } from "./plannerStack.js";

const inicioDelDia = (fecha) => {
  const valor = aFecha(fecha);
  if (!valor) return null;

  const dia = new Date(valor.getTime());
  dia.setHours(0, 0, 0, 0);
  return dia;
};

/** Sábado o domingo. */
export const esDiaFinDeSemana = (fecha) => {
  const dia = inicioDelDia(fecha);
  return Boolean(dia) && [0, 6].includes(dia.getDay());
};

/** Dos fechas son del mismo régimen (ambas de semana o ambas de fin de semana). */
export const mismaClaseDia = (a, b) => {
  const diaA = inicioDelDia(a);
  const diaB = inicioDelDia(b);
  if (!diaA || !diaB) return false;

  return esDiaFinDeSemana(diaA) === esDiaFinDeSemana(diaB);
};

/** Texto legible del régimen de la fecha. */
export const etiquetaClaseDia = (fecha) =>
  esDiaFinDeSemana(fecha) ? "fin de semana" : "entre semana";

/**
 * Origen sugerido para el calendario de réplica: el día anterior cuando
 * comparte régimen; si no, el viernes anterior (destino de semana) o el
 * sábado anterior (destino de fin de semana).
 */
export const origenReplicaPorDefecto = (destino) => {
  const dia = inicioDelDia(destino);
  if (!dia) return null;

  const anterior = new Date(dia.getTime());
  anterior.setDate(anterior.getDate() - 1);

  if (mismaClaseDia(anterior, dia)) return anterior;

  const alterno = new Date(dia.getTime());
  alterno.setDate(alterno.getDate() + (esDiaFinDeSemana(dia) ? -7 : -3));
  return alterno;
};

/** Mensaje de rechazo cuando el origen y el destino no comparten régimen. */
export const mensajeReplicaNoCompatible = (origen, destino) => {
  const claseDestino = etiquetaClaseDia(destino);

  return `No puedes replicar de ${etiquetaClaseDia(
    origen
  )} a ${claseDestino}. La réplica debe ser de ${claseDestino} a ${claseDestino}.`;
};
