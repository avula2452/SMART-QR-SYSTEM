import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  calculateOrderTotal,
  generateNextOrderNumber,
  isValidOrderStatus,
} from '@/lib/order-logic';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get('status');
    const tableSlug = searchParams.get('tableSlug');

    const where: {
      status?: string | { in: string[] };
      table?: { qrSlug: string };
    } = {};

    if (statusParam) {
      const statuses = statusParam
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => isValidOrderStatus(s));

      if (statuses.length === 1) {
        where.status = statuses[0];
      } else if (statuses.length > 1) {
        where.status = { in: statuses };
      }
    }

    if (tableSlug) {
      where.table = { qrSlug: tableSlug.trim() };
    }

    const orders = await prisma.order.findMany({
      where,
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

    return NextResponse.json({ orders });
  } catch (error) {
    console.error('GET /api/orders error:', error);
    return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const tableSlug = typeof body.tableSlug === 'string' ? body.tableSlug.trim() : '';
    const tableIdParam = body.tableId !== undefined ? Number(body.tableId) : null;
    const customerName =
      typeof body.customerName === 'string' && body.customerName.trim().length > 0
        ? body.customerName.trim().slice(0, 80)
        : null;
    const specialNotes =
      typeof body.specialNotes === 'string' && body.specialNotes.trim().length > 0
        ? body.specialNotes.trim().slice(0, 300)
        : null;

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Order must contain at least one item' }, { status: 400 });
    }

    // Consolidate duplicate menuItemId entries and validate quantities
    const qtyByMenuId = new Map<number, number>();
    for (const rawItem of body.items) {
      const menuItemId = Number(rawItem?.menuItemId);
      const quantity = Number(rawItem?.quantity);
      if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
        return NextResponse.json({ error: 'Invalid menuItemId in order' }, { status: 400 });
      }
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
        return NextResponse.json({ error: 'Item quantity must be between 1 and 50' }, { status: 400 });
      }
      qtyByMenuId.set(menuItemId, (qtyByMenuId.get(menuItemId) ?? 0) + quantity);
    }

    const table = tableSlug
      ? await prisma.table.findUnique({ where: { qrSlug: tableSlug } })
      : tableIdParam && Number.isInteger(tableIdParam)
      ? await prisma.table.findUnique({ where: { id: tableIdParam } })
      : null;

    if (!table || !table.isActive) {
      return NextResponse.json({ error: 'Selected table was not found or is inactive' }, { status: 404 });
    }

    const menuIds = Array.from(qtyByMenuId.keys());
    const dbMenuItems = await prisma.menuItem.findMany({
      where: { id: { in: menuIds } },
    });

    if (dbMenuItems.length !== menuIds.length) {
      return NextResponse.json({ error: 'One or more menu items no longer exist' }, { status: 400 });
    }

    const unavailable = dbMenuItems.filter((m) => !m.isAvailable);
    if (unavailable.length > 0) {
      return NextResponse.json(
        { error: `Currently sold out: ${unavailable.map((u) => u.name).join(', ')}` },
        { status: 400 }
      );
    }

    const menuById = new Map(dbMenuItems.map((m) => [m.id, m]));
    const pricedLines = menuIds.map((menuItemId) => {
      const menuItem = menuById.get(menuItemId)!;
      return {
        menuItemId,
        quantity: qtyByMenuId.get(menuItemId)!,
        unitPrice: menuItem.price,
      };
    });

    const totalAmount = calculateOrderTotal(pricedLines);

    const createdOrder = await prisma.$transaction(async (tx) => {
      const existingOrders = await tx.order.findMany({
        select: { orderNumber: true },
      });
      const orderNumber = generateNextOrderNumber(existingOrders.map((o) => o.orderNumber));

      return tx.order.create({
        data: {
          orderNumber,
          tableId: table.id,
          customerName,
          specialNotes,
          status: 'PENDING',
          paymentStatus: 'UNPAID',
          totalAmount,
          items: {
            create: pricedLines.map((line) => ({
              menuItemId: line.menuItemId,
              quantity: line.quantity,
              priceAtOrder: line.unitPrice,
            })),
          },
        },
        include: {
          table: true,
          items: {
            include: {
              menuItem: true,
            },
          },
        },
      });
    });

    return NextResponse.json({ order: createdOrder }, { status: 201 });
  } catch (error) {
    console.error('POST /api/orders error:', error);
    return NextResponse.json({ error: 'Failed to place order' }, { status: 500 });
  }
}
