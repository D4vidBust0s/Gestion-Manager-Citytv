import PropTypes from "prop-types";

import { MARCA_AGUA } from "../../config/brand";
import "./Watermark.css";

/**
 * Marca de agua del desarrollador.
 *
 * - `app`: esquina inferior derecha del shell, fija y sin eventos.
 * - `login`: centrada al pie de la pantalla de inicio de sesión.
 *
 * No ocupa espacio en el flujo: posición absoluta/fija y `pointer-events: none`.
 */
export default function Watermark({ variante = "app" }) {
  return (
    <span
      className={`marca-agua marca-agua--${variante}`}
      aria-hidden="true"
      title={MARCA_AGUA}
    >
      {MARCA_AGUA}
    </span>
  );
}

Watermark.propTypes = {
  variante: PropTypes.oneOf(["app", "login"]),
};
