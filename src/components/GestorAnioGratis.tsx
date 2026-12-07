"use client";

import { useEffect, useRef } from "react";
import { usePatientData } from "@/context/PatientDataContext";
import { auth } from "@/lib/firebase";
import { CAMPANA_ANIO_GRATIS } from "@/lib/planesConfig";
import { aplicaBeneficioDeLanzamiento, normalizarCodigoReferido, normalizarTipoCuenta } from "@/lib/anioGratis";
import { normalizarWhatsappMx } from "@/lib/avisoAnioGratis";

/** Clave donde la pantalla de entrada guarda el WhatsApp que dio quien se registra, hasta que el servidor lo guarda. */
export const CLAVE_WHATSAPP = "mo:whatsappRegistro";

/** Clave donde la pantalla de entrada guarda lo que eligió quien se registra: "consultorio" o "clinica". */
export const CLAVE_TIPO_CUENTA = "mo:tipoCuenta";

/** Clave donde la pantalla de entrada guarda el código de referido de quien llegó por una invitación (?ref=). */
export const CLAVE_CODIGO_REFERIDO = "mo:codigoReferido";

async function llamar(ruta: string, cuerpo?: unknown): Promise<{ ok: boolean; datos: Record<string, unknown> }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) return { ok: false, datos: {} };
  const res = await fetch(ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(cuerpo ?? {}),
  });
  const datos = await res.json().catch(() => ({}));
  return { ok: res.ok, datos };
}

/** No pinta nada: hace tres encargos en segundo plano para la clínica propia del usuario que inició sesión.
 *
 * 1. Si llegó por una invitación (?ref=), le dice al servidor con qué código.
 * 2. Si la campaña "Año gratis" sigue abierta y aún no tiene su año, lo reclama.
 * 3. Si fue invitado y ya registró su primer paciente, activa el referido (ahí ganan días ambos).
 *
 * Todo lo decide el servidor; aquí solo se avisa. Cada encargo se intenta una vez por sesión de navegador
 * (y de nuevo si el estado cambia), así que un fallo de red se reintenta en la siguiente visita. */
export default function GestorAnioGratis() {
  const { clinicInfo, patients, miRol } = usePatientData();
  const yaIntento = useRef({ referido: false, reclamo: false, confirmar: false, contacto: false });

  const uid = auth.currentUser?.uid;
  // La cuenta del dueño de la plataforma no gasta un lugar de la campaña.
  const esDuenoDeLaPlataforma = !!uid && uid === process.env.NEXT_PUBLIC_ADMIN_UID;
  const esMiClinica = !!clinicInfo && !!uid && clinicInfo.ownerId === uid && miRol === "admin" && !esDuenoDeLaPlataforma;
  const hayPaciente = patients.length > 0;

  useEffect(() => {
    if (!esMiClinica || !clinicInfo) return;

    // 1) Código de referido guardado al registrarse.
    if (!yaIntento.current.referido && !clinicInfo.referidoPor) {
      let codigo = "";
      try {
        codigo = normalizarCodigoReferido(localStorage.getItem(CLAVE_CODIGO_REFERIDO));
      } catch {
        codigo = "";
      }
      if (codigo) {
        yaIntento.current.referido = true;
        llamar("/api/cuenta/aplicar-referido", { codigo })
          .then(({ ok }) => {
            // Con respuesta del servidor (acepte o no el código) ya no hay nada que reintentar.
            if (ok) {
              try {
                localStorage.removeItem(CLAVE_CODIGO_REFERIDO);
              } catch {
                // sin almacenamiento: no pasa nada
              }
            }
          })
          .catch(() => {
            yaIntento.current.referido = false;
          });
      }
    }

    // 2) Año gratis.
    // Solo consultorios: una cuenta ya registrada como clínica (plan Clínicas) no lo reclama.
    if (CAMPANA_ANIO_GRATIS.activa && !yaIntento.current.reclamo && !clinicInfo.anioGratisHasta && aplicaBeneficioDeLanzamiento(clinicInfo)) {
      yaIntento.current.reclamo = true;
      // Lo que eligió al registrarse en este navegador; sin esa elección (cuenta anterior o de otro equipo) se trata como consultorio.
      let tipoCuenta: string | undefined;
      try {
        tipoCuenta = normalizarTipoCuenta(localStorage.getItem(CLAVE_TIPO_CUENTA));
      } catch {
        tipoCuenta = undefined;
      }
      llamar("/api/cuenta/reclamar-anio-gratis", { tipoCuenta }).catch(() => {
        yaIntento.current.reclamo = false;
      });
    }

    // 2b) WhatsApp que dio al registrarse: se guarda una vez en la clínica para poder avisarle de novedades.
    if (!yaIntento.current.contacto && !clinicInfo.whatsappContacto) {
      let whatsapp = "";
      try {
        whatsapp = normalizarWhatsappMx(localStorage.getItem(CLAVE_WHATSAPP));
      } catch {
        whatsapp = "";
      }
      if (whatsapp) {
        yaIntento.current.contacto = true;
        llamar("/api/cuenta/contacto", { whatsapp })
          .then(({ ok }) => {
            if (ok) {
              try {
                localStorage.removeItem(CLAVE_WHATSAPP);
              } catch {
                // sin almacenamiento: no pasa nada
              }
            }
          })
          .catch(() => {
            yaIntento.current.contacto = false;
          });
      }
    }

    // 3) Activar el referido cuando ya hay un primer paciente.
    if (!yaIntento.current.confirmar && clinicInfo.referidoPor && !clinicInfo.referidoActivado && hayPaciente) {
      yaIntento.current.confirmar = true;
      llamar("/api/cuenta/confirmar-referido").catch(() => {
        yaIntento.current.confirmar = false;
      });
    }
  }, [esMiClinica, clinicInfo, hayPaciente]);

  return null;
}
