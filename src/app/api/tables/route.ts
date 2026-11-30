import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const tables = await prisma.table.findMany({
      orderBy: { tableNumber: 'asc' },
      include: {
        orders: {
          where: {
            status: { in: ['PENDING', 'PREPARING', 'READY'] },
          },
          select: {
            id: true,
            orderNumber: true,
            status: true,
          },
        },
      },
    });

    const formatted = tables.map((table) => ({
      id: table.id,
      tableNumber: table.tableNumber,
      qrSlug: table.qrSlug,
      isActive: table.isActive,
      activeOrderCount: table.orders.length,
    }));

    return NextResponse.json({ tables: formatted });
  } catch (error) {
    console.error('GET /api/tables error:', error);
    return NextResponse.json({ error: 'Failed to load tables' }, { status: 500 });
  }
}
