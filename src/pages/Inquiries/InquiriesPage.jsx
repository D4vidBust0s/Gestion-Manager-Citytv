import { useCallback, useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "react-hot-toast";
import { FiCalendar, FiEye, FiFilter, FiSearch } from "react-icons/fi";

import { inquiriesApi } from "../../api/inquiries";
import { groupsApi } from "../../api/groups";
import { rulesApi } from "../../api/rules";
import BaseOperations2 from "../../Components/Body-Section/Bases/BaseOperations2";
import InquiryRunModal from "./InquiryRunModal";
import {
  CONSULTAS_FALLBACK,
  FAMILIAS,
  agruparPorFamilia,
  enriquecerConsultas,
} from "./inquiriesCatalog";
import {
  PRESETS,
  etiquetaPeriodo,
  rangoDePreset,
  validarRango,
} from "./inquiryPeriods";
import "./inquiries.css";

const inicial = rangoDePreset("evaluacion");

function InquiriesContent() {
  const [consultas, setConsultas] = useState(CONSULTAS_FALLBACK);
  const [familias, setFamilias] = useState(FAMILIAS);
  const [avisoCatalogo, setAvisoCatalogo] = useState("");
  const [grupos, setGrupos] = useState([]);
  const [reglas, setReglas] = useState([]);

  const [preset, setPreset] = useState("evaluacion");
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState(inicial.hasta);
  const [areas, setAreas] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState({});
  const [modal, setModal] = useState(null);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);

  useEffect(() => {
    let activo = true;

    const cargar = async () => {
      const [catalogo, listaGrupos, listaReglas] = await Promise.allSettled([
        inquiriesApi.getCatalog(),
        groupsApi.getAll(),
        rulesApi.getAll(),
      ]);

      if (!activo) return;

      if (catalogo.status === "fulfilled") {
        const data = catalogo.value ?? {};
        if (Array.isArray(data.consultas) && data.consultas.length > 0) {
          setConsultas(enriquecerConsultas(data.consultas));
        }
        if (Array.isArray(data.familias) && data.familias.length > 0) {
          setFamilias(data.familias);
        }
      } else {
        setAvisoCatalogo(
          "No se pudo cargar el catálogo desde la API. Se muestra la versión local."
        );
      }

      if (listaGrupos.status === "fulfilled") {
        setGrupos(Array.isArray(listaGrupos.value) ? listaGrupos.value : []);
      }

      if (listaReglas.status === "fulfilled") {
        setReglas(Array.isArray(listaReglas.value) ? listaReglas.value : []);
      }

      setCargandoCatalogo(false);
    };

    cargar();
    return () => {
      activo = false;
    };
  }, []);

  // El periodo de evaluación depende de rules: se recalcula al llegar.
  useEffect(() => {
    if (reglas.length === 0 || preset !== "evaluacion") return;
    const rango = rangoDePreset("evaluacion", { reglas });
    setDesde(rango.desde);
    setHasta(rango.hasta);
  }, [reglas, preset]);

  const errorRango = validarRango(desde, hasta);
  const areasNombres = useMemo(
    () =>
      grupos
        .filter((grupo) => areas.includes(String(grupo._id)))
        .map((grupo) => grupo.nombre),
    [grupos, areas]
  );

  const cambiarPreset = (valor) => {
    setPreset(valor);
    if (valor === "personalizado") return;
    const rango = rangoDePreset(valor, { reglas });
    setDesde(rango.desde);
    setHasta(rango.hasta);
  };

  const alternarArea = (id) => {
    setAreas((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const ejecutar = useCallback(
    async (consulta) => {
      if (errorRango) {
        toast.error(errorRango);
        return;
      }

      setModal({ consulta, cargando: true, resultado: null, error: null });

      try {
        const resultado = await inquiriesApi.run(consulta.id, {
          desde,
          hasta,
          grupoIds: areas,
          filtros: filtros[consulta.id] ?? {},
          pagina: 1,
          porPagina: 500,
        });

        setModal((prev) =>
          prev?.consulta?.id === consulta.id
            ? { ...prev, cargando: false, resultado }
            : prev
        );
      } catch (error) {
        setModal((prev) =>
          prev?.consulta?.id === consulta.id
            ? {
                ...prev,
                cargando: false,
                error: {
                  message: error?.message || "No se pudo ejecutar la consulta",
                  codigo: error?.status ? `HTTP ${error.status}` : "",
                },
              }
            : prev
        );
      }
    },
    [areas, desde, hasta, errorRango, filtros]
  );

  const gruposDeConsultas = useMemo(() => {
    const visibles = busqueda.trim()
      ? consultas.filter((consulta) =>
          `${consulta.nombre} ${consulta.descripcion} ${consulta.id}`
            .toLowerCase()
            .includes(busqueda.trim().toLowerCase())
        )
      : consultas;
    return agruparPorFamilia(visibles, familias);
  }, [consultas, familias, busqueda]);

  return (
    <div className="inquiries-page">
      <Toaster />

      <header className="inquiries-head">
        <div>
          <h2>Consultas del sistema</h2>
          <p>
            Consulta turnos, horas y ausencias por área dentro de un periodo.
            Todo es de solo lectura: Inquiries no modifica datos.
          </p>
        </div>
        <span className="inquiries-badge inquiries-badge--readonly">
          <FiEye /> Solo lectura
        </span>
      </header>

      {avisoCatalogo && <p className="inquiries-alert">{avisoCatalogo}</p>}

      <section className="inquiries-filters" aria-label="Periodo y áreas">
        <div className="inquiries-filters__row">
          <label className="inquiries-field">
            <span>
              <FiCalendar /> Periodo
            </span>
            <select value={preset} onChange={(evento) => cambiarPreset(evento.target.value)}>
              {PRESETS.map((opcion) => (
                <option key={opcion.id} value={opcion.id}>
                  {opcion.label}
                </option>
              ))}
            </select>
          </label>

          <label className="inquiries-field">
            <span>Desde</span>
            <input
              type="date"
              value={desde}
              max={hasta}
              onChange={(evento) => {
                setPreset("personalizado");
                setDesde(evento.target.value);
              }}
            />
          </label>

          <label className="inquiries-field">
            <span>Hasta</span>
            <input
              type="date"
              value={hasta}
              min={desde}
              onChange={(evento) => {
                setPreset("personalizado");
                setHasta(evento.target.value);
              }}
            />
          </label>

          <div className="inquiries-period-chip">
            <FiCalendar />
            {etiquetaPeriodo(desde, hasta)}
          </div>
        </div>

        <div className="inquiries-filters__areas">
          <span className="inquiries-filters__label">
            <FiFilter /> Áreas
          </span>
          <button
            type="button"
            className={`inquiries-chip ${areas.length === 0 ? "is-active" : ""}`}
            onClick={() => setAreas([])}
          >
            Todas
          </button>
          {grupos.map((grupo) => (
            <button
              key={grupo._id}
              type="button"
              className={`inquiries-chip ${
                areas.includes(String(grupo._id)) ? "is-active" : ""
              }`}
              onClick={() => alternarArea(String(grupo._id))}
              title={grupo.descripcion}
            >
              {grupo.nombre}
            </button>
          ))}
        </div>

        {errorRango && <p className="inquiries-alert inquiries-alert--error">{errorRango}</p>}
      </section>

      <div className="inquiries-searchbar">
        <FiSearch aria-hidden="true" />
        <input
          type="search"
          placeholder="Buscar consulta por nombre, área o código…"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
          aria-label="Buscar consulta"
        />
        <span>{gruposDeConsultas.reduce((total, grupo) => total + grupo.consultas.length, 0)} consultas</span>
      </div>

      {cargandoCatalogo ? (
        <div className="inquiries-loading inquiries-loading--inline">
          <span className="inquiries-spinner" aria-hidden="true" />
          <p>Cargando catálogo…</p>
        </div>
      ) : (
        gruposDeConsultas.map((familia) => (
          <section key={familia.id} className="inquiries-family">
            <header className="inquiries-family__head">
              <span
                className="inquiries-family__dot"
                style={{ backgroundColor: familia.color }}
                aria-hidden="true"
              />
              <h3>{familia.nombre}</h3>
              <span className="inquiries-family__count">{familia.consultas.length}</span>
            </header>

            <div className="inquiries-grid">
              {familia.consultas.map((consulta) => (
                <article
                  key={consulta.id}
                  className="inquiry-card"
                  style={{ "--family-color": familia.color }}
                >
                  <div className="inquiry-card__top">
                    <span className="inquiry-card__id">{consulta.id}</span>
                    <span className="inquiry-card__tipo">
                      {consulta.tipoPeriodo === "corte" ? "Corte" : "Rango"}
                    </span>
                  </div>
                  <h4>{consulta.nombre}</h4>
                  <p>{consulta.descripcion}</p>

                  {(consulta.filtros ?? [])
                    .filter((filtro) => filtro.tipo === "select")
                    .map((filtro) => (
                      <label key={filtro.key} className="inquiry-card__filter">
                        <span>{filtro.label ?? filtro.key}</span>
                        <select
                          value={filtros[consulta.id]?.[filtro.key] ?? ""}
                          onChange={(evento) =>
                            setFiltros((prev) => ({
                              ...prev,
                              [consulta.id]: {
                                ...(prev[consulta.id] ?? {}),
                                [filtro.key]: evento.target.value,
                              },
                            }))
                          }
                        >
                          <option value="">Todos</option>
                          {(filtro.opciones ?? []).map((opcion) => (
                            <option key={opcion} value={opcion}>
                              {opcion}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}

                  <button
                    type="button"
                    className="inquiries-btn inquiries-btn--primary inquiry-card__run"
                    onClick={() => ejecutar(consulta)}
                    disabled={Boolean(errorRango)}
                  >
                    Consultar
                  </button>
                </article>
              ))}
            </div>
          </section>
        ))
      )}

      {!cargandoCatalogo && gruposDeConsultas.length === 0 && (
        <div className="inquiries-empty">
          <h3>No hay consultas que coincidan</h3>
          <p>Limpia la búsqueda para ver el catálogo completo.</p>
        </div>
      )}

      {modal && (
        <InquiryRunModal
          consulta={modal.consulta}
          resultado={modal.resultado}
          cargando={modal.cargando}
          error={modal.error}
          areas={areasNombres}
          onClose={() => setModal(null)}
          onReintentar={() => ejecutar(modal.consulta)}
        />
      )}
    </div>
  );
}

export default function InquiriesPage() {
  return (
    <div className="mainContainer inquiries-main">
      <BaseOperations2
        titulo="Inquiries"
        content={
          <div className="inquiries-shell">
            <InquiriesContent />
          </div>
        }
      />
    </div>
  );
}
