import assert from "node:assert/strict";
import test from "node:test";

import { etiquetaProyeccion, proyectarRotacion } from "./rotationForecast.js";

const GRUPO = "grupo-1";

const esquema = (orden, nombre, extra = {}) => ({
  _id: `esquema-${orden}`,
  Grupo_ID: GRUPO,
  Tipo: "Entre Semana",
  Order: orden,
  Nombre: nombre,
  HoraInicio: "08:00:00",
  HoraFinal: "16:00:00",
  ...extra,
});

const esquemaFs = (orden, nombre, extra = {}) =>
  esquema(orden, nombre, { Tipo: "Fin de Semana", ...extra });

const registro = (extra = {}) => ({
  userId: "u1",
  groupId: GRUPO,
  schemaId: "esquema-1",
  SchemaName: "Mañana",
  actual: 1,
  dayKey: new Date(2026, 11, 7), // lunes 7 de diciembre de 2026
  totalGrupo: 2,
  ...extra,
});

const persona = { _id: "u1", grupoID: GRUPO };

const proyectar = (fecha, extra = {}) =>
  proyectarRotacion({
    persona,
    rotationsManager: [],
    rotationsManagerFs: [],
    rotations: [],
    fecha,
    grupoId: GRUPO,
    ...extra,
  });

test("entre semana usa rotationsManager y respeta el turno fijo", () => {
  const rotations = [esquema(1, "Mañana"), esquema(2, "Tarde")];
  const rotationsManager = [
    registro(),
    registro({ userId: "u2", actual: 2 }),
  ];

  const lunes = proyectar(new Date(2026, 11, 7), {
    rotations,
    rotationsManager,
  });

  assert.equal(lunes.estado, "ok");
  assert.equal(lunes.tipo, "es");
  assert.equal(lunes.nombreTurno, "Mañana");
  assert.equal(lunes.semanas, 0);

  const siguiente = proyectar(new Date(2026, 11, 14), {
    rotations,
    rotationsManager,
  });
  assert.equal(siguiente.nombreTurno, "Tarde");

  const fijo = proyectar(new Date(2026, 11, 21), {
    rotations,
    rotationsManager: [
      registro({ fijo: true }),
      registro({ userId: "u2", actual: 2 }),
    ],
  });
  assert.equal(fijo.nombreTurno, "Mañana");
  assert.equal(fijo.esFijo, true);
});

test("sábado y domingo usan rotationsManagerFs", () => {
  const rotations = [esquemaFs(1, "FS A"), esquemaFs(2, "FS B")];
  const rotationsManagerFs = [
    registro({
      userId: "u1",
      schemaId: "esquema-1",
      SchemaName: "FS A",
      groupId: GRUPO,
    }),
    registro({
      userId: "u2",
      schemaId: "esquema-2",
      SchemaName: "FS B",
      actual: 2,
      groupId: GRUPO,
    }),
  ];

  const sabado = proyectar(new Date(2026, 11, 12), {
    rotations,
    rotationsManagerFs,
  });
  assert.equal(sabado.estado, "ok");
  assert.equal(sabado.tipo, "fs");
  assert.equal(sabado.nombreTurno, "FS A");

  //La rotación histórica avanza con los domingos transcurridos.
  const domingo = proyectar(new Date(2026, 11, 13), {
    rotations,
    rotationsManagerFs,
  });
  assert.equal(domingo.nombreTurno, "FS B");

  const otroFinde = proyectar(new Date(2026, 11, 19), {
    rotations,
    rotationsManagerFs,
  });
  assert.equal(otroFinde.nombreTurno, "FS B");
});

test("el turno fijo no congela la rotación de fin de semana", () => {
  const rotations = [esquemaFs(1, "FS A"), esquemaFs(2, "FS B")];
  const rotationsManagerFs = [
    registro({ fijo: true }),
    registro({ userId: "u2", actual: 2 }),
  ];

  const siguienteFinde = proyectar(new Date(2026, 11, 19), {
    rotations,
    rotationsManagerFs,
  });

  assert.equal(siguienteFinde.nombreTurno, "FS B");
  assert.equal(siguienteFinde.esFijo, false);
});

