import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isBootstrappedAdmin,
  OperationType,
} from '@/lib/firebase';
import {
  BLUEPRINT_LIMITS,
  buildItemSummary,
  calculateOrderTotal,
  generateNextOrderNumber,
  sortMenuItemsByCategory,
  validateMenuItemInput,
  type OrderStatus,
} from '@/lib/order-logic';
import type {
  MenuItemDTO,
  OrderDTO,
  OrderItemDTO,
  TableInfo,
} from '@/types/canteen';

export const SEED_TABLES: TableInfo[] = [
  { id: 'table-1', tableNumber: 1, qrSlug: 'table-1', isActive: true },
  { id: 'table-2', tableNumber: 2, qrSlug: 'table-2', isActive: true },
  { id: 'table-3', tableNumber: 3, qrSlug: 'table-3', isActive: true },
  { id: 'table-4', tableNumber: 4, qrSlug: 'table-4', isActive: true },
  { id: 'table-5', tableNumber: 5, qrSlug: 'table-5', isActive: true },
  { id: 'table-6', tableNumber: 6, qrSlug: 'table-6', isActive: true },
];

export const SEED_MENU_ITEMS: MenuItemDTO[] = [
  {
    id: 'item-1',
    itemNumber: 1,
    name: 'Punjabi Samosa Duo',
    description:
      'Flaky pastry stuffed with spiced potatoes and green peas, served with tamarind and mint chutneys.',
    price: 90,
    category: 'Starters',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 8,
  },
  {
    id: 'item-2',
    itemNumber: 2,
    name: 'Charred Paneer Tikka',
    description:
      'Cottage cheese cubes marinated in hung curd, Kashmiri chilli, and ajwain, roasted in clay tandoor.',
    price: 220,
    category: 'Starters',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 14,
  },
  {
    id: 'item-3',
    itemNumber: 3,
    name: 'Amritsari Chicken 65',
    description:
      'Crisp curry-leaf tempered boneless chicken bites tossed with cracked black pepper and garlic.',
    price: 260,
    category: 'Starters',
    isVeg: false,
    isAvailable: true,
    prepTimeMins: 15,
  },
  {
    id: 'item-4',
    itemNumber: 4,
    name: 'Butter Paneer Bowl & Garlic Naan',
    description:
      'Velvety tomato-cashew gravy with soft malai paneer, paired with charred butter garlic naan.',
    price: 280,
    category: 'Mains',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 16,
  },
  {
    id: 'item-5',
    itemNumber: 5,
    name: 'Hyderabadi Chicken Dum Biryani',
    description:
      'Long-grain saffron basmati rice slow-steamed with spiced chicken, fried onions, and burhani raita.',
    price: 340,
    category: 'Mains',
    isVeg: false,
    isAvailable: true,
    prepTimeMins: 18,
  },
  {
    id: 'item-6',
    itemNumber: 6,
    name: 'Old Delhi Chole Bhature',
    description:
      'Slow-simmered amchur chickpeas served with two puffed golden bhaturas and pickled red onions.',
    price: 190,
    category: 'Mains',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 12,
  },
  {
    id: 'item-7',
    itemNumber: 7,
    name: 'Smoked Dal Makhani Thali',
    description:
      'Overnight-simmered black urad lentils finished with white butter, jeera rice, and laccha paratha.',
    price: 250,
    category: 'Mains',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 15,
  },
  {
    id: 'item-8',
    itemNumber: 8,
    name: 'Kulhad Masala Chai',
    description:
      'Freshly pounded ginger, green cardamom, and Assam tea brewed with milk in an earthen clay cup.',
    price: 45,
    category: 'Beverages',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 5,
  },
  {
    id: 'item-9',
    itemNumber: 9,
    name: 'Kesar Mango Lassi',
    description:
      'Alphonso mango pulp churned with thick farm dahi, saffron strands, and crushed pistachios.',
    price: 120,
    category: 'Beverages',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 4,
  },
  {
    id: 'item-10',
    itemNumber: 10,
    name: 'Filter Kaapi Cold Brew',
    description:
      'Chikmagalur single-estate decoction shaken over ice with jaggery syrup and cold milk.',
    price: 110,
    category: 'Beverages',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 4,
  },
  {
    id: 'item-11',
    itemNumber: 11,
    name: 'Warm Gulab Jamun (2 pcs)',
    description:
      'Khoya dumplings golden-fried and steeped in warm rose-cardamom syrup with roasted pistachios.',
    price: 110,
    category: 'Desserts',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 6,
  },
  {
    id: 'item-12',
    itemNumber: 12,
    name: 'Saffron Rasmalai Bowl',
    description:
      'Chilled malai patties soaked in thickened kesar-almond milk with crushed green cardamom.',
    price: 140,
    category: 'Desserts',
    isVeg: true,
    isAvailable: true,
    prepTimeMins: 5,
  },
];

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function checkAdminStatus(user: User | null | undefined): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrappedAdmin(user)) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (err) {
    console.warn(`Admin allowlist check fallback on ${path}:`, err);
    return false;
  }
}

