'use client';

import Link from 'next/link';
import { LogIn, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useFirebaseAuth } from '@/components/FirebaseProvider';

interface TopNavProps {
  activePath?: '/' | '/table' | '/kitchen' | '/admin';
}

export function TopNav({ activePath = '/' }: TopNavProps) {
  const { user, authReady, isAdmin, signingIn, signInWithGoogle, signOutUser } =
    useFirebaseAuth();

  const linkClass = (active: boolean) =>
    `whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
      active
        ? 'text-orange-700 underline underline-offset-8 decoration-2'
        : 'text-zinc-600 hover:text-zinc-900 hover:underline hover:underline-offset-8'
    }`;

  const mobileLinkClass = (active: boolean) =>
    `whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active ? 'bg-orange-700 text-white' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
    }`;

  const shortName = user?.displayName?.split(' ')[0] || user?.email?.split('@')[0] || 'Account';

  return (
    <header className="no-print sticky top-0 z-30 border-b border-zinc-200 bg-[#FAF9F6]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <Link
          href="/"
          className="font-display text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
        >
          Tadka &amp; Table
        </Link>

        {/* Zone 2: Navigation Links (Desktop) */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          <Link href="/" className={linkClass(activePath === '/')}>
            Overview
          </Link>
          <Link href="/table/table-1" className={linkClass(activePath === '/table')}>
            Table Menu
          </Link>
          <Link href="/kitchen" className={linkClass(activePath === '/kitchen')}>
            Kitchen Display
          </Link>
          <Link href="/admin" className={linkClass(activePath === '/admin')}>
            Admin &amp; QR
          </Link>
        </nav>

        {/* Zone 3: Auth & Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {authReady && (
            user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 whitespace-nowrap">
                  {isAdmin ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <UserIcon className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                  )}
                  <span>{shortName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => signOutUser()}
                  aria-label="Sign out"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => signInWithGoogle()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )
          )}

          <Link
            href="/table/table-1"
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-orange-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
          >
            Order at Table 1
          </Link>
        </div>
      </div>

      {/* Mobile Secondary Nav */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-between gap-1 overflow-x-auto border-t border-zinc-200/70 px-4 py-1.5 md:hidden"
      >
        <Link href="/" className={mobileLinkClass(activePath === '/')}>
          Overview
        </Link>
        <Link href="/table/table-1" className={mobileLinkClass(activePath === '/table')}>
          Table 1
        </Link>
        <Link href="/kitchen" className={mobileLinkClass(activePath === '/kitchen')}>
          Kitchen KDS
        </Link>
        <Link href="/admin" className={mobileLinkClass(activePath === '/admin')}>
          Admin &amp; QR
        </Link>
      </nav>
    </header>
  );
}
