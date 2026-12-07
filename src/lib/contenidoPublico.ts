/** Contenido de las páginas públicas de MO (guías, preguntas frecuentes). Vive aparte de las pantallas para que sea fácil
 * de revisar y de ampliar: agregar una guía es agregar un objeto a GUIAS. Nada de esto toca datos de pacientes. */

export const SITIO_URL = "https://mo-ten-lime.vercel.app";

export type Bloque =
  | { tipo: "h2"; texto: string }
  | { tipo: "p"; texto: string }
  | { tipo: "ul"; items: string[] };

export type Guia = {
  slug: string;
  titulo: string;
  resumen: string;
  minutos: number;
  actualizado: string;
  bloques: Bloque[];
};

export const AVISO_GUIAS =
  "Esta guía es informativa y está pensada para orientar el trabajo diario de un consultorio dental. No sustituye la lectura de la norma vigente ni la asesoría de un profesional legal o sanitario.";

export const GUIAS: Guia[] = [
  {
    slug: "expediente-clinico-odontologico-nom-004",
    titulo: "Expediente clínico odontológico: qué debe contener según la NOM-004",
    resumen:
      "Los elementos que pide la NOM-004-SSA3-2012 para el expediente clínico, cómo se llevan en un consultorio dental y por cuánto tiempo se conservan.",
    minutos: 6,
    actualizado: "diciembre de 2026",
    bloques: [
      {
        tipo: "p",
        texto:
          "El expediente clínico es el conjunto de documentos, escritos o electrónicos, donde el consultorio registra la atención que da a cada paciente. En México lo regula la Norma Oficial Mexicana NOM-004-SSA3-2012, «Del expediente clínico», y en odontología se complementa con la NOM-013-SSA2-2015 para la prevención y el control de las enfermedades bucales.",
      },
      { tipo: "h2", texto: "Datos generales que debe llevar todo registro" },
      {
        tipo: "ul",
        items: [
          "Nombre del establecimiento y, en su caso, de la institución a la que pertenece.",
          "Nombre, sexo, edad y domicilio del paciente.",
          "Fecha y hora en que se elaboró cada documento.",
          "Nombre completo y firma de quien lo elabora.",
        ],
      },
      { tipo: "h2", texto: "La historia clínica" },
      {
        tipo: "p",
        texto:
          "Es la primera consulta puesta por escrito. La norma pide, como mínimo, estos apartados, que en un consultorio dental se adaptan a la boca y al estado general del paciente:",
      },
      {
        tipo: "ul",
        items: [
          "Interrogatorio: ficha de identificación, antecedentes heredofamiliares, personales patológicos y no patológicos (alergias, medicamentos, enfermedades crónicas, embarazo) y motivo de la consulta.",
          "Exploración física: signos vitales cuando aplique, exploración de cabeza y cuello, tejidos blandos, periodonto y dientes.",
          "Resultados de estudios de laboratorio o gabinete, como radiografías.",
          "Diagnóstico o problemas clínicos, pronóstico e indicación terapéutica (el plan de tratamiento).",
        ],
      },
      { tipo: "h2", texto: "Notas de evolución y otros documentos" },
      {
        tipo: "p",
        texto:
          "Cada visita genera una nota de evolución: qué se hizo, cómo respondió el paciente y qué sigue. Además, el expediente suele incluir las cartas de consentimiento informado, las recetas expedidas, los presupuestos aceptados y, cuando corresponde, la hoja de alta o de referencia a otro profesional.",
      },
      { tipo: "h2", texto: "Reglas de forma que sí se revisan" },
      {
        tipo: "ul",
        items: [
          "Las notas deben ser legibles, sin enmendaduras ni tachaduras. Si hay un error, se aclara en una nueva nota, no se borra.",
          "Se redactan con lenguaje técnico y con fecha, hora y firma.",
          "El expediente es del prestador del servicio, pero la información que contiene pertenece al paciente y es confidencial. Solo se entrega a terceros en los casos que marca la ley.",
        ],
      },
      { tipo: "h2", texto: "¿Cuánto tiempo se conserva?" },
      {
        tipo: "p",
        texto:
          "La norma establece un mínimo de cinco años contados a partir de la fecha del último acto médico. Durante ese tiempo el expediente debe poder consultarse completo, también cuando es electrónico.",
      },
      { tipo: "h2", texto: "Consejo práctico" },
      {
        tipo: "p",
        texto:
          "Lo que más falla en la práctica no es la historia clínica, sino la continuidad: notas de evolución que faltan, consentimientos sin firma o documentos sin fecha. Un sistema que te recuerde qué falta por paciente y que guarde la fecha y la hora de cada registro te ahorra la mayoría de esos problemas.",
      },
    ],
  },
  {
    slug: "consentimiento-informado-en-odontologia",
    titulo: "Consentimiento informado en odontología: cuándo pedirlo y qué debe incluir",
    resumen:
      "Cuándo hace falta una carta de consentimiento, qué datos debe llevar según la NOM-004 y cómo explicarla para que el paciente realmente entienda.",
    minutos: 5,
    actualizado: "diciembre de 2026",
    bloques: [
      {
        tipo: "p",
        texto:
          "El consentimiento informado es el documento con el que el paciente, o quien legalmente lo representa, acepta un procedimiento después de recibir información clara sobre sus riesgos y beneficios. La NOM-004-SSA3-2012 lo llama «carta de consentimiento bajo información» y lo exige en los procedimientos con fines de diagnóstico, terapéuticos o de rehabilitación que lo ameriten.",
      },
      { tipo: "h2", texto: "¿Cuándo conviene pedirlo?" },
      {
        tipo: "ul",
        items: [
          "Antes de procedimientos invasivos: extracciones, cirugía de terceros molares, implantes, endodoncia, injertos o cirugía periodontal.",
          "Antes de tratamientos con riesgo o resultado variable: ortodoncia, blanqueamientos, rehabilitaciones extensas.",
          "Cuando se usa anestesia o sedación, o cuando el paciente es menor de edad o no puede decidir por sí mismo.",
          "Siempre que cambie el plan de tratamiento de manera importante.",
        ],
      },
      { tipo: "h2", texto: "Qué debe llevar la carta" },
      {
        tipo: "ul",
        items: [
          "Nombre del establecimiento y del profesional que atiende.",
          "Nombre completo del paciente y, en su caso, de su representante legal, padre, madre o tutor.",
          "Lugar y fecha.",
          "El procedimiento que se autoriza, descrito en lenguaje comprensible.",
          "Los riesgos y beneficios esperados, y las alternativas, incluida la de no tratarse.",
          "La autorización para atender contingencias o urgencias derivadas del propio procedimiento.",
          "Nombre completo y firma de quien autoriza y de dos testigos.",
        ],
      },
      { tipo: "h2", texto: "Que sea una conversación y no solo una firma" },
      {
        tipo: "p",
        texto:
          "Un consentimiento firmado sin explicación vale poco, tanto para el paciente como para ti. Dedica un par de minutos a explicar con palabras sencillas qué se va a hacer, qué puede salir mal y qué puede esperar después. Pregunta si quedó alguna duda y anota en el expediente que se explicó.",
      },
      { tipo: "h2", texto: "Dónde guardarlo" },
      {
        tipo: "p",
        texto:
          "La carta firmada forma parte del expediente y se conserva con él, al menos cinco años desde el último acto médico. Si trabajas con papel, escanéala o fotografíala y asócíala al paciente; si trabajas en digital, conserva la imagen del documento firmado junto con la fecha en que se firmó.",
      },
    ],
  },
  {
    slug: "reducir-inasistencias-en-el-consultorio-dental",
    titulo: "Cómo reducir las inasistencias en el consultorio dental",
    resumen:
      "Siete hábitos sencillos, de confirmación y de organización, que bajan las citas perdidas sin incomodar al paciente.",
    minutos: 5,
    actualizado: "diciembre de 2026",
    bloques: [
      {
        tipo: "p",
        texto:
          "Una cita que no se cumple es una hora de sillón, de material preparado y de equipo que no se recupera. En un consultorio pequeño, unas pocas inasistencias a la semana se notan en el ingreso del mes. Lo bueno es que casi todas se pueden prevenir con orden.",
      },
      { tipo: "h2", texto: "1. Confirma siempre, y un día antes" },
      {
        tipo: "p",
        texto:
          "Un mensaje de WhatsApp el día anterior con fecha, hora, nombre del profesional y dos opciones claras de respuesta (confirmo o reagendo) resuelve más que cualquier política de cancelación. Si el paciente no responde, vale la pena una llamada corta.",
      },
      { tipo: "h2", texto: "2. Ofrece reagendar, no solo cancelar" },
      {
        tipo: "p",
        texto:
          "Muchos pacientes no avisan porque les da pena. Si el mensaje dice que mover la cita es fácil, la mayoría avisa a tiempo y tú puedes ofrecer ese espacio a otra persona.",
      },
      { tipo: "h2", texto: "3. Explica el motivo y lo que sigue" },
      {
        tipo: "p",
        texto:
          "Quien entiende que la siguiente cita es parte de un tratamiento (por ejemplo, el control de una endodoncia o el ajuste de una ortodoncia) falta menos que quien solo recibe «regresa en un mes».",
      },
      { tipo: "h2", texto: "4. Define una política de tolerancia y compártela" },
      {
        tipo: "ul",
        items: [
          "Cuántos minutos de tolerancia hay antes de reagendar.",
          "Con cuánta anticipación debe avisar el paciente para mover la cita.",
          "Qué pasa si falta repetidamente (por ejemplo, anticipo para apartar el horario).",
        ],
      },
      {
        tipo: "p",
        texto:
          "Lo importante es que la regla se diga al agendar y se repita en el mensaje de confirmación, con un tono amable.",
      },
      { tipo: "h2", texto: "5. Agenda con intención" },
      {
        tipo: "p",
        texto:
          "Los tratamientos largos o de mayor costo se cumplen más cuando se agendan cerca de la cita anterior. Evita dejar a un paciente «a ver cuándo me llama»: sal de la consulta con la siguiente cita ya puesta.",
      },
      { tipo: "h2", texto: "6. Mide tus inasistencias" },
      {
        tipo: "p",
        texto:
          "Cuenta cuántas citas se confirmaron, se atendieron, se reagendaron y no se cumplieron cada mes. Si el porcentaje de faltas es alto en un día o en un horario concretos, ese es el lugar donde cambiar algo.",
      },
      { tipo: "h2", texto: "7. Cuida el trato cuando sí llegan" },
      {
        tipo: "p",
        texto:
          "Puntualidad, una sala de espera tranquila y un trato cordial hacen que el paciente quiera volver. Es la forma más barata de evitar faltas futuras.",
      },
    ],
  },
  {
    slug: "manejo-de-rpbi-en-el-consultorio-dental",
    titulo: "Manejo de RPBI en el consultorio dental: lo básico que debes llevar en orden",
    resumen:
      "Qué son los residuos peligrosos biológico-infecciosos, cómo se separan según la NOM-087 y qué registros conviene conservar.",
    minutos: 5,
    actualizado: "diciembre de 2026",
    bloques: [
      {
        tipo: "p",
        texto:
          "Los RPBI son los residuos que se generan al atender pacientes y que pueden contener agentes que causan infecciones. En el consultorio dental son frecuentes: agujas, bisturíes, gasas con sangre y otros materiales. Su manejo lo regula la NOM-087-SEMARNAT-SSA1-2002, que aplica a todo establecimiento que los genere, por pequeño que sea.",
      },
      { tipo: "h2", texto: "Cómo se clasifican" },
      {
        tipo: "ul",
        items: [
          "Sangre: líquida y sus derivados.",
          "Cultivos y cepas de agentes infecciosos.",
          "Patológicos: tejidos, órganos y partes que se extraen en cirugías y procedimientos.",
          "Residuos no anatómicos: materiales con sangre o fluidos, como gasas, torundas, rollos de algodón y guantes saturados.",
          "Objetos punzocortantes: agujas, hojas de bisturí, cartuchos de anestesia vacíos y otros que puedan cortar o punzar.",
        ],
      },
      { tipo: "h2", texto: "Cómo se envasan" },
      {
        tipo: "ul",
        items: [
          "Los punzocortantes van en recipientes rígidos, resistentes y con tapa, de color rojo y con el símbolo de riesgo biológico.",
          "Los residuos no anatómicos van en bolsas de plástico rojas, también con el símbolo.",
          "Nunca se mezclan con la basura común ni se vacían recipientes de punzocortantes para reutilizarlos.",
        ],
      },
      { tipo: "h2", texto: "Almacenamiento y recolección" },
      {
        tipo: "p",
        texto:
          "Los RPBI se guardan en un área señalada, cerrada y separada de la zona de atención, hasta que una empresa autorizada los recolecta. El tiempo máximo de almacenamiento depende del tamaño como generador; consulta el plazo que le corresponde a tu consultorio en la norma. La recolección, el transporte y el tratamiento los hace únicamente una empresa autorizada.",
      },
      { tipo: "h2", texto: "Qué registrar" },
      {
        tipo: "ul",
        items: [
          "Una bitácora de generación: fecha y cantidad por tipo de residuo.",
          "Los manifiestos o comprobantes de entrega que te da la empresa recolectora en cada servicio.",
          "El contrato vigente con la empresa recolectora.",
        ],
      },
      {
        tipo: "p",
        texto:
          "Conserva esos documentos por el tiempo que marque la norma (suele ser de al menos cinco años) y tenlos a la mano por si hay una visita de verificación.",
      },
      { tipo: "h2", texto: "Capacitación del personal" },
      {
        tipo: "p",
        texto:
          "Quien maneja residuos, incluida la asistente y el personal de limpieza, debe saber qué va en cada recipiente y cómo actuar si hay un piquete o un derrame. Una instrucción corta y por escrito junto al contenedor evita la mayoría de los errores.",
      },
    ],
  },
  {
    slug: "receta-medica-dental-que-debe-llevar",
    titulo: "Receta médica dental: qué debe llevar y errores frecuentes",
    resumen:
      "Los datos que normalmente se piden en una receta, por qué importan y cómo evitar los errores que hacen que la farmacia la rechace.",
    minutos: 4,
    actualizado: "diciembre de 2026",
    bloques: [
      {
        tipo: "p",
        texto:
          "La receta es el documento donde indicas el medicamento que el paciente debe tomar. Además de ser una indicación clínica, es una constancia: queda como parte del expediente y la farmacia se basa en ella para surtirla. Por eso conviene que esté completa y legible.",
      },
      { tipo: "h2", texto: "Datos del profesional" },
      {
        tipo: "ul",
        items: [
          "Nombre completo, número de cédula profesional y la institución que expidió el título.",
          "Domicilio del consultorio y, de preferencia, un teléfono de contacto.",
          "Firma del profesional.",
        ],
      },
      { tipo: "h2", texto: "Datos del paciente y de la fecha" },
      {
        tipo: "ul",
        items: [
          "Nombre completo del paciente. En menores o en dosis por peso, también la edad y el peso.",
          "Fecha de emisión.",
          "Alergias conocidas, cuando son relevantes para el medicamento indicado.",
        ],
      },
      { tipo: "h2", texto: "La indicación" },
      {
        tipo: "ul",
        items: [
          "Nombre genérico del medicamento y, si quieres, el comercial.",
          "Presentación y concentración, por ejemplo «tabletas de 400 mg».",
          "Dosis, vía de administración, frecuencia y duración del tratamiento, con números y no solo con «según se necesite».",
          "Indicaciones posoperatorias: cuidados, dieta, higiene y señales de alarma para volver.",
        ],
      },
      { tipo: "h2", texto: "Errores frecuentes" },
      {
        tipo: "ul",
        items: [
          "Letra que no se entiende o dosis sin unidades.",
          "Falta de cédula, firma o fecha.",
          "No indicar la duración del tratamiento, que lleva a que el paciente deje el medicamento antes de tiempo.",
          "Antibióticos: la farmacia solo los surte con receta y se queda con ella, así que deben ir completos y sin enmendaduras.",
        ],
      },
      { tipo: "h2", texto: "Guarda una copia" },
      {
        tipo: "p",
        texto:
          "Conserva en el expediente copia de cada receta que expides, con su fecha y folio. Si la mandas por WhatsApp, lo ideal es enviar el PDF y no una fotografía, para que se vea completa y sin cortes.",
      },
    ],
  },
  {
    slug: "como-presentar-un-presupuesto-dental",
    titulo: "Cómo presentar un presupuesto dental que el paciente sí entienda y acepte",
    resumen:
      "Una estructura sencilla para explicar un plan de tratamiento, sus costos y sus etapas sin presión y con menos objeciones.",
    minutos: 4,
    actualizado: "diciembre de 2026",
    bloques: [
      {
        tipo: "p",
        texto:
          "Muchos tratamientos no se hacen no porque el paciente no los necesite, sino porque no entendió qué incluye el presupuesto, cuánto tiempo toma o cómo se paga. Un presupuesto claro es una herramienta clínica y también de confianza.",
      },
      { tipo: "h2", texto: "1. Empieza por el problema, no por el precio" },
      {
        tipo: "p",
        texto:
          "Explica primero qué se encontró y qué pasa si no se atiende. Apóyate en radiografías o fotografías del propio paciente; entender su caso hace que el costo se vea como solución y no como gasto.",
      },
      { tipo: "h2", texto: "2. Divide el plan por etapas y por prioridad" },
      {
        tipo: "ul",
        items: [
          "Urgente: dolor, infección o riesgo de perder el diente.",
          "Necesario: tratamientos que evitan que el problema crezca.",
          "Deseable: estética y mejoras que pueden esperar.",
        ],
      },
      {
        tipo: "p",
        texto:
          "Así el paciente decide con información y puede empezar por lo más importante si el presupuesto total es alto.",
      },
      { tipo: "h2", texto: "3. Detalla qué incluye cada concepto" },
      {
        tipo: "p",
        texto:
          "Indica el número de citas aproximado, los materiales y qué no incluye (por ejemplo, estudios externos o retoques posteriores). Las sorpresas de costo son la primera causa de abandono.",
      },
      { tipo: "h2", texto: "4. Ofrece formas de pago claras" },
      {
        tipo: "ul",
        items: [
          "Pago por etapa, conforme avanza el tratamiento.",
          "Anticipo para apartar el material o el laboratorio cuando aplica.",
          "Los métodos que aceptas: efectivo, transferencia, tarjeta.",
        ],
      },
      { tipo: "h2", texto: "5. Pon fechas y vigencia" },
      {
        tipo: "p",
        texto:
          "Un presupuesto debe decir la fecha en que se emitió y hasta cuándo es válido, porque los precios y las condiciones del paciente cambian.",
      },
      { tipo: "h2", texto: "6. Entrégalo por escrito y haz seguimiento" },
      {
        tipo: "p",
        texto:
          "Dale al paciente una copia, en papel o por WhatsApp, y anota cuándo lo vas a contactar. Un mensaje amable unos días después, preguntando si tiene dudas, recupera muchos tratamientos que de otro modo se habrían perdido.",
      },
    ],
  },
];

