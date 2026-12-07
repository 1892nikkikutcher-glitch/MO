import type { Metadata } from "next";
import { Titulo, Prosa } from "@/components/publico/MarcoPublico";
import type { Bloque } from "@/lib/contenidoPublico";

export const metadata: Metadata = {
  title: "Términos y condiciones de MO",
  description: "Condiciones de uso de la plataforma MO (Mi Odontólogo) para consultorios dentales.",
  alternates: { canonical: "/terminos" },
};

const bloques: Bloque[] = [
  {
    tipo: "p",
    texto:
      "Al crear una cuenta o usar MO (Mi Odontólogo) aceptas estas condiciones. Si no estás de acuerdo con ellas, no uses la plataforma.",
  },
  { tipo: "h2", texto: "El servicio" },
  {
    tipo: "p",
    texto:
      "MO es una herramienta de gestión para consultorios dentales: expediente, agenda, recetas, presupuestos, pagos y documentos. Es un apoyo para el trabajo del profesional; no presta servicios médicos ni sustituye el criterio clínico de quien atiende.",
  },
  { tipo: "h2", texto: "Tu cuenta" },
  {
    tipo: "ul",
    items: [
      "Debes dar información verdadera y mantenerla actualizada.",
      "Eres responsable de la confidencialidad de tu contraseña y de lo que se haga desde tu cuenta. Avísanos si sospechas un uso no autorizado.",
      "Si das acceso a personas de tu equipo, tú decides qué pueden ver y hacer, y eres responsable de ese acceso.",
    ],
  },
  { tipo: "h2", texto: "Tus datos y los de tus pacientes" },
  {
    tipo: "p",
    texto:
      "La información que guardas en MO, incluidos los expedientes de tus pacientes, es tuya. Como responsable de esos datos, eres tú quien debe contar con el aviso de privacidad y los consentimientos que correspondan, y cumplir con la normatividad sanitaria y de protección de datos aplicable a tu práctica. MO los trata solo para prestarte el servicio, como se explica en el aviso de privacidad.",
  },
  { tipo: "h2", texto: "Uso permitido" },
  {
    tipo: "ul",
    items: [
      "Usar MO solo para fines lícitos y relacionados con tu práctica.",
      "No intentar acceder a datos de otros consultorios, ni alterar o interrumpir el funcionamiento de la plataforma.",
      "No usar MO para enviar mensajes no solicitados ni para suplantar a otras personas.",
    ],
  },
  { tipo: "h2", texto: "Planes, pruebas y promociones" },
  {
    tipo: "p",
    texto:
      "MO puede ofrecer un periodo de prueba, planes de suscripción y promociones por tiempo o cupo limitados, con las condiciones que se indiquen al momento de contratarlos. Las promociones aplican al tipo de cuenta que se señale en cada una y pueden terminar cuando se agote su cupo o su vigencia.",
  },
  { tipo: "h2", texto: "Disponibilidad y cambios" },
  {
    tipo: "p",
    texto:
      "Trabajamos para que la plataforma esté disponible de forma continua, pero no podemos garantizar que no haya interrupciones por mantenimiento o por causas ajenas a nosotros. Podemos mejorar, cambiar o retirar funciones; si un cambio afecta de forma importante el servicio contratado, lo avisaremos.",
  },
  { tipo: "h2", texto: "Suspensión y cierre de la cuenta" },
  {
    tipo: "p",
    texto:
      "Puedes dejar de usar MO cuando quieras. Podemos suspender una cuenta que incumpla estas condiciones o que ponga en riesgo la seguridad de la plataforma. Te recomendamos conservar tus propios respaldos de la información que necesites guardar por obligación legal, como el expediente clínico.",
  },
  { tipo: "h2", texto: "Limitación de responsabilidad" },
  {
    tipo: "p",
    texto:
      "MO es una herramienta de apoyo. La atención a los pacientes, las decisiones clínicas y el cumplimiento de las normas sanitarias son responsabilidad del profesional. En la medida que permita la ley, MO no responde por daños derivados de decisiones tomadas con la información registrada en la plataforma.",
  },
  { tipo: "h2", texto: "Cambios a estas condiciones" },
  {
    tipo: "p",
    texto:
      "Podemos actualizar estas condiciones. La versión vigente estará siempre en esta página, con su fecha de actualización: diciembre de 2026. Seguir usando MO después de un cambio significa que lo aceptas.",
  },
];

export default function Terminos() {
  return (
    <>
      <Titulo subtitulo="Última actualización: diciembre de 2026.">Términos y condiciones</Titulo>
      <Prosa bloques={bloques} />
    </>
  );
}
