'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChefHat,
  LayoutGrid,
  LogIn,
  QrCode,
  UtensilsCrossed,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { formatINR } from '@/lib/order-logic';
import {
  SEED_MENU_ITEMS,
  SEED_TABLES,
  subscribeAllOrders,
  subscribeMenuItems,
  subscribeTables,
} from '@/lib/firestore-canteen';
import type { MenuItemDTO, OrderDTO, TableInfo } from '@/types/canteen';
import { useFirebaseAuth } from '@/components/FirebaseProvider';

export function HomeClient() {
  const { user, authReady, isAdmin, signingIn, authError, signInWithGoogle } =
    useFirebaseAuth();
  const [tables, setTables] = useState<TableInfo[]>(SEED_TABLES);
  const [menuItems, setMenuItems] = useState<MenuItemDTO[]>(SEED_MENU_ITEMS);
  const [activeOrders, setActiveOrders] = useState<OrderDTO[]>([]);

  useEffect(() => {
    if (!authReady || !user) {
      setTables(SEED_TABLES);
      setMenuItems(SEED_MENU_ITEMS);
      setActiveOrders([]);
      return;
    }

    const unsubTables = subscribeTables(
      (nextTables) => {
        if (nextTables.length > 0) setTables(nextTables);
      },
      () => {
        // Keep seeded fallback tables on transient listener interruption
      }
    );

    const unsubMenu = subscribeMenuItems(
      (nextMenu) => {
        if (nextMenu.length > 0) setMenuItems(nextMenu);
      },
      () => {
        // Keep seeded fallback dishes on transient listener interruption
      }
    );

    let unsubOrders: () => void;
    if (isAdmin) {
      unsubOrders = subscribeAllOrders(
        (allOrders) => {
          setActiveOrders(
            allOrders.filter((o) =>
              ['PENDING', 'PREPARING', 'READY'].includes(o.status)
            )
          );
        },
        () => {}
      );
    } else if (user.emailVerified) {
      const q = query(
        collection(db, 'orders'),
        where('customerUid', '==', user.uid)
      );
      unsubOrders = onSnapshot(
        q,
        (snapshot) => {
          const list: OrderDTO[] = snapshot.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                orderNumber: String(data.orderNumber ?? ''),
                tableId: String(data.tableId ?? ''),
                tableNumber: Number(data.tableNumber ?? 0),
                tableSlug: String(data.tableSlug ?? ''),
                customerUid: String(data.customerUid ?? ''),
                customerName:
                  typeof data.customerName === 'string' ? data.customerName : null,
                specialNotes:
                  typeof data.specialNotes === 'string' ? data.specialNotes : null,
                status: String(data.status ?? 'PENDING'),
                paymentStatus: String(data.paymentStatus ?? 'UNPAID'),
                totalAmount: Number(data.totalAmount ?? 0),
                itemCount: Number(data.itemCount ?? 0),
                itemSummary: String(data.itemSummary ?? ''),
                createdAt: new Date().toISOString(),
                items: [],
              };
            })
            .filter((o) => ['PENDING', 'PREPARING', 'READY'].includes(o.status));
          setActiveOrders(list);
        },
        () => {}
      );
    } else {
      unsubOrders = () => {};
    }

    return () => {
      unsubTables();
      unsubMenu();
      unsubOrders();
    };
  }, [authReady, user, isAdmin]);

  const availableDishesCount = useMemo(
    () => menuItems.filter((m) => m.isAvailable).length,
    [menuItems]
  );

  const activeTotalValue = useMemo(
    () => activeOrders.reduce((sum, o) => sum + o.totalAmount, 0),
    [activeOrders]
  );

  const activeCountByTableSlug = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of activeOrders) {
      map.set(order.tableSlug, (map.get(order.tableSlug) ?? 0) + 1);
    }
    return map;
  }, [activeOrders]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Hero Split */}
      <section className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-orange-700">
              Smart QR Table &amp; Canteen Ordering
            </p>
            <h1
              className="font-display mt-3 text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl lg:text-5xl"
              style={{ textWrap: 'balance' }}
            >
              Scan at your table, track every dish live from the kitchen.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600">
              Built for fast-moving Indian canteens and cafes. Guests order directly from table QR codes with instant UPI checkout, while kitchen staff advance tickets in real time.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/table/table-1"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
            >
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
              <span>Customer Table 1 View</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/kitchen"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2"
            >
              <ChefHat className="h-4 w-4" aria-hidden="true" />
              <span>Open Kitchen KDS</span>
            </Link>
            {authReady && !user && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => signInWithGoogle()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-800 transition-colors hover:bg-orange-100 disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          {authError && (
            <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {authError}
            </p>
          )}

          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-zinc-200 pt-5">
            <div>
              <p className="text-xs text-zinc-500">Active Tables</p>
              <p className="font-mono mt-1 text-xl font-semibold tabular-nums text-zinc-900">
                {tables.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Live Dishes</p>
              <p className="font-mono mt-1 text-xl font-semibold tabular-nums text-zinc-900">
                {availableDishesCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">
                {isAdmin ? 'Open Tickets' : 'Your Open Tickets'}
              </p>
              <p className="font-mono mt-1 text-xl font-semibold tabular-nums text-zinc-900">
                {activeOrders.length} · {formatINR(activeTotalValue)}
              </p>
            </div>
          </div>
        </div>

        <div className="relative min-h-[280px] overflow-hidden rounded-2xl border border-zinc-200 bg-stone-200 lg:col-span-6">
          <img
            src="/images/hero-canteen.jpg"
            alt="Tadka & Table spread with kulhad masala chai, paneer tikka, Punjabi samosas, and garlic naan"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
      </section>

      {/* Role Switcher Cards */}
      <section className="mt-10" aria-labelledby="role-launcher-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="role-launcher-heading" className="font-display text-2xl font-bold text-zinc-900">
            Jump Into Any Role
          </h2>
          <p className="text-sm text-zinc-600">
            Switch between guest ordering, kitchen preparation, and manager controls.
          </p>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-3">
          <Link
            href="/table/table-1"
            className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 transition-colors hover:border-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
                  <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-zinc-500">/table/table-1</span>
              </div>
              <h3 className="font-display mt-4 text-xl font-semibold text-zinc-900">
                Customer Table 1 View
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                Mobile-first QR menu with Veg-only filtering, search, cooking notes cart drawer, UPI checkout, and live real-time order progress.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-orange-700 group-hover:translate-x-0.5 transition-transform">
              <span>Launch Guest Menu</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href="/kitchen"
            className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 transition-colors hover:border-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-900">
                  <ChefHat className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-zinc-500">/kitchen</span>
              </div>
              <h3 className="font-display mt-4 text-xl font-semibold text-zinc-900">
                Kitchen Display (KDS)
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                Live ticket board grouped by Pending, Preparing, and Ready with elapsed timers and one-click status updates.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900 group-hover:translate-x-0.5 transition-transform">
              <span>Open Kitchen Board</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href="/admin"
            className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 transition-colors hover:border-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-medium text-zinc-500">/admin</span>
              </div>
              <h3 className="font-display mt-4 text-xl font-semibold text-zinc-900">
                Admin Dashboard &amp; QR Hub
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">
                Track today&apos;s revenue in ₹, toggle sold-out dishes, add new menu items, and print scannable QR cards for Tables 1–6.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 group-hover:translate-x-0.5 transition-transform">
              <span>Manage Canteen</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>
        </div>
      </section>

      {/* Direct Table QR Links */}
      <section className="mt-10 rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="tables-heading">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="tables-heading" className="font-display text-lg font-semibold text-zinc-900">
              Table Quick Links
            </h2>
            <p className="text-sm text-zinc-600">
              Open any table&apos;s QR ordering view directly.
            </p>
          </div>
          <Link
            href="/admin#qr-hub"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-orange-700 hover:underline"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>View Printable QR Codes</span>
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {tables.map((table) => {
            const count = activeCountByTableSlug.get(table.qrSlug) ?? 0;
            return (
              <Link
                key={table.id}
                href={`/table/${table.qrSlug}`}
                className="flex min-h-[56px] flex-col justify-center rounded-xl border border-zinc-200 bg-[#FAF9F6] px-4 py-3 transition-colors hover:border-orange-600 hover:bg-orange-50/40"
              >
                <span className="text-sm font-semibold text-zinc-900">
                  Table {table.tableNumber}
                </span>
                <span className="font-mono mt-0.5 text-xs tabular-nums text-zinc-500">
                  {count === 0
                    ? 'No active orders'
                    : `${count} active order${count > 1 ? 's' : ''}`}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
