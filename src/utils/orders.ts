import { type CartItem, type CartTotals } from './cart';
import { sanitizeStoredOrders } from './storage';

export interface PickupOrder {
  orderId: string;
  createdAt: string; // ISO string
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: CartItem[];
  totals: CartTotals;
  status: 'Ready for Pickup' | 'Completed' | 'Cancelled';
}

const ORDERS_STORAGE_KEY = 'save_the_paws_pickup_orders_v1';

export function generateUniqueOrderId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 5; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const timestampPart = Date.now().toString().slice(-4);
  return `STP-${timestampPart}-${rand}`;
}

export function getSavedPickupOrders(): PickupOrder[] {
  try {
    const saved = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    return saved ? sanitizeStoredOrders(JSON.parse(saved)) : [];
  } catch {
    return [];
  }
}

export function savePickupOrder(order: PickupOrder): PickupOrder[] {
  try {
    const existing = getSavedPickupOrders();
    const updated = [order, ...existing];
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [order];
  }
}
