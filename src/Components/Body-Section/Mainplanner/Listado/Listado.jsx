/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable no-unused-vars */
/* ESTILOS */
import  './Listado.css'

//Imagenes 
//import savedNull from '/src/assets/save-null.png';
//import savedOk from '/src/assets/save-ok.png';
import trash from '/src/assets/trash.svg';
import flecha from '/src/assets/arrow3.svg';
import calendario from '/src/assets/calendar.webp';

/* COMPONENTES MODALES*/
import ModalPlanner2 from "../../../Modals/ModalPlanner2";


/* DEPENDENCIAS */
import {useState,useEffect,useContext,useRef,useMemo} from 'react'
import { createPortal } from 'react-dom';
import axios from 'axios';
import {toast} from 'react-hot-toast'
import { FechaBarraContext } from '../../../../context/FechaBarraProvider';
import { PronosticoContext } from '../../../../context/PronosticoTurnosProvider';
import { AuxSustitutions } from '../../../../context/AuxSustitutionsProvider';
import { realtimeSocket } from '../../../../api/realtime';
import Swal from "sweetalert2";
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import { shiftsApi } from '../../../../api/shifts';
import { substitutionsApi } from '../../../../api/substitutions';
import { isBalancerUser } from '../../../../api/payroll';
import { mismoDia } from '../../../../utils/plannerStack';
import {
  etiquetaProyeccion,
  proyectarRotacion,
} from '../../../../utils/rotationForecast';
import { useAbsencePeriods } from '../../../../Custom_Hooks/useAbsencePeriods';
import { obtenerEstadoAusencia } from '../../../../utils/absenceStatus';
import {
  mensajeReplicaNoCompatible,
  mismaClaseDia,
  origenReplicaPorDefecto,
} from '../../../../utils/replicationDayType';

/* Helpers para normalizar fechas y trabajar siempre con medianoche local */
const inicioDelDia = (fecha) => {
  const d = new Date(fecha);
  d.setHours(0, 0, 0, 0);
  return d;
};

const esFechaValida = (fecha) => {
  if (fecha === null || fecha === undefined || fecha === "") return false;
  return !Number.isNaN(new Date(fecha).getTime());
};

const isoInicioDelDia = (fecha) => inicioDelDia(fecha).toISOString();

const sumarDias = (fecha, dias) => {
  const d = inicioDelDia(fecha);
  d.setDate(d.getDate() + dias);
  return d;
};

