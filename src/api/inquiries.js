import { api } from "./client";

/**
 * Servicio de Inquiries.
 *
 * Solo lectura: catálogo, ejecución de consultas del catálogo y consulta
 * personalizada MongoDB (exclusiva del Administrador).
 */
export const inquiriesApi = {
  getCatalog: (config) =>
    api.get("/inquiries/catalog", config).then((response) => response.data),

  run: (id, payload, config) =>
    api
      .post(`/inquiries/${id}/run`, payload, config)
      .then((response) => response.data),

  getCustomMeta: (config) =>
    api.get("/inquiries/custom/meta", config).then((response) => response.data),

  runCustom: (payload, config) =>
    api
      .post("/inquiries/custom", payload, config)
      .then((response) => response.data),

  getCustomHistory: (config) =>
    api
      .get("/inquiries/custom/history", config)
      .then((response) => response.data),
};
