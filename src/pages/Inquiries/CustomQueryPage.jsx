import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Toaster, toast } from "react-hot-toast";
import {
  FiAlertTriangle,
  FiCode,
  FiDownload,
  FiFileText,
  FiLock,
  FiPlay,
  FiTrash2,
} from "react-icons/fi";

import { inquiriesApi } from "../../api/inquiries";
import BaseOperations2 from "../../Components/Body-Section/Bases/BaseOperations2";
import { esAdministrador } from "../../config/roles";
import { getCurrentUser, getCurrentUserName } from "../../utils/currentUser";
import { crearDataset } from "../../utils/export/dataset";
import { exportarExcel } from "../../utils/export/excel";
import { exportarPdf } from "../../utils/export/pdf";
import InquiryResultsTable from "./InquiryResultsTable";
import "./inquiries.css";

const CLAVE_HISTORIAL = "inquiries.custom.history";

const EJEMPLO = `db.shifts.find({
  Fecha_clave: { $gte: "2026-12-01", $lte: "2026-12-06" }
}).sort({ Fecha_clave: -1 }).limit(100)`;

const CAMPOS_EXCLUIDOS =
  /(salario|sueldo|remuneraci[oó]n|remuneraciones|costo|costos|tarifa|tarifas|valor.?hora|pago|pagos|devengado|deducci[oó]n|deducciones|prestaci[oó]n|prestaciones)/i;

const ESCRITURA =
  /(updateOne|updateMany|deleteOne|deleteMany|replaceOne|findOneAndUpdate|findOneAndDelete|insertOne|insertMany|bulkWrite|dropDatabase|drop\(|\$out|\$merge)/i;

const leerHistorial = () => {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL) ?? "[]");
    return Array.isArray(guardado) ? guardado.slice(0, 20) : [];
  } catch {
    return [];
  }
};

