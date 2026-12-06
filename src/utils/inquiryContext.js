/**
 * Ficha de contexto de una consulta: qué calcula y cómo interpretarla.
 *
 * La usan la modal de resultados y los documentos exportados para que la
 * lectura de las cifras no dependa de quien ejecutó la consulta.
 */

export const CONTEXTO_GENERICO = {
  detalle:
    "Consulta de solo lectura del sistema. Los resultados se calculan con la información vigente en la base de datos para el periodo seleccionado.",
  comoLeer: [
    "Revisa el periodo y las áreas aplicadas antes de interpretar las cifras.",
    "Las filas dependen de los datos cargados en el sistema.",
  ],
};

export const contextoDeConsulta = (consulta) => ({
  detalle: consulta?.detalle || CONTEXTO_GENERICO.detalle,
  comoLeer:
    Array.isArray(consulta?.comoLeer) && consulta.comoLeer.length > 0
      ? consulta.comoLeer
      : CONTEXTO_GENERICO.comoLeer,
});
