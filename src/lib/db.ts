import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AgentAvailabilityStatus,
  AgentPresence,
  AiProviderStyle,
  Attachment,
  CallLog,
  CallStatus,
  ComplianceSettings,
  Contact,
  ContactStatus,
  DialList,
  Estimate,
  EstimateLineItem,
  EstimateStatus,
  Job,
  JobPaymentStatus,
  JobStage,
  Lead,
  LeadStatus,
  OutcomeKey,
  PropertyDetails,
  PropertySaleRecord,
  RoofCondition,
  ScrapedCountyId,
  ScrapedPermitRecord,
  SmsAudienceFilter,
  SmsCampaign,
  SmsDeliveryMode,
  SmsMessage,
  SmsMessageStatus,
  SmsTemplate,
  SmsTemplateCategory,
  TradeId,
  UserProfile,
  UserRole,
  WorkspaceSetting,
} from '../types';

function toIso(val: unknown): string | undefined {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof val === 'string' ? val : undefined;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const clampStr = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);

const VALID_ROOF_CONDITIONS: RoofCondition[] = [
  'excellent',
  'good',
  'fair',
  'aging',
  'worn',
  'storm_damage',
  'needs_replacement',
];

function sanitizePropertyDetails(input?: PropertyDetails | null): PropertyDetails | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const out: PropertyDetails = {};
  const setStr = (k: keyof PropertyDetails, v: unknown, max = 200) => {
    const s = clampStr(v, max);
    if (s) (out as Record<string, unknown>)[k] = s;
  };
  const setNum = (k: keyof PropertyDetails, v: unknown) => {
    if (typeof v === 'number' && Number.isFinite(v)) {
      (out as Record<string, unknown>)[k] = v;
    }
  };
  const setBool = (k: keyof PropertyDetails, v: unknown) => {
    if (typeof v === 'boolean') (out as Record<string, unknown>)[k] = v;
  };

  setStr('propertyName', input.propertyName, 160);
  setStr('parcelId', input.parcelId, 80);
  setStr('county', input.county, 100);
  setStr('subdivision', input.subdivision, 140);
  setStr('propertyType', input.propertyType, 100);
  setStr('zoning', input.zoning, 80);

  setNum('assessedValue', input.assessedValue);
  setNum('marketValueNow', input.marketValueNow);
  setStr('purchaseDate', input.purchaseDate, 32);
  setStr('purchasedFrom', input.purchasedFrom, 160);
  setNum('purchasePrice', input.purchasePrice);
  setNum('estimatedEquity', input.estimatedEquity);
  setNum('mortgageBalance', input.mortgageBalance);
  setStr('mortgageLender', input.mortgageLender, 140);
  setNum('annualTaxes', input.annualTaxes);
  setBool('homesteadExempt', input.homesteadExempt);

  if (Array.isArray(input.saleHistory)) {
    const history: PropertySaleRecord[] = input.saleHistory
      .slice(0, 12)
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        date: clampStr(r.date, 32),
        price: typeof r.price === 'number' && Number.isFinite(r.price) ? r.price : 0,
        seller: clampStr(r.seller, 160),
        buyer: clampStr(r.buyer, 160),
        deedType: clampStr(r.deedType || 'Warranty Deed', 80),
      }));
    if (history.length > 0) out.saleHistory = history;
  }

  if (input.roofCondition && VALID_ROOF_CONDITIONS.includes(input.roofCondition)) {
    out.roofCondition = input.roofCondition;
  }
  setStr('roofMaterial', input.roofMaterial, 120);
  setNum('roofAgeYears', input.roofAgeYears);
  setStr('lastReroofDate', input.lastReroofDate, 64);
  setStr('lastReroofPermit', input.lastReroofPermit, 80);
  setNum('roofSqft', input.roofSqft);
  setNum('roofSquares', input.roofSquares);
  setStr('roofPitch', input.roofPitch, 60);
  setNum('estimatedReroofCost', input.estimatedReroofCost);
  setStr('stormExposure', input.stormExposure, 240);
  setStr('hailWindHistory', input.hailWindHistory, 240);
  setStr('visibleRoofNotes', input.visibleRoofNotes, 600);

  setNum('yearBuilt', input.yearBuilt);
  setNum('livingSqft', input.livingSqft);
  setNum('lotSizeSqft', input.lotSizeSqft);
  setNum('bedrooms', input.bedrooms);
  setNum('bathrooms', input.bathrooms);
  setNum('stories', input.stories);
  setStr('constructionType', input.constructionType, 120);
  setStr('garage', input.garage, 80);
  setBool('pool', input.pool);
  setBool('solarPanels', input.solarPanels);
  setStr('floodZone', input.floodZone, 100);
  setStr('hoaName', input.hoaName, 140);
  setNum('hoaFeeMonthly', input.hoaFeeMonthly);

  setStr('insuranceCarrier', input.insuranceCarrier, 140);
  setStr('insuranceRenewalMonth', input.insuranceRenewalMonth, 60);
  setBool('ownerOccupied', input.ownerOccupied);
  setNum('lengthOfOwnershipYears', input.lengthOfOwnershipYears);
  setStr('secondaryPhone', input.secondaryPhone, 40);

  return Object.keys(out).length > 0 ? out : undefined;
}

function parsePropertyDetails(raw: unknown): PropertyDetails | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return sanitizePropertyDetails(raw as PropertyDetails);
}

// -------- LISTS --------

