'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import {
  ExternalLink,
  LayoutGrid,
  LogIn,
  Plus,
  Printer,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import type { MenuItemDTO, OrderDTO, TableInfo } from '@/types/canteen';
import {
  BLUEPRINT_LIMITS,
  MENU_CATEGORIES,
  calculateTodayRevenue,
  formatINR,
  sortMenuItemsByCategory,
  validateMenuItemInput,
} from '@/lib/order-logic';
import {
  SEED_MENU_ITEMS,
  SEED_TABLES,
  addMenuItemInFirestore,
  subscribeAllOrders,
  subscribeMenuItems,
  subscribeTables,
  toggleMenuAvailabilityInFirestore,
} from '@/lib/firestore-canteen';
import { VegMark } from '@/components/VegMark';
import { useFirebaseAuth } from '@/components/FirebaseProvider';

export function AdminDashboardClient() {
  const { user, authReady, isAdmin, signingIn, authError, signInWithGoogle } =
    useFirebaseAuth();

  const [menu, setMenu] = useState<MenuItemDTO[]>(SEED_MENU_ITEMS);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [tables, setTables] = useState<TableInfo[]>(SEED_TABLES);
  const [origin, setOrigin] = useState<string>('');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non-veg'>('all');

  // Add dish form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<string>('Starters');
  const [prepTimeMins, setPrepTimeMins] = useState('10');
  const [isVeg, setIsVeg] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setOrders([]);
      return;
    }

    const unsubTables = subscribeTables(
      (nextTables) => {
        if (nextTables.length > 0) setTables(nextTables);
      },
      () => {}
    );

    const unsubMenu = subscribeMenuItems(
      (nextMenu) => {
        if (nextMenu.length > 0) setMenu(nextMenu);
      },
      () => {}
    );

    const unsubOrders = subscribeAllOrders(
      (nextOrders) => {
        setOrders(nextOrders);
      },
      () => {}
    );

    return () => {
      unsubTables();
      unsubMenu();
      unsubOrders();
    };
  }, [authReady, user, isAdmin]);

  const todayStats = useMemo(() => calculateTodayRevenue(orders), [orders]);
  const availableCount = useMemo(
    () => menu.filter((m) => m.isAvailable).length,
    [menu]
  );

  const visibleMenu = useMemo(() => {
    return menu.filter((item) => {
      if (dietFilter === 'veg') return item.isVeg;
      if (dietFilter === 'non-veg') return !item.isVeg;
      return true;
    });
  }, [menu, dietFilter]);

  const handleToggleStock = async (item: MenuItemDTO) => {
    setTogglingId(item.id);
    setStockError(null);
    const nextAvailability = !item.isAvailable;

    try {
      await toggleMenuAvailabilityInFirestore(item.id, nextAvailability);
      setMenu((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, isAvailable: nextAvailability } : m
        )
      );
    } catch {
      setStockError(`Failed to update ${item.name}. Please try again.`);
    } finally {
      setTogglingId(null);
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const parsedPrice = Number(price);
    const parsedPrep = Number.parseInt(prepTimeMins || '10', 10);
    const check = validateMenuItemInput({
      name,
      description,
      price: parsedPrice,
      category,
      prepTimeMins: parsedPrep,
      isVeg,
    });
    if (!check.ok) {
      setFormError(check.error);
      return;
    }

    setIsAdding(true);
    try {
      const createdItem = await addMenuItemInFirestore({
        existingItems: menu,
        name: check.data.name,
        description: check.data.description,
        price: check.data.price,
        category: check.data.category,
        prepTimeMins: check.data.prepTimeMins,
        isVeg: check.data.isVeg,
      });

      setMenu((prev) => {
        if (prev.some((m) => m.id === createdItem.id)) return prev;
        return sortMenuItemsByCategory([...prev, createdItem]);
      });
      setName('');
      setDescription('');
      setPrice('');
      setPrepTimeMins('10');
      setFormSuccess(`Added "${createdItem.name}" to ${createdItem.category}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to add dish.';
      setFormError(msg.startsWith('{') ? 'Could not save dish. Please try again.' : msg);
    } finally {
      setIsAdding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600">
          Loading Manager &amp; QR Hub...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <LayoutGrid className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-display mt-4 text-2xl font-bold text-zinc-900">
            Manager &amp; QR Hub
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Sign in with your canteen manager Google account to manage menu stock, add dishes, view daily revenue, and print table QR cards.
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
            Manager Access Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">
            Signed in as <span className="font-medium text-zinc-900">{user.email}</span>. Stock management and sales KPIs are restricted to authorized canteen managers.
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
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            Manager &amp; QR Hub
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Daily sales overview, instant dish availability controls, and printable table QR codes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-50"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print QR Cards</span>
        </button>
      </div>

      {/* KPI Summary Row */}
      <section aria-label="Today performance metrics" className="no-print mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Today&apos;s Revenue</p>
          <p
            data-testid="today-revenue"
            className="font-mono mt-2 text-3xl font-bold tabular-nums text-zinc-900"
          >
            {formatINR(todayStats.revenue)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Excluding cancelled tickets</p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Total Orders Today</p>
          <p
            data-testid="today-orders-count"
            className="font-mono mt-2 text-3xl font-bold tabular-nums text-zinc-900"
          >
            {todayStats.count}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Across {tables.length} active dining tables
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="text-xs font-medium text-zinc-500">Menu Availability</p>
          <p className="font-mono mt-2 text-3xl font-bold tabular-nums text-zinc-900">
            {availableCount} / {menu.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Dishes currently in stock</p>
        </div>
      </section>

      {/* Menu Manager + Add Dish */}
      <section className="no-print mt-8 grid gap-8 lg:grid-cols-12" aria-labelledby="menu-manager-heading">
        {/* Add Dish Form */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6">
            <h2 id="menu-manager-heading" className="font-display text-lg font-bold text-zinc-900">
              Add New Dish
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Publishes immediately to all table QR menus.
            </p>

            <form noValidate onSubmit={handleAddDish} className="mt-5 space-y-4">
              <div>
                <label htmlFor="dish-name" className="block text-xs font-medium text-zinc-700">
                  Dish Name *
                </label>
                <input
                  id="dish-name"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aloo Paratha & Curd"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-200 px-3.5 text-sm text-zinc-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                />
              </div>

              <div>
                <label htmlFor="dish-desc" className="block text-xs font-medium text-zinc-700">
                  Description (Optional)
                </label>
                <textarea
                  id="dish-desc"
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Served with white butter and mango pickle"
                  className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dish-price" className="block text-xs font-medium text-zinc-700">
                    Price (₹) *
                  </label>
                  <input
                    id="dish-price"
                    type="number"
                    min="1"
                    max={BLUEPRINT_LIMITS.MAX_PRICE}
                    step="1"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="150"
                    className="font-mono mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-200 px-3.5 text-sm text-zinc-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                  />
                </div>
                <div>
                  <label htmlFor="dish-prep" className="block text-xs font-medium text-zinc-700">
                    Prep Time (min)
                  </label>
                  <input
                    id="dish-prep"
                    type="number"
                    min="1"
                    max={BLUEPRINT_LIMITS.MAX_PREP_MINS}
                    value={prepTimeMins}
                    onChange={(e) => setPrepTimeMins(e.target.value)}
                    className="font-mono mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-200 px-3.5 text-sm text-zinc-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dish-category" className="block text-xs font-medium text-zinc-700">
                    Category
                  </label>
                  <select
                    id="dish-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                  >
                    {MENU_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-medium text-zinc-700">Dietary</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1">
                    <button
                      type="button"
                      aria-pressed={isVeg}
                      onClick={() => setIsVeg(true)}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                        isVeg
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-zinc-700 hover:bg-white/70'
                      }`}
                    >
                      Veg
                    </button>
                    <button
                      type="button"
                      aria-pressed={!isVeg}
                      onClick={() => setIsVeg(false)}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                        !isVeg
                          ? 'bg-red-700 text-white shadow-xs'
                          : 'text-zinc-700 hover:bg-white/70'
                      }`}
                    >
                      Non-Veg
                    </button>
                  </div>
                </div>
              </div>

              {formError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                  {formError}
                </p>
              )}
              {formSuccess && (
                <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {formSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={isAdding}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{isAdding ? 'Adding Dish...' : 'Add Dish to Menu'}</span>
              </button>
            </form>
          </div>
        </div>

        {/* Menu Items Inventory Table */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-lg font-bold text-zinc-900">
                  Menu Stock Control
                </h2>
                <span className="font-mono text-xs tabular-nums text-zinc-500">
                  {visibleMenu.length} items
                </span>
              </div>

              <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1" role="group" aria-label="Filter menu inventory by dietary type">
                <button
                  type="button"
                  aria-pressed={dietFilter === 'all'}
                  onClick={() => setDietFilter('all')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    dietFilter === 'all' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  aria-pressed={dietFilter === 'veg'}
                  onClick={() => setDietFilter('veg')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    dietFilter === 'veg' ? 'bg-emerald-700 text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Veg
                </button>
                <button
                  type="button"
                  aria-pressed={dietFilter === 'non-veg'}
                  onClick={() => setDietFilter('non-veg')}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    dietFilter === 'non-veg' ? 'bg-red-700 text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Non-Veg
                </button>
              </div>
            </div>

            {stockError && (
              <p role="alert" className="border-b border-red-200 bg-red-50 px-6 py-3 text-xs font-medium text-red-800">
                {stockError}
              </p>
            )}

            <div className="divide-y divide-zinc-100">
              {visibleMenu.map((item) => (
                <div
                  key={item.id}
                  data-testid={`admin-menu-row-${item.id}`}
                  className={`flex flex-wrap items-center justify-between gap-4 px-6 py-3.5 hover:bg-zinc-50/60 ${
                    item.isAvailable ? '' : 'bg-red-50/30'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <VegMark isVeg={item.isVeg} showLabel={false} />
                      <span
                        className={`font-semibold text-sm ${
                          item.isAvailable ? 'text-zinc-900' : 'text-zinc-500 line-through'
                        }`}
                      >
                        {item.name}
                      </span>
                      <span className="text-xs text-zinc-500">
                        · {item.category} · {item.prepTimeMins} min
                      </span>
                      {!item.isAvailable && (
                        <span className="text-xs font-semibold text-red-700">
                          · Sold Out
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono text-sm font-semibold tabular-nums text-zinc-900">
                      {formatINR(item.price)}
                    </span>

                    <button
                      type="button"
                      disabled={togglingId === item.id}
                      onClick={() => handleToggleStock(item)}
                      aria-label={
                        item.isAvailable
                          ? `Mark ${item.name} as Sold Out`
                          : `Mark ${item.name} as In Stock`
                      }
                      className={`inline-flex min-h-[40px] min-w-[136px] items-center justify-center rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        item.isAvailable
                          ? 'border-zinc-200 bg-white text-zinc-800 hover:border-red-300 hover:bg-red-50 hover:text-red-800'
                          : 'border-red-300 bg-red-50 text-red-800 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800'
                      }`}
                    >
                      {togglingId === item.id
                        ? 'Saving...'
                        : item.isAvailable
                        ? 'Mark Sold Out'
                        : 'Sold Out (Restock)'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Printable Table QR Code Cards */}
      <section id="qr-hub" className="mt-10" aria-labelledby="qr-hub-heading">
        <div className="no-print flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-orange-700" aria-hidden="true" />
            <div>
              <h2 id="qr-hub-heading" className="font-display text-xl font-bold text-zinc-900">
                Printable Table QR Cards
              </h2>
              <p className="text-sm text-zinc-600">
                Scan any card to open that table&apos;s live ordering page.
              </p>
            </div>
          </div>
        </div>

        <div className="print-qr-grid mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => {
            const relativePath = `/table/${table.qrSlug}`;
            const qrValue = origin ? `${origin}${relativePath}` : relativePath;

            return (
              <article
                key={table.id}
                data-testid={`qr-card-${table.qrSlug}`}
                className="print-qr-card flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-6 text-center"
              >
                <p className="text-xs font-semibold tracking-wide text-orange-700">
                  Tadka &amp; Table
                </p>
                <h3 className="font-display mt-1 text-xl font-bold text-zinc-900">
                  Table {table.tableNumber}
                </h3>

                <div className="mt-4 rounded-xl border border-zinc-100 bg-white p-3">
                  <QRCodeSVG
                    value={qrValue}
                    size={156}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#18181B"
                  />
                </div>

                <p className="mt-3 text-xs text-zinc-600">
                  Scan to browse menu &amp; order
                </p>
                <p className="font-mono mt-0.5 text-[11px] text-zinc-400">
                  {relativePath}
                </p>

                <Link
                  href={relativePath}
                  className="no-print mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-[#FAF9F6] px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:border-orange-600 hover:text-orange-700"
                >
                  <span>Open Table {table.tableNumber}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
