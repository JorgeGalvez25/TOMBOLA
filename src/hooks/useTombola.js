import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AUDIO_POR_DEFECTO,
  MS_ANUNCIO_CON_AUDIO_PROPIO,
  MS_ANUNCIO_ESTANDAR,
  MS_CARGA_MAX,
  MS_GIRO_ALEATORIO_MAX,
  MS_GIRO_CARGA_MAX,
  MS_GIRO_CARGA_MIN,
  VUELTAS_ALEATORIAS_MAX,
  VUELTAS_CARGA_MAX,
  VUELTAS_CARGA_MIN,
} from '../constantes.js';
import {
  TAU,
  anguloParaIndice,
  arcoDe,
  easeOutQuart,
  indiceBajoFlecha,
  normalizar,
} from '../utils/geometria.js';
import { aleatorioEntre, colorSector, validarPremios } from '../utils/premios.js';
import { useAudio, usePrecargaImagenes } from './useAudio.js';
import {
  borrarEstadoGuardado,
  leerEstadoGuardado,
  usePersistencia,
} from './usePersistencia.js';

// Al cambiar de modo la tómbola se remonta; sin esto la rueda volvería a 0 y la
// flecha señalaría otro número distinto al que quedó.
const angulosPorModo = new Map();

function nivelParaProgreso(progreso) {
  if (progreso >= 0.9) return 4;
  if (progreso >= 0.75) return 3;
  if (progreso >= 0.7) return 2;
  return 1;
}

/**
 * Estado y mecánica de la tómbola.
 *
 * El ganador se sortea con `crypto.getRandomValues` ANTES de animar y la rueda
 * se lleva hasta ese sector con una interpolación. Así el resultado no depende
 * de la física del giro ni de cuándo se detenga la animación.
 *
 * @param dibujarRef ref cuyo `.current` es la función de dibujo del canvas.
 * @param modo configuración del modo activo (ver `MODOS` en constantes).
 */
