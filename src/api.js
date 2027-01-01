import { io } from 'socket.io-client';

// Runs standalone UI demo mode by default when no backend URL is set (opt out with VITE_DEMO_MODE=false)
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE !== 'false' && !import.meta.env.VITE_BACKEND_URL;
const envUrl = import.meta.env.VITE_BACKEND_URL;
const BACKEND_URL = envUrl !== undefined ? envUrl : '';
const socket = DEMO_MODE ? null : io(BACKEND_URL || undefined);

let currentUser = null;
let authListeners = [];
let activeParkingId = DEMO_MODE ? 'DEMO_PARKING_ID' : null;

function joinActiveRooms() {
  if (DEMO_MODE) return;
  const token = localStorage.getItem('token');
  if (!token) return;
  socket.emit('join_parking', 'DEFAULT_PARKING_ID', token);
  if (activeParkingId && activeParkingId !== 'DEFAULT_PARKING_ID') {
    socket.emit('join_parking', activeParkingId, token);
  }
}

// ─── IN-MEMORY DEMO STORE (active when VITE_DEMO_MODE=true) ──────────────────
const DEMO_USERS = [
  { id: 'demo-admin', email: 'admin@parknet.in', password: 'admin123', name: 'Admin User', role: 'admin', avatar: 'AU' },
  { id: 'demo-operator', email: 'operator@parknet.in', password: 'op123', name: 'Operator Dev', role: 'operator', avatar: 'OD' },
  { id: 'demo-user', email: 'nfs@parknet.in', password: 'nfs123', name: 'Nifras NFS', role: 'user', avatar: 'NF' },
];
const DEMO_STARTED_AT = Date.now();
const DEMO_FLOORS = ['B2', 'B1', 'GF', 'L1', 'L2', 'L3'];
const DEMO_SLOT_TYPES = ['standard', 'ev', 'standard', 'accessible', 'premium', 'standard', 'ev', 'accessible'];
const DEMO_NAMES = ['Arjun R', 'Priya S', 'Karthik M', 'Divya N', 'Ravi K', 'Sunitha P', 'Vikram T', 'Meera J'];
const DEMO_VEHICLES = ['Car', 'Bike', 'SUV', 'Truck', 'EV Car'];
let demoRates = { premium: 150, ev: 100, standard: 60, accessible: 50 };
let demoSeq = 1040;
let demoWaitlist = 0;
let demoState = null;
const demoSubs = { slots: new Set(), bookings: new Set(), p2p: new Set(), rates: new Set() };

function demoPlate(seed) {
  const letters = 'ABCDEFGHJKLMNPRSTUVWXY';
  const a = letters[seed % letters.length];
  const b = letters[(seed * 7 + 3) % letters.length];
  const rto = String((seed * 13 % 85) + 1).padStart(2, '0');
  const num = String(1000 + ((seed * 397) % 8999));
  return `TN${rto} ${a}${b} ${num}`;
}

function demoCloneSlots(slotsMap) {
  const out = {};
  for (const [fid, list] of Object.entries(slotsMap)) out[fid] = list.map(s => ({ ...s }));
  return out;
}

