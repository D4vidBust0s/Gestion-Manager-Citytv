import assert from "node:assert/strict";
import test from "node:test";

import {
  agruparNombresRotacion,
  buscarConflictoAsignacion,
  claveAsignacion,
  claveDiaCalendario,
  claveEvento,
  claveRotacion,
  colorPorTrabajador,
  construirComparacion,
  construirMatrizMes,
  construirSugerencia,
  copiarEventosAnioAnterior,
  eventosDesdeFestivos,
  eventosPorDia,
  formatearFechaCorta,
  indexarAsignaciones,
  validarConflictosFormulario,
} from "./specialRotations.js";

const trabajadores = [
  { _id: "david", nombres: "David", apellidos: "Bustos", activo: true },
  { _id: "fernando", nombres: "Fernando", apellidos: "Gómez", activo: true },
  { _id: "erik", nombres: "Erik", apellidos: "Rojas", activo: true },
];

const evento = (etiqueta, fecha, extra = {}) => ({
  clave: claveEvento({ etiqueta, fecha }),
  etiqueta,
  fecha,
  ...extra,
});

const historia2026 = {
  _id: "rot-2026",
  anio: 2026,
  nombre: "Fin de año",
  eventos: [
    evento("Navidad", new Date(2026, 11, 24), {
      trabajadorId: "david",
      trabajadorNombre: "David Bustos",
    }),
    evento("Fin de año", new Date(2026, 11, 31), {
      trabajadorId: "fernando",
      trabajadorNombre: "Fernando Gómez",
    }),
    evento("Reyes", new Date(2027, 0, 6), {
      trabajadorId: "erik",
      trabajadorNombre: "Erik Rojas",
    }),
  ],
};

test("normaliza claves de rotación y evento", () => {
  assert.equal(claveRotacion("Fin de Año"), "fin-de-ano");
  assert.equal(claveRotacion("  Semana   Santa  "), "semana-santa");
  assert.equal(claveEvento({ etiqueta: "Fiesta de Reyes" }), "fiesta-de-reyes");
  assert.equal(claveEvento({ fecha: new Date(2026, 11, 24) }), "12-24");
});

test("usa claves de día locales sin desfase UTC", () => {
  assert.equal(claveDiaCalendario(new Date(2026, 0, 5)), "2026-01-05");
  assert.match(formatearFechaCorta(new Date(2026, 11, 24)), /24/);
});

test("construye la matriz del mes con lunes como primer día", () => {
  const matriz = construirMatrizMes(2026, 11); // diciembre 2026
  assert.ok(matriz.length >= 4);
  assert.equal(matriz[0].length, 7);
  assert.equal(matriz[0].filter(Boolean)[0].fecha.getDay(), 2);
  assert.deepEqual(construirMatrizMes(2026, 12), []);
});

test("agrupa eventos por día", () => {
  const mapa = eventosPorDia(historia2026.eventos);
  assert.equal(mapa.size, 3);
  assert.equal(mapa.get("2026-12-24").length, 1);
});

test("copia el año anterior desplazando fechas y limpiando responsables", () => {
  const copia = copiarEventosAnioAnterior(historia2026, 2027);

  assert.equal(copia.length, 3);
  assert.equal(claveDiaCalendario(copia[0].fecha), "2027-12-24");
  assert.equal(claveDiaCalendario(copia[2].fecha), "2028-01-06");
  assert.equal(copia[0].trabajadorId, null);
  assert.equal(copia[0].trabajadorNombre, "");
  assert.equal(copia[0].notas, "");
});

test("ajusta el 29 de febrero cuando el año destino no es bisiesto", () => {
  const anterior = {
    anio: 2028,
    eventos: [evento("Bisiesto", new Date(2028, 1, 29))],
  };

  const copia = copiarEventosAnioAnterior(anterior, 2029);
  assert.equal(claveDiaCalendario(copia[0].fecha), "2029-02-28");
});

