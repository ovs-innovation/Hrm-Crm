import nodemailer from 'nodemailer';

let transporter = null;
let leadTransporter = null;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getTransporter = () => {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return transporter;
};

/** Gmail used only for website form leads. Falls back to the main Vastora mailbox when unset. */
const getLeadTransporter = () => {
  if (leadTransporter) return leadTransporter;
  const user = process.env.LEAD_SMTP_USER;
  const pass = process.env.LEAD_SMTP_PASS;
  if (!user || !pass) return null;
  leadTransporter = nodemailer.createTransport({
    host: process.env.LEAD_SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.LEAD_SMTP_PORT || 587),
    secure: process.env.LEAD_SMTP_SECURE === 'true',
    auth: { user, pass },
  });
  return leadTransporter;
};

export const sendEmail = async ({ to, subject, html, text, via = 'default' }) => {
  const useLead = via === 'lead' && getLeadTransporter();
  const from = useLead
    ? (process.env.LEAD_MAIL_FROM || process.env.LEAD_SMTP_USER)
    : (process.env.MAIL_FROM || 'Vastora CRM <noreply@vastora.tech>');
  const payload = { from, to, subject, html, text: text || html?.replace(/<[^>]+>/g, '') };

  const tx = useLead ? getLeadTransporter() : getTransporter();
  if (!tx) {
    console.log('[email:dev]', { to, subject, preview: (text || html || '').slice(0, 120) });
    return { dev: true };
  }
  return tx.sendMail(payload);
};

export const inviteEmailHtml = (name, link) => `
  <div style="font-family:Inter,sans-serif;max-width:520px;margin:0 auto">
    <h2 style="color:#2E6DB4">Welcome to Vastora</h2>
    <p>Hi ${escapeHtml(name) || 'there'},</p>
    <p>Your employee account is ready. Set your password to access the portal:</p>
    <p><a href="${escapeHtml(link)}" style="background:#2E6DB4;color:#fff;padding:12px 20px;text-decoration:none;border-radius:8px;display:inline-block">Set Password</a></p>
    <p style="color:#666;font-size:13px">Link expires in 72 hours.</p>
  </div>`;

export const leaveStatusEmailHtml = (name, status, dates) => `
  <div style="font-family:Inter,sans-serif">
    <h2 style="color:#2E6DB4">Leave ${escapeHtml(status)}</h2>
    <p>Hi ${escapeHtml(name)}, your leave request (${escapeHtml(dates)}) has been <strong>${escapeHtml(String(status).toLowerCase())}</strong>.</p>
  </div>`;

export const announcementEmailHtml = (title, description, type) => `
  <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto">
    <p style="color:#2E6DB4;font-size:12px;margin:0 0 8px">${escapeHtml(type || 'Announcement')}</p>
    <h2 style="color:#1a1a1a;margin:0 0 12px">${escapeHtml(title)}</h2>
    <p style="white-space:pre-wrap;color:#333;line-height:1.5;margin:0">${escapeHtml(description)}</p>
    <p style="color:#666;font-size:13px;margin:16px 0 0">Sent from Vastora.</p>
  </div>`;

export const dealStageEmailHtml = (title, stage, owner) => `
  <div style="font-family:Inter,sans-serif">
    <h2 style="color:#2E6DB4">Deal updated</h2>
    <p><strong>${escapeHtml(title)}</strong> moved to <strong>${escapeHtml(stage)}</strong>.</p>
    ${owner ? `<p>Owner: ${escapeHtml(owner)}</p>` : ''}
  </div>`;

export const leadWelcomeEmailHtml = ({ name, businessName, submissionId }) => `
  <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a">
    <h2 style="color:#2E6DB4;margin:0 0 12px">Welcome aboard</h2>
    <p>Hi ${escapeHtml(name) || 'there'},</p>
    <p>Thanks for sharing your website requirements${businessName ? ` for <strong>${escapeHtml(businessName)}</strong>` : ''}. We have received your details and our team will review them and get in touch shortly.</p>
    ${submissionId ? `<p style="color:#64748b;font-size:13px">Reference: ${escapeHtml(submissionId)}</p>` : ''}
    <p>If anything looks off, just reply to this email.</p>
    <p style="color:#666;font-size:13px;margin:16px 0 0">Vastora</p>
  </div>`;

export const leadInternalEmailHtml = ({
  name,
  businessName,
  email,
  phone,
  category,
  submissionId,
  totalAmount,
}) => `
  <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a">
    <h2 style="color:#2E6DB4;margin:0 0 12px">New lead from the website form</h2>
    <p style="margin:0 0 8px"><strong>Name:</strong> ${escapeHtml(name) || '—'}</p>
    <p style="margin:0 0 8px"><strong>Business:</strong> ${escapeHtml(businessName) || '—'}</p>
    <p style="margin:0 0 8px"><strong>Email:</strong> ${escapeHtml(email) || '—'}</p>
    <p style="margin:0 0 8px"><strong>Phone:</strong> ${escapeHtml(phone) || '—'}</p>
    <p style="margin:0 0 8px"><strong>Category:</strong> ${escapeHtml(category) || '—'}</p>
    ${submissionId ? `<p style="margin:0 0 8px"><strong>Reference:</strong> ${escapeHtml(submissionId)}</p>` : ''}
    ${totalAmount != null && totalAmount !== '' ? `<p style="margin:0 0 8px"><strong>Quoted total:</strong> ${escapeHtml(totalAmount)}</p>` : ''}
    <p style="color:#666;font-size:13px;margin:16px 0 0">The same record is saved in CRM as a Lead.</p>
  </div>`;

export const taskAssignedEmailHtml = ({
  name,
  title,
  description,
  dueDate,
  priority,
  projectName,
  assignedBy,
  link,
}) => `
  <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a">
    <h2 style="color:#2E6DB4;margin:0 0 12px">New task assigned</h2>
    <p style="margin:0 0 16px">Hi ${escapeHtml(name) || 'there'},</p>
    <p style="margin:0 0 16px"><strong>${escapeHtml(assignedBy) || 'Your manager'}</strong> assigned you a task. Open the employee portal to start it.</p>
    <div style="border:1px solid #e5e7eb;border-radius:10px;padding:16px;background:#f8fafc;margin:0 0 16px">
      <p style="margin:0 0 8px;font-size:16px;font-weight:700">${escapeHtml(title)}</p>
      ${description ? `<p style="margin:0 0 12px;white-space:pre-wrap;color:#334155;line-height:1.5">${escapeHtml(description)}</p>` : ''}
      <p style="margin:0;color:#64748b;font-size:13px">
        ${dueDate ? `Due: <strong style="color:#1a1a1a">${escapeHtml(dueDate)}</strong>` : ''}
        ${priority ? ` · Priority: <strong style="color:#1a1a1a">${escapeHtml(priority)}</strong>` : ''}
        ${projectName ? ` · Project: <strong style="color:#1a1a1a">${escapeHtml(projectName)}</strong>` : ''}
      </p>
    </div>
    ${link ? `<p style="margin:0 0 8px"><a href="${escapeHtml(link)}" style="background:#2E6DB4;color:#fff;padding:12px 20px;text-decoration:none;border-radius:8px;display:inline-block">Open My Tasks</a></p>` : ''}
    <p style="color:#666;font-size:13px;margin:16px 0 0">Sent from Vastora HRM.</p>
  </div>`;
