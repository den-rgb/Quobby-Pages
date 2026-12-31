import { QURATOR_EVENT, trackQuratorEvent, trackQuratorEventOnce } from '@/lib/qurator-analytics';
import { supabaseAdmin } from '@/lib/supabase/admin';
import type { User } from '@supabase/supabase-js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Server-side bookkeeping after any successful sign-in (OAuth callback or
 * email code): attribute a pending referral and record signup/login events.
 */
export async function completeSignIn(user: User, refCookie: string | undefined): Promise<void> {
  const userId = user.id;
  if (refCookie && UUID_RE.test(refCookie) && refCookie !== userId) {
    try {
      const admin = supabaseAdmin();
      await admin
        .from('profiles')
        .update({ referred_by: refCookie })
        .eq('id', userId)
        .is('referred_by', null);
    } catch {
      /* profile row may not exist yet */
    }
  }
  const provider = user.app_metadata?.provider ?? 'oauth';
  // Email-code accounts are created when the code is requested but confirmed
  // when it is entered, so judge "new" by confirmation (for OAuth both match).
  const joined = user.confirmed_at ?? user.created_at;
  const joinedAt = joined ? new Date(joined).getTime() : 0;
  const isNewAccount = joinedAt > 0 && Date.now() - joinedAt < 10 * 60 * 1000;
  await Promise.all([
    trackQuratorEventOnce(QURATOR_EVENT.PROFILE_SIGNUP, userId, {
      provider,
      kind: isNewAccount ? 'new_account' : 'existing_account',
    }),
    trackQuratorEvent(QURATOR_EVENT.QURATOR_LOGIN, userId, { provider }),
  ]);
}
