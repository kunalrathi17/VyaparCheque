import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  isMobileTokenRequest,
  isValidEmailFormat,
  parseJsonBody,
  toAuthUserDto,
  toMobileSessionDto,
} from '../../server/supabaseServer.js';

interface SignInBody {
  email?: string;
  password?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const body = await parseJsonBody<SignInBody>(request);

    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !isValidEmailFormat(email)) {
      return ctx.json({ error: 'Enter a valid email address.' }, 400);
    }
    if (!password || password.length > 128) {
      return ctx.json({ error: 'Enter a valid password.' }, 400);
    }

    const { data, error } = await ctx.supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user || !data.session) {
      return ctx.json(
        { error: formatAuthError(error, 'Could not sign in.') },
        error?.status && error.status >= 400 && error.status < 500 ? error.status : 400
      );
    }

    ctx.clearCookie(RECOVERY_COOKIE_NAME);
    const payload: Record<string, unknown> = {
      user: toAuthUserDto(data.user),
    };
    if (isMobileTokenRequest(request)) {
      payload.session = toMobileSessionDto(data.session);
    }
    return ctx.json(payload);
  } catch (err) {
    console.error('Sign-in failed:', err);
    return Response.json(
      { error: 'Unable to sign in right now.' },
      { status: 500 }
    );
  }
}
