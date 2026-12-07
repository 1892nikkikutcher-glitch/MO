import type { Metadata } from "next";
import Link from "next/link";
import { Titulo, Prosa } from "@/components/publico/MarcoPublico";
import type { Bloque } from "@/lib/contenidoPublico";

export const metadata: Metadata = {
  title: "Qué es MO, la plataforma para consultorios dentales",
  description:
    "MO (Mi Odontólogo) reúne el expediente, la agenda, las recetas, los presupuestos y los pagos de tu consultorio dental en un solo lugar.",
  alternates: { canonical: "/que-es-mo" },
};

const bloques: Bloque[] = [
  {
    tipo: "p",
    texto:
      "MO, Mi Odontólogo, es una plataforma en línea para consultorios dentales. Sirve para llevar en un solo lugar lo que normalmente anda repartido entre libretas, hojas de cálculo, chats y carpetas: los pacientes, sus expedientes, la agenda, las recetas, los presupuestos y los pagos.",
  },
  { tipo: "h2", texto: "Lo que puedes hacer con MO" },
  {
    tipo: "ul",
    items: [
      "Expediente clínico por paciente: historia clínica, notas de evolución, fotografías, consentimientos informados y documentos firmados, cada uno con fecha y hora.",
      "Agenda con varios médicos y unidades, y mensajes de confirmación de cita por WhatsApp.",
      "Recetas en PDF con los datos y la firma del médico, listas para enviar al paciente.",
      "Presupuestos y planes de tratamiento claros, con seguimiento de lo aceptado y lo pendiente.",
      "Pagos, recibos y estados de cuenta por paciente, con control de gastos y reportes del consultorio.",
      "Formatos del expediente y documentos para imprimir, como consentimientos, hoja de indicaciones y hoja de alta.",
      "Inventario de materiales, bitácora de RPBI, mantenimiento de equipos y seguimiento de la regulación sanitaria.",
      "Membresías y cashback para fidelizar a tus pacientes, y campañas de salud bucal.",
      "MO Conecta: comparte un caso con un colega que tú elijas para pedir una opinión o hacer una interconsulta.",
    ],
  },
  { tipo: "h2", texto: "Pensada para el trabajo diario del consultorio" },
  {
    tipo: "p",
    texto:
      "MO funciona desde el navegador, en computadora, tableta o celular, sin instalar programas. Tus datos son los mismos en todos tus dispositivos y cada persona del equipo entra con su propia cuenta, viendo solo lo que su función necesita.",
  },
  { tipo: "h2", texto: "Privacidad primero" },
  {
    tipo: "p",
    texto:
      "Los datos de cada consultorio son privados. La información de tus pacientes no se comparte con nadie fuera de tu equipo, salvo que tú decidas enviar un caso a un colega. Dentro de la plataforma, con la sesión iniciada, no se muestra publicidad.",
  },
  { tipo: "h2", texto: "Cómo empezar" },
  {
    tipo: "p",
    texto:
      "Crea tu cuenta con tu correo, registra a tu primer paciente y agenda su cita. Puedes probar la plataforma antes de pagar, y por el momento hay una promoción de lanzamiento para los primeros consultorios que se registren.",
  },
];

export default function QueEsMo() {
  return (
    <>
      <Titulo subtitulo="Un expediente, una agenda y un control de pagos que sí se entienden, hechos para odontólogos.">
        Qué es MO
      </Titulo>
      <Prosa bloques={bloques} />
      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/" className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-opacity hover:opacity-90">
          Probar MO
        </Link>
        <Link href="/guias" className="rounded-lg border border-edge/20 px-5 py-2.5 text-sm font-semibold text-ink/80 transition-colors hover:bg-surface">
          Leer las guías para dentistas
        </Link>
      </div>
    </>
  );
}