test("un esquema de descanso devuelve estado descanso sin horas", () => {
  const rotations = [
    esquemaFs(1, "FS A"),
    esquemaFs(2, "Descanso", { Descanso: true }),
  ];

  const descanso = proyectar(new Date(2026, 11, 19), {
    rotations,
    rotationsManagerFs: [
      registro(),
      registro({ userId: "u2", actual: 2 }),
    ],
  });

  assert.equal(descanso.estado, "descanso");
  assert.equal(descanso.esDescanso, true);
  assert.equal(descanso.nombreTurno, "Descanso");
  assert.equal(descanso.horaInicio, null);
  assert.equal(descanso.horaFin, null);
});

test("un grupo con FS y una persona sin registro FS no cae a entre semana", () => {
  const rotations = [esquemaFs(1, "FS A")];
  const rotationsManagerFs = [
    registro({ userId: "otro", schemaId: "esquema-1" }),
  ];

  const resultado = proyectar(new Date(2026, 11, 12), {
    rotations,
    rotationsManagerFs,
    rotationsManager: [registro()],
  });

  assert.equal(resultado.estado, "sin-rotacion");
  assert.equal(resultado.tipo, "fs");
});

test("un descanso asignado no congela la rotación de fin de semana", () => {
  const rotations = [
    esquemaFs(1, "FS A"),
    esquemaFs(2, "FS B"),
    esquemaFs(3, "Descanso", { Descanso: true }),
  ];
  const rotationsManagerFs = [
    registro({ schemaId: "esquema-3", SchemaName: "Descanso", actual: 3 }),
    registro({ userId: "u2", actual: 1 }),
    registro({ userId: "u3", actual: 2 }),
  ];

  const primerFinde = proyectar(new Date(2026, 11, 12), {
    rotations,
    rotationsManagerFs,
  });
  assert.equal(primerFinde.estado, "descanso");

  //El siguiente fin de semana la rotación debe moverse, no repetir descanso.
  const siguienteFinde = proyectar(new Date(2026, 11, 19), {
    rotations,
    rotationsManagerFs,
  });
  assert.equal(siguienteFinde.estado, "ok");
  assert.equal(siguienteFinde.nombreTurno, "FS A");
});

test("un grupo sin configuración FS no reutiliza la rotación entre semana", () => {
  const rotations = [esquema(1, "Mañana"), esquema(2, "Tarde")];

  const resultado = proyectar(new Date(2026, 11, 12), {
    rotations,
    rotationsManager: [registro()],
  });

  assert.equal(resultado.estado, "sin-rotacion");
  assert.equal(resultado.tipo, "fs");
  assert.equal(resultado.nombreTurno, "");
});

test("un fin de semana sin esquema en su orden no usa un esquema entre semana", () => {
  const rotations = [esquema(9, "Solo semana")];
  const rotationsManagerFs = [registro()];

  const resultado = proyectar(new Date(2026, 11, 12), {
    rotations,
    rotationsManagerFs,
  });

  assert.equal(resultado.estado, "sin-rotacion");
});

test("una fecha anterior al dayKey devuelve antes", () => {
  const resultado = proyectar(new Date(2026, 11, 1), {
    rotations: [esquema(1, "Mañana")],
    rotationsManager: [registro()],
  });

  assert.equal(resultado.estado, "antes");
  assert.equal(resultado.semanas, 0);
});

test("etiquetaProyeccion nunca devuelve undefined", () => {
  assert.equal(etiquetaProyeccion(null), "Sin rotación");
  assert.equal(etiquetaProyeccion({ estado: "sin-rotacion" }), "Sin rotación");
  assert.equal(
    etiquetaProyeccion({ estado: "sin-rotacion", tipo: "fs" }),
    "No se ha definido rotación de Fin de semana"
  );
  assert.equal(
    etiquetaProyeccion({ estado: "antes" }),
    "Respuesta desde antes"
  );
  assert.equal(
    etiquetaProyeccion({ estado: "descanso", esDescanso: true }),
    "Descanso"
  );
  assert.equal(etiquetaProyeccion({ estado: "ok", nombreTurno: "Mañana" }), "Mañana");
  assert.equal(etiquetaProyeccion({ estado: "ok", nombreTurno: undefined }), "Sin rotación");
});
