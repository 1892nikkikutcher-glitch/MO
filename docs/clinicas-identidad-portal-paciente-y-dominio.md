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

## 2. No hace falta migrar datos

El **id de la clínica no cambia**: sigue siendo el uid de quien la fundó y los datos siguen en `users/{clinicId}/…`.
Lo que cambió es *quién tiene autoridad* (`ownerId` transferible, `clinicMembers`), no *dónde viven* los datos. Por eso
citas, expedientes, presupuestos y pagos existentes siguen en su sitio y la autoría (`creadoPorUid`) no se toca.
Las clínicas actuales funcionan tal cual: sin campos nuevos en sus integrantes, el comportamiento es el de siempre
(lo clínico se ve, los cobros no, sin casos asignados).

Para publicar: reglas primero (`firestore.rules` y `storage.rules`, proyecto `studio-6139822035-f2e85`), **después** el
código; si el código sale antes, desactivar integrantes, invitar o la bitácora fallarían en producción.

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
