import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { ClinicService } from '../data/clinicData';
import type { CouponCode } from '../data/promotions';
import type { StoreProduct } from '../data/storeData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeStoredAdminLogs, type AdminActivityLog } from './adminLogs';
import type { AppointmentStatus, BookingConfirmation, ClinicAppointmentRecord } from './booking';
import type { DiscountOffer } from './offers';
import type { PickupOrder, PickupOrderStatus } from './orders';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  emailToAdminDocId,
  isValidAdminEmail,
  sanitizeFirestoreAppointment,
  sanitizeFirestoreCustomerProfile,
  sanitizeFirestoreId,
  sanitizeFirestorePickupOrder,
  serializeAdminLogForFirestore,
  serializeAppointmentCreateForFirestore,
  serializeAppointmentUpdateForFirestore,
  serializeCouponForFirestore,
  serializeCustomerProfileCreateForFirestore,
  serializeCustomerProfileUpdateForFirestore,
  serializeOfferForFirestore,
  serializeOrderCreateForFirestore,
  serializeOrderUpdateForFirestore,
  serializeProductForFirestore,
  serializeServiceForFirestore,
  type AdminMemberRecord,
  type CustomerProfileRecord,
  type FirestoreProductDoc,
} from './firebaseModels';

export interface PublicStoreCallbacks {
  onProducts: (docs: FirestoreProductDoc[]) => void;
  onServices: (docs: ClinicService[]) => void;
  onOffers: (docs: DiscountOffer[], hasSnapshot: boolean) => void;
  onCoupons: (docs: CouponCode[], hasSnapshot: boolean) => void;
  onError?: (error: unknown) => void;
}

export function subscribePublicStoreData(callbacks: PublicStoreCallbacks): Unsubscribe {
  const unsubProducts = onSnapshot(
    collection(db, 'products'),
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as FirestoreProductDoc),
        id: d.id,
      }));
      callbacks.onProducts(items);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch {
        // Error already logged with full FirestoreErrorInfo context
      }
    }
  );

  const unsubServices = onSnapshot(
    collection(db, 'services'),
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as ClinicService),
        id: d.id as ClinicService['id'],
      }));
      callbacks.onServices(items);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'services');
      } catch {
        // Logged
      }
    }
  );

  const unsubOffers = onSnapshot(
    collection(db, 'offers'),
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as DiscountOffer),
        id: d.id,
      }));
      callbacks.onOffers(items, true);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'offers');
      } catch {
        // Logged
      }
    }
  );

  const unsubCoupons = onSnapshot(
    collection(db, 'coupons'),
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as CouponCode),
        id: d.id,
      }));
      callbacks.onCoupons(items, true);
    },
    (error) => {
      if (callbacks.onError) callbacks.onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'coupons');
      } catch {
        // Logged
      }
    }
  );

  return () => {
    unsubProducts();
    unsubServices();
    unsubOffers();
    unsubCoupons();
  };
}

