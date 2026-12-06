import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import PropTypes from "prop-types";
import { toast } from "react-hot-toast";
import {
  FiCopy,
  FiDownload,
  FiFileText,
  FiRefreshCw,
  FiX,
} from "react-icons/fi";

import { getCurrentUserName } from "../../utils/currentUser";
import { crearDataset } from "../../utils/export/dataset";
import { exportarExcel } from "../../utils/export/excel";
import { exportarPdf } from "../../utils/export/pdf";
import { contextoDeConsulta } from "../../utils/inquiryContext";
import { etiquetaPeriodo } from "./inquiryPeriods";
import InquiryResultsTable from "./InquiryResultsTable";

export default function InquiryRunModal({
  consulta,
  resultado,
  cargando,
  error,
  areas = [],
  onClose,
  onReintentar,
}) {
  const [busqueda, setBusqueda] = useState("");
  const [exportando, setExportando] = useState("");

  useEffect(() => {
    const alPresionar = (evento) => {
      if (evento.key === "Escape" && !cargando) onClose();
    };
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [onClose, cargando]);

  useEffect(() => {
    setBusqueda("");
  }, [consulta?.id]);

  const periodo = resultado?.meta?.consulta?.periodo ?? {};
  const filas = resultado?.filas ?? [];
  const contexto = contextoDeConsulta(consulta);

  const exportar = async (formato) => {
    if (!resultado || filas.length === 0) {
      toast.error("No hay filas para exportar");
      return;
    }

    setExportando(formato);
    try {
      const dataset = crearDataset({
        consulta,
        resultado,
        usuario: getCurrentUserName(),
        areas,
      });

      if (formato === "excel") {
        await exportarExcel(dataset);
        toast.success("Excel generado");
      } else {
        await exportarPdf(dataset);
        toast.success("PDF generado");
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo generar el archivo");
    } finally {
      setExportando("");
    }
  };

  const copiarJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(resultado ?? {}, null, 2));
      toast.success("JSON copiado");
    } catch {
      toast.error("No se pudo copiar el JSON");
    }
  };

  return createPortal(
    <div
      className="inquiries-modal-backdrop"
      role="presentation"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget && !cargando) onClose();
      }}
    >
      <section
        className="inquiries-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inquiries-modal-title"
      >
        <header className="inquiries-modal__head">
          <div>
            <p className="inquiries-modal__eyebrow">
              Inquiries · {consulta?.familia ?? "consulta"}
              <span className="inquiries-badge">Solo lectura</span>
            </p>
            <h2 id="inquiries-modal-title">
              {consulta?.nombre ?? "Resultado"}
            </h2>
            <p className="inquiries-modal__sub">
              {etiquetaPeriodo(periodo.desde, periodo.hasta)} ·{" "}
              {areas.length > 0 ? areas.join(", ") : "Todas las áreas"}
              {resultado?.total ? ` · ${resultado.total} filas` : ""}
            </p>
          </div>

          <button
            type="button"
            className="inquiries-icon-btn"
            onClick={onClose}
            aria-label="Cerrar resultados"
            disabled={cargando}
          >
            <FiX />
          </button>
        </header>

        <div className="inquiries-modal__toolbar">
          <input
            type="search"
            className="inquiries-search"
            placeholder="Buscar en los resultados…"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            aria-label="Buscar en los resultados"
            disabled={!resultado || cargando}
          />

          <div className="inquiries-modal__actions">
            {onReintentar && (
              <button
                type="button"
                className="inquiries-btn inquiries-btn--ghost"
                onClick={onReintentar}
                disabled={cargando}
              >
                <FiRefreshCw /> Reintentar
              </button>
            )}
            <button
              type="button"
              className="inquiries-btn inquiries-btn--ghost"
              onClick={copiarJson}
              disabled={!resultado || cargando}
            >
              <FiCopy /> JSON
            </button>
            <button
              type="button"
              className="inquiries-btn inquiries-btn--excel"
              onClick={() => exportar("excel")}
              disabled={!resultado || filas.length === 0 || Boolean(exportando)}
            >
              <FiDownload /> {exportando === "excel" ? "Generando…" : "Excel"}
            </button>
            <button
              type="button"
              className="inquiries-btn inquiries-btn--pdf"
              onClick={() => exportar("pdf")}
              disabled={!resultado || filas.length === 0 || Boolean(exportando)}
            >
              <FiFileText /> {exportando === "pdf" ? "Generando…" : "PDF"}
            </button>
          </div>
        </div>

        <div className="inquiries-modal__body">
          <div className="inquiry-context">
            <div className="inquiry-context__block">
              <h3>Sobre esta consulta</h3>
              <p>{contexto.detalle}</p>
            </div>

            <div className="inquiry-context__block">
              <h3>Cómo interpretarla</h3>
              <ul>
                {contexto.comoLeer.map((linea) => (
                  <li key={linea}>{linea}</li>
                ))}
              </ul>
            </div>
          </div>

          {cargando && (
            <div className="inquiries-loading" aria-live="polite">
              <span className="inquiries-spinner" aria-hidden="true" />
              <p>Consultando la base de datos…</p>
            </div>
          )}

          {!cargando && error && (
            <div className="inquiries-error" role="alert">
              <h3>No se pudo ejecutar la consulta</h3>
              <p>{error.message || "Error desconocido"}</p>
              {error.codigo && <code>{error.codigo}</code>}
            </div>
          )}

          {!cargando && !error && resultado && (
            <InquiryResultsTable
              columnas={resultado.columnas ?? []}
              filas={resultado.filas ?? []}
              totales={resultado.totales ?? {}}
              busqueda={busqueda}
            />
          )}
        </div>

        <footer className="inquiries-modal__foot">
          <span>
            {resultado
              ? `${resultado.total ?? 0} filas · página ${resultado.pagina ?? 1}`
              : "Sin resultados"}
          </span>
          <span>
            {resultado?.meta?.generadoEn
              ? `Generado ${new Date(resultado.meta.generadoEn).toLocaleString("es-CO")}`
              : ""}
          </span>
          <span>Fuente: {resultado?.meta?.fuente ?? "—"}</span>
        </footer>
      </section>
    </div>,
    document.body
  );
}

InquiryRunModal.propTypes = {
  consulta: PropTypes.object,
  resultado: PropTypes.object,
  cargando: PropTypes.bool,
  error: PropTypes.object,
  areas: PropTypes.arrayOf(PropTypes.string),
  onClose: PropTypes.func.isRequired,
  onReintentar: PropTypes.func,
};
