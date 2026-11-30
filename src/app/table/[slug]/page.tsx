import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { TableOrderClient } from '@/components/TableOrderClient';
import { sortMenuItemsByCategory } from '@/lib/order-logic';

export const dynamic = 'force-dynamic';

export default async function TableOrderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const table = await prisma.table.findUnique({
    where: { qrSlug: slug },
  });

  if (!table || !table.isActive) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900">Table Not Found</h1>
        <p className="mt-2 text-sm text-zinc-600">
          The scanned QR table link ({slug}) is unavailable or inactive.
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

  if (!table) {
    notFound();
  }

  const [menuItems, tableOrders] = await Promise.all([
    prisma.menuItem.findMany({
      orderBy: [{ id: 'asc' }],
    }),
    prisma.order.findMany({
      where: { tableId: table.id },
      include: {
        table: true,
        items: {
          include: {
            menuItem: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const serializedOrders = tableOrders.map((o) => ({
    ...o,
    createdAt: o.createdAt.toISOString(),
  }));

  return (
    <TableOrderClient
      table={table}
      initialMenu={sortMenuItemsByCategory(menuItems)}
      initialOrders={serializedOrders}
    />
  );
}
