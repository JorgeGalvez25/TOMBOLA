import { useEffect, useRef, useState } from 'react';
import { CLAVE_MODO, MODOS, MODO_INICIAL, MS_FUNDIDO_MODO } from './constantes.js';
import TombolaPro from './TombolaPro.jsx';

function leerModo() {
  try {
    const guardado = localStorage.getItem(CLAVE_MODO);
    return guardado in MODOS ? guardado : MODO_INICIAL;
  } catch {
    return MODO_INICIAL;
  }
}

export default function App() {
  const [modo, setModo] = useState(leerModo);
  const [fundido, setFundido] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_MODO, modo);
    } catch {
      // Sin almacenamiento, el modo simplemente no se recuerda al recargar.
    }
  }, [modo]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const otroModo = modo === 'regalos' ? 'empleados' : 'regalos';

  // El cambio ocurre con la pantalla en negro para que el proyector no muestre
  // el reacomodo de la rueda ni el parpadeo del remontaje.
  const cambiarModo = () => {
    if (fundido) return;
    setFundido(true);
    timerRef.current = setTimeout(() => {
      setModo(otroModo);
      timerRef.current = setTimeout(() => setFundido(false), 60);
    }, MS_FUNDIDO_MODO);
  };

  return (
    <>
      {/* La key remonta la tómbola: cada modo arranca con su propio estado guardado. */}
      <TombolaPro
        key={modo}
        modo={MODOS[modo]}
        etiquetaOtroModo={MODOS[otroModo].etiqueta}
        onCambiarModo={cambiarModo}
      />
      <div className={`fundido-modo${fundido ? ' activo' : ''}`} aria-hidden="true" />
    </>
  );
}