function getDemoState() {
  if (demoState) return demoState;
  const slotsByFloor = {};
  const bookings = [];
  let idx = 1;
  const now = Date.now();

  DEMO_FLOORS.forEach((fid, fIdx) => {
    slotsByFloor[fid] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        idx += 1;
        const type = DEMO_SLOT_TYPES[c % DEMO_SLOT_TYPES.length];
        const isOccupied = ((r * 8 + c + fIdx * 3) % 5) < 2;
        const isReserved = !isOccupied && ((r * 8 + c + fIdx) % 13 === 0);
        const slotId = `${fid}-${r}-${c}`;
        const slotNumber = `${fid}-${String.fromCharCode(65 + r)}${c + 1}`;
        const rate = demoRates[type] || 60;
        const vehicleType = type === 'ev' ? 'EV Car' : DEMO_VEHICLES[idx % DEMO_VEHICLES.length];
        const plate = isOccupied ? demoPlate(idx) : null;
        const owner = isOccupied ? DEMO_NAMES[idx % DEMO_NAMES.length] : null;
        const since = isOccupied ? now - (((idx * 23) % 210) + 12) * 60000 : null;
        const bookingId = isOccupied ? `demo-b-${idx}` : null;
        const bookingCode = isOccupied ? `PKN-${1000 + idx}` : null;

        slotsByFloor[fid].push({
          id: slotId,
          parkingId: 'DEMO_PARKING_ID',
          fid, row: r, col: c, slotNumber, type,
          occupied: isOccupied,
          reserved: isReserved,
          heldUntil: isReserved ? now + 300000 : null,
          vehicleType: isOccupied ? vehicleType : (type === 'ev' ? 'EV Car' : 'Car'),
          plate, owner, since, rate, bookingId, bookingCode,
        });

        if (isOccupied && bookings.length < 18) {
          bookings.push({
            id: bookingId,
            bookingNumber: bookingCode,
            plate, floor: fid, slot: slotNumber, vehicle: vehicleType,
            entry: since, exit: null, status: 'active',
            fee: Math.max(rate, Math.round((now - since) / 3600000 * rate)),
            rate, payment: idx % 2 === 0 ? 'UPI' : 'Razorpay',
            qrTokenId: `QR-${bookingCode}`,
            slotType: type,
            createdAt: new Date(since).toISOString(),
            owner,
            _slotId: slotId,
          });
        }
      }
    }
  });

  // Historical bookings over the past 30 days for dashboard/reports charts
  for (let d = 1; d <= 29; d++) {
    const count = 1 + (d % 3);
    for (let k = 0; k < count; k++) {
      const seed = d * 10 + k + 500;
      const fid = DEMO_FLOORS[seed % DEMO_FLOORS.length];
      const type = DEMO_SLOT_TYPES[seed % DEMO_SLOT_TYPES.length];
      const rate = demoRates[type] || 60;
      const hours = 1 + (seed % 5);
      const dt = new Date(now - d * 86400000);
      dt.setHours(9 + (k * 4) % 10, (seed * 7) % 60, 0, 0);
      const entry = dt.getTime();
      const bCode = `PKN-${2000 + seed}`;
      bookings.push({
        id: `demo-hist-${seed}`,
        bookingNumber: bCode,
        plate: demoPlate(seed),
        floor: fid,
        slot: `${fid}-${String.fromCharCode(65 + (seed % 4))}${(seed % 8) + 1}`,
        vehicle: type === 'ev' ? 'EV Car' : DEMO_VEHICLES[seed % DEMO_VEHICLES.length],
        entry,
        exit: entry + hours * 3600000,
        status: seed % 11 === 0 ? 'cancelled' : 'completed',
        fee: hours * rate,
        rate,
        payment: seed % 3 === 0 ? 'CASH' : 'UPI',
        qrTokenId: `QR-${bCode}`,
        slotType: type,
        createdAt: dt.toISOString(),
        owner: DEMO_NAMES[seed % DEMO_NAMES.length],
      });
    }
  }
  bookings.sort((a, b) => b.entry - a.entry);

  const p2pListings = [
    {
      _id: 'p2p-1', title: 'Covered Villa Driveway — Adyar', address: '14 Gandhi Nagar, Adyar, Chennai',
      spotType: 'Driveway', pricePerHour: 45, rating: 4.9, reviewCount: 28,
      hostName: 'Karthik M', hostPhone: '+91 98401 22310', startTime: '06:00', endTime: '22:00',
      isKycVerified: true, isPhotoVerified: true, allowedVehicles: ['Car', 'SUV', 'EV Car'],
      description: 'Shaded residential driveway with CCTV and automatic gate access near Adyar Depot.',
    },
    {
      _id: 'p2p-2', title: 'Secure Basement Bay — T. Nagar', address: '82 North Usman Rd, T. Nagar, Chennai',
      spotType: 'Garage', pricePerHour: 60, rating: 4.7, reviewCount: 19,
      hostName: 'Priya S', hostPhone: '+91 98402 44811', startTime: '07:00', endTime: '23:00',
      isKycVerified: true, isPhotoVerified: true, allowedVehicles: ['Car', 'Bike'],
      description: 'Dry underground slot with 24/7 watchman, 3 minutes from Pondy Bazaar.',
    },
    {
      _id: 'p2p-3', title: 'IT Corridor Open Lot — OMR', address: 'Plot 9, Thoraipakkam, OMR, Chennai',
      spotType: 'Private Lot', pricePerHour: 35, rating: 4.5, reviewCount: 12,
      hostName: 'Vikram T', startTime: '00:00', endTime: '23:59',
      isKycVerified: true, isPhotoVerified: false, allowedVehicles: ['Car', 'SUV', 'Bike', 'EV Car'],
      description: 'Wide gravel-free lot ideal for full-day office parking with EV 15A socket.',
    },
    {
      _id: 'p2p-4', title: 'Commercial Courtyard — Velachery', address: '21 100ft Bypass Rd, Velachery, Chennai',
      spotType: 'Commercial Yard', pricePerHour: 50, rating: 4.8, reviewCount: 9,
      hostName: 'Sunitha P', startTime: '08:00', endTime: '21:00',
      isKycVerified: false, isPhotoVerified: true, allowedVehicles: ['Car', 'SUV', 'Truck'],
      description: 'High-clearance yard suitable for SUVs and light delivery vehicles.',
    },
  ];

  demoState = { slotsByFloor, bookings, p2pListings };
  return demoState;
}

