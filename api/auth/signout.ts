import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  parseJsonBody,
} from '../../server/supabaseServer.js';

interface SignOutBody {
  refreshToken?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    if (ctx.bearerToken) {
      const body = await parseJsonBody<SignOutBody>(request);
      const refreshToken =
        typeof body?.refreshToken === 'string' ? body.refreshToken.trim() : '';
      if (refreshToken) {
        await ctx.supabase.auth
          .setSession({
            access_token: ctx.bearerToken,
            refresh_token: refreshToken,
          })
          .catch(() => undefined);
      }
    }
    await ctx.supabase.auth.signOut({ scope: 'local' });
    ctx.clearCookie(RECOVERY_COOKIE_NAME);
    return ctx.json({ ok: true });
  } catch (err) {
    console.error('Sign-out failed:', err);
    return Response.json(
      { error: 'Unable to sign out.' },
      { status: 500 }
    );
  }
}
