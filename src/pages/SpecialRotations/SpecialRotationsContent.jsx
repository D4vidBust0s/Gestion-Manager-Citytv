import { useCallback, useEffect, useMemo, useState } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { Toaster, toast } from "react-hot-toast";
import Swal from "sweetalert2";
import {
  FiCalendar,
  FiCopy,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiShare2,
  FiTrash2,
  FiUsers,
} from "react-icons/fi";

import { groupsApi } from "../../api/groups";
import { holidaysApi } from "../../api/holidays";
import { filterBalancerUsers, payrollApi } from "../../api/payroll";
import { specialRotationsApi } from "../../api/specialRotations";
import { useRealtimeEvent } from "../../Custom_Hooks/useRealtimeEvent";
import { getCurrentUser } from "../../utils/currentUser";
import {
  agruparNombresRotacion,
  buscarConflictoAsignacion,
  claveDiaCalendario,
  claveEvento,
  claveRotacion,
  construirComparacion,
  construirSugerencia,
  copiarEventosAnioAnterior,
  eventosDesdeFestivos,
  fechaAInput,
  formatearFechaCorta,
  indexarAsignaciones,
  normalizarTexto,
  ordenarEventos,
  parseFecha,
  validarConflictosFormulario,
} from "../../utils/specialRotations";
import SpecialRotationCalendar from "./SpecialRotationCalendar";
import "./SpecialRotationsContent.css";

const ANIO_ACTUAL = new Date().getFullYear();
const MES_ACTUAL = new Date().getMonth();

const ROLES_GESTORES = new Set([
  "administrador",
  "admin",
  "superadmin",
  "ingeniero",
  "coordinador",
  "jefe",
]);

const normalizarRol = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const escaparHtml = (valor) =>
  String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const puedeGestionarRotaciones = (usuario = getCurrentUser()) =>
  ROLES_GESTORES.has(normalizarRol(usuario?.rol));

let secuenciaLocal = 0;

const nuevoIdLocal = () => {
  secuenciaLocal += 1;
  return `evento-${Date.now()}-${secuenciaLocal}`;
};

const nombrePersona = (persona) =>
  `${persona?.nombres ?? persona?.Nombres ?? ""} ${
    persona?.apellidos ?? persona?.Apellidos ?? ""
  }`.trim() || "Sin nombre";

const idPersona = (persona) =>
  String(persona?._id ?? persona?.id ?? persona?.trabajadorId ?? "");

const claveDeRotacion = (rotacion) =>
  rotacion?.clave || claveRotacion(rotacion?.nombre);

const crearEventoVacio = (fecha = null, etiqueta = "") => ({
  _localId: nuevoIdLocal(),
  clave: claveEvento({ etiqueta, fecha }),
  etiqueta,
  fecha: parseFecha(fecha),
  trabajadorId: "",
  trabajadorNombre: "",
  trabajadorGrupoId: "",
  trabajadorGrupoNombre: "",
  notas: "",
});

const crearFormularioDesde = (rotacion) => ({
  _id: rotacion._id,
  nombre: rotacion.nombre,
  anio: Number(rotacion.anio),
  clave: claveDeRotacion(rotacion),
  revision: Number(rotacion.revision ?? 0),
  eventos: ordenarEventos(rotacion.eventos).map((evento) => ({
    _localId: nuevoIdLocal(),
    clave: claveEvento(evento),
    etiqueta: String(evento?.etiqueta ?? ""),
    fecha: parseFecha(evento?.fecha),
    trabajadorId: String(
      evento?.trabajadorId?._id ?? evento?.trabajadorId ?? ""
    ),
    trabajadorNombre: String(evento?.trabajadorNombre ?? ""),
    trabajadorGrupoId: String(evento?.trabajadorGrupoId ?? ""),
    trabajadorGrupoNombre: String(evento?.trabajadorGrupoNombre ?? ""),
    notas: String(evento?.notas ?? ""),
  })),
});

const crearBorrador = (nombre, anio) => ({
  _id: null,
  nombre: String(nombre ?? ""),
  anio: Number(anio),
  clave: claveRotacion(nombre),
  revision: 0,
  eventos: [],
});

/** Área real del trabajador, tolerando datos antiguos de Payroll. */
const areaDePersona = (persona, grupos = []) => {
  const grupoId = String(
    persona?.grupoID ?? persona?.GrupoID ?? ""
  ).trim();
  const grupoNombre = String(
    persona?.grupo ?? persona?.Grupo ?? ""
  ).trim();

  const grupo = (Array.isArray(grupos) ? grupos : []).find(
    (item) => String(item?._id) === grupoId
  ) || (Array.isArray(grupos) ? grupos : []).find(
    (item) =>
      normalizarTexto(item?.nombre) === normalizarTexto(grupoNombre)
  );

  return {
    id: grupo ? String(grupo._id) : grupoId,
    nombre: grupo?.nombre || grupoNombre || "Sin área",
    orden: Number(grupo?.orden ?? 999),
  };
};

/** Agrupa el personal por área, con el grupo de la rotación primero. */
const agruparTrabajadoresPorArea = (
  personas,
  grupos,
  grupoActualId
) => {
  const mapa = new Map();

  for (const persona of Array.isArray(personas) ? personas : []) {
    const area = areaDePersona(persona, grupos);
    const clave = area.id || area.nombre;

    if (!mapa.has(clave)) {
      mapa.set(clave, { ...area, personas: [] });
    }
    mapa.get(clave).personas.push(persona);
  }

  return [...mapa.values()]
    .map((area) => ({
      ...area,
      personas: area.personas.sort((a, b) => {
        const activoA = a?.activo === false ? 1 : 0;
        const activoB = b?.activo === false ? 1 : 0;
        if (activoA !== activoB) return activoA - activoB;
        return nombrePersona(a).localeCompare(nombrePersona(b), "es");
      }),
    }))
    .sort((a, b) => {
      const actualA = String(a.id) === String(grupoActualId) ? 0 : 1;
      const actualB = String(b.id) === String(grupoActualId) ? 0 : 1;
      if (actualA !== actualB) return actualA - actualB;
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.nombre.localeCompare(b.nombre, "es");
    });
};

const mesInicial = (formulario) => {
  const primero = ordenarEventos(formulario?.eventos)[0];
  const fecha = parseFecha(primero?.fecha);
  if (!fecha) return 11;

  return (
    (fecha.getFullYear() - Number(formulario?.anio || fecha.getFullYear())) * 12 +
    fecha.getMonth()
  );
};

const aniosDe = (rotaciones) => [
  ...new Set(
    (Array.isArray(rotaciones) ? rotaciones : [])
      .map((rotacion) => Number(rotacion?.anio))
      .filter((anio) => Number.isFinite(anio))
  ),
];

const elegirInicial = (rotaciones) => {
  const nombres = agruparNombresRotacion(rotaciones);
  if (nombres.length === 0) return null;

  const elegido = nombres[0];
  const anios = aniosDe(
    rotaciones.filter((rotacion) => claveDeRotacion(rotacion) === elegido.clave)
  );
  const anio = Math.max(...anios, ANIO_ACTUAL);
  const rotacion = rotaciones.find(
    (item) =>
      claveDeRotacion(item) === elegido.clave && Number(item.anio) === anio
  );

  const formulario = rotacion
    ? crearFormularioDesde(rotacion)
    : crearBorrador(elegido.nombre, anio);

  return { formulario, mes: mesInicial(formulario) };
};