function demoFindSlot(slotId) {
  const st = getDemoState();
  for (const list of Object.values(st.slotsByFloor)) {
    const found = list.find(s => s.id === slotId);
    if (found) return found;
  }
  return null;
}

function emitDemoSlots() {
  const snap = demoCloneSlots(getDemoState().slotsByFloor);
  demoSubs.slots.forEach(cb => cb(snap));
}
function emitDemoBookings() {
  const snap = getDemoState().bookings.map(b => ({ ...b }));
  demoSubs.bookings.forEach(cb => cb(snap));
}
function emitDemoP2P() {
  const snap = getDemoState().p2pListings.map(l => ({ ...l }));
  demoSubs.p2p.forEach(cb => cb(snap));
}
function emitDemoRates() {
  const snap = { ...demoRates };
  demoSubs.rates.forEach(cb => cb(snap));
}

function demoPublicUser(u) {
  const { password: _pw, ...pub } = u;
  return pub;
}

export function getActiveParkingId() {
  return activeParkingId;
}

export async function checkBackendHealth() {
  if (DEMO_MODE) {
    return {
      ok: true,
      status: 'demo mode',
      database: 'in-memory',
      uptimeSec: Math.floor((Date.now() - DEMO_STARTED_AT) / 1000),
      latencyMs: 1,
      checkedAt: Date.now()
    };
  }
  const t0 = performance.now();
  const res = await fetch(`${BACKEND_URL}/api/health`, { cache: 'no-store' });
  const latencyMs = Math.round(performance.now() - t0);
  const data = await res.json().catch(() => ({}));
  return {
    ok: res.ok && data.success !== false,
    status: data.status || (res.ok ? 'healthy' : 'offline'),
    database: data.database || (res.ok ? 'connected' : 'unknown'),
    uptimeSec: data.uptimeSec ?? null,
    latencyMs,
    checkedAt: Date.now()
  };
}

export function formatBookingCode(raw, fallbackIdx) {
  if (!raw) return fallbackIdx ? `PKN-${String(fallbackIdx).padStart(4, '0')}` : '–';
  const s = String(raw);
  if (/^[A-Z]{2,5}-?\d{3,}/i.test(s) && !/^[a-f0-9]{24}$/i.test(s)) return s.toUpperCase();
  if (/^[a-f0-9]{24}$/i.test(s)) {
    const num = (parseInt(s.slice(-6), 16) % 9000) + 1000;
    return `PKN-${num}`;
  }
  return s.toUpperCase();
}

function notifyAuthListeners() {
  authListeners.forEach(cb => cb(currentUser));
}

// Helper for fetch
async function fetchAPI(endpoint, options = {}) {
  if (typeof endpoint !== 'string' || !endpoint.startsWith('/') || endpoint.startsWith('//')) {
    throw new Error('Invalid API endpoint');
  }
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
  
  const send = () => fetch(`${BACKEND_URL}/api/v1${endpoint}`, {
    ...options,
    headers: { ...headers, ...options.headers },
    signal: options.signal || AbortSignal.timeout(15000)
  });
  // Reads are retried so a sleeping or slow server does not show an empty screen
  const tries = !options.method || options.method === 'GET' ? 4 : 1;
  let res;
  for (let i = 1; ; i++) {
    try {
      res = await send();
      if (res.status < 500 || i >= tries) break;
    } catch (e) {
      if (i >= tries) throw new Error('Cannot reach the server. Check your connection and try again.');
    }
    await new Promise(r => setTimeout(r, i * 2000));
  }
  if (res.status === 401 && token && endpoint !== '/auth/login') {
    localStorage.removeItem('token'); // expired session
    currentUser = null;
    notifyAuthListeners();
  }
  
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(error.message || 'API request failed');
  }
  
  return res.json();
}