function CustomQueryContent() {
  const admin = useMemo(() => esAdministrador(getCurrentUser()), []);
  const [consulta, setConsulta] = useState(EJEMPLO);
  const [limite, setLimite] = useState(100);
  const [meta, setMeta] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState(null);
  const [vista, setVista] = useState("tabla");
  const [historial, setHistorial] = useState(leerHistorial);
  const [exportando, setExportando] = useState("");

  useEffect(() => {
    if (!admin) return undefined;
    let activo = true;

    inquiriesApi
      .getCustomMeta()
      .then((data) => {
        if (activo) setMeta(data);
      })
      .catch(() => {
        if (activo) setMeta(null);
      });

    return () => {
      activo = false;
    };
  }, [admin]);

  if (!admin) {
    return (
      <div className="inquiries-page">
        <div className="inquiries-denied">
          <FiLock size={32} />
          <h2>Acceso restringido</h2>
          <p>
            La consulta personalizada de MongoDB solo está disponible para el
            rol Administrador.
          </p>
          <Link to="/inquiries" className="inquiries-btn inquiries-btn--primary">
            Volver a Inquiries
          </Link>
        </div>
      </div>
    );
  }

  const guardarHistorial = (texto, datos) => {
    const entrada = {
      consulta: texto,
      filas: datos?.total ?? 0,
      ms: datos?.ms ?? 0,
      fecha: new Date().toISOString(),
    };
    const siguiente = [entrada, ...historial.filter((item) => item.consulta !== texto)].slice(
      0,
      20
    );
    setHistorial(siguiente);
    try {
      localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(siguiente));
    } catch {
      /* Sin persistencia: la sesión actual sigue funcionando */
    }
  };

  const ejecutar = async () => {
    if (!consulta.trim()) {
      toast.error("Escribe una consulta");
      return;
    }

    if (CAMPOS_EXCLUIDOS.test(consulta)) {
      toast.error("La consulta contiene campos no permitidos en este módulo");
      return;
    }

    if (ESCRITURA.test(consulta)) {
      toast.error("La consulta contiene una operación de escritura y no se permite");
      return;
    }

    setCargando(true);
    setError(null);
    setResultado(null);
    setVista("tabla");

    try {
      const datos = await inquiriesApi.runCustom({ consulta, limite });
      setResultado(datos);
      guardarHistorial(consulta, datos);
      toast.success(`${datos.total ?? 0} filas en ${datos.ms ?? 0} ms`);
    } catch (err) {
      setError({
        message: err?.message || "No se pudo ejecutar la consulta",
        codigo: err?.status ? `HTTP ${err.status}` : "",
      });
    } finally {
      setCargando(false);
    }
  };

  const exportar = async (formato) => {
    if (!resultado || (resultado.filas ?? []).length === 0) {
      toast.error("No hay filas para exportar");
      return;
    }

    setExportando(formato);
    try {
      const dataset = crearDataset({
        consulta: { id: "CUSTOM", nombre: "Consulta personalizada" },
        resultado: {
          ...resultado,
          meta: {
            generadoEn: new Date().toISOString(),
            fuente: resultado.coleccion,
            consulta: { periodo: { desde: "", hasta: "" } },
          },
          total: resultado.total,
        },
        usuario: getCurrentUserName(),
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

  const borrarHistorial = () => {
    setHistorial([]);
    try {
      localStorage.removeItem(CLAVE_HISTORIAL);
    } catch {
      /* Sin persistencia */
    }
  };

  return (
    <div className="inquiries-page custom-page">
      <Toaster />

      <header className="inquiries-head">
        <div>
          <h2>Consulta personalizada MongoDB</h2>
          <p>
            Herramienta puntual para el Administrador. Solo lectura, con
            auditoría y límite de filas.
          </p>
        </div>
        <span className="inquiries-badge inquiries-badge--readonly">
          <FiLock /> Solo lectura · Admin
        </span>
      </header>

      <div className="inquiries-warning">
        <FiAlertTriangle />
        <p>
          Consulta directa a MongoDB. No permite escribir, borrar ni actualizar.
          Cada ejecución queda auditada con tu usuario, la consulta y el tiempo
          de respuesta.
        </p>
      </div>

      <section className="custom-editor">
        <div className="custom-editor__top">
          <span className="custom-editor__title">
            <FiCode /> Consulta
          </span>
          <div className="custom-editor__controls">
            <label>
              Límite
              <select
                value={limite}
                onChange={(evento) => setLimite(Number(evento.target.value))}
              >
                {[50, 100, 250, 500].map((valor) => (
                  <option key={valor} value={valor}>
                    {valor} filas
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="inquiries-btn inquiries-btn--primary"
              onClick={ejecutar}
              disabled={cargando}
            >
              <FiPlay /> {cargando ? "Ejecutando…" : "Ejecutar"}
            </button>
          </div>
        </div>

        <textarea
          className="custom-editor__code"
          value={consulta}
          onChange={(evento) => setConsulta(evento.target.value)}
          onKeyDown={(evento) => {
            if ((evento.ctrlKey || evento.metaKey) && evento.key === "Enter") {
              evento.preventDefault();
              ejecutar();
            }
          }}
          spellCheck="false"
          rows={8}
          aria-label="Consulta MongoDB"
        />

        <div className="custom-editor__hint">
          <span>
            Permitido: <code>find</code>, <code>aggregate</code>,{" "}
            <code>countDocuments</code>, <code>distinct</code> +{" "}
            <code>sort</code>, <code>skip</code>, <code>limit</code>.
          </span>
          <span>
            {meta?.colecciones?.length
              ? `${meta.colecciones.length} colecciones permitidas · máximo ${meta.limiteMaximo} filas`
              : "Máximo 500 filas · 10 segundos"}
          </span>
        </div>
      </section>

      {historial.length > 0 && (
        <section className="custom-history">
          <div className="custom-history__head">
            <h3>Últimas consultas</h3>
            <button
              type="button"
              className="inquiries-btn inquiries-btn--ghost"
              onClick={borrarHistorial}
            >
              <FiTrash2 /> Limpiar
            </button>
          </div>
          <ul>
            {historial.slice(0, 5).map((item) => (
              <li key={`${item.fecha}-${item.ms}`}>
                <button
                  type="button"
                  onClick={() => setConsulta(item.consulta)}
                  title={item.consulta}
                >
                  <code>{item.consulta.replace(/\s+/g, " ").slice(0, 110)}</code>
                  <span>
                    {new Date(item.fecha).toLocaleString("es-CO")} · {item.filas} filas
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cargando && (
        <div className="inquiries-loading inquiries-loading--inline">
          <span className="inquiries-spinner" aria-hidden="true" />
          <p>Ejecutando consulta…</p>
        </div>
      )}

      {error && (
        <div className="inquiries-error inquiries-error--inline" role="alert">
          <h3>No se pudo ejecutar la consulta</h3>
          <p>{error.message}</p>
          {error.codigo && <code>{error.codigo}</code>}
        </div>
      )}

      {resultado && !cargando && (
        <section className="custom-results">
          <div className="custom-results__head">
            <div className="custom-results__tabs">
              <button
                type="button"
                className={vista === "tabla" ? "is-active" : ""}
                onClick={() => setVista("tabla")}
              >
                Tabla
              </button>
              <button
                type="button"
                className={vista === "json" ? "is-active" : ""}
                onClick={() => setVista("json")}
              >
                JSON
              </button>
            </div>

            <div className="custom-results__meta">
              <span>
                {resultado.coleccion} · {resultado.operacion} ·{" "}
                {resultado.total ?? 0} filas · {resultado.ms ?? 0} ms
              </span>
              {resultado.truncado && <em>Resultado truncado por el límite</em>}
            </div>

            <div className="inquiries-modal__actions">
              <button
                type="button"
                className="inquiries-btn inquiries-btn--excel"
                onClick={() => exportar("excel")}
                disabled={Boolean(exportando)}
              >
                <FiDownload /> Excel
              </button>
              <button
                type="button"
                className="inquiries-btn inquiries-btn--pdf"
                onClick={() => exportar("pdf")}
                disabled={Boolean(exportando)}
              >
                <FiFileText /> PDF
              </button>
            </div>
          </div>

          {vista === "tabla" ? (
            <InquiryResultsTable
              columnas={resultado.columnas ?? []}
              filas={resultado.filas ?? []}
              totales={resultado.totales ?? {}}
            />
          ) : (
            <pre className="custom-json">
              {JSON.stringify(resultado.filas ?? [], null, 2)}
            </pre>
          )}
        </section>
      )}
    </div>
  );
}

export default function CustomQueryPage() {
  return (
    <div className="mainContainer inquiries-main">
      <BaseOperations2
        titulo="Custom query"
        content={
          <div className="inquiries-shell">
            <CustomQueryContent />
          </div>
        }
      />
    </div>
  );
}
