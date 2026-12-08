# Clínicas con identidad propia, portal del paciente y dominio

Documento de diseño y pendientes del «camino B» (identidad de la clínica separada de la persona fundadora).
Fecha: 2026-12-08. Alcance de esta etapa: **solo desarrollo y emulador**; no se tocó ningún dato real ni se publicaron reglas.

## 1. Qué quedó hecho (rama `clinicas-identidad`)

| Pieza | Dónde |
|---|---|
| Administración transferible (`clinics/{id}.ownerId`), el comodín `users/{uid}/**` ya no da control eterno al fundador | `firestore.rules`, `storage.rules` |
| Estados de integrante `active` / `pendiente` / `inactivo` (desactivar conserva historial y autoría) | `clinicMembers`, `PatientDataContext.tsx` |
| Invitaciones, aprobación de solicitudes, código y QR de la clínica (la solicitud nunca da acceso por sí sola) | `/api/clinicas/solicitar-union`, `clinicCodigos`, `Colaboradores.tsx` |
| Bitácora de accesos solo-agregar (quién aprobó, cambió o revocó, cuándo) | `clinicAccessLog`, `bitacoraAcceso.ts` |
| Rol **Especialista externo**: solo sus casos asignados; notas propias con su autoría | reglas + `casosAsignados` |
| Permisos finos: `permisoCobros` (registra cobros, no los corrige) y `permisoClinico` (ausente = se ve) | reglas + Colaboradores |
| Pruebas de reglas con los escenarios de Sonríe X Todos | `src/lib/__tests__/rules/` |

### Roles

| Rol | Ve | Escribe | Elimina |
|---|---|---|---|
| Administrador | todo, finanzas incluidas | todo | sí |
| Recepción (`colaborador`) | pacientes, agenda, presupuestos, lo clínico (se puede quitar) | captura; cobros solo con `permisoCobros` | no |
| Odontólogo (`odontologo`) | pacientes, agenda, lo clínico | captura y firma sus notas | no |
| Especialista externo (`especialista`) | **solo los casos asignados** (expediente clínico y fotos) | solo notas propias en esos casos | no |
| Paciente | fase 2, ver sección 3 | — | — |

### Escenarios cubiertos con pruebas (emulador)

1. Recepción agenda sin ver finanzas; con `permisoCobros` registra pagos pero no los edita ni borra.
2. El odontólogo firma una nota y conserva la autoría; nadie más la reescribe ni la borra.
3. El especialista ve su caso y nada más; otro paciente, la agenda o los pagos se rechazan; no puede escribir como otra persona.
4. Un profesional en dos clínicas: especialista en una y odontólogo en la otra, sin mezclar datos.
5. Desactivar a una persona le corta el acceso al instante y conserva lo que firmó.
6. Cambio de administrador: los mismos datos y autoría los ve el nuevo administrador; el anterior queda fuera (conserva solo sus datos personales de Conecta).
7. Agenda, presupuestos y pagos existentes siguen funcionando para quien ya los usaba.

## 2. Identificador independiente de la clínica (etapas)

**Decisión:** el id de la clínica deja de ser el uid de su fundador *solo para las clínicas nuevas*; las existentes
conservan el suyo. Nada se copia ni se migra. La colección `users` guarda "datos de una clínica" bajo cualquier id
(`users/{clinicId}/…`), y las reglas ya resuelven el acceso por `clinicMembers`, así que una clínica con id aleatorio
funciona con las mismas rutas y las mismas reglas.

| Generación | `clinics/{id}` | Datos | Permisos |
|---|---|---|---|
| Heredada | `id == uid` del fundador | `users/{id}/…` | membresía vigente + `ownerId` |
| Independiente (nuevas) | id aleatorio de 20 caracteres, sin guion bajo | `users/{id}/…` | membresía vigente + `ownerId` |

Capa de compatibilidad: `src/lib/clinicaId.ts`.
- `rutaDatosClinica(id)` es el único lugar que decide dónde viven los datos de una clínica (hoy `users/{id}` para las
  dos generaciones). El campo `ubicacionDatos` de `clinics/{id}` está **reservado** para fijar otra ubicación por clínica
  si algún día se mueve; hoy nada lo escribe.
- `generarIdClinica()`, `esIdClinicaValido()` y `usaIdClinicaIndependiente()` (bandera
  `NEXT_PUBLIC_CLINICAS_ID_INDEPENDIENTE=1`, **apagada por defecto**).