// ─── AUTH HELPERS ─────────────────────────────────────────────────────────────
export async function firebaseLogin(email, password) {
  if (DEMO_MODE) {
    const found = DEMO_USERS.find(u => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!found || found.password !== password) {
      throw new Error('Invalid email or password. Try one of the demo accounts below.');
    }
    localStorage.setItem('token', `demo:${found.email}`);
    currentUser = demoPublicUser(found);
    notifyAuthListeners();
    return currentUser;
  }
  const data = await fetchAPI('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  
  const { token, user } = data.data;

  if (token) {
    localStorage.setItem('token', token);
  }
  
  // Transform backend user to frontend expected format
  const roleMap = { 'COMMUTER': 'user', 'OWNER': 'operator', 'ADMIN': 'admin' };
  
  currentUser = {
    id: user.id || user._id,
    email: user.email,
    name: user.name,
    role: roleMap[user.role] || user.role.toLowerCase(),
    avatar: user.name.substring(0, 2).toUpperCase()
  };
  
  notifyAuthListeners();
  return currentUser;
}

export function firebaseLogout() {
  localStorage.removeItem('token');
  currentUser = null;
  notifyAuthListeners();
}

export async function changePassword(currentPassword, newPassword) {
  if (DEMO_MODE) {
    const found = DEMO_USERS.find(u => u.email === currentUser?.email);
    if (!found || found.password !== currentPassword) {
      throw new Error('Current password is incorrect.');
    }
    found.password = newPassword;
    return { success: true };
  }
  return await fetchAPI('/auth/password', {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword })
  });
}

export function onAuthChange(callback) {
  authListeners.push(callback);
  
  // Initially fetch user if token exists
  const savedToken = localStorage.getItem('token');
  if (DEMO_MODE) {
    if (savedToken && savedToken.startsWith('demo:') && !currentUser) {
      const email = savedToken.slice(5);
      const found = DEMO_USERS.find(u => u.email === email);
      currentUser = found ? demoPublicUser(found) : null;
      if (!found) localStorage.removeItem('token');
    }
    callback(currentUser);
  } else if (savedToken && !currentUser) {
    fetchAPI('/auth/me')
      .then(data => {
        const roleMap = { 'COMMUTER': 'user', 'OWNER': 'operator', 'ADMIN': 'admin' };
        currentUser = {
          id: data.data.id,
          email: data.data.email,
          name: data.data.name,
          role: roleMap[data.data.role] || data.data.role.toLowerCase(),
          avatar: data.data.name.substring(0, 2).toUpperCase()
        };
        callback(currentUser);
      })
      .catch(() => {
        localStorage.removeItem('token');
        callback(null);
      });
  } else {
    callback(currentUser);
  }
  
  return () => {
    authListeners = authListeners.filter(cb => cb !== callback);
  };
}

// ─── SLOTS ────────────────────────────────────────────────────────────────────
export function subscribeToSlots(callback) {
  if (DEMO_MODE) {
    demoSubs.slots.add(callback);
    callback(demoCloneSlots(getDemoState().slotsByFloor));
    return () => demoSubs.slots.delete(callback);
  }
  joinActiveRooms();
  const onConnect = () => {
    joinActiveRooms();
    fetchSlots(callback);
  };
  socket.on('connect', onConnect);

  const onUpdate = () => fetchSlots(callback);
  socket.on('slot_updated', onUpdate);
  socket.on('slot:held', onUpdate);
  socket.on('slot:released', onUpdate);
  socket.on('rates:updated', onUpdate);
  socket.on('booking:cancelled', onUpdate);

  // Initial fetch
  fetchSlots(callback);

  return () => {
    socket.off('slot_updated', onUpdate);
    socket.off('slot:held', onUpdate);
    socket.off('slot:released', onUpdate);
    socket.off('rates:updated', onUpdate);
    socket.off('booking:cancelled', onUpdate);
    socket.off('connect', onConnect);
  };
}

async function fetchSlots(callback) {
  try {
    const res = await fetchAPI('/parking/DEFAULT_PARKING_ID/slots');
    if (res.parkingId && res.parkingId !== activeParkingId) {
      activeParkingId = res.parkingId;
      joinActiveRooms();
    }
    const slots = res.data || [];

    // Group by fid (Floor ID) as expected by the frontend
    const grouped = {};
    slots.forEach(s => {
      const vt = s.vehicleType === 'BIKE' ? 'Bike' : (s.slotType === 'EV' ? 'EV Car' : 'Car');
      const frontendSlot = {
        id: s._id,
        parkingId: s.parkingId ? String(s.parkingId) : activeParkingId,
        fid: s.floor || 'L1',
        row: s.row || 0,
        col: s.col || 0,
        slotNumber: s.slotNumber,
        type: (s.slotType === 'EV' || s.vehicleType?.toLowerCase() === 'ev') ? 'ev' : (s.slotType === 'ACCESSIBLE' ? 'accessible' : (s.slotType === 'PREMIUM' ? 'premium' : 'standard')),
        occupied: s.status === 'OCCUPIED',
        reserved: s.status === 'RESERVED' || Boolean(s.held),
        heldUntil: s.heldUntil ? new Date(s.heldUntil).getTime() : null,
        vehicleType: s.currentVehicleType || vt,
        plate: s.currentVehiclePlate || null,
        owner: s.currentOwnerName || null,
        since: s.occupiedSince ? new Date(s.occupiedSince).getTime() : null,
        rate: s.pricePerHour || 30,
        bookingId: s.currentBookingId || null,
        bookingCode: s.currentBookingNumber || (s.currentBookingId ? formatBookingCode(s.currentBookingId) : null)
      };

      if (!grouped[frontendSlot.fid]) grouped[frontendSlot.fid] = [];
      grouped[frontendSlot.fid].push(frontendSlot);
    });

    callback(grouped);
  } catch (err) {
    console.error('Failed to fetch slots:', err);
    callback({});
  }
}

