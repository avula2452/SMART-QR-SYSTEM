import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  canTransitionOrderStatus,
  isValidOrderStatus,
  isValidPaymentStatus,
  type OrderStatus,
} from '@/lib/order-logic';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await params;
    const id = Number.parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Invalid order id' }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        table: true,
        items: { include: { menuItem: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error('GET /api/orders/[id] error:', error);
    return NextResponse.json({ error: 'Failed to load order' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await params;
    const id = Number.parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Invalid order id' }, { status: 400 });
    }

    const existing = await prisma.order.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const body = await request.json();
    const updateData: { status?: string; paymentStatus?: string } = {};

    if (body.status !== undefined) {
      const nextStatus = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
      if (!isValidOrderStatus(nextStatus)) {
        return NextResponse.json({ error: 'Invalid order status' }, { status: 400 });
      }
      const currentStatus = isValidOrderStatus(existing.status)
        ? (existing.status as OrderStatus)
        : 'PENDING';
      if (!canTransitionOrderStatus(currentStatus, nextStatus)) {
        return NextResponse.json(
          { error: `Cannot change order from ${currentStatus} to ${nextStatus}` },
          { status: 400 }
        );
      }
      updateData.status = nextStatus;
    }

    if (body.paymentStatus !== undefined) {
      const nextPayment =
        typeof body.paymentStatus === 'string' ? body.paymentStatus.trim().toUpperCase() : '';
      if (!isValidPaymentStatus(nextPayment)) {
        return NextResponse.json({ error: 'Invalid payment status' }, { status: 400 });
      }
      updateData.paymentStatus = nextPayment;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No valid update fields provided' }, { status: 400 });
    }

    const updated = await prisma.order.update({
      where: { id },
      data: updateData,
      include: {
        table: true,
        items: { include: { menuItem: true } },
      },
    });

    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error('PATCH /api/orders/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