export function useTombola(dibujarRef, modo) {
  const { clave, soloAplausos } = modo;
  const guardado = useRef(null);
  if (guardado.current === null) guardado.current = leerEstadoGuardado(clave);

  const [originales, setOriginales] = useState(guardado.current.originales);
  const [restantes, setRestantes] = useState(guardado.current.restantes);
  const [historial, setHistorial] = useState(guardado.current.historial);
  const [girando, setGirando] = useState(false);
  const [nivelCarga, setNivelCarga] = useState(0);
  const [ganador, setGanador] = useState(null);
  const [mensaje, setMensaje] = useState(null);

  const cargando = nivelCarga > 0;
  const anguloRef = useRef(angulosPorModo.get(clave) ?? 0);
  const barraRef = useRef(null);
  const animacionRef = useRef(null);
  const animCargaRef = useRef(null);
  const cargandoRef = useRef(false);
  const nivelCargaRef = useRef(0);
  const inicioCargaRef = useRef(0);
  const ultimoSectorRef = useRef(-1);
  // Sector bajo la flecha: solo cambia al cruzar de sector, no en cada cuadro.
  const [indiceFlecha, setIndiceFlecha] = useState(
    () => indiceBajoFlecha(anguloRef.current, guardado.current.restantes.length),
  );

  // Se guarda al desmontar (cambio de modo); durante el giro basta el ref.
  useEffect(() => () => angulosPorModo.set(clave, anguloRef.current), [clave]);

  const {
    reproducirTick,
    reproducirPremio,
    detenerPremio,
    prepararAudio,
    precargarAudios,
    iniciarCargaAudio,
    detenerCargaAudio,
    reproducirSoltar,
  } = useAudio();

  usePrecargaImagenes(restantes);
  useEffect(() => {
    if (restantes.length === 0) return;
    precargarAudios([...new Set(restantes.map((p) => p.audio))]);
  }, [restantes, precargarAudios]);
  usePersistencia(clave, useMemo(
    () => ({ originales, restantes, historial }),
    [originales, restantes, historial],
  ));

  // `rapido` activa el trazo desde la imagen pre-rasterizada (solo durante el giro).
  const dibujar = useCallback((angulo, rapido = false) => {
    anguloRef.current = angulo;
    dibujarRef.current?.(angulo, rapido);
  }, [dibujarRef]);

  const actualizarBarra = useCallback((progreso) => {
    const el = barraRef.current;
    if (el) {
      el.style.transform = `translate3d(0, ${(1 - progreso) * 100}%, 0)`;
    }
  }, []);

  // Un giro o carga en curso debe morir con el componente.
  useEffect(() => () => {
    if (animacionRef.current !== null) cancelAnimationFrame(animacionRef.current);
    if (animCargaRef.current !== null) cancelAnimationFrame(animCargaRef.current);
  }, []);

  // ---------------------------------------------------------------- CARGA

  const cargarArchivo = useCallback((file) => {
    if (!file) return;

    const reader = new FileReader();

    reader.onerror = () =>
      setMensaje({ tipo: 'error', texto: 'No se pudo leer el archivo.' });

    reader.onload = (event) => {
      let datosRaw;
      try {
        datosRaw = JSON.parse(event.target.result);
      } catch {
        setMensaje({ tipo: 'error', texto: 'El archivo no es un JSON válido.' });
        return;
      }

      const { premios, errores } = validarPremios(datosRaw, { soloAplausos });

      if (premios.length === 0) {
        setMensaje({ tipo: 'error', texto: errores.join(' ') });
        return;
      }

      anguloRef.current = 0;
      setOriginales(premios);
      setRestantes(premios);
      setHistorial([]);
      setGanador(null);
      setMensaje(
        errores.length > 0
          ? { tipo: 'aviso', texto: `Se cargaron ${premios.length} premios. ${errores.join(' ')}` }
          : null,
      );
      prepararAudio();
    };

    reader.readAsText(file);
  }, [prepararAudio, soloAplausos]);

  const reiniciar = useCallback(() => {
    if (originales.length === 0 || girando) return;
    if (animCargaRef.current !== null) {
      cancelAnimationFrame(animCargaRef.current);
      animCargaRef.current = null;
    }
    cargandoRef.current = false;
    nivelCargaRef.current = 0;
    setNivelCarga(0);
    actualizarBarra(0);
    detenerCargaAudio();
    anguloRef.current = 0;
    setRestantes(originales);
    setHistorial([]);
    setGanador(null);
    setMensaje(null);
    dibujar(0);
  }, [originales, girando, actualizarBarra, dibujar, detenerCargaAudio]);

  const limpiarTodo = useCallback(() => {
    if (girando) return;
    if (animacionRef.current !== null) cancelAnimationFrame(animacionRef.current);
    if (animCargaRef.current !== null) {
      cancelAnimationFrame(animCargaRef.current);
      animCargaRef.current = null;
    }
    cargandoRef.current = false;
    nivelCargaRef.current = 0;
    setNivelCarga(0);
    actualizarBarra(0);
    detenerCargaAudio();
    borrarEstadoGuardado(clave);
    anguloRef.current = 0;
    setOriginales([]);
    setRestantes([]);
    setHistorial([]);
    setGanador(null);
    setMensaje(null);
    dibujar(0);
  }, [clave, girando, actualizarBarra, dibujar, detenerCargaAudio]);

  // ----------------------------------------------------------------- GIRO

  const finalizar = useCallback((indice) => {
    const total = restantes.length;
    const premio = restantes[indice];
    if (!premio) {
      setGirando(false);
      return;
    }

    dibujar(anguloParaIndice(indice, total));
    setIndiceFlecha(indice);
    setGirando(false);

    reproducirPremio(premio.audio);
    // El historial guarda el color con el que se vio el sector al ganar.
    setHistorial((prev) => [
      ...prev,
      { ...premio, color: colorSector(premio, indice, total), ganadoEn: new Date().toISOString() },
    ]);
    setGanador({
      premio,
      indice,
      tieneAudioPropio: premio.audio !== AUDIO_POR_DEFECTO,
    });
  }, [restantes, dibujar, reproducirPremio]);

  const girar = useCallback((fuerzaRaw = 0.25) => {
    const total = restantes.length;
    if (girando || total === 0 || ganador) return;

    prepararAudio();

    if (total === 1) {
      finalizar(0);
      return;
    }

    const fuerza = Math.min(Math.max(fuerzaRaw, 0), 1);
    const vueltasBase = VUELTAS_CARGA_MIN + fuerza * (VUELTAS_CARGA_MAX - VUELTAS_CARGA_MIN);
    const vueltasTotal = vueltasBase + aleatorioEntre(0, VUELTAS_ALEATORIAS_MAX);
    const casillas = Math.max(1, Math.round(vueltasTotal * total));

    const anguloInicial = normalizar(anguloRef.current);
    const indiceActual = indiceBajoFlecha(anguloInicial, total);
    const indiceGanador = (((indiceActual - casillas) % total) + total) % total;
    const destino = anguloParaIndice(indiceGanador, total);
    const diferencia = normalizar(destino - anguloInicial);
    const anguloObjetivo = casillas * arcoDe(total);
    const vueltasExtra = Math.max(0, Math.round((anguloObjetivo - diferencia) / TAU));
    const delta = diferencia + vueltasExtra * TAU;
    const duracion =
      MS_GIRO_CARGA_MIN +
      fuerza * (MS_GIRO_CARGA_MAX - MS_GIRO_CARGA_MIN) +
      aleatorioEntre(0, MS_GIRO_ALEATORIO_MAX);
    const inicio = performance.now();

    ultimoSectorRef.current = -1;
    setGirando(true);

    const paso = (ahora) => {
      const t = Math.min((ahora - inicio) / duracion, 1);

      const angulo = anguloInicial + delta * easeOutQuart(t);
      dibujar(angulo, true);

      const sector = indiceBajoFlecha(angulo, total);
      if (t < 1 && sector !== ultimoSectorRef.current) {
        reproducirTick();
        ultimoSectorRef.current = sector;
        setIndiceFlecha(sector);
      }

      if (t < 1) {
        animacionRef.current = requestAnimationFrame(paso);
      } else {
        animacionRef.current = null;
        finalizar(indiceGanador);
      }
    };

    animacionRef.current = requestAnimationFrame(paso);
  }, [restantes, girando, ganador, prepararAudio, finalizar, dibujar, reproducirTick]);

  const soltarCarga = useCallback((fuerzaForzada) => {
    if (!cargandoRef.current) return;
    if (animCargaRef.current !== null) {
      cancelAnimationFrame(animCargaRef.current);
      animCargaRef.current = null;
    }

    const fuerza = typeof fuerzaForzada === 'number'
      ? Math.min(Math.max(fuerzaForzada, 0), 1)
      : Math.min(Math.max((performance.now() - inicioCargaRef.current) / MS_CARGA_MAX, 0), 1);

    cargandoRef.current = false;
    nivelCargaRef.current = 0;
    setNivelCarga(0);
    actualizarBarra(0);

    detenerCargaAudio();
    reproducirSoltar();
    girar(fuerza);
  }, [actualizarBarra, detenerCargaAudio, reproducirSoltar, girar]);

  const iniciarCarga = useCallback(() => {
    if (cargandoRef.current || girando || restantes.length === 0 || ganador) return;

    cargandoRef.current = true;
    inicioCargaRef.current = performance.now();
    nivelCargaRef.current = 1;
    setNivelCarga(1);
    actualizarBarra(0);

    prepararAudio();
    iniciarCargaAudio();

    const pasoCarga = () => {
      if (!cargandoRef.current) return;
      const progreso = Math.max(0, Math.min((performance.now() - inicioCargaRef.current) / MS_CARGA_MAX, 1));
      actualizarBarra(progreso);

      const nuevoNivel = nivelParaProgreso(progreso);
      if (nuevoNivel !== nivelCargaRef.current) {
        nivelCargaRef.current = nuevoNivel;
        setNivelCarga(nuevoNivel);
      }

      if (progreso >= 1) {
        animCargaRef.current = null;
        soltarCarga(1);
      } else {
        animCargaRef.current = requestAnimationFrame(pasoCarga);
      }
    };

    animCargaRef.current = requestAnimationFrame(pasoCarga);
  }, [girando, restantes.length, ganador, actualizarBarra, prepararAudio, iniciarCargaAudio, soltarCarga]);

  const cancelarCarga = useCallback(() => {
    if (!cargandoRef.current) return;
    if (animCargaRef.current !== null) {
      cancelAnimationFrame(animCargaRef.current);
      animCargaRef.current = null;
    }
    cargandoRef.current = false;
    nivelCargaRef.current = 0;
    setNivelCarga(0);
    actualizarBarra(0);
    detenerCargaAudio();
  }, [actualizarBarra, detenerCargaAudio]);


  // Al salir un premio la rueda se reacomoda sin girar: otro sector queda bajo la flecha.
  useEffect(() => {
    setIndiceFlecha(indiceBajoFlecha(anguloRef.current, restantes.length));
  }, [restantes]);

  const premioSenalado = useMemo(() => {
    const premio = restantes[indiceFlecha];
    return premio ? { texto: premio.numero || premio.nombre } : null;
  }, [restantes, indiceFlecha]);

  // ---------------------------------------------------------------- MODAL

  const cerrarModal = useCallback(() => {
    if (!ganador) return;
    detenerPremio();
    // El premio se retira al cerrar, no al ganar: así la rueda no se
    // reacomoda debajo del modal mientras se anuncia al ganador.
    const { indice } = ganador;
    setRestantes((prev) => prev.filter((_, i) => i !== indice));
    setGanador(null);
  }, [ganador, detenerPremio]);

  useEffect(() => {
    if (!ganador) return;
    const ms = ganador.tieneAudioPropio ? MS_ANUNCIO_CON_AUDIO_PROPIO : MS_ANUNCIO_ESTANDAR;
    const timer = setTimeout(cerrarModal, ms);
    return () => clearTimeout(timer);
  }, [ganador, cerrarModal]);

  // -------------------------------------------------------------- ESTATUS

  const estatus = useMemo(() => {
    if (mensaje) return mensaje;
    if (originales.length === 0) return { tipo: 'info', texto: 'Esperando archivo...' };
    if (restantes.length === 0) return { tipo: 'exito', texto: '¡RIFA FINALIZADA!' };
    // El conteo ya está en el encabezado ("N de M por sortear").
    return { tipo: 'info', texto: '' };
  }, [mensaje, originales.length, restantes.length]);

  return {
    originales,
    restantes,
    historial,
    girando,
    cargando,
    nivelCarga,
    ganador,
    estatus,
    premioSenalado,
    anguloRef,
    barraRef,
    cargarArchivo,
    reiniciar,
    limpiarTodo,
    girar,
    iniciarCarga,
    soltarCarga,
    cancelarCarga,
    cerrarModal,
  };
}
