import { CLINIC_INFO } from '../data/clinicData';
import { formatInr, type CartItem, type CartTotals } from './cart';
import { sanitizePhoneInput } from './booking';
import { sanitizeStoredOrders } from './storage';

export type PickupOrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Ready for Pickup'
  | 'Completed'
  | 'Cancelled';

export const PICKUP_ORDER_STATUSES: PickupOrderStatus[] = [
  'Pending',
  'Confirmed',
  'Ready for Pickup',
  'Completed',
  'Cancelled',
];

export interface PickupOrder {
  orderId: string;
  userId?: string;
  createdAt: string; // ISO string
  updatedAt?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: CartItem[];
  totals: CartTotals;
  status: PickupOrderStatus;
  staffNotes?: string;
  updatedBy?: string;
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
    const updated = [order, ...existing.filter((o) => o.orderId !== order.orderId)].slice(0, 30);
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [order];
  }
}

export function buildOrderWhatsAppMessage(order: PickupOrder): string {
  const itemLines = order.items.map(({ product, quantity }) => {
    const unitLabel = product.unit ? ` (${product.unit})` : '';
    return `• ${quantity}x ${product.name}${unitLabel} — ${formatInr(product.price * quantity)}`;
  });

  const lines = [
    `Hello Save The Paws Store!`,
    `I have reserved a Store Pickup Order:`,
    ``,
    `Order ID: ${order.orderId}`,
    `Customer: ${order.customerName}`,
    `Mobile: ${order.customerPhone}`,
    ``,
    `Items (${order.totals.itemCount}):`,
    ...itemLines,
    ``,
    `Subtotal: ${formatInr(order.totals.subtotal)}`,
  ];

  if (order.totals.discountAmount > 0) {
    const promoLabel = order.totals.appliedPromo ? ` (${order.totals.appliedPromo})` : '';
    lines.push(`Discount${promoLabel}: -${formatInr(order.totals.discountAmount)}`);
  }

  lines.push(
    `Total Payable at Store: ${formatInr(order.totals.total)}`,
    ``,
    `Please confirm when my order is ready for pickup. Thank you!`
  );

  return lines.join('\n');
}

export function buildOrderWhatsAppUrl(
  order: PickupOrder,
  whatsappNumber: string = CLINIC_INFO.bookingOrdersWhatsappNumber
): string {
  const cleanDigits = whatsappNumber.replace(/\D/g, '') || CLINIC_INFO.bookingOrdersWhatsappNumber;
  const message = buildOrderWhatsAppMessage(order);
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function buildOrderStaffReplyWhatsAppUrl(order: PickupOrder): string {
  const cleanPhone = sanitizePhoneInput(order.customerPhone);
  const target = cleanPhone.length === 10 ? `91${cleanPhone}` : CLINIC_INFO.bookingOrdersWhatsappNumber;
  const statusLine =
    order.status === 'Ready for Pickup'
      ? `Good news! Your Save The Paws pickup order (${order.orderId}) is READY FOR PICKUP at our Santoshpur store counter. Total payable: ${formatInr(order.totals.total)}.`
      : order.status === 'Confirmed'
        ? `Your Save The Paws pickup order (${order.orderId}, ${order.totals.itemCount} items, ${formatInr(order.totals.total)}) is CONFIRMED. We'll notify you once it is packed and ready!`
        : order.status === 'Completed'
          ? `Thank you for picking up your order (${order.orderId}) from Save The Paws! Hope your pet loves it.`
          : order.status === 'Cancelled'
            ? `Your pickup order (${order.orderId}) has been cancelled. Let us know if you'd like to reserve again.`
            : `We have received your pickup reservation (${order.orderId}) for ${formatInr(order.totals.total)}.`;

  const text = `Hi ${order.customerName},\n\n${statusLine}\n\n— Save The Paws Store, Santoshpur`;
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`;
}
