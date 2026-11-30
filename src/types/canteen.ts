export interface TableInfo {
  id: string;
  tableNumber: number;
  qrSlug: string;
  isActive: boolean;
  activeOrderCount?: number;
}

export interface MenuItemDTO {
  id: string;
  itemNumber: number;
  name: string;
  description: string;
  price: number;
  category: string;
  isVeg: boolean;
  isAvailable: boolean;
  prepTimeMins: number;
}

export interface OrderItemDTO {
  id: string;
  orderId: string;
  customerUid: string;
  menuItemId: string;
  menuItemName: string;
  isVeg: boolean;
  category: string;
  quantity: number;
  priceAtOrder: number;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  tableId: string;
  tableNumber: number;
  tableSlug: string;
  customerUid: string;
  customerName: string | null;
  specialNotes: string | null;
  status: string;
  totalAmount: number;
  paymentStatus: string;
  itemCount: number;
  itemSummary: string;
  createdAt: string;
  items: OrderItemDTO[];
}