export async function updateSlot(slotId, data) {
  // If occupied becomes true -> holdSlot, else releaseSlot
  if (data.occupied) {
    await fetchAPI(`/slots/${slotId}/hold`, { method: 'POST' });
  } else {
    await fetchAPI(`/slots/${slotId}/release`, { method: 'POST' });
  }
}

export async function getRates() {
  if (DEMO_MODE) return { ...demoRates };
  const res = await fetchAPI('/slots/rates');
  return res.rates;
}

export async function holdSlot(slotId, parkingId) {
  if (DEMO_MODE) {
    const slot = demoFindSlot(slotId);
    if (slot && !slot.occupied) {
      slot.reserved = true;
      slot.heldUntil = Date.now() + 60000;
      emitDemoSlots();
    }
    return { success: true };
  }
  return await fetchAPI(`/slots/${slotId}/hold`, {
    method: 'POST',
    body: JSON.stringify({ parkingId })
  });
}

export async function releaseSlot(slotId) {
  if (DEMO_MODE) {
    const slot = demoFindSlot(slotId);
    if (slot && !slot.occupied) {
      slot.reserved = false;
      slot.heldUntil = null;
      emitDemoSlots();
    }
    return { success: true };
  }
  return await fetchAPI(`/slots/${slotId}/release`, {
    method: 'POST'
  });
}

export async function joinWaitlist(parkingId) {
  if (DEMO_MODE) {
    demoWaitlist += 1;
    return { success: true, parkingId };
  }
  return await fetchAPI(`/waitlist`, {
    method: 'POST',
    body: JSON.stringify({ parkingId })
  });
}

export async function getWaitlistPosition(parkingId) {
  if (DEMO_MODE) return { position: Math.max(1, demoWaitlist), parkingId };
  return await fetchAPI(`/waitlist/${parkingId}/position`, {
    method: 'GET'
  });
}

export async function leaveWaitlist(parkingId) {
  if (DEMO_MODE) {
    demoWaitlist = Math.max(0, demoWaitlist - 1);
    return { success: true, parkingId };
  }
  return await fetchAPI(`/waitlist/${parkingId}`, {
    method: 'DELETE'
  });
}

export async function updateRates(rates) {
  const clean = {};
  for (const k of ['premium', 'ev', 'standard', 'accessible']) {
    const v = Number(rates?.[k]);
    if (rates?.[k] !== undefined) {
      if (!Number.isFinite(v) || v < 1 || v > 10000) throw new Error(`Invalid rate for ${k}`);
      clean[k] = Math.round(v);
    }
  }
  if (DEMO_MODE) {
    demoRates = { ...demoRates, ...clean };
    Object.values(getDemoState().slotsByFloor).flat().forEach(s => {
      if (demoRates[s.type] != null) s.rate = Number(demoRates[s.type]) || s.rate;
    });
    emitDemoRates();
    emitDemoSlots();
    return;
  }
  await fetchAPI('/slots/rates', {
    method: 'PUT',
    body: JSON.stringify({ rates: clean })
  });
}

