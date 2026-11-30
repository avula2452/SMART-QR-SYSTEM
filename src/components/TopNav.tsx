import Link from 'next/link';

interface TopNavProps {
  activePath?: '/' | '/table' | '/kitchen' | '/admin';
}

export function TopNav({ activePath = '/' }: TopNavProps) {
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

  return (
    <header className="no-print sticky top-0 z-30 border-b border-zinc-200 bg-[#FAF9F6]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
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

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <Link
            href="/table/table-1"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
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
