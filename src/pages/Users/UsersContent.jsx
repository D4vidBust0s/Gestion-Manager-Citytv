/* ESTILOS */
import "./UsersContent.css";

/* DEPENDENCIAS */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "react-hot-toast";
import Swal from "sweetalert2";

/* SERVICIOS */
import { usersApi } from "../../api/users";

/* CONFIGURACIÓN */
import {
  ROLES_SISTEMA,
  canonicalizarRol,
  esAdministrador,
  esRolAdministrador,
  etiquetaRol,
  normalizarRol,
} from "../../config/roles";

/* UTILIDADES */
import { getCurrentUser } from "../../utils/currentUser";

const FORMULARIO_INICIAL = {
  nombres: "",
  apellidos: "",
  usuario: "",
  rol: "Ingeniero",
  password: "",
  currentPassword: "",
  activo: true,
};

const idDe = (usuario) => String(usuario?._id ?? usuario?.id ?? "");

const nombreCompleto = (usuario) =>
  [usuario?.nombres, usuario?.apellidos].filter(Boolean).join(" ").trim();

const claseRol = (rol) =>
  (canonicalizarRol(rol) ?? "otro").toLowerCase();

export default function UsersContent() {
  const usuarioActual = getCurrentUser();
  const puedeGestionar = esAdministrador(usuarioActual);
  const miId = idDe(usuarioActual);

  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [seleccionadoId, setSeleccionadoId] = useState(null);
  const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);

  const editando = Boolean(seleccionadoId);

  const cargarUsuarios = useCallback(async () => {
    if (!puedeGestionar) {
      setCargando(false);
      return;
    }

    setCargando(true);
    try {
      const data = await usersApi.list();
      setUsuarios(Array.isArray(data) ? data : []);
      setErrorCarga("");
    } catch (error) {
      console.error("Error al cargar usuarios:", error);
      setErrorCarga(
        error.message || "No fue posible cargar la lista de usuarios"
      );
    } finally {
      setCargando(false);
    }
  }, [puedeGestionar]);

  useEffect(() => {
    cargarUsuarios();
  }, [cargarUsuarios]);

  const usuarioSeleccionado = useMemo(
    () =>
      usuarios.find((usuario) => idDe(usuario) === String(seleccionadoId)) ??
      null,
    [usuarios, seleccionadoId]
  );

  const esPropio = Boolean(
    miId && seleccionadoId && String(seleccionadoId) === miId
  );

  const otrosAdministradoresActivos = useMemo(
    () =>
      usuarios.filter(
        (usuario) =>
          idDe(usuario) !== String(seleccionadoId) &&
          esRolAdministrador(usuario.rol) &&
          usuario.activo
      ).length,
    [usuarios, seleccionadoId]
  );

  const esUnicoAdminActivo = Boolean(
    usuarioSeleccionado &&
      esRolAdministrador(usuarioSeleccionado.rol) &&
      usuarioSeleccionado.activo &&
      otrosAdministradoresActivos === 0
  );

  const bloquearRolEstado = esPropio || (editando && esUnicoAdminActivo);

  const usuariosFiltrados = useMemo(() => {
    const termino = normalizarRol(busqueda);
    if (!termino) return usuarios;

    return usuarios.filter((usuario) => {
      const texto = normalizarRol(
        [
          usuario.nombres,
          usuario.apellidos,
          usuario.usuario,
          usuario.rol,
        ]
          .filter(Boolean)
          .join(" ")
      );
      return texto.includes(termino);
    });
  }, [usuarios, busqueda]);

  const rolActualEsCanonico = ROLES_SISTEMA.some(
    (opcion) => opcion.value === formulario.rol
  );

  const actualizarCampo = (campo, valor) =>
    setFormulario((prev) => ({ ...prev, [campo]: valor }));

  const limpiarFormulario = () => {
    setSeleccionadoId(null);
    setFormulario(FORMULARIO_INICIAL);
  };

  const seleccionarUsuario = (usuario) => {
    setSeleccionadoId(idDe(usuario));
    setFormulario({
      nombres: usuario.nombres ?? "",
      apellidos: usuario.apellidos ?? "",
      usuario: usuario.usuario ?? "",
      rol: canonicalizarRol(usuario.rol) ?? usuario.rol ?? "Ingeniero",
      password: "",
      currentPassword: "",
      activo: Boolean(usuario.activo),
    });
  };

  const validar = () => {
    if (!formulario.nombres.trim()) {
      toast.error("Los nombres son obligatorios");
      return false;
    }
    if (!formulario.apellidos.trim()) {
      toast.error("Los apellidos son obligatorios");
      return false;
    }
    if (!formulario.usuario.trim()) {
      toast.error("El usuario es obligatorio");
      return false;
    }
    if (!/^\S{3,}$/.test(formulario.usuario.trim())) {
      toast.error(
        "El usuario debe tener al menos 3 caracteres y no contener espacios"
      );
      return false;
    }
    if (!canonicalizarRol(formulario.rol)) {
      toast.error(
        "Selecciona un rol válido: Administrador, Ingeniero, Almacenista o Producción"
      );
      return false;
    }
    if (!editando && !formulario.password.trim()) {
      toast.error("La contraseña es obligatoria para crear un usuario");
      return false;
    }
    if (editando && esPropio && formulario.password.trim()) {
      if (!formulario.currentPassword.trim()) {
        toast.error(
          "Escribe tu contraseña actual para cambiar la contraseña"
        );
        return false;
      }
    }
    return true;
  };

  const guardar = async (event) => {
    event?.preventDefault();
    if (!puedeGestionar || guardando) return;
    if (!validar()) return;

    setGuardando(true);
    try {
      const payload = {
        nombres: formulario.nombres.trim(),
        apellidos: formulario.apellidos.trim(),
        rol: canonicalizarRol(formulario.rol),
        activo: Boolean(formulario.activo),
      };

      if (editando) {
        if (formulario.password.trim()) {
          payload.newPassword = formulario.password;
          if (esPropio) {
            payload.currentPassword = formulario.currentPassword;
          }
        }

        await usersApi.update(seleccionadoId, payload);
        toast.success("Usuario actualizado correctamente");
      } else {
        payload.usuario = formulario.usuario.trim();
        payload.password = formulario.password;
        await usersApi.create(payload);
        toast.success("Usuario creado correctamente");
      }

      await cargarUsuarios();
      limpiarFormulario();
    } catch (error) {
      console.error("Error al guardar usuario:", error);
      toast.error(error.message || "No fue posible guardar el usuario");
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!puedeGestionar || guardando || !usuarioSeleccionado) return;

    if (esPropio) {
      toast.error("No puedes eliminar tu propia cuenta");
      return;
    }

    if (esUnicoAdminActivo) {
      toast.error(
        "No puedes eliminar al último administrador activo del sistema"
      );
      return;
    }

    const confirmacion = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar usuario?",
      text: `Se eliminará la cuenta de ${nombreCompleto(
        usuarioSeleccionado
      )} (@${usuarioSeleccionado.usuario}).`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#EB464B",
      cancelButtonColor: "#00094B",
      reverseButtons: true,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    if (!confirmacion.isConfirmed) return;

    setGuardando(true);
    try {
      await usersApi.remove(seleccionadoId);
      toast.success("Usuario eliminado correctamente");
      await cargarUsuarios();
      limpiarFormulario();
    } catch (error) {
      console.error("Error al eliminar usuario:", error);
      toast.error(error.message || "No fue posible eliminar el usuario");
    } finally {
      setGuardando(false);
    }
  };

  if (!puedeGestionar) {
    return (
      <div className="usersRestringido">
        <h3>Acceso restringido</h3>
        <p>
          Solo un administrador puede gestionar las cuentas del sistema. Si
          necesitas un cambio, solicítalo a un administrador.
        </p>
      </div>
    );
  }

  return (
    <>
      <Toaster />

      <div className="contenUsers">
        <section className="usersPanel usersPanel--form">
          <div className="usersPanelHeader">
            <div>
              <h3>{editando ? "Editar usuario" : "Nuevo usuario"}</h3>
              <p>
                {editando
                  ? "Modifica los datos de la cuenta seleccionada."
                  : "Registra una cuenta nueva en el sistema."}
              </p>
            </div>
          </div>

          <form className="usersForm" onSubmit={guardar}>
            <div className="usersGrid">
              <label className="usersField">
                <span>Nombres</span>
                <input
                  type="text"
                  value={formulario.nombres}
                  onChange={(event) =>
                    actualizarCampo("nombres", event.target.value)
                  }
                  placeholder="Nombres"
                  disabled={guardando}
                />
              </label>

              <label className="usersField">
                <span>Apellidos</span>
                <input
                  type="text"
                  value={formulario.apellidos}
                  onChange={(event) =>
                    actualizarCampo("apellidos", event.target.value)
                  }
                  placeholder="Apellidos"
                  disabled={guardando}
                />
              </label>

              <label className="usersField">
                <span>Usuario</span>
                <input
                  type="text"
                  value={formulario.usuario}
                  onChange={(event) =>
                    actualizarCampo("usuario", event.target.value)
                  }
                  placeholder="usuario"
                  disabled={guardando || editando}
                  title={
                    editando
                      ? "El usuario de acceso no se modifica desde esta pantalla"
                      : undefined
                  }
                />
              </label>

              <label className="usersField">
                <span>Rol</span>
                <select
                  value={formulario.rol}
                  onChange={(event) =>
                    actualizarCampo("rol", event.target.value)
                  }
                  disabled={guardando || bloquearRolEstado}
                  title={
                    bloquearRolEstado
                      ? "No puedes cambiar el rol de esta cuenta"
                      : undefined
                  }
                >
                  {!rolActualEsCanonico && formulario.rol ? (
                    <option value={formulario.rol}>
                      {etiquetaRol(formulario.rol)} (heredado)
                    </option>
                  ) : null}
                  {ROLES_SISTEMA.map((opcion) => (
                    <option key={opcion.value} value={opcion.value}>
                      {opcion.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="usersGrid">
              <label className="usersField">
                <span>
                  {editando ? "Nueva contraseña" : "Contraseña"}
                  {editando ? (
                    <small>Opcional; déjala en blanco para mantenerla</small>
                  ) : null}
                </span>
                <input
                  type="password"
                  value={formulario.password}
                  onChange={(event) =>
                    actualizarCampo("password", event.target.value)
                  }
                  placeholder={
                    editando ? "Dejar en blanco para mantener" : "Contraseña"
                  }
                  disabled={guardando}
                  autoComplete="new-password"
                />
              </label>

              {editando && esPropio ? (
                <label className="usersField">
                  <span>
                    Contraseña actual
                    <small>Requerida solo si cambias la contraseña</small>
                  </span>
                  <input
                    type="password"
                    value={formulario.currentPassword}
                    onChange={(event) =>
                      actualizarCampo("currentPassword", event.target.value)
                    }
                    placeholder="Contraseña actual"
                    disabled={guardando}
                    autoComplete="current-password"
                  />
                </label>
              ) : null}
            </div>

            <label className="usersCheck">
              <input
                type="checkbox"
                checked={formulario.activo}
                onChange={(event) =>
                  actualizarCampo("activo", event.target.checked)
                }
                disabled={guardando || bloquearRolEstado}
              />
              <span>Usuario activo</span>
            </label>

            {editando && (esPropio || esUnicoAdminActivo) ? (
              <p className="usersHint">
                {esPropio
                  ? "Tu propia cuenta no se puede desactivar ni eliminar desde aquí; el rol se conserva para no perder el acceso administrativo."
                  : "Esta es la única cuenta administradora activa: no se puede desactivar ni degradar."}
              </p>
            ) : null}

            <div className="usersActions">
              <button
                type="submit"
                className="usersButton usersButton--primary"
                disabled={guardando}
              >
                {guardando
                  ? "Guardando..."
                  : editando
                  ? "Guardar cambios"
                  : "Crear usuario"}
              </button>

              <button
                type="button"
                className="usersButton usersButton--secondary"
                onClick={limpiarFormulario}
                disabled={guardando}
              >
                Limpiar
              </button>

              {editando ? (
                <button
                  type="button"
                  className="usersButton usersButton--danger"
                  onClick={eliminar}
                  disabled={guardando || esPropio || esUnicoAdminActivo}
                  title={
                    esPropio
                      ? "No puedes eliminar tu propia cuenta"
                      : esUnicoAdminActivo
                      ? "No puedes eliminar al último administrador activo"
                      : "Eliminar usuario"
                  }
                >
                  Eliminar
                </button>
              ) : null}
            </div>
          </form>
        </section>

        <section className="usersPanel usersPanel--list">
          <div className="usersListHeader">
            <div>
              <h3>Usuarios del sistema</h3>
              <p>
                {usuarios.length} cuenta{usuarios.length === 1 ? "" : "s"}{" "}
                registrada{usuarios.length === 1 ? "" : "s"}
              </p>
            </div>
            <button
              type="button"
              className="usersButton usersButton--primary usersButton--compact"
              onClick={limpiarFormulario}
              disabled={guardando}
            >
              Nuevo
            </button>
          </div>

          <input
            type="search"
            className="usersSearch"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar por nombre, usuario o rol..."
            disabled={cargando}
          />

          {cargando ? (
            <p className="usersEmpty">Cargando usuarios...</p>
          ) : errorCarga ? (
            <div className="usersEmpty usersEmpty--error">
              <p>{errorCarga}</p>
              <button
                type="button"
                className="usersButton usersButton--secondary"
                onClick={cargarUsuarios}
              >
                Reintentar
              </button>
            </div>
          ) : usuariosFiltrados.length === 0 ? (
            <p className="usersEmpty">
              {usuarios.length === 0
                ? "No hay usuarios registrados."
                : "Ningún usuario coincide con la búsqueda."}
            </p>
          ) : (
            <ul className="usersList">
              {usuariosFiltrados.map((usuario) => {
                const usuarioId = idDe(usuario);
                const activo = Boolean(usuario.activo);
                const esCuentaActual = usuarioId === miId;

                return (
                  <li key={usuarioId}>
                    <button
                      type="button"
                      className={`usersItem ${
                        String(seleccionadoId) === usuarioId ? "active" : ""
                      }`}
                      onClick={() => seleccionarUsuario(usuario)}
                      disabled={guardando}
                    >
                      <span className="usersItemName">
                        {nombreCompleto(usuario) || "(sin nombre)"}
                        {esCuentaActual ? (
                          <span className="usersSelfTag">(tú)</span>
                        ) : null}
                      </span>

                      <span className="usersItemMeta">
                        <span className="usersUsername">
                          @{usuario.usuario}
                        </span>
                        <span
                          className={`usersRole usersRole--${claseRol(
                            usuario.rol
                          )}`}
                        >
                          {etiquetaRol(usuario.rol)}
                        </span>
                        {!activo ? (
                          <span className="usersInactive">Inactivo</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