export async function sendChatMessage(message, conversationId) {
  if (DEMO_MODE) {
    const st = getDemoState();
    const allSlots = Object.values(st.slotsByFloor).flat();
    const free = allSlots.filter(s => !s.occupied && !s.reserved).length;
    const evFree = allSlots.filter(s => s.type === 'ev' && !s.occupied && !s.reserved).length;
    const q = String(message || '').toLowerCase();
    let reply;
    if (q.includes('ev') || q.includes('charg')) {
      reply = `There are **${evFree}** EV charging bays open right now at **₹${demoRates.ev}/hr**. Filter by **EV Car** on the Live Map to reserve one.`;
    } else if (q.includes('rate') || q.includes('price') || q.includes('cost') || q.includes('fee')) {
      reply = `Current demo hourly rates:\n- **Premium VIP:** ₹${demoRates.premium}/hr\n- **EV Charging:** ₹${demoRates.ev}/hr\n- **Standard:** ₹${demoRates.standard}/hr\n- **Accessible:** ₹${demoRates.accessible}/hr`;
    } else if (q.includes('qr') || q.includes('gate') || q.includes('pass')) {
      reply = 'Every check-in generates a **QR pass** (e.g. `QR-PKN-1041`). Open **Scan QR** or check **Bookings** to view and verify it.';
    } else if (q.includes('p2p') || q.includes('host') || q.includes('list')) {
      reply = `The P2P Marketplace currently shows **${st.p2pListings.length}** community spots. You can browse or publish a demo listing anytime.`;
    } else if (q.includes('slot') || q.includes('free') || q.includes('avail') || q.includes('park')) {
      reply = `We currently have **${free}** of **${allSlots.length}** bays available across 6 floors (\`B2\`–\`L3\`). Click any green slot on the **Live Map** to check in.`;
    } else {
      reply = `I'm running in **UI Demo Mode** (no backend required). Currently **${free}/${allSlots.length}** slots are free. Ask me about **slots**, **rates**, **EV bays**, **QR passes**, or **P2P spots**!`;
    }
    await new Promise(r => setTimeout(r, 250));
    return { success: true, conversationId: conversationId || 'demo-conv-1', reply };
  }
  return await fetchAPI('/chat/message', {
    method: 'POST',
    body: JSON.stringify({ message, conversationId })
  });
}

