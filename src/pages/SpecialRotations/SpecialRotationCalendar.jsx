import { useMemo, useState } from "react";
import PropTypes from "prop-types";

import {
  claveDiaCalendario,
  claveEvento,
  colorPorTrabajador,
  construirMatrizMes,
  eventosPorDia,
  parseFecha,
} from "../../utils/specialRotations";
import "./SpecialRotationCalendar.css";

const DIAS_SEMANA = ["L", "M", "X", "J", "V", "S", "D"];
const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const PALETA_FALLBACK = [
  "#EB464B",
  "#00094B",
  "#7ED957",
  "#701CF5",
  "#D97706",
  "#0E7490",
];

const hashColor = (valor) => {
  const texto = String(valor ?? "");
  let hash = 0;
  for (let i = 0; i < texto.length; i += 1) {
    hash = (hash * 31 + texto.charCodeAt(i)) >>> 0;
  }
  return PALETA_FALLBACK[hash % PALETA_FALLBACK.length];
};

const nombreDe = (persona) =>
  `${persona?.nombres ?? persona?.Nombres ?? ""} ${
    persona?.apellidos ?? persona?.Apellidos ?? ""
  }`.trim() ||
  String(persona?.nombre ?? persona?.trabajadorNombre ?? "").trim();

const idDe = (evento) =>
  String(
    evento?.trabajadorId?._id ??
      evento?.trabajadorId ??
      evento?.trabajador?._id ??
      ""
  );