test("convierte festivos de fin de año y elimina duplicados", () => {
  const festivos = [
    {
      Año: 2026,
      Mes: 11,
      Nombre: "diciembre",
      Dias: [
        { dia: 24, motivo: "Navidad", fechaFull: "2026-12-24T05:00:00.000Z" },
        { dia: 24, motivo: "Navidad", fechaFull: "2026-12-24T05:00:00.000Z" },
      ],
    },
    {
      Año: 2027,
      Mes: 0,
      Nombre: "enero",
      Dias: [
        { dia: 6, motivo: "Reyes", fechaFull: "2027-01-06T05:00:00.000Z" },
      ],
    },
    {
      Año: 2026,
      Mes: 6,
      Nombre: "julio",
      Dias: [{ dia: 20, motivo: "Independencia" }],
    },
  ];

  const eventos = eventosDesdeFestivos(festivos, 2026);
  assert.equal(eventos.length, 2);
  assert.equal(claveDiaCalendario(eventos[0].fecha), "2026-12-24");
  assert.equal(eventos[0].etiqueta, "Navidad");
});

test("compara las mismas claves entre años", () => {
  const rotacion2027 = {
    anio: 2027,
    eventos: [
      evento("Navidad", new Date(2027, 11, 24), {
        trabajadorId: "erik",
        trabajadorNombre: "Erik Rojas",
      }),
      evento("Fin de año", new Date(2027, 11, 31), {
        trabajadorId: "david",
        trabajadorNombre: "David Bustos",
      }),
      evento("Reyes", new Date(2028, 0, 6), {
        trabajadorId: "fernando",
        trabajadorNombre: "Fernando Gómez",
      }),
    ],
  };

  const { anios, filas } = construirComparacion([historia2026, rotacion2027]);
  assert.deepEqual(anios, [2026, 2027]);
  assert.equal(filas.length, 3);
  assert.equal(filas[0].porAnio[2026].trabajadorNombre, "David Bustos");
  assert.equal(filas[0].porAnio[2027].trabajadorNombre, "Erik Rojas");
});

test("sugiere sin repetir al responsable del año anterior", () => {
  const eventos = [
    evento("Navidad", new Date(2027, 11, 24)),
    evento("Fin de año", new Date(2027, 11, 31)),
    evento("Reyes", new Date(2028, 0, 6)),
  ];

  const sugerencia = construirSugerencia({
    eventos,
    historial: [historia2026],
    trabajadores,
    anioDestino: 2027,
  });

  assert.notEqual(sugerencia.navidad.trabajadorId, "david");
  assert.notEqual(sugerencia["fin-de-ano"].trabajadorId, "fernando");
  assert.notEqual(sugerencia.reyes.trabajadorId, "erik");
  assert.ok(sugerencia.navidad.motivo.length > 0);
});

test("reparte la carga cuando no hay historial", () => {
  const eventos = [
    evento("Evento A", new Date(2027, 11, 24)),
    evento("Evento B", new Date(2027, 11, 31)),
    evento("Evento C", new Date(2028, 0, 6)),
  ];

  const sugerencia = construirSugerencia({
    eventos,
    historial: [],
    trabajadores: trabajadores.slice(0, 2),
    anioDestino: 2027,
  });

  const asignados = Object.values(sugerencia).map(
    (item) => item.trabajadorId
  );
  assert.equal(new Set(asignados).size, 2, "Debe alternar entre los dos");
});

test("sin trabajadores no produce sugerencias", () => {
  assert.deepEqual(
    construirSugerencia({
      eventos: [evento("Navidad", new Date(2027, 11, 24))],
      historial: [],
      trabajadores: [],
      anioDestino: 2027,
    }),
    {}
  );
});

