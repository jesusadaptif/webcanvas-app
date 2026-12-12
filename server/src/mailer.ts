export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log(`[Email skipped - missing RESEND_API_KEY] To: ${params.to} | Subject: ${params.subject}`);
    return false;
  }

  const from = process.env.EMAIL_FROM || 'WebCanvas <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error('Resend email error:', res.status, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Email send failed:', err);
    return false;
  }
}

export async function sendRegistrationConfirmationEmail(params: {
  to: string;
  name: string;
  verifyUrl: string;
}): Promise<boolean> {
  return sendEmail({
    to: params.to,
    subject: 'Confirma tu cuenta en WebCanvas',
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#18181b;color:#f4f4f5;border-radius:12px;">
        <h2 style="margin:0 0 12px;color:#fff;">¡Hola, ${params.name}!</h2>
        <p style="margin:0 0 16px;color:#d4d4d8;font-size:14px;line-height:1.5;">
          Tu cuenta en <strong>WebCanvas</strong> fue creada correctamente. Haz clic en el botón para confirmar tu correo electrónico:
        </p>
        <a href="${params.verifyUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
          Confirmar mi correo
        </a>
        <p style="margin:20px 0 0;color:#71717a;font-size:12px;">
          Si no creaste esta cuenta, puedes ignorar este mensaje.
        </p>
      </div>
    `,
  });
}

export async function sendCommentNotificationEmail(params: {
  to: string;
  recipientName: string;
  authorName: string;
  projectName: string;
  projectUrl: string;
  commentText: string;
  isMention: boolean;
}): Promise<boolean> {
  const badge = params.isMention
    ? 'Te mencionaron en un comentario'
    : 'Nuevo comentario en tu proyecto';
  return sendEmail({
    to: params.to,
    subject: `${badge}: ${params.projectName}`,
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#18181b;color:#f4f4f5;border-radius:12px;">
        <div style="font-size:12px;color:#60a5fa;font-weight:600;margin-bottom:6px;">${badge}</div>
        <h2 style="margin:0 0 12px;color:#fff;font-size:18px;">${params.projectName}</h2>
        <p style="margin:0 0 12px;color:#d4d4d8;font-size:14px;">
          Hola <strong>${params.recipientName}</strong>, <strong>${params.authorName}</strong> escribió:
        </p>
        <blockquote style="margin:0 0 18px;padding:12px 14px;background:#27272a;border-left:3px solid #3b82f6;border-radius:6px;color:#f4f4f5;font-size:14px;">
          ${params.commentText}
        </blockquote>
        <a href="${params.projectUrl}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
          Ver comentario en el canvas
        </a>
      </div>
    `,
  });
}
