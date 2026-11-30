'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  LogIn,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Utensils,
  X,
} from 'lucide-react';
import type { MenuItemDTO, OrderDTO, OrderItemDTO, TableInfo } from '@/types/canteen';
import {
  BLUEPRINT_LIMITS,
  MENU_CATEGORIES,
  buildUpiPaymentUri,
  formatINR,
  getCategoryImage,
} from '@/lib/order-logic';
import {
  SEED_MENU_ITEMS,
  SEED_TABLES,
  fetchOrderItems,
  markOrderPaidInFirestore,
  placeOrderInFirestore,
  subscribeAllOrders,
  subscribeCustomerOrders,
  subscribeMenuItems,
  subscribeTables,
} from '@/lib/firestore-canteen';
import { VegMark } from '@/components/VegMark';
import { useFirebaseAuth } from '@/components/FirebaseProvider';

interface TableOrderClientProps {
  tableSlug: string;
}

const PROGRESS_STEPS = [
  { key: 'PENDING', label: 'Order Placed' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready' },
  { key: 'SERVED', label: 'Served' },
] as const;

const MERCHANT_UPI_ID = 'tadkaandtable@okicici';

export function TableOrderClient({ tableSlug }: TableOrderClientProps) {
  const { user, authReady, isAdmin, signingIn, authError, signInWithGoogle } =
    useFirebaseAuth();

  const fallbackTable = useMemo(
    () => SEED_TABLES.find((t) => t.qrSlug === tableSlug) ?? null,
    [tableSlug]
  );

  const [table, setTable] = useState<TableInfo | null>(fallbackTable);
  const [tableResolved, setTableResolved] = useState<boolean>(
    Boolean(fallbackTable)
  );
  const [menu, setMenu] = useState<MenuItemDTO[]>(SEED_MENU_ITEMS);
  const [hasLiveCatalog, setHasLiveCatalog] = useState<boolean>(false);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [itemsByOrderId, setItemsByOrderId] = useState<
    Record<string, OrderItemDTO[]>
  >({});

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non-veg'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>('');
  const [specialNotes, setSpecialNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
  const [paymentModalOrder, setPaymentModalOrder] = useState<OrderDTO | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);

  const fetchedItemsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`tadka-cart-${tableSlug}`);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, number>;
        if (parsed && typeof parsed === 'object') {
          const clean: Record<string, number> = {};
          for (const [k, v] of Object.entries(parsed)) {
            const qty = Number(v);
            if (
              typeof k === 'string' &&
              k.length > 0 &&
              Number.isInteger(qty) &&
              qty > 0
            ) {
              clean[k] = Math.min(BLUEPRINT_LIMITS.MAX_ITEM_QUANTITY, qty);
            }
          }
          if (Object.keys(clean).length > 0) {
            setCart(clean);
          }
        }
      }
    } catch {
      // Ignore storage errors in restricted iframes
    }
  }, [tableSlug]);

  useEffect(() => {
    try {
      if (Object.keys(cart).length === 0) {
        sessionStorage.removeItem(`tadka-cart-${tableSlug}`);
      } else {
        sessionStorage.setItem(`tadka-cart-${tableSlug}`, JSON.stringify(cart));
      }
    } catch {
      // Ignore storage errors in restricted iframes
    }
  }, [cart, tableSlug]);

  useEffect(() => {
    if (!authReady || !user) {
      setTable(fallbackTable);
      setTableResolved(true);
      setMenu(SEED_MENU_ITEMS);
      setHasLiveCatalog(false);
      setOrders([]);
      return;
    }

    if (user.displayName && !customerName) {
      setCustomerName(user.displayName.split(' ')[0] ?? '');
    }

    const unsubTables = subscribeTables(
      (nextTables) => {
        if (nextTables.length > 0) {
          const matched = nextTables.find((t) => t.qrSlug === tableSlug) ?? null;
          setTable(matched);
          setTableResolved(true);
        }
      },
      () => {
        setTable(fallbackTable);
        setTableResolved(true);
      }
    );

    const unsubMenu = subscribeMenuItems(
      (nextMenu) => {
        if (nextMenu.length > 0) {
          setMenu(nextMenu);
          setHasLiveCatalog(true);
        } else {
          setMenu(SEED_MENU_ITEMS);
          setHasLiveCatalog(false);
        }
      },
      () => {
        setMenu(SEED_MENU_ITEMS);
      }
    );

    let unsubOrders: () => void;
    if (isAdmin) {
      unsubOrders = subscribeAllOrders(
        (allOrders) => {
          setOrders(allOrders.filter((o) => o.tableSlug === tableSlug));
        },
        () => {}
      );
    } else if (user.emailVerified) {
      unsubOrders = subscribeCustomerOrders(
        user.uid,
        tableSlug,
        (nextOrders) => {
          setOrders(nextOrders);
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
  }, [authReady, user, isAdmin, tableSlug, fallbackTable, customerName]);

  useEffect(() => {
    if (!user || !user.emailVerified || orders.length === 0) return;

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
  }, [orders, user]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (dietFilter === 'veg' && !item.isVeg) return false;
      if (dietFilter === 'non-veg' && item.isVeg) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [menu, selectedCategory, dietFilter, searchQuery]);

  const cartLines = useMemo(() => {
    const menuById = new Map(menu.map((m) => [m.id, m]));
    return Object.entries(cart)
      .map(([idStr, qty]) => {
        const item = menuById.get(idStr);
        if (!item || qty <= 0) return null;
        return { item, quantity: qty, lineTotal: item.price * qty };
      })
      .filter(
        (x): x is { item: MenuItemDTO; quantity: number; lineTotal: number } =>
          x !== null
      );
  }, [cart, menu]);

  const cartCount = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.quantity, 0),
    [cartLines]
  );
  const cartTotal = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.lineTotal, 0),
    [cartLines]
  );

  const trackedOrder = useMemo(() => {
    if (orders.length === 0) return null;
    const active = orders.find(
      (o) => o.status !== 'SERVED' && o.status !== 'CANCELLED'
    );
    const chosen = active ?? orders[0];
    const cachedItems = itemsByOrderId[chosen.id] ?? chosen.items;
    return { ...chosen, items: cachedItems };
  }, [orders, itemsByOrderId]);

  const updateCartQty = (menuItemId: string, delta: number) => {
    setErrorMessage(null);
    setCart((prev) => {
      const nextQty = (prev[menuItemId] ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[menuItemId];
        return copy;
      }
      return {
        ...prev,
        [menuItemId]: Math.min(BLUEPRINT_LIMITS.MAX_ITEM_QUANTITY, nextQty),
      };
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartLines.length === 0 || isSubmitting || !table) return;
    setErrorMessage(null);
    setOrderNotice(null);

    if (!user) {
      const signedInUser = await signInWithGoogle();
      if (!signedInUser) return;
      setErrorMessage('Signed in! Please click Place Order again once the live menu syncs.');
      return;
    }

    if (!hasLiveCatalog) {
      setErrorMessage(
        'The live canteen catalog is not initialized yet. Ask a canteen manager to sign in on /admin once.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const newOrder = await placeOrderInFirestore({
        user,
        table,
        customerName: customerName.trim() || null,
        specialNotes: specialNotes.trim() || null,
        cartLines: cartLines.map((l) => ({ item: l.item, quantity: l.quantity })),
        existingOrderNumbers: orders.map((o) => o.orderNumber),
      });

      fetchedItemsRef.current.add(newOrder.id);
      setItemsByOrderId((prev) => ({ ...prev, [newOrder.id]: newOrder.items }));
      setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newOrder.id)]);
      setCart({});
      try {
        sessionStorage.removeItem(`tadka-cart-${table.qrSlug}`);
      } catch {
        // Ignore storage errors
      }
      setSpecialNotes('');
      setIsCartOpen(false);
      setOrderNotice(`Order ${newOrder.orderNumber} sent to the kitchen!`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Could not place your order.';
      setErrorMessage(
        raw.startsWith('{')
          ? 'Could not submit your order because one or more items or table settings changed. Refresh and try again.'
          : raw
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkPaid = async (orderId: string) => {
    setMarkingPaidId(orderId);
    setPaymentError(null);

    try {
      await markOrderPaidInFirestore(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: 'PAID' } : o))
      );
      setPaymentModalOrder(null);
    } catch {
      setPaymentError('Could not update payment status. Please try again.');
    } finally {
      setMarkingPaidId(null);
    }
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  };

  const getStepIndex = (status: string) => {
    const idx = PROGRESS_STEPS.findIndex((s) => s.key === status);
    return idx === -1 ? 0 : idx;
  };

  const modalUpiUri = paymentModalOrder
    ? buildUpiPaymentUri({
        orderNumber: paymentModalOrder.orderNumber,
        amount: paymentModalOrder.totalAmount,
        payeeVpa: MERCHANT_UPI_ID,
      })
    : '';

  if (tableResolved && (!table || !table.isActive)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900">
          Table Not Found
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          The scanned QR table link ({tableSlug}) is unavailable or inactive.
        </p>
        <Link
          href="/table/table-1"
          className="mt-6 inline-flex min-h-[44px] items-center rounded-xl bg-orange-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-800"
        >
          Go to Table 1
        </Link>
      </main>
    );
  }

  const displayTable = table ?? {
    id: tableSlug,
    tableNumber: Number.parseInt(tableSlug.replace('table-', ''), 10) || 1,
    qrSlug: tableSlug,
    isActive: true,
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-24 text-zinc-900">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-zinc-200 bg-[#FAF9F6]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              aria-label="Back to overview"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-display truncate text-sm font-bold text-zinc-900 sm:text-lg">
                Table {displayTable.tableNumber} Menu
              </h1>
            </div>
          </div>

          <nav className="hidden sm:flex items-center gap-5 text-sm font-medium text-zinc-600">
            <Link href="/kitchen" className="hover:text-zinc-900 whitespace-nowrap">
              Kitchen KDS
            </Link>
            <Link href="/admin" className="hover:text-zinc-900 whitespace-nowrap">
              Admin
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {authReady && !user && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => signInWithGoogle()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5 text-orange-700" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Open cart with ${cartCount} items`}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Cart</span>
              <span className="font-mono tabular-nums">({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {authReady && !user && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-200 bg-orange-50/80 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900">
                Sign in with Google to order at Table {displayTable.tableNumber}
              </p>
              <p className="mt-0.5 text-xs text-zinc-600">
                Your session links your table order, UPI confirmation, and live kitchen updates.
              </p>
              {authError && (
                <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                  {authError}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => signInWithGoogle()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-orange-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-800 disabled:opacity-50 whitespace-nowrap"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          </div>
        )}

        {orderNotice && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{orderNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setOrderNotice(null)}
              aria-label="Dismiss order notice"
              className="rounded-lg p-1 text-emerald-800 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Live Order Status Tracker */}
        {trackedOrder && (
          <section
            aria-label="Live order tracker"
            data-testid="live-order-tracker"
            className="mb-8 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="font-mono font-semibold text-zinc-900">
                    {trackedOrder.orderNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Table {displayTable.tableNumber}</span>
                  {trackedOrder.customerName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{trackedOrder.customerName}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      trackedOrder.paymentStatus === 'PAID'
                        ? 'font-semibold text-emerald-700'
                        : 'font-semibold text-amber-700'
                    }
                  >
                    {trackedOrder.paymentStatus === 'PAID' ? 'Paid' : 'Payment Pending'}
                  </span>
                </div>
                <h2 className="font-display mt-1 text-xl font-bold text-zinc-900">
                  {trackedOrder.status === 'CANCELLED'
                    ? 'Order Cancelled'
                    : trackedOrder.status === 'SERVED'
                    ? 'Served at Your Table'
                    : trackedOrder.status === 'READY'
                    ? 'Ready — Coming to Your Table'
                    : trackedOrder.status === 'PREPARING'
                    ? 'Chef is Preparing Your Order'
                    : 'Order Received by Kitchen'}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-xs text-zinc-500">Order Total</p>
                <p className="font-mono text-xl font-bold tabular-nums text-zinc-900">
                  {formatINR(trackedOrder.totalAmount)}
                </p>
              </div>
            </div>

            {/* 4-Step Progress Bar */}
            {trackedOrder.status !== 'CANCELLED' && (
              <div className="mt-5">
                <div className="grid grid-cols-4 gap-2">
                  {PROGRESS_STEPS.map((step, index) => {
                    const currentIdx = getStepIndex(trackedOrder.status);
                    const reached = index <= currentIdx;
                    return (
                      <div key={step.key} className="flex flex-col">
                        <div
                          className={`h-2 rounded-full transition-colors ${
                            reached ? 'bg-orange-700' : 'bg-zinc-200'
                          }`}
                        />
                        <span
                          className={`mt-2 text-xs font-medium ${
                            reached ? 'text-zinc-900' : 'text-zinc-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Itemized Summary + Notes + UPI Payment */}
            <div className="mt-5 grid gap-4 border-t border-zinc-100 pt-4 sm:grid-cols-2 sm:items-end">
              <div className="space-y-1.5 text-sm">
                {trackedOrder.items.length > 0 ? (
                  trackedOrder.items.map((line) => (
                    <div key={line.id} className="flex items-center justify-between gap-4">
                      <span className="text-zinc-700">
                        <span className="font-mono font-medium text-zinc-900">
                          {line.quantity}x
                        </span>{' '}
                        {line.menuItemName}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-600">
                        {formatINR(line.priceAtOrder * line.quantity)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-zinc-700">{trackedOrder.itemSummary}</p>
                )}
                {trackedOrder.specialNotes && (
                  <p className="pt-1 text-xs text-zinc-500">
                    Note: {trackedOrder.specialNotes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-start gap-2.5 sm:justify-end">
                {trackedOrder.paymentStatus !== 'PAID' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentError(null);
                        setPaymentModalOrder(trackedOrder);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-800 whitespace-nowrap"
                    >
                      <Smartphone className="h-4 w-4" aria-hidden="true" />
                      <span>Pay via UPI · {formatINR(trackedOrder.totalAmount)}</span>
                    </button>
                    <button
                      type="button"
                      disabled={markingPaidId === trackedOrder.id}
                      onClick={() => handleMarkPaid(trackedOrder.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      <span>{markingPaidId === trackedOrder.id ? 'Updating...' : 'Confirm Paid'}</span>
                    </button>
                  </>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>UPI Payment Confirmed</span>
                  </div>
                )}
              </div>
            </div>

            {paymentError && !paymentModalOrder && (
              <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {paymentError}
              </p>
            )}
          </section>
        )}

        {/* Filter & Search Bar */}
        <section aria-label="Menu filters" className="mb-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <label htmlFor="menu-search" className="sr-only">
                Search dishes
              </label>
              <input
                id="menu-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search samosa, paneer, chai..."
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
              />
            </div>

            {/* Clear 3-way Dietary Filter: All / Veg / Non-Veg */}
            <div
              role="group"
              aria-label="Dietary filter"
              className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1 shrink-0"
            >
              <button
                type="button"
                aria-pressed={dietFilter === 'all'}
                onClick={() => setDietFilter('all')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dietFilter === 'all'
                    ? 'bg-zinc-900 text-white shadow-xs'
                    : 'text-zinc-700 hover:bg-white/70'
                }`}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={dietFilter === 'veg'}
                onClick={() => setDietFilter((d) => (d === 'veg' ? 'all' : 'veg'))}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dietFilter === 'veg'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-zinc-700 hover:bg-white/70'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 ring-1 ring-emerald-700" aria-hidden="true" />
                <span>Veg</span>
              </button>
              <button
                type="button"
                aria-pressed={dietFilter === 'non-veg'}
                onClick={() => setDietFilter((d) => (d === 'non-veg' ? 'all' : 'non-veg'))}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dietFilter === 'non-veg'
                    ? 'bg-red-700 text-white shadow-xs'
                    : 'text-zinc-700 hover:bg-white/70'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-red-400 ring-1 ring-red-700" aria-hidden="true" />
                <span>Non-Veg</span>
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Menu categories"
            className="grid grid-cols-5 gap-1 rounded-xl bg-zinc-100 p-1"
          >
            {['All', ...MENU_CATEGORIES].map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[40px] rounded-lg px-1 py-2 text-center text-[11px] font-medium transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                    active
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </section>

        {/* Menu Grid */}
        {filteredMenu.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center">
            <Utensils className="mx-auto h-8 w-8 text-zinc-400" aria-hidden="true" />
            <h2 className="font-display mt-3 text-lg font-semibold text-zinc-900">
              No dishes match your filters
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Try clearing your search or switching back to all dishes.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setDietFilter('all');
                setSearchQuery('');
              }}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMenu.map((item) => {
              const qty = cart[item.id] ?? 0;
              return (
                <article
                  key={item.id}
                  data-testid={`menu-card-${item.id}`}
                  className={`flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-transform duration-150 ${
                    item.isAvailable ? 'hover:-translate-y-0.5' : 'opacity-70'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
                    <img
                      src={getCategoryImage(item.category)}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover ${
                        item.isAvailable ? '' : 'grayscale'
                      }`}
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                        <VegMark isVeg={item.isVeg} />
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {item.category} · {item.prepTimeMins} min
                          </span>
                        </span>
                      </div>

                      <h2 className="font-display mt-2.5 text-lg font-semibold text-zinc-900">
                        {item.name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-600">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-zinc-100 pt-4">
                      <span className="font-mono text-lg font-bold tabular-nums text-zinc-900">
                        {formatINR(item.price)}
                      </span>

                      {!item.isAvailable ? (
                        <span className="inline-flex min-h-[44px] items-center rounded-xl border border-zinc-200 bg-zinc-100 px-4 text-xs font-semibold text-zinc-500 whitespace-nowrap">
                          Sold Out
                        </span>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          aria-label={`Add ${item.name} to cart`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-800 whitespace-nowrap"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>Add</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center rounded-xl border border-orange-700 bg-orange-50">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, -1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-orange-800 hover:bg-orange-100 rounded-l-xl"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span className="font-mono min-w-[28px] text-center text-sm font-bold tabular-nums text-orange-900">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.id, 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-orange-800 hover:bg-orange-100 rounded-r-xl"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Bottom Sticky Cart Trigger Bar */}
      {cartCount > 0 && !isCartOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-zinc-200 bg-white/95 px-4 py-2 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="text-sm">
              <span className="font-mono font-bold tabular-nums text-zinc-900">
                {cartCount} {cartCount === 1 ? 'item' : 'items'}
              </span>
              <span className="mx-2 text-zinc-400">·</span>
              <span className="font-mono font-bold tabular-nums text-zinc-900">
                {formatINR(cartTotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-orange-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-800 whitespace-nowrap"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>View Cart &amp; Order</span>
            </button>
          </div>
        </div>
      )}

      {/* Slide-Up Cart Drawer */}
      {isCartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
            <div className="mx-auto my-2.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />

            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div>
                <h2 id="cart-drawer-title" className="font-display text-lg font-bold text-zinc-900">
                  Your Table {displayTable.tableNumber} Order
                </h2>
                <p className="text-xs text-zinc-500">
                  Sent directly to the kitchen upon confirmation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Close cart drawer"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form noValidate onSubmit={handlePlaceOrder} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {cartLines.length === 0 ? (
                  <p className="py-8 text-center text-sm text-zinc-500">
                    Your cart is empty. Add dishes from the menu to place an order.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100">
                    {cartLines.map(({ item, quantity, lineTotal }) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <VegMark isVeg={item.isVeg} showLabel={false} />
                            <span className="truncate text-sm font-semibold text-zinc-900">
                              {item.name}
                            </span>
                          </div>
                          <p className="font-mono mt-0.5 text-xs tabular-nums text-zinc-500">
                            {formatINR(item.price)} each
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, -1)}
                              aria-label={`Remove one ${item.name}`}
                              className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center text-zinc-700 hover:bg-zinc-100"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="font-mono min-w-[24px] text-center text-xs font-semibold tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, 1)}
                              aria-label={`Add one more ${item.name}`}
                              className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center text-zinc-700 hover:bg-zinc-100"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="font-mono w-16 text-right text-sm font-semibold tabular-nums text-zinc-900">
                            {formatINR(lineTotal)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {cartLines.length > 0 && (
                  <div className="space-y-4 border-t border-zinc-200 pt-4">
                    <div>
                      <label
                        htmlFor="customer-name"
                        className="block text-xs font-medium text-zinc-700"
                      >
                        Your Name (Optional)
                      </label>
                      <input
                        id="customer-name"
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.CUSTOMER_NAME_MAX}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Rohan"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-200 px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="special-notes"
                        className="block text-xs font-medium text-zinc-700"
                      >
                        Special Cooking Notes (Optional)
                      </label>
                      <textarea
                        id="special-notes"
                        rows={2}
                        maxLength={BLUEPRINT_LIMITS.SPECIAL_NOTES_MAX}
                        value={specialNotes}
                        onChange={(e) => setSpecialNotes(e.target.value)}
                        placeholder="e.g. Less spicy, extra mint chutney, no ice"
                        className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                    </div>
                  </div>
                )}

                {errorMessage && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {errorMessage}
                  </p>
                )}
              </div>

              <div className="border-t border-zinc-200 bg-[#FAF9F6] px-5 py-4">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="text-zinc-600">Total Payable</span>
                  <span className="font-mono text-lg font-bold tabular-nums text-zinc-900">
                    {formatINR(cartTotal)}
                  </span>
                </div>
                {user ? (
                  <button
                    type="submit"
                    disabled={cartLines.length === 0 || isSubmitting}
                    className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-orange-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting
                      ? 'Sending Order to Kitchen...'
                      : `Place Order · ${formatINR(cartTotal)}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => signInWithGoogle()}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-orange-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-800 disabled:opacity-50"
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {signingIn
                        ? 'Signing in...'
                        : `Sign in with Google to Order · ${formatINR(cartTotal)}`}
                    </span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Scannable UPI Payment Modal */}
      {paymentModalOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upi-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-orange-700">
                  {paymentModalOrder.orderNumber} · Table {displayTable.tableNumber}
                </p>
                <h2 id="upi-modal-title" className="font-display mt-0.5 text-xl font-bold text-zinc-900">
                  Pay {formatINR(paymentModalOrder.totalAmount)} via UPI
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                aria-label="Close UPI payment modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center text-center">
              <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                <QRCodeSVG
                  value={modalUpiUri}
                  size={180}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#18181B"
                />
              </div>
              <p className="mt-3 text-xs text-zinc-600">
                Scan with GPay, PhonePe, Paytm, or any UPI app
              </p>

              <div className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-[#FAF9F6] px-3.5 py-2.5">
                <span className="font-mono text-xs font-medium text-zinc-800">
                  {MERCHANT_UPI_ID}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {paymentError && (
              <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {paymentError}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={markingPaidId === paymentModalOrder.id}
                onClick={() => handleMarkPaid(paymentModalOrder.id)}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {markingPaidId === paymentModalOrder.id
                    ? 'Confirming Payment...'
                    : `Confirm Payment Completed · ${formatINR(paymentModalOrder.totalAmount)}`}
                </span>
              </button>

              <a
                href={modalUpiUri}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Mobile UPI App</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
