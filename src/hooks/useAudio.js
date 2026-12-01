import { useCallback, useEffect, useRef } from 'react';
import {
  AUDIO_CARGA,
  AUDIO_POR_DEFECTO,
  AUDIO_SOLTAR,
  AUDIO_TICK,
  MS_ENTRE_TICKS,
  rutaAudio,
  rutaImagen,
} from '../constantes.js';

function detenerFuente(nodoRef, fadeSeg = 0) {
  const nodo = nodoRef.current;
  nodoRef.current = null;
  if (!nodo) return;
  const { source, gain } = nodo;

  if (gain && fadeSeg > 0) {
    try {
      const ahora = gain.context.currentTime;
      gain.gain.cancelScheduledValues(ahora);
      gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), ahora);
      gain.gain.exponentialRampToValueAtTime(0.0001, ahora + fadeSeg);
      source.stop(ahora + fadeSeg + 0.005);
      return;
    } catch {
      // Si el contexto ya se cerró, se detiene de forma directa abajo.
    }
  }

  try {
    source.stop();
  } catch {
    // La fuente ya pudo haber terminado.
  }
  try {
    source.disconnect();
  } catch {
    // Ignorar si ya estaba desconectada.
  }
}

/**
 * Sonido de la tómbola sobre Web Audio API.
 *
 * Cada sonido se decodifica una vez a `AudioBuffer` en memoria y se dispara
 * mediante nodos `AudioBufferSourceNode` independientes, evitando cortes o
 * contención cuando suenan en paralelo el resorte, los ticks y el festejo.
 */
