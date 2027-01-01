import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  getRequestOrigin,
  isValidEmailFormat,
  parseJsonBody,
  requireAuthenticatedUser,
} from '../../server/supabaseServer.js';

interface PasswordBody {
  action?: 'forgot' | 'update' | 'resend';
  email?: string;
  password?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const body = await parseJsonBody<PasswordBody>(request);
    const origin = getRequestOrigin(request);

    if (body?.action === 'forgot') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!email || !isValidEmailFormat(email)) {
        return ctx.json({ error: 'Enter a valid email address.' }, 400);
      }
      const { error } = await ctx.supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/api/auth/callback?flow=recovery`,
      });
      if (error) {
        return ctx.json({ error: formatAuthError(error, 'Could not send reset email.') }, 400);
      }
      return ctx.json({ ok: true });
    }

    if (body?.action === 'resend') {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!email || !isValidEmailFormat(email)) {
        return ctx.json({ error: 'Valid email address is required.' }, 400);
      }
      const { error } = await ctx.supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${origin}/api/auth/callback`,
        },
      });
      if (error) {
        return ctx.json(
          { error: formatAuthError(error, 'Could not resend confirmation email.') },
          400
        );
      }
      return ctx.json({ ok: true });
    }

    if (body?.action === 'update') {
      const auth = await requireAuthenticatedUser(ctx);
      if (auth.errorResponse) return auth.errorResponse;

      const password = typeof body.password === 'string' ? body.password : '';
      if (password.length < 6 || password.length > 128) {
        return ctx.json({ error: 'New password must be between 6 and 128 characters.' }, 400);
      }

      const { error } = await ctx.supabase.auth.updateUser({ password });
      if (error) {
        return ctx.json({ error: formatAuthError(error, 'Could not update password.') }, 400);
      }

      ctx.clearCookie(RECOVERY_COOKIE_NAME);
      return ctx.json({ ok: true });
    }

    return ctx.json({ error: 'Invalid password action.' }, 400);
  } catch (err) {
    console.error('Password operation failed:', err);
    return Response.json(
      { error: 'Unable to complete password request.' },
      { status: 500 }
    );
  }
}
