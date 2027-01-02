import {
  supabase, getSession, setSession, clearSession,
  loginUser, createGuardxUser, changeGuardxPassword,
  showToast, escapeHtml, downloadCSV, playAlertBeep
} from '../shared/supabase-client.js';

function formatTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm}`;
}

const ROLE = 'guard';
const root = document.getElementById('app');

// Deterministic realistic portrait fallback matching reference avatars
const AVATAR_POOL = [
  './assets/avatar-rahul.jpg',
  './assets/avatar-vikash.jpg',
  './assets/avatar-pooja.jpg',
  './assets/avatar-suresh.jpg'
];

function getAvatarUrl(name, photoUrl) {
  if (photoUrl) return photoUrl;
  const n = (name || '').toLowerCase();
  if (n.includes('pooja') || n.includes('priya') || n.includes('neha') || n.includes('anita') || n.includes('sunita') || n.includes('kavita')) {
    return './assets/avatar-pooja.jpg';
  }
  if (n.includes('vikash') || n.includes('vikas')) return './assets/avatar-vikash.jpg';
  if (n.includes('suresh') || n.includes('ramesh')) return './assets/avatar-suresh.jpg';
  if (n.includes('rahul')) return './assets/avatar-rahul.jpg';
  let sum = 0;
  for (let i = 0; i < n.length; i++) sum += n.charCodeAt(i);
  return AVATAR_POOL[sum % AVATAR_POOL.length];
}

// Fallback demo records used only if Supabase returns empty or is offline
const DEMO_VISITORS = [
  {
    id: 'demo-1',
    visitor_name: 'Rahul Kumar',
    mobile: '9876543210',
    category: 'Delivery Boy',
    block_name: 'A Block',
    flat_number: '101',
    purpose: 'Parcel Delivery',
    status: 'Inside',
    entry_time: new Date(new Date().setHours(14, 15, 0, 0)).toISOString(),
    qr_code: 'GX-RAHUL101',
    photo_url: './assets/avatar-rahul.jpg'
  },
  {
    id: 'demo-2',
    visitor_name: 'Vikash Singh',
    mobile: '9876543211',
    category: 'Guest',
    block_name: 'B Block',
    flat_number: '202',
    purpose: 'Family Visit',
    status: 'Inside',
    entry_time: new Date(new Date().setHours(14, 20, 0, 0)).toISOString(),
    qr_code: 'GX-VIKASH202',
    photo_url: './assets/avatar-vikash.jpg'
  },
  {
    id: 'demo-3',
    visitor_name: 'Pooja Gupta',
    mobile: '9876543212',
    category: 'Guest',
    block_name: 'C Block',
    flat_number: '303',
    purpose: 'Personal Visit',
    status: 'Inside',
    entry_time: new Date(new Date().setHours(14, 25, 0, 0)).toISOString(),
    qr_code: 'GX-POOJA303',
    photo_url: './assets/avatar-pooja.jpg'
  },
  {
    id: 'demo-4',
    visitor_name: 'Suresh Yadav',
    mobile: '9876543213',
    category: 'Worker',
    block_name: 'C Block',
    flat_number: '303',
    purpose: 'Maintenance',
    status: 'Out',
    entry_time: new Date(new Date().setHours(13, 20, 0, 0)).toISOString(),
    exit_time: new Date(new Date().setHours(13, 55, 0, 0)).toISOString(),
    qr_code: 'GX-SURESH303',
    photo_url: './assets/avatar-suresh.jpg'
  }
];

const DEMO_BLOCKED = [
  { id: 'blk-1', full_name: 'Ramesh Mehta', mobile: '9876512345', reason: 'Unauthorized entry', status: 'Blocked' },
  { id: 'blk-2', full_name: 'Ajay Kumar', mobile: '9876523210', reason: 'Verified clearance', status: 'Allowed' }
];

const DEMO_RESIDENTS = [
  { id: 'res-1', full_name: 'Resident A-101', block_name: 'A Block', flat_number: '101' },
  { id: 'res-2', full_name: 'Resident B-202', block_name: 'B Block', flat_number: '202' },
  { id: 'res-3', full_name: 'Resident C-303', block_name: 'C Block', flat_number: '303' },
  { id: 'res-4', full_name: 'Resident A-102', block_name: 'A Block', flat_number: '102' }
];

const state = {
  user: getSession(ROLE),
  screen: getSession(ROLE) ? 'dashboard' : 'login',
  prevScreen: 'dashboard',
  historyStack: [],
  drawerOpen: false,
  selectedVisitorId: null,
  reportRange: 'Daily',
  search: '',
  showAllHistory: false,
  capturedPhoto: null,
  cameraStream: null,
  cameraFacing: 'environment',
  qrScanRaf: null,
  entryDraft: { visitor_name: '', mobile: '', category: 'Delivery Boy', custom_category: '', flat_input: '', purpose: '' },
  societies: [],
  language: 'English',
  notificationsEnabled: true,
  visitors: [],
  residents: [],
  gates: [],
  blocked: [],
  sheet: null // active modal sheet HTML
};

// ============================================================================
// Pixel-Accurate SVG Icons matching Reference Design
// ============================================================================
const svgIcons = {
  shieldLogo: `
    <svg class="login-shield" viewBox="0 0 110 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Outer Shield -->
      <path d="M55 6L14 21V56C14 84 32 104 55 114C78 104 96 84 96 56V21L55 6Z" fill="#1749A8" stroke="#0F2D6B" stroke-width="3.5" stroke-linejoin="round"/>
      <!-- Inner Shield -->
      <path d="M55 13L21 25.5V56C21 79 36 96.5 55 105.5C74 96.5 89 79 89 56V25.5L55 13Z" fill="#3B82F6"/>
      <!-- Lower Navy Accent V -->
      <path d="M23.5 72C29 88 41 99 55 105.5C69 99 81 88 86.5 72L55 86L23.5 72Z" fill="#153E90"/>
      <!-- Guard Shoulders / Uniform -->
      <path d="M29 83C31 70 40 64 55 64C70 64 79 70 81 83C74 92 65 99 55 104C45 99 36 92 29 83Z" fill="#0F295E"/>
      <!-- White Shirt Collar & Tie -->
      <path d="M47 64L55 77L63 64H47Z" fill="#FFFFFF"/>
      <path d="M52.5 67L55 84L57.5 67H52.5Z" fill="#1D4ED8"/>
      <!-- Neck -->
      <rect x="49.5" y="56" width="11" height="10" rx="4" fill="#F2B892"/>
      <!-- Face -->
      <path d="M40 43C40 35 46.5 31 55 31C63.5 31 70 35 70 43V47C70 55.5 63.5 61 55 61C46.5 61 40 55.5 40 47V43Z" fill="#F7C5A0"/>
      <!-- Ears -->
      <circle cx="39.5" cy="46.5" r="3.2" fill="#F2B892"/>
      <circle cx="70.5" cy="46.5" r="3.2" fill="#F2B892"/>
      <!-- Eyes & Neutral Expression -->
      <circle cx="49" cy="46" r="1.8" fill="#1E293B"/>
      <circle cx="61" cy="46" r="1.8" fill="#1E293B"/>
      <path d="M51 54.5C53 56 57 56 59 54.5" stroke="#8C5A3C" stroke-width="1.6" stroke-linecap="round"/>
      <!-- Peaked Security Cap -->
      <path d="M36 36C36 27 44 22 55 22C66 22 74 27 74 36L71 39H39L36 36Z" fill="#13347A" stroke="#0B2152" stroke-width="1.5"/>
      <!-- Cap Visor -->
      <path d="M38 37.5C44 34.5 66 34.5 72 37.5C68 41.5 42 41.5 38 37.5Z" fill="#0B1F4A"/>
      <!-- Gold Cap Badge -->
      <circle cx="55" cy="29.5" r="3.6" fill="#FBBF24" stroke="#B45309" stroke-width="1"/>
    </svg>
  `,
  menu: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  back: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  arrowRight: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>`,
  bellFilled: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>`,
  refresh: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  usersBlue: `<svg width="30" height="30" viewBox="0 0 24 24" fill="#1558C8"><circle cx="12" cy="7.5" r="3.2"/><path d="M6.5 18.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5v.5h-11v-.5Z"/><circle cx="5.5" cy="9.5" r="2.2"/><path d="M1.5 18.5c0-2.2 1.7-3.6 4-3.6.6 0 1.2.1 1.7.3-.9 1-1.4 2.1-1.4 3.3v.5H1.5v-.5Z"/><circle cx="18.5" cy="9.5" r="2.2"/><path d="M22.5 18.5c0-2.2-1.7-3.6-4-3.6-.6 0-1.2.1-1.7.3.9 1 1.4 2.1 1.4 3.3v.5h4.3v-.5Z"/></svg>`,
  usersWhite: `<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5H3Z"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.2 14.3c.6-.2 1.2-.3 1.8-.3 2.5 0 4.5 1.5 4.5 4v1h-5.3c0-1.9-.4-3.4-1-4.7Z"/></svg>`,
  checkCircleGreen: `<svg width="30" height="30" viewBox="0 0 24 24" fill="#22A047"><circle cx="12" cy="12" r="10"/><path d="M8 12.4l2.6 2.6L16.2 9.4" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  exitAmber: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#E58319" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  clockPurple: `<svg width="29" height="29" viewBox="0 0 24 24" fill="#753AD4"><circle cx="12" cy="12" r="10"/><path d="M12 7v5.2l3.2 2" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  plusCircleGreen: `<svg width="29" height="29" viewBox="0 0 24 24" fill="#22A047"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  listBlue: `<svg width="28" height="28" viewBox="0 0 24 24" fill="#1558C8"><rect x="3" y="5" width="3.5" height="3.5" rx="0.8"/><rect x="8.5" y="5.5" width="12.5" height="2.6" rx="1.2"/><rect x="3" y="10.5" width="3.5" height="3.5" rx="0.8"/><rect x="8.5" y="11" width="12.5" height="2.6" rx="1.2"/><rect x="3" y="16" width="3.5" height="3.5" rx="0.8"/><rect x="8.5" y="16.5" width="12.5" height="2.6" rx="1.2"/></svg>`,
  homeNav: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3Z"/></svg>`,
  reportsNav: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="12" width="4" height="8" rx="1"/><rect x="10" y="6" width="4" height="14" rx="1"/><rect x="16" y="10" width="4" height="10" rx="1"/></svg>`,
  settingsNav: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.58.23-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.6.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.54c.05.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.58-.23 1.13-.55 1.63-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"/></svg>`,
  cameraBlue: `<svg width="38" height="38" viewBox="0 0 24 24" fill="#3B2296"><path d="M9 3L7.17 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.17L15 3H9Zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2.2a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z"/></svg>`,
  personFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 20c0-3.8 3.4-6.5 7.5-6.5s7.5 2.7 7.5 6.5v1h-15v-1Z"/></svg>`,
  phoneFilled: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z"/></svg>`,
  groupFilled: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5H3Z"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.2 14.3c.6-.2 1.2-.3 1.8-.3 2.5 0 4.5 1.5 4.5 4v1h-5.3c0-1.9-.4-3.4-1-4.7Z"/></svg>`,
  houseFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3Z"/></svg>`,
  clockFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M12 7v5l3.2 2" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  chevronDown: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
  chevronRight: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
  checkSm: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  xSm: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  search: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`,
  download: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  blockRed: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#DC2626"><circle cx="12" cy="12" r="10"/><path d="M7.5 7.5l9 9" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  allowGreen: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#22A047"><circle cx="12" cy="12" r="10"/><path d="M8 12.4l2.5 2.5 5.5-5.5" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  infoBlue: `<svg width="32" height="32" viewBox="0 0 24 24" fill="#3B2296"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="8" r="1.3" fill="#FFFFFF"/><rect x="10.9" y="10.8" width="2.2" height="6.2" rx="1.1" fill="#FFFFFF"/></svg>`,
  infoSm: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="8" r="1.3" fill="#FFFFFF"/><rect x="10.9" y="10.8" width="2.2" height="6.2" rx="1.1" fill="#FFFFFF"/></svg>`,
  lockFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M7.5 11V7.5a4.5 4.5 0 0 1 9 0V11" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="16" r="1.4" fill="#FFFFFF"/></svg>`,
  globeFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9.5" fill="currentColor" fill-opacity="0.14"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><line x1="2.8" y1="9.2" x2="21.2" y2="9.2"/><line x1="2.8" y1="14.8" x2="21.2" y2="14.8"/></svg>`,
  powerRed: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M12 6.8v4.8" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><path d="M8.8 8.8a4.6 4.6 0 1 0 6.4 0" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  qrGraphic: `<svg width="176" height="176" viewBox="0 0 21 21" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
    <rect width="21" height="21" fill="#FFFFFF"/>
    <!-- Top-Left Finder -->
    <path d="M0 0h7v7H0V0zm1 1v5h5V1H1zm1 1h3v3H2V2z" fill="#111827"/>
    <!-- Top-Right Finder -->
    <path d="M14 0h7v7h-7V0zm1 1v5h5V1h-5zm1 1h3v3h-3V2z" fill="#111827"/>
    <!-- Bottom-Left Finder -->
    <path d="M0 14h7v7H0v-7zm1 1v5h5v-5H1zm1 1h3v3H2v-3z" fill="#111827"/>
    <!-- Data Modules -->
    <rect x="8" y="0" width="1" height="2" fill="#111827"/><rect x="10" y="0" width="2" height="1" fill="#111827"/>
    <rect x="9" y="2" width="3" height="1" fill="#111827"/><rect x="8" y="4" width="2" height="2" fill="#111827"/>
    <rect x="11" y="4" width="2" height="1" fill="#111827"/><rect x="10" y="6" width="3" height="1" fill="#111827"/>
    <rect x="0" y="8" width="2" height="1" fill="#111827"/><rect x="3" y="8" width="2" height="2" fill="#111827"/>
    <rect x="6" y="8" width="3" height="1" fill="#111827"/><rect x="10" y="8" width="2" height="2" fill="#111827"/>
    <rect x="13" y="8" width="3" height="1" fill="#111827"/><rect x="17" y="8" width="2" height="2" fill="#111827"/>
    <rect x="20" y="8" width="1" height="3" fill="#111827"/><rect x="1" y="10" width="2" height="2" fill="#111827"/>
    <rect x="4" y="11" width="3" height="1" fill="#111827"/><rect x="8" y="10" width="2" height="3" fill="#111827"/>
    <rect x="11" y="11" width="3" height="2" fill="#111827"/><rect x="15" y="10" width="2" height="2" fill="#111827"/>
    <rect x="18" y="11" width="2" height="2" fill="#111827"/><rect x="0" y="12" width="3" height="1" fill="#111827"/>
    <rect x="5" y="12" width="2" height="1" fill="#111827"/><rect x="9" y="13" width="2" height="2" fill="#111827"/>
    <rect x="13" y="13" width="2" height="2" fill="#111827"/><rect x="16" y="13" width="3" height="1" fill="#111827"/>
    <rect x="8" y="15" width="3" height="1" fill="#111827"/><rect x="12" y="15" width="2" height="3" fill="#111827"/>
    <rect x="15" y="15" width="2" height="2" fill="#111827"/><rect x="18" y="15" width="3" height="2" fill="#111827"/>
    <rect x="9" y="17" width="2" height="2" fill="#111827"/><rect x="14" y="18" width="3" height="1" fill="#111827"/>
    <rect x="18" y="18" width="2" height="3" fill="#111827"/><rect x="8" y="19" width="2" height="2" fill="#111827"/>
    <rect x="11" y="19" width="3" height="2" fill="#111827"/><rect x="15" y="20" width="2" height="1" fill="#111827"/>
  </svg>`
};

function stopCamera() {
  if (state.qrScanRaf) {
    cancelAnimationFrame(state.qrScanRaf);
    state.qrScanRaf = null;
  }
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach(t => t.stop());
    state.cameraStream = null;
  }
}

function navigate(screen, opts = {}) {
  stopCamera();
  if (opts.visitorId) state.selectedVisitorId = opts.visitorId;
  if (state.screen !== screen && !opts.fromBack) {
    state.prevScreen = state.screen;
    state.historyStack.push(state.screen);
    if (state.historyStack.length > 20) state.historyStack.shift();
    try { window.history.pushState({ screen }, ''); } catch { /* ignore */ }
  }
  state.screen = screen;
  state.drawerOpen = false;
  state.sheet = null;
  render();
  window.scrollTo(0, 0);
}

function goBack() {
  stopCamera();
  if (state.sheet) {
    closeSheet();
    return;
  }
  if (state.drawerOpen) {
    state.drawerOpen = false;
    render();
    return;
  }
  if (state.screen !== 'dashboard' && state.screen !== 'login') {
    const prev = state.historyStack.pop();
    const target = (prev && prev !== state.screen && prev !== 'login') ? prev : 'dashboard';
    navigate(target, { fromBack: true });
    return;
  }
  // On Dashboard or Login: show Exit Confirmation instead of abruptly closing app
  openSheet(`
    <div class="sheet-card">
      <div class="sheet-head">
        <div class="sheet-title">Exit GuardX App?</div>
        <button type="button" class="sheet-close" id="sheet-close">✕</button>
      </div>
      <p style="font-size:13.5px;color:#3E456B;margin-bottom:16px">Are you sure you want to exit the Security Guard App?</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <button type="button" class="btn-rect-blue" style="background:#EFEBF9;color:#3B2296;box-shadow:none" id="sheet-close-2">Cancel</button>
        <button type="button" class="btn-reject" style="height:46px;border-radius:14px" id="btn-confirm-exit">Exit App</button>
      </div>
    </div>
  `);
}

// Exposed to Android WebView hardware Back button
window.handleAndroidBack = () => {
  goBack();
  return 'handled';
};

window.addEventListener('popstate', () => {
  if (state.screen !== 'dashboard' && state.screen !== 'login') {
    goBack();
  }
});

async function loadData() {
  if (!state.user?.society_id) {
    state.visitors = [...DEMO_VISITORS];
    state.residents = [...DEMO_RESIDENTS];
    state.blocked = [...DEMO_BLOCKED];
    render();
    return;
  }
  try {
    const sid = state.user.society_id;
    const [vis, res, gat, blk] = await Promise.all([
      supabase.from('visitors').select('*').eq('society_id', sid).order('entry_time', { ascending: false }).limit(200),
      supabase.from('users').select('*').eq('society_id', sid).eq('role', 'resident').order('block_name', { ascending: true }),
      supabase.from('gates').select('*').eq('society_id', sid).eq('is_active', true),
      supabase.from('blocked_persons').select('*').eq('society_id', sid).order('created_at', { ascending: false })
    ]);
    state.visitors = vis.data || [];
    state.residents = res.data || [];
    state.gates = gat.data || [];
    state.blocked = blk.data || [];
  } catch {
    state.visitors = state.visitors.length ? state.visitors : [...DEMO_VISITORS];
    state.residents = state.residents.length ? state.residents : [...DEMO_RESIDENTS];
    state.blocked = state.blocked.length ? state.blocked : [...DEMO_BLOCKED];
  }
  render();
}

let rtInitialized = false;
function setupRealtime() {
  if (rtInitialized || !state.user?.society_id) return;
  rtInitialized = true;
  try {
    supabase
      .channel('guardx-guard-live')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'visitors' }, (payload) => {
        if (payload.new.society_id === state.user?.society_id) {
          if (state.notificationsEnabled) {
            if (payload.new.status === 'Inside' && payload.old.status === 'Pending') {
              playAlertBeep();
              showToast(`Approved: ${payload.new.visitor_name}`, 'success');
            } else if (payload.new.status === 'Rejected') {
              playAlertBeep();
              showToast(`Rejected: ${payload.new.visitor_name}`, 'error');
            }
          }
          loadData();
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'visitors' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_persons' }, () => loadData())
      .subscribe();
  } catch { /* ignore realtime errors offline */ }
}

// ============================================================================
// SCREEN 1: Security Guard Login
// ============================================================================
function renderLoginScreen() {
  return `
    <div class="login-screen">
      <div class="login-top">
        ${svgIcons.shieldLogo}
        <h1 class="login-title">Security Guard</h1>
        <p class="login-subtitle">Login to Continue</p>
        <button type="button" class="btn-pill-blue" id="btn-login-primary">
          <span>Login</span>
          <span class="arrow-right-abs">${svgIcons.arrowRight}</span>
        </button>
        <div class="login-signup-row">
          Don't have an account? <button type="button" class="login-signup-link" id="btn-open-signup">Sign Up</button>
        </div>
      </div>
      <div class="login-hero-wrap">
        <img src="./assets/login-hero.jpg" alt="Security Guard on Duty" class="login-hero-img">
      </div>
    </div>
  `;
}

// ============================================================================
// SCREEN 2: Security Guard Dashboard
// ============================================================================
function renderDashboardScreen() {
  const todayStr = new Date().toDateString();
  const todayCount = state.visitors.filter(v => new Date(v.entry_time).toDateString() === todayStr).length;
  const insideCount = state.visitors.filter(v => v.status === 'Inside').length;
  const exitCount = state.visitors.filter(v => v.status === 'Out' && new Date(v.exit_time || v.entry_time).toDateString() === todayStr).length;
  const pendingCount = state.visitors.filter(v => v.status === 'Pending').length;

  const pad2 = n => (n < 10 ? `0${n}` : String(n));
  const guardName = state.user?.full_name || 'Rahul Kumar';

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svgIcons.menu}</button>
      <div class="header-title">Security Guard</div>
      <button class="header-btn header-btn-right" id="btn-bell" aria-label="Notifications">${svgIcons.bellFilled}</button>
    </header>

    <main class="dashboard-body">
      <div class="guard-profile-card">
        <img src="${getAvatarUrl(guardName, state.user?.photo_url)}" alt="${escapeHtml(guardName)}" class="guard-avatar">
        <div>
          <div class="guard-profile-name">${escapeHtml(guardName)}</div>
          <div class="guard-profile-role">Security Guard</div>
          <div class="guard-status-row">
            <span class="status-dot-green"></span>
            <span class="status-pill-active">Active</span>
          </div>
        </div>
      </div>

      <div class="kpi-grid-2x2">
        <button type="button" class="kpi-tile tile-blue" data-go="history">
          <div class="kpi-tile-icon">${svgIcons.usersBlue}</div>
          <div class="kpi-tile-label">Today<br>Visitors</div>
          <div class="kpi-tile-num">${todayCount}</div>
        </button>

        <button type="button" class="kpi-tile tile-green" data-go="live">
          <div class="kpi-tile-icon">${svgIcons.checkCircleGreen}</div>
          <div class="kpi-tile-label">Inside<br>Now</div>
          <div class="kpi-tile-num">${pad2(insideCount)}</div>
        </button>

        <button type="button" class="kpi-tile tile-amber" data-go="history">
          <div class="kpi-tile-icon">${svgIcons.exitAmber}</div>
          <div class="kpi-tile-label">Today<br>Exit</div>
          <div class="kpi-tile-num">${exitCount}</div>
        </button>

        <button type="button" class="kpi-tile tile-purple" id="btn-kpi-pending">
          <div class="kpi-tile-icon">${svgIcons.clockPurple}</div>
          <div class="kpi-tile-label">Pending<br>Approval</div>
          <div class="kpi-tile-num">${pad2(pendingCount)}</div>
        </button>
      </div>

      <div class="section-heading">Quick Actions</div>
      <div class="quick-actions-grid">
        <button type="button" class="qa-tile qa-green" data-go="new_entry">
          ${svgIcons.plusCircleGreen}
          <span class="qa-tile-label">New Entry</span>
        </button>
        <button type="button" class="qa-tile qa-blue" data-go="history">
          ${svgIcons.listBlue}
          <span class="qa-tile-label">Visitor<br>History</span>
        </button>
      </div>
    </main>

    <nav class="bottom-nav">
      <button type="button" class="bnav-btn active" data-go="dashboard">
        ${svgIcons.homeNav}
        <span>Home</span>
      </button>
      <button type="button" class="bnav-btn" data-go="reports">
        ${svgIcons.reportsNav}
        <span>Reports</span>
      </button>
      <button type="button" class="bnav-btn" data-go="settings">
        ${svgIcons.settingsNav}
        <span>Settings</span>
      </button>
    </nav>
  `;
}

