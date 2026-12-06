import assert from "node:assert/strict";
import test from "node:test";

import { estadoDiaPrograma, mensajeDiaPrograma } from "./programDays.js";

// 12 de diciembre de 2026 = sábado; 13 = domingo; 14 = lunes.
const SABADO = new Date(2026, 11, 12);
const DOMINGO = new Date(2026, 11, 13);
const LUNES = new Date(2026, 11, 14);

const programa = (dias = {}) => ({
  nombre: "Programa de prueba",
  lunes: false,
  Martes: false,
  Miercoles: false,
  Jueves: false,
  Viernes: false,
  Sabado: false,
  Domingo: false,
  ...dias,
});

test("un programa de fin de semana está activo sábado y domingo", () => {
  const pgm = programa({ Sabado: true, Domingo: true });

  assert.equal(estadoDiaPrograma(pgm, SABADO).activo, true);
  assert.equal(estadoDiaPrograma(pgm, DOMINGO).activo, true);
  assert.equal(estadoDiaPrograma(pgm, LUNES).activo, false);
});

test("un programa de entre semana no está activo el fin de semana", () => {
  const pgm = programa({ lunes: true, martes: true, miercoles: true });

  assert.equal(estadoDiaPrograma(pgm, SABADO).activo, false);
  assert.equal(estadoDiaPrograma(pgm, DOMINGO).activo, false);
  assert.equal(estadoDiaPrograma(pgm, LUNES).activo, true);
});

test("tolera los dos casing de sábado y domingo", () => {
  const minusculas = programa({ sabado: true });
  const mayusculas = programa({ Sabado: true, domingo: true });

  assert.equal(estadoDiaPrograma(minusculas, SABADO).activo, true);
  assert.equal(estadoDiaPrograma(mayusculas, DOMINGO).activo, true);
});

test("un programa sin días configurados no restringe la fecha", () => {
  const pgm = programa();

  assert.equal(estadoDiaPrograma(pgm, SABADO).activo, true);
  assert.equal(estadoDiaPrograma(pgm, DOMINGO).activo, true);
});

test("mensajeDiaPrograma explica el caso de fin de semana", () => {
  const pgm = programa({
    lunes: true,
    martes: true,
    miercoles: true,
    jueves: true,
    viernes: true,
  });

  assert.match(mensajeDiaPrograma(pgm, SABADO), /entre semana/);
});
