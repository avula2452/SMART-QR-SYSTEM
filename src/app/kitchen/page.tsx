import { prisma } from '@/lib/prisma';
import { TopNav } from '@/components/TopNav';
import { KitchenBoardClient } from '@/components/KitchenBoardClient';

export const dynamic = 'force-dynamic';

export default async function KitchenPage() {
  const orders = await prisma.order.findMany({
    include: {
      table: true,
      items: {
        include: {
          menuItem: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const serialized = orders.map((o) => ({
    ...o,
    createdAt: o.createdAt.toISOString(),
  }));

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900">
      <TopNav activePath="/kitchen" />
      <main>
        <KitchenBoardClient initialOrders={serialized} initialNowMs={Date.now()} />
      </main>
    </div>
  );
}
