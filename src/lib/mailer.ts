export async function sendVerificationEmail(input: {
  to: string;
  name: string;
  verifyUrl: string;
}): Promise<{ sent: boolean }> {
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'Mogesca <noreply@mogesca.com.br>';

  if (!resendKey) {
    console.info(`[mailer] Link de confirmação para ${input.to}: ${input.verifyUrl}`);
    return { sent: false };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: 'Confirme seu e-mail no Mogesca',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;">
            <h2>Olá, ${input.name}!</h2>
            <p>Para ativar sua conta no <strong>Mogesca</strong>, confirme seu e-mail clicando no botão abaixo:</p>
            <p style="margin:24px 0;">
              <a href="${input.verifyUrl}" style="background:#4f46e5;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
                Confirmar meu e-mail
              </a>
            </p>
            <p style="font-size:12px;color:#666;">Este link expira em 24 horas.</p>
          </div>
        `,
      }),
    });
    return { sent: res.ok };
  } catch (err) {
    console.error('[mailer] Falha ao enviar e-mail de confirmação:', err);
    return { sent: false };
  }
}
