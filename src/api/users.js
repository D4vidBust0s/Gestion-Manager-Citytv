import { api } from "./client";

/**
 * Administración de cuentas: /auth
 * Las mutaciones viajan con la identidad de la sesión que inyecta client.js.
 */
export const usersApi = {
  /** Listado para System → Users (sin avatares Base64). */
  list: () =>
    api
      .get("/auth/users", { params: { sinImagen: 1 } })
      .then((response) => response.data),

  create: (payload) =>
    api.post("/auth/users", payload).then((response) => response.data),

  update: (id, payload) =>
    api
      .put(`/auth/user/${id}`, payload)
      .then((response) => response.data),

  remove: (id) =>
    api.delete(`/auth/user/${id}`).then((response) => response.data),
};
