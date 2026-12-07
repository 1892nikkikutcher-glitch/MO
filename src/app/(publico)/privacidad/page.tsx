import type { Metadata } from "next";
import { Titulo, Prosa } from "@/components/publico/MarcoPublico";
import type { Bloque } from "@/lib/contenidoPublico";

export const metadata: Metadata = {
  title: "Aviso de privacidad de MO",
  description:
    "Cómo trata MO los datos personales de los odontólogos que usan la plataforma y de los pacientes cuyos expedientes guardan en ella.",
  alternates: { canonical: "/privacidad" },
};

const bloques: Bloque[] = [
  {
    tipo: "p",
    texto:
      "Este aviso explica cómo trata MO (Mi Odontólogo) los datos personales, en términos de la Ley Federal de Protección de Datos Personales en Posesión de los Particulares. Aplica a las páginas públicas de MO y a la plataforma a la que se entra con una cuenta.",
  },
  { tipo: "h2", texto: "Quién es quién" },
  {
    tipo: "ul",
    items: [
      "Datos de los usuarios de MO (odontólogos y su equipo): MO es el responsable del tratamiento.",
      "Datos de los pacientes que cada consultorio guarda en su expediente: el responsable es el profesional o la clínica que atiende al paciente, y MO actúa solo como encargado, es decir, almacena y procesa la información siguiendo las instrucciones de ese consultorio. Los pacientes deben consultar el aviso de privacidad de su consultorio.",
    ],
  },
  { tipo: "h2", texto: "Qué datos recibimos de quienes usan MO" },
  {
    tipo: "ul",
    items: [
      "Datos de contacto y de cuenta: nombre, correo electrónico y número de WhatsApp.",
      "Datos profesionales y del consultorio: nombre del consultorio, cédula profesional, especialidad, domicilio, teléfono y logotipo.",
      "Datos de uso de la plataforma necesarios para que funcione y para cuidar su seguridad.",
      "Datos de facturación y de suscripción cuando se contrata un plan.",
    ],
  },
  { tipo: "h2", texto: "Para qué los usamos" },
  {
    tipo: "ul",
    items: [
      "Crear y mantener tu cuenta, y darte acceso a la plataforma.",
      "Prestar el servicio, dar soporte y atender tus sugerencias.",
      "Cobrar y administrar tu suscripción.",
      "Avisarte de novedades, cambios y promociones de MO. Puedes pedir que dejemos de enviarte estos avisos en cualquier momento.",
      "Proteger la plataforma contra usos indebidos.",
    ],
  },
  { tipo: "h2", texto: "Datos de salud de los pacientes" },
  {
    tipo: "p",
    texto:
      "Los expedientes que cada consultorio guarda en MO contienen datos personales sensibles. Son privados: solo pueden verlos las personas de ese consultorio que tengan acceso a su cuenta. MO no los usa para publicidad, no los vende y no los comparte con otros consultorios. Si un profesional decide compartir un caso con un colega a través de MO Conecta, solo lo ve el colega que él elija.",
  },
  { tipo: "h2", texto: "Con quién se comparten los datos" },
  {
    tipo: "p",
    texto:
      "MO no vende datos personales. Para operar, usamos proveedores de infraestructura y servicios, como el alojamiento y la base de datos en la nube (Google Firebase y Vercel), el envío de correos y el procesamiento de pagos. Estos proveedores tratan los datos solo para prestarnos su servicio. También podremos entregar información cuando una autoridad competente lo exija conforme a la ley.",
  },
  { tipo: "h2", texto: "Seguridad" },
  {
    tipo: "p",
    texto:
      "Aplicamos medidas técnicas y administrativas para proteger la información: acceso con cuenta y contraseña, separación de los datos de cada consultorio y reglas de acceso que impiden que un consultorio vea los datos de otro. Ningún sistema es infalible; si ocurriera una vulneración que afecte tus datos, te lo haremos saber.",
  },
  { tipo: "h2", texto: "Cookies y publicidad en las páginas públicas" },
  {
    tipo: "p",
    texto:
      "Las páginas públicas de MO (qué es MO, preguntas frecuentes, guías, privacidad y términos) pueden mostrar anuncios de terceros, como Google AdSense. Estos servicios pueden usar cookies para mostrar anuncios según tus visitas a este y otros sitios. Puedes administrar tus preferencias de anuncios en la configuración de anuncios de Google. Dentro de la plataforma, con la sesión iniciada, no se muestra publicidad ni se usan cookies publicitarias.",
  },
  { tipo: "h2", texto: "Tus derechos" },
  {
    tipo: "p",
    texto:
      "Tienes derecho a acceder a tus datos personales, rectificarlos, cancelarlos u oponerte a su tratamiento (derechos ARCO), y a revocar tu consentimiento. Para ejercerlos, escríbenos desde la plataforma con la opción «Enviar sugerencia» indicando que se trata de una solicitud de privacidad. Si eres paciente y quieres ejercer estos derechos sobre tu expediente, hazlo directamente con el consultorio que te atiende.",
  },
  { tipo: "h2", texto: "Cambios a este aviso" },
  {
    tipo: "p",
    texto:
      "Podemos actualizar este aviso. La versión vigente siempre estará en esta página, con su fecha de actualización: diciembre de 2026.",
  },
];

export default function Privacidad() {
  return (
    <>
      <Titulo subtitulo="Última actualización: diciembre de 2026.">Aviso de privacidad</Titulo>
      <Prosa bloques={bloques} />
    </>
  );
}