// ============================================================================
// SCREEN 3: New Visitor Entry
// ============================================================================
function renderNewEntryScreen() {
  const d = state.entryDraft;
  const isCustomCat = d.category === 'Other / Custom';
  const suggestions = state.residents.map(r => `<option value="${escapeHtml(r.block_name)} - ${escapeHtml(r.flat_number)}">${escapeHtml(r.full_name)}</option>`).join('');

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">New Visitor Entry</div>
      <div></div>
    </header>

    <main class="entry-body">
      <div class="photo-capture-wrap">
        <button type="button" class="photo-circle-btn" id="btn-capture-photo" aria-label="Capture Photo">
          ${state.capturedPhoto
            ? `<img src="${state.capturedPhoto}" alt="Captured Visitor">`
            : svgIcons.cameraBlue}
        </button>
        <input type="file" id="entry-photo-input" accept="image/*" capture="environment" style="display:none">
        <span class="photo-capture-label" id="lbl-capture-photo">${state.capturedPhoto ? 'Retake Photo' : 'Capture Photo'}</span>
      </div>

      <form class="entry-form" id="new-entry-form">
        <div class="field-card">
          <div class="field-icon">${svgIcons.personFilled}</div>
          <div class="field-content">
            <label class="field-label" for="entry-name">Name</label>
            <input class="field-input" id="entry-name" name="visitor_name" required placeholder="Rahul Kumar" value="${escapeHtml(d.visitor_name)}">
          </div>
        </div>

        <div class="field-card">
          <div class="field-icon">${svgIcons.phoneFilled}</div>
          <div class="field-content">
            <label class="field-label" for="entry-mobile">Mobile</label>
            <input class="field-input" id="entry-mobile" name="mobile" type="tel" required placeholder="9876543210" value="${escapeHtml(d.mobile)}">
          </div>
        </div>

        <div class="block-alert-banner" id="entry-block-alert"></div>

        <div class="field-card">
          <div class="field-icon">${svgIcons.groupFilled}</div>
          <div class="field-content">
            <label class="field-label" for="entry-category">Category</label>
            <select class="field-select" id="entry-category" name="category">
              ${['Delivery Boy', 'Guest', 'Worker', 'Maid', 'Cab', 'Staff', 'Other / Custom'].map(c => `<option value="${c}" ${d.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="field-chevron">${svgIcons.chevronDown}</div>
        </div>

        <div class="field-card" id="custom-cat-wrap" style="display:${isCustomCat ? 'flex' : 'none'}">
          <div class="field-icon">${svgIcons.groupFilled}</div>
          <div class="field-content">
            <label class="field-label" for="entry-custom-cat">Custom Category</label>
            <input class="field-input" id="entry-custom-cat" name="custom_category" ${isCustomCat ? 'required' : ''} placeholder="e.g. Carpenter, Courier, Technician" value="${escapeHtml(d.custom_category)}">
          </div>
        </div>

        <div class="field-card">
          <div class="field-icon">${svgIcons.houseFilled}</div>
          <div class="field-content">
            <label class="field-label" for="entry-flat">Flat / Room</label>
            <input class="field-input" id="entry-flat" name="flat_input" list="flat-suggestions" required placeholder="e.g. A-101, B-204, C-305" value="${escapeHtml(d.flat_input)}">
            <datalist id="flat-suggestions">${suggestions}</datalist>
          </div>
        </div>

        <div class="field-card">
          <div class="field-icon">${svgIcons.personFilled}</div>
          <div class="field-content">
            <label class="field-label" for="entry-purpose">Purpose</label>
            <input class="field-input" id="entry-purpose" name="purpose" placeholder="Parcel Delivery / Family Visit" value="${escapeHtml(d.purpose)}">
          </div>
        </div>

        <div class="entry-submit-wrap">
          <button type="submit" class="btn-pill-blue">
            <span>Submit Entry</span>
            ${svgIcons.arrowRight}
          </button>
        </div>
      </form>
    </main>
  `;
}

// ============================================================================
// SCREEN 4: Visitor Details
// ============================================================================
function renderVisitorDetailsScreen() {
  const v = state.visitors.find(x => x.id === state.selectedVisitorId) || state.visitors[0] || DEMO_VISITORS[0];
  const st = v.status || 'Inside';
  const pillClass = st === 'Inside' ? '' : st === 'Pending' ? 'is-pending' : 'is-out';
  const pillIcon = st === 'Inside' ? svgIcons.checkSm : st === 'Pending' ? '' : svgIcons.xSm;

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Visitor Details</div>
      <div></div>
    </header>

    <main class="details-body">
      <div class="details-avatar-wrap">
        <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}" class="details-avatar">
        <span class="details-status-pill ${pillClass}">${pillIcon} ${escapeHtml(st)}</span>
      </div>

      <div class="details-list">
        <div class="detail-row">
          <div class="detail-icon">${svgIcons.personFilled}</div>
          <div>
            <div class="detail-label">Name</div>
            <div class="detail-value">${escapeHtml(v.visitor_name)}</div>
          </div>
        </div>

        <div class="detail-row">
          <div class="detail-icon">${svgIcons.phoneFilled}</div>
          <div>
            <div class="detail-label">Mobile</div>
            <div class="detail-value">${escapeHtml(v.mobile || '9876543210')}</div>
          </div>
        </div>

        <div class="detail-row">
          <div class="detail-icon">${svgIcons.groupFilled}</div>
          <div>
            <div class="detail-label">Category</div>
            <div class="detail-value">${escapeHtml(v.category || 'Delivery Boy')}</div>
          </div>
        </div>

        <div class="detail-row">
          <div class="detail-icon">${svgIcons.houseFilled}</div>
          <div>
            <div class="detail-label">Flat / Room</div>
            <div class="detail-value">${escapeHtml(v.block_name || 'A Block')} - ${escapeHtml(v.flat_number || '101')}</div>
          </div>
        </div>

        <div class="detail-row">
          <div class="detail-icon">${svgIcons.personFilled}</div>
          <div>
            <div class="detail-label">Purpose</div>
            <div class="detail-value">${escapeHtml(v.purpose || 'Parcel Delivery')}</div>
          </div>
        </div>

        <div class="detail-row">
          <div class="detail-icon">${svgIcons.clockFilled}</div>
          <div>
            <div class="detail-label">Entry Time</div>
            <div class="detail-value">${formatTime(v.entry_time)}${v.exit_time ? ` · Out: ${formatTime(v.exit_time)}` : ''}</div>
          </div>
        </div>
      </div>

      <div class="details-actions">
        <button type="button" class="btn-approve" data-detail-approve="${v.id}">
          <span>Approve</span> ${svgIcons.checkSm}
        </button>
        <button type="button" class="btn-reject" data-detail-reject="${v.id}">
          ${svgIcons.xSm} <span>${st === 'Inside' ? 'Mark Exit' : 'Reject'}</span>
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 5: Live Visitors
// ============================================================================
function renderLiveVisitorsScreen() {
  const inside = state.visitors.filter(v => v.status === 'Inside');

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svgIcons.menu}</button>
      <div class="header-title">Live Visitors</div>
      <button class="header-btn header-btn-right" id="btn-refresh" aria-label="Refresh">${svgIcons.refresh}</button>
    </header>

    <main class="live-body">
      <div class="live-online-bar" style="justify-content:space-between;align-items:center;gap:8px">
        <button type="button" class="pill-status-toggle is-allowed" id="btn-live-scan-qr" style="background:linear-gradient(135deg,#FF9400 0%,#FF5E00 100%);color:#fff;padding:7px 14px">
          <span>Scan QR Code</span>
        </button>
        <span class="online-pill">${svgIcons.usersWhite} ${inside.length} Online</span>
      </div>

      <div class="visitor-list">
        ${inside.map(v => `
          <button type="button" class="visitor-row" data-open-visitor="${v.id}">
            <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}" class="visitor-row-avatar">
            <div class="visitor-row-info">
              <div class="visitor-row-name">${escapeHtml(v.visitor_name)}</div>
              <div class="visitor-row-sub">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
              <div class="visitor-row-time">${formatTime(v.entry_time)}</div>
            </div>
            <span class="pill-inside-soft">Inside</span>
          </button>
        `).join('') || '<div class="empty-msg">No visitors currently inside.</div>'}
      </div>

      <div class="total-inside-card">
        <div class="total-inside-box">
          ${svgIcons.usersBlue}
          <div class="total-inside-text">
            <div class="total-inside-label">Total Inside</div>
            <div class="total-inside-count">${inside.length}</div>
          </div>
        </div>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 6: Visitor History
// ============================================================================
function renderHistoryScreen() {
  const q = state.search.trim().toLowerCase();
  const filtered = state.visitors.filter(v =>
    (v.visitor_name || '').toLowerCase().includes(q) ||
    (v.mobile || '').includes(q) ||
    (`${v.block_name} - ${v.flat_number}`).toLowerCase().includes(q)
  );
  const visible = (state.showAllHistory || q) ? filtered : filtered.slice(0, 4);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Visitor History</div>
      <div></div>
    </header>

    <main class="history-body">
      <div class="search-box-wrap">
        ${svgIcons.search}
        <input class="search-box-input" id="history-search" placeholder="Search..." value="${escapeHtml(state.search)}">
      </div>

      <div class="visitor-list">
        ${visible.map(v => {
          const isIn = v.status === 'Inside';
          const isPending = v.status === 'Pending';
          const circleCls = isIn ? 'in' : isPending ? 'pending' : 'out';
          const circleTxt = isIn ? 'In' : isPending ? '...' : 'Out';
          return `
            <button type="button" class="visitor-row" data-open-visitor="${v.id}">
              <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}" class="visitor-row-avatar">
              <div class="visitor-row-info">
                <div class="visitor-row-name">${escapeHtml(v.visitor_name)}</div>
                <div class="visitor-row-sub">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
                <div class="visitor-row-time">${formatTime(v.entry_time)}</div>
              </div>
              <span class="status-circle ${circleCls}">${circleTxt}</span>
            </button>
          `;
        }).join('') || '<div class="empty-msg">No matching visitors.</div>'}
      </div>

      <div style="margin-top:auto;padding-top:14px;">
        <button type="button" class="btn-rect-blue" id="btn-view-all-history">
          <span>${state.showAllHistory ? 'Show Recent' : 'View All'}</span>
          ${svgIcons.arrowRight}
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 7: Scan QR Code
// ============================================================================
function renderQrScreen() {
  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svgIcons.menu}</button>
      <div class="header-title">Scan QR Code</div>
      <div></div>
    </header>

    <main class="qr-body">
      <div class="qr-scanner-frame" id="qr-scan-trigger" role="button" tabindex="0" aria-label="Tap to Verify Visitor QR">
        <span class="qr-corner tl"></span>
        <span class="qr-corner tr"></span>
        <span class="qr-corner bl"></span>
        <span class="qr-corner br"></span>
        ${svgIcons.qrGraphic}
      </div>

      <div class="qr-caption">
        Scan Visitor QR Code<br>for Quick Entry
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 8: Reports
// ============================================================================
function buildPairedChartSvg(range) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // Compute real counts per weekday from state.visitors, supplemented with realistic proportions if sparse
  const countsIn = [0, 0, 0, 0, 0, 0, 0];
  const countsOut = [0, 0, 0, 0, 0, 0, 0];
  state.visitors.forEach(v => {
    const d = new Date(v.entry_time);
    const idx = (d.getDay() + 6) % 7; // Mon=0..Sun=6
    countsIn[idx] += 1;
    if (v.status === 'Out') countsOut[idx] += 1;
  });

  const mult = range === 'Daily' ? 1 : range === 'Weekly' ? 3 : 7;
  const baseBlue = [28, 26, 22, 42, 24, 28, 38];
  const baseGreen = [18, 28, 16, 32, 22, 34, 24];

  const blueVals = days.map((_, i) => Math.max(baseBlue[i], countsIn[i] * 8) * (mult > 1 ? 1 + (i % 2) * 0.12 : 1));
  const greenVals = days.map((_, i) => Math.max(baseGreen[i], countsOut[i] * 8) * (mult > 1 ? 1 + ((i + 1) % 2) * 0.1 : 1));
  const maxVal = Math.max(...blueVals, ...greenVals, 50);

  const W = 330, H = 132, padL = 26, padR = 6, padT = 10, padB = 26;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const groupW = chartW / 7;
  const barW = 11;
  const barGap = 4;

  const gridLines = [0, 0.33, 0.66, 1].map(f => {
    const y = padT + chartH - f * chartH;
    const label = Math.round(f * 60 * (range === 'Monthly' ? 5 : range === 'Weekly' ? 2 : 1));
    return `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E5EBF5" stroke-width="1"/>
      <text x="${padL - 5}" y="${y + 3}" text-anchor="end" font-size="8.5" fill="#94A3B8" font-family="Inter,sans-serif">${label}</text>
    `;
  }).join('');

  const bars = days.map((day, i) => {
    const cx = padL + i * groupW + groupW / 2;
    const bh1 = Math.max(6, (blueVals[i] / maxVal) * chartH);
    const bh2 = Math.max(6, (greenVals[i] / maxVal) * chartH);
    const x1 = cx - barW - barGap / 2;
    const x2 = cx + barGap / 2;
    const y1 = padT + chartH - bh1;
    const y2 = padT + chartH - bh2;
    return `
      <rect x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" width="${barW}" height="${bh1.toFixed(1)}" rx="3" fill="#3B2296"/>
      <rect x="${x2.toFixed(1)}" y="${y2.toFixed(1)}" width="${barW}" height="${bh2.toFixed(1)}" rx="3" fill="#FF7A00"/>
      <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10.5" font-weight="500" fill="#374151" font-family="Inter,sans-serif">${day}</text>
    `;
  }).join('');

  return `<svg class="paired-chart-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${gridLines}${bars}</svg>`;
}

function renderReportsScreen() {
  const total = state.visitors.length;
  const inHouse = state.visitors.filter(v => v.status === 'Inside').length;
  const outCount = state.visitors.filter(v => v.status === 'Out').length;

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Reports</div>
      <div></div>
    </header>

    <main class="reports-body">
      <div class="report-tabs">
        ${['Daily', 'Weekly', 'Monthly'].map(r => `
          <button type="button" class="report-tab-btn ${state.reportRange === r ? 'active' : ''}" data-report-range="${r}">${r}</button>
        `).join('')}
      </div>

      <div class="chart-section">
        ${buildPairedChartSvg(state.reportRange)}
      </div>

      <div class="summary-section">
        <div class="summary-title">Summary</div>
        <div class="summary-row">
          <span class="summary-row-label">Total Visitors</span>
          <span class="summary-row-val">${total}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">In House</span>
          <span class="summary-row-val">${inHouse}</span>
        </div>
        <div class="summary-row">
          <span class="summary-row-label">Out</span>
          <span class="summary-row-val">${outCount}</span>
        </div>
      </div>

      <div class="reports-btn-wrap">
        <button type="button" class="btn-rect-blue" id="btn-download-report">
          ${svgIcons.download}
          <span>Download Report</span>
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 9: Block / Allow
// ============================================================================
function renderBlockedScreen() {
  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Block / Allow</div>
      <div></div>
    </header>

    <main class="block-body">
      <div>
        ${state.blocked.map(b => {
          const isBlocked = b.status === 'Blocked';
          return `
            <div class="block-row">
              <div>
                <div class="block-name">${escapeHtml(b.full_name)}</div>
                <div class="block-mobile">${escapeHtml(b.mobile)}</div>
              </div>
              <button type="button" class="pill-status-toggle ${isBlocked ? 'is-blocked' : 'is-allowed'}" data-toggle-block="${b.id}">
                ${isBlocked ? svgIcons.blockRed : svgIcons.allowGreen}
                <span>${isBlocked ? 'Blocked' : 'Allowed'}</span>
              </button>
            </div>
          `;
        }).join('') || '<div class="empty-msg">No records in Block / Allow list.</div>'}
      </div>

      <div class="block-manage-wrap">
        <button type="button" class="btn-pill-blue" id="btn-manage-list">Manage List</button>
      </div>

      <div class="block-info-box">
        ${svgIcons.infoBlue}
        <div class="block-info-text">Blocked Person<br>will not be allowed</div>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 10: Settings
// ============================================================================
function renderSettingsScreen() {
  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Settings</div>
      <div></div>
    </header>

    <main class="settings-body">
      <button type="button" class="settings-row" data-setting="profile">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.personFilled}</span>
          <span class="settings-label">Profile Settings</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row" data-setting="password">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.lockFilled}</span>
          <span class="settings-label">Change Password</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row" data-setting="language">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.globeFilled}</span>
          <span class="settings-label">Language (${escapeHtml(state.language)})</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row" data-setting="notifications">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.bellFilled}</span>
          <span class="settings-label">Notifications</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row" data-setting="about">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.infoSm}</span>
          <span class="settings-label">About App</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row is-logout" id="btn-settings-logout">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.powerRed}</span>
          <span class="settings-label">Logout</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>
    </main>
  `;
}

// ============================================================================
// Slide-out Navigation Drawer (triggered by Hamburger Menu)
// ============================================================================
function renderDrawer() {
  const guardName = state.user?.full_name || 'Rahul Kumar';
  const items = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'new_entry', label: 'New Visitor Entry' },
    { id: 'visitor_details', label: 'Visitor Details' },
    { id: 'live', label: 'Live Visitors' },
    { id: 'history', label: 'Visitor History' },
    { id: 'qr', label: 'Scan QR Code' },
    { id: 'reports', label: 'Reports' },
    { id: 'blocked', label: 'Block / Allow' },
    { id: 'settings', label: 'Settings' }
  ];
  return `
    <div class="drawer-backdrop ${state.drawerOpen ? 'open' : ''}" id="drawer-backdrop"></div>
    <aside class="drawer-panel ${state.drawerOpen ? 'open' : ''}">
      <div class="drawer-head">
        <img src="${getAvatarUrl(guardName, state.user?.photo_url)}" alt="${escapeHtml(guardName)}" style="width:46px;height:46px;border-radius:50%;object-fit:cover;background:#DCEBFF">
        <div>
          <div style="font-size:15.5px;font-weight:700">${escapeHtml(guardName)}</div>
          <div style="font-size:12px;opacity:.85">Security Guard · Active</div>
        </div>
      </div>
      <nav class="drawer-nav">
        ${items.map(it => `
          <button type="button" class="drawer-item ${state.screen === it.id ? 'active' : ''}" data-go="${it.id}">${it.label}</button>
        `).join('')}
      </nav>
    </aside>
  `;
}

// ============================================================================
// Main Render
// ============================================================================
function renderCurrentScreen() {
  switch (state.screen) {
    case 'login': return renderLoginScreen();
    case 'dashboard': return renderDashboardScreen();
    case 'new_entry': return renderNewEntryScreen();
    case 'visitor_details': return renderVisitorDetailsScreen();
    case 'live': return renderLiveVisitorsScreen();
    case 'history': return renderHistoryScreen();
    case 'qr': return renderQrScreen();
    case 'reports': return renderReportsScreen();
    case 'blocked': return renderBlockedScreen();
    case 'settings': return renderSettingsScreen();
    default: return renderDashboardScreen();
  }
}

function render() {
  root.innerHTML = `
    <div class="phone-shell">
      ${renderCurrentScreen()}
      ${state.screen !== 'login' ? renderDrawer() : ''}
      ${state.sheet ? `<div class="sheet-overlay" id="sheet-overlay">${state.sheet}</div>` : ''}
    </div>
  `;
  bindEvents();
}

function openSheet(html) {
  state.sheet = html;
  render();
}

function closeSheet() {
  stopCamera();
  state.sheet = null;
  render();
}

function saveEntryDraftFromDom() {
  const form = document.getElementById('new-entry-form');
  if (!form) return;
  const fd = new FormData(form);
  state.entryDraft = {
    visitor_name: String(fd.get('visitor_name') || ''),
    mobile: String(fd.get('mobile') || ''),
    category: String(fd.get('category') || 'Delivery Boy'),
    custom_category: String(fd.get('custom_category') || ''),
    flat_input: String(fd.get('flat_input') || ''),
    purpose: String(fd.get('purpose') || '')
  };
}

function parseFlatAndResident(rawFlat) {
  const clean = String(rawFlat || '').trim();
  let block_name = 'A Block';
  let flat_number = clean || '101';
  if (clean.includes('-')) {
    const parts = clean.split('-').map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      block_name = parts[0].toLowerCase().includes('block') ? parts[0] : `${parts[0]} Block`;
      flat_number = parts.slice(1).join('-');
    }
  } else if (clean.includes(' ')) {
    const parts = clean.split(/\s+/);
    flat_number = parts.pop();
    block_name = parts.join(' ') || 'A Block';
  }
  const norm = s => String(s || '').toLowerCase().replace(/block/g, '').replace(/[^a-z0-9]/g, '');
  const targetNorm = norm(clean);
  const flatNorm = norm(flat_number);
  const matched = state.residents.find(r => {
    const rFull = norm(`${r.block_name || ''}${r.flat_number || ''}`);
    const rFlat = norm(r.flat_number || '');
    return (targetNorm && rFull === targetNorm) || (flatNorm && rFlat === flatNorm && norm(r.block_name || '').startsWith(norm(block_name).slice(0, 1)));
  }) || state.residents.find(r => norm(r.flat_number || '') === flatNorm) || null;
  return {
    block_name: matched?.block_name || block_name,
    flat_number: matched?.flat_number || flat_number,
    resident_id: matched?.id || null
  };
}

async function openLivePhotoCamera() {
  saveEntryDraftFromDom();
  openSheet(`
    <div class="sheet-card">
      <div class="sheet-head">
        <div class="sheet-title">Capture Visitor Photo</div>
        <button type="button" class="sheet-close" id="sheet-close">✕</button>
      </div>
      <div style="position:relative;border-radius:16px;overflow:hidden;background:#0F1429;aspect-ratio:4/3;margin-bottom:12px">
        <video id="live-photo-video" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;display:block"></video>
        <div id="live-cam-status" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:600;padding:12px;text-align:center">Starting camera...</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:8px">
        <button type="button" class="btn-rect-blue" id="btn-take-live-photo">Capture</button>
        <button type="button" class="btn-rect-blue" style="background:#EFEBF9;color:#3B2296;box-shadow:none" id="btn-flip-cam">Flip Camera</button>
      </div>
      <button type="button" class="login-signup-link" style="width:100%;text-align:center;padding:6px" id="btn-fallback-file-cam">Use Device Camera / Gallery</button>
    </div>
  `);

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera API unavailable');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: state.cameraFacing }, width: { ideal: 640 }, height: { ideal: 640 } },
      audio: false
    });
    state.cameraStream = stream;
    const video = document.getElementById('live-photo-video');
    const status = document.getElementById('live-cam-status');
    if (video) {
      video.srcObject = stream;
      await video.play().catch(() => {});
    }
    if (status) status.style.display = 'none';
  } catch {
    const status = document.getElementById('live-cam-status');
    if (status) status.textContent = 'Camera permission needed. Tap "Use Device Camera / Gallery" below.';
  }
}

async function handleDecodedQr(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return;
  stopCamera();
  let found = state.visitors.find(v => (v.qr_code || '').toUpperCase() === code || v.id === rawCode);
  if (!found && state.user?.society_id) {
    try {
      const { data } = await supabase.from('visitors').select('*').eq('qr_code', code).limit(1);
      if (data && data.length) {
        found = data[0];
        state.visitors = [found, ...state.visitors.filter(x => x.id !== found.id)];
      }
    } catch { /* ignore */ }
  }
  if (!found) {
    showToast('No visitor found for QR: ' + code, 'error');
    closeSheet();
    return;
  }
  playAlertBeep();
  showToast('QR Verified: ' + found.visitor_name, 'success');
  navigate('visitor_details', { visitorId: found.id });
}

async function openLiveQrScanner() {
  openSheet(`
    <div class="sheet-card">
      <div class="sheet-head">
        <div class="sheet-title">Scan Visitor QR Code</div>
        <button type="button" class="sheet-close" id="sheet-close">✕</button>
      </div>
      <div style="position:relative;border-radius:16px;overflow:hidden;background:#0F1429;aspect-ratio:1/1;margin-bottom:12px">
        <video id="live-qr-video" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover;display:block"></video>
        <div style="position:absolute;inset:18%;border:3px solid #FF9400;border-radius:16px;box-shadow:0 0 0 999px rgba(15,20,41,0.45);pointer-events:none"></div>
        <div id="live-qr-status" style="position:absolute;bottom:10px;left:10px;right:10px;text-align:center;color:#fff;font-size:12px;font-weight:600;background:rgba(15,20,41,0.72);padding:5px 10px;border-radius:99px">Point camera at Visitor QR Code</div>
      </div>
      <form id="qr-verify-form" style="display:flex;gap:8px">
        <input class="sheet-input" style="margin:0;flex:1" name="qr_code" placeholder="Or type GX-XXXXXXXX" required>
        <button type="submit" class="btn-rect-blue" style="width:auto;padding:0 16px;height:44px">Verify</button>
      </form>
    </div>
  `);

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera unavailable');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
    state.cameraStream = stream;
    const video = document.getElementById('live-qr-video');
    if (!video) return;
    video.srcObject = stream;
    await video.play().catch(() => {});

    const detector = ('BarcodeDetector' in window) ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const scanFrame = async () => {
      if (!state.cameraStream || !document.getElementById('live-qr-video')) return;
      try {
        if (video.readyState >= 2) {
          if (detector) {
            const codes = await detector.detect(video);
            if (codes && codes.length && codes[0].rawValue) {
              await handleDecodedQr(codes[0].rawValue);
              return;
            }
          } else if (typeof window.jsQR === 'function') {
            canvas.width = video.videoWidth || 320;
            canvas.height = video.videoHeight || 320;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qr = window.jsQR(imgData.data, canvas.width, canvas.height);
            if (qr && qr.data) {
              await handleDecodedQr(qr.data);
              return;
            }
          }
        }
      } catch { /* keep scanning */ }
      state.qrScanRaf = requestAnimationFrame(scanFrame);
    };
    state.qrScanRaf = requestAnimationFrame(scanFrame);
  } catch {
    const st = document.getElementById('live-qr-status');
    if (st) st.textContent = 'Camera unavailable — enter QR code below.';
  }
}

// ============================================================================
// Event Binding & Live Actions
// ============================================================================
function bindEvents() {
  // Navigation triggers
  document.querySelectorAll('[data-go]').forEach(el => {
    el.onclick = () => navigate(el.dataset.go);
  });

  document.getElementById('btn-back')?.addEventListener('click', goBack);
  document.getElementById('btn-menu')?.addEventListener('click', () => {
    state.drawerOpen = true;
    render();
  });
  document.getElementById('drawer-backdrop')?.addEventListener('click', () => {
    state.drawerOpen = false;
    render();
  });

  // Sheet close & Exit confirm
  document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
  document.getElementById('sheet-close-2')?.addEventListener('click', closeSheet);
  document.getElementById('sheet-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'sheet-overlay') closeSheet();
  });
  document.getElementById('btn-confirm-exit')?.addEventListener('click', () => {
    if (window.GuardXAndroid && typeof window.GuardXAndroid.exitApp === 'function') {
      window.GuardXAndroid.exitApp();
    } else {
      closeSheet();
      showToast('Press Home to minimize app', 'info');
    }
  });

  // Live Camera Photo modal controls
  document.getElementById('btn-take-live-photo')?.addEventListener('click', () => {
    const video = document.getElementById('live-photo-video');
    if (!video || !video.videoWidth) {
      showToast('Camera not ready yet', 'info');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 320;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;
    canvas.getContext('2d').drawImage(video, sx, sy, side, side, 0, 0, 320, 320);
    state.capturedPhoto = canvas.toDataURL('image/jpeg', 0.78);
    stopCamera();
    state.sheet = null;
    showToast('Photo captured!', 'success');
    render();
  });

  document.getElementById('btn-flip-cam')?.addEventListener('click', () => {
    state.cameraFacing = state.cameraFacing === 'environment' ? 'user' : 'environment';
    stopCamera();
    openLivePhotoCamera();
  });

  document.getElementById('btn-fallback-file-cam')?.addEventListener('click', () => {
    stopCamera();
    state.sheet = null;
    render();
    setTimeout(() => document.getElementById('entry-photo-input')?.click(), 60);
  });

  // SCREEN 1: Login & Sign Up (Real Supabase Auth + Account Creation)
  document.getElementById('btn-login-primary')?.addEventListener('click', () => {
    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head">
          <div class="sheet-title">Security Guard Login</div>
          <button type="button" class="sheet-close" id="sheet-close">✕</button>
        </div>
        <form id="custom-login-form">
          <input class="sheet-input" name="identifier" type="tel" placeholder="Mobile Number" value="9820000001" required>
          <input class="sheet-input" name="password" type="password" placeholder="Password" value="123456" required>
          <button type="submit" class="btn-pill-blue">Login</button>
        </form>
      </div>
    `);
  });

  document.getElementById('btn-open-signup')?.addEventListener('click', async () => {
    let socs = state.societies;
    if (!socs.length) {
      try {
        const { data } = await supabase.from('societies').select('id, name').order('name');
        socs = data || [];
        state.societies = socs;
      } catch { socs = []; }
    }
    const socOptions = socs.length
      ? socs.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')
      : '<option value="">Default Society</option>';

    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head">
          <div class="sheet-title">Guard Sign Up</div>
          <button type="button" class="sheet-close" id="sheet-close">✕</button>
        </div>
        <form id="guard-signup-form">
          <input class="sheet-input" name="full_name" placeholder="Full Name" required>
          <input class="sheet-input" name="mobile" type="tel" placeholder="Mobile Number (10 digits)" required>
          <select class="sheet-input" name="society_id" required>${socOptions}</select>
          <input class="sheet-input" name="block_name" placeholder="Assigned Gate / Block (e.g. Main Gate)" value="Main Gate">
          <input class="sheet-input" name="password" type="password" placeholder="Create Password (min 4 chars)" minlength="4" required>
          <button type="submit" class="btn-pill-blue">Create Guard Account</button>
        </form>
      </div>
    `);
  });

  document.getElementById('custom-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      state.user = await loginUser(String(fd.get('identifier') || '').trim(), String(fd.get('password') || ''), ROLE);
      showToast('Welcome, ' + state.user.full_name, 'success');
      state.sheet = null;
      state.historyStack = [];
      state.screen = 'dashboard';
      setupRealtime();
      await loadData();
    } catch (err) {
      showToast(err.message || 'Invalid mobile number or password', 'error');
    }
  });

  document.getElementById('guard-signup-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const full_name = String(fd.get('full_name') || '').trim();
    const mobile = String(fd.get('mobile') || '').trim();
    const password = String(fd.get('password') || '').trim();
    const society_id = String(fd.get('society_id') || '') || null;
    const block_name = String(fd.get('block_name') || 'Main Gate').trim();
    try {
      await createGuardxUser({
        society_id,
        role: ROLE,
        full_name,
        mobile,
        block_name,
        flat_number: block_name,
        password
      });
      state.user = await loginUser(mobile, password, ROLE);
      showToast('Guard account created & logged in!', 'success');
      state.sheet = null;
      state.historyStack = [];
      state.screen = 'dashboard';
      setupRealtime();
      await loadData();
    } catch (err) {
      showToast(err.message || 'Signup failed. Mobile may already exist.', 'error');
    }
  });

  // SCREEN 2: Dashboard actions
  document.getElementById('btn-bell')?.addEventListener('click', () => {
    const pending = state.visitors.filter(v => v.status === 'Pending');
    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head">
          <div class="sheet-title">Gate Notifications</div>
          <button type="button" class="sheet-close" id="sheet-close">✕</button>
        </div>
        ${pending.length ? pending.map(v => `
          <div class="block-row" style="padding:10px 0">
            <div>
              <div class="block-name">${escapeHtml(v.visitor_name)}</div>
              <div class="block-mobile">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)} · Pending</div>
            </div>
            <button type="button" class="pill-status-toggle is-allowed" data-open-visitor="${v.id}">View</button>
          </div>
        `).join('') : '<div class="empty-msg" style="padding:14px 0">No new gate alerts.</div>'}
      </div>
    `);
  });

  document.getElementById('btn-kpi-pending')?.addEventListener('click', () => {
    const pending = state.visitors.find(v => v.status === 'Pending');
    if (pending) {
      navigate('visitor_details', { visitorId: pending.id });
    } else {
      navigate('history');
    }
  });

  // SCREEN 3: New Visitor Entry — Live Camera + Custom Category + Manual Flat
  document.getElementById('btn-capture-photo')?.addEventListener('click', openLivePhotoCamera);
  document.getElementById('lbl-capture-photo')?.addEventListener('click', openLivePhotoCamera);

  document.getElementById('entry-photo-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    saveEntryDraftFromDom();
    const reader = new FileReader();
    reader.onload = () => {
      state.capturedPhoto = reader.result;
      render();
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('entry-category')?.addEventListener('change', (e) => {
    const isCustom = e.target.value === 'Other / Custom';
    const wrap = document.getElementById('custom-cat-wrap');
    const inp = document.getElementById('entry-custom-cat');
    if (wrap) wrap.style.display = isCustom ? 'flex' : 'none';
    if (inp) {
      inp.required = isCustom;
      if (isCustom) inp.focus();
    }
  });

  document.getElementById('entry-mobile')?.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    const match = state.blocked.find(b => b.status === 'Blocked' && b.mobile === val);
    const alertEl = document.getElementById('entry-block-alert');
    if (match && alertEl) {
      alertEl.style.display = 'block';
      alertEl.textContent = `Blocked Person: ${match.full_name} is not allowed.`;
    } else if (alertEl) {
      alertEl.style.display = 'none';
    }
  });

  document.getElementById('new-entry-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const visitor_name = String(fd.get('visitor_name') || '').trim();
    const mobile = String(fd.get('mobile') || '').trim();
    const selectedCat = String(fd.get('category') || 'Delivery Boy');
    const customCat = String(fd.get('custom_category') || '').trim();
    const category = (selectedCat === 'Other / Custom' && customCat) ? customCat : selectedCat;
    const flatRaw = String(fd.get('flat_input') || '').trim();

    const blockedMatch = state.blocked.find(b => b.status === 'Blocked' && b.mobile === mobile);
    if (blockedMatch) {
      showToast(`${blockedMatch.full_name} is blocked and cannot enter.`, 'error');
      return;
    }

    const parsedFlat = parseFlatAndResident(flatRaw);
    const purposeMap = {
      'Delivery Boy': 'Parcel Delivery',
      'Guest': 'Family Visit',
      'Worker': 'Maintenance',
      'Maid': 'Household Help',
      'Cab': 'Pickup / Drop',
      'Staff': 'Society Staff'
    };

    const newVisitor = {
      id: 'local-' + Date.now(),
      society_id: state.user?.society_id || null,
      gate_id: state.gates[0]?.id || null,
      guard_id: state.user?.id || null,
      resident_id: parsedFlat.resident_id,
      visitor_name,
      mobile,
      category,
      block_name: parsedFlat.block_name,
      flat_number: parsedFlat.flat_number,
      purpose: String(fd.get('purpose') || '').trim() || purposeMap[category] || category,
      photo_url: state.capturedPhoto || null,
      status: 'Inside',
      entry_time: new Date().toISOString(),
      qr_code: 'GX-' + Math.random().toString(36).slice(2, 10).toUpperCase()
    };

    let created = newVisitor;
    if (state.user?.society_id) {
      const { id, entry_time, qr_code, ...insertPayload } = newVisitor;
      const { data, error } = await supabase.from('visitors').insert(insertPayload).select().single();
      if (error) {
        showToast('Database error: ' + error.message, 'error');
        return;
      }
      if (data) {
        created = data;
        const flatTxt = `${insertPayload.block_name} - ${insertPayload.flat_number}`;
        const notifType = category === 'Delivery Boy' ? 'delivery' : 'visitor';
        const guardName = state.user?.full_name || 'Security Guard';
        await supabase.from('notifications').insert([
          {
            society_id: state.user.society_id,
            target_role: 'resident',
            target_user_id: insertPayload.resident_id,
            title: `New Visitor at ${insertPayload.block_name}`,
            message: `${visitor_name} (${category}) logged by ${guardName} for ${flatTxt} · ${insertPayload.purpose}.`,
            type: notifType
          },
          {
            society_id: state.user.society_id,
            target_role: 'incharge',
            target_user_id: null,
            title: `New Visitor Entry — ${flatTxt}`,
            message: `${visitor_name} (${category}) entered via ${guardName} for ${flatTxt}.`,
            type: notifType
          },
          {
            society_id: state.user.society_id,
            target_role: 'super_admin',
            target_user_id: null,
            title: `Visitor Entry (${state.user.society_name || 'Society'})`,
            message: `${visitor_name} (${category}) logged for ${flatTxt}.`,
            type: notifType
          }
        ]);
      }
    }

    state.visitors = [created, ...state.visitors];
    state.capturedPhoto = null;
    state.entryDraft = { visitor_name: '', mobile: '', category: 'Delivery Boy', custom_category: '', flat_input: '', purpose: '' };
    showToast('Visitor entry saved to database', 'success');
    navigate('visitor_details', { visitorId: created.id });
  });

  // SCREEN 4: Visitor Details Approve / Reject
  document.querySelectorAll('[data-detail-approve]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.detailApprove;
      const v = state.visitors.find(x => x.id === id);
      if (v) v.status = 'Inside';
      if (state.user?.society_id && !id.startsWith('demo-') && !id.startsWith('local-')) {
        await supabase.from('visitors').update({ status: 'Inside' }).eq('id', id);
      }
      showToast('Visitor approved (Inside)', 'success');
      render();
    };
  });

  document.querySelectorAll('[data-detail-reject]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.detailReject;
      const v = state.visitors.find(x => x.id === id);
      if (v) {
        v.status = v.status === 'Inside' ? 'Out' : 'Rejected';
        v.exit_time = new Date().toISOString();
      }
      if (state.user?.society_id && !id.startsWith('demo-') && !id.startsWith('local-')) {
        await supabase.from('visitors').update({ status: v.status, exit_time: v.exit_time }).eq('id', id);
        if (v.status === 'Out') {
          const flatTxt = `${v.block_name || 'A Block'} - ${v.flat_number || '101'}`;
          await supabase.from('notifications').insert([
            {
              society_id: state.user.society_id,
              target_role: 'resident',
              target_user_id: v.resident_id || null,
              title: `Visitor Exit — ${v.visitor_name}`,
              message: `${v.visitor_name} exited from ${flatTxt}.`,
              type: 'exit'
            },
            {
              society_id: state.user.society_id,
              target_role: 'incharge',
              target_user_id: null,
              title: `Visitor Exit at ${v.block_name || 'Gate'}`,
              message: `${v.visitor_name} (${flatTxt}) marked Out.`,
              type: 'exit'
            }
          ]);
        }
      }
      showToast(v?.status === 'Out' ? 'Visitor marked Out' : 'Visitor rejected', 'info');
      render();
    };
  });

  // Open Visitor Details from Live / History / Notifications
  document.querySelectorAll('[data-open-visitor]').forEach(btn => {
    btn.onclick = () => navigate('visitor_details', { visitorId: btn.dataset.openVisitor });
  });

  // SCREEN 5: Refresh Live Visitors
  document.getElementById('btn-refresh')?.addEventListener('click', async () => {
    showToast('Refreshing live visitors...', 'info');
    await loadData();
  });

  // SCREEN 6: Visitor History Search & View All
  document.getElementById('history-search')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
    const inp = document.getElementById('history-search');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  document.getElementById('btn-view-all-history')?.addEventListener('click', () => {
    state.showAllHistory = !state.showAllHistory;
    render();
  });

  // SCREEN 5 & 7: Live Camera QR Scanner Trigger
  document.getElementById('btn-live-scan-qr')?.addEventListener('click', openLiveQrScanner);
  document.getElementById('qr-scan-trigger')?.addEventListener('click', openLiveQrScanner);

  document.getElementById('qr-verify-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = String(new FormData(e.target).get('qr_code') || '').trim();
    await handleDecodedQr(code);
  });

  // SCREEN 8: Reports Tabs & Export
  document.querySelectorAll('[data-report-range]').forEach(btn => {
    btn.onclick = () => {
      state.reportRange = btn.dataset.reportRange;
      render();
    };
  });

  document.getElementById('btn-download-report')?.addEventListener('click', () => {
    downloadCSV(`guard-report-${state.reportRange.toLowerCase()}.csv`, state.visitors.map(v => ({
      Name: v.visitor_name,
      Mobile: v.mobile,
      Category: v.category,
      Flat: `${v.block_name} - ${v.flat_number}`,
      Status: v.status,
      EntryTime: v.entry_time,
      ExitTime: v.exit_time || ''
    })));
  });

  // SCREEN 9: Block / Allow Toggle & Manage List
  document.querySelectorAll('[data-toggle-block]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.toggleBlock;
      const b = state.blocked.find(x => x.id === id);
      if (!b) return;
      b.status = b.status === 'Blocked' ? 'Allowed' : 'Blocked';
      if (state.user?.society_id && !id.startsWith('blk-')) {
        await supabase.from('blocked_persons').update({ status: b.status }).eq('id', id);
      }
      showToast(`${b.full_name} marked ${b.status}`, 'success');
      render();
    };
  });

  document.getElementById('btn-manage-list')?.addEventListener('click', () => {
    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head">
          <div class="sheet-title">Add to Block / Allow List</div>
          <button type="button" class="sheet-close" id="sheet-close">✕</button>
        </div>
        <form id="add-block-form">
          <input class="sheet-input" name="full_name" placeholder="Full Name" required>
          <input class="sheet-input" name="mobile" type="tel" placeholder="Mobile Number" required>
          <input class="sheet-input" name="reason" placeholder="Reason (optional)" value="Security restriction">
          <select class="sheet-input" name="status">
            <option value="Blocked">Blocked</option>
            <option value="Allowed">Allowed</option>
          </select>
          <button type="submit" class="btn-pill-blue">Save Person</button>
        </form>
      </div>
    `);
  });

  document.getElementById('add-block-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const entry = {
      id: 'blk-' + Date.now(),
      society_id: state.user?.society_id || null,
      full_name: String(fd.get('full_name') || '').trim(),
      mobile: String(fd.get('mobile') || '').trim(),
      reason: String(fd.get('reason') || 'Security restriction').trim(),
      status: String(fd.get('status') || 'Blocked')
    };
    if (state.user?.society_id) {
      try {
        const { id, ...insertPayload } = entry;
        const { data } = await supabase.from('blocked_persons').insert(insertPayload).select().single();
        if (data) entry.id = data.id;
      } catch { /* keep local */ }
    }
    state.blocked = [entry, ...state.blocked];
    showToast(`${entry.full_name} added (${entry.status})`, 'success');
    closeSheet();
  });

  // SCREEN 10: Settings Rows
  document.querySelectorAll('[data-setting]').forEach(btn => {
    btn.onclick = () => {
      const type = btn.dataset.setting;
      if (type === 'profile') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head">
              <div class="sheet-title">Profile Settings</div>
              <button type="button" class="sheet-close" id="sheet-close">✕</button>
            </div>
            <div style="text-align:center;margin-bottom:14px">
              <img src="${getAvatarUrl(state.user?.full_name, state.user?.photo_url)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;background:#DCEBFF;margin-bottom:8px">
              <div style="font-weight:700;font-size:16px">${escapeHtml(state.user?.full_name || 'Rahul Kumar')}</div>
              <div style="font-size:13px;color:#64748B">Security Guard · ${escapeHtml(state.user?.mobile || '9820000001')}</div>
            </div>
            <button type="button" class="btn-pill-blue" id="sheet-close">Done</button>
          </div>
        `);
      } else if (type === 'password') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head">
              <div class="sheet-title">Change Password</div>
              <button type="button" class="sheet-close" id="sheet-close">✕</button>
            </div>
            <form id="change-pw-form">
              <input class="sheet-input" type="password" name="old_pw" placeholder="Current Password" required>
              <input class="sheet-input" type="password" name="new_pw" placeholder="New Password" minlength="4" required>
              <button type="submit" class="btn-pill-blue">Update Password</button>
            </form>
          </div>
        `);
      } else if (type === 'language') {
        state.language = state.language === 'English' ? 'Hindi' : 'English';
        showToast('Language set to ' + state.language, 'success');
        render();
      } else if (type === 'notifications') {
        state.notificationsEnabled = !state.notificationsEnabled;
        showToast(`Notifications ${state.notificationsEnabled ? 'Enabled' : 'Muted'}`, 'info');
      } else if (type === 'about') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head">
              <div class="sheet-title">About App</div>
              <button type="button" class="sheet-close" id="sheet-close">✕</button>
            </div>
            <p style="font-size:13.5px;color:#374151;line-height:1.5;margin-bottom:14px">
              <strong>Security Guard App (GUARDX)</strong><br>
              Version 2.0 · Society Gate &amp; Visitor Management System powered by Supabase Realtime.
            </p>
            <button type="button" class="btn-pill-blue" id="sheet-close">Close</button>
          </div>
        `);
      }
    };
  });

  document.getElementById('change-pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await changeGuardxPassword(state.user.id, fd.get('old_pw'), fd.get('new_pw'));
      showToast('Password updated successfully', 'success');
      closeSheet();
    } catch (err) {
      showToast(err.message || 'Could not update password', 'error');
    }
  });

  document.getElementById('btn-settings-logout')?.addEventListener('click', () => {
    stopCamera();
    clearSession(ROLE);
    state.user = null;
    state.screen = 'login';
    render();
    showToast('Logged out', 'info');
  });
}

// Initialize app (optional ?screen=<id> query param for direct preview/testing)
const urlScreen = new URLSearchParams(window.location.search).get('screen');
const validScreens = ['login', 'dashboard', 'new_entry', 'visitor_details', 'live', 'history', 'qr', 'reports', 'blocked', 'settings'];
if (urlScreen && validScreens.includes(urlScreen)) {
  if (urlScreen !== 'login' && !state.user) {
    state.user = {
      id: 'demo-guard-1',
      full_name: 'Rahul Kumar',
      mobile: '9820000001',
      role: 'guard',
      society_name: 'Green Park Society',
      photo_url: './assets/avatar-rahul.jpg'
    };
  }
  state.screen = urlScreen;
  state.visitors = [...DEMO_VISITORS];
  state.residents = [...DEMO_RESIDENTS];
  state.blocked = [...DEMO_BLOCKED];
  render();
} else if (state.user) {
  render();
  setupRealtime();
  loadData();
} else {
  render();
}
