import { api } from "./client";

/**
 * Rotaciones especiales de seguimiento: /special-rotations
 *
 * Son independientes de /rotations (rotación operativa). Aquí se guarda quién
 * cubrió cada fecha especial de una temporada para comparar años.
 */
export const specialRotationsApi = {
  getAll: (params, config) =>
    api
      .get("/special-rotations", { ...config, params: { ...config?.params, ...params } })
      .then((response) => response.data),

  getByGroup: (grupoId, config) =>
    api
      .get(`/special-rotations/group/${grupoId}`, config)
      .then((response) => response.data),

  getYears: (grupoId, config) =>
    api
      .get("/special-rotations/years", {
        ...config,
        params: { ...config?.params, grupoId },
      })
      .then((response) => response.data),

  /** Asignaciones planas de todas las áreas, para validar misma fecha. */
  getAsignaciones: (params, config) =>
    api
      .get("/special-rotations/asignaciones", {
        ...config,
        params: { ...config?.params, ...params },
      })
      .then((response) => response.data),

  getById: (id, config) =>
    api
      .get(`/special-rotations/${id}`, config)
      .then((response) => response.data),

  create: (payload, config) =>
    api
      .post("/special-rotations", payload, config)
      .then((response) => response.data),

  update: (id, payload, config) =>
    api
      .put(`/special-rotations/${id}`, payload, config)
      .then((response) => response.data),

  remove: (id, config) =>
    api
      .delete(`/special-rotations/${id}`, config)
      .then((response) => response.data),
};
