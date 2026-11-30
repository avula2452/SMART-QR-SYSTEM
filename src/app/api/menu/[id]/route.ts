import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await params;
    const id = Number.parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Invalid menu item id' }, { status: 400 });
    }

    const existing = await prisma.menuItem.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }

    const body = await request.json();
    const updateData: {
      isAvailable?: boolean;
      name?: string;
      description?: string;
      price?: number;
      category?: string;
      isVeg?: boolean;
      prepTimeMins?: number;
    } = {};

    if (typeof body.isAvailable === 'boolean') {
      updateData.isAvailable = body.isAvailable;
    }
    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      updateData.name = body.name.trim();
    }
    if (typeof body.description === 'string' && body.description.trim().length >= 4) {
      updateData.description = body.description.trim();
    }
    if (typeof body.category === 'string' && body.category.trim().length > 0) {
      updateData.category = body.category.trim();
    }
    if (typeof body.isVeg === 'boolean') {
      updateData.isVeg = body.isVeg;
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price <= 0) {
        return NextResponse.json({ error: 'Invalid price' }, { status: 400 });
      }
      updateData.price = Math.round(price * 100) / 100;
    }
    if (body.prepTimeMins !== undefined) {
      const prepTimeMins = Number(body.prepTimeMins);
      if (!Number.isInteger(prepTimeMins) || prepTimeMins < 1) {
        return NextResponse.json({ error: 'Invalid prep time' }, { status: 400 });
      }
      updateData.prepTimeMins = prepTimeMins;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No valid update fields provided' }, { status: 400 });
    }

    const updated = await prisma.menuItem.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error('PATCH /api/menu/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update menu item' }, { status: 500 });
  }
}
