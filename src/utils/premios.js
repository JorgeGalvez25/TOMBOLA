import {
  AUDIO_POR_DEFECTO,
  IMAGEN_POR_DEFECTO,
  PALETA_COLORES,
  TEXTO_CLARO,
  TEXTO_OSCURO,
} from '../constantes.js';

// Los nombres de archivo vienen del JSON del usuario y terminan en una URL:
// se restringen a un nombre plano con extensión conocida para que no puedan
// salir de public/assets.
const RE_AUDIO = /^[\w-]+(\.[\w-]+)*\.(mp3|ogg|wav|m4a)$/i;
const RE_IMAGEN =/^[\w-]+(\.[\w-]+)*\.(jpe?g|png|webp|gif|avif)$/i;
const RE_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

const archivoSeguro = (valor, regex, porDefecto) => {
  if (typeof valor !== 'string') return porDefecto;
  const limpio = valor.trim();
  if (!limpio || limpio.includes('..') || !regex.test(limpio)) return porDefecto;
  return limpio;
};

/**
 * Convierte el JSON crudo en premios normalizados.
 * Nunca lanza: devuelve los premios válidos y la lista de problemas encontrados.
 */
export function validarPremios(datosRaw, { soloAplausos = false } = {}) {
  const errores = [];

  if (!Array.isArray(datosRaw)) {
    return { premios: [], errores: ['El archivo debe contener un arreglo de premios.'] };
  }
  if (datosRaw.length === 0) {
    return { premios: [], errores: ['El archivo no contiene ningún premio.'] };
  }

  const premios = [];

  datosRaw.forEach((item, index) => {
    const fila = index + 1;

    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      errores.push(`Elemento ${fila}: se esperaba un objeto.`);
      return;
    }

    const numero = typeof item.numero === 'number' || typeof item.numero === 'string'
      ? String(item.numero).trim()
      : '';
    const nombreCrudo = typeof item.nombre === 'string' ? item.nombre.trim() : '';
    // Con número de rifa, la rueda muestra el número y el regalo se revela en el anuncio.
    let nombre = nombreCrudo;
    if (numero) nombre = nombreCrudo ? `${numero} - ${nombreCrudo}` : numero;
    if (!nombre) {
      errores.push(`Elemento ${fila}: falta la propiedad "nombre" o "numero".`);
      return;
    }
    const descripcion = typeof item.descripcion === 'string' ? item.descripcion.trim() : '';

    const colorCrudo = typeof item.color === 'string' ? item.color.trim() : '';
    const color = RE_COLOR.test(colorCrudo)
      ? colorCrudo
      : PALETA_COLORES[premios.length % PALETA_COLORES.length];
    if (colorCrudo && !RE_COLOR.test(colorCrudo)) {
      errores.push(`Elemento ${fila}: color "${colorCrudo}" inválido, se usó uno de la paleta.`);
    }

    premios.push({
      id: `${fila}-${nombre}`,
      nombre,
      numero,
      descripcion,
      color,
      // Solo un color explícito del JSON se respeta; el resto se reparte por posición.
      colorFijo: RE_COLOR.test(colorCrudo),
      // En modo empleados siempre suenan los aplausos, aunque el JSON traiga su propio audio.
      audio: soloAplausos ? AUDIO_POR_DEFECTO : archivoSeguro(item.audio, RE_AUDIO, AUDIO_POR_DEFECTO),
      // El JSON original mezcla "Imagen" e "imagen".
      imagen: archivoSeguro(item.Imagen ?? item.imagen, RE_IMAGEN, IMAGEN_POR_DEFECTO),
    });
  });

  if (premios.length === 0) {
    errores.push('Ningún elemento del archivo resultó válido.');
  }

  return { premios, errores };
}

/**
 * Color del sector según su posición actual en la rueda. Se recalcula tras cada
 * giro para que, al ir saliendo premios, dos vecinos nunca queden del mismo color.
 */
export function colorSector(premio, indice, total) {
  if (premio.colorFijo) return premio.color;
  const n = PALETA_COLORES.length;
  let pos = indice % n;
  // El último sector toca al primero: si coinciden, se recorre un tono.
  if (total > 1 && indice === total - 1 && pos === 0) pos = 1;
  return PALETA_COLORES[pos];
}

const luminancia = (hex) => {
  const completo = hex.length === 4
    ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex;
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(completo.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Texto claro u oscuro, el que contraste más con el fondo del sector. */
export function colorTextoSobre(fondo) {
  const l = luminancia(fondo);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? TEXTO_OSCURO : TEXTO_CLARO;
}

/** Entero uniforme en [0, max) usando el CSPRNG del navegador. */
export function enteroAleatorio(max) {
  if (max <= 1) return 0;
  // Se descarta la cola del rango para que el módulo no sesgue el resultado.
  const limite = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  let valor;
  do {
    crypto.getRandomValues(buffer);
    valor = buffer[0];
  } while (valor >= limite);
  return valor % max;
}

export const aleatorioEntre = (min, max) => min + Math.random() * (max - min);
