import { useEffect, useState } from 'react';

const ESTADO_VACIO = { originales: [], restantes: [], historial: [] };

const esArregloDePremios = (valor) =>
  Array.isArray(valor) && valor.every((p) => p && typeof p.nombre === 'string');

/** Lee el estado guardado. Cualquier dato corrupto se descarta en silencio. */
export function leerEstadoGuardado(clave) {
  try {
    const crudo = localStorage.getItem(clave);
    if (!crudo) return ESTADO_VACIO;

    const datos = JSON.parse(crudo);
    if (
      !esArregloDePremios(datos?.originales) ||
      !esArregloDePremios(datos?.restantes) ||
      !esArregloDePremios(datos?.historial)
    ) {
      return ESTADO_VACIO;
    }
    return datos;
  } catch {
    return ESTADO_VACIO;
  }
}

export function borrarEstadoGuardado(clave) {
  try {
    localStorage.removeItem(clave);
  } catch {
    // Modo privado o almacenamiento bloqueado: la app sigue funcionando sin persistir.
  }
}

/** Guarda el estado cada vez que cambia, sin romper si localStorage no está disponible. */
export function usePersistencia(clave, estado) {
  const [disponible, setDisponible] = useState(true);

  useEffect(() => {
    if (!disponible) return;
    if (estado.originales.length === 0 && estado.historial.length === 0) return;

    try {
      localStorage.setItem(clave, JSON.stringify(estado));
    } catch {
      setDisponible(false);
    }
  }, [clave, estado, disponible]);
}
