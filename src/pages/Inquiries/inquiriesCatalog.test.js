import test from "node:test";
import assert from "node:assert/strict";

import {
  CONSULTAS_FALLBACK,
  enriquecerConsultas,
} from "./inquiriesCatalog.js";
import { contextoDeConsulta } from "../../utils/inquiryContext.js";

test("todas las consultas del catálogo tienen ficha de contexto", () => {
  assert.ok(CONSULTAS_FALLBACK.length >= 12);

  CONSULTAS_FALLBACK.forEach((consulta) => {
    assert.ok(consulta.id, "La consulta debe tener id");
    assert.ok(
      typeof consulta.detalle === "string" && consulta.detalle.length > 40,
      `${consulta.id} debe tener un detalle útil`
    );
    assert.ok(
      Array.isArray(consulta.comoLeer) && consulta.comoLeer.length >= 2,
      `${consulta.id} debe explicar cómo interpretarse`
    );
  });
});

test("los ids del catálogo no se repiten", () => {
  const ids = CONSULTAS_FALLBACK.map((consulta) => consulta.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("enriquecerConsultas conserva lo que llega de la API y agrega el contexto", () => {
  const api = [
    { id: "PRG-01", nombre: "Horas", familia: "programacion", columnas: [] },
    { id: "DESCONOCIDA", nombre: "Otra", familia: "generales" },
  ];

  const resultado = enriquecerConsultas(api);

  assert.equal(resultado[0].nombre, "Horas");
  assert.ok(resultado[0].detalle.includes("turnos"));
  assert.equal(resultado[0].columnas.length, 0);
  assert.equal(resultado[1].detalle, undefined);
});

test("contextoDeConsulta usa un texto genérico si falta la ficha", () => {
  const contexto = contextoDeConsulta({ id: "X" });
  assert.match(contexto.detalle, /solo lectura/i);
  assert.ok(contexto.comoLeer.length >= 2);
});
