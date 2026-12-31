'use client';

import { useAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Mail, MailOpen, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function GoogleIcon({ className = 'w-4 h-4 shrink-0' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function AppleIcon({ className = 'w-4 h-4 shrink-0' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  );
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
/** First thing to focus: skip the corner close button so focus lands on the content. */
const FOCUSABLE_CONTENT = 'input:not([disabled]), button:not([disabled]):not([aria-label="Close"])';

/**
 * Last code request per email (ms). Supabase allows one code per email per
 * 60 s, so reopening the dialog must not reset the cooldown and trigger a 429.
 */
const lastCodeSentAt = new Map<string, number>();
const RESEND_COOLDOWN_MS = 60_000;

const PROVIDER_BUTTON =
  'w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors';

/** Global sign-in dialog: provider chooser plus the passwordless email-code flow used by the apps. */
export function SignInDialog() {
  const { signInDialog, closeSignIn, openSignIn, signIn, user } = useAuth();
  const panelRef = useRef<HTMLDivElement>(null);
  const open = !!signInDialog && !user;

  // While open: Escape closes, Tab stays inside the dialog, the page behind
  // doesn't scroll, and focus returns to where it was when the dialog closes.
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeSignIn();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const inside = panelRef.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open, closeSignIn]);

  // Move focus into the dialog when it opens or switches between chooser and
  // email form (the email form autofocuses its own input).
  useEffect(() => {
    if (!open || !panelRef.current || panelRef.current.contains(document.activeElement)) return;
    panelRef.current.querySelector<HTMLElement>(FOCUSABLE_CONTENT)?.focus();
  }, [open, signInDialog]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-black/75 flex items-center justify-center p-4" onMouseDown={closeSignIn}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Sign in"
        className="relative w-full max-w-sm rounded-2xl bg-background-secondary border border-border p-6 shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          onClick={closeSignIn}
          aria-label="Close"
          className="absolute top-3 right-3 p-1.5 rounded-lg text-foreground-muted hover:text-foreground hover:bg-white/5"
        >
          <X className="w-4 h-4" />
        </button>
        {signInDialog === 'email' ? (
          <EmailCodeForm onBack={() => openSignIn('choose')} onDone={closeSignIn} />
        ) : (
          <div className="text-center">
            <h2 className="text-xl font-bold text-foreground">Sign in to Quobby</h2>
            <p className="text-sm text-foreground-muted mt-1.5">Use the same account as the Quobby app.</p>
            <div className="mt-6 space-y-2.5">
              <button onClick={() => void signIn('google')} className={`${PROVIDER_BUTTON} bg-white text-black hover:bg-white/90`}>
                <GoogleIcon /> Continue with Google
              </button>
              <button onClick={() => void signIn('apple')} className={`${PROVIDER_BUTTON} bg-white/[0.08] border border-border text-foreground hover:bg-white/[0.12]`}>
                <AppleIcon /> Continue with Apple
              </button>
              <button onClick={() => openSignIn('email')} className={`${PROVIDER_BUTTON} bg-white/[0.08] border border-border text-foreground hover:bg-white/[0.12]`}>
                <Mail className="w-4 h-4 shrink-0" /> Continue with email
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Same error mapping as the iOS/Android email sign-in. */
function emailAuthErrorMessage(error: { status?: number; code?: string } | null): string {
  const status = error?.status;
  const code = error?.code ?? '';
  if (status === 429 || code.includes('rate_limit')) return 'Too many attempts. Please wait a minute and try again.';
  if (code === 'otp_expired' || status === 403) return 'That code is incorrect or has expired. Request a new one.';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'Please enter a valid email address.';
  // Server-side failures (e.g. the auth email can't be sent) won't fix
  // themselves on an immediate retry.
  if (status !== undefined && status >= 500) {
    return 'Email sign-in is temporarily unavailable. Please try again later or use another sign-in option.';
  }
  return "Couldn't sign in with email. Please try again.";
}

function isValidEmail(email: string): boolean {
  const parts = email.split('@');
  return (
    parts.length === 2 &&
    parts[0]!.length > 0 &&
    parts[1]!.includes('.') &&
    !parts[1]!.startsWith('.') &&
    !parts[1]!.endsWith('.') &&
    !email.includes(' ')
  );
}

function EmailCodeForm({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  const trimmedEmail = email.trim().toLowerCase();
  const emailOk = isValidEmail(trimmedEmail);
  // Supabase codes are 6 digits by default (configurable up to 10).
  const codeOk = code.length >= 6 && code.length <= 10;

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(() => setResendSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const showCodeStep = (secondsLeft: number) => {
    setCodeSent(true);
    setCode('');
    setResendSeconds(secondsLeft);
    window.setTimeout(() => codeRef.current?.focus(), 0);
  };

  const sendCode = async () => {
    if (!emailOk || working) return;
    // A code for this email went out under a minute ago (e.g. the dialog was
    // closed and reopened): go straight to code entry instead of hitting the
    // rate limit.
    const sinceLast = Date.now() - (lastCodeSentAt.get(trimmedEmail) ?? 0);
    if (!codeSent && sinceLast < RESEND_COOLDOWN_MS) {
      setError(null);
      showCodeStep(Math.ceil((RESEND_COOLDOWN_MS - sinceLast) / 1000));
      return;
    }
    setWorking(true);
    setError(null);
    const { error: sendError } = await createClient().auth.signInWithOtp({
      email: trimmedEmail,
      options: { shouldCreateUser: true },
    });
    setWorking(false);
    if (sendError) {
      setError(emailAuthErrorMessage(sendError));
      return;
    }
    lastCodeSentAt.set(trimmedEmail, Date.now());
    // Supabase allows one code per email every 60 seconds.
    showCodeStep(RESEND_COOLDOWN_MS / 1000);
  };

  const verifyCode = async () => {
    if (!codeOk || working) return;
    setWorking(true);
    setError(null);
    const { error: verifyError } = await createClient().auth.verifyOtp({
      email: trimmedEmail,
      token: code,
      type: 'email',
    });
    if (verifyError) {
      setWorking(false);
      setError(emailAuthErrorMessage(verifyError));
      return;
    }
    // Referral attribution + login analytics, same as the OAuth callback.
    await fetch('/auth/email', { method: 'POST' }).catch(() => undefined);
    setWorking(false);
    onDone();
  };

  return (
    <form
      className="text-center"
      onSubmit={(event) => {
        event.preventDefault();
        void (codeSent ? verifyCode() : sendCode());
      }}
    >
      <div className="w-12 h-12 rounded-2xl bg-accent/10 text-accent flex items-center justify-center mx-auto">
        {codeSent ? <MailOpen className="w-6 h-6" /> : <Mail className="w-6 h-6" />}
      </div>
      <h2 className="text-xl font-bold text-foreground mt-4">{codeSent ? 'Check your email' : 'Sign in with email'}</h2>
      <p className="text-sm text-foreground-muted mt-1.5">
        {codeSent
          ? `Enter the code we sent to ${trimmedEmail}`
          : "We'll email you a code to sign in. New to Quobby? This creates your account."}
      </p>

      {codeSent ? (
        <input
          ref={codeRef}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 10))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          aria-label="Sign-in code"
          className="mt-5 w-full rounded-xl bg-white/[0.06] border border-border px-4 py-3 text-center text-2xl tracking-[0.3em] text-foreground placeholder:text-foreground-faint focus:outline-none focus:border-accent"
        />
      ) : (
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoFocus
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="you@example.com"
          aria-label="Email address"
          className="mt-5 w-full rounded-xl bg-white/[0.06] border border-border px-4 py-3 text-foreground placeholder:text-foreground-faint focus:outline-none focus:border-accent"
        />
      )}

      {error && <p className="mt-3 text-sm text-orange-400">{error}</p>}

      <button
        type="submit"
        disabled={working || !(codeSent ? codeOk : emailOk)}
        className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-accent text-black text-sm font-semibold disabled:opacity-50"
      >
        {working && <Loader2 className="w-4 h-4 animate-spin" />}
        {codeSent ? 'Sign In' : 'Send code'}
      </button>

      {codeSent ? (
        <div className="mt-4 flex flex-col items-center gap-2 text-sm">
          <button
            type="button"
            onClick={() => void sendCode()}
            disabled={resendSeconds > 0 || working}
            className="text-foreground-muted hover:text-foreground disabled:opacity-40 disabled:hover:text-foreground-muted"
          >
            {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCodeSent(false);
              setCode('');
              setError(null);
            }}
            disabled={working}
            className="text-foreground-muted/80 hover:text-foreground disabled:opacity-40 disabled:hover:text-foreground-muted/80"
          >
            Use a different email
          </button>
          <p className="text-xs text-foreground-faint">Can&apos;t find it? Check your spam folder.</p>
        </div>
      ) : (
        <button type="button" onClick={onBack} className="mt-4 text-sm text-foreground-muted hover:text-foreground">
          Other sign-in options
        </button>
      )}
    </form>
  );
}
