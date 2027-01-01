import type { EmailOtpType } from '@supabase/supabase-js';
import {
  DEFAULT_MOBILE_REDIRECT_URI,
  MOBILE_REDIRECT_COOKIE_NAME,
  RECOVERY_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  getRequestOrigin,
  isAllowedMobileRedirectUri,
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
    const isMobile = url.searchParams.get('platform') === 'mobile';
    const cookieMobileRedirect = ctx.getCookie(MOBILE_REDIRECT_COOKIE_NAME) ?? '';
    const mobileRedirect = isAllowedMobileRedirectUri(cookieMobileRedirect)
      ? cookieMobileRedirect
      : DEFAULT_MOBILE_REDIRECT_URI;

    if (isMobile) {
      ctx.clearCookie(MOBILE_REDIRECT_COOKIE_NAME);
    }

    const code = url.searchParams.get('code');
    const tokenHash = url.searchParams.get('token_hash');
    const otpTypeParam = url.searchParams.get('type');
    const flowParam = url.searchParams.get('flow');
    const errParam =
      url.searchParams.get('error_description') || url.searchParams.get('error');

    if (errParam) {
      if (isMobile) {
        return ctx.redirect(`${mobileRedirect}#error=${encodeURIComponent(errParam)}`, 302);
      }
      return ctx.redirect(`${origin}/?authError=${encodeURIComponent(errParam)}`, 302);
    }

    if (code) {
      const { data, error } = await ctx.supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const message = formatAuthError(error, 'Authentication callback failed.');
        if (isMobile) {
          return ctx.redirect(`${mobileRedirect}#error=${encodeURIComponent(message)}`, 302);
        }
        return ctx.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
      }

      if (isMobile) {
        if (!data.session) {
          return ctx.redirect(
            `${mobileRedirect}#error=${encodeURIComponent('No session returned from Google.')}`,
            302
          );
        }
        const params = new URLSearchParams({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: String(data.session.expires_at ?? ''),
        });
        await ctx.supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        return ctx.redirect(`${mobileRedirect}#${params.toString()}`, 302);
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

    if (isMobile) {
      return ctx.redirect(
        `${mobileRedirect}#error=${encodeURIComponent('Authentication callback incomplete.')}`,
        302
      );
    }
    return ctx.redirect(`${origin}/`, 302);
  } catch (err) {
    console.error('Auth callback failed:', err);
    return Response.redirect(
      `${origin}/?authError=${encodeURIComponent('Authentication callback failed.')}`,
      302
    );
  }
}