const formatearFecha = (fecha) => {
  if (!esFechaValida(fecha)) return "—";
  return inicioDelDia(fecha).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const escaparHtml = (valor) =>
  String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");


export default function Listado() {
  /* estado para la ventana modal1 */
  const [modal2, setModal2] = useState(false);

  //Estados para la Data de groups
  const [data, setData] = useState([]);
  const [data1, setData1] = useState([]);
  const [data2, setData2] = useState([]);
  const [data3, setData3] = useState([]);
  const [data4, setData4] = useState([]);
  const [data5, setData5] = useState([]);
  const [data6, setData6] = useState([]);
  const [data7, setData7] = useState([]);
  const [data8, setData8] = useState([]);
  const [data9, setData9] = useState([]);
  const [data10, setData10] = useState([]);
  const [data11, setData11] = useState([]);
  const [data12, setData12] = useState([]);
  const [data13, setData13] = useState([]);
  const [data14, setData14] = useState([]);
  const [data15, setData15] = useState([]);
  //Estados para replicar / limpiar la programación del día
  const [turnosOrigen, setTurnosOrigen] = useState([]);
  const [cargandoOrigen, setCargandoOrigen] = useState(false);
  const [replicando, setReplicando] = useState(false);
  const [limpiando, setLimpiando] = useState(false);
  const [guardandoSustitucion, setGuardandoSustitucion] = useState(false);
  
  

  const [saved, setSaved] = useState(false);
  const [semanasP, setSemanasP] = useState("----------");
  const [informador, setInformador] = useState(0);

  const [idGp, setIdGp] = useState("----------");
  const [nombreGrupo, setNombreGrupo] = useState("----------");
  const [logoGrupo, setLogoGrupo] = useState("/src/assets/Default.svg");

  //Estado para la persona seleccionada
  const [selectPerson, setSelectPerson] = useState("-----");

  //Estado para guardar el id de la persona seleccionada, para usarlo en el momento de actualizacion o eliminacion
  const [selectPersonId, setSelectPersonId] = useState();

  //Estado para guardar el id del grupo de  la persona seleccionada,
  const [selectPersonIdgroup, setSelectPersonIdgroup] = useState();


  //Estados para el usuario del listado izquierdo
  const [selectPersonIz, setSelectPersonIz] = useState("-----");
  const [selectPersonIdIz, setSelectPersonIdIz] = useState("-----");
  const [selectPersonGroupIz, setSelectPersonGroupIz] = useState("-----");


  //Estados para el usuario del listado derecho
  const [selectPersonDer, setSelectPersonDer] = useState("-----");
  const [selectPersonIdDer, setSelectPersonIdDer] = useState("-----");
  const [selectPersonGroupDer, setSelectPersonGroupDer] = useState("-----");

  //Estado para mostrar la ventana de copiar programacion de un dia a otro
  const [ventana, setVentana] = useState(false);
  const [starIn, setStarIn] = useState(() => sumarDias(new Date(), -1));


  //Variables 
  let auxi = 0;
  
  let idGroupGlobal = "";

  //Identificador de la última petición de turnos origen (evita respuestas viejas)
  const origenRequestRef = useRef(0);
  //Candados síncronos para impedir dobles envíos antes de que React re-renderice
  const replicandoRef = useRef(false);
  const limpiandoRef = useRef(false);
  const guardandoSustitucionRef = useRef(false);
  
  
  
  //----------------------------------------------------------------------------------------------------------
  /* CONTEXTOS*/
  const [fechaBarra,setFechaBarra] = useContext(FechaBarraContext); //Define un estado para la fecha de la barra
  const [auxiliar,setAuxiliar] = useContext(PronosticoContext); //
  const [Aux,setAux] = useContext(AuxSustitutions); // Permite avisar a la barra que debe ser actualizada

  const {
    ausencias,
    cargando: cargandoAusencias,
    error: errorAusencias,
  } = useAbsencePeriods({ refreshKey: auxiliar });

  const propsEstadoAusencia = (persona) => {
    const estado = obtenerEstadoAusencia({
      id: persona?._id,
      fecha: fechaBarra,
      ausencias,
    });

    return {
      estado,
      style: estado
        ? { backgroundColor: estado.color, color: estado.textColor }
        : undefined,
      title: estado
        ? `${estado.label} · ${formatearFecha(fechaBarra)}`
        : undefined,
    };
  };

  const turnosEnFechaDeUsuario = (idUsuario) =>
    (Array.isArray(data7) ? data7 : []).filter(
      (turno) =>
        String(turno?.ID_user) === String(idUsuario) &&
        mismoDia(turno?.Fecha_clave, fechaBarra)
    );

  //Proyección de la rotación de todo el personal para la fecha de la barra.
  //Sábado y domingo usan rotationsManagerFs; el resto, rotationsManager.
  const proyeccionesRotacion = useMemo(() => {
    const porPersona = new Map();
    let semanas = null;

    (data1 ?? []).forEach((persona) => {
      const proyeccion = proyectarRotacion({
        persona,
        rotationsManager: data2 ?? [],
        rotationsManagerFs: data5 ?? [],
        rotations: data4 ?? [],
        fecha: fechaBarra,
        grupoId: persona?.grupoID,
      });

      porPersona.set(String(persona?._id), proyeccion);

      if (semanas === null && Number.isFinite(proyeccion?.semanas)) {
        semanas = proyeccion.semanas;
      }
    });

    return { porPersona, semanas: semanas ?? 0 };
  }, [data1, data2, data4, data5, fechaBarra]);

  const estaAsignadoComoSustituto = (idUsuario) =>
    (Array.isArray(data13) ? data13 : []).some(
      (sustitucion) =>
        String(sustitucion?.ID_user_sustituto) === String(idUsuario) &&
        mismoDia(sustitucion?.Fecha_dia, fechaBarra)
    );

  //FUNCIONES
  //Funcion que obtiene la data de la api - listado de grupos
  const obtenerListadoGrupos = async () => {
    return await axios
      .get("http://localhost:3000/api/groups")
      .then((response) => setData(response.data));
  };

  //Funcion que obtiene la data de la api - todos los usuario
  const getPeople = async ()=>{
    return await axios
    .get("http://localhost:3000/api/payroll")
    .then((response) => setData1(response.data));
  };

  //Traer todos los registros de rotationsManager
const getAllRotationsManager= async () => {
    
  return await axios
    .get("http://localhost:3000/api/rotationsmanager/")
    .then((response) => setData2(response.data));
}

 //Traer Rules
 const getRules= async () => {
    
  return await axios
    .get("http://localhost:3000/api/rules/")
    .then((response) => setData3(response.data));
}

//Traer rotations
const getRotations= async () => {
    
  return await axios
    .get("http://localhost:3000/api/rotations/")
    .then((response) => setData4(response.data));
}

//Traer todos los registros de rotationsManagerFS
const getAllRotationsManagerFS= async () => {
    
  return await axios
    .get("http://localhost:3000/api/rotationsmanager-fs/")
    .then((response) => setData5(response.data));
}

//Traer todos los registros de rotationsManager que sean de un grupo especifico y turno fijo
const getAllRotationsManagerFijos= async (idGrupo) => {
    
  return await axios
    .get("http://localhost:3000/api/rotationsmanager/fijos/"+idGrupo)
    .then((response) => setData6(response.data));
}

//Funcion que obtiene la data de la api - listado de turnos segun id y fecha especifica
const obtenerListadoTurnosFull = async () => {
  return await axios
    .get("http://localhost:3000/api/shifts/full")
    .then((response) => setData7(response.data));
};

//Trae todos los programas definidos en el sistema
const obtenerListadoPrograms = async () => {
  return await axios
    .get("http://localhost:3000/api/programs")
    .then((response) => setData8(response.data));
};

 //Traer todos los registros Stacks
 const getAllStacks= async () => {
    
  return await axios
    .get("http://localhost:3000/api/stacks/")
    .then((response) => setData9(response.data));
}

 //Funcion que obtiene la data de la api - listado de grupos
 const obtenerListadoGrupos2 = async () => {
  return await axios
    .get("http://localhost:3000/api/groups")
    .then((response) => setData10(response.data));
};

//Funcion que obtiene la data de la api - listado Substitutions
const getSubstitutions = async () => {
  return await axios
    .get("http://localhost:3000/api/substitutions/")
    .then((response) => setData13(response.data));
};

//Funcion que obtiene la data de la api - Programmers
const getProgrammers = async () => {
  return await axios
    .get("http://localhost:3000/api/programmer/",
    {
      params:{
        fecha: fechaBarra,
        soloAprobados: true,
      }
    })
    .then((response) => setData15(response.data));
};

//Funcion que obtiene los turnos de un día específico (medianoche local)
const fetchTurnosDia = async (fecha) => {
  const data = await shiftsApi.getDayKey({
    params: {
      daykey: isoInicioDelDia(fecha),
    },
  });

  return Array.isArray(data) ? data : [];
};



//FUNCIONES
//----------------------------------------------------------------------------------------------------------------------------------------
const save = ()=>{
  setSaved(!saved);
}


//----------------------------------------------------------------------------------------------------------------------------------------
//END-FUNCIONES


 //La proyección ya distingue entre semana y fin de semana, y nunca es undefined.
 const Pronostico = (PAYROLLID) =>
   etiquetaProyeccion(
     proyeccionesRotacion.porPersona.get(String(PAYROLLID))
   );
/* END - OPERACIONES PARA LA GESTION DE TURNOS  */
 /* ********************************************************************************************************************* */

 const getColorPrimary = (nombreEvent)=>{
  let color;

    data8?.map((programas)=>(
      programas._id == nombreEvent && (color = programas.Color)
    ))

    return color;
 }

 const getColorProgrammer = (nombreEvent)=>{
  let color;

    data15?.map((programmers)=>(
      programmers._id == nombreEvent && (color = programmers.Color)
    ))

    return color;
 }


 const getNombre = (nombreEvent)=>{
  let nombre;

    data8?.map((programas)=>(
      programas._id == nombreEvent && (nombre = programas.nombre)
    ))

    return nombre;
 }

 const getNombreProgrammer = (nombreEvent)=>{
  let nombreProgrammer;

    data15?.map((programmers)=>(
      programmers._id == nombreEvent && (nombreProgrammer = programmers.Nombre)
    ))

    return nombreProgrammer;
 }






  let mainColor = "white";
  let nombreEvento = "---------";
  let anchoEvent = "0";
  let inicio = 0;
  let aux=0;
  
  let horas = 0;
  let minutos = 0;

 const getDurationCustom = (idEvent) =>{

  
  data9?.map((stacks)=>(
    stacks._id == idEvent && (anchoEvent = (stacks.Duration*60)/30+"px")
  )) 

  return anchoEvent;

 }

 const getDurationCustomMain = (inicio,salida) =>{

  let diferencia;
  var fechaInicio = new Date(inicio).getTime();
  var fechaFin    = new Date(salida).getTime();

  diferencia = fechaFin - fechaInicio;
  return  ((diferencia/1000)/60)*60/30+"px";

 }

 const getDurationprogram = (start, end) =>{
  let diferencia;
  var fechaInicio = new Date(start).getTime();
  var fechaFin    = new Date(end).getTime();

  diferencia = fechaFin - fechaInicio;
  return  (diferencia/1000)/60;

}

const getDurationPGM = (idEvent) =>{
  
      let DURACION;

       data8?.map((pgm)=>(
        pgm._id == idEvent && ( DURACION = getDurationprogram(pgm.Start,pgm.End))
       ))

      return (DURACION * 60)/30 ;
       
}

const getDurationProgrammer = (start,end) =>{
  
  let diferencia;
  var fechaInicio = new Date(start).getTime();
  var fechaFin    = new Date(end).getTime();

  diferencia = fechaFin - fechaInicio;
  return  ((diferencia/1000)/60)*60/30;
   
}

const getDurationTimeOut = (id) =>{
  let DURACION;

  data9?.map((stacks)=>(
   stacks._id == id && ( DURACION = stacks.Value)
  ))

   return (DURACION * 60)/30 ;
}

const getDurationTimeOutMain = (start,end) =>{
  let diferencia;
  var fechaInicio = new Date(start).getTime();
  var fechaFin    = new Date(end).getTime();

  diferencia = fechaFin - fechaInicio;
  return  ((diferencia/1000)/60)*60/30;
}


const getHoras = (fecha) =>{

  const horas = new Date(fecha).getHours();
  return horas;
}

const getMinutes = (fecha) =>{

  const minutos = new Date(fecha).getMinutes();
  return minutos;
}


 const magic = (nombreEvent,idEvent,tipo,horaInicio,horaSalida)=>{
    //let fechaInicio = new Date(horaInicio); esto no esta haciendo nada
 

  //Primero traigo el color que le corresponde segun el id de evento y tipo
  if(tipo == "Null")
  {
      mainColor = "#747474"
  }

  else if(tipo == "Custom")
  {
      mainColor = "#0c0c0c"
  }

  else if(tipo == "Secondary")
  {
      mainColor = "#b0ffad"
  }

  else if(tipo == "Programa")
  {
      mainColor = getColorPrimary(nombreEvent);
  }

  else if(tipo == "Programmer")
  {
      mainColor = getColorProgrammer(nombreEvent);
  }

  else if(tipo == "TimeOut")
  {
      mainColor = "transparent";
      //mainColor = "red";

  }


  //procedemos a traer el nombre del evento

  if(tipo == "Null")
  {
      nombreEvento = ""
  }

  else if(tipo == "Custom")
  {
      nombreEvento = nombreEvent;
  }

  else if(tipo == "Secondary")
  {
      nombreEvento = getNombre(nombreEvent)
  }

  else if(tipo == "Programa")
  {
    nombreEvento = getNombre(nombreEvent);
  }

  else if(tipo == "TimeOut")
  {
    nombreEvento = "TimeOut";
  }

  else if(tipo == "Programmer")
  {
    nombreEvento = getNombreProgrammer(nombreEvent);
  }


  //Definimos las anchuras de cada evento segun corresponda

  if(tipo == "Null")
  {
      anchoEvent = "60px";
  }

  else if(tipo == "Custom" && idEvent != "------")
  {
    anchoEvent = getDurationCustom(idEvent);
  }

  else if(tipo == "Custom" && idEvent == "------")
  {
    anchoEvent = getDurationCustomMain(horaInicio,horaSalida);
  }

  else if(tipo == "Secondary")
  {
    anchoEvent = getDurationPGM(nombreEvent)+"px";
  }

  else if(tipo == "Programa")
  {
    anchoEvent = getDurationPGM(nombreEvent)+"px";
  }

  else if(tipo == "TimeOut" && idEvent != "------")
  {
    anchoEvent = getDurationTimeOut(idEvent)+"px";
  }

  else if(tipo == "TimeOut" && idEvent == "------")
  {
    anchoEvent = getDurationTimeOutMain(horaInicio,horaSalida)+"px";
  }

  else if(tipo == "Programmer")
  {
    anchoEvent = getDurationProgrammer(horaInicio,horaSalida)+"px";
  }


  //Por ultimo definimos la posicion con respecto a la izquierda

  horas =   getHoras(horaInicio);
  minutos = getMinutes(horaInicio);
  
  //Bloque 00
  //-----------------------------------------------------------------------------

  if(horas == 0 && minutos == 0 && aux == 0)
  {
    inicio = 0;
    aux = 1;
  }

  else if(horas == 0 && minutos == 30 && aux == 0)
  {
    inicio = 60;
    aux = 1;
  }

  //Bloque 1
  //-----------------------------------------------------------------------------

  else if(horas == 1 && minutos == 0 && aux == 0)
  {
  
    inicio = 120;
    aux = 1;
  }

  else if(horas == 1 && minutos == 30 && aux == 0)
  {
  
    inicio = 180;
    aux = 1;
  }

  //Bloque 2
  //-----------------------------------------------------------------------------

  else if(horas == 2 && minutos == 0 && aux == 0)
  {
  
    inicio = 240;
    aux = 1;
  }

  else if(horas == 2 && minutos == 30 && aux == 0)
  {
  
    inicio = 300;
    aux = 1;
  }

  //Bloque 3
  //-----------------------------------------------------------------------------

  else if(horas == 3 && minutos == 0 && aux == 0)
  {
  
    inicio = 360;
    aux = 1;
  }

  else if(horas == 3 && minutos == 30 && aux == 0)
  {
  
    inicio = 420;
    aux = 1;
  }

  //Bloque 4
  //-----------------------------------------------------------------------------

  else if(horas == 4 && minutos == 0 && aux == 0)
  {
  
    inicio = 480;
    aux = 1;
  }

  else if(horas == 4 && minutos == 30 && aux == 0)
  {
  
    inicio = 540;
    aux = 1;
  }

  //Bloque 5
  //-----------------------------------------------------------------------------

  else if(horas == 5 && minutos == 0 && aux == 0)
  {
  
    inicio = 600;
    aux = 1;
  }

  else if(horas == 5 && minutos == 30 && aux == 0)
  {
  
    inicio = 660;
    aux = 1;
  }

   //Bloque 6
  //-----------------------------------------------------------------------------

  else if(horas == 6 && minutos == 0 && aux == 0)
  {
  
    inicio = 720;
    aux = 1;
  }

  else if(horas == 6 && minutos == 30 && aux == 0)
  {
  
    inicio = 780;
    aux = 1;
  }

  //Bloque 7
  //-----------------------------------------------------------------------------

  else if(horas == 7 && minutos == 0 && aux == 0)
  {
  
    inicio = 840;
    aux = 1;
  }

  else if(horas == 7 && minutos == 30 && aux == 0)
  {
  
    inicio = 900;
    aux = 1;
  }


   //Bloque 8
  //-----------------------------------------------------------------------------

  else if(horas == 8 && minutos == 0 && aux == 0)
  {
  
    inicio = 960;
    aux = 1;
  }

  else if(horas == 8 && minutos == 30 && aux == 0)
  {
  
    inicio = 1020;
    aux = 1;
  }


 //Bloque 9
 //-----------------------------------------------------------------------------

  else if(horas == 9 && minutos == 0 && aux == 0)
  { 
    inicio = 1080;
    aux =1;
  }

  else if(horas == 9 && minutos == 30 && aux == 0)
  {
  
    inicio = 1140;
    aux = 1;
  }

//Bloque 10
 //-----------------------------------------------------------------------------

 else if(horas == 10 && minutos == 0 && aux == 0)
 { 
   inicio = 1200;
   aux =1;
 }

 else if(horas == 10 && minutos == 30 && aux == 0)
 {
 
   inicio = 1260;
   aux = 1;
 }

 //Bloque 11
 //-----------------------------------------------------------------------------

 else if(horas == 11 && minutos == 0 && aux == 0)
 { 
   inicio = 1320;
   aux =1;
 }

 else if(horas == 11 && minutos == 30 && aux == 0)
 {
 
   inicio = 1380;
   aux = 1;
 }

 //Bloque 12
 //-----------------------------------------------------------------------------

 else if(horas == 12 && minutos == 0 && aux == 0)
 { 
   inicio = 1440;
   aux =1;
 }

 else if(horas == 12 && minutos == 30 && aux == 0)
 {
 
   inicio = 1500;
   aux = 1;
 }


 //Bloque 13
 //-----------------------------------------------------------------------------

 else if(horas == 13 && minutos == 0 && aux == 0)
 { 
   inicio = 1560;
   aux =1;
 }

 else if(horas == 13 && minutos == 30 && aux == 0)
 {
 
   inicio = 1620;
   aux = 1;
 }


 //Bloque 14
 //-----------------------------------------------------------------------------

 else if(horas == 14 && minutos == 0 && aux == 0)
 { 
   inicio = 1680;
   aux =1;
 }

 else if(horas == 14 && minutos == 30 && aux == 0)
 {
 
   inicio = 1740;
   aux = 1;
 }


 //Bloque 15
 //-----------------------------------------------------------------------------

 else if(horas == 15 && minutos == 0 && aux == 0)
 { 
   inicio = 1800;
   aux =1;
 }

 else if(horas == 15 && minutos == 30 && aux == 0)
 {
 
   inicio = 1860;
   aux = 1;
 }


 //Bloque 16
 //-----------------------------------------------------------------------------

 else if(horas == 16 && minutos == 0 && aux == 0)
 { 
   inicio = 1920;
   aux =1;
 }

 else if(horas == 16 && minutos == 30 && aux == 0)
 {
 
   inicio = 1980;
   aux = 1;
 }

 //Bloque 17
 //-----------------------------------------------------------------------------

 else if(horas == 17 && minutos == 0 && aux == 0)
 { 
   inicio = 2040;
   aux =1;
 }

 else if(horas == 17 && minutos == 30 && aux == 0)
 {
 
   inicio = 2100;
   aux = 1;
 }


 //Bloque 18
 //-----------------------------------------------------------------------------

 else if(horas == 18 && minutos == 0 && aux == 0)
 { 
   inicio = 2160;
   aux =1;
 }

 else if(horas == 18 && minutos == 30 && aux == 0)
 {
 
   inicio = 2220;
   aux = 1;
 }


 //Bloque 19
 //-----------------------------------------------------------------------------

 else if(horas == 19 && minutos == 0 && aux == 0)
 { 
   inicio = 2280;
   aux =1;
 }

 else if(horas == 19 && minutos == 30 && aux == 0)
 {
 
   inicio = 2340;
   aux = 1;
 }

 //Bloque 20
 //-----------------------------------------------------------------------------

 else if(horas == 20 && minutos == 0 && aux == 0)
 { 
   inicio = 2400;
   aux =1;
 }

 else if(horas == 20 && minutos == 30 && aux == 0)
 {
 
   inicio = 2460;
   aux = 1;
 }

 //Bloque 21
 //-----------------------------------------------------------------------------

 else if(horas == 21 && minutos == 0 && aux == 0)
 { 
   inicio = 2520;
   aux =1;
 }

 else if(horas == 21 && minutos == 30 && aux == 0)
 {
 
   inicio = 2580;
   aux = 1;
 }


 //Bloque 22 
 //-----------------------------------------------------------------------------

 else if(horas == 22 && minutos == 0 && aux == 0)
 { 
   inicio = 2640;
   aux =1;
 }

 else if(horas == 22 && minutos == 30 && aux == 0)
 {
 
   inicio = 2700;
   aux = 1;
 }

 //Bloque 23 
 //-----------------------------------------------------------------------------

 else if(horas == 23 && minutos == 0 && aux == 0)
 { 
   inicio = 2760;
   aux =1;
 }

 else if(horas == 23 && minutos == 30 && aux == 0)
 {
 
   inicio = 2820;
   aux = 1;
 }


 //-----------------------------------------------------------------------------

  else{
    inicio = 0;
    //console.log("Entro aqui " + horas + "--" + minutos);
  }

 

 

  



  
    return  <div style={
        {
          float: "left",
          height: "1.45rem",
          borderLeft: "1px solid #000000",
          width: anchoEvent,
          display: "flex",
          marginLeft: inicio+"px",
          
        }
      } onClick={() => setModal2(!modal2)}>

      <a href="#" style={
        anchoEvent == "60px" || anchoEvent == "120px" 
        ?
      {
          position:'relative',
          padding: '0 2px',
          textDecoration: 'none',
          color: tipo == "Custom" ? "#DADADA" : '#000000' ,
          background: mainColor,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: ".6rem",
          fontWeight: "900",
          width: anchoEvent,
          
      }: 
      
      {
        position:'relative',
          padding: '0 2px',
          textDecoration: 'none',
          color: tipo == "Custom" ? "#DADADA" : '#000000' ,
          background: mainColor,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          fontSize: ".9rem",
          fontWeight: "900",
          width: anchoEvent,
      }} >


             {nombreEvento}
      </a>
      </div>

 }

 const noExist = () =>{
  auxi++
  return  data1.length == auxi &&   
            <div key={`no-exist-${auxi}`}>
              <div className="contentListado2">
                <ul className="ulEvent"><li>--</li></ul>
              </div>

              <div className="contentListado2">
                <ul className="ulEvent"><li>--</li></ul>
              </div>

              <div className="contentListado2">
                <ul className="ulEvent"><li>--</li></ul>
              </div>
            </div>
 }


 const exist = (payrollId) =>{
    aux = 0

    return <div className="contentListado" key={`content-${payrollId}`}>
      {
         data7?.map((shift)=>(
          shift.ID_user == payrollId && mismoDia(shift.Fecha_clave, fechaBarra)
          ?   
              <ul className="ulEvent" key={`ul-shift-${shift._id}`}>
                {
                  saved == false
                   ?
                      <li className="liEventTipe0" key={`li-shift-${shift._id}`} onClick={() => setModal2(!modal2)}>
                          {magic(shift.Event_name,shift.ID_event,shift.Type,shift.Inicio_main,shift.Out)}
                      </li>
                   : null
                }
              </ul>
          :  null 
          ))
      }

      {
        saved == true ?
        <ul className="ulEvent" key={`ul-saved-${payrollId}`}>
          <li className="liEventTipe0" onClick={() => setModal2(!modal2)} key={`li-saved-${payrollId}`}>
                  <a href="#" className="event" key={`a-saved-${payrollId}`}> 
                    <span key={`span-rot-${payrollId}`}>{Pronostico(payrollId)}</span>
                  </a>
           </li>
        </ul>
        :null
      }
    </div>
  };

  const mes = (MES) =>{
   if(MES == 0)
    {
      return "Enero"
    }

    else if(MES == 1)
    {
      return "Febrero"
    }

    else if(MES == 2)
    {
      return "Marzo"
    }

    else if(MES == 3)
    {
      return "Abril"
    }

    else if(MES == 4)
    {
      return "Mayo"
    }

    else if(MES == 5)
    {
      return "Junio"
    }

    else if(MES == 6)
    {
      return "Julio"
    }

    else if(MES == 7)
    {
      return "Agosto"
    }

    else if(MES == 8)
    {
      return "Septiembre"
    }

    else if(MES == 9)
    {
      return "Octubre"
    }

    else if(MES == 10)
    {
      return "Noviembre"
    }

    else if(MES == 11)
    {
      return "Diciembre"
    }
  }


  const change = async (idGrupo,nombre,logo) =>{

    setSelectPersonIz("-----");
    setSelectPersonIdIz("-----");
    setSelectPersonGroupIz("-----");

    setSelectPersonDer("-----");
    setSelectPersonIdDer("-----");
    setSelectPersonGroupDer("-----");

    let aux = document.getElementsByClassName("active2");

    for (let index = 0; index < aux.length; index++) 
    {
      aux[index].classList.remove("active2");
    }

    let aux2 = document.getElementsByClassName("active3");

    for (let index = 0; index < aux2.length; index++) 
    {
      aux2[index].classList.remove("active3");
    }


    //getSubstitutions();


    setIdGp(idGrupo);
    setNombreGrupo(nombre);
    setLogoGrupo(logo);

    let elemento = document.getElementById("miElemento");
    elemento.classList.toggle("mostrar");

    return await axios
    .get("http://localhost:3000/api/payroll/idGroup/"+idGrupo)
    .then((response) => setData12(response.data),getSubstitutions());
  }


//Funcion que obtiene la data de la api - listado de grupos
const showUsersGroupAux = async (groupID,e) => {


  //guardo el id de grupo en una variable global para posteriores usos
  idGroupGlobal = groupID;

  //reinicio el nombre del usuario previamente seleccionado
  setSelectPerson("-----");

   //Aqui lo que hago es cambiar los estilos para el iems seleccionado;
   if (e.target.classList=="contentForma") 
   {

     let aux = document.getElementsByClassName("activo");

     for (let index = 0; index < aux.length; index++) 
     {
       aux[index].classList.remove("activo");
     }

     e.target.classList.add("activo");
   }


  return await axios
    .get("http://localhost:3000/api/payroll/idGroup/"+groupID)
    .then((response) => setData11(response.data));
    
};

const esMismaPersona = (id, otroId) =>
  id !== undefined &&
  id !== null &&
  id !== "-----" &&
  otroId !== undefined &&
  otroId !== null &&
  otroId !== "-----" &&
  String(id) === String(otroId);

//Funcion para actualizar usuarioi de la izquierda
const operationP = (id,name, apellido,idGroup,e) =>{

  if (estaAsignadoComoSustituto(id)) {
    toast.error("El trabajador ya está asignado como sustituto para esta fecha");
    return;
  }

  if (esMismaPersona(id, selectPersonIdDer)) {
    toast.error("La misma persona no puede estar en la columna 2 y en la columna 3");
    return;
  }

  setSelectPersonIz(name + " " + apellido);
  setSelectPersonIdIz(id);
  setSelectPersonGroupIz(idGroup);


   //Aqui lo que hago es cambiar los estilos para el iems seleccionado;
   if (e.target.classList=="ListLI") 
   {

     let aux = document.getElementsByClassName("active2");

     for (let index = 0; index < aux.length; index++) 
     {
       aux[index].classList.remove("active2");
     }

     e.target.classList.add("active2");
   }
};

//Funcion para usuario remplazo derecha
const operationP2 = (id,name, apellido,idGroup,e) =>{

  if (esMismaPersona(id, selectPersonIdIz)) {
    toast.error("La misma persona no puede estar en la columna 2 y en la columna 3");
    return;
  }

  setSelectPersonDer(name + " " + apellido);
  setSelectPersonIdDer(id);
  setSelectPersonGroupDer(idGroup);

   //Aqui lo que hago es cambiar los estilos para el iems seleccionado;
   if (e.target.classList=="ListLI22" || e.target.classList=="balancer") 
   {

     let aux = document.getElementsByClassName("active3");

     for (let index = 0; index < aux.length; index++) 
     {
       aux[index].classList.remove("active3");
     }

     e.target.classList.add("active3");
   }
};

const limpiarSeleccionSustitucion = () => {
  setSelectPersonIz("-----");
  setSelectPersonIdIz("-----");
  setSelectPersonGroupIz("-----");
  setSelectPersonDer("-----");
  setSelectPersonIdDer("-----");
  setSelectPersonGroupDer("-----");

  document
    .querySelectorAll("#miElemento .active2, #miElemento .active3")
    .forEach((elemento) => {
      elemento.classList.remove("active2", "active3");
    });
};

const EliminarItem = async(id) =>{
  return await axios
  .delete("http://localhost:3000/api/substitutions/"+id)
  .then((response) => getSubstitutions(), setAux(!Aux));
}

 //Funcion que obtiene la data de la api - listado de sustituciones segun id y fecha especifica
 const search = async (ID,FECHA) => {
  return await axios
    .get("http://localhost:3000/api/substitutions/",
    {
      params:{
        id: ID,
        fecha: new Date(FECHA).toISOString(),
      }
    })
    .then((response) => setData14(response.data));


};

const delitem = (id,nombreLeft,nombreRight) =>{
  Swal.fire({
    title: "¿Realmente desea eliminar la dupla "+nombreRight+" "+nombreLeft+"?",
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: "No",
    denyButtonText: `Confirmar`,
    footer: '<h6>Gestión Manager Citytv</h6>',
    
  }).then((result) => {
    /* Read more about isConfirmed, isDenied below */
    if (result.isConfirmed) {
      //Swal.fire("Saved!", "", "success");
    } else if (result.isDenied) 
    {
      EliminarItem(id);
      Swal.fire("Registro eliminado", "", "success");
    }
  });
}

const solicitarSustitucion = async () => {
  if (guardandoSustitucionRef.current) return;

  if (selectPersonIdIz === "-----" && selectPersonIdDer === "-----") {
    toast.error("Aún no ha especificado la información de usuarios para el cambio temporal");
    return;
  }

  if (esMismaPersona(selectPersonIdIz, selectPersonIdDer)) {
    toast.error("Los usuarios seleccionados son los mismos");
    return;
  }

  if (selectPersonIdIz === "-----") {
    toast.error("No ha seleccionado un trabajador de alguno de los grupos");
    return;
  }

  if (selectPersonIdDer === "-----") {
    toast.error("No ha seleccionado un trabajador para que sirva de sustituto temporal");
    return;
  }

  if (cargandoAusencias) {
    toast("Verificando los estados de ausencia. Intente de nuevo en un momento.");
    return;
  }

  if (errorAusencias) {
    await Swal.fire({
      icon: "error",
      title: "No se pudieron verificar las ausencias",
      text:
        errorAusencias ||
        "No es posible validar si el sustituto está en ausencia. Intente nuevamente.",
      footer: "<h6>Gestión Manager Citytv</h6>",
    });
    return;
  }

  const estadoSustituto = obtenerEstadoAusencia({
    id: selectPersonIdIz,
    fecha: fechaBarra,
    ausencias,
  });

  if (estadoSustituto) {
    await Swal.fire({
      icon: "warning",
      title: "El sustituto está en ausencia",
      html: `
        <p><b>${escaparHtml(selectPersonIz)}</b> está en <b>${escaparHtml(
          estadoSustituto.label
        )}</b> para el ${escaparHtml(formatearFecha(fechaBarra))}.</p>
        <p>No puede sustituir a otro trabajador mientras esté en ausencia.</p>
      `,
      confirmButtonText: "Entendido",
      footer: "<h6>Gestión Manager Citytv</h6>",
    });
    return;
  }

  const yaAsignado = data13?.some(
    (sustitucion) =>
      String(sustitucion.ID_user_sustituto) === String(selectPersonIdIz) &&
      mismoDia(sustitucion.Fecha_dia, fechaBarra)
  );

  if (yaAsignado) {
    toast.error(
      "El trabajador sustituto " + selectPersonIz + " ya ha sido asignado para esta fecha."
    );
    return;
  }

  const turnosSustituto = turnosEnFechaDeUsuario(selectPersonIdIz);
  const tieneTurnoAsignado = turnosSustituto.length > 0;
  const primerTurno = turnosSustituto[0];
  const horaInicioTurno =
    primerTurno && esFechaValida(primerTurno.Inicio_main)
      ? new Date(primerTurno.Inicio_main).toLocaleTimeString("es-CO", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  const advertenciaTurno = tieneTurnoAsignado
    ? `
      <div style="text-align:left; background:#FFF4E5; border-left:4px solid #EB464B; padding:.6rem .7rem; margin-bottom:.7rem; border-radius:6px; color:#5a2a00;">
        <b>Advertencia:</b> ${escaparHtml(selectPersonIz)} ya tiene ${
          turnosSustituto.length === 1
            ? "un turno asignado"
            : `${turnosSustituto.length} turnos asignados`
        } para esta fecha${
          horaInicioTurno
            ? `, desde las ${escaparHtml(horaInicioTurno)}`
            : ""
        }
      </div>
    `
    : "";

  guardandoSustitucionRef.current = true;
  setGuardandoSustitucion(true);

  try {
    const confirmacion = await Swal.fire({
      icon: tieneTurnoAsignado ? "warning" : "question",
      title: tieneTurnoAsignado
        ? "El sustituto ya tiene un turno asignado"
        : "¿Confirmar sustitución temporal?",
      html: `
        ${advertenciaTurno}
        <p style="margin-bottom:.5rem">Se registrará la siguiente sustitución:</p>
        <p><b>${escaparHtml(selectPersonIz)}</b> sustituirá a <b>${escaparHtml(
          selectPersonDer
        )}</b></p>
        <p><b>Área:</b> ${escaparHtml(nombreGrupo || "—")}</p>
        <p><b>Fecha:</b> ${escaparHtml(formatearFecha(fechaBarra))}</p>
      `,
      showCancelButton: true,
      confirmButtonText: tieneTurnoAsignado
        ? "Sustituir de todos modos"
        : "Sí, sustituir",
      cancelButtonText: "Cancelar",
      confirmButtonColor: tieneTurnoAsignado ? "#EB464B" : "#26610d",
      cancelButtonColor: tieneTurnoAsignado ? "#545454" : "#EB464B",
      reverseButtons: true,
      focusCancel: true,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    if (!confirmacion.isConfirmed) return;

    await substitutionsApi.create({
      idUserMain: selectPersonIdDer,
      idUserSustituto: selectPersonIdIz,
      nombreLeft: selectPersonIz,
      nombreRight: selectPersonDer,
      idGrupoIz: selectPersonGroupIz,
      idGrupoDer: selectPersonGroupDer,
      fechaDia: new Date(fechaBarra).setHours(0, 0, 0, 0),
      operacion: 0,
    });

    try {
      await getSubstitutions();
    } catch (error) {
      console.error("No se pudo refrescar el listado de sustituciones:", error);
    }

    setAux(!Aux);

    await Swal.fire({
      icon: "success",
      title: "Sustitución realizada",
      text: `${selectPersonIz} sustituirá a ${selectPersonDer} el ${formatearFecha(
        fechaBarra
      )}.`,
      footer: "<h6>Gestión Manager Citytv</h6>",
    });

    limpiarSeleccionSustitucion();
  } catch (error) {
    await Swal.fire({
      icon: "error",
      title: "No se pudo registrar la sustitución",
      text:
        error?.message ||
        "Ocurrió un error al crear la sustitución temporal. Intente nuevamente.",
      footer: "<h6>Gestión Manager Citytv</h6>",
    });
  } finally {
    guardandoSustitucionRef.current = false;
    setGuardandoSustitucion(false);
  }
};


/* ********************************************************************************************************************* */
/* REPLICAR / LIMPIAR LA PROGRAMACIÓN DE UN DÍA */
/* ********************************************************************************************************************* */

//Carga (y valida) los turnos del día origen seleccionado
const cargarTurnosOrigen = async (fecha) => {
  if (replicandoRef.current || limpiandoRef.current) return;

  if (!esFechaValida(fecha)) {
    setTurnosOrigen([]);
    return;
  }

  const fechaNormalizada = inicioDelDia(fecha);
  const requestId = ++origenRequestRef.current;

  setCargandoOrigen(true);
  setTurnosOrigen([]);

  try {
    const turnos = await fetchTurnosDia(fechaNormalizada);

    if (requestId !== origenRequestRef.current) return;

    setTurnosOrigen(turnos);
  } catch (error) {
    if (requestId !== origenRequestRef.current) return;

    setTurnosOrigen([]);

    Swal.fire({
      icon: "error",
      title: "No se pudieron cargar los turnos",
      text: error.message || "No fue posible consultar la programación del día seleccionado.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
  } finally {
    if (requestId === origenRequestRef.current) {
      setCargandoOrigen(false);
    }
  }
};

//Selección de una nueva fecha origen en el calendario
const handleFechaOrigenChange = (date) => {
  if (!date || replicandoRef.current || limpiandoRef.current) return;

  const fecha = inicioDelDia(date);

  //Solo se replica entre días del mismo tipo (semana con semana, finde con finde).
  if (!mismaClaseDia(fecha, fechaBarra)) {
    Swal.fire({
      icon: "warning",
      title: "Día no compatible",
      text: mensajeReplicaNoCompatible(fecha, fechaBarra),
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  if (esFechaValida(fechaBarra) && fecha.getTime() >= inicioDelDia(fechaBarra).getTime()) {
    Swal.fire({
      icon: "warning",
      title: "Fecha no permitida",
      text: "El día a replicar debe ser anterior al día destino.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  setStarIn(fecha);
  cargarTurnosOrigen(fecha);
};

//Abre la ventana proponiendo como origen un día anterior del mismo tipo
const abrirVentana = () => {
  if (replicandoRef.current || limpiandoRef.current) return;

  if (!esFechaValida(fechaBarra)) {
    Swal.fire({
      icon: "error",
      title: "Fecha inválida",
      text: "No fue posible determinar el día destino de la programación.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  const origenPorDefecto = origenReplicaPorDefecto(fechaBarra);

  setStarIn(origenPorDefecto);
  setTurnosOrigen([]);
  setVentana(true);
  cargarTurnosOrigen(origenPorDefecto);
};

const cerrarVentana = () => {
  if (replicandoRef.current || limpiandoRef.current) return;

  setVentana(false);
  setTurnosOrigen([]);
};

//Arma el cuerpo que espera POST /shifts a partir de un turno origen
const construirPayload = (shift, fechaDestino) => ({
  idUser: shift.ID_user,
  nombres: shift.Nombres,
  index: shift.Index,
  idPrograma: shift.Event_name,
  eventId: shift.ID_event,
  color: shift.Color,
  observacion: shift.Observacion,
  fechaClave: isoInicioDelDia(fechaDestino),
  idSchema: shift.Id_Schema,
  inicioMain: shift.Inicio_main,
  out: shift.Out,
  tipo: shift.Type,
});

const mostrarCargando = (titulo) => {
  Swal.fire({
    title: titulo,
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => Swal.showLoading(),
  });
};

//Replica los turnos del día origen en el día destino
const replicarTurnos = async () => {
  if (replicandoRef.current || limpiandoRef.current) return;

  if (!esFechaValida(fechaBarra) || !esFechaValida(starIn)) {
    Swal.fire({
      icon: "error",
      title: "Fechas inválidas",
      text: "No fue posible determinar el día origen o el día destino.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  const destino = inicioDelDia(fechaBarra);
  const origen = inicioDelDia(starIn);

  //Regla de negocio: fin de semana solo desde fin de semana y semana desde semana.
  if (!mismaClaseDia(origen, destino)) {
    Swal.fire({
      icon: "warning",
      title: "Día no compatible",
      text: mensajeReplicaNoCompatible(origen, destino),
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  if (origen.getTime() >= destino.getTime()) {
    Swal.fire({
      icon: "warning",
      title: "Fecha no permitida",
      text: "El día a replicar debe ser anterior al día destino.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  replicandoRef.current = true;
  setReplicando(true);

  try {
    const [turnosOrigenActuales, turnosDestino] = await Promise.all([
      fetchTurnosDia(origen),
      fetchTurnosDia(destino),
    ]);

    setTurnosOrigen(turnosOrigenActuales);

    if (turnosOrigenActuales.length === 0) {
      Swal.fire({
        icon: "warning",
        title: "Sin turnos para replicar",
        text: `El día ${formatearFecha(origen)} no tiene turnos registrados.`,
        footer: '<h6>Gestión Manager Citytv</h6>',
      });
      return;
    }

    const turnosValidos = turnosOrigenActuales.filter((shift) => shift?.ID_user);

    if (turnosValidos.length === 0) {
      Swal.fire({
        icon: "error",
        title: "Registros inválidos",
        text: "Los turnos del día seleccionado no tienen la información mínima para replicarse.",
        footer: '<h6>Gestión Manager Citytv</h6>',
      });
      return;
    }

    const reemplaza = turnosDestino.length > 0;

    const confirmacion = await Swal.fire({
      icon: reemplaza ? "warning" : "question",
      title: reemplaza ? "¿Sobrescribir la programación?" : "¿Replicar la programación?",
      html: reemplaza
        ? `Se eliminarán los <b>${turnosDestino.length}</b> turnos del <b>${formatearFecha(destino)}</b> y se crearán <b>${turnosValidos.length}</b> turnos tomados del <b>${formatearFecha(origen)}</b>.`
        : `Se crearán <b>${turnosValidos.length}</b> turnos en el <b>${formatearFecha(destino)}</b> tomados del <b>${formatearFecha(origen)}</b>.`,
      showCancelButton: true,
      confirmButtonText: reemplaza ? "Sí, sobrescribir" : "Sí, replicar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: reemplaza ? "#EB464B" : "#26610d",
      reverseButtons: true,
      footer: '<h6>Gestión Manager Citytv</h6>',
    });

    if (!confirmacion.isConfirmed) return;

    mostrarCargando("Replicando turnos...");

    if (reemplaza) {
      await shiftsApi.removeByDate(isoInicioDelDia(destino));
    }

    const resultados = await Promise.allSettled(
      turnosValidos.map((shift) => shiftsApi.create(construirPayload(shift, destino)))
    );

    const creados = resultados.filter((resultado) => resultado.status === "fulfilled").length;
    const fallidos = resultados.length - creados;

    setAuxiliar(!auxiliar);
    setSaved(false);

    if (fallidos > 0) {
      Swal.fire({
        icon: "error",
        title: "Replicación incompleta",
        html: `Se crearon <b>${creados}</b> de <b>${resultados.length}</b> turnos. ${fallidos} no pudieron guardarse; puede intentar la replicación de nuevo.`,
        footer: '<h6>Gestión Manager Citytv</h6>',
      });
      return;
    }

    setVentana(false);
    setTurnosOrigen([]);

    Swal.fire({
      icon: "success",
      title: "Turnos replicados",
      text: `Se replicaron ${creados} turnos del ${formatearFecha(origen)} en el ${formatearFecha(destino)}.`,
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
  } catch (error) {
    Swal.fire({
      icon: "error",
      title: "No se pudo replicar la programación",
      text: error.message || "Ocurrió un error al replicar los turnos.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
  } finally {
    replicandoRef.current = false;
    setReplicando(false);
  }
};

//Elimina todos los turnos del día actual (destino)
const limpiarDiaActual = async () => {
  if (limpiandoRef.current || replicandoRef.current) return;

  if (!esFechaValida(fechaBarra)) {
    Swal.fire({
      icon: "error",
      title: "Fecha inválida",
      text: "No fue posible determinar el día actual de la programación.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
    return;
  }

  const destino = inicioDelDia(fechaBarra);

  limpiandoRef.current = true;
  setLimpiando(true);

  try {
    const turnosDestino = await fetchTurnosDia(destino);

    if (turnosDestino.length === 0) {
      Swal.fire({
        icon: "info",
        title: "Sin turnos registrados",
        text: `El día ${formatearFecha(destino)} no tiene turnos para eliminar.`,
        footer: '<h6>Gestión Manager Citytv</h6>',
      });
      return;
    }

    const confirmacion = await Swal.fire({
      icon: "warning",
      title: "¿Limpiar los turnos del día actual?",
      html: `Se eliminarán <b>${turnosDestino.length}</b> turnos del <b>${formatearFecha(destino)}</b>.<br/><br/><b>Esta acción no se puede deshacer.</b>`,
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#EB464B",
      reverseButtons: true,
      focusCancel: true,
      footer: '<h6>Gestión Manager Citytv</h6>',
    });

    if (!confirmacion.isConfirmed) return;

    mostrarCargando("Eliminando turnos...");

    await shiftsApi.removeByDate(isoInicioDelDia(destino));

    setAuxiliar(!auxiliar);
    setSaved(false);
    setVentana(false);
    setTurnosOrigen([]);

    Swal.fire({
      icon: "success",
      title: "Turnos eliminados",
      text: `Se eliminaron ${turnosDestino.length} turnos del ${formatearFecha(destino)}.`,
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
  } catch (error) {
    Swal.fire({
      icon: "error",
      title: "No se pudieron eliminar los turnos",
      text: error.message || "Ocurrió un error al limpiar la programación.",
      footer: '<h6>Gestión Manager Citytv</h6>',
    });
  } finally {
    limpiandoRef.current = false;
    setLimpiando(false);
  }
};


//************************************************************************************************************* */
 
 

  useEffect(() => {
    obtenerListadoGrupos();
  }, [auxiliar]);

  useEffect(() => {
    getRules();
  }, [auxiliar]);

  useEffect(() => {
    getPeople();
  }, [auxiliar]);

  useEffect(() => {
    getAllRotationsManager();
  }, [auxiliar]);

  useEffect(() => {
    getAllRotationsManagerFS();
  }, [auxiliar]);


  useEffect(() => {
    getRotations();
  }, [auxiliar]);

  useEffect(()=>{
    obtenerListadoTurnosFull();
  },[auxiliar])

  useEffect(()=>{
    obtenerListadoPrograms();
  },[auxiliar])

  useEffect(()=>{
    getAllStacks();
  },[auxiliar])

  useEffect(() => {
    obtenerListadoGrupos2();
  }, []);

  useEffect(() => {
    getProgrammers();
  }, [fechaBarra]);

  useEffect(() => {
    const alCambiarProgrammer = () => getProgrammers();

    realtimeSocket.on("programmer:changed", alCambiarProgrammer);
    return () => {
      realtimeSocket.off("programmer:changed", alCambiarProgrammer);
    };
  }, [fechaBarra]);


  

  return (
    <>
     
     { ventana == true &&
      <div className="ventana">
          <h2 className='ventana_titulo'>Replicar programación</h2>
          <p className='ventana_fecha'>
            Día a replicar: {formatearFecha(starIn)}
          </p>
          <p className='ventana_nota'>
            La réplica solo se permite entre días del mismo tipo: fin de semana
            con fin de semana y entre semana con entre semana.
          </p>
          <h2 className='ventana_titulo'>
            {cargandoOrigen ? "Cargando turnos..." : `${turnosOrigen.length} turnos registrados`}
          </h2>

          <DatePicker
            selected={starIn}
            onChange={handleFechaOrigenChange}
            inline
            showWeekNumbers
            showMonthDropdown
            showYearDropdown
            scrollableYearDropdown
            maxDate={esFechaValida(fechaBarra) ? sumarDias(fechaBarra, -1) : undefined}
            filterDate={(date) => mismaClaseDia(date, fechaBarra)}
            disabled={replicando || limpiando}
          />

          <p className='ventana_fecha ventana_fecha--destino'>
            Día destino: {formatearFecha(fechaBarra)}
          </p>

          <div className="ventana_botones">
            <div
              className={`ventana_boton ${cargandoOrigen || replicando || limpiando ? "ventana_boton--disabled" : ""}`}
              onClick={replicarTurnos}
            >
              {replicando ? "Replicando..." : "Replicar"}
            </div>
            <div
              className={`ventana_boton_peligro ${replicando || limpiando ? "ventana_boton--disabled" : ""}`}
              onClick={limpiarDiaActual}
            >
              {limpiando ? "Limpiando..." : "Limpiar día actual"}
            </div>
            <div
              className={`ventana_boton_cancel ${replicando || limpiando ? "ventana_boton--disabled" : ""}`}
              onClick={cerrarVentana}
            >
              Cancelar
            </div>
          </div>
     </div>
     
     }
     
      
      {createPortal(
        <ModalPlanner2 estado={modal2} cambiarEstado={setModal2} />,
        document.querySelector("#portal")
      )}
      

      {data?.map((group) => (
        auxi = 0,

        group.mainplanner == "MainPlanner" &&

        <div className="mainRow" key={group._id}>
          <div className="ContentImgCargos">
            <img src={group.logo} alt={group.nombre} className="imgCargos" onClick={()=> change(group._id,group.nombre,group.logo)}/>
          </div>


          <div className="mainListados">
            
           {
            //Ciclo que trae todos los usuarios del sistema 
           data1?.map((payroll)=>(

            <div className="cnt-turno" key={payroll._id}>
                <div className="algo"></div>
              {
                   payroll.grupoID == group._id && payroll.activo == true ?  exist(payroll._id): noExist()
              
              }
            </div>
            
          ))
          
           }
            
            <div className="separador2"></div>
          </div>

          


        </div>

      ))}

      <div className="semanasPasadas">
        {proyeccionesRotacion.semanas + " Semanas"}
      </div>

     <div className="sectionSave">
      <div className="disket">
        <img src={calendario} alt="disket" className='savedNull' onClick={() => (ventana ? cerrarVentana() : abrirVentana())}/>
      </div>
        <div className={saved ? "circleSaved" : "circle"} onClick={save}>
        {saved ? "Rotations" : "Prog"} 
        </div>
      </div>

     

      <div className="pr">
           <div className="prueba">{/*Prueba context {String(auxiliar)}*/}</div>
        {

          new Date(fechaBarra).getDay() == 1 ? "Lunes " + new Date(fechaBarra).getDate()  + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : new Date(fechaBarra).getDay() == 2 ? "Martes " + new Date(fechaBarra).getDate() + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : new Date(fechaBarra).getDay() == 3 ? "Miercoles " + new Date(fechaBarra).getDate() + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : new Date(fechaBarra).getDay() == 4 ? "Jueves " + new Date(fechaBarra).getDate() + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : new Date(fechaBarra).getDay() == 5 ? "Viernes " + new Date(fechaBarra).getDate() + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : new Date(fechaBarra).getDay() == 6 ? "Sábado " + new Date(fechaBarra).getDate() + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : new Date(fechaBarra).getDay() == 0 ? "Domingo " + new Date(fechaBarra).getDate() + " de " + mes(new Date(fechaBarra).getMonth()) + " del " + new Date(fechaBarra).getFullYear() 

          : null
          
        }
        
      </div>

      <div className="changeGroups" id='miElemento' >
        <div className="cabezal">
          <img src={logoGrupo} alt="logo" className='changeGroups_logo' />
          <h2 className='changeGroups_name'>{nombreGrupo}</h2>
        </div>

        {/* GRUPOS O AREAS */}
        <div className="contenPAYROLL">
        <div className="sectionAdd">
    
          <ul className='ulListado'>
              {
                  data10?.map((group)=>(
                    <li key={group._id} className="contentForma" onClick={(e)=>showUsersGroupAux(group._id,e)}>
                      <img src={group.logo} alt={group.nombre} className='img-cam'/>
                      {group.nombre}
                    </li>
                  ))
              }

          </ul>
        </div>



        {/* LISTADO PERSONAS DEL GRUPO */}
        <div className="sectionListPayroll">
          <ul className='ListUL'>

            {
               data11.map((payroll,index)=>{
                const estadoAusencia = propsEstadoAusencia(payroll);
                const yaAsignado = estaAsignadoComoSustituto(payroll._id);

                return !isBalancerUser(payroll) ? (
                  <li className="sb" key={payroll._id || index}>
                    <div className="subGrupo">{payroll.subGrupo}</div>
                    <div
                      className={`${
                        payroll.activo == false ? 'ListLI2' : 'ListLI'
                      }${yaAsignado ? ' ListLI--asignado' : ''}`}
                      style={estadoAusencia.style}
                      title={
                        yaAsignado
                          ? "Trabajador ya asignado para esta fecha"
                          : estadoAusencia.title
                      }
                      aria-disabled={yaAsignado || undefined}
                      onClick={(e) =>
                        operationP(
                          payroll._id,
                          payroll.nombres,
                          payroll.apellidos,
                          payroll.grupoID,
                          e
                        )
                      }
                    >
                      {payroll.nombres} {payroll.apellidos}
                      {yaAsignado && (
                        <span className="asignado-tag">Asignado</span>
                      )}
                    </div>
                  </li>
                ) : null;
               })
            } 
          </ul>
        </div>


         {/* PERSONAS */}
        <div className="sectionListPayroll">
          <div className='sectionListPayroll_titulo'>Personal del grupo</div>

          
          <ul className='ListUL'>

            {
               data12.map((payroll,index)=>{
                const estadoAusencia = propsEstadoAusencia(payroll);
                const esBalancer = isBalancerUser(payroll);

                return (
                  <li className="sb" key={payroll._id || index}>
                    <div className="subGrupo">{payroll.subGrupo}</div>
                    <div
                      className={esBalancer ? 'balancer' : 'ListLI22'}
                      style={estadoAusencia.style}
                      title={estadoAusencia.title}
                      onClick={(e) =>
                        operationP2(
                          payroll._id,
                          payroll.nombres,
                          payroll.apellidos,
                          payroll.grupoID,
                          e
                        )
                      }
                    >
                      {payroll.nombres} {payroll.apellidos}
                    </div>
                  </li>
                );
               })
            } 
          </ul>

          <div className='sectionListPayroll_titulo2' >Sustituciones temporales <br></br> <h2 className='fech'>{fechaBarra} </h2></div>
          <div className="cuadroReport">
            <div className="col1">
              Trabajador
            </div>
            <div className="col2">
              Sustitución
            </div>
              <span>
                  del
              </span>
          </div>

          <ul className='ulTabla'>
            {
              data13
                ?.filter((substitution) => substitution.ID_grupo_der == idGp && substitution.Fecha_dia == new Date(fechaBarra).toISOString())
                .map((substitution) => (
                  <li className="liTabla" key={substitution._id}>
                    <div className="litablaLeft">
                      {substitution.NombreRight}
                    </div>

                    <div className="litablaRight">
                      {substitution.NombreLeft}
                    </div>

                    <span className='btnDelItem'>
                      <img src={trash} alt="del" onClick={() => delitem(substitution._id, substitution.NombreLeft, substitution.NombreRight)}/>
                    </span>
                  </li>
                ))
            }
          </ul>
        </div>
      </div>

      <div
        className={`content-btn-volador${
          guardandoSustitucion ? ' content-btn-volador--disabled' : ''
        }`}
        aria-busy={guardandoSustitucion}
      >
        <img
          src={flecha}
          alt="flecha"
          className='botonflecha'
          onClick={() => solicitarSustitucion()}
        />
      </div>
        
        
      </div>
      
    </>
  );
}
