import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const SEED_TABLES = [
  { tableNumber: 1, qrSlug: 'table-1', isActive: true },
  { tableNumber: 2, qrSlug: 'table-2', isActive: true },
  { tableNumber: 3, qrSlug: 'table-3', isActive: true },
  { tableNumber: 4, qrSlug: 'table-4', isActive: true },
  { tableNumber: 5, qrSlug: 'table-5', isActive: true },
  { tableNumber: 6, qrSlug: 'table-6', isActive: true },
];

export const SEED_MENU_ITEMS = [
  // Starters (3)
  {
    name: 'Punjabi Samosa Duo',
    description: 'Flaky pastry stuffed with spiced potatoes and green peas, served with tamarind and mint chutneys.',
    price: 90,
    category: 'Starters',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 8,
  },
  {
    name: 'Charred Paneer Tikka',
    description: 'Cottage cheese cubes marinated in hung curd, Kashmiri chilli, and ajwain, roasted in clay tandoor.',
    price: 220,
    category: 'Starters',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 14,
  },
  {
    name: 'Amritsari Chicken 65',
    description: 'Crisp curry-leaf tempered boneless chicken bites tossed with cracked black pepper and garlic.',
    price: 260,
    category: 'Starters',
    isVeg: false,
    isAvailable: true,
    prepTimeMins: 15,
  },

  // Mains (4)
  {
    name: 'Butter Paneer Bowl & Garlic Naan',
    description: 'Velvety tomato-cashew gravy with soft malai paneer, paired with charred butter garlic naan.',
    price: 280,
    category: 'Mains',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 16,
  },
  {
    name: 'Hyderabadi Chicken Dum Biryani',
    description: 'Long-grain saffron basmati rice slow-steamed with spiced chicken, fried onions, and burhani raita.',
    price: 340,
    category: 'Mains',
    isVeg: false,
    isAvailable: true,
    prepTimeMins: 18,
  },
  {
    name: 'Old Delhi Chole Bhature',
    description: 'Slow-simmered amchur chickpeas served with two puffed golden bhaturas and pickled red onions.',
    price: 190,
    category: 'Mains',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 12,
  },
  {
    name: 'Smoked Dal Makhani Thali',
    description: 'Overnight-simmered black urad lentils finished with white butter, jeera rice, and laccha paratha.',
    price: 250,
    category: 'Mains',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 15,
  },

  // Beverages (3)
  {
    name: 'Kulhad Masala Chai',
    description: 'Freshly pounded ginger, green cardamom, and Assam tea brewed with milk in an earthen clay cup.',
    price: 45,
    category: 'Beverages',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 5,
  },
  {
    name: 'Kesar Mango Lassi',
    description: 'Alphonso mango pulp churned with thick farm dahi, saffron strands, and crushed pistachios.',
    price: 120,
    category: 'Beverages',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 4,
  },
  {
    name: 'Filter Kaapi Cold Brew',
    description: 'Chikmagalur single-estate decoction shaken over ice with jaggery syrup and cold milk.',
    price: 110,
    category: 'Beverages',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 4,
  },

  // Desserts (2)
  {
    name: 'Warm Gulab Jamun (2 pcs)',
    description: 'Khoya dumplings golden-fried and steeped in warm rose-cardamom syrup with roasted pistachios.',
    price: 110,
    category: 'Desserts',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 6,
  },
  {
    name: 'Saffron Rasmalai Bowl',
    description: 'Chilled malai patties soaked in thickened kesar-almond milk with crushed green cardamom.',
    price: 140,
    category: 'Desserts',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 5,
  },
];

async function main() {
  for (const t of SEED_TABLES) {
    await prisma.table.upsert({
      where: { qrSlug: t.qrSlug },
      update: { tableNumber: t.tableNumber, isActive: t.isActive },
      create: t,
    });
  }

  const existingItems = await prisma.menuItem.findMany();
  const existingNames = new Set(existingItems.map((i) => i.name));

  for (const item of SEED_MENU_ITEMS) {
    if (!existingNames.has(item.name)) {
      await prisma.menuItem.create({ data: item });
    }
  }

  const allTables = await prisma.table.findMany();
  const allMenu = await prisma.menuItem.findMany();

  const table2 = allTables.find((t) => t.qrSlug === 'table-2');
  const table4 = allTables.find((t) => t.qrSlug === 'table-4');

  const samosa = allMenu.find((m) => m.name === 'Punjabi Samosa Duo');
  const chai = allMenu.find((m) => m.name === 'Kulhad Masala Chai');
  const biryani = allMenu.find((m) => m.name === 'Hyderabadi Chicken Dum Biryani');
  const lassi = allMenu.find((m) => m.name === 'Kesar Mango Lassi');

  const ord101 = await prisma.order.findUnique({ where: { orderNumber: 'ORD-101' } });
  if (!ord101 && table2 && samosa && chai) {
    await prisma.order.create({
      data: {
        orderNumber: 'ORD-101',
        tableId: table2.id,
        customerName: 'Aarav',
        specialNotes: 'Extra mint chutney, less sugar in chai',
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        totalAmount: samosa.price * 1 + chai.price * 2,
        createdAt: new Date(Date.now() - 4 * 60 * 1000),
        items: {
          create: [
            { menuItemId: samosa.id, quantity: 1, priceAtOrder: samosa.price },
            { menuItemId: chai.id, quantity: 2, priceAtOrder: chai.price },
          ],
        },
      },
    });
  }

  const ord102 = await prisma.order.findUnique({ where: { orderNumber: 'ORD-102' } });
  if (!ord102 && table4 && biryani && lassi) {
    await prisma.order.create({
      data: {
        orderNumber: 'ORD-102',
        tableId: table4.id,
        customerName: 'Diya',
        specialNotes: 'Make biryani medium spice',
        status: 'PREPARING',
        paymentStatus: 'PAID',
        totalAmount: biryani.price * 1 + lassi.price * 1,
        createdAt: new Date(Date.now() - 9 * 60 * 1000),
        items: {
          create: [
            { menuItemId: biryani.id, quantity: 1, priceAtOrder: biryani.price },
            { menuItemId: lassi.id, quantity: 1, priceAtOrder: lassi.price },
          ],
        },
      },
    });
  }

  console.log('Seed completed: 6 tables, 12 dishes, 2 sample orders.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
