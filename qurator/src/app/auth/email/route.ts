import { completeSignIn } from '@/lib/auth-complete';
import { createClient } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

/**
 * Email-code sign-in finishes in the browser (no OAuth redirect), so the client
 * calls this afterwards to run the same referral/analytics step as /auth/callback.
 */
const RECORDED_COOKIE = 'qurator-login-recorded';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });

  // Only right after a real sign-in, and once per sign-in, so repeated calls
  // can't inflate login counts.
  const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : 0;
  if (Date.now() - lastSignIn > 5 * 60 * 1000) return NextResponse.json({ ok: true, recorded: false });

  const cookieStore = await cookies();
  const signInKey = `${user.id}:${user.last_sign_in_at}`;
  if (cookieStore.get(RECORDED_COOKIE)?.value === signInKey) {
    return NextResponse.json({ ok: true, recorded: false });
  }

  await completeSignIn(user, cookieStore.get('qurator-ref')?.value);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(RECORDED_COOKIE, signInKey, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60,
  });
  return response;
}
