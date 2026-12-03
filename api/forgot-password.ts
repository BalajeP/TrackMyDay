import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';

interface ForgotPasswordPayload {
  action?: 'send_otp' | 'verify_otp' | 'reset_password';
  email?: string;
  code?: string;
  resetToken?: string;
  newPassword?: string;
  confirmPassword?: string;
}

interface HandlerResponse {
  status: number;
  body: Record<string, unknown>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePasswordServerSide(password: string, confirmPassword: string): string | null {
  if (!password || password.length < 8 || password.length > 25) {
    return 'Password must be between 8 and 25 characters.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least 1 uppercase letter (A-Z).';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least 1 lowercase letter (a-z).';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least 1 number (0-9).';
  }
  if (/[\s`$\\"]/.test(password) || !/[^A-Za-z0-9\s`$\\"]/.test(password)) {
    return 'Password must include 1 special character (except spaces or `$\\").';
  }
  if (password !== confirmPassword) {
    return 'New and confirm passwords must match.';
  }
  return null;
}

async function sendRecoveryOtpEmail(
  toEmail: string,
  otpCode: string,
  env: Record<string, string | undefined>
): Promise<void> {
  const smtpUser = env.SMTP_USER || env.GMAIL_USER;
  const smtpPass = env.SMTP_PASS || env.GMAIL_APP_PASSWORD;
  const resendApiKey = env.RESEND_API_KEY;
  const fromAddress =
    env.SMTP_FROM ||
    env.RESEND_FROM ||
    (smtpUser ? `Track My Day <${smtpUser}>` : 'Track My Day <onboarding@resend.dev>');

  const subject = 'Track My Day — Password Recovery Code (Valid for 3 Minutes)';
  const textBody = [
    'Track My Day Password Recovery',
    '',
    `Your 6-digit recovery code is: ${otpCode}`,
    '',
    'This code expires in 3 minutes.',
    'If you did not request a password reset, please ignore this email.',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="margin: 0; color: #1e1b4b; font-size: 20px;">Track My Day</h2>
        <p style="margin: 4px 0 0; color: #64748b; font-size: 13px;">Password Recovery Verification</p>
      </div>
      <div style="background: #ffffff; padding: 24px; border-radius: 12px; border: 1px solid #e2e8f0; text-align: center;">
        <p style="margin: 0 0 12px; color: #334155; font-size: 14px;">
          Use this 6-digit recovery code to reset your password:
        </p>
        <div style="display: inline-block; padding: 12px 24px; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 10px; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #4338ca;">
          ${otpCode}
        </div>
        <p style="margin: 16px 0 0; color: #dc2626; font-size: 13px; font-weight: 600;">
          Expires in 3 minutes
        </p>
      </div>
      <p style="margin: 16px 0 0; color: #94a3b8; font-size: 12px; text-align: center;">
        If you did not request this password reset, you can safely ignore this email. Your password will remain unchanged.
      </p>
    </div>
  `;

  if (smtpUser && smtpPass) {
    const smtpHost = env.SMTP_HOST || (smtpUser.toLowerCase().includes('@gmail.') ? 'smtp.gmail.com' : '');
    const smtpPort = Number(env.SMTP_PORT || '465');
    if (!smtpHost) {
      throw new Error('SMTP_HOST is required when using a non-Gmail SMTP_USER.');
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: fromAddress,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return;
  }

  if (resendApiKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Resend API error: ${errText}`);
    }
    return;
  }

  throw new Error(
    'Email delivery is not configured. Set SMTP_USER and SMTP_PASS (e.g., Gmail App Password) or RESEND_API_KEY in environment variables.'
  );
}

