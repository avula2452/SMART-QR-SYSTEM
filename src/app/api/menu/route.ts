import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { sortMenuItemsByCategory } from '@/lib/order-logic';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const vegParam = searchParams.get('veg');
    const availableParam = searchParams.get('available');

    const where: {
      category?: string;
      isVeg?: boolean;
      isAvailable?: boolean;
    } = {};

    if (category && category !== 'All') {
      where.category = category;
    }
    if (vegParam === 'true') {
      where.isVeg = true;
    } else if (vegParam === 'false') {
      where.isVeg = false;
    }
    if (availableParam === 'true') {
      where.isAvailable = true;
    }

    const items = await prisma.menuItem.findMany({
      where,
      orderBy: [{ id: 'asc' }],
    });

    return NextResponse.json({ items: sortMenuItemsByCategory(items) });
  } catch (error) {
    console.error('GET /api/menu error:', error);
    return NextResponse.json({ error: 'Failed to load menu items' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawDescription = typeof body.description === 'string' ? body.description.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const description =
      rawDescription.length > 0
        ? rawDescription
        : `Freshly prepared ${category ? category.toLowerCase() : 'canteen'} specialty.`;
    const price = Number(body.price);
    const prepTimeMins = Number(body.prepTimeMins ?? 10);
    const isVeg = Boolean(body.isVeg);
    const isAvailable = body.isAvailable === undefined ? true : Boolean(body.isAvailable);

    if (!name || name.length < 2) {
      return NextResponse.json({ error: 'Dish name must be at least 2 characters' }, { status: 400 });
    }
    if (!category) {
      return NextResponse.json({ error: 'Category is required' }, { status: 400 });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return NextResponse.json({ error: 'Price must be greater than ₹0' }, { status: 400 });
    }
    if (!Number.isInteger(prepTimeMins) || prepTimeMins < 1 || prepTimeMins > 180) {
      return NextResponse.json({ error: 'Prep time must be between 1 and 180 minutes' }, { status: 400 });
    }

    const created = await prisma.menuItem.create({
      data: {
        name,
        description,
        price: Math.round(price * 100) / 100,
        category,
        isVeg,
        isAvailable,
        prepTimeMins,
      },
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    console.error('POST /api/menu error:', error);
    return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 });
  }
}
