import test from "node:test";
import assert from "node:assert/strict";

import {
  crearDataset,
  esCampoExcluido,
  formatearValor,
  nombreArchivo,
  validarCamposPermitidos,
} from "./dataset.js";

test("detecta campos excluidos aunque cambien mayúsculas o tildes", () => {
  assert.equal(esCampoExcluido("salario"), true);
  assert.equal(esCampoExcluido("SalarioBase"), true);
  assert.equal(esCampoExcluido("remuneración"), true);
  assert.equal(esCampoExcluido("costoHora"), true);
  assert.equal(esCampoExcluido("horas"), false);
  assert.equal(esCampoExcluido("minutos"), false);
});

test("validarCamposPermitidos rechaza columnas y filas excluidas", () => {
  assert.throws(
    () => validarCamposPermitidos([{ key: "salario" }], []),
    /no está permitido/
  );
  assert.throws(() => validarCamposPermitidos([], [{ costo: 10 }]), /no permitidos/);
  assert.doesNotThrow(() =>
    validarCamposPermitidos([{ key: "horas" }], [{ horas: 8 }])
  );
});

test("formatea fechas, decimales, enteros y nulos", () => {
  assert.equal(formatearValor("2026-12-06", { tipo: "fecha" }), "06/12/2026");
  assert.equal(formatearValor("8.5", { tipo: "decimal" }), "8,50");
  assert.equal(formatearValor(1500, { tipo: "entero" }), "1.500");
  assert.equal(formatearValor(87, { tipo: "porcentaje" }), "87%");
  assert.equal(formatearValor(null, { tipo: "texto" }), "—");
});

test("el nombre de archivo incluye consulta, periodo y extensión", () => {
  const nombre = nombreArchivo(
    { id: "PRG-01" },
    "2026-12-01",
    "2026-12-06",
    "xlsx"
  );
  assert.match(nombre, /^GM-Inquiries_PRG-01_2026-12-01_2026-12-06_\d{8}-\d{4}\.xlsx$/);
});

test("crearDataset rechaza un resultado con campos excluidos", () => {
  assert.throws(
    () =>
      crearDataset({
        consulta: { id: "X" },
        resultado: {
          columnas: [{ key: "salario", label: "Salario" }],
          filas: [{ salario: 100 }],
        },
      }),
    /no está permitido/
  );
});

test("crearDataset conserva columnas, filas y totales", () => {
  const dataset = crearDataset({
    consulta: { id: "PRG-01", nombre: "Horas" },
    resultado: {
      columnas: [{ key: "horas", label: "Horas", total: true }],
      filas: [{ horas: 8 }],
      totales: { horas: 8 },
      total: 1,
      meta: { consulta: { periodo: { desde: "2026-12-01", hasta: "2026-12-06" } } },
    },
    usuario: "David",
  });

  assert.equal(dataset.filas.length, 1);
  assert.equal(dataset.totales.horas, 8);
  assert.equal(dataset.generadoPor, "David");
  assert.match(dataset.archivo("pdf"), /\.pdf$/);
});
