/**
 * Normalización de resultados para exportar.
 *
 * Un solo `dataset` alimenta la tabla, el Excel y el PDF. Los campos fuera del
 * alcance del módulo se rechazan antes de generar el archivo.
 */

import { DESARROLLADOR, MARCA_AGUA } from "../../config/brand.js";

const CAMPOS_EXCLUIDOS =
  /(salario|sueldo|remuneraci[oó]n|remuneraciones|costo|costos|tarifa|tarifas|valor.?hora|pago|pagos|devengado|deducci[oó]n|deducciones|prestaci[oó]n|prestaciones)/i;

const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

export const esCampoExcluido = (clave) => CAMPOS_EXCLUIDOS.test(String(clave ?? ""));

const aFecha = (valor) => {
  if (!valor) return null;
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const local = new Date(`${valor}T00:00:00`);
    return Number.isNaN(local.getTime()) ? null : local;
  }
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
};

export const formatearValor = (valor, columna = {}) => {
  if (valor === null || valor === undefined || valor === "") return "—";

  if (columna.tipo === "fecha") {
    const fecha = aFecha(valor);
    if (!fecha) return String(valor);
    const dia = String(fecha.getDate()).padStart(2, "0");
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    return `${dia}/${mes}/${fecha.getFullYear()}`;
  }

  if (columna.tipo === "decimal") {
    const numero = Number(valor);
    return Number.isFinite(numero)
      ? numero.toLocaleString("es-CO", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : String(valor);
  }

  if (columna.tipo === "entero") {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero.toLocaleString("es-CO") : String(valor);
  }

  if (columna.tipo === "porcentaje") {
    const numero = Number(valor);
    return Number.isFinite(numero) ? `${numero}%` : String(valor);
  }

  return String(valor);
};

/** Lanza un error si alguna columna o fila contiene un campo excluido. */
export const validarCamposPermitidos = (columnas = [], filas = []) => {
  const columnaExcluida = columnas.find((columna) =>
    esCampoExcluido(columna?.key)
  );
  if (columnaExcluida) {
    throw new Error(
      `La consulta devolvió el campo "${columnaExcluida.key}", que no está permitido en este módulo.`
    );
  }

  const filaExcluida = filas.find((fila) =>
    Object.keys(fila ?? {}).some((clave) => esCampoExcluido(clave))
  );
  if (filaExcluida) {
    throw new Error("La consulta devolvió campos no permitidos y no se puede exportar.");
  }
};

const slug = (texto) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();

export const nombreArchivo = (consulta, desde, hasta, extension) => {
  const ahora = new Date();
  const marca = `${ahora.getFullYear()}${String(ahora.getMonth() + 1).padStart(
    2,
    "0"
  )}${String(ahora.getDate()).padStart(2, "0")}-${String(
    ahora.getHours()
  ).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}`;

  return `GM-Inquiries_${slug(consulta?.id ?? "CONSULTA")}_${desde}_${hasta}_${marca}.${extension}`;
};

export const crearDataset = ({
  consulta,
  resultado,
  usuario,
  areas = [],
  filtros = {},
}) => {
  const columnas = Array.isArray(resultado?.columnas) ? resultado.columnas : [];
  const filas = Array.isArray(resultado?.filas) ? resultado.filas : [];

  validarCamposPermitidos(columnas, filas);

  return {
    consulta,
    columnas,
    filas,
    totales: resultado?.totales ?? {},
    periodo: resultado?.meta?.consulta?.periodo ?? {},
    areas,
    filtros,
    total: resultado?.total ?? filas.length,
    generadoPor: usuario ?? "Usuario",
    generadoEn: new Date(),
    desarrollador: DESARROLLADOR,
    marca: MARCA_AGUA,
    archivo: (extension) =>
      nombreArchivo(
        consulta,
        resultado?.meta?.consulta?.periodo?.desde ?? "",
        resultado?.meta?.consulta?.periodo?.hasta ?? "",
        extension
      ),
  };
};

export const fechaLarga = (fecha = new Date()) =>
  `${fecha.getDate()} ${MESES[fecha.getMonth()]} ${fecha.getFullYear()} ${String(
    fecha.getHours()
  ).padStart(2, "0")}:${String(fecha.getMinutes()).padStart(2, "0")}`;
