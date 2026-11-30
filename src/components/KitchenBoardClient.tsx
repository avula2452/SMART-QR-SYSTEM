'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  LogIn,
  RefreshCw,
  ShieldAlert,
  Utensils,
  XCircle,
} from 'lucide-react';
import type { OrderDTO, OrderItemDTO } from '@/types/canteen';
import {
  formatElapsedMinutes,
  formatINR,
  type OrderStatus,
} from '@/lib/order-logic';
import {
  advanceOrderStatusInFirestore,
  fetchOrderItems,
  subscribeAllOrders,
} from '@/lib/firestore-canteen';
import { VegMark } from '@/components/VegMark';
import { useFirebaseAuth } from '@/components/FirebaseProvider';

const COLUMNS: Array<{
  status: OrderStatus;
  title: string;
  subtitle: string;
  nextStatus: OrderStatus;
  actionLabel: string;
  buttonClass: string;
}> = [
  {
    status: 'PENDING',
    title: 'Pending',
    subtitle: 'Waiting to start',
    nextStatus: 'PREPARING',
    actionLabel: 'Start Cooking',
    buttonClass: 'bg-orange-700 hover:bg-orange-800 text-white',
  },
  {
    status: 'PREPARING',
    title: 'Preparing',
    subtitle: 'On the stove & tandoor',
    nextStatus: 'READY',
    actionLabel: 'Mark Ready',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  {
    status: 'READY',
    title: 'Ready',
    subtitle: 'At pickup counter',
    nextStatus: 'SERVED',
    actionLabel: 'Mark Served',
    buttonClass: 'bg-emerald-700 hover:bg-emerald-800 text-white',
  },
];

export function KitchenBoardClient() {
  const { user, authReady, isAdmin, signingIn, authError, signInWithGoogle } =
    useFirebaseAuth();

  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [itemsByOrderId, setItemsByOrderId] = useState<
    Record<string, OrderItemDTO[]>
  >({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resubscribeNonce, setResubscribeNonce] = useState<number>(0);

  const fetchedItemsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const ticker = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(ticker);
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setOrders([]);
      return;
    }

    const unsub = subscribeAllOrders(
      (nextOrders) => {
        setOrders(nextOrders);
        setErrorMsg(null);
      },
      () => {
        setErrorMsg('Unable to sync live kitchen tickets. Please try refreshing.');
      }
    );

    return () => unsub();
  }, [authReady, user, isAdmin, resubscribeNonce]);

  useEffect(() => {
    if (!user || !isAdmin || orders.length === 0) return;

    for (const order of orders) {
      if (fetchedItemsRef.current.has(order.id)) continue;
      fetchedItemsRef.current.add(order.id);
      fetchOrderItems(order.id)
        .then((items) => {
          setItemsByOrderId((prev) => ({ ...prev, [order.id]: items }));
        })
        .catch(() => {
          fetchedItemsRef.current.delete(order.id);
        });
    }
  }, [orders, user, isAdmin]);

  const ordersByStatus = useMemo(() => {
    const grouped: Record<string, OrderDTO[]> = {
      PENDING: [],
      PREPARING: [],
      READY: [],
      SERVED: [],
    };
    const sorted = [...orders].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    for (const order of sorted) {
      if (grouped[order.status]) {
        grouped[order.status].push({
          ...order,
          items: itemsByOrderId[order.id] ?? order.items,
        });
      }
    }
    grouped.SERVED.reverse();
    return grouped;
  }, [orders, itemsByOrderId]);

  const handleAdvance = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    setErrorMsg(null);

    try {
      await advanceOrderStatusInFirestore(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
    } catch {
      setErrorMsg('Failed to update ticket status. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600">
          Loading Kitchen Display System...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
            <ChefHat className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-display mt-4 text-2xl font-bold text-zinc-900">
            Kitchen Display System
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Sign in with an authorized canteen staff Google account to view and advance live kitchen tickets.
          </p>
          {authError && (
            <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {authError}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => signInWithGoogle()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-800 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
            <Link
              href="/table/table-1"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-50"
            >
              Browse Table 1 Menu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-display mt-4 text-2xl font-bold text-zinc-900">
            Kitchen Staff Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Signed in as <span className="font-medium text-zinc-900">{user.email}</span>. Live kitchen ticket management is restricted to canteen staff accounts.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => signInWithGoogle()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Switch Google Account</span>
            </button>
            <Link
              href="/table/table-1"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-50"
            >
              Go to Table 1 Ordering
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Kitchen Display System
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Real-time queue ·{' '}
            <span className="font-mono tabular-nums font-medium text-zinc-900">
              {ordersByStatus.PENDING.length} pending
            </span>{' '}
            ·{' '}
            <span className="font-mono tabular-nums font-medium text-zinc-900">
              {ordersByStatus.PREPARING.length} preparing
            </span>{' '}
            ·{' '}
            <span className="font-mono tabular-nums font-medium text-zinc-900">
              {ordersByStatus.READY.length} ready
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setResubscribeNonce((n) => n + 1)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-50"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Sync Board</span>
        </button>
      </div>

      {errorMsg && (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </p>
      )}

      {/* 3-Column Kanban Board */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = ordersByStatus[col.status] ?? [];
          return (
            <section
              key={col.status}
              aria-label={`${col.title} orders`}
              data-testid={`kitchen-column-${col.status}`}
              className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
                <div className="flex items-center gap-2">
                  {col.status === 'PENDING' ? (
                    <Clock className="h-4 w-4 text-orange-700" aria-hidden="true" />
                  ) : col.status === 'PREPARING' ? (
                    <Flame className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  )}
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-900">
                      {col.title}
                    </h2>
                    <p className="text-xs text-zinc-500">{col.subtitle}</p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-zinc-700">
                  {list.length}
                </span>
              </div>

              <div className="mt-4 space-y-4">
                {list.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-white/60 px-4 py-8 text-center">
                    <ChefHat className="mx-auto h-6 w-6 text-zinc-400" aria-hidden="true" />
                    <p className="mt-2 text-xs font-medium text-zinc-500">
                      No {col.title.toLowerCase()} tickets
                    </p>
                  </div>
                ) : (
                  list.map((order) => (
                    <article
                      key={order.id}
                      data-testid={`kds-ticket-${order.orderNumber}`}
                      className="rounded-xl border border-zinc-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-zinc-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-base font-bold text-zinc-900">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true" className="text-zinc-300">
                              ·
                            </span>
                            <span className="text-sm font-semibold text-orange-700">
                              Table {order.tableNumber}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-zinc-500">
                            {order.customerName ? `${order.customerName} · ` : ''}
                            {order.paymentStatus === 'PAID' ? 'Paid' : 'Unpaid'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {formatINR(order.totalAmount)}
                            </span>
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="font-mono text-xs font-semibold tabular-nums text-zinc-700">
                            {formatElapsedMinutes(order.createdAt, nowMs)}
                          </span>
                        </div>
                      </div>

                      {order.items.length > 0 ? (
                        <ul className="mt-3 space-y-2 text-sm">
                          {order.items.map((line) => (
                            <li key={line.id} className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <VegMark isVeg={line.isVeg} showLabel={false} />
                                <span className="font-medium text-zinc-900">
                                  <span className="font-mono font-bold text-orange-700">
                                    {line.quantity}x
                                  </span>{' '}
                                  {line.menuItemName}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm font-medium text-zinc-900">
                          {order.itemSummary}
                        </p>
                      )}

                      {order.specialNotes && (
                        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
                          <span className="font-semibold">Kitchen Note:</span> {order.specialNotes}
                        </div>
                      )}

                      <div className="mt-4 flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={updatingId === order.id}
                          onClick={() => handleAdvance(order.id, col.nextStatus)}
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${col.buttonClass}`}
                        >
                          {updatingId === order.id ? 'Updating...' : col.actionLabel}
                        </button>

                        {(col.status === 'PENDING' || col.status === 'PREPARING') && (
                          <button
                            type="button"
                            disabled={updatingId === order.id}
                            onClick={() => handleAdvance(order.id, 'CANCELLED')}
                            aria-label={`Cancel order ${order.orderNumber}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-500 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Recently Served Section */}
      <section className="mt-8 rounded-2xl border border-zinc-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils className="h-4 w-4 text-zinc-600" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Recently Served
            </h2>
          </div>
          <span className="font-mono text-xs tabular-nums text-zinc-500">
            {ordersByStatus.SERVED.length} completed
          </span>
        </div>

        {ordersByStatus.SERVED.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">No orders served yet today.</p>
        ) : (
          <div className="mt-3 divide-y divide-zinc-100">
            {ordersByStatus.SERVED.slice(0, 5).map((order) => (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-zinc-900">
                    {order.orderNumber}
                  </span>
                  <span className="text-zinc-400">·</span>
                  <span className="text-zinc-700">Table {order.tableNumber}</span>
                  <span className="text-zinc-400">·</span>
                  <span className="text-zinc-500">{order.itemSummary}</span>
                </div>
                <span className="font-mono font-semibold tabular-nums text-zinc-900">
                  {formatINR(order.totalAmount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