export function useAudio() {
  const ctxRef = useRef(null);
  const buffersRef = useRef(new Map());
  const cargandoRef = useRef(new Map());
  const ultimoTickRef = useRef(0);
  const fuenteCargaRef = useRef(null);
  const fuentePremioRef = useRef(null);
  const cargaTokenRef = useRef(0);
  const premioTokenRef = useRef(0);

  const obtenerContexto = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!ctxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ctxRef.current = new Ctx();
    }
    if (ctxRef.current.state === 'suspended') {
      ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, []);

  const cargarBuffer = useCallback(async (archivo) => {
    const existente = buffersRef.current.get(archivo);
    if (existente) return existente;

    const pendiente = cargandoRef.current.get(archivo);
    if (pendiente) return pendiente;

    const ctx = obtenerContexto();
    if (!ctx) return null;

    const promesa = fetch(rutaAudio(archivo))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((datos) => ctx.decodeAudioData(datos))
      .then((buffer) => {
        buffersRef.current.set(archivo, buffer);
        return buffer;
      })
      .catch((err) => {
        console.warn(`No se pudo cargar el audio "${archivo}":`, err);
        return null;
      })
      .finally(() => {
        cargandoRef.current.delete(archivo);
      });

    cargandoRef.current.set(archivo, promesa);
    return promesa;
  }, [obtenerContexto]);

  const reproducirBuffer = useCallback((buffer, { volumen = 1, loop = false, playbackRate = 1, offset = 0 } = {}) => {
    const ctx = obtenerContexto();
    if (!ctx || !buffer) return null;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = volumen;

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0, offset);
    return { source, gain };
  }, [obtenerContexto]);

  const reproducirTick = useCallback(() => {
    const ahora = performance.now();
    if (ahora - ultimoTickRef.current < MS_ENTRE_TICKS) return;
    ultimoTickRef.current = ahora;

    const buffer = buffersRef.current.get(AUDIO_TICK);
    if (buffer) {
      reproducirBuffer(buffer, { volumen: 0.2, playbackRate: 5.0 });
      return;
    }

    cargarBuffer(AUDIO_TICK);
  }, [cargarBuffer, reproducirBuffer]);

  const detenerCargaAudio = useCallback(() => {
    cargaTokenRef.current += 1;
    detenerFuente(fuenteCargaRef, 0.035);
  }, []);

  const iniciarCargaAudio = useCallback(() => {
    detenerCargaAudio();
    const token = cargaTokenRef.current;
    const inicioMs = performance.now();
    obtenerContexto();

    const buffer = buffersRef.current.get(AUDIO_CARGA);
    if (buffer) {
      fuenteCargaRef.current = reproducirBuffer(buffer, { volumen: 0.65 });
      return;
    }

    cargarBuffer(AUDIO_CARGA).then((decodificado) => {
      if (!decodificado || cargaTokenRef.current !== token) return;
      const offset = Math.max(0, (performance.now() - inicioMs) / 1000);
      if (offset >= decodificado.duration) return;
      fuenteCargaRef.current = reproducirBuffer(decodificado, { volumen: 0.65, offset });
    });
  }, [detenerCargaAudio, obtenerContexto, cargarBuffer, reproducirBuffer]);

  const reproducirSoltar = useCallback((fuerzaRaw = 0.5) => {
    obtenerContexto();
    const fuerza = Math.min(Math.max(fuerzaRaw, 0), 1);
    const opciones = {
      volumen: 0.68 + fuerza * 0.32,
      playbackRate: 0.82 + fuerza * 0.43,
    };
    const buffer = buffersRef.current.get(AUDIO_SOLTAR);
    if (buffer) {
      reproducirBuffer(buffer, opciones);
      return;
    }

    cargarBuffer(AUDIO_SOLTAR).then((decodificado) => {
      if (decodificado) reproducirBuffer(decodificado, opciones);
    });
  }, [obtenerContexto, cargarBuffer, reproducirBuffer]);

  const detenerPremio = useCallback(() => {
    premioTokenRef.current += 1;
    detenerFuente(fuentePremioRef);
  }, []);

  const reproducirPremio = useCallback((archivo) => {
    detenerPremio();
    const token = premioTokenRef.current;
    const loop = archivo === AUDIO_POR_DEFECTO;
    obtenerContexto();

    const buffer = buffersRef.current.get(archivo);
    if (buffer) {
      fuentePremioRef.current = reproducirBuffer(buffer, { volumen: 0.85, loop });
      return;
    }

    cargarBuffer(archivo).then((decodificado) => {
      if (!decodificado || premioTokenRef.current !== token) return;
      fuentePremioRef.current = reproducirBuffer(decodificado, { volumen: 0.85, loop });
    });
  }, [detenerPremio, obtenerContexto, cargarBuffer, reproducirBuffer]);

  const precargarAudios = useCallback((archivos) => {
    if (!ctxRef.current) return;
    archivos.forEach((archivo) => {
      if (archivo) cargarBuffer(archivo);
    });
  }, [cargarBuffer]);

  /** Deja el AudioContext activo y los sonidos base decodificados tras el primer gesto. */
  const prepararAudio = useCallback(() => {
    obtenerContexto();
    cargarBuffer(AUDIO_TICK);
    cargarBuffer(AUDIO_CARGA);
    cargarBuffer(AUDIO_SOLTAR);
    cargarBuffer(AUDIO_POR_DEFECTO);
  }, [obtenerContexto, cargarBuffer]);

  useEffect(() => {
    prepararAudio();
    const desbloquear = () => {
      obtenerContexto();
    };
    window.addEventListener('pointerdown', desbloquear, { capture: true, once: true });
    window.addEventListener('keydown', desbloquear, { capture: true, once: true });

    const buffers = buffersRef.current;
    const cargando = cargandoRef.current;
    return () => {
      window.removeEventListener('pointerdown', desbloquear, { capture: true });
      window.removeEventListener('keydown', desbloquear, { capture: true });
      detenerCargaAudio();
      detenerPremio();
      buffers.clear();
      cargando.clear();
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
  }, [prepararAudio, obtenerContexto, detenerCargaAudio, detenerPremio]);

  return {
    reproducirTick,
    reproducirPremio,
    detenerPremio,
    prepararAudio,
    precargarAudios,
    iniciarCargaAudio,
    detenerCargaAudio,
    reproducirSoltar,
  };
}

/**
 * Descarga las imágenes de los premios por adelantado para que el modal del
 * ganador no aparezca con el hueco en blanco mientras carga.
 */
export function usePrecargaImagenes(premios) {
  useEffect(() => {
    const unicas = [...new Set(premios.map((p) => p.imagen))];
    const imagenes = unicas.map((archivo) => {
      const img = new Image();
      img.src = rutaImagen(archivo);
      return img;
    });
    return () => imagenes.forEach((img) => { img.src = ''; });
  }, [premios]);
}
