// Envío de correos. Si no hay SMTP configurado, los correos se imprimen en consola.
const nodemailer = require('nodemailer');

let transport = null;
if (process.env.SMTP_HOST) {
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

function isConfigured() {
  return Boolean(transport);
}

async function send({ to, subject, text }) {
  if (!to) return false;
  if (!transport) {
    console.log(`\n📧 [correo no enviado: SMTP sin configurar]\nPara: ${to}\nAsunto: ${subject}\n${text}\n`);
    return false;
  }
  try {
    await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
    return true;
  } catch (e) {
    console.error('[mail] error al enviar:', e.message);
    return false;
  }
}

module.exports = { send, isConfigured };
