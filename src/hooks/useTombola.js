import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AUDIO_POR_DEFECTO,
  MS_ANUNCIO_CON_AUDIO_PROPIO,
  MS_ANUNCIO_ESTANDAR,
  MS_CARGA_MAX,
  MS_GIRO_ALEATORIO_MAX,
  MS_GIRO_CARGA_MAX,
  MS_GIRO_CARGA_MIN,
  MS_SUSPENSO_FLECHA,
  PROB_SUSPENSO_FLECHA,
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
  const flechaRef = useRef(null);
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

  const actualizarFlecha = useCallback((grados) => {
    const el = flechaRef.current;
    if (el) {
      el.style.transform = `translate3d(0, -50%, 0) rotate(${grados.toFixed(2)}deg)`;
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

  const finalizar = useCallback((indice, anguloFinal) => {
    const total = restantes.length;
    const premio = restantes[indice];
    if (!premio) {
      setGirando(false);
      return;
    }

    dibujar(anguloFinal ?? anguloParaIndice(indice, total));
    actualizarFlecha(0);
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
  }, [restantes, dibujar, actualizarFlecha, reproducirPremio]);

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

    const arco = arcoDe(total);
    const anguloInicial = normalizar(anguloRef.current);
    const indiceActual = indiceBajoFlecha(anguloInicial, total);
    const indiceGanador = (((indiceActual - casillas) % total) + total) % total;

    // En algunos giros la rueda se frena al borde: al azar rebota o vence la flecha y pasa.
    const tieneSuspenso = total >= 4 && aleatorioEntre(0, 1) < PROB_SUSPENSO_FLECHA;
    const modoSuspenso = !tieneSuspenso ? null : (aleatorioEntre(0, 1) < 0.5 ? 'rebote' : 'cruce');

    // Posición de reposo natural dentro del sector ganador (sin caer siempre al centro).
    const desfaseFinal = modoSuspenso === 'rebote'
      ? aleatorioEntre(0.12, 0.32) * arco
      : modoSuspenso === 'cruce'
        ? -aleatorioEntre(0.14, 0.34) * arco
        : aleatorioEntre(-0.36, 0.36) * arco;

    const destino = normalizar(anguloParaIndice(indiceGanador, total) + desfaseFinal);
    const diferencia = normalizar(destino - anguloInicial);
    const anguloObjetivo = casillas * arco;
    const vueltasExtra = Math.max(0, Math.round((anguloObjetivo - diferencia) / TAU));
    const delta = diferencia + vueltasExtra * TAU;
    const duracion =
      MS_GIRO_CARGA_MIN +
      fuerza * (MS_GIRO_CARGA_MAX - MS_GIRO_CARGA_MIN) +
      aleatorioEntre(0, MS_GIRO_ALEATORIO_MAX);

    const ventanaTension = 0.48 * arco;
    const desfaseBorde = modoSuspenso === 'rebote'
      ? 0.48 * arco - desfaseFinal
      : modoSuspenso === 'cruce'
        ? -0.52 * arco - desfaseFinal
        : 0;
    const deltaHastaPico = delta + desfaseBorde;
    const anguloPico = anguloInicial + deltaHastaPico;

    const inicio = performance.now();
    let ultimoCuadro = inicio;
    let flechaAngulo = 0;
    let flechaVel = 0;
    let uCruce = null;

    ultimoSectorRef.current = -1;
    setGirando(true);

    const paso = (ahora) => {
      const dt = Math.min((ahora - ultimoCuadro) / 1000, 0.05);
      ultimoCuadro = ahora;

      const transcurrido = ahora - inicio;
      if (transcurrido < duracion) {
        const t = transcurrido / duracion;
        const angulo = anguloInicial + deltaHastaPico * easeOutQuart(t);
        dibujar(angulo, true);

        const sector = indiceBajoFlecha(angulo, total);
        if (sector !== ultimoSectorRef.current) {
          reproducirTick();
          ultimoSectorRef.current = sector;
          setIndiceFlecha(sector);
          // Cada separador empuja la punta de la flecha hacia abajo.
          flechaAngulo = Math.max(-28, Math.min(flechaAngulo, -10) - 12);
          flechaVel = -130;
        }

        // Resorte amortiguado que devuelve la flecha hacia su reposo entre ticks.
        const acc = -260 * flechaAngulo - 18 * flechaVel;
        flechaVel += acc * dt;
        flechaAngulo += flechaVel * dt;

        // Al acercarse al límite en modo suspenso, el separador dobla la flecha.
        let anguloVisual = flechaAngulo;
        if (modoSuspenso) {
          const faltante = anguloPico - angulo;
          if (faltante < ventanaTension) {
            const presion = 1 - Math.max(0, faltante / ventanaTension);
            const tension = -26 * Math.pow(presion, 1.4);
            anguloVisual = Math.min(anguloVisual, tension);
          }
        }
        actualizarFlecha(anguloVisual);

        animacionRef.current = requestAnimationFrame(paso);
        return;
      }

      if (modoSuspenso) {
        const u = Math.min((transcurrido - duracion) / MS_SUSPENSO_FLECHA, 1);
        const progreso = 0.5 - 0.5 * Math.cos(Math.PI * u);
        const angulo = anguloPico - desfaseBorde * progreso;
        dibujar(angulo, true);

        let anguloFlecha;
        if (modoSuspenso === 'rebote') {
          // La flecha se endereza empujando la rueda de vuelta al centro del sector ganador.
          anguloFlecha = -26 * (1 - u) * Math.cos(u * Math.PI * 1.15);
        } else {
          // La rueda vence la flecha y cae en el siguiente sector con un último tick.
          const sector = indiceBajoFlecha(angulo, total);
          if (sector !== ultimoSectorRef.current) {
            reproducirTick();
            ultimoSectorRef.current = sector;
            setIndiceFlecha(sector);
            if (uCruce === null) uCruce = u;
          }
          if (uCruce === null) {
            anguloFlecha = Math.max(-30, -26 - 20 * u);
          } else {
            const v = uCruce < 1 ? (u - uCruce) / (1 - uCruce) : 1;
            anguloFlecha = -28 * Math.exp(-4.5 * v) * Math.cos(v * Math.PI * 2.5);
          }
        }
        actualizarFlecha(anguloFlecha);

        if (u < 1) {
          animacionRef.current = requestAnimationFrame(paso);
          return;
        }
      }

      animacionRef.current = null;
      finalizar(indiceGanador, destino);
    };

    animacionRef.current = requestAnimationFrame(paso);
  }, [restantes, girando, ganador, prepararAudio, finalizar, dibujar, actualizarFlecha, reproducirTick]);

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
    reproducirSoltar(fuerza);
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
    flechaRef,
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
