/**
 * Exportación a PDF con jsPDF + Autotable.
 *
 * Carga dinámica y formato corporativo: cabecera GM, periodo, filtros,
 * totales, numeración de páginas y leyenda de solo lectura.
 */

import { formatearValor } from "./dataset";
import { DESARROLLADOR, MARCA_AGUA } from "../../config/brand";
import { contextoDeConsulta } from "../inquiryContext";

const AZUL = [0, 9, 75];

export const exportarPdf = async (dataset) => {
  const { jsPDF } = await import("jspdf");
  const moduloAutoTable = await import("jspdf-autotable");
  const autoTable = moduloAutoTable.default ?? moduloAutoTable.autoTable;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth();

  doc.setProperties({
    title: `Inquiries · ${dataset.consulta?.id ?? ""}`,
    subject: dataset.consulta?.nombre ?? "Consulta",
    author: DESARROLLADOR,
    creator: MARCA_AGUA,
    keywords: "GM Citytv, Inquiries",
  });

  doc.setFillColor(...AZUL);
  doc.rect(0, 0, ancho, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("GM Citytv — Inquiries", 12, 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Solo lectura · horas y turnos", 12, 18);

  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(
    `${dataset.consulta?.id ?? ""} · ${dataset.consulta?.nombre ?? "Consulta"}`,
    12,
    33
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const areas = dataset.areas?.length ? dataset.areas.join(", ") : "Todas las áreas";
  doc.text(
    `Periodo: ${dataset.periodo?.desde ?? ""} a ${dataset.periodo?.hasta ?? ""}    ·    Áreas: ${areas}`,
    12,
    39
  );
  doc.text(
    `Generado por ${dataset.generadoPor} · ${dataset.generadoEn.toLocaleString(
      "es-CO"
    )} · ${dataset.total ?? dataset.filas.length} filas`,
    12,
    44
  );

  // Ficha de contexto: qué calcula la consulta y cómo leer el resultado.
  const contexto = contextoDeConsulta(dataset.consulta);
  let cursor = 50;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Sobre esta consulta", 12, cursor);
  cursor += 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  const detalleLineas = doc.splitTextToSize(contexto.detalle, ancho - 24);
  doc.text(detalleLineas, 12, cursor);
  cursor += detalleLineas.length * 3.1 + 2.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("Cómo interpretarla", 12, cursor);
  cursor += 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  const guiaLineas = contexto.comoLeer.flatMap((linea) =>
    doc.splitTextToSize(`• ${linea}`, ancho - 28)
  );
  doc.text(guiaLineas, 14, cursor);
  cursor += guiaLineas.length * 3.1 + 4;

  const inicioTabla = cursor;

  const cuerpo = dataset.filas.map((fila) =>
    dataset.columnas.map((columna) => formatearValor(fila?.[columna.key], columna))
  );

  const pie = [
    dataset.columnas.map((columna, indice) => {
      if (indice === 0) return "Total";
      if (!columna.total) return "";
      return formatearValor(dataset.totales?.[columna.key], columna);
    }),
  ];

  autoTable(doc, {
    startY: inicioTabla,
    head: [dataset.columnas.map((columna) => columna.label)],
    body: cuerpo,
    foot: dataset.filas.length > 0 ? pie : undefined,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.6,
      overflow: "linebreak",
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: AZUL,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    footStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 10, right: 10, bottom: 18 },
    didDrawPage: () => {
      const alto = doc.internal.pageSize.getHeight();
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(
        "Documento de consulta — no modifica datos.",
        10,
        alto - 8
      );
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text(dataset.marca ?? MARCA_AGUA, ancho / 2, alto - 8, {
        align: "center",
      });
    },
  });

  const totalPaginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
    doc.setPage(pagina);
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${pagina} de ${totalPaginas}`, ancho - 10, doc.internal.pageSize.getHeight() - 8, {
      align: "right",
    });
  }

  doc.save(dataset.archivo("pdf"));
};
