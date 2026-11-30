import { prisma } from '@/lib/prisma';
import { TopNav } from '@/components/TopNav';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { sortMenuItemsByCategory } from '@/lib/order-logic';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const [menuItems, tables, orders] = await Promise.all([
    prisma.menuItem.findMany({
      orderBy: [{ id: 'asc' }],
    }),
    prisma.table.findMany({
      orderBy: { tableNumber: 'asc' },
    }),
    prisma.order.findMany({
      include: {
        table: true,
        items: { include: { menuItem: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const serializedOrders = orders.map((o) => ({
    ...o,
    createdAt: o.createdAt.toISOString(),
  }));

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900">
      <TopNav activePath="/admin" />
      <main>
        <AdminDashboardClient
          initialMenu={sortMenuItemsByCategory(menuItems)}
          initialTables={tables}
          initialOrders={serializedOrders}
        />
      </main>
    </div>
  );
}