export async function syncUserProfile(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeEmail = user.email.slice(0, 120);
  const fallbackName = safeEmail.split('@')[0] || 'Guest';
  const safeDisplayName = (user.displayName || fallbackName).slice(0, 80);

  try {
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        email: safeEmail,
        displayName: safeDisplayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function seedCatalogIfEmpty(user: User): Promise<void> {
  const isAdmin = await checkAdminStatus(user);
  if (!isAdmin) return;

  try {
    const [tablesSnap, menuSnap] = await Promise.all([
      getDocs(collection(db, 'tables')),
      getDocs(collection(db, 'menuItems')),
    ]);

    const batch = writeBatch(db);
    let writeCount = 0;

    if (tablesSnap.empty) {
      for (const table of SEED_TABLES) {
        batch.set(doc(db, 'tables', table.id), {
          tableNumber: table.tableNumber,
          qrSlug: table.qrSlug,
          isActive: table.isActive,
          updatedAt: serverTimestamp(),
        });
        writeCount += 1;
      }
    }

    if (menuSnap.empty) {
      for (const item of SEED_MENU_ITEMS) {
        batch.set(doc(db, 'menuItems', item.id), {
          itemNumber: item.itemNumber,
          name: item.name,
          description: item.description,
          price: item.price,
          category: item.category,
          isVeg: item.isVeg,
          isAvailable: item.isAvailable,
          prepTimeMins: item.prepTimeMins,
          updatedAt: serverTimestamp(),
        });
        writeCount += 1;
      }
    }

    if (writeCount > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'tables|menuItems');
  }
}

export function subscribeTables(
  onData: (tables: TableInfo[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'tables';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: TableInfo[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            tableNumber: Number(data.tableNumber ?? 0),
            qrSlug: String(data.qrSlug ?? d.id),
            isActive: Boolean(data.isActive),
          };
        })
        .sort((a, b) => a.tableNumber - b.tableNumber);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeMenuItems(
  onData: (items: MenuItemDTO[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'menuItems';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: MenuItemDTO[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          itemNumber: Number(data.itemNumber ?? 0),
          name: String(data.name ?? ''),
          description: String(data.description ?? ''),
          price: Number(data.price ?? 0),
          category: String(data.category ?? 'Mains'),
          isVeg: Boolean(data.isVeg),
          isAvailable: Boolean(data.isAvailable),
          prepTimeMins: Number(data.prepTimeMins ?? 10),
        };
      });
      onData(sortMenuItemsByCategory(list));
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

function mapOrderSnapshotDoc(
  docId: string,
  data: Record<string, unknown>,
  items: OrderItemDTO[] = []
): OrderDTO {
  return {
    id: docId,
    orderNumber: String(data.orderNumber ?? ''),
    tableId: String(data.tableId ?? ''),
    tableNumber: Number(data.tableNumber ?? 0),
    tableSlug: String(data.tableSlug ?? ''),
    customerUid: String(data.customerUid ?? ''),
    customerName:
      typeof data.customerName === 'string' && data.customerName.length > 0
        ? data.customerName
        : null,
    specialNotes:
      typeof data.specialNotes === 'string' && data.specialNotes.length > 0
        ? data.specialNotes
        : null,
    status: String(data.status ?? 'PENDING'),
    paymentStatus: String(data.paymentStatus ?? 'UNPAID'),
    totalAmount: Number(data.totalAmount ?? 0),
    itemCount: Number(data.itemCount ?? 0),
    itemSummary: String(data.itemSummary ?? ''),
    createdAt: timestampToIso(data.createdAt),
    items,
  };
}

export async function fetchOrderItems(orderId: string): Promise<OrderItemDTO[]> {
  const path = `orders/${orderId}/items`;
  try {
    const snap = await getDocs(collection(db, 'orders', orderId, 'items'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orderId: String(data.orderId ?? orderId),
        customerUid: String(data.customerUid ?? ''),
        menuItemId: String(data.menuItemId ?? ''),
        menuItemName: String(data.menuItemName ?? ''),
        isVeg: Boolean(data.isVeg),
        category: String(data.category ?? 'Mains'),
        quantity: Number(data.quantity ?? 1),
        priceAtOrder: Number(data.priceAtOrder ?? 0),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeCustomerOrders(
  customerUid: string,
  tableSlug: string,
  onData: (orders: OrderDTO[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), where('customerUid', '==', customerUid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapOrderSnapshotDoc(d.id, d.data()))
        .filter((o) => o.tableSlug === tableSlug)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeAllOrders(
  onData: (orders: OrderDTO[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'orders';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapOrderSnapshotDoc(d.id, d.data()))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function placeOrderInFirestore(params: {
  user: User;
  table: TableInfo;
  customerName?: string | null;
  specialNotes?: string | null;
  cartLines: Array<{ item: MenuItemDTO; quantity: number }>;
  existingOrderNumbers: string[];
}): Promise<OrderDTO> {
  const { user, table, customerName, specialNotes, cartLines, existingOrderNumbers } =
    params;

  if (!user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to order.');
  }
  if (!table.isActive) {
    throw new Error(`Table ${table.tableNumber} is currently unavailable.`);
  }
  if (cartLines.length === 0 || cartLines.length > BLUEPRINT_LIMITS.MAX_ORDER_ITEMS) {
    throw new Error('Select between 1 and 50 dishes before placing an order.');
  }
  for (const line of cartLines) {
    if (!line.item.isAvailable) {
      throw new Error(`"${line.item.name}" is currently sold out.`);
    }
  }

  const totalAmount = calculateOrderTotal(
    cartLines.map((l) => ({
      menuItemId: l.item.id,
      quantity: l.quantity,
      unitPrice: l.item.price,
    }))
  );

  const itemSummary = buildItemSummary(
    cartLines.map((l) => ({ quantity: l.quantity, name: l.item.name }))
  );

  const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const orderNumber = generateNextOrderNumber(existingOrderNumbers);

  const trimmedName = (customerName ?? '').trim().slice(0, BLUEPRINT_LIMITS.CUSTOMER_NAME_MAX);
  const trimmedNotes = (specialNotes ?? '').trim().slice(0, BLUEPRINT_LIMITS.SPECIAL_NOTES_MAX);

  const orderPayload: Record<string, unknown> = {
    orderNumber,
    tableId: table.id,
    tableNumber: table.tableNumber,
    tableSlug: table.qrSlug,
    customerUid: user.uid,
    status: 'PENDING',
    paymentStatus: 'UNPAID',
    totalAmount,
    itemCount: cartLines.length,
    itemSummary,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (trimmedName.length > 0) {
    orderPayload.customerName = trimmedName;
  }
  if (trimmedNotes.length > 0) {
    orderPayload.specialNotes = trimmedNotes;
  }

  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), orderPayload);

    const createdItems: OrderItemDTO[] = [];
    cartLines.forEach((line, index) => {
      const safeMenuId = line.item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
      const itemId = `line-${index + 1}-${safeMenuId}`;
      const itemDoc = {
        orderId,
        customerUid: user.uid,
        menuItemId: line.item.id,
        menuItemName: line.item.name.slice(0, BLUEPRINT_LIMITS.NAME_MAX),
        isVeg: line.item.isVeg,
        category: line.item.category,
        quantity: line.quantity,
        priceAtOrder: line.item.price,
      };
      batch.set(doc(db, 'orders', orderId, 'items', itemId), itemDoc);
      createdItems.push({ id: itemId, ...itemDoc });
    });

    await batch.commit();

    return {
      id: orderId,
      orderNumber,
      tableId: table.id,
      tableNumber: table.tableNumber,
      tableSlug: table.qrSlug,
      customerUid: user.uid,
      customerName: trimmedName || null,
      specialNotes: trimmedNotes || null,
      status: 'PENDING',
      paymentStatus: 'UNPAID',
      totalAmount,
      itemCount: cartLines.length,
      itemSummary,
      createdAt: new Date().toISOString(),
      items: createdItems,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function markOrderPaidInFirestore(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus: 'PAID',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function advanceOrderStatusInFirestore(
  orderId: string,
  nextStatus: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleMenuAvailabilityInFirestore(
  menuItemId: string,
  isAvailable: boolean
): Promise<void> {
  const path = `menuItems/${menuItemId}`;
  try {
    await updateDoc(doc(db, 'menuItems', menuItemId), {
      isAvailable,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addMenuItemInFirestore(params: {
  existingItems: MenuItemDTO[];
  name: string;
  description: string;
  price: number;
  category: string;
  prepTimeMins: number;
  isVeg: boolean;
}): Promise<MenuItemDTO> {
  const validated = validateMenuItemInput(params);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const maxItemNumber = params.existingItems.reduce(
    (max, item) => Math.max(max, item.itemNumber || 0),
    0
  );
  const nextItemNumber = maxItemNumber + 1;
  const newId = `item-${nextItemNumber}-${Date.now()}`;
  const path = `menuItems/${newId}`;

  try {
    await setDoc(doc(db, 'menuItems', newId), {
      itemNumber: nextItemNumber,
      name: validated.data.name,
      description: validated.data.description,
      price: validated.data.price,
      category: validated.data.category,
      isVeg: validated.data.isVeg,
      isAvailable: true,
      prepTimeMins: validated.data.prepTimeMins,
      updatedAt: serverTimestamp(),
    });

    return {
      id: newId,
      itemNumber: nextItemNumber,
      name: validated.data.name,
      description: validated.data.description,
      price: validated.data.price,
      category: validated.data.category,
      isVeg: validated.data.isVeg,
      isAvailable: true,
      prepTimeMins: validated.data.prepTimeMins,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
