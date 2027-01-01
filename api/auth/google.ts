import {
  DEFAULT_MOBILE_REDIRECT_URI,
  MOBILE_REDIRECT_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  getRequestOrigin,
  isAllowedMobileRedirectUri,
} from '../../server/supabaseServer.js';

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  try {
    const ctx = createApiContext(request);
    const url = new URL(request.url);
    const isMobile = url.searchParams.get('platform') === 'mobile';
    const rawMobileRedirect = url.searchParams.get('redirectUri')?.trim() ?? '';

    let mobileRedirect = DEFAULT_MOBILE_REDIRECT_URI;
    if (isMobile) {
      if (rawMobileRedirect && !isAllowedMobileRedirectUri(rawMobileRedirect)) {
        return ctx.json({ error: 'Disallowed mobile redirect URI.' }, 400);
      }
      if (rawMobileRedirect) {
        mobileRedirect = rawMobileRedirect;
      }
      ctx.setCookie(MOBILE_REDIRECT_COOKIE_NAME, mobileRedirect, { maxAge: 600 });
    }

    const callbackUrl = isMobile
      ? `${origin}/api/auth/callback?platform=mobile`
      : `${origin}/api/auth/callback`;

    const { data, error } = await ctx.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl,
      },
    });

    if (error || !data.url) {
      const message = formatAuthError(error, 'Could not start Google Sign-In.');
      if (isMobile) {
        return ctx.redirect(`${mobileRedirect}#error=${encodeURIComponent(message)}`, 302);
      }
      return ctx.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
    }

    return ctx.redirect(data.url, 302);
  } catch (err) {
    console.error('Google OAuth start failed:', err);
    return Response.redirect(
      `${origin}/?authError=${encodeURIComponent('Could not start Google Sign-In.')}`,
      302
    );
  }
}
