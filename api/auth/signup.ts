import {
  RECOVERY_COOKIE_NAME,
  createApiContext,
  formatAuthError,
  getRequestOrigin,
  parseJsonBody,
  toAuthUserDto,
} from '../../server/supabaseServer.js';

interface SignUpBody {
  email?: string;
  password?: string;
  fullName?: string;
  businessName?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const body = await parseJsonBody<SignUpBody>(request);

    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const businessName = typeof body?.businessName === 'string' ? body.businessName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!fullName) {
      return ctx.json({ error: 'Enter your full name to create an account.' }, 400);
    }
    if (!email) {
      return ctx.json({ error: 'Enter your email address.' }, 400);
    }
    if (password.length < 6) {
      return ctx.json({ error: 'Password must be at least 6 characters long.' }, 400);
    }

    const origin = getRequestOrigin(request);
    const { data, error } = await ctx.supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/api/auth/callback`,
        data: {
          full_name: fullName,
          business_name: businessName,
        },
      },
    });

    if (error) {
      return ctx.json(
        { error: formatAuthError(error, 'Could not create account.') },
        error.status && error.status >= 400 && error.status < 500 ? error.status : 400
      );
    }

    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return ctx.json(
        { error: 'An account with this email already exists. Try signing in instead.' },
        409
      );
    }

    if (!data.session || !data.user) {
      return ctx.json({
        user: null,
        needsEmailConfirmation: true,
        confirmedEmail: email,
      });
    }

    ctx.clearCookie(RECOVERY_COOKIE_NAME);
    return ctx.json({
      user: toAuthUserDto(data.user),
      needsEmailConfirmation: false,
    });
  } catch (err) {
    console.error('Sign-up failed:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Unable to create account right now.' },
      { status: 500 }
    );
  }
}