export async function handleForgotPasswordRequest(
  payload: ForgotPasswordPayload,
  env: Record<string, string | undefined>
): Promise<HandlerResponse> {
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return {
      status: 500,
      body: {
        error:
          'Password reset server is not configured yet (missing SUPABASE_SERVICE_ROLE_KEY). Please set it in server environment variables.',
      },
    };
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const action = payload?.action;
  const cleanEmail = String(payload?.email || '')
    .trim()
    .toLowerCase();

  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return { status: 400, body: { error: 'Please enter a valid email address.' } };
  }

  try {
    if (action === 'send_otp') {
      const hasEmailProvider = Boolean(
        ((env.SMTP_USER || env.GMAIL_USER) && (env.SMTP_PASS || env.GMAIL_APP_PASSWORD)) ||
          env.RESEND_API_KEY
      );
      if (!hasEmailProvider) {
        return {
          status: 500,
          body: {
            error:
              'Email service is not configured yet. Add SMTP_USER + SMTP_PASS (or GMAIL_USER + GMAIL_APP_PASSWORD / RESEND_API_KEY) to environment variables.',
          },
        };
      }

      const otpCode = crypto.randomInt(100000, 1000000).toString();
      const { data, error } = await supabaseAdmin.rpc('create_password_reset_otp', {
        p_email: cleanEmail,
        p_otp_code: otpCode,
      });

      if (error) {
        const missingFn = error.message?.includes('create_password_reset_otp');
        return {
          status: 500,
          body: {
            error: missingFn
              ? 'Database migration 005_secure_password_reset_otp.sql has not been run in Supabase yet.'
              : error.message,
          },
        };
      }

      if (!data?.exists) {
        return { status: 404, body: { error: 'No account found with this email address.' } };
      }

      await sendRecoveryOtpEmail(cleanEmail, otpCode, env);

      return {
        status: 200,
        body: {
          success: true,
          expiresInSeconds: 180,
          message: 'A 6-digit recovery code has been sent to your email. Enter it within 3 minutes.',
        },
      };
    }

    if (action === 'verify_otp') {
      const cleanCode = String(payload?.code || '').trim();
      if (!/^\d{6}$/.test(cleanCode)) {
        return { status: 400, body: { error: 'Please enter the 6-digit recovery code.' } };
      }

      const resetToken = crypto.randomBytes(32).toString('hex');
      const { data, error } = await supabaseAdmin.rpc('verify_password_reset_otp', {
        p_email: cleanEmail,
        p_otp_code: cleanCode,
        p_reset_token: resetToken,
      });

      if (error) {
        return { status: 500, body: { error: error.message } };
      }

      if (!data?.valid) {
        return {
          status: 400,
          body: { error: data?.error || 'Invalid or expired recovery code.' },
        };
      }

      return {
        status: 200,
        body: {
          valid: true,
          resetToken,
        },
      };
    }

    if (action === 'reset_password') {
      const resetToken = String(payload?.resetToken || '').trim();
      const newPassword = String(payload?.newPassword || '');
      const confirmPassword = String(payload?.confirmPassword || '');

      if (!resetToken) {
        return { status: 400, body: { error: 'Recovery verification required before resetting password.' } };
      }

      const ruleError = validatePasswordServerSide(newPassword, confirmPassword);
      if (ruleError) {
        return { status: 400, body: { error: ruleError } };
      }

      const { data, error } = await supabaseAdmin.rpc('complete_password_reset_with_token', {
        p_email: cleanEmail,
        p_reset_token: resetToken,
        p_new_password: newPassword,
      });

      if (error) {
        return { status: 500, body: { error: error.message } };
      }

      if (!data?.success) {
        return {
          status: 400,
          body: { error: data?.error || 'Unable to reset password. Please request a new recovery code.' },
        };
      }

      return {
        status: 200,
        body: { success: true },
      };
    }

    return { status: 400, body: { error: 'Unsupported action.' } };
  } catch (err) {
    console.error('[forgot-password] error:', err);
    return {
      status: 500,
      body: {
        error: err instanceof Error ? err.message : 'Failed to process password recovery request.',
      },
    };
  }
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<ForgotPasswordPayload> {
  if (req.body && typeof req.body === 'object') {
    return req.body as ForgotPasswordPayload;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}') as ForgotPasswordPayload;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as ForgotPasswordPayload) : {};
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const payload = await readJsonBody(req);
    const result = await handleForgotPasswordRequest(payload, process.env);
    res.statusCode = result.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(result.body));
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
  }
}
