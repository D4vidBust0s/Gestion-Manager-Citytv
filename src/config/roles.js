/**
 * Roles canónicos del sistema GM.
 *
 * Estos cuatro valores son los únicos que la pantalla System → Users ofrece y
 * los que la API acepta al crear o modificar una cuenta. El valor guardado de
 * producción se escribe sin tilde (`Produccion`) para no depender de la
 * codificación; la etiqueta visible sí la lleva.
 */

export const ROL_ADMINISTRADOR = "Administrador";

export const ROLES_SISTEMA = [
  { value: "Administrador", label: "Administrador" },
  { value: "Ingeniero", label: "Ingeniero" },
  { value: "Almacenista", label: "Almacenista" },
  { value: "Produccion", label: "Producción" },
];

export const VALORES_ROL = ROLES_SISTEMA.map((rol) => rol.value);

/** Mayúsculas/minúsculas y tildes no deben cambiar el significado del rol. */
export const normalizarRol = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/** Aliases heredados que se siguen reconociendo como administrador. */
const ALIAS_ADMINISTRADOR = new Set(["administrador", "admin", "superadmin"]);

export const esRolAdministrador = (rol) =>
  ALIAS_ADMINISTRADOR.has(normalizarRol(rol));

/** ¿El usuario autenticado puede administrar las cuentas del sistema? */
export const esAdministrador = (usuario) =>
  esRolAdministrador(usuario?.rol);

/** Devuelve el valor canónico del rol o null si no es uno de los cuatro. */
export const canonicalizarRol = (rol) => {
  const normalizado = normalizarRol(rol);
  return (
    ROLES_SISTEMA.find((opcion) => normalizarRol(opcion.value) === normalizado)
      ?.value ?? null
  );
};

export const esRolValido = (rol) => Boolean(canonicalizarRol(rol));

/** Etiqueta visible para un rol guardado, tolerando valores heredados. */
export const etiquetaRol = (rol) =>
  ROLES_SISTEMA.find(
    (opcion) => normalizarRol(opcion.value) === normalizarRol(rol)
  )?.label ?? String(rol ?? "");
