import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  parseJsonBody,
  toAuthUserDto,
} from '../../server/supabaseServer.js';

interface SignInBody {
  email?: string;
  password?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const body = await parseJsonBody<SignInBody>(request);

    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email) {
      return ctx.json({ error: 'Enter your email address.' }, 400);
    }
    if (!password) {
      return ctx.json({ error: 'Enter your password.' }, 400);
    }

    const { data, error } = await ctx.supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return ctx.json(
        { error: formatAuthError(error, 'Could not sign in.') },
        error?.status && error.status >= 400 && error.status < 500 ? error.status : 400
      );
    }

    ctx.clearCookie(RECOVERY_COOKIE_NAME);
    return ctx.json({ user: toAuthUserDto(data.user) });
  } catch (err) {
    console.error('Sign-in failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Unable to sign in right now.' },
      { status: 500 }
    );
  }
}
