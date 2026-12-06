import { aFecha } from "./plannerStack.js";

const idDe = (registro) =>
  registro?._id ?? registro?.id ?? registro?.userId ?? "";

const idUsuarioDe = (registro) =>
  registro?.userId ?? registro?.ID_user ?? registro?.idUser ?? "";

const esVerdadero = (valor) =>
  valor === true || valor === "true" || valor === 1 || valor === "1";

const esFijo = (valor) => esVerdadero(valor);

const tieneSchemaValido = (registro) => {
  const schemaId = String(registro?.schemaId ?? "").trim();
  const nombre = String(registro?.SchemaName ?? "").trim();

  return Boolean(schemaId) && schemaId !== "------------" && nombre !== "------------";
};

const esFinDeSemana = (fecha) => [0, 6].includes(fecha.getDay());

const mismoGrupo = (registro, grupoId) =>
  String(
    registro?.groupId ?? registro?.groupID ?? registro?.Grupo_ID ?? ""
  ) === String(grupoId ?? "");

const grupoDeEsquema = (rotation) =>
  rotation?.Grupo_ID ?? rotation?.grupoId ?? rotation?.groupId ?? "";

const ordenDeEsquema = (rotation) => rotation?.Order ?? rotation?.order;

const tipoDeEsquema = (rotation) => rotation?.Tipo ?? rotation?.tipo ?? "";

const nombreDeEsquema = (rotation) => rotation?.Nombre ?? rotation?.nombre;

/** Un esquema de descanso no tiene horas ni stack: la rotación lo marca. */
export const esEsquemaDescanso = (esquema) => {
  if (!esquema) return false;

  const bandera = esquema?.Descanso ?? esquema?.descanso;
  if (esVerdadero(bandera)) return true;

  return String(nombreDeEsquema(esquema) ?? "")
    .toLowerCase()
    .includes("descanso");
};

const esEsquemaFinDeSemana = (esquema) => {
  const tipo = String(tipoDeEsquema(esquema)).toLowerCase();

  if (tipo.includes("fin")) return true;
  if (tipo.includes("entre")) return false;

  //Sin tipo explícito, un esquema de descanso solo puede ser de fin de semana.
  return esEsquemaDescanso(esquema);
};

const inicioDelDia = (fecha) => {
  const valor = aFecha(fecha);
  if (!valor) return null;

  const dia = new Date(valor.getTime());
  dia.setHours(0, 0, 0, 0);
  return dia;
};

/** Semanas completas entre el dayKey y la fecha objetivo. */
const semanasCompletas = (desde, hasta) => {
  const inicio = inicioDelDia(desde);
  const fin = inicioDelDia(hasta);
  if (!inicio || !fin || fin < inicio) return 0;

  const dias = Math.floor(
    (Date.UTC(fin.getFullYear(), fin.getMonth(), fin.getDate()) -
      Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate())) /
      (1000 * 60 * 60 * 24)
  );

  return dias > 0 ? Math.floor(dias / 7) : 0;
};

/**
 * Domingos transcurridos entre el dayKey y la fecha objetivo.
 * Es la regla histórica de la rotación de fin de semana (despuesFS/cicloFS):
 * la rotación avanza cada domingo, no cada lunes.
 */
const domingosTranscurridos = (desde, hasta) => {
  const inicio = inicioDelDia(desde);
  const fin = inicioDelDia(hasta);
  if (!inicio || !fin || fin < inicio) return 0;

  const dias = Math.floor(
    (Date.UTC(fin.getFullYear(), fin.getMonth(), fin.getDate()) -
      Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate())) /
      (1000 * 60 * 60 * 24)
  );

  //Primer domingo estrictamente posterior al dayKey.
  const primerDomingo = 7 - inicio.getDay() || 7;
  if (dias < primerDomingo) return 0;

  return 1 + Math.floor((dias - primerDomingo) / 7);
};

const buscarRegistro = (registros, userId, grupoId) =>
  (Array.isArray(registros) ? registros : []).find(
    (registro) =>
      String(idUsuarioDe(registro)) === String(userId) &&
      mismoGrupo(registro, grupoId)
  );

const buscarEsquema = ({ rotations, grupoId, indice, finDeSemana }) => {
  const delGrupo = (Array.isArray(rotations) ? rotations : []).filter(
    (rotation) => String(grupoDeEsquema(rotation)) === String(grupoId)
  );

  const porOrden = delGrupo.filter(
    (rotation) => Number(ordenDeEsquema(rotation)) === Number(indice)
  );

  if (finDeSemana) {
    //Un descanso de fin de semana manda sobre el turno del mismo orden.
    return (
      porOrden.find(esEsquemaDescanso) ??
      porOrden.find(esEsquemaFinDeSemana) ??
      null
    );
  }

  return (
    porOrden.find((rotation) =>
      String(tipoDeEsquema(rotation)).toLowerCase().includes("entre")
    ) ??
    porOrden[0] ??
    null
  );
};

const inicioDeEsquema = (esquema) =>
  esquema?.HoraInicio ?? esquema?.horaInicio ?? esquema?.Start ?? null;

const finDeEsquema = (esquema) =>
  esquema?.HoraFinal ?? esquema?.horaFin ?? esquema?.End ?? null;

const sinRotacion = (tipo) => ({
  estado: "sin-rotacion",
  tipo,
  esDescanso: false,
  esFijo: false,
  semanas: 0,
  schemaId: "",
  nombreTurno: "",
  horaInicio: null,
  horaFin: null,
  dayKey: null,
});

