import assert from "node:assert/strict";
import test from "node:test";

import {
  esDiaFinDeSemana,
  etiquetaClaseDia,
  mensajeReplicaNoCompatible,
  mismaClaseDia,
  origenReplicaPorDefecto,
} from "./replicationDayType.js";

const fecha = (anio, mes, dia) => new Date(anio, mes - 1, dia);

const LUNES = fecha(2026, 12, 7);
const MARTES = fecha(2026, 12, 8);
const VIERNES = fecha(2026, 12, 11);
const SABADO = fecha(2026, 12, 12);
const DOMINGO = fecha(2026, 12, 13);

test("reconoce sábado y domingo como fin de semana", () => {
  assert.equal(esDiaFinDeSemana(LUNES), false);
  assert.equal(esDiaFinDeSemana(VIERNES), false);
  assert.equal(esDiaFinDeSemana(SABADO), true);
  assert.equal(esDiaFinDeSemana(DOMINGO), true);
  assert.equal(esDiaFinDeSemana(null), false);
});

test("solo compara días del mismo régimen", () => {
  assert.equal(mismaClaseDia(LUNES, MARTES), true);
  assert.equal(mismaClaseDia(SABADO, DOMINGO), true);
  assert.equal(mismaClaseDia(VIERNES, SABADO), false);
  assert.equal(mismaClaseDia(DOMINGO, LUNES), false);
});

test("etiqueta el régimen para los mensajes", () => {
  assert.equal(etiquetaClaseDia(LUNES), "entre semana");
  assert.equal(etiquetaClaseDia(DOMINGO), "fin de semana");
});

test("sugiere un origen anterior del mismo régimen", () => {
  //Lunes de semana: el domingo anterior no sirve, se usa el viernes.
  assert.equal(origenReplicaPorDefecto(LUNES).getTime(), fecha(2026, 12, 4).getTime());
  //Martes: el lunes anterior sí es de semana.
  assert.equal(origenReplicaPorDefecto(MARTES).getTime(), LUNES.getTime());
  //Sábado: el viernes anterior no sirve, se usa el sábado anterior.
  assert.equal(origenReplicaPorDefecto(SABADO).getTime(), fecha(2026, 12, 5).getTime());
  //Domingo: el sábado anterior sí es de fin de semana.
  assert.equal(origenReplicaPorDefecto(DOMINGO).getTime(), SABADO.getTime());
});

test("el mensaje explica la incompatibilidad", () => {
  assert.equal(
    mensajeReplicaNoCompatible(VIERNES, SABADO),
    "No puedes replicar de entre semana a fin de semana. La réplica debe ser de fin de semana a fin de semana."
  );
  assert.equal(
    mensajeReplicaNoCompatible(DOMINGO, LUNES),
    "No puedes replicar de fin de semana a entre semana. La réplica debe ser de entre semana a entre semana."
  );
});
