import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  toAuthUserDto,
} from '../../server/supabaseServer.js';

export async function GET(request: Request) {
  try {
    const ctx = createApiContext(request);
    const { data, error } = ctx.bearerToken
      ? await ctx.supabase.auth.getUser(ctx.bearerToken)
      : await ctx.supabase.auth.getUser();

    if (error || !data.user) {
      if (ctx.getCookie(RECOVERY_COOKIE_NAME)) {
        ctx.clearCookie(RECOVERY_COOKIE_NAME);
      }
      return ctx.json({ user: null, passwordRecovery: false });
    }

    const passwordRecovery = !ctx.bearerToken && ctx.getCookie(RECOVERY_COOKIE_NAME) === '1';
    return ctx.json({
      user: toAuthUserDto(data.user),
      passwordRecovery,
    });
  } catch (err) {
    console.error('Session lookup failed:', err);
    return Response.json(
      { error: 'Unable to check auth session.' },
      { status: 500 }
    );
  }
}