export async function checkUserAdminAccess(user: User | null): Promise<{
  isAdmin: boolean;
  email: string;
  record: AdminMemberRecord | null;
}> {
  if (!user || !user.email || !user.emailVerified) {
    return { isAdmin: false, email: user?.email ?? '', record: null };
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const docId = emailToAdminDocId(normalizedEmail);
  const path = `admins/${docId}`;

  try {
    const snap = await getDoc(doc(db, 'admins', docId));
    if (snap.exists()) {
      const data = snap.data() as Omit<AdminMemberRecord, 'id'>;
      const record: AdminMemberRecord = { ...data, id: snap.id };
      const isActiveMatch =
        record.active === true && record.email.trim().toLowerCase() === normalizedEmail;
      return {
        isAdmin: isActiveMatch,
        email: normalizedEmail,
        record,
      };
    }

    // Bootstrap admin works immediately on first boot even before any /admins docs exist
    if (normalizedEmail === BOOTSTRAP_ADMIN_EMAIL) {
      return {
        isAdmin: true,
        email: normalizedEmail,
        record: null,
      };
    }

    return { isAdmin: false, email: normalizedEmail, record: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeAdminMembers(
  onData: (members: AdminMemberRecord[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => {
      const members = snap.docs
        .map((d) => ({ ...(d.data() as Omit<AdminMemberRecord, 'id'>), id: d.id }))
        .sort((a, b) => Number(b.active) - Number(a.active) || a.email.localeCompare(b.email));
      onData(members);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'admins');
      } catch {
        // Logged
      }
    }
  );
}

export async function ensureBootstrapAdminDoc(uid: string): Promise<void> {
  const docId = emailToAdminDocId(BOOTSTRAP_ADMIN_EMAIL);
  const ref = doc(db, 'admins', docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        email: BOOTSTRAP_ADMIN_EMAIL,
        label: 'Primary Setup Admin',
        role: 'owner',
        active: true,
        addedBy: uid,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${docId}`);
  }
}

export async function upsertAdminMember(params: {
  email: string;
  label: string;
  role: 'owner' | 'admin';
  active: boolean;
  uid: string;
  existingRecord?: AdminMemberRecord | null;
}): Promise<void> {
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!isValidAdminEmail(normalizedEmail)) {
    throw new Error('Please enter a valid Google email address.');
  }
  const docId = emailToAdminDocId(normalizedEmail);
  const path = `admins/${docId}`;
  const cleanLabel = params.label.trim().slice(0, 80) || 'Store Admin';

  try {
    const ref = doc(db, 'admins', docId);
    const existingSnap = params.existingRecord ? null : await getDoc(ref);
    const prev = params.existingRecord ?? (existingSnap?.exists() ? (existingSnap.data() as AdminMemberRecord) : null);

    if (prev) {
      await setDoc(ref, {
        email: prev.email.trim().toLowerCase(),
        label: cleanLabel,
        role: params.role === 'owner' ? 'owner' : 'admin',
        active: Boolean(params.active),
        addedBy: prev.addedBy,
        updatedBy: params.uid,
        createdAt: prev.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: normalizedEmail,
        label: cleanLabel,
        role: params.role === 'owner' ? 'owner' : 'admin',
        active: Boolean(params.active),
        addedBy: params.uid,
        updatedBy: params.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAdminMember(member: AdminMemberRecord, uid: string): Promise<void> {
  const normalizedEmail = member.email.trim().toLowerCase();
  const docId = emailToAdminDocId(normalizedEmail);
  const path = `admins/${docId}`;

  // For the bootstrap email, keep an explicit active: false record so !exists() never re-enables it
  if (normalizedEmail === BOOTSTRAP_ADMIN_EMAIL) {
    await upsertAdminMember({
      email: normalizedEmail,
      label: member.label,
      role: member.role,
      active: false,
      uid,
      existingRecord: member,
    });
    return;
  }

  try {
    await deleteDoc(doc(db, 'admins', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertFirestoreProduct(product: StoreProduct, uid: string): Promise<void> {
  const id = sanitizeFirestoreId(product.id, 'prod');
  const payload = serializeProductForFirestore({ ...product, id }, uid, serverTimestamp(), false);
  const path = `products/${id}`;
  try {
    await setDoc(doc(db, 'products', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFirestoreProduct(
  product: StoreProduct,
  isDefaultBuiltIn: boolean,
  uid: string
): Promise<void> {
  const id = sanitizeFirestoreId(product.id, 'prod');
  const path = `products/${id}`;
  try {
    if (isDefaultBuiltIn) {
      // Soft-delete tombstone so built-in item stays removed on all visitor devices
      const payload = serializeProductForFirestore({ ...product, id }, uid, serverTimestamp(), true);
      await setDoc(doc(db, 'products', id), payload);
    } else {
      await deleteDoc(doc(db, 'products', id));
    }
  } catch (error) {
    handleFirestoreError(error, isDefaultBuiltIn ? OperationType.WRITE : OperationType.DELETE, path);
  }
}

export async function upsertFirestoreService(service: ClinicService, uid: string): Promise<void> {
  const id = sanitizeFirestoreId(service.id, 'service');
  const payload = serializeServiceForFirestore(service, uid, serverTimestamp());
  const path = `services/${id}`;
  try {
    await setDoc(doc(db, 'services', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertFirestoreOffer(offer: DiscountOffer, uid: string): Promise<void> {
  const id = sanitizeFirestoreId(offer.id, 'offer');
  const payload = serializeOfferForFirestore({ ...offer, id }, uid, serverTimestamp());
  const path = `offers/${id}`;
  try {
    await setDoc(doc(db, 'offers', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFirestoreOffer(offerId: string): Promise<void> {
  const id = sanitizeFirestoreId(offerId, 'offer');
  const path = `offers/${id}`;
  try {
    await deleteDoc(doc(db, 'offers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertFirestoreCoupon(coupon: CouponCode, uid: string): Promise<void> {
  const id = sanitizeFirestoreId(coupon.id, 'coupon');
  const payload = serializeCouponForFirestore({ ...coupon, id }, uid, serverTimestamp());
  const path = `coupons/${id}`;
  try {
    await setDoc(doc(db, 'coupons', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFirestoreCoupon(couponId: string): Promise<void> {
  const id = sanitizeFirestoreId(couponId, 'coupon');
  const path = `coupons/${id}`;
  try {
    await deleteDoc(doc(db, 'coupons', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFirestoreAdminLogs(
  onData: (logs: AdminActivityLog[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'adminLogs'), orderBy('timestamp', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const raw = snap.docs.map((d) => d.data());
      onData(sanitizeStoredAdminLogs(raw));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'adminLogs');
      } catch {
        // Logged
      }
    }
  );
}

export async function createFirestoreAdminLog(entry: AdminActivityLog, uid: string): Promise<void> {
  const id = sanitizeFirestoreId(entry.id, 'log');
  const payload = serializeAdminLogForFirestore({ ...entry, id }, uid, serverTimestamp());
  const path = `adminLogs/${id}`;
  try {
    await setDoc(doc(db, 'adminLogs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearFirestoreAdminLogs(logIds: string[]): Promise<void> {
  if (logIds.length === 0) return;
  try {
    // Firestore writeBatch limit is 500 ops
    const chunk = logIds.slice(0, 450);
    const batch = writeBatch(db);
    for (const rawId of chunk) {
      const id = sanitizeFirestoreId(rawId, 'log');
      batch.delete(doc(db, 'adminLogs', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'adminLogs');
  }
}

// --- Customer Profiles (/users) ---

export async function getOrCreateCustomerProfile(
  user: User
): Promise<CustomerProfileRecord | null> {
  if (!user.uid || !user.email || !user.emailVerified) return null;
  const uid = sanitizeFirestoreId(user.uid, 'user');
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return sanitizeFirestoreCustomerProfile(snap.id, snap.data() as Record<string, unknown>);
    }
    const payload = serializeCustomerProfileCreateForFirestore(
      {
        uid,
        displayName: user.displayName || user.email.split('@')[0] || 'Pet Parent',
        email: user.email,
      },
      serverTimestamp()
    );
    await setDoc(ref, payload);
    const nowIso = new Date().toISOString();
    return {
      uid,
      displayName: String(payload.displayName),
      email: String(payload.email),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Logged with full context
    }
    return null;
  }
}

export async function saveCustomerProfileDetails(params: {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
}): Promise<void> {
  const uid = sanitizeFirestoreId(params.uid, 'user');
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      const nextPhone = params.phone?.replace(/\D/g, '').slice(0, 10) || '';
      const nextName = params.displayName.trim() || String(existing.displayName || 'Pet Parent');
      const existingPhone = typeof existing.phone === 'string' ? existing.phone : '';
      const existingName = typeof existing.displayName === 'string' ? existing.displayName : '';
      if (nextName === existingName && (!nextPhone || nextPhone === existingPhone)) {
        return; // Skip no-op write to preserve Firestore write quota
      }
      const updatePayload = serializeCustomerProfileUpdateForFirestore(
        {
          displayName: nextName,
          phone: nextPhone || undefined,
        },
        serverTimestamp()
      );
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload = serializeCustomerProfileCreateForFirestore(
        {
          uid,
          displayName: params.displayName || 'Pet Parent',
          email: params.email,
          phone: params.phone,
        },
        serverTimestamp()
      );
      await setDoc(ref, createPayload);
    }
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // Logged
    }
  }
}

// --- Clinic Appointments (/appointments) ---

export async function createFirestoreAppointment(
  booking: BookingConfirmation,
  userId?: string
): Promise<void> {
  const payload = serializeAppointmentCreateForFirestore(booking, serverTimestamp(), userId);
  const id = String(payload.id);
  const path = `appointments/${id}`;
  try {
    await setDoc(doc(db, 'appointments', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeFirestoreAppointments(
  onData: (appointments: ClinicAppointmentRecord[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'appointments'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => sanitizeFirestoreAppointment(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is ClinicAppointmentRecord => item !== null);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'appointments');
      } catch {
        // Logged
      }
    }
  );
}

export function subscribeCustomerAppointments(
  userId: string,
  onData: (appointments: ClinicAppointmentRecord[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeFirestoreId(userId, 'user');
  const q = query(collection(db, 'appointments'), where('userId', '==', safeUid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => sanitizeFirestoreAppointment(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is ClinicAppointmentRecord => item !== null)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'appointments');
      } catch {
        // Logged
      }
    }
  );
}

export async function updateFirestoreAppointmentStatus(params: {
  appointmentId: string;
  status: AppointmentStatus;
  staffNotes?: string;
  uid: string;
}): Promise<void> {
  const id = sanitizeFirestoreId(params.appointmentId, 'apt');
  const payload = serializeAppointmentUpdateForFirestore(
    params.status,
    params.staffNotes,
    params.uid,
    serverTimestamp()
  );
  const path = `appointments/${id}`;
  try {
    await updateDoc(doc(db, 'appointments', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreAppointment(appointmentId: string): Promise<void> {
  const id = sanitizeFirestoreId(appointmentId, 'apt');
  const path = `appointments/${id}`;
  try {
    await deleteDoc(doc(db, 'appointments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Store Pickup Orders (/orders) ---

export async function createFirestorePickupOrder(
  order: PickupOrder,
  userId?: string
): Promise<void> {
  const payload = serializeOrderCreateForFirestore(order, serverTimestamp(), userId);
  const id = String(payload.id);
  const path = `orders/${id}`;
  try {
    await setDoc(doc(db, 'orders', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeFirestorePickupOrders(
  onData: (orders: PickupOrder[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => sanitizeFirestorePickupOrder(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is PickupOrder => item !== null);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        // Logged
      }
    }
  );
}

export function subscribeCustomerPickupOrders(
  userId: string,
  onData: (orders: PickupOrder[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeFirestoreId(userId, 'user');
  const q = query(collection(db, 'orders'), where('userId', '==', safeUid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => sanitizeFirestorePickupOrder(d.id, d.data() as Record<string, unknown>))
        .filter((item): item is PickupOrder => item !== null)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch {
        // Logged
      }
    }
  );
}

export async function updateFirestorePickupOrderStatus(params: {
  orderId: string;
  status: PickupOrderStatus;
  staffNotes?: string;
  uid: string;
}): Promise<void> {
  const id = sanitizeFirestoreId(params.orderId, 'STP-ORDER').toUpperCase();
  const payload = serializeOrderUpdateForFirestore(
    params.status,
    params.staffNotes,
    params.uid,
    serverTimestamp()
  );
  const path = `orders/${id}`;
  try {
    await updateDoc(doc(db, 'orders', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestorePickupOrder(orderId: string): Promise<void> {
  const id = sanitizeFirestoreId(orderId, 'STP-ORDER').toUpperCase();
  const path = `orders/${id}`;
  try {
    await deleteDoc(doc(db, 'orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
