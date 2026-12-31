import {
  createApiContext,
  formatAuthError,
  getRequestOrigin,
} from '../../server/supabaseServer.js';

export async function GET(request: Request) {
  const origin = getRequestOrigin(request);
  try {
    const ctx = createApiContext(request);
    const { data, error } = await ctx.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${origin}/api/auth/callback`,
      },
    });

    if (error || !data.url) {
      const message = formatAuthError(error, 'Could not start Google Sign-In.');
      return ctx.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
    }

    return ctx.redirect(data.url, 302);
  } catch (err) {
    console.error('Google OAuth start failed:', err);
    const message = err instanceof Error ? err.message : 'Could not start Google Sign-In.';
    return Response.redirect(`${origin}/?authError=${encodeURIComponent(message)}`, 302);
  }
}
