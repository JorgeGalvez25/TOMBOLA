/**
 * Controles flotantes bajo la rueda. El botón de girar desaparece mientras la
 * rueda se mueve y mientras se anuncia al ganador; reaparece al cerrar el
 * anuncio, que es la señal de que le toca a la siguiente persona. El giro no
 * se puede detener: debe verse completo para que nadie dude del resultado.
 */
export default function ControlesGiro({ hayPremios, girando, anunciando, estatus, senalado, onGirar }) {
  const mostrarGirar = hayPremios && !girando && !anunciando;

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

      {mostrarGirar && (
        <button type="button" id="btnGirar" onClick={onGirar}>
          ¡GIRAR RUEDA!
          <span className="btnGirar-atajo">o presiona Enter</span>
        </button>
      )}

      <p id="statusInfo" className={`estatus estatus--${estatus.tipo}`} role="status" aria-live="polite">
        {estatus.texto}
      </p>
    </div>
  );
}