const descansoDe = ({ tipo, semanas, esquema, dayKey }) => ({
  estado: "descanso",
  tipo,
  esDescanso: true,
  esFijo: false,
  semanas,
  schemaId: idDe(esquema),
  nombreTurno: nombreDeEsquema(esquema) ?? "Descanso",
  horaInicio: null,
  horaFin: null,
  dayKey,
});

/**
 * Proyección del turno de un trabajador para una fecha.
 *
 * - Entre semana usa rotationsManager y respeta el turno fijo.
 * - Sábado y domingo usan rotationsManagerFs (sin turno fijo) y avanzan por
 *   domingos transcurridos desde el dayKey, igual que la rotación histórica.
 * - Un esquema de descanso devuelve estado "descanso": no hay horas ni stack.
 * - Si el grupo no tiene configuración de fin de semana, el fin de semana queda
 *   "sin rotación" (no se reutiliza la programación entre semana).
 */
export const proyectarRotacion = ({
  persona,
  rotationsManager = [],
  rotationsManagerFs = [],
  rotations = [],
  fecha,
  grupoId,
}) => {
  const userId = idDe(persona);
  const objetivo = aFecha(fecha);
  const grupo = grupoId ?? persona?.grupoID ?? persona?.GrupoID ?? persona?.grupo;

  if (!userId || !objetivo) {
    return sinRotacion("es");
  }

  const finDeSemana = esFinDeSemana(objetivo);
  const tipo = finDeSemana ? "fs" : "es";

  const registro = buscarRegistro(
    finDeSemana ? rotationsManagerFs : rotationsManager,
    userId,
    grupo
  );

  if (!registro || !tieneSchemaValido(registro)) {
    return sinRotacion(tipo);
  }

  const dayKey = aFecha(registro?.dayKey);
  //El turno fijo solo existe entre semana: en fin de semana la rotación avanza.
  const fijo = tipo === "es" && esFijo(registro?.fijo);
  const schemaId = registro?.schemaId ?? "";
  const esquemaBase = (Array.isArray(rotations) ? rotations : []).find(
    (rotation) => String(idDe(rotation)) === String(schemaId)
  );

  const diaObjetivo = inicioDelDia(objetivo);
  const diaClave = inicioDelDia(dayKey);
  const antes = Boolean(diaClave && diaObjetivo && diaObjetivo < diaClave);
  const semanas = antes || !diaClave ? 0 : semanasCompletas(diaClave, objetivo);
  //En fin de semana se conserva la regla original: la rotación avanza con los
  //domingos transcurridos (el sábado y el domingo no caen en la misma semana).
  const desplazamiento =
    finDeSemana && diaClave && !antes
      ? domingosTranscurridos(diaClave, objetivo)
      : semanas;

  const base = {
    tipo,
    esDescanso: false,
    esFijo: fijo,
    semanas,
    schemaId,
    nombreTurno: registro?.SchemaName ?? "Sin esquema",
    horaInicio: inicioDeEsquema(esquemaBase),
    horaFin: finDeEsquema(esquemaBase),
    dayKey,
  };

  if (antes) {
    return { ...base, estado: "antes" };
  }

  if (fijo) {
    return { ...base, estado: "ok" };
  }

  const origen = finDeSemana ? rotationsManagerFs : rotationsManager;
  const actual = Number(registro?.actual);

  const secuencia = [
    ...new Set(
      (Array.isArray(origen) ? origen : [])
        .filter(
          (item) =>
            mismoGrupo(item, grupo) &&
            //En fin de semana ningún registro queda congelado por fijo.
            (finDeSemana || !esFijo(item?.fijo)) &&
            Number(item?.actual) !== 0
        )
        .map((item) => Number(item?.actual))
        .filter((valor) => Number.isFinite(valor))
    ),
  ].sort((a, b) => a - b);

  const posicion = secuencia.indexOf(actual);

  if (posicion !== -1 && secuencia.length > 0) {
    const indice =
      secuencia[(posicion + desplazamiento) % secuencia.length];
    const esquema = buscarEsquema({
      rotations,
      grupoId: grupo,
      indice,
      finDeSemana,
    });

    if (!esquema) {
      return finDeSemana ? sinRotacion(tipo) : { ...base, estado: "ok" };
    }

    if (esEsquemaDescanso(esquema)) {
      return descansoDe({ tipo, semanas, esquema, dayKey });
    }

    return {
      estado: "ok",
      tipo,
      esDescanso: false,
      esFijo: false,
      semanas,
      schemaId: idDe(esquema),
      nombreTurno: nombreDeEsquema(esquema) ?? base.nombreTurno,
      horaInicio: inicioDeEsquema(esquema),
      horaFin: finDeEsquema(esquema),
      dayKey,
    };
  }

  //Sin índice utilizable (por ejemplo actual = 0) se usa el esquema guardado
  //solo en fin de semana; entre semana se mantiene el comportamiento previo.
  if (finDeSemana && !Number.isFinite(actual)) {
    return esEsquemaDescanso(esquemaBase)
      ? descansoDe({ tipo, semanas, esquema: esquemaBase, dayKey })
      : { ...base, estado: "ok" };
  }

  if (finDeSemana) {
    return sinRotacion(tipo);
  }

  return { ...base, estado: "ok" };
};

/** Etiqueta visible de una proyección. Nunca devuelve undefined. */
export const etiquetaProyeccion = (proyeccion) => {
  if (!proyeccion || proyeccion.estado === "sin-rotacion") {
    return proyeccion?.tipo === "fs"
      ? "No se ha definido rotación de Fin de semana"
      : "Sin rotación";
  }

  if (proyeccion.estado === "antes") return "Respuesta desde antes";
  if (proyeccion.esDescanso) return "Descanso";

  return String(proyeccion.nombreTurno ?? "").trim() || "Sin rotación";
};
