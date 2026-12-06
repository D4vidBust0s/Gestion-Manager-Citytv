import { useMemo } from "react";
import PropTypes from "prop-types";

import { formatearValor } from "../../utils/export/dataset";

const textoPlano = (valor) => {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "object") return JSON.stringify(valor);
  return String(valor);
};

export default function InquiryResultsTable({
  columnas = [],
  filas = [],
  totales = {},
  busqueda = "",
}) {
  const visibles = useMemo(() => {
    const termino = String(busqueda ?? "").trim().toLowerCase();
    if (!termino) return filas;

    return filas.filter((fila) =>
      columnas.some((columna) =>
        textoPlano(fila?.[columna.key]).toLowerCase().includes(termino)
      )
    );
  }, [filas, columnas, busqueda]);

  const hayTotales = columnas.some((columna) => columna.total);

  if (filas.length === 0) {
    return (
      <div className="inquiries-empty">
        <span className="inquiries-empty__icon" aria-hidden="true">
          ⌕
        </span>
        <h3>No hay datos para este periodo</h3>
        <p>Ajusta el rango de fechas o las áreas y vuelve a consultar.</p>
      </div>
    );
  }

  return (
    <div className="inquiries-table-wrap">
      <table className="inquiries-table">
        <thead>
          <tr>
            {columnas.map((columna) => (
              <th
                key={columna.key}
                scope="col"
                className={`is-${columna.alinear ?? "izquierda"}`}
              >
                {columna.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibles.map((fila, indice) => (
            <tr key={`${indice}-${textoPlano(fila?.[columnas[0]?.key])}`}>
              {columnas.map((columna) => (
                <td
                  key={columna.key}
                  className={`is-${columna.alinear ?? "izquierda"}`}
                  title={textoPlano(fila?.[columna.key])}
                >
                  {columna.tipo === "estado" ? (
                    <span className={`inquiries-status is-${slugEstado(fila?.[columna.key])}`}>
                      {formatearValor(fila?.[columna.key], columna)}
                    </span>
                  ) : (
                    formatearValor(fila?.[columna.key], columna)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hayTotales && (
          <tfoot>
            <tr>
              {columnas.map((columna, indice) => (
                <td
                  key={columna.key}
                  className={`is-${columna.alinear ?? "izquierda"}`}
                >
                  {indice === 0
                    ? "Total"
                    : columna.total
                      ? formatearValor(totales?.[columna.key], columna)
                      : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>

      {visibles.length === 0 && filas.length > 0 && (
        <p className="inquiries-table__sin-coincidencias">
          Ningún resultado coincide con “{busqueda}”.
        </p>
      )}
    </div>
  );
}

const slugEstado = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-") || "neutro";

InquiryResultsTable.propTypes = {
  columnas: PropTypes.arrayOf(PropTypes.object),
  filas: PropTypes.arrayOf(PropTypes.object),
  totales: PropTypes.object,
  busqueda: PropTypes.string,
};
