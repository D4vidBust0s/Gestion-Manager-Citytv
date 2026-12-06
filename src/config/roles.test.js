import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ROLES_SISTEMA,
  canonicalizarRol,
  esAdministrador,
  esRolAdministrador,
  esRolValido,
  etiquetaRol,
  normalizarRol,
} from "./roles.js";

test("los roles canónicos son los cuatro acordados", () => {
  assert.deepEqual(
    ROLES_SISTEMA.map((rol) => rol.value),
    ["Administrador", "Ingeniero", "Almacenista", "Produccion"]
  );
});

test("normaliza tildes, mayúsculas y espacios", () => {
  assert.equal(normalizarRol(" Producción "), "produccion");
  assert.equal(normalizarRol("ADMINISTRADOR"), "administrador");
});

test("reconoce administradores y sus alias", () => {
  assert.equal(esRolAdministrador("Administrador"), true);
  assert.equal(esRolAdministrador("administrador"), true);
  assert.equal(esRolAdministrador("Admin"), true);
  assert.equal(esRolAdministrador("Superadmin"), true);
  assert.equal(esAdministrador({ rol: "Administrador" }), true);
  assert.equal(esAdministrador({ rol: "Ingeniero" }), false);
  assert.equal(esAdministrador(null), false);
});

test("solo los cuatro roles son válidos", () => {
  assert.equal(esRolValido("Produccion"), true);
  assert.equal(esRolValido("Producción"), true);
  assert.equal(esRolValido("Administrativo"), false);
  assert.equal(esRolValido(""), false);
});

test("la grafía heredada del rol de almacén no es válida", () => {
  assert.equal(esRolValido("Almaceneista"), false);
  assert.equal(canonicalizarRol("Almaceneista"), null);
});

test("canonicaliza el valor y devuelve null para roles desconocidos", () => {
  assert.equal(canonicalizarRol("producción"), "Produccion");
  assert.equal(canonicalizarRol("almacenista"), "Almacenista");
  assert.equal(canonicalizarRol("Administrativo"), null);
});

test("la etiqueta visible conserva la tilde de Producción", () => {
  assert.equal(etiquetaRol("Produccion"), "Producción");
  assert.equal(etiquetaRol("Ingeniero"), "Ingeniero");
  assert.equal(etiquetaRol("Otro"), "Otro");
});
