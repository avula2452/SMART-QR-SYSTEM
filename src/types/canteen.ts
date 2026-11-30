export interface TableInfo {
  id: number;
  tableNumber: number;
  qrSlug: string;
  isActive: boolean;
  activeOrderCount?: number;
}

export interface MenuItemDTO {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  isVeg: boolean;
  isAvailable: boolean;
  prepTimeMins: number;
}

export interface OrderItemDTO {
  id: number;
  orderId: number;
  menuItemId: number;
  quantity: number;
  priceAtOrder: number;
  menuItem: MenuItemDTO;
}

export interface OrderDTO {
  id: number;
  orderNumber: string;
  tableId: number;
  table: TableInfo;
  customerName: string | null;
  specialNotes: string | null;
  status: string;
  totalAmount: number;
  paymentStatus: string;
  createdAt: string;
  items: OrderItemDTO[];
}