export async function createBooking(bookingData) {
  if (DEMO_MODE) {
    const st = getDemoState();
    const plateStr = String(bookingData.plate || '').trim().toUpperCase();
    if (!plateStr || plateStr.length > 20) throw new Error('Invalid vehicle plate.');
    const slot = demoFindSlot(bookingData.slotId);
    const seq = ++demoSeq;
    const bId = `demo-b-${seq}`;
    const bCode = `PKN-${seq}`;
    const qrTokenId = `QR-${bCode}`;
    const now = Date.now();
    const amount = Math.max(1, Math.min(100000, Number(bookingData.amount) || (slot?.rate || 60) * (bookingData.duration || 1)));

    if (slot) {
      slot.occupied = true;
      slot.reserved = false;
      slot.heldUntil = null;
      slot.plate = bookingData.plate;
      slot.vehicleType = bookingData.vehicle || 'Car';
      slot.owner = bookingData.name || currentUser?.name || 'Guest';
      slot.since = now;
      slot.bookingId = bId;
      slot.bookingCode = bCode;
    }

    const booking = {
      id: bId,
      bookingNumber: bCode,
      plate: bookingData.plate || 'UNKNOWN',
      floor: slot?.fid || 'L1',
      slot: slot?.slotNumber || '---',
      vehicle: bookingData.vehicle || 'Car',
      entry: now,
      exit: null,
      status: 'active',
      fee: amount,
      rate: slot?.rate || 60,
      payment: bookingData.payment ? 'Razorpay' : 'UPI',
      qrTokenId,
      slotType: slot?.type || 'standard',
      createdAt: new Date(now).toISOString(),
      owner: bookingData.name || currentUser?.name || 'Guest',
      _slotId: slot?.id,
    };
    st.bookings.unshift(booking);
    emitDemoSlots();
    emitDemoBookings();
    return { _id: bId, bookingNumber: bCode, qrTokenId, amount };
  }
  // Mapping frontend bookingData to backend
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;
  const startStr = d.toTimeString().slice(0, 5);
  const durationHours = bookingData.duration || 1;
  const dEnd = new Date(d.getTime() + durationHours * 3600000); // custom duration
  const endStr = dEnd.toTimeString().slice(0, 5);

  const paymentProof = bookingData.payment && typeof bookingData.payment === 'object'
    ? {
        ...(bookingData.payment.razorpay_order_id ? { razorpay_order_id: String(bookingData.payment.razorpay_order_id) } : {}),
        ...(bookingData.payment.razorpay_payment_id ? { razorpay_payment_id: String(bookingData.payment.razorpay_payment_id) } : {}),
        ...(bookingData.payment.razorpay_signature ? { razorpay_signature: String(bookingData.payment.razorpay_signature) } : {}),
      }
    : {};

  const payload = {
    parkingId: bookingData.parkingId || activeParkingId || 'DEFAULT_PARKING_ID',
    slotId: bookingData.slotId,
    date: dateStr,
    startTime: startStr,
    endTime: endStr,
    amount: Math.max(1, Number(bookingData.amount) || 60),
    vehiclePlate: bookingData.plate,
    vehicleType: bookingData.vehicle || 'Car',
    guestName: bookingData.name,
    ...paymentProof // Razorpay proof allowlist, checked by the server in live mode
  };

  const res = await fetchAPI('/bookings', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return res.data;
}

export async function closeBooking(bookingId, feeData) {
  if (DEMO_MODE) {
    const st = getDemoState();
    const booking = st.bookings.find(b => b.id === bookingId);
    if (booking) {
      booking.status = 'completed';
      booking.exit = Date.now();
      if (feeData?.fee != null) booking.fee = Number(feeData.fee);
      booking.payment = feeData?.payment || booking.payment;
      const slot = booking._slotId ? demoFindSlot(booking._slotId) : Object.values(st.slotsByFloor).flat().find(s => s.bookingId === bookingId);
      if (slot) {
        slot.occupied = false;
        slot.reserved = false;
        slot.plate = null;
        slot.owner = null;
        slot.since = null;
        slot.bookingId = null;
        slot.bookingCode = null;
      }
      emitDemoSlots();
      emitDemoBookings();
    }
    return booking || { _id: bookingId, status: 'COMPLETED' };
  }
  const res = await fetchAPI(`/bookings/${bookingId}/complete`, {
    method: 'POST',
    body: JSON.stringify({ paymentId: feeData.payment })
  });
  return res.data;
}

export async function verifyQR(qrTokenId, actionType = 'ENTRY') {
  if (DEMO_MODE) {
    const st = getDemoState();
    const t = String(qrTokenId || '').trim().toLowerCase();
    const match = t ? st.bookings.find(b =>
      (b.qrTokenId || '').toLowerCase() === t ||
      (b.bookingNumber || '').toLowerCase() === t ||
      (b.id || '').toLowerCase() === t
    ) : null;
    if (!match) throw new Error('QR pass not found or expired.');
    return { _id: match.id, bookingNumber: match.bookingNumber, actionType };
  }
  const res = await fetchAPI('/qr/verify', {
    method: 'POST',
    body: JSON.stringify({ qrTokenId, actionType })
  });
  return res.data;
}

// ─── BOOKINGS ─────────────────────────────────────────────────────────────────
function mapBooking(b) {
  const slotInfo = b.slotId && typeof b.slotId === 'object' ? b.slotId : {};
  const entryMs = b.createdAt ? new Date(b.createdAt).getTime() : new Date(`${b.date}T${b.startTime}`).getTime();
  return {
    id: b._id,
    bookingNumber: formatBookingCode(b.bookingNumber || b._id),
    plate: b.vehiclePlate || 'UNKNOWN',
    floor: slotInfo.floor || 'L1',
    slot: slotInfo.slotNumber || '---',
    vehicle: b.vehicleType || slotInfo.vehicleType || 'Car',
    entry: entryMs,
    exit: b.status === 'COMPLETED' ? new Date(b.updatedAt).getTime() : null,
    status: b.status === 'CONFIRMED' || b.status === 'ACTIVE' ? 'active' : b.status.toLowerCase(),
    fee: Number(b.amount) || 0,
    rate: Number(slotInfo.pricePerHour) || 0,
    payment: b.paymentId || 'Pending',
    qrTokenId: b.qrTokenId,
    slotType: slotInfo.slotType || 'standard',
    createdAt: b.createdAt || null,
    owner: b.userId && typeof b.userId === 'object' ? b.userId.name : (b.ownerName || 'Unknown'),
  };
}

export function subscribeToBookings(callback) {
  if (DEMO_MODE) {
    demoSubs.bookings.add(callback);
    callback(getDemoState().bookings.map(b => ({ ...b })));
    return () => demoSubs.bookings.delete(callback);
  }
  const load = () => {
    fetchAPI('/bookings')
      .then(res => callback((res.data || []).map(mapBooking)))
      .catch(err => console.error('Failed to fetch bookings:', err));
  };
  joinActiveRooms();
  load();

  socket.on('slot_updated', load);
  socket.on('booking_updated', load);
  socket.on('booking:cancelled', load);
  socket.on('connect', load);

  return () => {
    socket.off('slot_updated', load);
    socket.off('booking_updated', load);
    socket.off('booking:cancelled', load);
    socket.off('connect', load);
  };
}

// ─── VEHICLES ─────────────────────────────────────────────────────────────────
export function deriveVehiclesFromBookings(bookings = []) {
  const vehiclesMap = {};
  bookings.forEach(b => {
    const plate = b.plate || b.id || 'UNKNOWN';
    if (!vehiclesMap[plate]) {
      vehiclesMap[plate] = {
        id: plate,
        plate,
        owner: b.owner || 'Unknown',
        type: b.vehicle || 'CAR',
        added: b.entry || Date.now(),
        status: 'Active',
        visits: 0,
        totalFee: 0,
        lastSeen: 0
      };
    }
    vehiclesMap[plate].visits += 1;
    vehiclesMap[plate].totalFee += (Number(b.fee) || 0);
    const visitTime = b.entry || 0;
    if (visitTime > vehiclesMap[plate].lastSeen) {
      vehiclesMap[plate].lastSeen = visitTime;
    }
  });
  return Object.values(vehiclesMap);
}

export async function getVehicles() {
  if (DEMO_MODE) return deriveVehiclesFromBookings(getDemoState().bookings);
  const res = await fetchAPI('/bookings').catch(() => ({ data: [] }));
  return deriveVehiclesFromBookings((res.data || []).map(mapBooking));
}

// ─── REVENUE ──────────────────────────────────────────────────────────────────
// Real 30-day revenue series computed directly from MongoDB bookings
export function computeRevenueFromBookings(bookings = []) {
  const buckets = new Map();
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    const entry = { date: label, revenue: 0, bookings: 0, vehiclesSet: new Set() };
    buckets.set(key, entry);
    days.push(entry);
  }

  bookings.forEach(b => {
    if (b.status === 'cancelled') return;
    const dt = new Date(b.createdAt || b.entry || Date.now());
    if (Number.isNaN(dt.getTime())) return;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (!bucket) return;
    bucket.revenue += Number(b.fee) || 0;
    bucket.bookings += 1;
    if (b.plate) bucket.vehiclesSet.add(b.plate);
  });

  return days.map(({ date, revenue, bookings: count, vehiclesSet }) => ({
    date,
    revenue: Math.round(revenue),
    bookings: count,
    vehicles: vehiclesSet.size,
  }));
}

