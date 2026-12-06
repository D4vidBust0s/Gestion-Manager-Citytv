/**
 * Exportación a Excel (.xlsx) con SheetJS.
 *
 * Se carga con import dinámico para no pesar en el bundle inicial.
 */

import { APLICACION, DESARROLLADOR, MARCA_AGUA } from "../../config/brand";

const valorCrudo = (valor, columna) => {
  if (valor === null || valor === undefined || valor === "") return "";

  if (columna.tipo === "entero" || columna.tipo === "decimal" || columna.tipo === "porcentaje") {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : String(valor);
  }

  if (columna.tipo === "fecha") {
    const fecha =
      typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)
        ? new Date(`${valor}T00:00:00`)
        : new Date(valor);
    if (Number.isNaN(fecha.getTime())) return String(valor);
    const dia = String(fecha.getDate()).padStart(2, "0");
    const mes = String(fecha.getMonth() + 1).padStart(2, "0");
    return `${dia}/${mes}/${fecha.getFullYear()}`;
  }

  return String(valor);
};

export const exportarExcel = async (dataset) => {
  const XLSX = await import("xlsx");

  const encabezados = dataset.columnas.map((columna) => columna.label);
  const filas = dataset.filas.map((fila) =>
    dataset.columnas.map((columna) => valorCrudo(fila?.[columna.key], columna))
  );

  const filaTotales = dataset.columnas.map((columna, indice) => {
    if (indice === 0) return "Total";
    if (!columna.total) return "";
    return dataset.totales?.[columna.key] ?? "";
  });

  const hojaDatos = XLSX.utils.aoa_to_sheet([
    encabezados,
    ...filas,
    ...(dataset.filas.length > 0 ? [filaTotales] : []),
  ]);

  hojaDatos["!cols"] = dataset.columnas.map((columna) => ({
    wch: Math.min(48, Math.max(14, String(columna.label).length + 4)),
  }));
  hojaDatos["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(0, filas.length), c: Math.max(0, encabezados.length - 1) },
    }),
  };

  const parametros = [
    ["GM Citytv — Inquiries"],
    ["Consulta", `${dataset.consulta?.id ?? ""} · ${dataset.consulta?.nombre ?? ""}`],
    ["Periodo", `${dataset.periodo?.desde ?? ""} a ${dataset.periodo?.hasta ?? ""}`],
    ["Áreas", dataset.areas?.length ? dataset.areas.join(", ") : "Todas"],
    [
      "Filtros",
      Object.entries(dataset.filtros ?? {})
        .filter(([, valor]) => valor !== "" && valor !== null && valor !== undefined)
        .map(([clave, valor]) => `${clave}: ${valor}`)
        .join(" · ") || "Ninguno",
    ],
    ["Filas", dataset.total ?? dataset.filas.length],
    ["Generado por", dataset.generadoPor],
    ["Generado en", dataset.generadoEn.toLocaleString("es-CO")],
    ["Desarrollador", dataset.desarrollador ?? DESARROLLADOR],
    ["Marca", dataset.marca ?? MARCA_AGUA],
    ["Nota", "Documento de consulta de solo lectura."],
  ];
  const hojaParametros = XLSX.utils.aoa_to_sheet(parametros);
  hojaParametros["!cols"] = [{ wch: 18 }, { wch: 80 }];

  const libro = XLSX.utils.book_new();
  libro.Props = {
    Title: `Inquiries · ${dataset.consulta?.id ?? ""}`,
    Subject: dataset.consulta?.nombre ?? "Consulta",
    Author: DESARROLLADOR,
    Company: APLICACION,
    Comments: dataset.marca ?? MARCA_AGUA,
    Creator: MARCA_AGUA,
    LastAuthor: DESARROLLADOR,
  };
  XLSX.utils.book_append_sheet(libro, hojaDatos, "Datos");
  XLSX.utils.book_append_sheet(libro, hojaParametros, "Parámetros");

  XLSX.writeFile(libro, dataset.archivo("xlsx"), { compression: true });
};
