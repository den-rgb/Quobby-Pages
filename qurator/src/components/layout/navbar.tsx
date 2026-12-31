'use client';

import { AppleIcon, GoogleIcon } from '@/components/auth/sign-in-dialog';
import { QuratorLogo } from '@/components/layout/qurator-logo';
import { ThemePicker } from '@/components/theme-picker';
import { useAuth } from '@/lib/auth';
import { createClient } from '@/lib/supabase/client';
import { BarChart3, Crown, Download, HelpCircle, LogOut, Mail, Menu, Palette, User, Video, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

const links = [
  { href: '/tutorials', label: 'Browse Tutorials' },
  { href: '/mind-maps', label: 'Mind Maps' },
  { href: '/classroom', label: 'Classroom' },
  { href: '/games', label: 'Games' },
  { href: '/blog', label: 'Blog' },
];

interface NavProfile {
  display_name: string | null;
  avatar_emoji: string;
  avatar_background_color_hex: string;
}

function UserMenu({ onNavigate }: { onNavigate: () => void }) {
  const { user, loading, isAdmin, isPremium: authPremium, signIn, openSignIn, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loadedProfile, setLoadedProfile] = useState<{ userId: string; data: NavProfile } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const userId = user?.id ?? null;
  // Only show the profile that belongs to the signed-in user.
  const profile = userId && loadedProfile?.userId === userId ? loadedProfile.data : null;

  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (ref.current && !ref.current.contains(e.target as Node)) {
      setMenuOpen(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [handleClickOutside]);

  useEffect(() => {
    if (!userId) return;
    const supabase = createClient();
    supabase
      .from('profiles')
      .select('display_name, avatar_emoji, avatar_background_color_hex')
      .eq('id', userId)
      .single()
      .then(({ data }) => {
        if (data) setLoadedProfile({ userId, data: data as NavProfile });
      });
  }, [userId]);

  if (loading) {
    return (
      <div className="w-8 h-8 rounded-full bg-white/10 animate-pulse" />
    );
  }

  if (!user) {
    return (
      <div className="relative" ref={ref}>
        <button
          onClick={() => setMenuOpen((p) => !p)}
          className="flex items-center gap-2 px-4 py-2 whitespace-nowrap bg-white/[0.06] border border-border rounded-lg text-sm font-medium text-foreground hover:bg-white/10 transition-all"
        >
          <User className="w-4 h-4" />
          Sign In
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-12 w-56 bg-background-secondary border border-border rounded-xl shadow-xl overflow-hidden z-50">
            <p className="px-4 pt-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-foreground-faint">
              Continue with
            </p>
            <button
              onClick={() => {
                signIn('google');
                setMenuOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors"
            >
              <GoogleIcon />
              Google
            </button>
            <button
              onClick={() => {
                signIn('apple');
                setMenuOpen(false);
              }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors"
            >
              <AppleIcon />
              Apple
            </button>
            <button
              onClick={() => {
                openSignIn('email');
                setMenuOpen(false);
                onNavigate();
              }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors"
            >
              <Mail className="w-4 h-4 shrink-0" />
              Email
            </button>
          </div>
        )}
      </div>
    );
  }

  const displayName = profile?.display_name ?? user.user_metadata?.display_name ?? user.email?.split('@')[0] ?? 'User';
  // Shared auth status covers lifetime Premium and expiry, unlike the raw tier.
  const isPremium = authPremium;
  const avatarEmoji = profile?.avatar_emoji ?? '🎓';
  const avatarBg = profile?.avatar_background_color_hex ?? '4CAF50';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setMenuOpen((p) => !p)}
        className="flex items-center gap-2 rounded-full hover:ring-2 hover:ring-accent/30 transition-all"
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-sm border border-white/10"
          style={{ background: `linear-gradient(135deg, #${avatarBg}, #${avatarBg}88)` }}
        >
          {avatarEmoji}
        </div>
      </button>

      {menuOpen && (
        <div className="absolute left-1/2 -translate-x-1/2 lg:left-auto lg:right-0 lg:translate-x-0 top-12 w-56 bg-background-secondary border border-border rounded-xl shadow-xl overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <p
                className="text-xs font-medium truncate"
                style={{ color: (isPremium || isAdmin) ? '#FFD700' : undefined }}
              >
                {displayName}
              </p>
              <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${isAdmin
                ? 'bg-red-500/15 text-red-400'
                : isPremium
                  ? 'bg-yellow-500/15 text-yellow-400'
                  : 'bg-white/10 text-foreground-faint'
                }`}>
                {isAdmin ? 'Admin' : isPremium ? 'Premium' : 'Member'}
              </span>
            </div>
            <p className="text-[10px] text-foreground-faint truncate">
              {user.email}
            </p>
          </div>
          <Link
            href="/profile"
            onClick={() => setMenuOpen(false)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors"
          >
            <User className="w-3.5 h-3.5" />
            Profile
          </Link>
          {isAdmin && (
            <Link
              href="/admin/content-studio"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors"
            >
              <Video className="w-3.5 h-3.5" />
              Content Studio
            </Link>
          )}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm text-foreground-muted hover:text-foreground hover:bg-white/5 transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Analytics
            </Link>
          )}
          {!authPremium && !isAdmin && (
            <Link
              href="/premium"
              onClick={() => setMenuOpen(false)}
              className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-yellow-400 hover:bg-yellow-400/10 transition-colors"
            >
              <Crown className="w-3.5 h-3.5" />
              Get Premium
            </Link>
          )}
          <button
            onClick={() => {
              signOut();
              setMenuOpen(false);
            }}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:text-red-300 hover:bg-white/5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (ref.current && !ref.current.contains(e.target as Node)) {
      setOpen(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [handleClickOutside]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label="Choose theme"
        aria-expanded={open}
        className={`flex items-center gap-1.5 px-4 py-2 lg:px-0 lg:py-0 lg:w-9 lg:h-9 lg:justify-center rounded-lg text-sm font-medium transition-all ${open
          ? 'text-foreground bg-white/5'
          : 'text-foreground-muted hover:text-foreground hover:bg-white/5'
          }`}
      >
        <Palette className="w-4 h-4" />
        <span className="lg:hidden">Theme</span>
      </button>
      {open && (
        <div className="absolute left-1/2 -translate-x-1/2 lg:left-auto lg:right-0 lg:translate-x-0 top-12 w-[min(20.5rem,calc(100vw-2rem))] max-lg:static max-lg:translate-x-0 max-lg:left-0 max-lg:top-auto max-lg:mt-2 max-lg:w-full bg-background-secondary border border-border rounded-xl shadow-xl overflow-hidden z-50 p-3">
          <p className="px-1 pb-2 text-[10px] font-semibold uppercase tracking-wider text-foreground-faint">
            Appearance
          </p>
          <ThemePicker compact />
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { loading, isPremium, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);

  const isEditor = pathname.startsWith('/create/');

  if (isEditor) return null;

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 px-6 lg:max-xl:px-4 backdrop-blur-xl bg-background/80 border-b border-border">
        <div className="max-w-[1240px] mx-auto flex items-center justify-between gap-4 h-16">
          <Link href="/" aria-label="Qurator home" className="flex items-center gap-3 no-underline">
            <QuratorLogo size={32} />
            {/* Wordmark hides on narrow desktops (lg to xl) so every tab fits on one line. */}
            <span className="text-lg font-bold text-foreground tracking-tight lg:max-xl:hidden">
              Qurator
            </span>
          </Link>

          <button
            className="lg:hidden p-2"
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
          >
            {open ? (
              <X className="w-5 h-5 text-foreground" />
            ) : (
              <Menu className="w-5 h-5 text-foreground" />
            )}
          </button>

          <ul
            className={`${open ? 'flex' : 'hidden'
              } lg:flex items-center gap-2 lg:gap-1 lg:max-xl:gap-0.5 list-none absolute lg:static top-16 left-0 right-0 lg:top-auto flex-col lg:flex-row bg-background/98 lg:bg-transparent backdrop-blur-xl lg:backdrop-blur-none border-b lg:border-0 border-border p-4 lg:p-0`}
          >
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className={`block px-3 lg:max-xl:px-2.5 py-2 rounded-lg text-sm font-medium text-center whitespace-nowrap transition-all ${pathname === link.href || ((link.href === '/games' || link.href === '/classroom') && pathname.startsWith(`${link.href}/`))
                    ? 'text-foreground bg-white/5'
                    : 'text-foreground-muted hover:text-foreground hover:bg-white/5'
                    }`}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            {!loading && !isPremium && !isAdmin && (
              <li>
                <Link
                  href="/premium"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-sm font-semibold whitespace-nowrap bg-yellow-400/15 text-yellow-400 border border-yellow-400/20 hover:bg-yellow-400/25 hover:-translate-y-0.5 transition-all ${
                    pathname === '/premium' ? 'ring-1 ring-yellow-400/40' : ''
                  }`}
                  onClick={() => setOpen(false)}
                >
                  <Crown className="w-3.5 h-3.5" />
                  Get Premium
                </Link>
              </li>
            )}
            <li className="relative group">
              <a
                href="https://www.quobby.com"
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-sm font-semibold whitespace-nowrap bg-green/15 text-green border border-green/20 hover:bg-green/25 hover:-translate-y-0.5 transition-all"
                onClick={() => setOpen(false)}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="lg:max-xl:sr-only">Get Quobby</span>
              </a>
              <span className="hidden lg:block absolute top-full left-1/2 -translate-x-1/2 mt-2 px-3 py-1.5 bg-green/10 border border-green/15 rounded-lg text-[0.7rem] font-medium text-green whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                Follow Qurator tutorials in the app!
              </span>
            </li>
            <li>
              <a
                href="https://www.quobby.com/support"
                target="_blank"
                rel="noopener"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-foreground-muted hover:text-foreground hover:bg-white/5 transition-all"
                onClick={() => setOpen(false)}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span className="lg:max-xl:sr-only">Help</span>
              </a>
            </li>
            <li>
              <Link
                href="/create"
                className="inline-flex items-center gap-2 px-4 lg:max-xl:px-3 py-2 whitespace-nowrap bg-accent text-black font-semibold rounded-[10px] text-sm transition-all hover:bg-accent-light hover:-translate-y-0.5 hover:shadow-[0_4px_20px_rgba(139,0,81,0.3)]"
                onClick={() => setOpen(false)}
              >
                Start Creating
              </Link>
            </li>
            <li>
              <ThemeMenu />
            </li>
            <li className="lg:ml-2">
              <UserMenu onNavigate={() => setOpen(false)} />
            </li>
          </ul>
        </div>
      </nav>
    </>
  );
}