export type PreguntaFrecuente = { pregunta: string; respuesta: string };

export const PREGUNTAS_FRECUENTES: PreguntaFrecuente[] = [
  {
    pregunta: "¿Qué es MO?",
    respuesta:
      "MO, Mi Odontólogo, es una plataforma para consultorios dentales: reúne el expediente del paciente, la agenda, las recetas, los presupuestos, los pagos y los documentos del consultorio en un solo lugar, desde el navegador de tu computadora o de tu celular.",
  },
  {
    pregunta: "¿Para quién es?",
    respuesta:
      "Para odontólogos que trabajan solos o con un equipo pequeño, y también para clínicas con varios médicos y unidades. Cada persona del equipo entra con su propia cuenta y ve lo que su función necesita.",
  },
  {
    pregunta: "¿MO me ayuda a cumplir con la NOM-004?",
    respuesta:
      "MO te ayuda a llevar el expediente con los elementos que pide la NOM-004-SSA3-2012: historia clínica, notas de evolución, consentimientos informados y recetas, todos con fecha y hora. Cumplir la norma sigue siendo responsabilidad del profesional; la plataforma te facilita tener todo ordenado y a la mano.",
  },
  {
    pregunta: "¿Mis datos y los de mis pacientes están protegidos?",
    respuesta:
      "Los datos de cada consultorio son privados y solo los ve el equipo de ese consultorio. Se guardan en servicios de Google Cloud (Firebase) con acceso restringido por cuenta. Si compartes un caso con un colega, solo lo ve el colega que tú elijas. Consulta el aviso de privacidad para más detalles.",
  },
  {
    pregunta: "¿Puedo mandar recetas y presupuestos por WhatsApp?",
    respuesta:
      "Sí. MO genera la receta o el presupuesto en PDF y te ayuda a enviarlo por WhatsApp al paciente. En el celular el PDF se comparte directamente; en la computadora, según tu navegador, puedes compartirlo desde el menú de compartir o abrir el chat del paciente con el mensaje ya escrito.",
  },
  {
    pregunta: "¿Funciona en el celular?",
    respuesta:
      "Sí. MO funciona desde el navegador de cualquier celular, tableta o computadora, sin instalar nada. Tus datos son los mismos en todos tus dispositivos.",
  },
  {
    pregunta: "¿Cuánto cuesta?",
    respuesta:
      "Hay una prueba para conocer la plataforma antes de pagar. Además, en este momento hay una promoción de lanzamiento de un año gratis para los primeros consultorios que se registren, mientras haya lugares disponibles; en la pantalla de entrada puedes ver cuántos quedan. Los planes y precios vigentes se consultan dentro de la plataforma.",
  },
  {
    pregunta: "¿Qué es MO Conecta?",
    respuesta:
      "Es el espacio donde un profesional puede compartir un caso con un colega para pedir una opinión o hacer una interconsulta. Solo ve el caso el colega que tú elijas, verificado por su correo.",
  },
  {
    pregunta: "¿Puedo llevar el control del inventario, del RPBI y del mantenimiento de equipos?",
    respuesta:
      "Sí. MO incluye apartados para el inventario de materiales, la bitácora de RPBI, el mantenimiento de equipos y la regulación sanitaria, para que lo administrativo del consultorio también quede en orden.",
  },
  {
    pregunta: "¿Cómo empiezo?",
    respuesta:
      "Entra a la pantalla de inicio, elige «Registrarse», crea tu cuenta con tu correo y registra tu primer paciente. Si tienes dudas durante el uso, dentro de la plataforma hay un botón para enviar sugerencias y pedir ayuda.",
  },
];