- Operaciones de la cuenta del titular en el servidor (año gratis, referidos, WhatsApp de contacto) ya no suponen
  `clinics/{uid}`: usan `clinicaDelTitular(uid)` (`src/lib/clinicaTitularServer.ts`).
- La creación de la clínica propia es idempotente por persona (una sola en vuelo) y reutiliza la que ya sea suya antes
  de crear otra. *Esto salió de una prueba real: sin esa guardia, la resolución de sesión corrida dos veces dejó dos
  clínicas vacías para la misma persona.*

### Etapas

| Etapa | Qué | Estado |
|---|---|---|
| 1 | Clínicas nuevas con id independiente (bandera), rutas de datos por `rutaDatosClinica`, cuenta del titular en servidor | **Hecha en la rama, apagada por defecto** |
| 2 | Encender la bandera en Vercel | **Pendiente**: solo después de publicar reglas y de que el usuario lo autorice |
| 3 | Reubicar una clínica heredada a un id independiente (opcional) | **No necesaria**; si se quisiera, ver abajo |

Referencias a rutas, agrupadas por módulo (todas pasan ya por `rutaDatosClinica`, salvo lo personal):

| Módulo | Dónde |
|---|---|
| Pacientes, agenda, expedientes, notas firmadas, presupuestos, pagos, documentos | `PatientDataContext.tsx` (65 rutas), `Agenda.tsx`, `notas`/`firmaPacienteNota.ts` |
| Adjuntos (fotos, firmas) | `fotosPaciente.ts`, `firmaPacienteNota.ts`, `firmaRecepcionDevolucion.ts` y `storage.rules` (`users/{clinicId}/pacientes/…`) |
| Devoluciones y Papelera | `devolucionesPago.ts`, `papeleraFirestore.ts`, `Papelera.tsx` |
| Identidad del médico | `medicoAdministrador.ts`, `migracionIdentidadDoctor.ts` |
| Conecta (calendarios, interconsultas) | `conectaCalendarios.ts`, `conectaInterconsultas.ts` (servidor) |
| **Personal, NO es de la clínica** (siempre `users/{uid}`) | `ContactosColegas.tsx`, `useNovedadesConecta.ts` |

**Si algún día hiciera falta copiar datos** (reubicar una clínica heredada): fuente de verdad = la ubicación heredada
hasta el corte; la copia es solo de lectura y se verifica con conteos por colección, referencias (`patientId`, `citaId`)
y adjuntos (existencia y tamaño en Storage); el corte es un solo cambio de `clinics/{id}.ubicacionDatos`, y revertir es
quitar ese campo (la ubicación heredada nunca se borra hasta confirmar). Hoy no se necesita porque el id nuevo solo
aplica a clínicas que nacen vacías.

### Compatibilidad con lo existente
Las clínicas actuales funcionan tal cual: sin campos nuevos, el comportamiento es el de siempre (lo clínico se ve, los
cobros no, sin casos asignados). Autoría (`creadoPorUid`) y fechas no se tocan.

Para publicar: reglas primero (`firestore.rules` y `storage.rules`, proyecto `studio-6139822035-f2e85`), **después** el
código; si el código sale antes, desactivar integrantes, invitar o la bitácora fallarían en producción.

## 2b. Qué se verificó, por servicio

| Servicio | Cómo | Resultado |
|---|---|---|
| Firestore (reglas) | emulador, 30+ pruebas de regresión con cuentas ficticias (`src/lib/__tests__/rules/`) | pasan |
| Storage (reglas) | mismas suites (fotos: equipo, especialista por caso, `permisoClinico`, baja) | pasan |
| Servidor (Admin SDK) | integración contra el emulador: recibos, facturación, unirse a una clínica, cuenta del titular | pasan |
| Aplicación completa | emuladores + app local con la bandera encendida: cuenta nueva → una clínica con id propio, catálogo en su ruta, año gratis y WhatsApp guardados en ella | verificado a mano |
| **No verificado** | Stripe (checkout/webhook) y timbrado real: se verificó solo la autorización, no el pago ni el PAC; producción: nada | pendiente |

### Hallazgos que quedan abiertos
- **La bitácora de accesos la escribe el cliente** en el mismo lote que el cambio. Las reglas exigen que el actor y la
  hora sean verdaderos, pero no pueden obligar a que el registro exista: un administrador que escribiera directo a
  `clinicMembers` podría omitirlo. Hacerla infalsificable requiere mover esos cambios a rutas de servidor.
