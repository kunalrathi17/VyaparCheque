import { createServerClient } from '@supabase/ssr';
import type { Database } from '../../server/databaseTypes.js';
import {
  createApiContext,
  formatAuthError,
  parseJsonBody,
  toAuthUserDto,
  toMobileSessionDto,
} from '../../server/supabaseServer.js';

interface RefreshBody {
  refreshToken?: string;
}

export async function POST(request: Request) {
  try {
    const ctx = createApiContext(request);
    const body = await parseJsonBody<RefreshBody>(request);
    const refreshToken = typeof body?.refreshToken === 'string' ? body.refreshToken.trim() : '';

    if (!refreshToken || refreshToken.length > 2048) {
      return ctx.json({ error: 'Valid refresh token is required.' }, 400);
    }

    const supabaseUrl = process.env.SUPABASE_URL?.trim() ?? '';
    const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
    const client = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
      cookies: {
        getAll: () => [],
        setAll: () => undefined,
      },
    });

    const { data, error } = await client.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.user || !data.session) {
      return ctx.json(
        { error: formatAuthError(error, 'Session expired. Please sign in again.') },
        401
      );
    }

    return ctx.json({
      user: toAuthUserDto(data.user),
      session: toMobileSessionDto(data.session),
    });
  } catch (err) {
    console.error('Session refresh failed:', err);
    return Response.json(
      { error: 'Unable to refresh session.' },
      { status: 500 }
    );
  }
}