test("asigna colores estables por trabajador", () => {
  const colores = colorPorTrabajador(trabajadores);
  assert.equal(Object.keys(colores).length, 3);
  assert.match(colores.david, /^#/);
  assert.equal(colores.david, colorPorTrabajador(trabajadores).david);
});

const asignaciones = [
  {
    rotacionId: "rot-luces-2026",
    grupoNombre: "Luminotécnicos",
    rotacionNombre: "Fin de año",
    anio: 2026,
    etiqueta: "Navidad",
    fecha: new Date(2026, 11, 24),
    trabajadorId: "david",
    trabajadorNombre: "David Bustos",
  },
];

test("detecta un trabajador asignado el mismo día en otra área", () => {
  const mapa = indexarAsignaciones(asignaciones);
  const conflicto = buscarConflictoAsignacion({
    mapaAsignaciones: mapa,
    trabajadorId: "david",
    fecha: new Date(2026, 11, 24),
    rotacionIdActual: "otra-rotacion",
  });

  assert.ok(conflicto);
  assert.equal(conflicto.grupoNombre, "Luminotécnicos");
  assert.equal(conflicto.rotacionNombre, "Fin de año");

  assert.equal(
    buscarConflictoAsignacion({
      mapaAsignaciones: mapa,
      trabajadorId: "david",
      fecha: new Date(2026, 11, 24),
      rotacionIdActual: "rot-luces-2026",
    }),
    null,
    "La misma rotación que se edita no debe chocar consigo misma"
  );

  assert.equal(
    buscarConflictoAsignacion({
      mapaAsignaciones: mapa,
      trabajadorId: "david",
      fecha: new Date(2026, 11, 25),
    }),
    null,
    "Otro día sí está permitido"
  );
});

test("valida conflictos dentro del formulario y contra otras áreas", () => {
  const eventos = [
    evento("Navidad", new Date(2026, 11, 24), {
      _localId: "e1",
      trabajadorId: "david",
      trabajadorNombre: "David Bustos",
    }),
    evento("Fin de año", new Date(2026, 11, 24), {
      _localId: "e2",
      trabajadorId: "david",
      trabajadorNombre: "David Bustos",
    }),
    evento("Reyes", new Date(2027, 0, 6), {
      _localId: "e3",
      trabajadorId: "fernando",
      trabajadorNombre: "Fernando Gómez",
    }),
  ];

  const conflictos = validarConflictosFormulario({
    eventos,
    asignaciones,
    rotacionIdActual: "otra-rotacion",
  });

  assert.equal(conflictos.length, 2, "Duplicado interno + conflicto externo");
  assert.ok(conflictos.some((item) => item.localId === "e2"));
  assert.ok(conflictos.some((item) => item.localId === "e1"));
  assert.equal(claveAsignacion("david", new Date(2026, 11, 24)), "david|2026-12-24");
});

test("la sugerencia evita candidatos ocupados ese día", () => {
  const eventos = [evento("Navidad", new Date(2027, 11, 24))];
  const sugerencia = construirSugerencia({
    eventos,
    historial: [],
    trabajadores: trabajadores.slice(0, 2),
    anioDestino: 2027,
    estaDisponible: (trabajadorId) => trabajadorId !== "david",
  });

  assert.equal(sugerencia.navidad.trabajadorId, "fernando");
  assert.equal(sugerencia.navidad.sinDisponibles, false);
});

test("la sugerencia avisa cuando todos los candidatos están ocupados", () => {
  const eventos = [evento("Navidad", new Date(2027, 11, 24))];
  const sugerencia = construirSugerencia({
    eventos,
    historial: [],
    trabajadores: trabajadores.slice(0, 2),
    anioDestino: 2027,
    estaDisponible: () => false,
  });

  assert.equal(sugerencia.navidad.sinDisponibles, true);
  assert.match(sugerencia.navidad.motivo, /sustituto de otra área/i);
});

test("agrupa nombres reutilizables entre grupos", () => {
  const rotaciones = [
    { _id: "r1", nombre: "Fin de año", clave: "fin-de-ano", grupoId: "luces", anio: 2026 },
    { _id: "r2", nombre: "Fin de año", clave: "fin-de-ano", grupoId: "luces", anio: 2027 },
    { _id: "r3", nombre: "Fin de año", clave: "fin-de-ano", grupoId: "sonido", anio: 2026 },
    { _id: "r4", nombre: "Semana Santa", clave: "semana-santa", grupoId: "sonido", anio: 2027 },
  ];

  const nombres = agruparNombresRotacion(rotaciones, {
    grupoActualId: "sonido",
  });

  assert.equal(nombres.length, 2);
  const semanaSanta = nombres.find((item) => item.clave === "semana-santa");
  const finDeAno = nombres.find((item) => item.clave === "fin-de-ano");

  assert.equal(semanaSanta.enGrupoActual, true);
  assert.equal(finDeAno.enGrupoActual, true);
  assert.deepEqual(finDeAno.anios, [2027, 2026]);
  assert.deepEqual(finDeAno.grupos.sort(), ["luces", "sonido"]);
  assert.ok(nombres[0].ultimoAnio >= nombres[1].ultimoAnio);
});
