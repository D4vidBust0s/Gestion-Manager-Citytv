import test from "node:test";
import assert from "node:assert/strict";

import {
  PRESETS,
  diasDelRango,
  etiquetaPeriodo,
  isoDia,
  periodoEvaluacion,
  rangoDePreset,
  validarRango,
} from "./inquiryPeriods.js";

const referencia = new Date(2026, 11, 6); // 6 de diciembre de 2026

test("los presets no se repiten y cubren rango personalizado", () => {
  const ids = PRESETS.map((preset) => preset.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("personalizado"));
  assert.ok(ids.includes("evaluacion"));
});

test("hoy y ayer devuelven un solo día", () => {
  assert.deepEqual(rangoDePreset("hoy", { hoy: referencia }), {
    desde: "2026-12-06",
    hasta: "2026-12-06",
  });
  assert.deepEqual(rangoDePreset("ayer", { hoy: referencia }), {
    desde: "2026-12-05",
    hasta: "2026-12-05",
  });
});

test("la semana empieza en lunes", () => {
  const rango = rangoDePreset("semana", { hoy: referencia });
  assert.equal(rango.desde, "2026-11-30");
  assert.equal(rango.hasta, "2026-12-06");
});

test("semana pasada conserva el mismo largo", () => {
  const rango = rangoDePreset("semana-pasada", { hoy: referencia });
  assert.equal(rango.desde, "2026-11-23");
  assert.equal(rango.hasta, "2026-11-29");
});

test("mes pasado cruza correctamente el cambio de año", () => {
  const enero = new Date(2027, 0, 15);
  const rango = rangoDePreset("mes-pasado", { hoy: enero });
  assert.equal(rango.desde, "2026-12-01");
  assert.equal(rango.hasta, "2026-12-31");
});

test("el periodo de evaluación usa DiaPeriod y Dia de rules", () => {
  const reglas = [{ DiaPeriod: "2026-11-16T05:00:00.000Z", Dia: "27" }];
  const rango = periodoEvaluacion(reglas);
  assert.equal(rango.desde, "2026-11-16");
  assert.equal(rango.hasta, "2026-12-13");
});

test("validarRango rechaza vacío, invertido y mayores a 366 días", () => {
  assert.match(validarRango("", ""), /obligatorio|Selecciona/);
  assert.match(validarRango("2026-12-10", "2026-12-01"), /mayor/);
  assert.match(validarRango("2025-01-01", "2026-12-31"), /366/);
  assert.equal(validarRango("2026-12-01", "2026-12-31"), null);
});

test("diasDelRango es inclusivo", () => {
  assert.equal(diasDelRango("2026-12-01", "2026-12-01"), 1);
  assert.equal(diasDelRango("2026-12-01", "2026-12-31"), 31);
});

test("isoDia no se corre por zona horaria", () => {
  assert.equal(isoDia(new Date(2026, 11, 6, 23, 30)), "2026-12-06");
  assert.match(etiquetaPeriodo("2026-12-01", "2026-12-06"), /01\/12\/2026/);
});
