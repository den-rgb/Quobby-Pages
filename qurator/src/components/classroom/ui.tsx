'use client';

import { PremiumUpsell } from '@/components/premium-upsell';
import { useAuth } from '@/lib/auth';
import { GraduationCap, Loader2, Lock, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export const QUIZ_PURPLE = '#9C27B0';
export const MATHS_BLUE = '#2196F3';
export const RETURNED_ORANGE = '#FF9F0A';
export const DANGER = '#FF6B6B';
export const LIME = '#BFFF80';

export function hex(value: string) {
  return value.startsWith('#') ? value : `#${value}`;
}

export function Loading({ label }: { label?: string }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-6 h-6 animate-spin text-accent" />
      {label && <p className="text-sm text-foreground-muted">{label}</p>}
    </div>
  );
}

export function SignInGate() {
  const { openSignIn } = useAuth();
  return (
    <div className="max-w-md mx-auto px-6 py-28 text-center">
      <div className="w-14 h-14 rounded-2xl bg-accent/10 text-accent flex items-center justify-center mx-auto mb-5">
        <GraduationCap className="w-7 h-7" />
      </div>
      <h1 className="text-3xl font-bold text-foreground">Your classrooms, on the web.</h1>
      <p className="text-foreground-muted mt-3">Sign in with the same Quobby account you use on your phone. Everything stays in sync.</p>
      <button onClick={() => openSignIn()} className="mt-7 px-5 py-3 rounded-xl bg-accent text-black font-semibold">
        Sign in to continue
      </button>
    </div>
  );
}

export function PremiumGate({ title, message }: { title?: string; message?: string }) {
  const [showUpsell, setShowUpsell] = useState(false);
  return (
    <div className="max-w-lg mx-auto px-6 py-24 text-center">
      <div className="w-14 h-14 rounded-2xl bg-yellow-400/10 text-yellow-400 flex items-center justify-center mx-auto mb-5">
        <Lock className="w-7 h-7" />
      </div>
      <h1 className="text-3xl font-bold text-foreground">{title ?? 'Premium subscription required'}</h1>
      <p className="text-foreground-muted mt-3">
        {message ?? 'Creating or joining a classroom requires Premium. Live quizzes in Group Study are free.'}
      </p>
      <div className="mt-7 flex justify-center gap-3">
        <Link href="/classroom" className="px-5 py-3 rounded-xl border border-border text-foreground-muted hover:text-foreground">
          Back to classrooms
        </Link>
        <button onClick={() => setShowUpsell(true)} className="px-5 py-3 rounded-xl bg-yellow-400 text-black font-semibold">
          Unlock with Premium
        </button>
      </div>
      {showUpsell && <PremiumUpsell onClose={() => setShowUpsell(false)} feature="The Classroom" />}
    </div>
  );
}

/** Open modals, oldest first. */
const modalStack: object[] = [];

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    // Only the topmost modal closes on Escape, so a confirm dialog opened from
    // a form doesn't close the form underneath it as well.
    const token = {};
    modalStack.push(token);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && modalStack[modalStack.length - 1] === token) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const at = modalStack.indexOf(token);
      if (at >= 0) modalStack.splice(at, 1);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
        className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] flex flex-col rounded-2xl bg-background-secondary border border-border shadow-2xl`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="font-semibold text-foreground">{title}</h2>
          <button onClick={onClose} className="p-2 -mr-2 text-foreground-muted hover:text-foreground" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 pb-4 overflow-auto flex-1">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-border flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  danger,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  danger?: boolean;
}) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancel</GhostButton>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${danger ? 'bg-red-500/15 text-red-400 hover:bg-red-500/25' : 'bg-accent text-black'}`}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-foreground-muted">{message}</p>
    </Modal>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent text-black font-semibold text-sm hover:bg-accent-light disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  disabled,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${className}`}
    >
      {children}
    </button>
  );
}

export function SegmentedTabs<T extends string | number>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-2xl bg-card border border-border p-1" role="tablist">
      {tabs.map((tab) => (
        <button
          key={String(tab.value)}
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={`flex-1 rounded-xl py-2.5 text-sm transition-colors ${value === tab.value
            ? 'bg-accent/15 text-accent font-semibold'
            : 'text-foreground-muted font-medium hover:text-foreground'
            }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyRow({ message }: { message: string }) {
  return (
    <div className="rounded-2xl bg-card border border-border px-6 py-6 text-center text-sm text-foreground-muted">
      {message}
    </div>
  );
}

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div className="flex items-start gap-3 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-300">
      <p className="flex-1">{message}</p>
      {onDismiss && (
        <button onClick={onDismiss} aria-label="Dismiss" className="text-red-300 hover:text-red-200">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-sm font-semibold text-foreground pt-2">{children}</h2>;
}

export const inputClass =
  'w-full rounded-xl border border-border bg-white/[0.04] px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent placeholder:text-foreground-faint';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs text-foreground-muted">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

export function AttemptsPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div>
      <p className="text-xs text-foreground-muted mb-1.5">Attempts allowed</p>
      <div className="grid grid-cols-6 gap-1.5">
        {[0, 1, 2, 3, 4, 5].map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={`rounded-lg py-2 text-xs ${value === option ? 'bg-accent/15 text-accent font-semibold' : 'bg-white/[0.04] text-foreground-muted hover:text-foreground'}`}
            aria-label={option === 0 ? 'Unlimited attempts' : `${option} attempts`}
          >
            {option === 0 ? '∞' : option}
          </button>
        ))}
      </div>
    </div>
  );
}
