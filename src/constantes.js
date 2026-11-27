// Ruta base servida por Vite; contempla despliegues bajo un subdirectorio.
export const BASE = import.meta.env.BASE_URL;

export const rutaAudio = (archivo) => `${BASE}assets/audio/${archivo}`;
export const rutaImagen = (archivo) => `${BASE}assets/img/${archivo}`;

export const AUDIO_TICK = 'tick.mp3';
export const AUDIO_POR_DEFECTO = 'aplausos.mp3';
export const IMAGEN_POR_DEFECTO = 'default.jpeg';
export const IMAGEN_GRACIAS = 'gracias.jpg';

// Duración del modal del ganador: más tiempo si el premio trae su propio audio.
export const MS_ANUNCIO_CON_AUDIO_PROPIO = 12000;
export const MS_ANUNCIO_ESTANDAR = 7000;

// El anuncio ignora el teclado un instante: con un botón físico de Enter en el
// escenario, un segundo pulso nervioso cerraría el premio antes de poder leerlo.
export const MS_BLOQUEO_CIERRE = 1500;

// Parámetros del giro dirigido (el ganador ya está elegido antes de animar).
export const MS_GIRO_MIN = 6000;
export const MS_GIRO_MAX = 8500;
export const VUELTAS_MIN = 5;
export const VUELTAS_MAX = 8;
export const MS_ENTRE_TICKS = 40;

export const CLAVE_ALMACENAMIENTO = 'tombola-estado-v1';

// Paleta de la posada (cascanueces). Alterna tonos rojizos con no rojizos para
// que los vecinos se distingan; el texto se elige claro u oscuro por sector.
export const PALETA_COLORES = [
  '#5B1F24', // burgundy
  '#E2D8C7', // warm beige
  '#7A4E36', // walnut brown
  '#5A6248', // olive green
  '#A25A3F', // terracotta
  '#B4935A', // antique brass
];

export const TEXTO_CLARO = '#FFF8EC';
export const TEXTO_OSCURO = '#1A1A1A';