const iniciales = (nombre) => {
  const partes = String(nombre ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
};

const normalizarPeriodo = (indiceGlobal) => {
  const indice = Number.isFinite(Number(indiceGlobal))
    ? Number(indiceGlobal)
    : 11;
  const desplazamiento = Math.floor(indice / 12);
  const mes = ((indice % 12) + 12) % 12;
  return { desplazamiento, mes };
};

export default function SpecialRotationCalendar({
  anio,
  eventos = [],
  trabajadores = [],
  modo = "editor",
  vista = "mes",
  mesActivo = 11,
  onMesChange,
  onVistaChange,
  onDiaClick,
  onEventoClick,
  eventoSeleccionado = null,
  soloLectura = false,
  titulo = "",
  className = "",
}) {
  const [mesInterno, setMesInterno] = useState(() => Number(mesActivo) || 11);
  const indiceMes = Number.isFinite(Number(mesActivo))
    ? Number(mesActivo)
    : mesInterno;

  const cambiarMes = (siguiente) => {
    if (onMesChange) onMesChange(siguiente);
    else setMesInterno(siguiente);
  };

  const cambiarVista = (siguiente) => {
    if (onVistaChange) onVistaChange(siguiente);
  };

  const { desplazamiento, mes } = normalizarPeriodo(indiceMes);
  const anioMostrado = Number(anio) + desplazamiento;
  const colores = useMemo(
    () => colorPorTrabajador(trabajadores),
    [trabajadores]
  );
  const mapaEventos = useMemo(() => eventosPorDia(eventos), [eventos]);

  const colorDeEvento = (evento) => {
    const trabajadorId = idDe(evento);
    if (!trabajadorId) return "#9CA3AF";
    return (
      colores[trabajadorId] ||
      hashColor(trabajadorId + String(evento?.trabajadorNombre ?? ""))
    );
  };

  const nombreDeEvento = (evento) =>
    String(evento?.trabajadorNombre ?? "").trim() ||
    nombreDe(
      trabajadores.find((persona) => String(persona?._id ?? "") === idDe(evento))
    ) ||
    "Sin asignar";

  const textoEvento = (evento) => {
    const partes = [
      evento?.etiqueta || "Evento",
      nombreDeEvento(evento),
      claveDiaCalendario(evento?.fecha),
    ];
    if (evento?.notas) partes.push(evento.notas);
    return partes.filter(Boolean).join(" · ");
  };

  const estaSeleccionado = (evento) => {
    if (!eventoSeleccionado) return false;
    if (evento === eventoSeleccionado) return true;

    return (
      claveDiaCalendario(evento?.fecha) ===
        claveDiaCalendario(eventoSeleccionado?.fecha) &&
      claveEvento(evento) === claveEvento(eventoSeleccionado)
    );
  };

  const manejarDia = (fecha, eventosDia) => {
    if (soloLectura) return;
    if (typeof onDiaClick === "function") onDiaClick(fecha, eventosDia);
  };

  const manejarEvento = (evento, event) => {
    if (event) event.stopPropagation();
    if (typeof onEventoClick === "function") onEventoClick(evento);
  };

  const renderEventosCelda = (eventosDia, compacto = false) => {
    if (!eventosDia.length) return null;

    const visibles = eventosDia.slice(0, compacto ? 2 : 2);
    const restantes = eventosDia.length - visibles.length;

    return (
      <span className={`special-calendar__eventos ${compacto ? "is-compacto" : ""}`}>
        {visibles.map((evento, indice) => (
          <span
            key={`${claveEvento(evento)}-${indice}`}
            className={`special-calendar__evento ${
              estaSeleccionado(evento) ? "is-seleccionado" : ""
            }`}
            style={{ "--evento-color": colorDeEvento(evento) }}
            title={textoEvento(evento)}
            onClick={(event) => manejarEvento(evento, event)}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                manejarEvento(evento, event);
              }
            }}
          >
            <span className="special-calendar__evento-dot" aria-hidden="true" />
            {!compacto && (
              <span className="special-calendar__evento-texto">
                {iniciales(nombreDeEvento(evento))}
              </span>
            )}
          </span>
        ))}
        {restantes > 0 && (
          <span className="special-calendar__evento-mas">+{restantes}</span>
        )}
      </span>
    );
  };

  const renderDia = (celda, compacto = false, indiceGlobalMes = null) => {
    if (!celda) return null;

    const eventosDia = mapaEventos.get(celda.clave) ?? [];
    const tieneEventos = eventosDia.length > 0;
    const esHoy = claveDiaCalendario(new Date()) === celda.clave;
    const seleccionado = eventosDia.some(estaSeleccionado);

    const abrirDia = () => {
      if (compacto && indiceGlobalMes !== null) {
        cambiarMes(indiceGlobalMes);
        cambiarVista("mes");
      }
      manejarDia(celda.fecha, eventosDia);
    };

    return (
      <div
        key={celda.clave}
        className={`special-calendar__dia ${tieneEventos ? "tiene-evento" : ""} ${
          esHoy ? "es-hoy" : ""
        } ${seleccionado ? "is-seleccionado" : ""} ${
          compacto ? "is-compacto" : ""
        } ${soloLectura ? "is-solo-lectura" : ""}`}
        onClick={abrirDia}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            abrirDia();
          }
        }}
        role="button"
        tabIndex={soloLectura ? -1 : 0}
        title={
          tieneEventos
            ? eventosDia.map(textoEvento).join("\n")
            : celda.clave
        }
        aria-label={tieneEventos ? eventosDia.map(textoEvento).join(", ") : celda.clave}
      >
        <span className="special-calendar__numero">{celda.dia}</span>
        {renderEventosCelda(eventosDia, compacto)}
      </div>
    );
  };

  const renderMes = (anioMes, mesMes, compacto = false) => {
    const matriz = construirMatrizMes(anioMes, mesMes);
    const indiceGlobalMes = (anioMes - Number(anio)) * 12 + mesMes;

    return (
      <section
        key={`${anioMes}-${mesMes}`}
        className={`special-calendar__mes ${compacto ? "is-compacto" : ""}`}
      >
        <header className="special-calendar__mes-header">
          {!compacto && (
            <div className="special-calendar__mes-titulo">
              <strong>{MESES[mesMes]}</strong>
              <span>{anioMes}</span>
            </div>
          )}
          {compacto && (
            <button
              type="button"
              className="special-calendar__mes-link"
              onClick={() => {
                const destino = (anioMes - Number(anio)) * 12 + mesMes;
                cambiarMes(destino);
                cambiarVista("mes");
              }}
            >
              {MESES[mesMes]} {anioMes}
            </button>
          )}
        </header>

        <div className="special-calendar__semana-cabecera" aria-hidden="true">
          {DIAS_SEMANA.map((dia) => (
            <span key={dia}>{dia}</span>
          ))}
        </div>

        <div className="special-calendar__grid">
          {matriz.flatMap((semana, indiceSemana) =>
            semana.map((celda, indiceDia) =>
              celda ? (
                renderDia(celda, compacto, indiceGlobalMes)
              ) : (
                <span
                  key={`vacio-${indiceSemana}-${indiceDia}`}
                  className="special-calendar__dia is-vacio"
                />
              )
            )
          )}
        </div>
      </section>
    );
  };

  const mesesAnuales = useMemo(() => {
    const meses = Array.from({ length: 12 }, (_, indice) => ({
      anio: Number(anio),
      mes: indice,
    }));

    const hayEneroSiguiente = (Array.isArray(eventos) ? eventos : []).some(
      (evento) => {
        const fecha = parseFecha(evento?.fecha);
        return (
          fecha &&
          fecha.getFullYear() === Number(anio) + 1 &&
          fecha.getMonth() === 0
        );
      }
    );

    if (hayEneroSiguiente || indiceMes >= 12) {
      meses.push({ anio: Number(anio) + 1, mes: 0 });
    }

    return meses;
  }, [anio, eventos, indiceMes]);

  const leyenda = (() => {
    const vistos = new Set();
    const elementos = [];

    for (const persona of Array.isArray(trabajadores) ? trabajadores : []) {
      const id = String(persona?._id ?? persona?.id ?? "");
      if (!id || vistos.has(id)) continue;
      vistos.add(id);
      elementos.push({
        id,
        nombre: nombreDe(persona) || "Sin nombre",
        color: colores[id] || hashColor(id),
      });
    }

    for (const evento of Array.isArray(eventos) ? eventos : []) {
      const id = idDe(evento);
      if (!id || vistos.has(id)) continue;
      vistos.add(id);
      elementos.push({
        id,
        nombre: nombreDeEvento(evento),
        color: colorDeEvento(evento),
      });
    }

    return elementos;
  })();

  return (
    <div
      className={`special-calendar special-calendar--${modo} ${
        vista === "año" ? "special-calendar--anual" : ""
      } ${className}`}
    >
      <header className="special-calendar__cabecera">
        <div className="special-calendar__identidad">
          <span className="special-calendar__etiqueta">
            {titulo || (modo === "comparacion" ? "Calendario comparado" : "Calendario")}
          </span>
          {vista === "mes" && (
            <strong className="special-calendar__titulo">
              {MESES[mes]} {anioMostrado}
            </strong>
          )}
          {vista === "año" && (
            <strong className="special-calendar__titulo">
              Año {Number(anio)}
            </strong>
          )}
        </div>

        <div className="special-calendar__acciones">
          {vista === "mes" && (
            <>
              <button
                type="button"
                className="special-calendar__nav"
                onClick={() => cambiarMes(indiceMes - 1)}
                aria-label="Mes anterior"
                title="Mes anterior"
              >
                ‹
              </button>
              <button
                type="button"
                className="special-calendar__hoy"
                onClick={() => {
                  const hoy = new Date();
                  cambiarMes(
                    (hoy.getFullYear() - Number(anio)) * 12 + hoy.getMonth()
                  );
                }}
              >
                Hoy
              </button>
              <button
                type="button"
                className="special-calendar__nav"
                onClick={() => cambiarMes(indiceMes + 1)}
                aria-label="Mes siguiente"
                title="Mes siguiente"
              >
                ›
              </button>
            </>
          )}

          {typeof onVistaChange === "function" && (
            <div className="special-calendar__vistas" role="group" aria-label="Vista del calendario">
              <button
                type="button"
                className={vista === "mes" ? "is-activa" : ""}
                onClick={() => cambiarVista("mes")}
              >
                Mes
              </button>
              <button
                type="button"
                className={vista === "año" ? "is-activa" : ""}
                onClick={() => cambiarVista("año")}
              >
                Año
              </button>
            </div>
          )}
        </div>
      </header>

      {vista === "mes" ? (
        <div className="special-calendar__cuerpo">
          {renderMes(anioMostrado, mes, false)}
        </div>
      ) : (
        <div className="special-calendar__cuerpo special-calendar__cuerpo--anual">
          {mesesAnuales.map((item) => renderMes(item.anio, item.mes, true))}
        </div>
      )}

      {leyenda.length > 0 && (
        <footer className="special-calendar__leyenda">
          {leyenda.map((persona) => (
            <span key={persona.id} className="special-calendar__leyenda-item">
              <span
                className="special-calendar__leyenda-color"
                style={{ background: persona.color }}
              />
              {persona.nombre}
            </span>
          ))}
          <span className="special-calendar__leyenda-item">
            <span className="special-calendar__leyenda-color is-sin-asignar" />
            Sin asignar
          </span>
        </footer>
      )}
    </div>
  );
}

SpecialRotationCalendar.propTypes = {
  anio: PropTypes.number.isRequired,
  eventos: PropTypes.array,
  trabajadores: PropTypes.array,
  modo: PropTypes.oneOf(["editor", "comparacion"]),
  vista: PropTypes.oneOf(["mes", "año"]),
  mesActivo: PropTypes.number,
  onMesChange: PropTypes.func,
  onVistaChange: PropTypes.func,
  onDiaClick: PropTypes.func,
  onEventoClick: PropTypes.func,
  eventoSeleccionado: PropTypes.object,
  soloLectura: PropTypes.bool,
  titulo: PropTypes.string,
  className: PropTypes.string,
};
