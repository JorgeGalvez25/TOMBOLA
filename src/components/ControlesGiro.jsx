/**
 * Controles flotantes bajo la rueda. El botón de girar desaparece mientras la
 * rueda se mueve y mientras se anuncia al ganador; reaparece al cerrar el
 * anuncio, que es la señal de que le toca a la siguiente persona. El giro no
 * se puede detener: debe verse completo para que nadie dude del resultado.
 */
const PROGRESO_ARIA = [0, 35, 70, 80, 95];

export default function ControlesGiro({
  hayPremios,
  girando,
  cargando,
  nivelCarga,
  barraRef,
  anunciando,
  estatus,
  senalado,
  onGirar,
}) {
  const mostrarGirar = hayPremios && !girando && !anunciando;
  const porcentaje = PROGRESO_ARIA[nivelCarga] ?? 0;

  return (
    <div className="controles-flotantes">
      {/* Cambia muchas veces por segundo durante el giro: se oculta a lectores de
          pantalla, que ya reciben el resultado por el estatus y el anuncio. */}
      {hayPremios && senalado && (
        <div
          className={`indicador-numero ${girando ? 'indicador-numero--girando' : ''}`}
          aria-hidden="true"
        >
          <span className="indicador-numero-etiqueta">NÚMERO</span>
          <span className="indicador-numero-valor">{senalado.texto}</span>
        </div>
      )}

      {hayPremios && (
        <div className="barra-fuerza-bloque" aria-hidden={!cargando}>
          <div
            className={`barra-fuerza ${cargando ? 'barra-fuerza--cargando' : ''} ${nivelCarga >= 2 ? 'barra-fuerza--alta' : ''} ${nivelCarga >= 4 ? 'barra-fuerza--maxima' : ''}`}
            role="progressbar"
            aria-label="Fuerza del giro"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcentaje}
          >
            <div ref={barraRef} className="barra-fuerza-relleno" />
            <div className="barra-fuerza-marca" style={{ bottom: '25%' }} />
            <div className="barra-fuerza-marca" style={{ bottom: '50%' }} />
            <div className="barra-fuerza-marca" style={{ bottom: '75%' }} />
          </div>
        </div>
      )}

      {mostrarGirar && (
        <button type="button" id="btnGirar" onClick={() => onGirar()}>
          ¡GIRAR RUEDA!
          <span className="btnGirar-atajo">mantén Enter o la ruleta</span>
        </button>
      )}

      <p id="statusInfo" className={`estatus estatus--${estatus.tipo}`} role="status" aria-live="polite">
        {estatus.texto}
      </p>
    </div>
  );
}
