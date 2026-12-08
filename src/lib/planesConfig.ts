/** MO ya se cobra: la pantalla de Planes está activa, con la prueba de 14 días y los planes de pago (Stripe).
 *
 * `MO_ES_GRATIS` solo existe para poder volver a dar MO gratis de un momento a otro: en `true`, nadie queda
 * bloqueado al terminar la prueba, la página Planes muestra un candado y el menú Planes lleva un candado. */
export const MO_ES_GRATIS = false;

/** Primer día en que MO empezó a cobrarse (AAAA-MM-DD). Las clínicas que ya estaban usando MO cuando era gratis
 * no amanecen bloqueadas: su prueba de 14 días cuenta desde este día. Una clínica nueva cuenta desde que se registra. */
export const INICIO_DEL_COBRO = "2026-10-27";

/** Campaña "Año gratis para los primeros consultorios".
 *
 * - `activa`: en `false` se cierra la campaña (nadie más reclama lugar; quien ya lo tiene lo conserva).
 * - `cupo`: cuántos consultorios pueden reclamar el año gratis. Lo cuenta el servidor (plataforma/fundadores).
 * - `dias`: duración del beneficio, contada desde el día en que se reclama.
 *
 * Cambiar estos valores no toca a quien ya reclamó: su fecha de término ya quedó guardada. */
export const CAMPANA_ANIO_GRATIS = {
  // Encendida el 2026-12-04 (cupo y duración confirmados; reglas de Firestore publicadas ese mismo día).
  activa: true,
  cupo: 300,
  dias: 365,
} as const;

/** Referidos entre doctores: cuando un colega invitado registra su primer paciente, a quien lo invitó y al
 * invitado se les suman estos días gratis. `TOPE_DIAS_POR_REFERIDOS` limita lo que puede ganar una sola clínica. */
export const REFERIDOS = {
  // 28 días = 4 semanas exactas.
  diasParaQuienInvita: 28,
  diasParaElInvitado: 28,
  topeDiasPorReferidos: 364, // 13 referidos de 28 días = 52 semanas
  /** Un código solo se puede aplicar en una clínica recién creada (días desde su registro). */
  ventanaParaAplicarCodigoDias: 7,
} as const;