export async function getRevenue() {
  if (DEMO_MODE) return computeRevenueFromBookings(getDemoState().bookings);
  const res = await fetchAPI('/bookings').catch(() => ({ data: [] }));
  return computeRevenueFromBookings((res.data || []).map(mapBooking));
}

export function subscribeToP2P(callback) {
  if (DEMO_MODE) {
    demoSubs.p2p.add(callback);
    callback(getDemoState().p2pListings.map(l => ({ ...l })));
    return () => demoSubs.p2p.delete(callback);
  }
  const load = () => getP2PListings().then(callback);
  load();
  socket.on('p2p:updated', load);
  socket.on('connect', load);
  return () => {
    socket.off('p2p:updated', load);
    socket.off('connect', load);
  };
}

export function subscribeToRates(callback) {
  if (DEMO_MODE) {
    demoSubs.rates.add(callback);
    callback({ ...demoRates });
    return () => demoSubs.rates.delete(callback);
  }
  const load = () => getRates().then(r => r && callback(r)).catch(() => {});
  load();
  socket.on('rates:updated', load);
  socket.on('connect', load);
  return () => {
    socket.off('rates:updated', load);
    socket.off('connect', load);
  };
}

export async function seedFirestoreIfEmpty() {
  // No longer using Firestore
}

// ─── PAYMENTS ─────────────────────────────────────────────────────────────────
export async function createRazorpayOrder(amount) {
  if (DEMO_MODE) return { id: `order_mock_${Date.now()}`, amount: Number(amount) * 100, currency: 'INR' };
  const res = await fetchAPI('/payments/create-order', {
    method: 'POST',
    body: JSON.stringify({ amount })
  });
  return res.order;
}

export async function verifyRazorpaySignature(paymentData) {
  if (DEMO_MODE) return Boolean(paymentData);
  const res = await fetchAPI('/payments/verify-signature', {
    method: 'POST',
    body: JSON.stringify(paymentData)
  });
  return res.success;
}

// ─── P2P MARKETPLACE ─────────────────────────────────────────────────────────
export async function getP2PListings() {
  if (DEMO_MODE) return getDemoState().p2pListings.map(l => ({ ...l }));
  try {
    const res = await fetchAPI('/p2p');
    return res.data || [];
  } catch (e) {
    console.error("Error fetching p2p:", e);
    return [];
  }
}

export async function createP2PListing(listingData) {
  if (DEMO_MODE) {
    const item = {
      _id: `p2p-${Date.now()}`,
      ...listingData,
      hostName: currentUser?.name || 'Demo Host',
      rating: 0,
      reviewCount: 0,
      isKycVerified: true,
      isPhotoVerified: true,
    };
    getDemoState().p2pListings.unshift(item);
    emitDemoP2P();
    return item;
  }
  const res = await fetchAPI('/p2p', {
    method: 'POST',
    body: JSON.stringify(listingData)
  });
  return res.data;
}

export async function submitP2PReview(listingId, reviewData) {
  if (DEMO_MODE) return { _id: listingId, ...reviewData };
  const res = await fetchAPI(`/p2p/${listingId}/review`, {
    method: 'POST',
    body: JSON.stringify(reviewData)
  });
  return res.data;
}