export async function fetchLists(user: UserProfile): Promise<DialList[]> {
  const path = 'lists';
  try {
    const constraints: QueryConstraint[] = user.role === 'admin'
      ? [orderBy('createdAt', 'desc'), limit(50)]
      : [where('assignedTo', 'array-contains', user.uid), limit(50)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const items: DialList[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ''),
        fileName: String(x.fileName || ''),
        createdBy: String(x.createdBy || ''),
        createdByName: String(x.createdByName || ''),
        assignedTo: Array.isArray(x.assignedTo) ? x.assignedTo.map(String) : [],
        totalCount: Number(x.totalCount || 0),
        pendingCount: Number(x.pendingCount || 0),
        inProgressCount: Number(x.inProgressCount || 0),
        callbackCount: Number(x.callbackCount || 0),
        completedCount: Number(x.completedCount || 0),
        createdAt: toIso(x.createdAt),
        updatedAt: toIso(x.updatedAt),
      };
    });
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchListById(listId: string): Promise<DialList | null> {
  const path = `lists/${listId}`;
  try {
    const snap = await getDoc(doc(db, 'lists', listId));
    if (!snap.exists()) return null;
    const x = snap.data();
    return {
      id: snap.id,
      name: String(x.name || ''),
      fileName: String(x.fileName || ''),
      createdBy: String(x.createdBy || ''),
      createdByName: String(x.createdByName || ''),
      assignedTo: Array.isArray(x.assignedTo) ? x.assignedTo.map(String) : [],
      totalCount: Number(x.totalCount || 0),
      pendingCount: Number(x.pendingCount || 0),
      inProgressCount: Number(x.inProgressCount || 0),
      callbackCount: Number(x.callbackCount || 0),
      completedCount: Number(x.completedCount || 0),
      createdAt: toIso(x.createdAt),
      updatedAt: toIso(x.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export interface NewContactInput {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  property?: PropertyDetails;
  notes?: string;
}

export async function createDialListWithContacts(
  user: UserProfile,
  name: string,
  fileName: string,
  contacts: NewContactInput[]
): Promise<DialList> {
  const validContacts = contacts
    .map((c) => ({
      name: clampStr(c.name || 'Homeowner', 160),
      phone: clampStr(c.phone, 40),
      email: clampStr(c.email || '', 200),
      address: clampStr(c.address || '', 300),
      lat: typeof c.lat === 'number' ? c.lat : null,
      lng: typeof c.lng === 'number' ? c.lng : null,
      property: sanitizePropertyDetails(c.property),
      notes: clampStr(c.notes || '', 3000),
    }))
    .filter((c) => c.phone.length >= 3)
    .slice(0, 500);

  if (validContacts.length === 0) {
    throw new Error('No valid phone numbers found in this list.');
  }

  const listId = makeId('list');
  const listPath = `lists/${listId}`;
  try {
    await setDoc(doc(db, 'lists', listId), {
      name: clampStr(name || 'Untitled List', 160),
      fileName: clampStr(fileName || 'contacts.csv', 200),
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      assignedTo: [user.uid],
      totalCount: validContacts.length,
      pendingCount: validContacts.length,
      inProgressCount: 0,
      callbackCount: 0,
      completedCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Write contacts in chunks of 200
    for (let i = 0; i < validContacts.length; i += 200) {
      const chunk = validContacts.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const c of chunk) {
        const contactId = makeId('cnt');
        const cRef = doc(db, 'lists', listId, 'contacts', contactId);
        batch.set(cRef, {
          listId,
          name: c.name,
          phone: c.phone,
          email: c.email,
          address: c.address,
          ...(c.lat !== null && c.lng !== null ? { lat: c.lat, lng: c.lng } : {}),
          ...(c.property ? { property: c.property } : {}),
          status: 'pending',
          outcome: '',
          notes: c.notes,
          callbackAt: '',
          appointmentAt: '',
          attempts: 0,
          claimedBy: '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return {
      id: listId,
      name: clampStr(name || 'Untitled List', 160),
      fileName: clampStr(fileName || 'contacts.csv', 200),
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      assignedTo: [user.uid],
      totalCount: validContacts.length,
      pendingCount: validContacts.length,
      inProgressCount: 0,
      callbackCount: 0,
      completedCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, listPath);
  }
}

export async function assignListMembers(listId: string, assignedTo: string[]): Promise<void> {
  const path = `lists/${listId}`;
  try {
    await updateDoc(doc(db, 'lists', listId), {
      assignedTo: Array.from(new Set(assignedTo)).slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDialList(listId: string): Promise<void> {
  const path = `lists/${listId}`;
  try {
    const contactsSnap = await getDocs(query(collection(db, 'lists', listId, 'contacts'), limit(500)));
    for (let i = 0; i < contactsSnap.docs.length; i += 200) {
      const batch = writeBatch(db);
      for (const d of contactsSnap.docs.slice(i, i + 200)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'lists', listId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchListContacts(
  listId: string,
  statusFilter?: ContactStatus | ''
): Promise<Contact[]> {
  const path = `lists/${listId}/contacts`;
  try {
    const constraints: QueryConstraint[] = statusFilter
      ? [where('status', '==', statusFilter), limit(250)]
      : [limit(250)];
    const snap = await getDocs(query(collection(db, 'lists', listId, 'contacts'), ...constraints));
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        listId: String(x.listId || listId),
        name: String(x.name || ''),
        phone: String(x.phone || ''),
        email: String(x.email || ''),
        address: String(x.address || ''),
        lat: typeof x.lat === 'number' ? x.lat : null,
        lng: typeof x.lng === 'number' ? x.lng : null,
        property: parsePropertyDetails(x.property),
        status: (x.status || 'pending') as ContactStatus,
        outcome: String(x.outcome || ''),
        notes: String(x.notes || ''),
        callbackAt: String(x.callbackAt || ''),
        appointmentAt: String(x.appointmentAt || ''),
        attempts: Number(x.attempts || 0),
        claimedBy: String(x.claimedBy || ''),
        createdBy: String(x.createdBy || ''),
        createdAt: toIso(x.createdAt),
        updatedAt: toIso(x.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function requeueUnansweredContacts(listId: string): Promise<number> {
  const path = `lists/${listId}/contacts`;
  try {
    const contacts = await fetchListContacts(listId);
    const toReset = contacts.filter(
      (c) =>
        c.status === 'in_progress' ||
        (c.status === 'completed' && ['no_answer', 'busy', 'voicemail', ''].includes(c.outcome))
    );
    if (toReset.length === 0) return 0;

    let resetCompleted = 0;
    let resetInProgress = 0;
    for (let i = 0; i < toReset.length; i += 200) {
      const batch = writeBatch(db);
      for (const c of toReset.slice(i, i + 200)) {
        if (c.status === 'completed') resetCompleted++;
        if (c.status === 'in_progress') resetInProgress++;
        batch.update(doc(db, 'lists', listId, 'contacts', c.id), {
          status: 'pending',
          claimedBy: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await updateDoc(doc(db, 'lists', listId), {
      pendingCount: increment(toReset.length),
      completedCount: increment(-resetCompleted),
      inProgressCount: increment(-resetInProgress),
      updatedAt: serverTimestamp(),
    });
    return toReset.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -------- DIALER ENGINE (DNC GUARD, QUICK-ADD, CLAIM NEXT, DIAL NOW, DISPOSITION, SKIP) --------

export function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function fetchBlockedDncPhones(user: UserProfile): Promise<Set<string>> {
  const path = 'calls';
  try {
    const constraints: QueryConstraint[] = [];
    if (user.role !== 'admin') {
      constraints.push(where('agentId', '==', user.uid));
    }
    constraints.push(limit(150));
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const blocked = new Set<string>();
    for (const d of snap.docs) {
      const x = d.data();
      if (x.outcome === 'do_not_call') {
        const key = normalizePhone(String(x.to || ''));
        if (key.length >= 7) blocked.add(key);
      }
    }
    return blocked;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addContactToList(
  listId: string,
  user: UserProfile,
  input: NewContactInput
): Promise<Contact> {
  const cleanName = clampStr(input.name || 'Homeowner', 160);
  const cleanPhone = clampStr(input.phone, 40);
  if (cleanPhone.replace(/\D/g, '').length < 7) {
    throw new Error('Enter a valid phone number (at least 7 digits).');
  }
  const cleanEmail = clampStr(input.email || '', 200);
  const cleanAddress = clampStr(input.address || '', 300);
  const cleanProp = sanitizePropertyDetails(input.property);
  const contactId = makeId('cnt');
  const path = `lists/${listId}/contacts/${contactId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'lists', listId, 'contacts', contactId), {
      listId,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      address: cleanAddress,
      ...(typeof input.lat === 'number' && typeof input.lng === 'number'
        ? { lat: input.lat, lng: input.lng }
        : {}),
      ...(cleanProp ? { property: cleanProp } : {}),
      status: 'pending',
      outcome: '',
      notes: '',
      callbackAt: '',
      appointmentAt: '',
      attempts: 0,
      claimedBy: '',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'lists', listId), {
      totalCount: increment(1),
      pendingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      id: contactId,
      listId,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      address: cleanAddress,
      lat: typeof input.lat === 'number' ? input.lat : null,
      lng: typeof input.lng === 'number' ? input.lng : null,
      property: cleanProp,
      status: 'pending',
      outcome: '',
      notes: '',
      callbackAt: '',
      appointmentAt: '',
      attempts: 0,
      claimedBy: '',
      createdBy: user.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function appendContactsToList(
  listId: string,
  user: UserProfile,
  contacts: NewContactInput[]
): Promise<number> {
  const validContacts = contacts
    .map((c) => ({
      name: clampStr(c.name || 'Homeowner', 160),
      phone: clampStr(c.phone, 40),
      email: clampStr(c.email || '', 200),
      address: clampStr(c.address || '', 300),
      notes: clampStr(c.notes || '', 3000),
      lat: typeof c.lat === 'number' ? c.lat : null,
      lng: typeof c.lng === 'number' ? c.lng : null,
      property: sanitizePropertyDetails(c.property),
    }))
    .filter((c) => c.phone.length >= 3)
    .slice(0, 500);

  if (validContacts.length === 0) {
    throw new Error('No valid phone numbers found to append.');
  }

  const path = `lists/${listId}/contacts`;
  try {
    for (let i = 0; i < validContacts.length; i += 200) {
      const chunk = validContacts.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const c of chunk) {
        const contactId = makeId('cnt');
        batch.set(doc(db, 'lists', listId, 'contacts', contactId), {
          listId,
          name: c.name,
          phone: c.phone,
          email: c.email,
          address: c.address,
          ...(c.lat !== null && c.lng !== null ? { lat: c.lat, lng: c.lng } : {}),
          ...(c.property ? { property: c.property } : {}),
          status: 'pending',
          outcome: '',
          notes: c.notes,
          callbackAt: '',
          appointmentAt: '',
          attempts: 0,
          claimedBy: '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'lists', listId), {
        totalCount: increment(chunk.length),
        pendingCount: increment(chunk.length),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
    return validContacts.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function claimSpecificContact(
  list: DialList,
  contact: Contact,
  user: UserProfile,
  callerId: string
): Promise<{ contact: Contact; call: CallLog }> {
  const path = `lists/${list.id}/contacts/${contact.id}`;
  if (contact.status !== 'pending' && contact.status !== 'callback') {
    throw new Error('Only pending or callback contacts can be dialed directly from the queue.');
  }
  try {
    const prevStatus = contact.status;
    const callId = makeId('call');
    const batch = writeBatch(db);
    batch.update(doc(db, 'lists', list.id, 'contacts', contact.id), {
      status: 'in_progress',
      attempts: increment(1),
      claimedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'lists', list.id), {
      ...(prevStatus === 'pending' ? { pendingCount: increment(-1) } : { callbackCount: increment(-1) }),
      inProgressCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'calls', callId), {
      listId: list.id,
      listName: clampStr(list.name, 160),
      contactId: contact.id,
      contactName: clampStr(contact.name || contact.phone, 160),
      to: clampStr(contact.phone, 40),
      from: clampStr(callerId, 40),
      agentId: user.uid,
      agentName: clampStr(user.name, 120),
      status: 'ringing',
      duration: 0,
      outcome: '',
      notes: '',
      callbackAt: '',
      appointmentAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const claimedContact: Contact = {
      ...contact,
      status: 'in_progress',
      attempts: contact.attempts + 1,
      claimedBy: user.uid,
    };
    const call: CallLog = {
      id: callId,
      listId: list.id,
      listName: list.name,
      contactId: contact.id,
      contactName: contact.name || contact.phone,
      to: contact.phone,
      from: callerId,
      agentId: user.uid,
      agentName: user.name,
      status: 'ringing',
      duration: 0,
      outcome: '',
      notes: '',
      callbackAt: '',
      appointmentAt: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return { contact: claimedContact, call };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function claimNextContact(
  list: DialList,
  user: UserProfile,
  callerId: string,
  blockedPhones?: Set<string>
): Promise<{ contact: Contact | null; call: CallLog | null; skippedDnc: number }> {
  const path = `lists/${list.id}/contacts`;
  try {
    const isBlocked = (phone: string) => {
      if (!blockedPhones || blockedPhones.size === 0) return false;
      const key = normalizePhone(phone);
      return key.length >= 7 && blockedPhones.has(key);
    };

    // Priority: due callbacks first, then pending
    const cbSnap = await getDocs(
      query(collection(db, 'lists', list.id, 'contacts'), where('status', '==', 'callback'), limit(30))
    );
    const pendSnap = await getDocs(
      query(collection(db, 'lists', list.id, 'contacts'), where('status', '==', 'pending'), limit(30))
    );

    const now = Date.now();
    const dncToSuppress: Array<{ id: string; prevStatus: 'callback' | 'pending' }> = [];

    let targetDoc = cbSnap.docs.find((d) => {
      const data = d.data();
      const at = data.callbackAt;
      if (at) {
        const t = new Date(at).getTime();
        if (!Number.isNaN(t) && t > now) return false;
      }
      if (isBlocked(String(data.phone || ''))) {
        dncToSuppress.push({ id: d.id, prevStatus: 'callback' });
        return false;
      }
      return true;
    });
    let prevStatus: ContactStatus = 'callback';

    if (!targetDoc) {
      targetDoc = pendSnap.docs.find((d) => {
        const data = d.data();
        if (isBlocked(String(data.phone || ''))) {
          dncToSuppress.push({ id: d.id, prevStatus: 'pending' });
          return false;
        }
        return true;
      });
      prevStatus = 'pending';
    }

    if (!targetDoc && dncToSuppress.length === 0) {
      return { contact: null, call: null, skippedDnc: 0 };
    }

    const batch = writeBatch(db);
    let skippedPending = 0;
    let skippedCallback = 0;
    for (const s of dncToSuppress) {
      if (s.prevStatus === 'pending') skippedPending++;
      else skippedCallback++;
      batch.update(doc(db, 'lists', list.id, 'contacts', s.id), {
        status: 'completed',
        outcome: 'do_not_call',
        notes: 'Auto-suppressed by DNC Guard before dialing.',
        claimedBy: '',
        updatedAt: serverTimestamp(),
      });
    }

    if (!targetDoc) {
      batch.update(doc(db, 'lists', list.id), {
        pendingCount: increment(-skippedPending),
        callbackCount: increment(-skippedCallback),
        completedCount: increment(dncToSuppress.length),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { contact: null, call: null, skippedDnc: dncToSuppress.length };
    }

    const x = targetDoc.data();
    const contact: Contact = {
      id: targetDoc.id,
      listId: list.id,
      name: String(x.name || ''),
      phone: String(x.phone || ''),
      email: String(x.email || ''),
      address: String(x.address || ''),
      lat: typeof x.lat === 'number' ? x.lat : null,
      lng: typeof x.lng === 'number' ? x.lng : null,
      property: parsePropertyDetails(x.property),
      status: 'in_progress',
      outcome: String(x.outcome || ''),
      notes: String(x.notes || ''),
      callbackAt: String(x.callbackAt || ''),
      appointmentAt: String(x.appointmentAt || ''),
      attempts: Number(x.attempts || 0) + 1,
      claimedBy: user.uid,
      createdBy: String(x.createdBy || ''),
    };

    const callId = makeId('call');
    const pendingDelta = -skippedPending + (prevStatus === 'pending' ? -1 : 0);
    const callbackDelta = -skippedCallback + (prevStatus === 'callback' ? -1 : 0);

    batch.update(doc(db, 'lists', list.id, 'contacts', contact.id), {
      status: 'in_progress',
      attempts: increment(1),
      claimedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'lists', list.id), {
      ...(pendingDelta !== 0 ? { pendingCount: increment(pendingDelta) } : {}),
      ...(callbackDelta !== 0 ? { callbackCount: increment(callbackDelta) } : {}),
      ...(dncToSuppress.length > 0 ? { completedCount: increment(dncToSuppress.length) } : {}),
      inProgressCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'calls', callId), {
      listId: list.id,
      listName: clampStr(list.name, 160),
      contactId: contact.id,
      contactName: clampStr(contact.name || contact.phone, 160),
      to: clampStr(contact.phone, 40),
      from: clampStr(callerId, 40),
      agentId: user.uid,
      agentName: clampStr(user.name, 120),
      status: 'ringing',
      duration: 0,
      outcome: '',
      notes: '',
      callbackAt: '',
      appointmentAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const call: CallLog = {
      id: callId,
      listId: list.id,
      listName: list.name,
      contactId: contact.id,
      contactName: contact.name || contact.phone,
      to: contact.phone,
      from: callerId,
      agentId: user.uid,
      agentName: user.name,
      status: 'ringing',
      duration: 0,
      outcome: '',
      notes: '',
      callbackAt: '',
      appointmentAt: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return { contact, call, skippedDnc: dncToSuppress.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCallDisposition(params: {
  user: UserProfile;
  list: DialList;
  contact: Contact;
  call: CallLog;
  outcome: OutcomeKey;
  notes: string;
  duration: number;
  callbackAt?: string;
  appointmentAt?: string;
  callStatus?: CallStatus;
}): Promise<{ leadCreated: boolean }> {
  const { user, list, contact, call, outcome, notes, duration, callbackAt = '', appointmentAt = '', callStatus = 'completed' } = params;
  const path = `calls/${call.id}`;
  try {
    const nextContactStatus: ContactStatus = outcome === 'callback' ? 'callback' : 'completed';
    const cleanNotes = clampStr(notes, 3000);
    const cleanCb = clampStr(callbackAt, 64);
    const cleanAppt = clampStr(appointmentAt, 64);
    const safeDur = Math.max(0, Math.min(86400, Math.floor(duration)));

    const batch = writeBatch(db);
    batch.update(doc(db, 'calls', call.id), {
      status: callStatus,
      duration: safeDur,
      outcome,
      notes: cleanNotes,
      callbackAt: cleanCb,
      appointmentAt: cleanAppt,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'lists', list.id, 'contacts', contact.id), {
      status: nextContactStatus,
      outcome,
      notes: cleanNotes,
      callbackAt: cleanCb,
      appointmentAt: cleanAppt,
      claimedBy: '',
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'lists', list.id), {
      inProgressCount: increment(-1),
      ...(nextContactStatus === 'callback'
        ? { callbackCount: increment(1) }
        : { completedCount: increment(1) }),
      updatedAt: serverTimestamp(),
    });

    let leadCreated = false;
    if (outcome === 'interested' || outcome === 'appointment' || outcome === 'callback') {
      const leadId = makeId('lead');
      const leadStatus: LeadStatus =
        outcome === 'appointment' ? 'appointment' : outcome === 'callback' ? 'callback' : 'new';
      const cleanProp = sanitizePropertyDetails(contact.property);
      batch.set(doc(db, 'leads', leadId), {
        contactId: contact.id,
        listId: list.id,
        listName: clampStr(list.name, 160),
        name: clampStr(contact.name || contact.phone, 160),
        phone: clampStr(contact.phone, 40),
        email: clampStr(contact.email, 200),
        address: clampStr(contact.address, 300),
        ...(typeof contact.lat === 'number' && typeof contact.lng === 'number'
          ? { lat: contact.lat, lng: contact.lng }
          : {}),
        ...(cleanProp ? { property: cleanProp } : {}),
        status: leadStatus,
        outcome,
        notes: cleanNotes,
        callbackAt: cleanCb,
        appointmentAt: cleanAppt,
        agentId: user.uid,
        agentName: clampStr(user.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      leadCreated = true;
    }

    await batch.commit();
    return { leadCreated };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function skipActiveContact(list: DialList, contact: Contact, call: CallLog): Promise<void> {
  const path = `calls/${call.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'calls', call.id), {
      status: 'skipped',
      outcome: '',
      notes: 'Skipped by agent',
      duration: 0,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'lists', list.id, 'contacts', contact.id), {
      status: 'pending',
      claimedBy: '',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'lists', list.id), {
      inProgressCount: increment(-1),
      pendingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -------- CALLS --------

export async function fetchCalls(
  user: UserProfile,
  filters?: { agentId?: string; outcome?: string }
): Promise<CallLog[]> {
  const path = 'calls';
  try {
    const constraints: QueryConstraint[] = [];
    if (user.role !== 'admin') {
      constraints.push(where('agentId', '==', user.uid));
    } else if (filters?.agentId) {
      constraints.push(where('agentId', '==', filters.agentId));
    }
    constraints.push(limit(150));

    const snap = await getDocs(query(collection(db, path), ...constraints));
    let items: CallLog[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        listId: String(x.listId || ''),
        listName: String(x.listName || ''),
        contactId: String(x.contactId || ''),
        contactName: String(x.contactName || ''),
        to: String(x.to || ''),
        from: String(x.from || ''),
        agentId: String(x.agentId || ''),
        agentName: String(x.agentName || ''),
        status: (x.status || 'completed') as CallStatus,
        duration: Number(x.duration || 0),
        outcome: String(x.outcome || ''),
        notes: String(x.notes || ''),
        callbackAt: String(x.callbackAt || ''),
        appointmentAt: String(x.appointmentAt || ''),
        createdAt: toIso(x.createdAt),
        updatedAt: toIso(x.updatedAt),
      };
    });
    if (filters?.outcome) {
      items = items.filter((c) => c.outcome === filters.outcome);
    }
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// -------- LEADS --------

function mapLeadDoc(id: string, x: Record<string, unknown>): Lead {
  return {
    id,
    contactId: String(x.contactId || ''),
    listId: String(x.listId || ''),
    listName: String(x.listName || ''),
    name: String(x.name || ''),
    phone: String(x.phone || ''),
    email: String(x.email || ''),
    address: String(x.address || ''),
    lat: typeof x.lat === 'number' ? x.lat : null,
    lng: typeof x.lng === 'number' ? x.lng : null,
    property: parsePropertyDetails(x.property),
    status: (x.status || 'new') as LeadStatus,
    outcome: String(x.outcome || ''),
    notes: String(x.notes || ''),
    callbackAt: String(x.callbackAt || ''),
    appointmentAt: String(x.appointmentAt || ''),
    agentId: String(x.agentId || ''),
    agentName: String(x.agentName || ''),
    createdAt: toIso(x.createdAt),
    updatedAt: toIso(x.updatedAt),
  };
}

export async function fetchLeads(user: UserProfile, status?: LeadStatus | ''): Promise<Lead[]> {
  const path = 'leads';
  try {
    const constraints: QueryConstraint[] = [];
    if (user.role !== 'admin') {
      constraints.push(where('agentId', '==', user.uid));
    }
    constraints.push(limit(200));

    const snap = await getDocs(query(collection(db, path), ...constraints));
    let items: Lead[] = snap.docs.map((d) => mapLeadDoc(d.id, d.data() as Record<string, unknown>));
    if (status) {
      items = items.filter((l) => l.status === status);
    }
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeLeads(
  user: UserProfile,
  onData: (leads: Lead[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'leads';
  const constraints: QueryConstraint[] = [];
  if (user.role !== 'admin') {
    constraints.push(where('agentId', '==', user.uid));
  }
  constraints.push(limit(200));

  return onSnapshot(
    query(collection(db, path), ...constraints),
    (snap) => {
      const items = snap.docs
        .map((d) => mapLeadDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // logged by handleFirestoreError
        }
      }
    }
  );
}

export interface CreateLeadInput {
  name: string;
  phone: string;
  email?: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  status?: LeadStatus;
  outcome?: string;
  notes?: string;
  appointmentAt?: string;
  callbackAt?: string;
  listName?: string;
  property?: PropertyDetails;
}

export async function createLead(user: UserProfile, input: CreateLeadInput): Promise<Lead> {
  const leadId = makeId('lead');
  const contactId = makeId('cnt');
  const listId = 'map_direct';
  const path = `leads/${leadId}`;
  const cleanProp = sanitizePropertyDetails(input.property);
  const status: LeadStatus = input.status || 'new';
  try {
    await setDoc(doc(db, 'leads', leadId), {
      contactId,
      listId,
      listName: clampStr(input.listName || 'Live Territory Map', 160),
      name: clampStr(input.name || 'Homeowner', 160),
      phone: clampStr(input.phone, 40),
      email: clampStr(input.email || '', 200),
      address: clampStr(input.address || '', 300),
      ...(typeof input.lat === 'number' && typeof input.lng === 'number'
        ? { lat: input.lat, lng: input.lng }
        : {}),
      ...(cleanProp ? { property: cleanProp } : {}),
      status,
      outcome: clampStr(input.outcome || (status === 'appointment' ? 'appointment' : 'interested'), 40),
      notes: clampStr(input.notes || '', 3000),
      callbackAt: clampStr(input.callbackAt || '', 64),
      appointmentAt: clampStr(input.appointmentAt || '', 64),
      agentId: user.uid,
      agentName: clampStr(user.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: leadId,
      contactId,
      listId,
      listName: clampStr(input.listName || 'Live Territory Map', 160),
      name: clampStr(input.name || 'Homeowner', 160),
      phone: clampStr(input.phone, 40),
      email: clampStr(input.email || '', 200),
      address: clampStr(input.address || '', 300),
      lat: typeof input.lat === 'number' ? input.lat : null,
      lng: typeof input.lng === 'number' ? input.lng : null,
      property: cleanProp,
      status,
      outcome: clampStr(input.outcome || 'interested', 40),
      notes: clampStr(input.notes || '', 3000),
      callbackAt: clampStr(input.callbackAt || '', 64),
      appointmentAt: clampStr(input.appointmentAt || '', 64),
      agentId: user.uid,
      agentName: clampStr(user.name, 120),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateLead(
  leadId: string,
  patch: Partial<
    Pick<
      Lead,
      | 'status'
      | 'notes'
      | 'appointmentAt'
      | 'callbackAt'
      | 'agentId'
      | 'agentName'
      | 'lat'
      | 'lng'
      | 'name'
      | 'phone'
      | 'email'
      | 'address'
      | 'property'
    >
  >
): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 3000);
    if (patch.appointmentAt !== undefined) payload.appointmentAt = clampStr(patch.appointmentAt, 64);
    if (patch.callbackAt !== undefined) payload.callbackAt = clampStr(patch.callbackAt, 64);
    if (patch.agentId !== undefined) payload.agentId = patch.agentId;
    if (patch.agentName !== undefined) payload.agentName = clampStr(patch.agentName, 120);
    if (patch.name !== undefined) payload.name = clampStr(patch.name, 160);
    if (patch.phone !== undefined) payload.phone = clampStr(patch.phone, 40);
    if (patch.email !== undefined) payload.email = clampStr(patch.email, 200);
    if (patch.address !== undefined) payload.address = clampStr(patch.address, 300);
    if (typeof patch.lat === 'number') payload.lat = patch.lat;
    if (typeof patch.lng === 'number') payload.lng = patch.lng;
    if (patch.property !== undefined) {
      const clean = sanitizePropertyDetails(patch.property);
      if (clean) payload.property = clean;
    }
    await updateDoc(doc(db, 'leads', leadId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteLead(leadId: string): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- ATTACHMENTS --------

export async function fetchContactAttachments(
  user: UserProfile,
  contactId: string
): Promise<Attachment[]> {
  const path = 'attachments';
  try {
    const constraints: QueryConstraint[] =
      user.role === 'admin'
        ? [where('contactId', '==', contactId), limit(30)]
        : [where('uploadedBy', '==', user.uid), where('contactId', '==', contactId), limit(30)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        contactId: String(x.contactId || ''),
        fileName: String(x.fileName || ''),
        mimeType: String(x.mimeType || 'application/octet-stream'),
        size: Number(x.size || 0),
        dataUrl: String(x.dataUrl || ''),
        uploadedBy: String(x.uploadedBy || ''),
        uploadedByName: String(x.uploadedByName || ''),
        createdAt: toIso(x.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function uploadContactAttachment(
  user: UserProfile,
  contactId: string,
  file: File
): Promise<Attachment> {
  if (file.size > 240 * 1024) {
    throw new Error('Attachments must be 240 KB or smaller.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
  if (dataUrl.length > 345000) {
    throw new Error('Encoded file is too large for document storage.');
  }

  const id = makeId('att');
  const path = `attachments/${id}`;
  try {
    await setDoc(doc(db, 'attachments', id), {
      contactId,
      fileName: clampStr(file.name, 200),
      mimeType: clampStr(file.type || 'application/octet-stream', 120),
      size: Math.floor(file.size),
      dataUrl,
      uploadedBy: user.uid,
      uploadedByName: clampStr(user.name, 120),
      createdAt: serverTimestamp(),
    });
    return {
      id,
      contactId,
      fileName: clampStr(file.name, 200),
      mimeType: clampStr(file.type || 'application/octet-stream', 120),
      size: Math.floor(file.size),
      dataUrl,
      uploadedBy: user.uid,
      uploadedByName: clampStr(user.name, 120),
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteAttachment(id: string): Promise<void> {
  const path = `attachments/${id}`;
  try {
    await deleteDoc(doc(db, 'attachments', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- TEAM USERS --------

export async function fetchTeamUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        uid: String(x.uid || d.id),
        email: String(x.email || ''),
        name: String(x.name || ''),
        photoUrl: typeof x.photoUrl === 'string' ? x.photoUrl : undefined,
        role: x.role === 'admin' ? 'admin' : 'agent',
        suspended: Boolean(x.suspended),
        commissionRate: typeof x.commissionRate === 'number' ? x.commissionRate : undefined,
        createdAt: toIso(x.createdAt),
        updatedAt: toIso(x.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateTeamUser(
  uid: string,
  patch: { role?: UserRole; suspended?: boolean; commissionRate?: number }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeTeamUser(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- WORKSPACE SETTINGS --------

const DEFAULT_COMPLIANCE: ComplianceSettings = {
  callingHoursStart: '08:00',
  callingHoursEnd: '20:30',
  enforceDnc: true,
  requireRecordingConsent: true,
  smsOptOutFooter: true,
};

const DEFAULT_SETTINGS: WorkspaceSetting = {
  aiProvider: 'gemini_conversational',
  defaultCallerId: '+1 (813) 555-0194',
  callerIds: ['+1 (813) 555-0194', '+1 (407) 555-0148'],
  tradeId: 'roofing_solar',
  companyName: 'Renova Restoration & Roofing',
  compliance: DEFAULT_COMPLIANCE,
  updatedBy: '',
};

export async function fetchWorkspaceSettings(): Promise<WorkspaceSetting> {
  const path = 'workspaceSettings/config';
  try {
    const snap = await getDoc(doc(db, 'workspaceSettings', 'config'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    const x = snap.data();
    const rawComp = x.compliance && typeof x.compliance === 'object' ? (x.compliance as Record<string, unknown>) : null;
    return {
      aiProvider: x.aiProvider === 'gemini_concise' ? 'gemini_concise' : 'gemini_conversational',
      defaultCallerId: String(x.defaultCallerId || DEFAULT_SETTINGS.defaultCallerId),
      callerIds: Array.isArray(x.callerIds) ? x.callerIds.map(String) : DEFAULT_SETTINGS.callerIds,
      tradeId: typeof x.tradeId === 'string' ? (x.tradeId as TradeId) : 'roofing_solar',
      companyName: typeof x.companyName === 'string' && x.companyName ? x.companyName : DEFAULT_SETTINGS.companyName,
      compliance: rawComp
        ? {
            callingHoursStart: String(rawComp.callingHoursStart || '08:00'),
            callingHoursEnd: String(rawComp.callingHoursEnd || '20:30'),
            enforceDnc: rawComp.enforceDnc !== false,
            requireRecordingConsent: rawComp.requireRecordingConsent !== false,
            smsOptOutFooter: rawComp.smsOptOutFooter !== false,
          }
        : DEFAULT_COMPLIANCE,
      updatedBy: String(x.updatedBy || ''),
      updatedAt: toIso(x.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveWorkspaceSettings(
  user: UserProfile,
  next: {
    aiProvider: AiProviderStyle;
    defaultCallerId: string;
    callerIds: string[];
    tradeId?: TradeId;
    companyName?: string;
    compliance?: ComplianceSettings;
  }
): Promise<WorkspaceSetting> {
  const path = 'workspaceSettings/config';
  try {
    const cleanCallerIds = Array.from(new Set(next.callerIds.map((c) => clampStr(c, 40)).filter(Boolean))).slice(0, 20);
    const defaultId = clampStr(next.defaultCallerId || cleanCallerIds[0] || '', 40);
    const tradeId: TradeId = next.tradeId || 'roofing_solar';
    const companyName = clampStr(next.companyName || 'Renova Restoration & Roofing', 140);
    const compliance: ComplianceSettings = next.compliance || DEFAULT_COMPLIANCE;
    await setDoc(doc(db, 'workspaceSettings', 'config'), {
      aiProvider: next.aiProvider,
      defaultCallerId: defaultId,
      callerIds: cleanCallerIds,
      tradeId,
      companyName,
      compliance,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    return {
      aiProvider: next.aiProvider,
      defaultCallerId: defaultId,
      callerIds: cleanCallerIds,
      tradeId,
      companyName,
      compliance,
      updatedBy: user.uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// -------- EXPLICIT SAMPLE DATA HELPERS (USER-TRIGGERED ONLY) --------

export const SAMPLE_FLORIDA_CONTACTS: NewContactInput[] = [
  {
    name: 'Robert & Linda Callahan',
    phone: '+1 (813) 555-0142',
    email: 'rcallahan@example.com',
    address: '4120 W Bay to Bay Blvd, Tampa, FL 33629',
    lat: 27.9125,
    lng: -82.5129,
    property: {
      propertyName: 'Bayshore Estates Residence',
      parcelId: 'A-29-29-18-3N4-000001-00014.0',
      county: 'Hillsborough County',
      subdivision: 'Palma Ceia / Bayshore',
      propertyType: 'Single Family Residence',
      zoning: 'RS-60 Residential',
      assessedValue: 642000,
      marketValueNow: 785000,
      purchaseDate: '2014-05-19',
      purchasedFrom: 'Bayshore Coastal Holdings LLC',
      purchasePrice: 398000,
      estimatedEquity: 512000,
      mortgageBalance: 273000,
      mortgageLender: 'Chase Home Lending',
      annualTaxes: 9140,
      homesteadExempt: true,
      saleHistory: [
        { date: '2014-05-19', price: 398000, seller: 'Bayshore Coastal Holdings LLC', buyer: 'Robert & Linda Callahan', deedType: 'Warranty Deed' },
        { date: '2007-08-11', price: 335000, seller: 'Arthur & Evelyn Mercer', buyer: 'Bayshore Coastal Holdings LLC', deedType: 'Warranty Deed' },
      ],
      roofCondition: 'storm_damage',
      roofMaterial: 'Architectural Asphalt Shingle',
      roofAgeYears: 14,
      lastReroofDate: '2012-07-14',
      lastReroofPermit: 'BLD-2012-048291',
      roofSqft: 3180,
      roofSquares: 32,
      roofPitch: '6/12 Hip',
      estimatedReroofCost: 24800,
      stormExposure: 'High — Oct 2024 wind corridor (79 mph gusts)',
      hailWindHistory: '2 severe wind advisories in last 24 mo · 1.25" hail 1.8 mi NW',
      visibleRoofNotes: 'Creased tabs on SW slope, lifted ridge caps, visible granule loss in gutters.',
      yearBuilt: 1998,
      livingSqft: 2640,
      lotSizeSqft: 8450,
      bedrooms: 4,
      bathrooms: 3,
      stories: 2,
      constructionType: 'CBS Concrete Block & Stucco',
      garage: '2-Car Attached',
      pool: true,
      solarPanels: false,
      floodZone: 'Zone AE (FEMA)',
      hoaName: 'Palma Ceia Civic Assoc.',
      hoaFeeMonthly: 45,
      insuranceCarrier: 'Tower Hill Insurance',
      insuranceRenewalMonth: 'June 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 12,
      secondaryPhone: '+1 (813) 555-0199',
    },
  },
  {
    name: 'Denise Morales',
    phone: '+1 (813) 555-0178',
    email: 'dmorales@example.com',
    address: '2814 N Boulevard, Tampa, FL 33602',
    lat: 27.9684,
    lng: -82.4671,
    property: {
      propertyName: 'Riverside Heights Bungalow',
      parcelId: 'A-12-29-18-4G1-000004-00009.0',
      county: 'Hillsborough County',
      subdivision: 'Riverside Heights',
      propertyType: 'Single Family Residence',
      zoning: 'RS-50 Residential',
      assessedValue: 468000,
      marketValueNow: 562000,
      purchaseDate: '2017-10-06',
      purchasedFrom: 'Thomas R. & Diane Vance',
      purchasePrice: 312000,
      estimatedEquity: 328000,
      mortgageBalance: 234000,
      mortgageLender: 'Regions Bank Mortgage',
      annualTaxes: 6420,
      homesteadExempt: true,
      saleHistory: [
        { date: '2017-10-06', price: 312000, seller: 'Thomas R. & Diane Vance', buyer: 'Denise Morales', deedType: 'Warranty Deed' },
        { date: '2009-03-27', price: 194500, seller: 'Suncoast Residential Trust', buyer: 'Thomas R. & Diane Vance', deedType: 'Special Warranty Deed' },
      ],
      roofCondition: 'aging',
      roofMaterial: '3-Tab Asphalt Shingle',
      roofAgeYears: 15,
      lastReroofDate: '2011-04-02',
      lastReroofPermit: 'BLD-2011-019804',
      roofSqft: 2240,
      roofSquares: 23,
      roofPitch: '5/12 Gable',
      estimatedReroofCost: 17400,
      stormExposure: 'Moderate-High — Hillsborough River wind funnel',
      hailWindHistory: '1 tropical storm wind event (2024) · Heavy branch debris noted',
      visibleRoofNotes: 'Curling shingle edges on south gable, dark algae streaking near chimney flashing.',
      yearBuilt: 1986,
      livingSqft: 1920,
      lotSizeSqft: 6800,
      bedrooms: 3,
      bathrooms: 2,
      stories: 1,
      constructionType: 'Frame / Stucco Exterior',
      garage: '1-Car Attached + Carport',
      pool: false,
      solarPanels: false,
      floodZone: 'Zone X (Minimal)',
      hoaName: 'None',
      hoaFeeMonthly: 0,
      insuranceCarrier: 'Universal Property & Casualty',
      insuranceRenewalMonth: 'October 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 9,
    },
  },
  {
    name: 'Kenneth Hargrove',
    phone: '+1 (727) 555-0136',
    email: 'khargrove@example.com',
    address: '1540 Snell Isle Blvd NE, St. Petersburg, FL 33704',
    lat: 27.7978,
    lng: -82.6168,
    property: {
      propertyName: 'Snell Isle Waterfront Villa',
      parcelId: '08-31-17-83646-002-0110',
      county: 'Pinellas County',
      subdivision: 'Snell Isle Estates',
      propertyType: 'Mediterranean Villa',
      zoning: 'NS-2 Neighborhood Suburban',
      assessedValue: 1120000,
      marketValueNow: 1380000,
      purchaseDate: '2015-03-12',
      purchasedFrom: 'Snell Harbor Properties Inc.',
      purchasePrice: 745000,
      estimatedEquity: 960000,
      mortgageBalance: 420000,
      mortgageLender: 'Bank of America',
      annualTaxes: 15840,
      homesteadExempt: true,
      saleHistory: [
        { date: '2015-03-12', price: 745000, seller: 'Snell Harbor Properties Inc.', buyer: 'Kenneth Hargrove', deedType: 'Warranty Deed' },
        { date: '2011-11-30', price: 540000, seller: 'Estate of Walter Jenkins', buyer: 'Snell Harbor Properties Inc.', deedType: 'Personal Rep. Deed' },
      ],
      roofCondition: 'needs_replacement',
      roofMaterial: 'Spanish Barrel Clay Tile',
      roofAgeYears: 21,
      lastReroofDate: '2005-09-18',
      lastReroofPermit: 'PIN-2005-112940',
      roofSqft: 4450,
      roofSquares: 45,
      roofPitch: '7/12 Complex Hip',
      estimatedReroofCost: 48500,
      stormExposure: 'Severe — Coastal Tampa Bay Category 3 gust exposure',
      hailWindHistory: 'Multiple 85+ mph coastal gusts (2024) · Displaced valley tiles',
      visibleRoofNotes: 'Cracked & slipped clay tiles along east valley, underlayment nearing end of service life, insurer 4-point notice pending.',
      yearBuilt: 2005,
      livingSqft: 3680,
      lotSizeSqft: 11200,
      bedrooms: 4,
      bathrooms: 4,
      stories: 2,
      constructionType: 'CBS Concrete Block',
      garage: '3-Car Side-Entry',
      pool: true,
      solarPanels: false,
      floodZone: 'Zone AE (Coastal)',
      hoaName: 'Snell Isle Property Owners',
      hoaFeeMonthly: 85,
      insuranceCarrier: 'Citizens Property Insurance',
      insuranceRenewalMonth: 'March 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 11,
    },
  },
  {
    name: 'Patricia & Mark Henderson',
    phone: '+1 (407) 555-0164',
    email: 'phenderson@example.com',
    address: '925 E Marks St, Orlando, FL 32803',
    lat: 28.5564,
    lng: -81.3662,
    property: {
      propertyName: 'Colonialtown Park Craftsman',
      parcelId: '24-22-29-1512-04-120',
      county: 'Orange County',
      subdivision: 'Colonialtown North',
      propertyType: 'Single Family Residence',
      zoning: 'R-2A Residential',
      assessedValue: 515000,
      marketValueNow: 618000,
      purchaseDate: '2018-08-24',
      purchasedFrom: 'Gregory & Allison Wu',
      purchasePrice: 389000,
      estimatedEquity: 305000,
      mortgageBalance: 313000,
      mortgageLender: 'Rocket Mortgage',
      annualTaxes: 7190,
      homesteadExempt: true,
      saleHistory: [
        { date: '2018-08-24', price: 389000, seller: 'Gregory & Allison Wu', buyer: 'Patricia & Mark Henderson', deedType: 'Warranty Deed' },
        { date: '2013-06-05', price: 259000, seller: 'Central FL Rehab Group LLC', buyer: 'Gregory & Allison Wu', deedType: 'Warranty Deed' },
      ],
      roofCondition: 'worn',
      roofMaterial: 'Architectural Asphalt Shingle',
      roofAgeYears: 13,
      lastReroofDate: '2013-04-15',
      lastReroofPermit: 'ORL-2013-008742',
      roofSqft: 2680,
      roofSquares: 27,
      roofPitch: '6/12 Gable & Dormer',
      estimatedReroofCost: 20500,
      stormExposure: 'Moderate — Central FL hail & convective wind corridor',
      hailWindHistory: '1.5" hail core recorded May 2024 within 0.9 miles',
      visibleRoofNotes: 'Soft-metal vent dings likely from spring hail, heavy moss on shaded north dormer.',
      yearBuilt: 1994,
      livingSqft: 2290,
      lotSizeSqft: 7200,
      bedrooms: 3,
      bathrooms: 2.5,
      stories: 2,
      constructionType: 'CBS / Wood Second Story',
      garage: '2-Car Detached',
      pool: false,
      solarPanels: true,
      floodZone: 'Zone X (Minimal)',
      hoaName: 'None',
      hoaFeeMonthly: 0,
      insuranceCarrier: 'State Farm Florida',
      insuranceRenewalMonth: 'August 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 8,
    },
  },
  {
    name: 'Carlos Delgado',
    phone: '+1 (941) 555-0191',
    email: 'cdelgado@example.com',
    address: '1832 Morrill St, Sarasota, FL 34236',
    lat: 27.3342,
    lng: -82.5335,
    property: {
      propertyName: 'Laurel Park Courtyard Home',
      parcelId: '2027-14-0042',
      county: 'Sarasota County',
      subdivision: 'Laurel Park Historic',
      propertyType: 'Single Family Residence',
      zoning: 'RSF-3 Residential',
      assessedValue: 735000,
      marketValueNow: 895000,
      purchaseDate: '2016-02-11',
      purchasedFrom: 'Sarasota Heritage Builders LLC',
      purchasePrice: 495000,
      estimatedEquity: 590000,
      mortgageBalance: 305000,
      mortgageLender: 'Wells Fargo Home Mortgage',
      annualTaxes: 10280,
      homesteadExempt: true,
      saleHistory: [
        { date: '2016-02-11', price: 495000, seller: 'Sarasota Heritage Builders LLC', buyer: 'Carlos Delgado', deedType: 'Warranty Deed' },
      ],
      roofCondition: 'storm_damage',
      roofMaterial: 'Standing Seam Metal + Flat Rear Deck',
      roofAgeYears: 11,
      lastReroofDate: '2015-11-04',
      lastReroofPermit: 'SAR-2015-034199',
      roofSqft: 2940,
      roofSquares: 30,
      roofPitch: '4/12 Low-Slope + Flat TPO',
      estimatedReroofCost: 34200,
      stormExposure: 'High — Sarasota landfall corridor (90+ mph gusts)',
      hailWindHistory: 'Direct Hurricane Milton wind band Oct 2024 · Rear TPO seam uplift',
      visibleRoofNotes: 'Standing seam clips intact on main roof; rear flat TPO membrane ponding & lifted perimeter coping.',
      yearBuilt: 2015,
      livingSqft: 2480,
      lotSizeSqft: 6400,
      bedrooms: 3,
      bathrooms: 3,
      stories: 2,
      constructionType: 'CBS Concrete Block',
      garage: '2-Car Alley Entry',
      pool: true,
      solarPanels: false,
      floodZone: 'Zone X (Minimal)',
      hoaName: 'Laurel Park Neighborhood',
      hoaFeeMonthly: 30,
      insuranceCarrier: 'Heritage Property & Casualty',
      insuranceRenewalMonth: 'February 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 10,
    },
  },
  {
    name: 'Sharon Whitaker',
    phone: '+1 (727) 555-0123',
    email: 'swhitaker@example.com',
    address: '618 Drew St, Clearwater, FL 33755',
    lat: 27.9688,
    lng: -82.7966,
    property: {
      propertyName: 'Clearwater Harbor Residence',
      parcelId: '15-29-15-16236-001-0080',
      county: 'Pinellas County',
      subdivision: 'Downtown Clearwater East',
      propertyType: 'Single Family Residence',
      zoning: 'MDR Medium Density',
      assessedValue: 356000,
      marketValueNow: 429000,
      purchaseDate: '2012-11-15',
      purchasedFrom: 'Raymond & Carol Boone',
      purchasePrice: 178000,
      estimatedEquity: 358000,
      mortgageBalance: 71000,
      mortgageLender: 'Suncoast Credit Union',
      annualTaxes: 4820,
      homesteadExempt: true,
      saleHistory: [
        { date: '2012-11-15', price: 178000, seller: 'Raymond & Carol Boone', buyer: 'Sharon Whitaker', deedType: 'Warranty Deed' },
        { date: '2001-04-20', price: 112000, seller: 'Lillian K. Morris', buyer: 'Raymond & Carol Boone', deedType: 'Warranty Deed' },
      ],
      roofCondition: 'needs_replacement',
      roofMaterial: 'Architectural Asphalt Shingle',
      roofAgeYears: 17,
      lastReroofDate: '2009-06-09',
      lastReroofPermit: 'CLW-2009-004512',
      roofSqft: 2050,
      roofSquares: 21,
      roofPitch: '5/12 Hip',
      estimatedReroofCost: 15900,
      stormExposure: 'High — Pinellas coastal wind zone',
      hailWindHistory: '2 hurricane wind events (2024) · Missing ridge vent section',
      visibleRoofNotes: 'Insurance non-renewal letter due to 17-year roof age; exposed fiberglass mat on west slope.',
      yearBuilt: 1978,
      livingSqft: 1680,
      lotSizeSqft: 7500,
      bedrooms: 3,
      bathrooms: 2,
      stories: 1,
      constructionType: 'CBS Concrete Block',
      garage: '1-Car Attached',
      pool: false,
      solarPanels: false,
      floodZone: 'Zone X (Minimal)',
      hoaName: 'None',
      hoaFeeMonthly: 0,
      insuranceCarrier: 'Slide Insurance',
      insuranceRenewalMonth: 'May 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 14,
    },
  },
];

const EXTRA_TERRITORY_MAP_LEADS: Array<CreateLeadInput> = [
  {
    name: 'David & Michelle Navarro',
    phone: '+1 (863) 555-0188',
    email: 'dnavarro@example.com',
    address: '824 Hollingsworth Hill Ave, Lakeland, FL 33803',
    lat: 28.0209,
    lng: -81.9465,
    status: 'appointment',
    appointmentAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    notes: 'Both homeowners confirmed for inspection. Carrier requested roof certification before renewal.',
    listName: 'Central FL Storm Corridor',
    property: {
      propertyName: 'Lake Hollingsworth Estate',
      parcelId: '24-28-30-203500-001080',
      county: 'Polk County',
      subdivision: 'Lake Hollingsworth',
      propertyType: 'Single Family Residence',
      zoning: 'RA-1 Residential',
      assessedValue: 590000,
      marketValueNow: 715000,
      purchaseDate: '2016-09-29',
      purchasedFrom: 'Dr. Harold & Evelyn Brooks',
      purchasePrice: 415000,
      estimatedEquity: 465000,
      mortgageBalance: 250000,
      mortgageLender: 'Truist Mortgage',
      annualTaxes: 8210,
      homesteadExempt: true,
      saleHistory: [
        { date: '2016-09-29', price: 415000, seller: 'Dr. Harold & Evelyn Brooks', buyer: 'David & Michelle Navarro', deedType: 'Warranty Deed' },
        { date: '2004-07-14', price: 289000, seller: 'Polk Custom Homes Inc.', buyer: 'Dr. Harold & Evelyn Brooks', deedType: 'Warranty Deed' },
      ],
      roofCondition: 'aging',
      roofMaterial: 'Flat Concrete Tile',
      roofAgeYears: 16,
      lastReroofDate: '2010-05-19',
      lastReroofPermit: 'LAK-2010-011892',
      roofSqft: 3620,
      roofSquares: 37,
      roofPitch: '6/12 Hip',
      estimatedReroofCost: 36900,
      stormExposure: 'High — Polk County inland wind gust zone',
      hailWindHistory: 'Severe thunderstorm wind 72 mph (2024) · 1" hail (2023)',
      visibleRoofNotes: 'Several mortar-set ridge tiles loose; minor staining near lanai tie-in.',
      yearBuilt: 2004,
      livingSqft: 3040,
      lotSizeSqft: 12600,
      bedrooms: 4,
      bathrooms: 3.5,
      stories: 2,
      constructionType: 'CBS Concrete Block',
      garage: '2-Car Attached',
      pool: true,
      solarPanels: false,
      floodZone: 'Zone X (Minimal)',
      hoaName: 'Hollingsworth Shores HOA',
      hoaFeeMonthly: 65,
      insuranceCarrier: 'Security First Insurance',
      insuranceRenewalMonth: 'September 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 10,
    },
  },
  {
    name: 'Gregory & Tanya Kowalski',
    phone: '+1 (407) 555-0155',
    email: 'gkowalski@example.com',
    address: '1410 Genius Dr, Winter Park, FL 32789',
    lat: 28.5914,
    lng: -81.3396,
    status: 'callback',
    callbackAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    notes: 'Interested in upgrading aging shingle roof to standing seam metal with wind mitigation credits.',
    listName: 'Central FL Storm Corridor',
    property: {
      propertyName: 'Via Lugano Canopy Home',
      parcelId: '07-22-30-8912-00-210',
      county: 'Orange County',
      subdivision: 'Winter Park Windsong',
      propertyType: 'Executive Single Family',
      zoning: 'R-1A Residential',
      assessedValue: 965000,
      marketValueNow: 1190000,
      purchaseDate: '2019-04-08',
      purchasedFrom: 'Windsong Luxury Homes LLC',
      purchasePrice: 820000,
      estimatedEquity: 545000,
      mortgageBalance: 645000,
      mortgageLender: 'JPMorgan Private Bank',
      annualTaxes: 14120,
      homesteadExempt: true,
      saleHistory: [
        { date: '2019-04-08', price: 820000, seller: 'Windsong Luxury Homes LLC', buyer: 'Gregory & Tanya Kowalski', deedType: 'Warranty Deed' },
        { date: '2013-02-18', price: 610000, seller: 'Jonathan & Claire Mercer', buyer: 'Windsong Luxury Homes LLC', deedType: 'Warranty Deed' },
      ],
      roofCondition: 'fair',
      roofMaterial: 'Designer Architectural Shingle',
      roofAgeYears: 10,
      lastReroofDate: '2016-03-11',
      lastReroofPermit: 'WP-2016-002914',
      roofSqft: 4120,
      roofSquares: 42,
      roofPitch: '8/12 Steep Hip',
      estimatedReroofCost: 42500,
      stormExposure: 'Moderate — Heavy oak canopy limb-strike risk',
      hailWindHistory: '1.25" hail swath (2024) · Wind gusts 64 mph',
      visibleRoofNotes: 'Heavy oak leaf buildup in valleys; homeowner wants metal upgrade quote for insurance savings.',
      yearBuilt: 2006,
      livingSqft: 3520,
      lotSizeSqft: 10800,
      bedrooms: 4,
      bathrooms: 4,
      stories: 2,
      constructionType: 'CBS Concrete Block & Stucco',
      garage: '3-Car Attached',
      pool: true,
      solarPanels: true,
      floodZone: 'Zone X (Minimal)',
      hoaName: 'Windsong Winter Park HOA',
      hoaFeeMonthly: 185,
      insuranceCarrier: 'Chubb Personal Risk',
      insuranceRenewalMonth: 'April 2027',
      ownerOccupied: true,
      lengthOfOwnershipYears: 7,
    },
  },
];

export async function loadSampleTerritoryLeads(user: UserProfile): Promise<number> {
  const sampleSeeds: CreateLeadInput[] = [
    ...SAMPLE_FLORIDA_CONTACTS.map((c, idx): CreateLeadInput => {
      const statuses: LeadStatus[] = ['appointment', 'new', 'needs_replacement' as LeadStatus, 'callback', 'contacted', 'new'];
      const status: LeadStatus =
        idx === 0 ? 'appointment' : idx === 2 ? 'appointment' : idx === 3 ? 'callback' : idx === 4 ? 'contacted' : 'new';
      return {
        name: c.name,
        phone: c.phone,
        email: c.email,
        address: c.address || '',
        lat: c.lat,
        lng: c.lng,
        status: statuses[idx] === ('needs_replacement' as LeadStatus) ? 'appointment' : status,
        appointmentAt:
          status === 'appointment'
            ? new Date(Date.now() + (idx + 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)
            : '',
        callbackAt:
          status === 'callback'
            ? new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString().slice(0, 16)
            : '',
        notes:
          c.property?.visibleRoofNotes ||
          'Homeowner requested complimentary roof & wind-mitigation evaluation.',
        listName: 'Florida Territory Sample',
        property: c.property,
      };
    }),
    ...EXTRA_TERRITORY_MAP_LEADS,
  ];

  let created = 0;
  for (const item of sampleSeeds) {
    await createLead(user, item);
    created++;
  }
  return created;
}

// -------- MASS SMS MARKETING CAMPAIGNS & TEMPLATES --------

export async function fetchSmsCampaigns(user: UserProfile): Promise<SmsCampaign[]> {
  const path = 'smsCampaigns';
  try {
    const constraints: QueryConstraint[] =
      user.role === 'admin'
        ? [limit(80)]
        : [where('createdBy', '==', user.uid), limit(80)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const items: SmsCampaign[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ''),
        listId: String(x.listId || ''),
        listName: String(x.listName || ''),
        audienceFilter: (x.audienceFilter || 'all') as SmsAudienceFilter,
        fromNumber: String(x.fromNumber || ''),
        messageTemplate: String(x.messageTemplate || ''),
        deliveryMode: (x.deliveryMode || 'simulated') as SmsDeliveryMode,
        status: x.status === 'sending' ? 'sending' : 'completed',
        totalRecipients: Number(x.totalRecipients || 0),
        sentCount: Number(x.sentCount || 0),
        failedCount: Number(x.failedCount || 0),
        skippedDncCount: Number(x.skippedDncCount || 0),
        createdBy: String(x.createdBy || ''),
        createdByName: String(x.createdByName || ''),
        createdAt: toIso(x.createdAt),
        updatedAt: toIso(x.updatedAt),
      };
    });
    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchCampaignMessages(campaignId: string): Promise<SmsMessage[]> {
  const path = `smsCampaigns/${campaignId}/messages`;
  try {
    const snap = await getDocs(query(collection(db, 'smsCampaigns', campaignId, 'messages'), limit(300)));
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        campaignId: String(x.campaignId || campaignId),
        contactId: String(x.contactId || ''),
        contactName: String(x.contactName || ''),
        to: String(x.to || ''),
        body: String(x.body || ''),
        status: (x.status || 'simulated') as SmsMessageStatus,
        providerSid: String(x.providerSid || ''),
        errorMessage: String(x.errorMessage || ''),
        createdBy: String(x.createdBy || ''),
        createdAt: toIso(x.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function recordSmsCampaign(params: {
  user: UserProfile;
  name: string;
  listId: string;
  listName: string;
  audienceFilter: SmsAudienceFilter;
  fromNumber: string;
  messageTemplate: string;
  deliveryMode: SmsDeliveryMode;
  skippedDncCount: number;
  messages: Array<{
    contactId: string;
    contactName: string;
    to: string;
    body: string;
    status: SmsMessageStatus;
    providerSid: string;
    errorMessage: string;
  }>;
}): Promise<SmsCampaign> {
  const campaignId = makeId('sms');
  const path = `smsCampaigns/${campaignId}`;
  const sentCount = params.messages.filter(
    (m) => m.status === 'queued' || m.status === 'sent' || m.status === 'simulated'
  ).length;
  const failedCount = params.messages.filter((m) => m.status === 'failed').length;

  try {
    await setDoc(doc(db, 'smsCampaigns', campaignId), {
      name: clampStr(params.name || 'SMS Campaign', 160),
      listId: clampStr(params.listId, 128),
      listName: clampStr(params.listName || 'Audience', 160),
      audienceFilter: params.audienceFilter,
      fromNumber: clampStr(params.fromNumber, 40),
      messageTemplate: clampStr(params.messageTemplate, 1000),
      deliveryMode: params.deliveryMode,
      status: 'completed',
      totalRecipients: params.messages.length,
      sentCount,
      failedCount,
      skippedDncCount: Math.max(0, Math.floor(params.skippedDncCount)),
      createdBy: params.user.uid,
      createdByName: clampStr(params.user.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let i = 0; i < params.messages.length; i += 200) {
      const batch = writeBatch(db);
      for (const m of params.messages.slice(i, i + 200)) {
        const msgId = makeId('msg');
        batch.set(doc(db, 'smsCampaigns', campaignId, 'messages', msgId), {
          campaignId,
          contactId: clampStr(m.contactId || makeId('rcp'), 128),
          contactName: clampStr(m.contactName, 160),
          to: clampStr(m.to, 40),
          body: clampStr(m.body, 1200),
          status: m.status,
          providerSid: clampStr(m.providerSid, 128),
          errorMessage: clampStr(m.errorMessage, 300),
          createdBy: params.user.uid,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return {
      id: campaignId,
      name: clampStr(params.name || 'SMS Campaign', 160),
      listId: clampStr(params.listId, 128),
      listName: clampStr(params.listName || 'Audience', 160),
      audienceFilter: params.audienceFilter,
      fromNumber: clampStr(params.fromNumber, 40),
      messageTemplate: clampStr(params.messageTemplate, 1000),
      deliveryMode: params.deliveryMode,
      status: 'completed',
      totalRecipients: params.messages.length,
      sentCount,
      failedCount,
      skippedDncCount: Math.max(0, Math.floor(params.skippedDncCount)),
      createdBy: params.user.uid,
      createdByName: clampStr(params.user.name, 120),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSmsCampaign(campaignId: string): Promise<void> {
  const path = `smsCampaigns/${campaignId}`;
  try {
    const msgs = await getDocs(query(collection(db, 'smsCampaigns', campaignId, 'messages'), limit(300)));
    for (let i = 0; i < msgs.docs.length; i += 200) {
      const batch = writeBatch(db);
      for (const d of msgs.docs.slice(i, i + 200)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'smsCampaigns', campaignId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchSmsTemplates(user: UserProfile): Promise<SmsTemplate[]> {
  const path = 'smsTemplates';
  try {
    const constraints: QueryConstraint[] =
      user.role === 'admin'
        ? [limit(50)]
        : [where('createdBy', '==', user.uid), limit(50)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ''),
        category: (x.category || 'storm_alert') as SmsTemplateCategory,
        body: String(x.body || ''),
        createdBy: String(x.createdBy || ''),
        createdByName: String(x.createdByName || ''),
        createdAt: toIso(x.createdAt),
        updatedAt: toIso(x.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSmsTemplate(
  user: UserProfile,
  input: { name: string; category: SmsTemplateCategory; body: string }
): Promise<SmsTemplate> {
  const id = makeId('tpl');
  const path = `smsTemplates/${id}`;
  try {
    await setDoc(doc(db, 'smsTemplates', id), {
      name: clampStr(input.name, 120),
      category: input.category,
      body: clampStr(input.body, 1000),
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      name: clampStr(input.name, 120),
      category: input.category,
      body: clampStr(input.body, 1000),
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSmsTemplate(templateId: string): Promise<void> {
  const path = `smsTemplates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'smsTemplates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- ESTIMATES & PROPOSALS --------

function sanitizeLineItems(items: EstimateLineItem[]): EstimateLineItem[] {
  return (Array.isArray(items) ? items : [])
    .slice(0, 40)
    .map((it) => ({
      description: clampStr(it.description || 'Service line item', 200),
      qty: Number.isFinite(Number(it.qty)) && Number(it.qty) > 0 ? Number(it.qty) : 1,
      unit: clampStr(it.unit || 'Job', 24),
      unitPrice: Number.isFinite(Number(it.unitPrice)) && Number(it.unitPrice) >= 0 ? Number(it.unitPrice) : 0,
    }));
}

export async function fetchEstimates(user: UserProfile): Promise<Estimate[]> {
  const path = 'estimates';
  try {
    const constraints: QueryConstraint[] =
      user.role === 'admin' ? [limit(150)] : [where('createdBy', '==', user.uid), limit(150)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          leadId: String(x.leadId || ''),
          leadName: String(x.leadName || ''),
          address: String(x.address || ''),
          tradeId: (String(x.tradeId || 'roofing_solar') as TradeId),
          title: String(x.title || ''),
          lineItems: sanitizeLineItems(Array.isArray(x.lineItems) ? (x.lineItems as EstimateLineItem[]) : []),
          subtotal: Number(x.subtotal || 0),
          taxRate: Number(x.taxRate || 0),
          total: Number(x.total || 0),
          depositAmount: Number(x.depositAmount || 0),
          depositPaid: Boolean(x.depositPaid),
          status: (x.status || 'draft') as EstimateStatus,
          signedBy: String(x.signedBy || ''),
          signedAt: String(x.signedAt || ''),
          notes: String(x.notes || ''),
          createdBy: String(x.createdBy || ''),
          createdByName: String(x.createdByName || ''),
          createdAt: toIso(x.createdAt),
          updatedAt: toIso(x.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createEstimate(
  user: UserProfile,
  input: {
    leadId?: string;
    leadName: string;
    address?: string;
    tradeId: TradeId;
    title: string;
    lineItems: EstimateLineItem[];
    taxRate: number;
    depositAmount: number;
    notes?: string;
    status?: EstimateStatus;
  }
): Promise<Estimate> {
  const id = makeId('est');
  const path = `estimates/${id}`;
  const cleanItems = sanitizeLineItems(input.lineItems);
  const subtotal = Math.round(cleanItems.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 100) / 100;
  const taxRate = Math.max(0, Math.min(50, Number(input.taxRate) || 0));
  const total = Math.round(subtotal * (1 + taxRate / 100) * 100) / 100;
  const depositAmount = Math.max(0, Math.round((Number(input.depositAmount) || 0) * 100) / 100);
  const status: EstimateStatus = input.status || 'draft';

  try {
    await setDoc(doc(db, 'estimates', id), {
      leadId: clampStr(input.leadId || '', 128),
      leadName: clampStr(input.leadName || 'Customer', 160),
      address: clampStr(input.address || '', 300),
      tradeId: input.tradeId,
      title: clampStr(input.title || 'Service Proposal', 180),
      lineItems: cleanItems,
      subtotal,
      taxRate,
      total,
      depositAmount,
      depositPaid: false,
      status,
      signedBy: '',
      signedAt: '',
      notes: clampStr(input.notes || '', 2000),
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      leadId: clampStr(input.leadId || '', 128),
      leadName: clampStr(input.leadName || 'Customer', 160),
      address: clampStr(input.address || '', 300),
      tradeId: input.tradeId,
      title: clampStr(input.title || 'Service Proposal', 180),
      lineItems: cleanItems,
      subtotal,
      taxRate,
      total,
      depositAmount,
      depositPaid: false,
      status,
      signedBy: '',
      signedAt: '',
      notes: clampStr(input.notes || '', 2000),
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateEstimate(
  estimateId: string,
  patch: Partial<
    Pick<
      Estimate,
      'status' | 'depositPaid' | 'signedBy' | 'signedAt' | 'notes' | 'title' | 'lineItems' | 'taxRate' | 'depositAmount'
    >
  >
): Promise<void> {
  const path = `estimates/${estimateId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.depositPaid !== undefined) payload.depositPaid = Boolean(patch.depositPaid);
    if (patch.signedBy !== undefined) payload.signedBy = clampStr(patch.signedBy, 160);
    if (patch.signedAt !== undefined) payload.signedAt = clampStr(patch.signedAt, 64);
    if (patch.notes !== undefined) payload.notes = clampStr(patch.notes, 2000);
    if (patch.title !== undefined) payload.title = clampStr(patch.title, 180);
    if (patch.depositAmount !== undefined) payload.depositAmount = Math.max(0, Number(patch.depositAmount) || 0);
    if (patch.lineItems !== undefined) {
      const cleanItems = sanitizeLineItems(patch.lineItems);
      const subtotal = Math.round(cleanItems.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 100) / 100;
      const taxRate = Math.max(0, Math.min(50, Number(patch.taxRate ?? 0)));
      payload.lineItems = cleanItems;
      payload.subtotal = subtotal;
      payload.taxRate = taxRate;
      payload.total = Math.round(subtotal * (1 + taxRate / 100) * 100) / 100;
    }
    await updateDoc(doc(db, 'estimates', estimateId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteEstimate(estimateId: string): Promise<void> {
  const path = `estimates/${estimateId}`;
  try {
    await deleteDoc(doc(db, 'estimates', estimateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- PROJECTS & FIELD JOBS --------

export async function fetchJobs(user: UserProfile): Promise<Job[]> {
  const path = 'jobs';
  try {
    const constraints: QueryConstraint[] =
      user.role === 'admin' ? [limit(150)] : [where('createdBy', '==', user.uid), limit(150)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          leadId: String(x.leadId || ''),
          estimateId: String(x.estimateId || ''),
          customerName: String(x.customerName || ''),
          address: String(x.address || ''),
          tradeId: (String(x.tradeId || 'roofing_solar') as TradeId),
          title: String(x.title || ''),
          stage: (x.stage || 'scheduled') as JobStage,
          scheduledDate: String(x.scheduledDate || ''),
          assignedToName: String(x.assignedToName || ''),
          crewNotes: String(x.crewNotes || ''),
          jobValue: Number(x.jobValue || 0),
          commissionRate: Number(x.commissionRate || 0),
          commissionAmount: Number(x.commissionAmount || 0),
          paymentStatus: (x.paymentStatus || 'unpaid') as JobPaymentStatus,
          progressPct: Math.max(0, Math.min(100, Math.floor(Number(x.progressPct || 0)))),
          createdBy: String(x.createdBy || ''),
          createdByName: String(x.createdByName || ''),
          createdAt: toIso(x.createdAt),
          updatedAt: toIso(x.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createJob(
  user: UserProfile,
  input: {
    leadId?: string;
    estimateId?: string;
    customerName: string;
    address?: string;
    tradeId: TradeId;
    title: string;
    stage?: JobStage;
    scheduledDate?: string;
    assignedToName?: string;
    crewNotes?: string;
    jobValue: number;
    commissionRate: number;
    paymentStatus?: JobPaymentStatus;
    progressPct?: number;
  }
): Promise<Job> {
  const id = makeId('job');
  const path = `jobs/${id}`;
  const jobValue = Math.max(0, Math.round((Number(input.jobValue) || 0) * 100) / 100);
  const commissionRate = Math.max(0, Math.min(100, Number(input.commissionRate) || 0));
  const commissionAmount = Math.round(((jobValue * commissionRate) / 100) * 100) / 100;
  const stage: JobStage = input.stage || 'scheduled';
  const paymentStatus: JobPaymentStatus = input.paymentStatus || 'unpaid';
  const progressPct = Math.max(0, Math.min(100, Math.floor(Number(input.progressPct ?? 15))));

  try {
    await setDoc(doc(db, 'jobs', id), {
      leadId: clampStr(input.leadId || '', 128),
      estimateId: clampStr(input.estimateId || '', 128),
      customerName: clampStr(input.customerName || 'Customer', 160),
      address: clampStr(input.address || '', 300),
      tradeId: input.tradeId,
      title: clampStr(input.title || 'Field Project', 180),
      stage,
      scheduledDate: clampStr(input.scheduledDate || '', 64),
      assignedToName: clampStr(input.assignedToName || user.name, 120),
      crewNotes: clampStr(input.crewNotes || '', 2000),
      jobValue,
      commissionRate,
      commissionAmount,
      paymentStatus,
      progressPct,
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      leadId: clampStr(input.leadId || '', 128),
      estimateId: clampStr(input.estimateId || '', 128),
      customerName: clampStr(input.customerName || 'Customer', 160),
      address: clampStr(input.address || '', 300),
      tradeId: input.tradeId,
      title: clampStr(input.title || 'Field Project', 180),
      stage,
      scheduledDate: clampStr(input.scheduledDate || '', 64),
      assignedToName: clampStr(input.assignedToName || user.name, 120),
      crewNotes: clampStr(input.crewNotes || '', 2000),
      jobValue,
      commissionRate,
      commissionAmount,
      paymentStatus,
      progressPct,
      createdBy: user.uid,
      createdByName: clampStr(user.name, 120),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateJob(
  jobId: string,
  patch: Partial<
    Pick<
      Job,
      'stage' | 'scheduledDate' | 'assignedToName' | 'crewNotes' | 'paymentStatus' | 'progressPct' | 'jobValue' | 'commissionRate'
    >
  >
): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.stage !== undefined) payload.stage = patch.stage;
    if (patch.scheduledDate !== undefined) payload.scheduledDate = clampStr(patch.scheduledDate, 64);
    if (patch.assignedToName !== undefined) payload.assignedToName = clampStr(patch.assignedToName, 120);
    if (patch.crewNotes !== undefined) payload.crewNotes = clampStr(patch.crewNotes, 2000);
    if (patch.paymentStatus !== undefined) payload.paymentStatus = patch.paymentStatus;
    if (patch.progressPct !== undefined) {
      payload.progressPct = Math.max(0, Math.min(100, Math.floor(Number(patch.progressPct) || 0)));
    }
    if (patch.jobValue !== undefined) {
      payload.jobValue = Math.max(0, Number(patch.jobValue) || 0);
    }
    if (patch.commissionRate !== undefined) {
      payload.commissionRate = Math.max(0, Math.min(100, Number(patch.commissionRate) || 0));
    }
    if (patch.jobValue !== undefined && patch.commissionRate !== undefined) {
      payload.commissionAmount =
        Math.round(((Number(payload.jobValue) * Number(payload.commissionRate)) / 100) * 100) / 100;
    }
    await updateDoc(doc(db, 'jobs', jobId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteJob(jobId: string): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await deleteDoc(doc(db, 'jobs', jobId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- REAL-TIME LIVE OPERATIONS (ACTIVE CALLS, QUEUES, AGENT PRESENCE) --------

export async function markCallInProgress(callId: string): Promise<void> {
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status: 'in_progress',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function forceCloseStuckCall(call: CallLog): Promise<void> {
  const path = `calls/${call.id}`;
  try {
    await updateDoc(doc(db, 'calls', call.id), {
      status: 'no_answer',
      outcome: call.outcome || 'no_answer',
      notes: call.notes
        ? `${call.notes} · Closed from Live Operations.`
        : 'Closed from Live Operations monitor.',
      duration: Math.max(0, Math.floor(call.duration || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export interface AgentPresencePatch {
  status: AgentAvailabilityStatus;
  activeCallId?: string;
  activeContactName?: string;
  activePhone?: string;
  activeListName?: string;
  activeLineCount?: number;
  dialMode?: '' | 'predictive' | 'progressive' | 'preview';
}

export async function upsertAgentPresence(
  user: UserProfile,
  patch: AgentPresencePatch
): Promise<void> {
  const path = `agentPresence/${user.uid}`;
  try {
    const safeLines = Math.max(0, Math.min(4, Math.floor(patch.activeLineCount ?? 0)));
    const safeMode: '' | 'predictive' | 'progressive' | 'preview' =
      patch.dialMode === 'predictive' ||
      patch.dialMode === 'progressive' ||
      patch.dialMode === 'preview'
        ? patch.dialMode
        : '';
    await setDoc(doc(db, 'agentPresence', user.uid), {
      uid: user.uid,
      name: clampStr(user.name || user.email || 'Agent', 120),
      role: user.role === 'admin' ? 'admin' : 'agent',
      status: patch.status,
      activeCallId: clampStr(patch.activeCallId || '', 128),
      activeContactName: clampStr(patch.activeContactName || '', 160),
      activePhone: clampStr(patch.activePhone || '', 40),
      activeListName: clampStr(patch.activeListName || '', 160),
      activeLineCount: safeLines,
      dialMode: safeMode,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function mapPresenceDoc(id: string, x: Record<string, unknown>): AgentPresence {
  const rawStatus = String(x.status || 'offline');
  const status: AgentAvailabilityStatus =
    rawStatus === 'available' ||
    rawStatus === 'ringing' ||
    rawStatus === 'on_call' ||
    rawStatus === 'wrap_up' ||
    rawStatus === 'break' ||
    rawStatus === 'offline'
      ? rawStatus
      : 'offline';
  const rawMode = String(x.dialMode || '');
  const dialMode: '' | 'predictive' | 'progressive' | 'preview' =
    rawMode === 'predictive' || rawMode === 'progressive' || rawMode === 'preview' ? rawMode : '';
  return {
    uid: String(x.uid || id),
    name: String(x.name || 'Agent'),
    role: x.role === 'admin' ? 'admin' : 'agent',
    status,
    activeCallId: String(x.activeCallId || ''),
    activeContactName: String(x.activeContactName || ''),
    activePhone: String(x.activePhone || ''),
    activeListName: String(x.activeListName || ''),
    activeLineCount: Math.max(0, Math.min(4, Number(x.activeLineCount || 0))),
    dialMode,
    updatedAt: toIso(x.updatedAt),
  };
}

export function subscribeAgentPresence(
  user: UserProfile,
  onData: (rows: AgentPresence[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (user.role === 'admin') {
    const path = 'agentPresence';
    return onSnapshot(
      query(collection(db, path), limit(100)),
      (snap) => {
        const items = snap.docs
          .map((d) => mapPresenceDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        onData(items);
      },
      (err) => {
        if (onError) onError(err);
        else {
          try {
            handleFirestoreError(err, OperationType.LIST, path);
          } catch {
            // logged
          }
        }
      }
    );
  }
  const path = `agentPresence/${user.uid}`;
  return onSnapshot(
    doc(db, 'agentPresence', user.uid),
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      onData([mapPresenceDoc(snap.id, snap.data() as Record<string, unknown>)]);
    },
    (err) => {
      if (onError) onError(err);
      else {
        try {
          handleFirestoreError(err, OperationType.GET, path);
        } catch {
          // logged
        }
      }
    }
  );
}

export function subscribeLiveCalls(
  user: UserProfile,
  onData: (calls: CallLog[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'calls';
  const constraints: QueryConstraint[] = [];
  if (user.role !== 'admin') {
    constraints.push(where('agentId', '==', user.uid));
  }
  constraints.push(limit(150));

  return onSnapshot(
    query(collection(db, path), ...constraints),
    (snap) => {
      const items: CallLog[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            listId: String(x.listId || ''),
            listName: String(x.listName || ''),
            contactId: String(x.contactId || ''),
            contactName: String(x.contactName || ''),
            to: String(x.to || ''),
            from: String(x.from || ''),
            agentId: String(x.agentId || ''),
            agentName: String(x.agentName || ''),
            status: (x.status || 'completed') as CallStatus,
            duration: Number(x.duration || 0),
            outcome: String(x.outcome || ''),
            notes: String(x.notes || ''),
            callbackAt: String(x.callbackAt || ''),
            appointmentAt: String(x.appointmentAt || ''),
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // logged
        }
      }
    }
  );
}

export function subscribeDialLists(
  user: UserProfile,
  onData: (lists: DialList[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'lists';
  const constraints: QueryConstraint[] =
    user.role === 'admin'
      ? [orderBy('createdAt', 'desc'), limit(50)]
      : [where('assignedTo', 'array-contains', user.uid), limit(50)];

  return onSnapshot(
    query(collection(db, path), ...constraints),
    (snap) => {
      const items: DialList[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: String(x.name || ''),
            fileName: String(x.fileName || ''),
            createdBy: String(x.createdBy || ''),
            createdByName: String(x.createdByName || ''),
            assignedTo: Array.isArray(x.assignedTo) ? x.assignedTo.map(String) : [],
            totalCount: Number(x.totalCount || 0),
            pendingCount: Number(x.pendingCount || 0),
            inProgressCount: Number(x.inProgressCount || 0),
            callbackCount: Number(x.callbackCount || 0),
            completedCount: Number(x.completedCount || 0),
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        })
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // logged
        }
      }
    }
  );
}

// -------- SCRAPED COUNTY RE-ROOF PERMITS ARCHIVE --------

function sanitizePermitId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || makeId('prm');
}

function normalizeScrapedCountyId(raw: unknown): ScrapedCountyId {
  if (raw === 'orlando' || raw === 'volusia' || raw === 'seminole' || raw === 'miami-dade') {
    return raw;
  }
  return 'miami-dade';
}

function defaultCountyName(id: ScrapedCountyId): string {
  if (id === 'orlando') return 'Orange County / Orlando';
  if (id === 'volusia') return 'Volusia County';
  if (id === 'seminole') return 'Seminole County';
  return 'Miami-Dade County';
}

function mapScrapedPermitDoc(id: string, x: Record<string, unknown>): ScrapedPermitRecord {
  const countyId = normalizeScrapedCountyId(x.countyId);
  return {
    id,
    countyId,
    countyName: String(x.countyName || defaultCountyName(countyId)),
    permitNumber: String(x.permitNumber || ''),
    issuedDate: String(x.issuedDate || ''),
    propertyAddress: String(x.propertyAddress || ''),
    city: String(x.city || ''),
    ownerName: String(x.ownerName || ''),
    estimatedValue: typeof x.estimatedValue === 'number' && Number.isFinite(x.estimatedValue) ? x.estimatedValue : 0,
    description: String(x.description || ''),
    permitType: String(x.permitType || ''),
    contractorName: String(x.contractorName || ''),
    contractorLicense: String(x.contractorLicense || ''),
    contractorPhone: String(x.contractorPhone || ''),
    parcelOrFolio: String(x.parcelOrFolio || ''),
    propertyClass: String(x.propertyClass || ''),
    status: String(x.status || 'Issued'),
    lat: typeof x.lat === 'number' && Number.isFinite(x.lat) ? x.lat : null,
    lng: typeof x.lng === 'number' && Number.isFinite(x.lng) ? x.lng : null,
    sourceUrl: String(x.sourceUrl || 'https://gis-mdc.opendata.arcgis.com/'),
    scrapedAt: String(x.scrapedAt || ''),
    createdBy: String(x.createdBy || ''),
    createdAt: toIso(x.createdAt),
    updatedAt: toIso(x.updatedAt),
  };
}

export async function fetchSavedScrapedPermits(user: UserProfile): Promise<ScrapedPermitRecord[]> {
  const path = 'scrapedPermits';
  try {
    const constraints: QueryConstraint[] = [];
    if (user.role !== 'admin') {
      constraints.push(where('createdBy', '==', user.uid));
    }
    constraints.push(limit(200));

    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs
      .map((d) => mapScrapedPermitDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.issuedDate || '').localeCompare(a.issuedDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveScrapedPermitsBatch(
  user: UserProfile,
  permits: ScrapedPermitRecord[]
): Promise<{ saved: number; skipped: number }> {
  const path = 'scrapedPermits';
  if (!permits.length) return { saved: 0, skipped: 0 };

  try {
    // Load existing docs for this user to avoid overwriting createdAt or blowing write quota
    const existingIds = new Set<string>();
    const existingSnap = await getDocs(
      query(
        collection(db, path),
        ...(user.role === 'admin' ? [limit(300)] : [where('createdBy', '==', user.uid), limit(300)])
      )
    );
    existingSnap.docs.forEach((d) => existingIds.add(d.id));

    const toCreate = permits.filter((p) => {
      const id = sanitizePermitId(p.id);
      return !existingIds.has(id) && /^\d{4}-\d{2}-\d{2}$/.test(p.issuedDate);
    });

    const MAX_SYNC = 100;
    const chunk = toCreate.slice(0, MAX_SYNC);
    let saved = 0;

    for (let i = 0; i < chunk.length; i += 40) {
      const batch = writeBatch(db);
      const slice = chunk.slice(i, i + 40);
      for (const p of slice) {
        const id = sanitizePermitId(p.id);
        const safeUrl = p.sourceUrl.startsWith('https://')
          ? clampStr(p.sourceUrl, 240)
          : 'https://gis-mdc.opendata.arcgis.com/';
        const estVal =
          typeof p.estimatedValue === 'number' && Number.isFinite(p.estimatedValue)
            ? Math.max(0, Math.min(100000000, p.estimatedValue))
            : 0;
        const payload: Record<string, unknown> = {
          countyId: normalizeScrapedCountyId(p.countyId),
          countyName: clampStr(p.countyName || defaultCountyName(normalizeScrapedCountyId(p.countyId)), 100),
          permitNumber: clampStr(p.permitNumber || id, 64),
          issuedDate: p.issuedDate,
          propertyAddress: clampStr(p.propertyAddress || 'Florida Property', 240),
          city: clampStr(p.city || '', 80),
          ownerName: clampStr(p.ownerName || 'Owner on County Record', 140),
          estimatedValue: estVal,
          description: clampStr(p.description || 'Re-Roof Permit', 260),
          permitType: clampStr(p.permitType || 'ROOF', 60),
          contractorName: clampStr(p.contractorName || '', 140),
          contractorLicense: clampStr(p.contractorLicense || '', 50),
          contractorPhone: clampStr(p.contractorPhone || '', 40),
          parcelOrFolio: clampStr(p.parcelOrFolio || '', 60),
          propertyClass: clampStr(p.propertyClass || 'Residential', 60),
          status: clampStr(p.status || 'Issued', 50),
          lat: typeof p.lat === 'number' && Number.isFinite(p.lat) ? p.lat : null,
          lng: typeof p.lng === 'number' && Number.isFinite(p.lng) ? p.lng : null,
          sourceUrl: safeUrl,
          scrapedAt: clampStr(p.scrapedAt || new Date().toISOString(), 64),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, path, id), payload);
        saved++;
      }
      await batch.commit();
    }

    return { saved, skipped: permits.length - saved };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteScrapedPermit(permitId: string): Promise<void> {
  const path = `scrapedPermits/${permitId}`;
  try {
    await deleteDoc(doc(db, 'scrapedPermits', permitId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}