- **El documento del paciente mezcla datos operativos y sensibles** (`datosFiscales`, estudio socioeconómico,
  comportamiento): Firestore no filtra campos, así que recepción los lee junto con el teléfono. Para exponerle solo lo
  operativo hay que mover esos campos a una subcolección (`pacientes/{id}/datosReservados/…`) con su propia regla; es
  una migración de datos y queda como etapa aparte.
- `config/finanzas` y `config/saldosPendientes` los lee cualquier integrante activo (ya era así).
- Facturación y suscripción son solo del administrador activo; recibos los comparte quien puede cobrar.

## 3. Portal del paciente (fase 2, solo diseño; no se construyó)

Principios: el paciente nunca recibe acceso general; cada invitación es **individual, de un solo uso y con caducidad**,
atada a una clínica y a **un** expediente.

- **Invitación**: la recepción genera un enlace (o QR) desde el expediente. Documento `invitacionesPaciente/{token}` con
  `clinicId`, `patientId`, `creadoPorUid`, `expiraEl` (p. ej. 7 días), `usadaEl`. El token se guarda con hash; se canjea
  en una ruta de servidor (Admin SDK) que verifica que no esté usada ni vencida y crea el vínculo
  `patientClinicLinks/{clinicId}_{uid}` (ya existe la colección) con estado `active`. Un enlace usado o vencido no sirve.
- **Qué ve el paciente** (solo lectura, solo su expediente): sus citas, su saldo, sus recetas y sus indicaciones.
  Nada de notas clínicas internas, presupuestos de otros ni datos de otros pacientes.
- **«Solicitar información de mi expediente»**: botón que crea `solicitudesExpediente/{id}` con fecha, estado
  (`recibida` → `en_proceso` → `entregada`) y responsable (persona del equipo que la atiende). La clínica la ve en una
  bandeja; entregar la información deja registro en la bitácora. Respeta el derecho de acceso y los plazos que
  correspondan según la normativa aplicable (revisar con el aviso de privacidad antes de abrirlo).
- **Reglas**: lectura por `isLinkedPatient(clinicId)` **y** `patientId` igual al del vínculo (hoy la regla del vínculo
  no ata el expediente; hay que añadir `patientId` al vínculo y comprobarlo en cada subcolección que se exponga).
- **Revocación**: la clínica desactiva el vínculo y el paciente pierde el acceso al instante (misma mecánica que los
  integrantes). Todo acceso del paciente queda en una bitácora de lectura mínima.
- **Fuera de alcance de la fase 2**: pagos en línea, mensajería libre, subir archivos.

## 4. Dominio propio (tarea independiente)

Decisión pendiente: **dónde registrar** (Vercel, lo más simple, o Cloudflare/Namecheap) y **qué nombre**
(sugerencia: `mosaludbucal.com`). El pago lo hace la persona dueña del proyecto.

Lugares que hay que actualizar al cambiar de dominio:

| Qué | Dónde |
|---|---|
| `metadataBase` | `src/app/layout.tsx` |
| `SITIO_URL` (guías, sitemap, robots) | `src/lib/contenidoPublico.ts` |
| Respaldo de enlaces del año gratis y referidos | `src/lib/avisoAnioGratisServer.ts` (`NEXT_PUBLIC_APP_URL`) |
| `NEXT_PUBLIC_APP_URL` | variables de entorno de Vercel (producción) |
| Retorno de pago (`success_url` / `cancel_url`) | `src/app/api/stripe/checkout/route.ts` (usa `Origin` o `NEXT_PUBLIC_APP_URL`) |
| Dominios autorizados | Firebase Authentication → Configuración → Dominios autorizados |
| Webhook de pagos | panel de Stripe (URL del endpoint) |
| AdSense | volver a agregar el sitio y `ads.txt` si cambia el dominio |
| Pruebas que citan la URL actual | `anioGratis`, `compartirMo`, `invitacionesConecta` (solo textos de ejemplo) |

Los enlaces de invitación y de unión se arman con `req.nextUrl.origin` / `window.location.origin`, así que **no** dependen
del dominio. Pasos al cambiar: registrar el dominio y apuntarlo a Vercel, añadirlo en Firebase Auth, actualizar las
constantes de arriba, probar el inicio de sesión y un enlace de invitación, y por último dejar el dominio anterior
redirigiendo (301) al nuevo.