export default function SpecialRotationsContent() {
  const puedeGestionar = useMemo(() => puedeGestionarRotaciones(), []);

  const [grupos, setGrupos] = useState([]);
  const [grupoId, setGrupoId] = useState("");
  const [rotaciones, setRotaciones] = useState([]);
  const [rotacionesGlobales, setRotacionesGlobales] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [personasTodas, setPersonasTodas] = useState([]);
  const [asignacionesGlobales, setAsignacionesGlobales] = useState([]);
  const [asignacionesError, setAsignacionesError] = useState(false);
  const [festivos, setFestivos] = useState([]);
  const [form, setForm] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [actualizacionPendiente, setActualizacionPendiente] = useState(false);
  const [vistaCalendario, setVistaCalendario] = useState("mes");
  const [mesCalendario, setMesCalendario] = useState(MES_ACTUAL);
  const [eventoSeleccionadoId, setEventoSeleccionadoId] = useState(null);
  const [vistaComparacion, setVistaComparacion] = useState("calendario");
  const [mesComparacion, setMesComparacion] = useState(MES_ACTUAL);
  const [anioComparacionA, setAnioComparacionA] = useState(ANIO_ACTUAL - 1);
  const [anioComparacionB, setAnioComparacionB] = useState(ANIO_ACTUAL);

  const grupoActual = useMemo(
    () => grupos.find((grupo) => String(grupo._id) === String(grupoId)) ?? null,
    [grupos, grupoId]
  );

  const claveActual = claveRotacion(form?.nombre);

  const nombresDisponibles = useMemo(() => {
    const base = agruparNombresRotacion(
      [...rotaciones, ...rotacionesGlobales],
      { grupoActualId: grupoId }
    );

    if (form?.nombre) {
      const clave = claveRotacion(form.nombre);
      const existente = base.find((item) => item.clave === clave);

      if (existente) {
        existente.enGrupoActual = true;
      } else if (clave) {
        base.push({
          clave,
          nombre: form.nombre,
          ultimoAnio: Number(form.anio),
          grupos: grupoId ? [String(grupoId)] : [],
          anios: [Number(form.anio)],
          enGrupoActual: true,
        });
      }
    }

    return base;
  }, [
    rotaciones,
    rotacionesGlobales,
    grupoId,
    form?.nombre,
    form?.anio,
  ]);

  /**
   * Rotaciones de otras áreas con el mismo nombre. Sirven para copiar la
   * estructura de eventos sin repetir el trabajo grupo por grupo.
   */
  const fuentesReutilizables = useMemo(() => {
    if (!claveActual) return [];

    return rotacionesGlobales
      .filter(
        (rotacion) =>
          claveDeRotacion(rotacion) === claveActual &&
          String(rotacion?.grupoId ?? rotacion?.grupoID ?? "") !==
            String(grupoId)
      )
      .sort((a, b) => Number(b.anio) - Number(a.anio));
  }, [rotacionesGlobales, claveActual, grupoId]);

  const historial = useMemo(
    () =>
      (Array.isArray(rotaciones) ? rotaciones : []).filter(
        (rotacion) => claveDeRotacion(rotacion) === claveActual
      ),
    [rotaciones, claveActual]
  );

  const aniosDisponibles = useMemo(() => {
    const anios = [
      ...new Set([
        ...aniosDe(historial),
        Number(form?.anio),
        ANIO_ACTUAL,
        ANIO_ACTUAL + 1,
      ]),
    ].filter((anio) => Number.isFinite(anio));

    return anios.sort((a, b) => b - a);
  }, [historial, form?.anio]);

  const rotacionesComparables = useMemo(() => {
    if (!form) return historial;

    const sinActual = historial.filter(
      (rotacion) => String(rotacion._id) !== String(form._id)
    );

    return [
      ...sinActual,
      {
        _id: form._id ?? "borrador",
        anio: Number(form.anio),
        nombre: form.nombre,
        clave: claveActual,
        eventos: form.eventos,
      },
    ];
  }, [historial, form, claveActual]);

  const comparacion = useMemo(
    () => construirComparacion(rotacionesComparables),
    [rotacionesComparables]
  );

  const aniosComparacion = useMemo(() => {
    const base = [
      ...comparacion.anios,
      Number(form?.anio),
      ANIO_ACTUAL,
      ANIO_ACTUAL - 1,
    ].filter((anio) => Number.isFinite(anio));

    return [...new Set(base)].sort((a, b) => b - a);
  }, [comparacion.anios, form?.anio]);

  const rotacionComparacionA =
    rotacionesComparables.find(
      (rotacion) => Number(rotacion.anio) === Number(anioComparacionA)
    ) ?? null;

  const rotacionComparacionB =
    rotacionesComparables.find(
      (rotacion) => Number(rotacion.anio) === Number(anioComparacionB)
    ) ?? null;

  const mapaAsignaciones = useMemo(
    () => indexarAsignaciones(asignacionesGlobales),
    [asignacionesGlobales]
  );

  const conflictos = useMemo(
    () =>
      form
        ? validarConflictosFormulario({
            eventos: form.eventos,
            mapaAsignaciones,
            rotacionIdActual: form._id,
          })
        : [],
    [form, mapaAsignaciones]
  );

  const conflictosPorEvento = useMemo(
    () =>
      new Map(
        conflictos
          .filter((conflicto) => conflicto.localId)
          .map((conflicto) => [conflicto.localId, conflicto])
      ),
    [conflictos]
  );

  const hayConflictos = conflictos.length > 0;

  const gruposTrabajadores = useMemo(
    () =>
      agruparTrabajadoresPorArea(
        personasTodas,
        grupos,
        grupoId
      ),
    [personasTodas, grupos, grupoId]
  );

  const totalOtrasAreas = useMemo(
    () =>
      personasTodas.filter(
        (persona) =>
          String(areaDePersona(persona, grupos).id) !== String(grupoId)
      ).length,
    [personasTodas, grupos, grupoId]
  );

  const destinoSugerencia = form
    ? form._id
      ? Number(form.anio) + 1
      : Number(form.anio)
    : ANIO_ACTUAL + 1;

  const eventosSugerencia = useMemo(() => {
    if (!form) return [];
    return copiarEventosAnioAnterior(form, destinoSugerencia);
  }, [form, destinoSugerencia]);

  const historialSugerencia = useMemo(() => {
    if (!form) return [];

    const base = historial.filter(
      (rotacion) =>
        Number(rotacion.anio) < destinoSugerencia &&
        String(rotacion._id) !== String(form._id)
    );

    // La rotación actual (guardada o borrador) es el historial más reciente
    // para sugerir el año siguiente.
    if (Number(form.anio) < destinoSugerencia) {
      base.push({
        ...form,
        _id: form._id ?? "rotacion-actual",
        anio: Number(form.anio),
        eventos: form.eventos,
      });
    }

    return base;
  }, [historial, form, destinoSugerencia]);

  const rotacionSiguiente = useMemo(
    () =>
      rotaciones.find(
        (rotacion) =>
          claveDeRotacion(rotacion) === claveActual &&
          Number(rotacion.anio) === destinoSugerencia
      ) ?? null,
    [rotaciones, claveActual, destinoSugerencia]
  );

  const sugerencias = useMemo(() => {
    if (!form || eventosSugerencia.length === 0) return {};

    return construirSugerencia({
      eventos: eventosSugerencia,
      historial: historialSugerencia,
      trabajadores: personas,
      anioDestino: destinoSugerencia,
      estaDisponible: (trabajadorId, evento) =>
        !buscarConflictoAsignacion({
          mapaAsignaciones,
          trabajadorId,
          fecha: evento.fecha,
          rotacionIdActual:
            destinoSugerencia === Number(form.anio)
              ? form._id
              : rotacionSiguiente?._id,
        }),
    });
  }, [
    form,
    eventosSugerencia,
    historialSugerencia,
    personas,
    mapaAsignaciones,
    destinoSugerencia,
    rotacionSiguiente?._id,
  ]);

  const sugerenciasVisibles = useMemo(
    () =>
      Object.values(sugerencias).filter((sugerencia) =>
        eventosSugerencia.some(
          (evento) => claveEvento(evento) === sugerencia.clave
        )
      ),
    [sugerencias, eventosSugerencia]
  );

  const eventoSeleccionado =
    form?.eventos.find(
      (evento) => evento._localId === eventoSeleccionadoId
    ) ?? null;

  const cargarGrupos = useCallback(async () => {
    try {
      const listado = await groupsApi.getAll();
      setGrupos(Array.isArray(listado) ? listado : []);
    } catch (error) {
      toast.error(error?.message || "No se pudieron cargar los grupos");
    }
  }, []);

  useEffect(() => {
    cargarGrupos();
  }, [cargarGrupos]);

  useEffect(() => {
    if (!grupoId && grupos.length > 0) {
      setGrupoId(String(grupos[0]._id));
    }
  }, [grupos, grupoId]);

  useEffect(() => {
    if (!grupoId) return undefined;

    let activo = true;
    setCargando(true);

    Promise.all([
      specialRotationsApi.getByGroup(grupoId),
      payrollApi.getByGroup(grupoId).catch(() => []),
      payrollApi.getAll().catch(() => []),
      specialRotationsApi
        .getAsignaciones()
        .then((lista) => {
          if (activo) setAsignacionesError(false);
          return lista;
        })
        .catch(() => {
          if (activo) setAsignacionesError(true);
          return [];
        }),
      specialRotationsApi.getAll().catch(() => []),
    ])
      .then(([
        rotacionesCargadas,
        personasCargadas,
        personasTodasCargadas,
        asignacionesCargadas,
        rotacionesGlobalesCargadas,
      ]) => {
        if (!activo) return;

        const listaRotaciones = Array.isArray(rotacionesCargadas)
          ? rotacionesCargadas
          : [];
        const listaPersonas = filterBalancerUsers(personasCargadas).sort(
          (a, b) => {
            const activoA = a?.activo === false ? 1 : 0;
            const activoB = b?.activo === false ? 1 : 0;
            if (activoA !== activoB) return activoA - activoB;
            return nombrePersona(a).localeCompare(nombrePersona(b), "es");
          }
        );
        const listaPersonasTodasBrutas = filterBalancerUsers(
          personasTodasCargadas
        );
        const listaPersonasTodas =
          listaPersonasTodasBrutas.length > 0
            ? listaPersonasTodasBrutas.sort((a, b) => {
                const activoA = a?.activo === false ? 1 : 0;
                const activoB = b?.activo === false ? 1 : 0;
                if (activoA !== activoB) return activoA - activoB;
                return nombrePersona(a).localeCompare(
                  nombrePersona(b),
                  "es"
                );
              })
            : listaPersonas;

        setRotaciones(listaRotaciones);
        setRotacionesGlobales(
          Array.isArray(rotacionesGlobalesCargadas)
            ? rotacionesGlobalesCargadas
            : []
        );
        setPersonas(listaPersonas);
        setPersonasTodas(listaPersonasTodas);
        setAsignacionesGlobales(
          Array.isArray(asignacionesCargadas) ? asignacionesCargadas : []
        );

        const inicial = elegirInicial(listaRotaciones);
        if (inicial) {
          setForm(inicial.formulario);
          setMesCalendario(inicial.mes);
          setMesComparacion(inicial.mes);
          setAnioComparacionB(Number(inicial.formulario.anio));
          const anteriores = aniosDe(
            listaRotaciones.filter(
              (rotacion) =>
                claveDeRotacion(rotacion) ===
                claveDeRotacion(inicial.formulario)
            )
          ).filter((anio) => anio < Number(inicial.formulario.anio));
          setAnioComparacionA(
            anteriores.length > 0
              ? Math.max(...anteriores)
              : Number(inicial.formulario.anio) - 1
          );
        } else {
          setForm(null);
          setAnioComparacionA(ANIO_ACTUAL - 1);
          setAnioComparacionB(ANIO_ACTUAL);
        }

        setDirty(false);
        setEventoSeleccionadoId(null);
        setActualizacionPendiente(false);
      })
      .catch((error) => {
        if (!activo) return;
        toast.error(
          error?.message || "No se pudieron cargar las rotaciones especiales"
        );
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [grupoId]);

  useEffect(() => {
    if (!form?.anio) {
      setFestivos([]);
      return undefined;
    }

    let activo = true;
    const anio = Number(form.anio);

    Promise.all([
      holidaysApi.getByYear(anio).catch(() => []),
      holidaysApi.getByYear(anio + 1).catch(() => []),
    ])
      .then(([actuales, siguientes]) => {
        if (!activo) return;
        setFestivos([
          ...(Array.isArray(actuales) ? actuales : []),
          ...(Array.isArray(siguientes) ? siguientes : []),
        ]);
      })
      .catch(() => {
        if (activo) setFestivos([]);
      });

    return () => {
      activo = false;
    };
  }, [form?.anio]);

  const recargarRotaciones = useCallback(
    async (publicar = false) => {
      if (!grupoId) return [];

      try {
        const cargadas = await specialRotationsApi.getByGroup(grupoId);
        const lista = Array.isArray(cargadas) ? cargadas : [];
        setRotaciones(lista);

        if (publicar) toast.success("Rotaciones actualizadas");
        return lista;
      } catch (error) {
        toast.error(error?.message || "No se pudieron actualizar las rotaciones");
        return [];
      }
    },
    [grupoId]
  );

  const recargarAsignaciones = useCallback(async () => {
    try {
      const cargadas = await specialRotationsApi.getAsignaciones();
      setAsignacionesGlobales(Array.isArray(cargadas) ? cargadas : []);
      setAsignacionesError(false);
      return Array.isArray(cargadas) ? cargadas : [];
    } catch {
      setAsignacionesError(true);
      return [];
    }
  }, []);

  const recargarGlobales = useCallback(async () => {
    try {
      const cargadas = await specialRotationsApi.getAll();
      const lista = Array.isArray(cargadas) ? cargadas : [];
      setRotacionesGlobales(lista);
      return lista;
    } catch {
      return [];
    }
  }, []);

  const recargarRealtime = useCallback(async () => {
    if (!grupoId) return;

    try {
      const [cargadas] = await Promise.all([
        specialRotationsApi.getByGroup(grupoId),
        recargarAsignaciones(),
        recargarGlobales(),
      ]);
      const lista = Array.isArray(cargadas) ? cargadas : [];
      setRotaciones(lista);

      if (dirty) {
        setActualizacionPendiente(true);
      }
    } catch {
      /* La recarga manual sigue disponible */
    }
  }, [grupoId, dirty, recargarAsignaciones, recargarGlobales]);

  useRealtimeEvent("special-rotations:changed", recargarRealtime);

  const confirmarDescarte = async () => {
    if (!dirty) return true;

    const resultado = await Swal.fire({
      icon: "question",
      title: "¿Descartar los cambios?",
      text: "La rotación tiene cambios sin guardar.",
      showCancelButton: true,
      confirmButtonText: "Sí, descartar",
      cancelButtonText: "Seguir editando",
      confirmButtonColor: "#EB464B",
      cancelButtonColor: "#00094B",
      reverseButtons: true,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    return resultado.isConfirmed;
  };

  const aplicarComparacion = (
    anio,
    lista = rotaciones,
    clave = claveActual
  ) => {
    const destino = Number(anio);
    const anteriores = aniosDe(
      lista.filter((rotacion) => claveDeRotacion(rotacion) === clave)
    ).filter((anioDisponible) => anioDisponible < destino);

    setAnioComparacionB(destino);
    setAnioComparacionA(
      anteriores.length > 0 ? Math.max(...anteriores) : destino - 1
    );
  };

  const abrirRotacion = (clave, anio) => {
    const destino = Number(anio);
    const rotacion = rotaciones.find(
      (item) =>
        claveDeRotacion(item) === clave &&
        Number(item.anio) === destino
    );
    const nombre =
      rotacion?.nombre ??
      nombresDisponibles.find((item) => item.clave === clave)?.nombre ??
      form?.nombre ??
      "";

    const siguiente = rotacion
      ? crearFormularioDesde(rotacion)
      : crearBorrador(nombre, destino);

    setForm(siguiente);
    setDirty(false);
    setEventoSeleccionadoId(null);
    setMesCalendario(mesInicial(siguiente));
    setMesComparacion(mesInicial(siguiente));
    aplicarComparacion(destino, rotaciones, clave);
  };

  const cambiarGrupo = async (event) => {
    const siguiente = event.target.value;
    if (String(siguiente) === String(grupoId)) return;
    if (!(await confirmarDescarte())) return;

    setGrupoId(siguiente);
    setRotaciones([]);
    setPersonas([]);
    setForm(null);
    setCargando(true);
  };

  const seleccionarNombre = async (event) => {
    const clave = event.target.value;
    if (!clave || clave === claveActual) return;
    if (!(await confirmarDescarte())) return;

    const anios = aniosDe(
      rotaciones.filter(
        (rotacion) => claveDeRotacion(rotacion) === clave
      )
    );
    const anioBase =
      form && anios.includes(Number(form.anio))
        ? Number(form.anio)
        : Math.max(...anios, ANIO_ACTUAL);

    abrirRotacion(clave, anioBase);
  };

  const seleccionarAnio = async (event) => {
    const siguiente = Number(event.target.value);
    if (!Number.isFinite(siguiente) || siguiente === Number(form?.anio)) return;
    if (!(await confirmarDescarte())) return;

    abrirRotacion(claveActual, siguiente);
  };

  const actualizarNombre = (valor) => {
    setForm((previo) => ({
      ...previo,
      nombre: valor,
      clave: claveRotacion(valor),
    }));
    setDirty(true);
  };

  const actualizarEvento = (localId, campo, valor) => {
    setForm((previo) => ({
      ...previo,
      eventos: previo.eventos.map((evento) => {
        if (evento._localId !== localId) return evento;

        const siguiente = { ...evento, [campo]: valor };

        if (campo === "etiqueta" || campo === "fecha") {
          siguiente.clave = claveEvento(siguiente);
        }

        if (campo === "trabajadorId") {
          const persona =
            personasTodas.find(
              (item) => String(item._id) === String(valor)
            ) ||
            (String(evento.trabajadorId) === String(valor) && valor
              ? {
                  _id: evento.trabajadorId,
                  nombres: evento.trabajadorNombre,
                  apellidos: "",
                  grupoID: evento.trabajadorGrupoId,
                  grupo: evento.trabajadorGrupoNombre,
                  activo: false,
                }
              : null);

          if (persona) {
            const area = areaDePersona(persona, grupos);
            siguiente.trabajadorNombre = nombrePersona(persona);
            siguiente.trabajadorGrupoId = area.id;
            siguiente.trabajadorGrupoNombre = area.nombre;
          } else {
            siguiente.trabajadorNombre = "";
            siguiente.trabajadorGrupoId = "";
            siguiente.trabajadorGrupoNombre = "";
          }
        }

        return siguiente;
      }),
    }));
    setDirty(true);
  };

  const agregarEvento = (fecha = null, etiqueta = "") => {
    if (!puedeGestionar || !form) return;

    const nuevo = crearEventoVacio(fecha, etiqueta);
    setForm((previo) => ({
      ...previo,
      eventos: [...previo.eventos, nuevo],
    }));
    setEventoSeleccionadoId(nuevo._localId);
    setDirty(true);
  };

  const eliminarEvento = (localId) => {
    if (!puedeGestionar || !form) return;

    setForm((previo) => ({
      ...previo,
      eventos: previo.eventos.filter(
        (evento) => evento._localId !== localId
      ),
    }));
    if (eventoSeleccionadoId === localId) setEventoSeleccionadoId(null);
    setDirty(true);
  };

  const manejarDiaCalendario = (fecha, eventosDia) => {
    if (!puedeGestionar || !form) return;

    if (eventosDia.length > 0) {
      const seleccionado = form.eventos.find(
        (evento) =>
          claveDiaCalendario(evento.fecha) === claveDiaCalendario(fecha) &&
          claveEvento(evento) === claveEvento(eventosDia[0])
      );
      setEventoSeleccionadoId(
        seleccionado?._localId ?? eventosDia[0]?._localId ?? null
      );
      return;
    }

    agregarEvento(fecha);
  };

  const manejarEventoCalendario = (evento) => {
    setEventoSeleccionadoId(evento?._localId ?? null);
  };

  const manejarEventoComparacion = async (evento) => {
    await Swal.fire({
      icon: "info",
      title: evento?.etiqueta || "Evento",
      html: `
        <p><b>Fecha:</b> ${formatearFechaCorta(evento?.fecha)}</p>
        <p><b>Trabajador:</b> ${escaparHtml(evento?.trabajadorNombre || "Sin asignar")}</p>
        <p><b>Notas:</b> ${escaparHtml(evento?.notas || "Sin notas")}</p>
      `,
      confirmButtonText: "Cerrar",
      footer: "<h6>Gestión Manager Citytv</h6>",
    });
  };

  const crearRotacion = async () => {
    if (!puedeGestionar) return;
    if (!grupoId) {
      toast.error("Seleccione un grupo primero");
      return;
    }
    if (!(await confirmarDescarte())) return;

    const resultado = await Swal.fire({
      title: "Nueva rotación especial",
      input: "text",
      inputValue:
        form?.nombre || nombresDisponibles[0]?.nombre || "Fin de año",
      inputLabel:
        "Nombre de la rotación (puede reutilizar uno existente de otra área)",
      inputPlaceholder: "Fin de año",
      showCancelButton: true,
      confirmButtonText: "Crear",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#00094B",
      cancelButtonColor: "#EB464B",
      reverseButtons: true,
      inputValidator: (valor) =>
        !String(valor ?? "").trim()
          ? "El nombre de la rotación es obligatorio"
          : undefined,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    if (!resultado.isConfirmed) return;

    const nombre = String(resultado.value).trim();
    const clave = claveRotacion(nombre);
    const anio = Number(form?.anio ?? ANIO_ACTUAL);
    const existente = rotaciones.find(
      (rotacion) =>
        claveDeRotacion(rotacion) === clave &&
        Number(rotacion.anio) === anio
    );

    if (existente) {
      toast.error(`La rotación "${nombre}" ya existe para ${anio}`);
      abrirRotacion(clave, anio);
      return;
    }

    const borrador = crearBorrador(nombre, anio);
    setForm(borrador);
    setDirty(true);
    setEventoSeleccionadoId(null);
    setMesCalendario(11);
    setMesComparacion(11);
    aplicarComparacion(anio, rotaciones, clave);
  };

  const validarFormulario = () => {
    if (!form?.nombre?.trim()) {
      toast.error("El nombre de la rotación es obligatorio");
      return false;
    }
    if (form.eventos.length === 0) {
      toast.error("Agregue al menos un evento o día especial");
      return false;
    }

    const claves = new Set();

    for (const evento of form.eventos) {
      if (!evento.etiqueta?.trim()) {
        toast.error("Todos los eventos deben tener una etiqueta");
        return false;
      }
      if (!parseFecha(evento.fecha)) {
        toast.error(`El evento "${evento.etiqueta}" no tiene una fecha válida`);
        return false;
      }

      const clave = claveEvento(evento);
      if (claves.has(clave)) {
        toast.error(`El evento "${evento.etiqueta}" está repetido`);
        return false;
      }
      claves.add(clave);
    }

    if (conflictos.length > 0) {
      toast.error(conflictos[0].mensaje);
      return false;
    }

    return true;
  };

  const guardar = async () => {
    if (!puedeGestionar || !form || !grupoId || !validarFormulario()) {
      return;
    }

    setGuardando(true);
    try {
      const payload = {
        grupoId,
        anio: Number(form.anio),
        nombre: form.nombre.trim(),
        eventos: form.eventos.map((evento) => ({
          etiqueta: evento.etiqueta.trim(),
          fecha: fechaAInput(evento.fecha),
          trabajadorId: evento.trabajadorId || null,
          notas: String(evento.notas ?? "").trim(),
        })),
      };

      const guardada = form._id
        ? await specialRotationsApi.update(form._id, {
            ...payload,
            revision: form.revision,
          })
        : await specialRotationsApi.create(payload);

      setRotaciones((previas) => {
        const sinActual = previas.filter(
          (rotacion) => String(rotacion._id) !== String(guardada._id)
        );
        return [...sinActual, guardada];
      });

      const siguiente = crearFormularioDesde(guardada);
      setForm(siguiente);
      setDirty(false);
      setEventoSeleccionadoId(null);
      setMesCalendario(mesInicial(siguiente));
      setMesComparacion(mesInicial(siguiente));
      aplicarComparacion(
        Number(guardada.anio),
        [...rotaciones.filter((r) => String(r._id) !== String(guardada._id)), guardada],
        claveRotacion(guardada.nombre)
      );
      await recargarAsignaciones();
      await recargarGlobales();
      toast.success(
        form._id
          ? "Rotación especial actualizada"
          : "Rotación especial creada"
      );
    } catch (error) {
      if (
        error?.status === 409 ||
        error?.response?.status === 409
      ) {
        await recargarAsignaciones();
      }
      toast.error(error?.message || "No se pudo guardar la rotación");
    } finally {
      setGuardando(false);
    }
  };

  const eliminarRotacion = async () => {
    if (!puedeGestionar || !form?._id) {
      toast.error("Seleccione una rotación guardada para eliminarla");
      return;
    }

    const resultado = await Swal.fire({
      icon: "warning",
      title: "¿Eliminar la rotación especial?",
      text: `Se eliminará "${form.nombre}" de ${form.anio}.`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#EB464B",
      cancelButtonColor: "#00094B",
      reverseButtons: true,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    if (!resultado.isConfirmed) return;

    try {
      await specialRotationsApi.remove(form._id);
      const cargadas = await recargarRotaciones();
      const inicial = elegirInicial(cargadas);
      if (inicial) {
        setForm(inicial.formulario);
        setMesCalendario(inicial.mes);
        setMesComparacion(inicial.mes);
        aplicarComparacion(
          Number(inicial.formulario.anio),
          cargadas,
          claveDeRotacion(inicial.formulario)
        );
      } else {
        setForm(null);
      }
      setDirty(false);
      setEventoSeleccionadoId(null);
      await recargarAsignaciones();
      await recargarGlobales();
      toast.success("Rotación especial eliminada");
    } catch (error) {
      toast.error(error?.message || "No se pudo eliminar la rotación");
    }
  };

  const importarFestivos = () => {
    if (!puedeGestionar || !form) return;

    const nuevos = eventosDesdeFestivos(festivos, form.anio);
    if (nuevos.length === 0) {
      toast.error("No hay festivos de fin de año registrados para ese período");
      return;
    }

    const existentes = new Set(
      form.eventos.map(
        (evento) => `${claveDiaCalendario(evento.fecha)}|${claveEvento(evento)}`
      )
    );

    const agregados = nuevos
      .filter(
        (evento) =>
          !existentes.has(
            `${claveDiaCalendario(evento.fecha)}|${claveEvento(evento)}`
          )
      )
      .map((evento) => ({
        ...evento,
        _localId: nuevoIdLocal(),
      }));

    if (agregados.length === 0) {
      toast("Los festivos de fin de año ya están en la rotación");
      return;
    }

    setForm((previo) => ({
      ...previo,
      eventos: [...previo.eventos, ...agregados],
    }));
    setDirty(true);
    toast.success(`${agregados.length} festivo(s) agregado(s)`);
  };

  const copiarAnioAnterior = async () => {
    if (!puedeGestionar || !form) return;

    const anterior = historial
      .filter((rotacion) => Number(rotacion.anio) < Number(form.anio))
      .sort((a, b) => Number(b.anio) - Number(a.anio))[0];

    if (!anterior) {
      toast.error("No hay una rotación anterior para copiar");
      return;
    }

    if (form.eventos.length > 0) {
      const resultado = await Swal.fire({
        icon: "question",
        title: "¿Reemplazar los eventos actuales?",
        text: `Se copiarán los eventos de ${anterior.anio} y se limpiarán los responsables.`,
        showCancelButton: true,
        confirmButtonText: "Sí, copiar",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#00094B",
        cancelButtonColor: "#EB464B",
        reverseButtons: true,
        footer: "<h6>Gestión Manager Citytv</h6>",
      });
      if (!resultado.isConfirmed) return;
    }

    const copiados = copiarEventosAnioAnterior(anterior, form.anio).map(
      (evento) => ({
        ...evento,
        _localId: nuevoIdLocal(),
      })
    );

    setForm((previo) => ({ ...previo, eventos: copiados }));
    setDirty(true);
    setEventoSeleccionadoId(null);
    toast.success(`Eventos de ${anterior.anio} copiados`);
  };

  const reutilizarDeOtraArea = async () => {
    if (!puedeGestionar || !form) return;

    if (fuentesReutilizables.length === 0) {
      toast.error("No hay otra área con una rotación de ese nombre");
      return;
    }

    const opciones = Object.fromEntries(
      fuentesReutilizables.map((rotacion) => [
        String(rotacion._id),
        `${rotacion.grupoNombre || "Otra área"} · ${rotacion.nombre} (${rotacion.anio})`,
      ])
    );

    const resultado = await Swal.fire({
      icon: "question",
      title: "Reutilizar eventos de otra área",
      text:
        form.eventos.length > 0
          ? "Se reemplazarán los eventos actuales y se limpiarán los responsables."
          : "Se copiarán las fechas y etiquetas de la otra área sin responsables.",
      input: "select",
      inputOptions: opciones,
      inputPlaceholder: "Seleccione la rotación de origen",
      showCancelButton: true,
      confirmButtonText: "Copiar eventos",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#00094B",
      cancelButtonColor: "#EB464B",
      reverseButtons: true,
      inputValidator: (valor) =>
        !valor ? "Seleccione una rotación de origen" : undefined,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    if (!resultado.isConfirmed) return;

    const origen = fuentesReutilizables.find(
      (rotacion) => String(rotacion._id) === String(resultado.value)
    );
    if (!origen) return;

    const copiados = copiarEventosAnioAnterior(origen, form.anio).map(
      (evento) => ({
        ...evento,
        _localId: nuevoIdLocal(),
      })
    );

    if (copiados.length === 0) {
      toast.error("La rotación de origen no tiene eventos para copiar");
      return;
    }

    setForm((previo) => ({ ...previo, eventos: copiados }));
    setDirty(true);
    setEventoSeleccionadoId(null);
    toast.success(
      `Eventos de ${origen.grupoNombre || "otra área"} copiados. Asigne los responsables.`
    );
  };

  const aplicarTrabajadorSugerido = (evento, sugerencia) => {
    if (!sugerencia) return evento;

    const persona = personas.find(
      (item) => idPersona(item) === sugerencia.trabajadorId
    );
    const area = persona
      ? areaDePersona(persona, grupos)
      : { id: "", nombre: "" };

    return {
      ...evento,
      trabajadorId: sugerencia.trabajadorId,
      trabajadorNombre: sugerencia.trabajadorNombre,
      trabajadorGrupoId: area.id,
      trabajadorGrupoNombre: area.nombre,
    };
  };

  /**
   * Aplica la sugerencia al borrador actual (cuando el año seleccionado aún
   * no está guardado) o prepara el borrador del año siguiente.
   */
  const prepararSugerencia = async () => {
    if (!puedeGestionar || !form || sugerenciasVisibles.length === 0) return;

    const mismoAnio = destinoSugerencia === Number(form.anio);

    if (mismoAnio) {
      setForm((previo) => ({
        ...previo,
        eventos: previo.eventos.map((evento) =>
          aplicarTrabajadorSugerido(
            evento,
            sugerencias[claveEvento(evento)]
          )
        ),
      }));
      setDirty(true);
      toast.success("Sugerencias aplicadas al borrador. Revise y guarde.");
      return;
    }

    let siguienteForm;

    if (rotacionSiguiente) {
      const resultado = await Swal.fire({
        icon: "question",
        title: `Ya existe la rotación de ${destinoSugerencia}`,
        text: `Se abrirá "${rotacionSiguiente.nombre}" de ${destinoSugerencia} y se aplicará la sugerencia a los eventos que coincidan.`,
        showCancelButton: true,
        confirmButtonText: "Abrir y aplicar",
        cancelButtonText: "Cancelar",
        confirmButtonColor: "#00094B",
        cancelButtonColor: "#EB464B",
        reverseButtons: true,
        footer: "<h6>Gestión Manager Citytv</h6>",
      });

      if (!resultado.isConfirmed) return;

      siguienteForm = crearFormularioDesde(rotacionSiguiente);
      siguienteForm = {
        ...siguienteForm,
        eventos: siguienteForm.eventos.map((evento) =>
          aplicarTrabajadorSugerido(
            evento,
            sugerencias[claveEvento(evento)]
          )
        ),
      };
    } else {
      siguienteForm = {
        ...crearBorrador(form.nombre, destinoSugerencia),
        eventos: eventosSugerencia.map((evento) => {
          const conTrabajador = aplicarTrabajadorSugerido(
            evento,
            sugerencias[claveEvento(evento)]
          );

          return {
            ...conTrabajador,
            _localId: nuevoIdLocal(),
            trabajadorGrupoId: conTrabajador.trabajadorGrupoId ?? "",
            trabajadorGrupoNombre:
              conTrabajador.trabajadorGrupoNombre ?? "",
          };
        }),
      };
    }

    setForm(siguienteForm);
    setDirty(true);
    setEventoSeleccionadoId(null);
    setMesCalendario(mesInicial(siguienteForm));
    setMesComparacion(mesInicial(siguienteForm));
    aplicarComparacion(destinoSugerencia, rotaciones, claveActual);
    toast.success(
      `Borrador de ${destinoSugerencia} preparado. Revise y guarde.`
    );
  };

  const aplicarCambiosExternos = async () => {
    const cargadas = await recargarRotaciones();
    await recargarAsignaciones();
    await recargarGlobales();
    if (form?._id) {
      const actual = cargadas.find(
        (rotacion) => String(rotacion._id) === String(form._id)
      );
      if (actual) {
        setForm(crearFormularioDesde(actual));
        setDirty(false);
      }
    }
    setActualizacionPendiente(false);
  };

  /** Grupos de trabajadores con el área visible; incluye históricos. */
  const gruposTrabajadoresParaEvento = (evento) => {
    const gruposBase = gruposTrabajadores.map((grupo) => ({
      ...grupo,
      personas: [...grupo.personas],
    }));

    let areaActual = gruposBase.find(
      (grupo) => String(grupo.id) === String(grupoId)
    );

    if (!areaActual) {
      areaActual = {
        id: String(grupoId),
        nombre: grupoActual?.nombre || "Grupo actual",
        orden: 0,
        personas: [],
      };
      gruposBase.unshift(areaActual);
    }

    const existe = gruposBase.some((grupo) =>
      grupo.personas.some(
        (persona) => idPersona(persona) === String(evento.trabajadorId)
      )
    );

    if (evento.trabajadorId && !existe) {
      areaActual.personas = [
        {
          _id: evento.trabajadorId,
          nombres: evento.trabajadorNombre,
          apellidos: "",
          grupoID: evento.trabajadorGrupoId,
          grupo: evento.trabajadorGrupoNombre,
          activo: false,
        },
        ...areaActual.personas,
      ];
    }

    return gruposBase;
  };

  const areaDeEvento = (evento) => {
    const id = String(evento?.trabajadorGrupoId ?? "").trim();
    const nombre = String(evento?.trabajadorGrupoNombre ?? "").trim();

    if (id || nombre) {
      return { id, nombre: nombre || "Sin área" };
    }

    const persona = personasTodas.find(
      (item) => idPersona(item) === String(evento?.trabajadorId)
    );

    return persona
      ? areaDePersona(persona, grupos)
      : { id: "", nombre: "Sin área" };
  };

  const esSustituto = (evento) => {
    if (!evento?.trabajadorId) return false;
    const area = areaDeEvento(evento);
    if (area.id && grupoId) return String(area.id) !== String(grupoId);

    return (
      normalizarTexto(area.nombre) !==
      normalizarTexto(grupoActual?.nombre)
    );
  };

  const textoHistorialEvento = (evento) => {
    const clave = claveEvento(evento);
    const registros = historial
      .filter(
        (rotacion) =>
          Number(rotacion.anio) < Number(form?.anio) &&
          Number(rotacion.anio) >= Number(form?.anio) - 1
      )
      .flatMap((rotacion) =>
        (rotacion.eventos ?? [])
          .filter((item) => claveEvento(item) === clave)
          .map((item) => ({
            anio: Number(rotacion.anio),
            nombre: item.trabajadorNombre || "Sin asignar",
          }))
      )
      .sort((a, b) => b.anio - a.anio);

    if (registros.length === 0) return null;
    const ultimo = registros[0];
    return (
      <span className="special-rotations__historial-evento">
        {ultimo.anio === Number(form?.anio) - 1 ? "Año anterior" : "Historial"}:{" "}
        {ultimo.nombre} ({ultimo.anio})
      </span>
    );
  };

  if (cargando && grupos.length === 0) {
    return (
      <div className="special-rotations">
        <Toaster />
        <div className="special-rotations__vacio">Cargando grupos...</div>
      </div>
    );
  }

  return (
    <div className="special-rotations">
      <Toaster />

      <header className="special-rotations__topbar">
        <div className="special-rotations__filtros">
          <label className="special-rotations__campo">
            <span>Grupo</span>
            <select value={grupoId} onChange={cambiarGrupo}>
              <option value="">Seleccione un grupo</option>
              {grupos.map((grupo) => (
                <option key={grupo._id} value={grupo._id}>
                  {grupo.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="special-rotations__campo">
            <span>Rotación</span>
            <select
              value={form ? claveActual : ""}
              onChange={seleccionarNombre}
              disabled={!form && nombresDisponibles.length === 0}
            >
              <option value="">
                {nombresDisponibles.length === 0
                  ? "Sin rotaciones"
                  : "Seleccione una rotación"}
              </option>
              {nombresDisponibles.map((item) => (
                <option key={item.clave} value={item.clave}>
                  {item.nombre}
                  {item.enGrupoActual ? "" : " · otra área"}
                </option>
              ))}
            </select>
          </label>

          <label className="special-rotations__campo">
            <span>Año</span>
            <select
              value={form?.anio ?? ""}
              onChange={seleccionarAnio}
              disabled={!form}
            >
              {aniosDisponibles.map((anio) => (
                <option key={anio} value={anio}>
                  {anio}
                  {historial.some(
                    (rotacion) => Number(rotacion.anio) === Number(anio)
                  )
                    ? " (guardada)"
                    : " (nueva)"}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="special-rotations__topbar-acciones">
          {puedeGestionar && (
            <button
              type="button"
              className="special-rotations__btn special-rotations__btn--primary"
              onClick={crearRotacion}
            >
              <FiPlus /> Nueva rotación
            </button>
          )}
          <button
            type="button"
            className="special-rotations__btn special-rotations__btn--outline"
            onClick={() => recargarRotaciones(true)}
          >
            <FiRefreshCw /> Actualizar
          </button>
        </div>
      </header>

      {actualizacionPendiente && (
        <div className="special-rotations__aviso">
          <span>Hay cambios externos en estas rotaciones.</span>
          <button type="button" onClick={aplicarCambiosExternos}>
            Actualizar ahora
          </button>
        </div>
      )}

      {!grupoId && (
        <div className="special-rotations__vacio">
          Seleccione un grupo para comenzar.
        </div>
      )}

      {grupoId && !form && !cargando && (
        <div className="special-rotations__vacio">
          <FiCalendar />
          <h3>Este grupo todavía no tiene rotaciones especiales</h3>
          <p>
            Cree una nueva o reutilice un nombre existente de otra área desde
            el selector ROTACIÓN.
          </p>
          {puedeGestionar && (
            <button
              type="button"
              className="special-rotations__btn special-rotations__btn--primary"
              onClick={crearRotacion}
            >
              <FiPlus /> Crear la primera rotación
            </button>
          )}
        </div>
      )}

      {grupoId && form && (
        <>
          <div className="special-rotations__resumen">
            <div className="special-rotations__grupo">
              {grupoActual?.logo && (
                <img src={grupoActual.logo} alt={grupoActual.nombre} />
              )}
              <div>
                <strong>{grupoActual?.nombre || "Grupo"}</strong>
                <span>
                  {form._id ? "Rotación guardada" : "Rotación nueva"} ·{" "}
                  {form.anio}
                </span>
              </div>
            </div>
            <div className="special-rotations__estado">
              <span
                className={`special-rotations__chip ${
                  dirty ? "is-dirty" : "is-ok"
                }`}
              >
                {dirty ? "Cambios sin guardar" : "Guardado"}
              </span>
              {!puedeGestionar && (
                <span className="special-rotations__chip is-readonly">
                  Solo lectura
                </span>
              )}
            </div>
          </div>

          <div className="special-rotations__grid">
            <section className="special-rotations__editor">
              <header className="special-rotations__editor-cabecera">
                <label className="special-rotations__campo special-rotations__campo--nombre">
                  <span>Nombre de la rotación</span>
                  <input
                    type="text"
                    value={form.nombre}
                    onChange={(event) => actualizarNombre(event.target.value)}
                    placeholder="Ej. Fin de año"
                    disabled={!puedeGestionar}
                  />
                </label>

                <div className="special-rotations__editor-acciones">
                  {puedeGestionar && (
                    <>
                      <button
                        type="button"
                        className="special-rotations__btn special-rotations__btn--outline"
                        onClick={() => agregarEvento()}
                      >
                        <FiPlus /> Agregar evento
                      </button>
                      <button
                        type="button"
                        className="special-rotations__btn special-rotations__btn--outline"
                        onClick={importarFestivos}
                        title="Agrega diciembre del año y enero del siguiente"
                      >
                        <FiCalendar /> Importar festivos
                      </button>
                      <button
                        type="button"
                        className="special-rotations__btn special-rotations__btn--outline"
                        onClick={copiarAnioAnterior}
                      >
                        <FiCopy /> Copiar año anterior
                      </button>
                      {fuentesReutilizables.length > 0 && (
                        <button
                          type="button"
                          className="special-rotations__btn special-rotations__btn--outline"
                          onClick={reutilizarDeOtraArea}
                          title="Copia las fechas y etiquetas de la misma rotación en otra área"
                        >
                          <FiShare2 /> Reutilizar de otra área
                        </button>
                      )}
                    </>
                  )}
                </div>
              </header>

              <div className="special-rotations__tabla-scroll">
                <table className="special-rotations__tabla">
                  <thead>
                    <tr>
                      <th>Evento</th>
                      <th>Fecha</th>
                      <th>Trabajador</th>
                      <th>Notas</th>
                      <th aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {form.eventos.length === 0 && (
                      <tr>
                        <td colSpan={5} className="special-rotations__tabla-vacia">
                          Agregue los días especiales de esta rotación.
                        </td>
                      </tr>
                    )}

                    {form.eventos.map((evento) => (
                      <tr
                        key={evento._localId}
                        className={[
                          evento._localId === eventoSeleccionadoId
                            ? "is-seleccionado"
                            : "",
                          conflictosPorEvento.has(evento._localId)
                            ? "special-rotations__fila--conflicto"
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() =>
                          setEventoSeleccionadoId(evento._localId)
                        }
                      >
                        <td>
                          <input
                            type="text"
                            value={evento.etiqueta}
                            onChange={(event) =>
                              actualizarEvento(
                                evento._localId,
                                "etiqueta",
                                event.target.value
                              )
                            }
                            placeholder="Navidad, Fin de año, Reyes..."
                            disabled={!puedeGestionar}
                          />
                        </td>
                        <td>
                          <DatePicker
                            selected={parseFecha(evento.fecha)}
                            onChange={(fecha) =>
                              actualizarEvento(evento._localId, "fecha", fecha)
                            }
                            dateFormat="dd/MM/yyyy"
                            placeholderText="Seleccione fecha"
                            showMonthDropdown
                            showYearDropdown
                            dropdownMode="select"
                            disabled={!puedeGestionar}
                            className="special-rotations__fecha-input"
                          />
                        </td>
                        <td>
                          <select
                            value={evento.trabajadorId || ""}
                            onChange={(event) =>
                              actualizarEvento(
                                evento._localId,
                                "trabajadorId",
                                event.target.value
                              )
                            }
                            disabled={!puedeGestionar}
                          >
                            <option value="">Sin asignar</option>
                            {gruposTrabajadoresParaEvento(evento).map(
                              (grupo) => (
                                <optgroup
                                  key={grupo.id || grupo.nombre}
                                  label={
                                    String(grupo.id) === String(grupoId)
                                      ? `${
                                          grupoActual?.nombre ||
                                          grupo.nombre
                                        } (grupo actual)`
                                      : grupo.nombre
                                  }
                                >
                                  {grupo.personas.map((persona) => (
                                    <option
                                      key={idPersona(persona)}
                                      value={idPersona(persona)}
                                    >
                                      {nombrePersona(persona)}
                                      {persona.activo === false
                                        ? " (inactivo)"
                                        : ""}
                                    </option>
                                  ))}
                                </optgroup>
                              )
                            )}
                          </select>
                          {esSustituto(evento) && (
                            <span className="special-rotations__sustituto">
                              Sustituto de {areaDeEvento(evento).nombre}
                            </span>
                          )}
                          {conflictosPorEvento.has(evento._localId) && (
                            <span className="special-rotations__conflicto">
                              {
                                conflictosPorEvento.get(evento._localId)
                                  .mensaje
                              }
                            </span>
                          )}
                          {textoHistorialEvento(evento)}
                        </td>
                        <td>
                          <input
                            type="text"
                            value={evento.notas}
                            onChange={(event) =>
                              actualizarEvento(
                                evento._localId,
                                "notas",
                                event.target.value
                              )
                            }
                            placeholder="Observaciones"
                            disabled={!puedeGestionar}
                          />
                        </td>
                        <td>
                          {puedeGestionar && (
                            <button
                              type="button"
                              className="special-rotations__icono-peligro"
                              onClick={(event) => {
                                event.stopPropagation();
                                eliminarEvento(evento._localId);
                              }}
                              title="Eliminar evento"
                              aria-label="Eliminar evento"
                            >
                              <FiTrash2 />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <footer className="special-rotations__editor-pie">
                <div className="special-rotations__pista">
                  <FiUsers />
                  {personas.length > 0
                    ? `${personas.length} del grupo${
                        totalOtrasAreas > 0
                          ? ` · ${totalOtrasAreas} de otras áreas`
                          : ""
                      }`
                    : "El grupo no tiene personal cargado"}
                </div>

                {asignacionesError && (
                  <div className="special-rotations__aviso-mapa">
                    No se pudo verificar la disponibilidad; el servidor
                    validará al guardar.
                  </div>
                )}

                {puedeGestionar && (
                  <div className="special-rotations__guardar">
                    {form._id && (
                      <button
                        type="button"
                        className="special-rotations__btn special-rotations__btn--danger"
                        onClick={eliminarRotacion}
                      >
                        <FiTrash2 /> Eliminar rotación
                      </button>
                    )}
                    <button
                      type="button"
                      className="special-rotations__btn special-rotations__btn--primary"
                      onClick={guardar}
                      disabled={guardando || hayConflictos}
                      title={
                        hayConflictos
                          ? "Corrija los conflictos de fecha antes de guardar"
                          : undefined
                      }
                    >
                      <FiSave /> {guardando ? "Guardando..." : "Guardar"}
                    </button>
                  </div>
                )}
              </footer>
            </section>

            <aside className="special-rotations__calendario">
              <SpecialRotationCalendar
                anio={Number(form.anio)}
                eventos={form.eventos}
                trabajadores={personas}
                modo="editor"
                vista={vistaCalendario}
                mesActivo={mesCalendario}
                onMesChange={setMesCalendario}
                onVistaChange={setVistaCalendario}
                onDiaClick={manejarDiaCalendario}
                onEventoClick={manejarEventoCalendario}
                eventoSeleccionado={eventoSeleccionado}
                soloLectura={!puedeGestionar}
              />
            </aside>
          </div>

          <div className="special-rotations__analisis">
            <section className="special-rotations__panel">
              <header className="special-rotations__panel-cabecera">
                <div>
                  <h3>Comparación entre años</h3>
                  <p>Calendarios y responsables de la misma temporada.</p>
                </div>
                <div className="special-rotations__vista-toggle">
                  <button
                    type="button"
                    className={vistaComparacion === "calendario" ? "is-activa" : ""}
                    onClick={() => setVistaComparacion("calendario")}
                  >
                    Calendarios
                  </button>
                  <button
                    type="button"
                    className={vistaComparacion === "tabla" ? "is-activa" : ""}
                    onClick={() => setVistaComparacion("tabla")}
                  >
                    Tabla
                  </button>
                </div>
              </header>

              {vistaComparacion === "calendario" ? (
                <>
                  <div className="special-rotations__comparacion-selectores">
                    <label className="special-rotations__campo">
                      <span>Año A</span>
                      <select
                        value={anioComparacionA}
                        onChange={(event) =>
                          setAnioComparacionA(Number(event.target.value))
                        }
                      >
                        {aniosComparacion.map((anio) => (
                          <option key={anio} value={anio}>
                            {anio}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="special-rotations__campo">
                      <span>Año B</span>
                      <select
                        value={anioComparacionB}
                        onChange={(event) =>
                          setAnioComparacionB(Number(event.target.value))
                        }
                      >
                        {aniosComparacion.map((anio) => (
                          <option key={anio} value={anio}>
                            {anio}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="special-rotations__calendarios-comparados">
                    <SpecialRotationCalendar
                      anio={Number(anioComparacionA)}
                      eventos={rotacionComparacionA?.eventos ?? []}
                      trabajadores={personas}
                      modo="comparacion"
                      vista="mes"
                      mesActivo={mesComparacion}
                      onMesChange={setMesComparacion}
                      onEventoClick={manejarEventoComparacion}
                      soloLectura
                      titulo={`Año ${anioComparacionA}`}
                    />
                    <SpecialRotationCalendar
                      anio={Number(anioComparacionB)}
                      eventos={rotacionComparacionB?.eventos ?? []}
                      trabajadores={personas}
                      modo="comparacion"
                      vista="mes"
                      mesActivo={mesComparacion}
                      onMesChange={setMesComparacion}
                      onEventoClick={manejarEventoComparacion}
                      soloLectura
                      titulo={`Año ${anioComparacionB}`}
                    />
                  </div>
                </>
              ) : (
                <div className="special-rotations__tabla-scroll">
                  <table className="special-rotations__tabla special-rotations__tabla--comparacion">
                    <thead>
                      <tr>
                        <th>Evento</th>
                        {comparacion.anios.map((anio) => (
                          <th key={anio}>{anio}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {comparacion.filas.length === 0 && (
                        <tr>
                          <td
                            colSpan={Math.max(1, comparacion.anios.length + 1)}
                            className="special-rotations__tabla-vacia"
                          >
                            Todavía no hay eventos para comparar.
                          </td>
                        </tr>
                      )}
                      {comparacion.filas.map((fila) => (
                        <tr key={fila.clave}>
                          <td>
                            <strong>{fila.etiqueta}</strong>
                            <span className="special-rotations__fecha-celda">
                              {formatearFechaCorta(fila.fecha)}
                            </span>
                          </td>
                          {comparacion.anios.map((anio) => {
                            const celda = fila.porAnio[anio];
                            return (
                              <td key={`${fila.clave}-${anio}`}>
                                {celda ? (
                                  <>
                                    <span
                                      className={`special-rotations__responsable ${
                                        !celda.trabajadorNombre
                                          ? "is-sin-asignar"
                                          : ""
                                      }`}
                                    >
                                      {celda.trabajadorNombre || "Sin asignar"}
                                    </span>
                                    <span className="special-rotations__fecha-celda">
                                      {formatearFechaCorta(celda.fecha)}
                                    </span>
                                  </>
                                ) : (
                                  <span className="special-rotations__sin-registro">
                                    Sin registro
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="special-rotations__panel">
              <header className="special-rotations__panel-cabecera">
                <div>
                  <h3>Sugerencia para {destinoSugerencia}</h3>
                  <p>
                    {destinoSugerencia === Number(form.anio)
                      ? `Basada en años anteriores para el borrador de ${form.anio}.`
                      : `Basada en ${form.anio} y años anteriores. Evita repetir responsables y reparte la carga.`}
                  </p>
                </div>
                {puedeGestionar && sugerenciasVisibles.length > 0 && (
                  <button
                    type="button"
                    className="special-rotations__btn special-rotations__btn--outline"
                    onClick={prepararSugerencia}
                  >
                    {destinoSugerencia === Number(form.anio)
                      ? `Aplicar al borrador ${form.anio}`
                      : rotacionSiguiente
                        ? `Abrir ${destinoSugerencia} y aplicar`
                        : `Preparar ${destinoSugerencia}`}
                  </button>
                )}
              </header>

              {sugerenciasVisibles.length === 0 ? (
                <div className="special-rotations__sugerencia-vacia">
                  {eventosSugerencia.length === 0
                    ? "Agregue eventos para recibir una sugerencia."
                    : personas.length === 0
                      ? "El grupo no tiene personal activo para sugerir."
                      : "No hay historial suficiente para sugerir."}
                </div>
              ) : (
                <>
                  <ul className="special-rotations__sugerencias">
                    {sugerenciasVisibles.map((sugerencia) => {
                      const evento = eventosSugerencia.find(
                        (item) => claveEvento(item) === sugerencia.clave
                      );

                      return (
                        <li
                          key={sugerencia.clave}
                          className="special-rotations__sugerencia"
                        >
                          <div className="special-rotations__sugerencia-evento">
                            <strong>
                              {evento?.etiqueta || sugerencia.clave}
                            </strong>
                            <span>
                              {formatearFechaCorta(evento?.fecha)}
                            </span>
                          </div>
                          <div className="special-rotations__sugerencia-persona">
                            <span className="special-rotations__responsable">
                              {sugerencia.trabajadorNombre}
                            </span>
                            <span className="special-rotations__motivo">
                              {sugerencia.motivo}
                            </span>
                            {sugerencia.historial.length > 0 && (
                              <span className="special-rotations__chips">
                                {sugerencia.historial.map((item) => (
                                  <span
                                    key={`${sugerencia.clave}-${item.anio}`}
                                    className="special-rotations__chip-historial"
                                  >
                                    {item.anio}:{" "}
                                    {item.trabajadorNombre || "—"}
                                  </span>
                                ))}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="special-rotations__sugerencia-nota">
                    La sugerencia no se guarda sola: se prepara un borrador de{" "}
                    {destinoSugerencia} para revisar y guardar.
                  </p>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
