// Ruta base servida por Vite; contempla despliegues bajo un subdirectorio.
export const BASE = import.meta.env.BASE_URL;

export const rutaAudio = (archivo) => `${BASE}assets/audio/${archivo}`;
export const rutaImagen = (archivo) => `${BASE}assets/img/${archivo}`;

export const AUDIO_TICK = 'tick.mp3';
export const AUDIO_POR_DEFECTO = 'aplausos.mp3';
export const AUDIO_CARGA = 'carga_boton_5s_grave.wav';
export const AUDIO_SOLTAR = 'soltar_arranque_rueda.wav';
export const IMAGEN_POR_DEFECTO = 'default.jpeg';
export const IMAGEN_GRACIAS = 'gracias.jpg';

// Duración del modal del ganador: más tiempo si el premio trae su propio audio.
export const MS_ANUNCIO_CON_AUDIO_PROPIO = 12000;
export const MS_ANUNCIO_ESTANDAR = 7000;

// El anuncio ignora el teclado un instante: con un botón físico de Enter en el
// escenario, un segundo pulso nervioso cerraría el premio antes de poder leerlo.
export const MS_BLOQUEO_CIERRE = 1500;

// Parámetros del cargador por tiempo de presión y giro proporcional.
export const MS_CARGA_MAX = 5000;
export const VUELTAS_CARGA_MIN = 2.0;
export const VUELTAS_CARGA_MAX = 10.0;
export const VUELTAS_ALEATORIAS_MAX = 1.6;
export const MS_GIRO_CARGA_MIN = 3800;
export const MS_GIRO_CARGA_MAX = 9000;
export const MS_GIRO_ALEATORIO_MAX = 600;
export const MS_ENTRE_TICKS = 40;
export const PROB_SUSPENSO_FLECHA = 0.28;
export const MS_SUSPENSO_FLECHA = 540;

// Cada modo guarda su propio progreso: cambiar de modo no mezcla ni borra listas.
export const MODOS = {
  regalos: {
    etiqueta: 'Regalos',
    icono: '🎁',
    clave: 'tombola-estado-v1',
    soloNumero: false,
    soloAplausos: false,
  },
  // Decide qué empleado pasa a la rifa de regalos: solo número y aplausos.
  empleados: {
    etiqueta: 'Empleados',
    icono: '👥',
    clave: 'tombola-empleados-v1',
    soloNumero: true,
    soloAplausos: true,
  },
};
export const MODO_INICIAL = 'regalos';
export const CLAVE_MODO = 'tombola-modo';
export const MS_FUNDIDO_MODO = 400;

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
