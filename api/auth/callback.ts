import type { EmailOtpType } from '@supabase/supabase-js';
import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  getRequestOrigin,
} from '../../server/supabaseServer.js';

const VALID_OTP_TYPES: ReadonlySet<EmailOtpType> = new Set([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  try {
    const ctx = createApiContext(request);
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const tokenHash = url.searchParams.get('token_hash');
    const otpTypeParam = url.searchParams.get('type');
    const flowParam = url.searchParams.get('flow');
    const errParam =
      url.searchParams.get('error_description') || url.searchParams.get('error');

    if (errParam) {
      return ctx.redirect(`${origin}/?authError=${encodeURIComponent(errParam)}`, 302);
    }

    if (code) {
      const { error } = await ctx.supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const message = formatAuthError(error, 'Authentication callback failed.');
        return ctx.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
      }
      if (flowParam === 'recovery' || otpTypeParam === 'recovery') {
        ctx.setCookie(RECOVERY_COOKIE_NAME, '1', { maxAge: 900 });
      }
      return ctx.redirect(`${origin}/`, 302);
    }

    if (tokenHash && otpTypeParam && VALID_OTP_TYPES.has(otpTypeParam as EmailOtpType)) {
      const type = otpTypeParam as EmailOtpType;
      const { error } = await ctx.supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      });
      if (error) {
        const message = formatAuthError(error, 'Verification link is invalid or expired.');
        return ctx.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
      }
      if (type === 'recovery' || flowParam === 'recovery') {
        ctx.setCookie(RECOVERY_COOKIE_NAME, '1', { maxAge: 900 });
      }
      return ctx.redirect(`${origin}/`, 302);
    }

    return ctx.redirect(`${origin}/`, 302);
  } catch (err) {
    console.error('Auth callback failed:', err);
    const message = err instanceof Error ? err.message : 'Authentication callback failed.';
    return Response.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
  }
}
