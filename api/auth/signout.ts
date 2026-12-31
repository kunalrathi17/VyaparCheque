import { RECOVERY_COOKIE_NAME, createApiContext } from '../../server/supabaseServer.js';

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    await ctx.supabase.auth.signOut();
    ctx.clearCookie(RECOVERY_COOKIE_NAME);
    return ctx.json({ ok: true });
  } catch (err) {
    console.error('Sign-out failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Unable to sign out.' },
      { status: 500 }
    );
  }
}
