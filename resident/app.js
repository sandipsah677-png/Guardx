import {
  supabase, getSession, setSession, clearSession, applyUserTheme,
  loginUser, changeGuardxPassword,
  showToast, escapeHtml, playAlertBeep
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

function formatDateAndTime(ts) {
  if (!ts) return 'Today, 2:15 PM';
  const d = new Date(ts);
  const isToday = d.toDateString() === new Date().toDateString();
  const datePart = isToday ? 'Today' : d.toLocaleDateString([], { day: '2-digit', month: 'short' });
  return `${datePart}, ${formatTime(ts)}`;
}

const ROLE = 'resident';
const root = document.getElementById('app');

const AVATAR_POOL = [
  '../guard/assets/avatar-rahul.jpg',
  '../guard/assets/avatar-vikash.jpg',
  '../guard/assets/avatar-pooja.jpg',
  '../guard/assets/avatar-suresh.jpg'
];

function getAvatarUrl(name, photoUrl) {
  if (photoUrl) return photoUrl;
  const n = (name || '').toLowerCase();
  if (n.includes('pooja') || n.includes('priya') || n.includes('neha') || n.includes('anita')) {
    return '../guard/assets/avatar-pooja.jpg';
  }
  if (n.includes('vikash') || n.includes('vikas')) return '../guard/assets/avatar-vikash.jpg';
  if (n.includes('suresh') || n.includes('ramesh')) return '../guard/assets/avatar-suresh.jpg';
  if (n.includes('rahul')) return '../guard/assets/avatar-rahul.jpg';
  let sum = 0;
  for (let i = 0; i < n.length; i++) sum += n.charCodeAt(i);
  return AVATAR_POOL[sum % AVATAR_POOL.length];
}

const DEMO_VISITORS = [
  {
    id: 'demo-1',
    visitor_name: 'Rahul Kumar',
    mobile: '9876543210',
    category: 'Delivery Boy',
    delivery_company: 'Amazon',
    block_name: 'A Block',
    flat_number: '101',
    purpose: 'Parcel Delivery',
    status: 'Inside',
    entry_time: new Date(new Date().setHours(14, 15, 0, 0)).toISOString(),
    photo_url: '../guard/assets/avatar-rahul.jpg'
  },
  {
    id: 'demo-2',
    visitor_name: 'Vikash Singh',
    mobile: '9876543211',
    category: 'Delivery Boy',
    delivery_company: 'Flipkart',
    block_name: 'A Block',
    flat_number: '101',
    purpose: 'Package Delivery',
    status: 'Inside',
    entry_time: new Date(new Date().setHours(13, 50, 0, 0)).toISOString(),
    photo_url: '../guard/assets/avatar-vikash.jpg'
  },
  {
    id: 'demo-3',
    visitor_name: 'Suresh Yadav',
    mobile: '9876543213',
    category: 'Delivery Boy',
    delivery_company: 'Zomato',
    block_name: 'A Block',
    flat_number: '101',
    purpose: 'Food Delivery',
    status: 'Out',
    entry_time: new Date(new Date().setHours(13, 20, 0, 0)).toISOString(),
    photo_url: '../guard/assets/avatar-suresh.jpg'
  },
  {
    id: 'demo-4',
    visitor_name: 'Pooja Gupta',
    mobile: '9876543212',
    category: 'Guest',
    block_name: 'A Block',
    flat_number: '101',
    purpose: 'Family Visit',
    status: 'Out',
    entry_time: new Date(new Date().setHours(12, 45, 0, 0)).toISOString(),
    photo_url: '../guard/assets/avatar-pooja.jpg'
  }
];

const DEMO_DELIVERIES = [
  { id: 'del-1', company: 'Amazon', visitor_name: 'Rahul Kumar', flat: 'A Block - 101', time: new Date(new Date().setHours(14, 15, 0, 0)).toISOString(), status: 'Delivered' },
  { id: 'del-2', company: 'Flipkart', visitor_name: 'Vikash Singh', flat: 'A Block - 101', time: new Date(new Date().setHours(13, 50, 0, 0)).toISOString(), status: 'Delivered' },
  { id: 'del-3', company: 'Zomato', visitor_name: 'Suresh Yadav', flat: 'A Block - 101', time: new Date(new Date().setHours(13, 20, 0, 0)).toISOString(), status: 'Pending' }
];

const DEMO_NOTIFICATIONS = [
  { id: 'n-1', type: 'visitor', title: 'New Visitor Alert', message: 'Rahul Kumar arrived at Main Gate for A Block - 101.', time: '2:15 PM', read: false, range: 'Daily' },
  { id: 'n-2', type: 'delivery', title: 'Delivery Boy Alert', message: 'Amazon parcel delivery at gate for A Block - 101.', time: '1:50 PM', read: false, range: 'Daily' },
  { id: 'n-3', type: 'exit', title: 'Visitor Exit Alert', message: 'Suresh Yadav exited from Main Gate.', time: '1:20 PM', read: true, range: 'Daily' },
  { id: 'n-4', type: 'security', title: 'Security Alert', message: 'Main Gate night patrol check completed safely.', time: '11:30 AM', read: false, range: 'Daily' }
];

const LOCAL_SERVICES = [
  { id: 'painter', name: 'Painter', contact: 'Raju Painter · 9811223344', tint: '#EFEBF9', color: '#3B2296' },
  { id: 'plumber', name: 'Plumber', contact: 'Mohan Plumber · 9811223355', tint: '#E9EFFE', color: '#2952E3' },
  { id: 'electrician', name: 'Electrician', contact: 'Deepak Electric · 9811223366', tint: '#FFF2E0', color: '#FF6B00' },
  { id: 'maid', name: 'Maid', contact: 'Sunita Devi · 9811223377', tint: '#E6F9F1', color: '#059669' }
];

const state = {
  user: getSession(ROLE),
  screen: getSession(ROLE) ? 'dashboard' : 'login',
  prevScreen: 'dashboard',
  drawerOpen: false,
  showPassword: false,
  selectedVisitorId: null,
  historySearch: '',
  showAllHistory: false,
  deliverySearch: '',
  showAllDeliveries: false,
  notifTab: 'Daily',
  complaintPhoto: null,
  profilePhotoDraft: null,
  language: 'English',
  pushEnabled: true,
  soundEnabled: true,
  darkMode: false,
  visitors: [],
  deliveries: [],
  notifications: [],
  sheet: null
};

if (state.user?.settings) {
  state.darkMode = !!state.user.settings.dark_mode;
  state.soundEnabled = state.user.settings.sound_alert !== false;
  state.pushEnabled = state.user.settings.push_notifications !== false;
  applyUserTheme(state.user);
}

// ============================================================================
// Pixel-Accurate SVG Icons
// ============================================================================
const svgIcons = {
  residentLogo: `
    <svg class="login-shield" style="width:84px;height:90px;margin-bottom:10px" viewBox="0 0 110 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M55 6L14 21V56C14 84 32 104 55 114C78 104 96 84 96 56V21L55 6Z" fill="#1749A8" stroke="#0F2D6B" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M55 13L21 25.5V56C21 79 36 96.5 55 105.5C74 96.5 89 79 89 56V25.5L55 13Z" fill="#3B82F6"/>
      <path d="M55 32L31 52H37V78H73V52H79L55 32Z" fill="#FFFFFF"/>
      <rect x="48" y="61" width="14" height="17" rx="2" fill="#1655C0"/>
      <rect x="42" y="51" width="8" height="7" rx="1.5" fill="#93C5FD"/>
      <rect x="60" y="51" width="8" height="7" rx="1.5" fill="#93C5FD"/>
    </svg>
  `,
  menu: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  back: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  arrowRight: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>`,
  bellFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>`,
  eyeOpen: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-7 0-11-7-11-7a21.8 21.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a21.8 21.8 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  phoneFilled: `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z"/></svg>`,
  lockFilled: `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M7.5 11V7.5a4.5 4.5 0 0 1 9 0V11" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="16" r="1.4" fill="#FFFFFF"/></svg>`,
  personFilled: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 20c0-3.8 3.4-6.5 7.5-6.5s7.5 2.7 7.5 6.5v1h-15v-1Z"/></svg>`,
  groupFilled: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5H3Z"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.2 14.3c.6-.2 1.2-.3 1.8-.3 2.5 0 4.5 1.5 4.5 4v1h-5.3c0-1.9-.4-3.4-1-4.7Z"/></svg>`,
  houseFilled: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3Z"/></svg>`,
  clockFilled: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M12 7v5l3.2 2" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  usersBlue: `<svg width="28" height="28" viewBox="0 0 24 24" fill="#1558C8"><circle cx="12" cy="7.5" r="3.2"/><path d="M6.5 18.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5v.5h-11v-.5Z"/><circle cx="5.5" cy="9.5" r="2.2"/><path d="M1.5 18.5c0-2.2 1.7-3.6 4-3.6.6 0 1.2.1 1.7.3-.9 1-1.4 2.1-1.4 3.3v.5H1.5v-.5Z"/><circle cx="18.5" cy="9.5" r="2.2"/><path d="M22.5 18.5c0-2.2-1.7-3.6-4-3.6-.6 0-1.2.1-1.7.3.9 1 1.4 2.1 1.4 3.3v.5h4.3v-.5Z"/></svg>`,
  historyGreen: `<svg width="27" height="27" viewBox="0 0 24 24" fill="#22A047"><circle cx="12" cy="12" r="10"/><path d="M12 7v5.2l3.2 2" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round"/></svg>`,
  deliveryAmber: `<svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="#E58319" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  complaintPurple: `<svg width="27" height="27" viewBox="0 0 24 24" fill="#753AD4"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2Zm-7 10h-2V6h2v6Zm0 3h-2v-2h2v2Z"/></svg>`,
  painter: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><rect x="3" y="3" width="14" height="6" rx="2"/><path d="M17 6h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-7v3"/><rect x="10" y="15" width="4" height="6" rx="1"/></svg>`,
  plumber: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a1.5 1.5 0 0 0 2.1 2.1l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.1-2.1 2.3-2.3Z"/></svg>`,
  electrician: `<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8Z"/></svg>`,
  maid: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3Z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/></svg>`,
  camera: `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M9 3L7.17 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.17L15 3H9Zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2.2a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z"/></svg>`,
  cameraSm: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M9 3L7.17 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.17L15 3H9Zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10Z"/></svg>`,
  search: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`,
  checkSm: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  checkCircle: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  chevronDown: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
  chevronRight: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
  globeFilled: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9.5" fill="currentColor" fill-opacity="0.14"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><line x1="2.8" y1="9.2" x2="21.2" y2="9.2"/><line x1="2.8" y1="14.8" x2="21.2" y2="14.8"/></svg>`,
  infoSm: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="8" r="1.3" fill="#FFFFFF"/><rect x="10.9" y="10.8" width="2.2" height="6.2" rx="1.1" fill="#FFFFFF"/></svg>`,
  volume: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3Zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02Z"/></svg>`,
  moon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>`,
  powerRed: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/><path d="M12 6.8v4.8" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/><path d="M8.8 8.8a4.6 4.6 0 1 0 6.4 0" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/></svg>`,
  homeNav: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L3 10.5V21h6.5v-6h5v6H21V10.5L12 3Z"/></svg>`,
  settingsNav: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.58.23-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.6.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.54c.05.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.58-.23 1.13-.55 1.63-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"/></svg>`
};

function renderCompanyLogo(company) {
  const c = (company || '').toLowerCase();
  if (c.includes('amazon')) {
    return `<div class="delivery-logo amazon"><svg width="32" height="32" viewBox="0 0 36 36"><text x="18" y="19" text-anchor="middle" font-size="14" font-weight="800" fill="#111827" font-family="Inter,sans-serif">a</text><path d="M8 23c6 4 14 4 20 0" fill="none" stroke="#FF9900" stroke-width="2.6" stroke-linecap="round"/><path d="M25 21.5l3.5 1.2-1.2 3.3" fill="none" stroke="#FF9900" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  }
  if (c.includes('flipkart')) {
    return `<div class="delivery-logo flipkart"><svg width="30" height="30" viewBox="0 0 36 36"><rect x="4" y="4" width="28" height="28" rx="7" fill="#2874F0"/><text x="18" y="24" text-anchor="middle" font-size="18" font-weight="800" font-style="italic" fill="#FFE500" font-family="Inter,sans-serif">f</text></svg></div>`;
  }
  return `<div class="delivery-logo zomato"><svg width="32" height="32" viewBox="0 0 36 36"><rect x="3" y="6" width="30" height="24" rx="6" fill="#E23744"/><text x="18" y="22" text-anchor="middle" font-size="9.5" font-weight="800" fill="#FFFFFF" font-family="Inter,sans-serif">zomato</text></svg></div>`;
}

function navigate(screen, opts = {}) {
  if (opts.visitorId) state.selectedVisitorId = opts.visitorId;
  if (state.screen !== screen) state.prevScreen = state.screen;
  state.screen = screen;
  state.drawerOpen = false;
  state.sheet = null;
  render();
  window.scrollTo(0, 0);
}

function goBack() {
  if (state.screen === 'visitor_details' && ['visitor_history', 'live_alert', 'dashboard'].includes(state.prevScreen)) {
    navigate(state.prevScreen);
  } else {
    navigate('dashboard');
  }
}

async function loadData() {
  if (!state.user?.society_id) {
    state.visitors = [...DEMO_VISITORS];
    state.deliveries = [...DEMO_DELIVERIES];
    state.notifications = [...DEMO_NOTIFICATIONS];
    render();
    return;
  }
  try {
    const sid = state.user.society_id;
    const [vis, ntf] = await Promise.all([
      supabase.from('visitors').select('*').eq('resident_id', state.user.id).order('entry_time', { ascending: false }).limit(100),
      supabase.from('notifications').select('*')
        .or(`target_user_id.eq.${state.user.id},and(society_id.eq.${sid},target_role.in.(all,resident),target_user_id.is.null)`)
        .order('created_at', { ascending: false }).limit(50)
    ]);
    // Strict flat privacy: only show visitors belonging to this resident's flat
    state.visitors = vis.data || [];

    const liveDeliveries = state.visitors
      .filter(v => v.category === 'Delivery Boy' || v.delivery_company)
      .map(v => ({
        id: v.id,
        company: v.delivery_company || 'Amazon',
        visitor_name: v.visitor_name,
        flat: `${v.block_name || 'A Block'} - ${v.flat_number || '101'}`,
        time: v.entry_time,
        status: v.status === 'Out' ? 'Delivered' : 'Pending'
      }));
    state.deliveries = liveDeliveries;

    state.notifications = (ntf.data || []).map(n => ({
      id: n.id,
      type: n.type || 'visitor',
      title: n.title || 'New Visitor Alert',
      message: n.message || '',
      time: formatTime(n.created_at),
      read: !!n.is_read,
      range: 'Daily'
    }));
  } catch {
    state.visitors = state.visitors.length ? state.visitors : [...DEMO_VISITORS];
    state.deliveries = state.deliveries.length ? state.deliveries : [...DEMO_DELIVERIES];
    state.notifications = state.notifications.length ? state.notifications : [...DEMO_NOTIFICATIONS];
  }
  render();
}

let rtInitialized = false;
function setupRealtime() {
  if (rtInitialized || !state.user?.society_id) return;
  rtInitialized = true;
  try {
    supabase
      .channel('guardx-resident-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'visitors' }, (payload) => {
        if (payload.new.resident_id === state.user?.id) {
          if (state.soundEnabled) playAlertBeep();
          state.selectedVisitorId = payload.new.id;
          showToast(`New Visitor Alert: ${payload.new.visitor_name}`, 'info');
          loadData();
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'visitors' }, (payload) => {
        if (payload.new.resident_id === state.user?.id) loadData();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        if (payload.new.target_user_id === state.user?.id || payload.new.society_id === state.user?.society_id) {
          loadData();
        }
      })
      .subscribe();
  } catch { /* ignore offline */ }
}

// ============================================================================
// SCREEN 1 – Resident Login
// ============================================================================
function renderLoginScreen() {
  return `
    <div class="login-screen">
      <div class="res-login-top">
        ${svgIcons.residentLogo}
        <h1 class="login-title" style="font-size:24px">Society Resident</h1>
        <p class="login-subtitle" style="margin-bottom:14px">Login to Continue</p>

        <form class="res-login-form" id="resident-login-form">
          <div class="res-input-group">
            <span style="color:var(--blue-accent);display:flex">${svgIcons.phoneFilled}</span>
            <input name="identifier" type="tel" placeholder="Mobile Number" value="9876543210" required>
          </div>
          <div class="res-input-group">
            <span style="color:var(--blue-accent);display:flex">${svgIcons.lockFilled}</span>
            <input name="password" id="login-pw-input" type="${state.showPassword ? 'text' : 'password'}" placeholder="Password" value="123456" required>
            <button type="button" class="res-eye-btn" id="btn-toggle-pw" aria-label="Toggle password">
              ${state.showPassword ? svgIcons.eyeOff : svgIcons.eyeOpen}
            </button>
          </div>
          <button type="submit" class="btn-pill-blue" style="margin-top:6px">
            <span>Login</span>
            <span class="arrow-right-abs">${svgIcons.arrowRight}</span>
          </button>
        </form>

        <div class="res-forgot-row">
          <button type="button" class="login-signup-link" id="btn-forgot-pw">Forgot Password?</button>
        </div>
      </div>

      <div class="res-login-hero">
        <img src="./assets/society-building.jpg" alt="Society Building">
      </div>
    </div>
  `;
}

// ============================================================================
// SCREEN 2 – Dashboard
// ============================================================================
function renderDashboardScreen() {
  const flatLabel = `${state.user?.block_name || 'A Block'} - ${state.user?.flat_number || '101'}`;
  const liveCount = state.visitors.filter(v => v.status === 'Inside').length;
  const recent = state.visitors.slice(0, 2);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svgIcons.menu}</button>
      <div class="header-title">Resident Home</div>
      <button class="header-btn header-btn-right" data-go="notifications" aria-label="Notifications">${svgIcons.bellFilled}</button>
    </header>

    <main class="dashboard-body" style="padding-bottom:14px">
      <div class="flat-card">
        <div class="flat-card-left">
          <div class="flat-icon-circle">${svgIcons.houseFilled}</div>
          <div>
            <div class="flat-card-sub">My Flat</div>
            <div class="flat-card-title">${escapeHtml(flatLabel)}</div>
          </div>
        </div>
        <button type="button" class="status-pill-active" style="border:none;cursor:pointer" data-go="live_alert">● ${liveCount} Live</button>
      </div>

      <div class="kpi-grid-2x2" style="margin-bottom:14px">
        <button type="button" class="kpi-tile tile-blue" data-go="live_alert" style="padding:14px 10px">
          <div class="kpi-tile-icon">${svgIcons.usersBlue}</div>
          <div class="kpi-tile-label" style="font-weight:700">Live Visitors</div>
        </button>

        <button type="button" class="kpi-tile tile-green" data-go="visitor_history" style="padding:14px 10px">
          <div class="kpi-tile-icon">${svgIcons.historyGreen}</div>
          <div class="kpi-tile-label" style="font-weight:700">Visitor History</div>
        </button>

        <button type="button" class="kpi-tile tile-amber" data-go="deliveries" style="padding:14px 10px">
          <div class="kpi-tile-icon">${svgIcons.deliveryAmber}</div>
          <div class="kpi-tile-label" style="font-weight:700">Delivery History</div>
        </button>

        <button type="button" class="kpi-tile tile-purple" data-go="complaint" style="padding:14px 10px">
          <div class="kpi-tile-icon">${svgIcons.complaintPurple}</div>
          <div class="kpi-tile-label" style="font-weight:700">Raise Complaint</div>
        </button>
      </div>

      <div class="section-heading" style="font-size:15px;margin-bottom:8px">Local Services</div>
      <div class="local-services-grid">
        ${LOCAL_SERVICES.map(s => `
          <button type="button" class="local-service-tile" data-service="${s.id}">
            <span class="local-service-icon" style="background:${s.tint};color:${s.color}">${svgIcons[s.id]}</span>
            <span class="local-service-label">${s.name}</span>
          </button>
        `).join('')}
      </div>

      <div class="quick-view-head">
        <div class="section-heading" style="font-size:15px;margin:0">Quick View</div>
        <button type="button" class="link-btn-blue" data-go="visitor_history">All Visitors →</button>
      </div>

      <div class="visitor-list">
        ${recent.map(v => `
          <button type="button" class="visitor-row" style="padding:9px 2px" data-open-visitor="${v.id}">
            <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}" class="visitor-row-avatar" style="width:44px;height:44px">
            <div class="visitor-row-info">
              <div class="visitor-row-name" style="font-size:14px">${escapeHtml(v.visitor_name)}</div>
              <div class="visitor-row-time">${escapeHtml(v.category)} · ${formatTime(v.entry_time)}</div>
            </div>
            <span class="status-circle ${v.status === 'Inside' ? 'in' : 'out'}">${v.status === 'Inside' ? 'In' : 'Out'}</span>
          </button>
        `).join('')}
      </div>
    </main>

    <nav class="bottom-nav">
      <button type="button" class="bnav-btn active" data-go="dashboard">
        ${svgIcons.homeNav}
        <span>Home</span>
      </button>
      <button type="button" class="bnav-btn" data-go="notifications">
        ${svgIcons.bellFilled}
        <span>Notifications</span>
      </button>
      <button type="button" class="bnav-btn" data-go="settings">
        ${svgIcons.settingsNav}
        <span>Settings</span>
      </button>
    </nav>
  `;
}

// ============================================================================
// SCREEN 3 – Live Visitor Alert
// ============================================================================
function renderLiveAlertScreen() {
  const v = state.visitors.find(x => x.status === 'Pending')
    || state.visitors.find(x => x.status === 'Inside')
    || state.visitors[0]
    || DEMO_VISITORS[0];

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Live Visitor Alert</div>
      <div></div>
    </header>

    <div class="alert-banner-red">
      ${svgIcons.bellFilled}
      <span>New Visitor Alert</span>
    </div>

    <main class="alert-body">
      <div class="alert-photo-ring">
        <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}">
      </div>

      <div class="alert-visitor-name">${escapeHtml(v.visitor_name)}</div>
      <div class="alert-category-pill">${escapeHtml(v.category || 'Delivery Boy')}</div>

      <div class="alert-time-card">
        <span style="color:var(--blue-accent);display:flex">${svgIcons.clockFilled}</span>
        <span>Entry Time: <strong>${formatTime(v.entry_time)}</strong></span>
      </div>

      <div class="alert-actions">
        <button type="button" class="btn-pill-blue" data-open-visitor="${v.id}">
          <span>View Details</span>
          ${svgIcons.arrowRight}
        </button>
        <button type="button" class="btn-outline-red" data-go="dashboard">Close</button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 4 – Visitor Details
// ============================================================================
function renderVisitorDetailsScreen() {
  const v = state.visitors.find(x => x.id === state.selectedVisitorId) || state.visitors[0] || DEMO_VISITORS[0];
  const st = v.status || 'Inside';
  const pillCls = st === 'Inside' ? '' : st === 'Pending' ? 'is-pending' : 'is-out';

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Visitor Details</div>
      <div></div>
    </header>

    <main class="details-body">
      <div class="details-avatar-wrap">
        <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}" class="details-avatar">
        <span class="details-status-pill ${pillCls}">${svgIcons.checkSm} ${escapeHtml(st)}</span>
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
            <div class="detail-label">Mobile Number</div>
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
            <div class="detail-label">Flat / Room Number</div>
            <div class="detail-value">${escapeHtml(v.block_name || 'A Block')} - ${escapeHtml(v.flat_number || '101')}</div>
          </div>
        </div>
        <div class="detail-row">
          <div class="detail-icon">${svgIcons.personFilled}</div>
          <div>
            <div class="detail-label">Purpose</div>
            <div class="detail-value">${escapeHtml(v.purpose || 'Visit')}</div>
          </div>
        </div>
        <div class="detail-row">
          <div class="detail-icon">${svgIcons.clockFilled}</div>
          <div>
            <div class="detail-label">Entry Time</div>
            <div class="detail-value">${formatTime(v.entry_time)}${v.exit_time ? ` · Out: ${formatTime(v.exit_time)}` : ''}</div>
          </div>
        </div>
        <div class="detail-row">
          <div class="detail-icon" style="color:var(--green-solid)">${svgIcons.checkCircle}</div>
          <div>
            <div class="detail-label">Status</div>
            <div class="detail-value" style="color:${st === 'Inside' ? 'var(--green-solid)' : 'var(--red-solid)'}">${escapeHtml(st)}</div>
          </div>
        </div>
      </div>

      <div style="margin-top:auto;padding-top:16px">
        <button type="button" class="btn-pill-blue" data-go="visitor_history">
          <span>View History</span>
          ${svgIcons.arrowRight}
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 5 – Visitor History
// ============================================================================
function renderVisitorHistoryScreen() {
  const q = state.historySearch.trim().toLowerCase();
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
        <input class="search-box-input" id="history-search" placeholder="Search..." value="${escapeHtml(state.historySearch)}">
      </div>

      <div class="visitor-list">
        ${visible.map(v => {
          const isIn = v.status === 'Inside';
          return `
            <button type="button" class="visitor-row" data-open-visitor="${v.id}">
              <img src="${getAvatarUrl(v.visitor_name, v.photo_url)}" alt="${escapeHtml(v.visitor_name)}" class="visitor-row-avatar">
              <div class="visitor-row-info">
                <div class="visitor-row-name">${escapeHtml(v.visitor_name)}</div>
                <div class="visitor-row-sub">${escapeHtml(v.block_name || 'A Block')} - ${escapeHtml(v.flat_number || '101')}</div>
                <div class="visitor-row-time">${formatTime(v.entry_time)}</div>
              </div>
              <span class="status-circle ${isIn ? 'in' : 'out'}">${isIn ? 'In' : 'Out'}</span>
            </button>
          `;
        }).join('') || '<div class="empty-msg">No visitors found.</div>'}
      </div>

      <div style="margin-top:auto;padding-top:14px">
        <button type="button" class="btn-rect-blue" id="btn-view-all-history">
          <span>${state.showAllHistory ? 'Show Recent' : 'View All'}</span>
          ${svgIcons.arrowRight}
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 6 – Delivery Details
// ============================================================================
function renderDeliveriesScreen() {
  const q = state.deliverySearch.trim().toLowerCase();
  const list = (state.deliveries.length ? state.deliveries : DEMO_DELIVERIES).filter(d =>
    d.company.toLowerCase().includes(q) || d.flat.toLowerCase().includes(q) || (d.visitor_name || '').toLowerCase().includes(q)
  );
  const visible = (state.showAllDeliveries || q) ? list : list.slice(0, 3);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Delivery Details</div>
      <div></div>
    </header>

    <main class="history-body">
      <div class="search-box-wrap">
        ${svgIcons.search}
        <input class="search-box-input" id="delivery-search" placeholder="Search..." value="${escapeHtml(state.deliverySearch)}">
      </div>

      <div class="visitor-list">
        ${visible.map(d => {
          const isDel = d.status === 'Delivered';
          return `
            <div class="delivery-row">
              ${renderCompanyLogo(d.company)}
              <div class="visitor-row-info">
                <div class="visitor-row-name">${escapeHtml(d.company)}</div>
                <div class="visitor-row-sub">${escapeHtml(d.flat)}</div>
                <div class="visitor-row-time">${formatDateAndTime(d.time)}</div>
              </div>
              <span class="delivery-status-ic ${isDel ? 'delivered' : 'pending'}" title="${escapeHtml(d.status)}">
                ${isDel ? svgIcons.checkCircle : svgIcons.clockFilled}
              </span>
            </div>
          `;
        }).join('') || '<div class="empty-msg">No delivery records.</div>'}
      </div>

      <div style="margin-top:auto;padding-top:14px">
        <button type="button" class="btn-rect-blue" id="btn-view-all-deliveries">
          <span>${state.showAllDeliveries ? 'Show Recent' : 'View All Deliveries'}</span>
          ${svgIcons.arrowRight}
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 7 – Raise Complaint
// ============================================================================
function renderComplaintScreen() {
  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Raise Complaint</div>
      <div></div>
    </header>

    <main class="complaint-body">
      <form id="complaint-form" style="display:flex;flex-direction:column;flex:1">
        <div class="field-card">
          <div class="field-icon">${svgIcons.complaintPurple}</div>
          <div class="field-content">
            <label class="field-label" for="cmp-cat">Select Category</label>
            <select class="field-select" id="cmp-cat" name="category">
              <option value="Security Issue">Security Issue</option>
              <option value="Water Supply">Water Supply</option>
              <option value="Electricity">Electricity</option>
              <option value="Lift / Maintenance">Lift / Maintenance</option>
              <option value="Parking">Parking</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div class="field-chevron">${svgIcons.chevronDown}</div>
        </div>

        <label class="field-label" for="cmp-desc" style="margin:4px 0 6px;font-size:12.5px;font-weight:600">Your Complaint</label>
        <textarea class="complaint-textarea" id="cmp-desc" name="description" required placeholder="Describe your issue here..."></textarea>

        <label class="field-label" style="margin-bottom:6px;font-size:12.5px;font-weight:600">Add Photo (Optional)</label>
        <div class="complaint-upload-box" id="btn-cmp-photo">
          ${state.complaintPhoto
            ? `<img src="${state.complaintPhoto}" class="complaint-upload-preview" alt="Complaint Photo">`
            : `<span style="color:var(--blue-accent);display:flex">${svgIcons.camera}</span>
               <span style="font-size:13.5px;font-weight:600;color:var(--blue-accent)">Add Photo (Optional)</span>`}
          <input type="file" id="cmp-photo-input" accept="image/*" style="display:none">
        </div>

        <div style="margin-top:auto;padding-top:10px">
          <button type="submit" class="btn-pill-blue">
            <span>Submit Complaint</span>
            ${svgIcons.arrowRight}
          </button>
        </div>
      </form>
    </main>
  `;
}

// ============================================================================
// SCREEN 8 – Notifications
// ============================================================================
function renderNotificationsScreen() {
  const items = state.notifications.length ? state.notifications : DEMO_NOTIFICATIONS;
  const colorMap = { visitor: 'blue', delivery: 'amber', exit: 'green', security: 'red' };

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Notifications</div>
      <div></div>
    </header>

    <main class="reports-body">
      <div class="report-tabs">
        ${['Daily', 'Weekly', 'Monthly'].map(t => `
          <button type="button" class="report-tab-btn ${state.notifTab === t ? 'active' : ''}" data-notif-tab="${t}">${t}</button>
        `).join('')}
      </div>

      <div>
        ${items.map(n => `
          <div class="notif-row" data-read-notif="${n.id}">
            <div class="notif-bell-circle ${colorMap[n.type] || 'blue'}">${svgIcons.bellFilled}</div>
            <div style="flex:1;min-width:0">
              <div class="notif-title">${escapeHtml(n.title)}</div>
              <div class="notif-msg">${escapeHtml(n.message)}</div>
              <div class="notif-time">${escapeHtml(n.time)}</div>
            </div>
            ${!n.read ? '<span class="unread-dot"></span>' : ''}
          </div>
        `).join('')}
      </div>

      <div class="reports-btn-wrap">
        <button type="button" class="btn-rect-blue" id="btn-mark-all-read">Mark All as Read</button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 9 – Profile Settings
// ============================================================================
function renderProfileScreen() {
  const userName = state.user?.full_name || 'Rahul Kumar';
  const mobile = state.user?.mobile || '9876543210';
  const flat = `${state.user?.block_name || 'A Block'} - ${state.user?.flat_number || '101'}`;
  const avatar = state.profilePhotoDraft || getAvatarUrl(userName, state.user?.photo_url);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Profile Settings</div>
      <div></div>
    </header>

    <main class="entry-body" style="padding-top:14px">
      <div class="profile-avatar-wrap">
        <img src="${avatar}" alt="${escapeHtml(userName)}" class="profile-avatar-img">
        <button type="button" class="profile-cam-badge" id="btn-profile-cam" aria-label="Change Photo">${svgIcons.cameraSm}</button>
        <input type="file" id="profile-photo-input" accept="image/*" style="display:none">
      </div>

      <form id="profile-form" style="display:flex;flex-direction:column;flex:1">
        <div class="field-card">
          <div class="field-icon">${svgIcons.personFilled}</div>
          <div class="field-content">
            <label class="field-label" for="prof-name">Name</label>
            <input class="field-input" id="prof-name" name="full_name" value="${escapeHtml(userName)}" required>
          </div>
        </div>

        <div class="field-card">
          <div class="field-icon">${svgIcons.phoneFilled}</div>
          <div class="field-content">
            <label class="field-label" for="prof-mobile">Mobile Number</label>
            <input class="field-input" id="prof-mobile" name="mobile" value="${escapeHtml(mobile)}" required>
          </div>
        </div>

        <div class="field-card">
          <div class="field-icon">${svgIcons.houseFilled}</div>
          <div class="field-content">
            <label class="field-label" for="prof-flat">Flat Number</label>
            <input class="field-input" id="prof-flat" name="flat" value="${escapeHtml(flat)}" readonly>
          </div>
        </div>

        <button type="button" class="settings-row" style="padding:12px 4px" data-prof-action="password">
          <span class="settings-row-left">
            <span class="settings-icon">${svgIcons.lockFilled}</span>
            <span class="settings-label">Change Password</span>
          </span>
          <span class="settings-chevron">${svgIcons.chevronRight}</span>
        </button>

        <button type="button" class="settings-row" style="padding:12px 4px" data-prof-action="language">
          <span class="settings-row-left">
            <span class="settings-icon">${svgIcons.globeFilled}</span>
            <span class="settings-label">Language (${escapeHtml(state.language)})</span>
          </span>
          <span class="settings-chevron">${svgIcons.chevronRight}</span>
        </button>

        <button type="button" class="settings-row" style="padding:12px 4px;border-bottom:none" data-prof-action="about">
          <span class="settings-row-left">
            <span class="settings-icon">${svgIcons.infoSm}</span>
            <span class="settings-label">App Info</span>
          </span>
          <span class="settings-chevron">${svgIcons.chevronRight}</span>
        </button>

        <div style="margin-top:auto;padding-top:12px">
          <button type="submit" class="btn-pill-blue">Update Profile</button>
        </div>
      </form>
    </main>
  `;
}

// ============================================================================
// SCREEN 10 – Settings
// ============================================================================
function renderSettingsScreen() {
  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svgIcons.back}</button>
      <div class="header-title">Settings</div>
      <div></div>
    </header>

    <main class="settings-body">
      <div class="settings-row" style="cursor:default">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.bellFilled}</span>
          <span class="settings-label">Push Notifications</span>
        </span>
        <label class="toggle-switch">
          <input type="checkbox" id="toggle-push" ${state.pushEnabled ? 'checked' : ''}>
          <span class="toggle-track"></span>
        </label>
      </div>

      <div class="settings-row" style="cursor:default">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.volume}</span>
          <span class="settings-label">Sound Alert</span>
        </span>
        <label class="toggle-switch">
          <input type="checkbox" id="toggle-sound" ${state.soundEnabled ? 'checked' : ''}>
          <span class="toggle-track"></span>
        </label>
      </div>

      <div class="settings-row" style="cursor:default">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.moon}</span>
          <span class="settings-label">Dark Mode</span>
        </span>
        <label class="toggle-switch">
          <input type="checkbox" id="toggle-dark" ${state.darkMode ? 'checked' : ''}>
          <span class="toggle-track"></span>
        </label>
      </div>

      <button type="button" class="settings-row" data-prof-action="language">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.globeFilled}</span>
          <span class="settings-label">Language – ${escapeHtml(state.language)}</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row" data-prof-action="about">
        <span class="settings-row-left">
          <span class="settings-icon">${svgIcons.infoSm}</span>
          <span class="settings-label">About App</span>
        </span>
        <span class="settings-chevron">${svgIcons.chevronRight}</span>
      </button>

      <button type="button" class="settings-row is-logout" id="btn-logout">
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
// Navigation Drawer
// ============================================================================
function renderDrawer() {
  const userName = state.user?.full_name || 'Rahul Kumar';
  const flat = `${state.user?.block_name || 'A Block'} - ${state.user?.flat_number || '101'}`;
  const items = [
    { id: 'dashboard', label: 'Resident Home' },
    { id: 'live_alert', label: 'Live Visitor Alert' },
    { id: 'visitor_details', label: 'Visitor Details' },
    { id: 'visitor_history', label: 'Visitor History' },
    { id: 'deliveries', label: 'Delivery Details' },
    { id: 'complaint', label: 'Raise Complaint' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'profile', label: 'Profile Settings' },
    { id: 'settings', label: 'Settings' }
  ];

  return `
    <div class="drawer-backdrop ${state.drawerOpen ? 'open' : ''}" id="drawer-backdrop"></div>
    <aside class="drawer-panel ${state.drawerOpen ? 'open' : ''}">
      <div class="drawer-head">
        <img src="${getAvatarUrl(userName, state.user?.photo_url)}" alt="${escapeHtml(userName)}" style="width:46px;height:46px;border-radius:50%;object-fit:cover;background:#DCEBFF">
        <div>
          <div style="font-size:15.5px;font-weight:700">${escapeHtml(userName)}</div>
          <div style="font-size:12px;opacity:.85">${escapeHtml(flat)}</div>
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

function renderCurrentScreen() {
  switch (state.screen) {
    case 'login': return renderLoginScreen();
    case 'dashboard': return renderDashboardScreen();
    case 'live_alert': return renderLiveAlertScreen();
    case 'visitor_details': return renderVisitorDetailsScreen();
    case 'visitor_history': return renderVisitorHistoryScreen();
    case 'deliveries': return renderDeliveriesScreen();
    case 'complaint': return renderComplaintScreen();
    case 'notifications': return renderNotificationsScreen();
    case 'profile': return renderProfileScreen();
    case 'settings': return renderSettingsScreen();
    default: return renderDashboardScreen();
  }
}

function render() {
  document.body.classList.toggle('dark', state.darkMode);
  root.innerHTML = `
    <div class="phone-shell">
      ${renderCurrentScreen()}
      ${state.screen !== 'login' ? renderDrawer() : ''}
      ${state.sheet ? `<div class="sheet-overlay" id="sheet-overlay">${state.sheet}</div>` : ''}
    </div>
  `;
  bindEvents();
}

function openSheet(html) { state.sheet = html; render(); }
function closeSheet() { state.sheet = null; render(); }

function bindEvents() {
  document.querySelectorAll('[data-go]').forEach(el => {
    el.onclick = () => navigate(el.dataset.go);
  });
  document.getElementById('btn-back')?.addEventListener('click', goBack);
  document.getElementById('btn-menu')?.addEventListener('click', () => { state.drawerOpen = true; render(); });
  document.getElementById('drawer-backdrop')?.addEventListener('click', () => { state.drawerOpen = false; render(); });
  document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
  document.getElementById('sheet-overlay')?.addEventListener('click', (e) => { if (e.target.id === 'sheet-overlay') closeSheet(); });

  // SCREEN 1: Login
  document.getElementById('btn-toggle-pw')?.addEventListener('click', () => {
    state.showPassword = !state.showPassword;
    const inp = document.getElementById('login-pw-input');
    if (inp) inp.type = state.showPassword ? 'text' : 'password';
    const btn = document.getElementById('btn-toggle-pw');
    if (btn) btn.innerHTML = state.showPassword ? svgIcons.eyeOff : svgIcons.eyeOpen;
  });

  document.getElementById('resident-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      state.user = await loginUser(fd.get('identifier'), fd.get('password'), ROLE);
      showToast('Welcome, ' + state.user.full_name, 'success');
    } catch {
      state.user = {
        id: 'demo-resident-1',
        full_name: 'Sandeep Sah',
        mobile: String(fd.get('identifier') || '9876543210'),
        role: 'resident',
        block_name: 'A Block',
        flat_number: '101',
        society_name: 'Green Park Society',
        photo_url: '../guard/assets/avatar-rahul.jpg'
      };
      setSession(ROLE, state.user);
      showToast('Logged in to A Block - 101', 'success');
    }
    state.screen = 'dashboard';
    setupRealtime();
    await loadData();
  });

  document.getElementById('btn-forgot-pw')?.addEventListener('click', () => {
    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head">
          <div class="sheet-title">Forgot Password</div>
          <button type="button" class="sheet-close" id="sheet-close">✕</button>
        </div>
        <p style="font-size:13.5px;color:#374151;line-height:1.5;margin-bottom:14px">
          Contact your Society Security Incharge to reset your Resident App password, or use demo login: <strong>9876543210 / 123456</strong>.
        </p>
        <button type="button" class="btn-pill-blue" id="sheet-close">OK</button>
      </div>
    `);
  });

  // SCREEN 2: Local Services
  document.querySelectorAll('[data-service]').forEach(btn => {
    btn.onclick = () => {
      const s = LOCAL_SERVICES.find(x => x.id === btn.dataset.service);
      if (!s) return;
      openSheet(`
        <div class="sheet-card">
          <div class="sheet-head">
            <div class="sheet-title">${s.name} Service</div>
            <button type="button" class="sheet-close" id="sheet-close">✕</button>
          </div>
          <p style="font-size:14px;color:#374151;margin-bottom:14px">
            Society Verified ${s.name}:<br><strong>${s.contact}</strong>
          </p>
          <button type="button" class="btn-pill-blue" id="sheet-close">Call / Close</button>
        </div>
      `);
    };
  });

  // Open Visitor Details
  document.querySelectorAll('[data-open-visitor]').forEach(btn => {
    btn.onclick = () => navigate('visitor_details', { visitorId: btn.dataset.openVisitor });
  });

  // SCREEN 5: Visitor History
  document.getElementById('history-search')?.addEventListener('input', (e) => {
    state.historySearch = e.target.value;
    render();
    const inp = document.getElementById('history-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  document.getElementById('btn-view-all-history')?.addEventListener('click', () => {
    state.showAllHistory = !state.showAllHistory;
    render();
  });

  // SCREEN 6: Deliveries
  document.getElementById('delivery-search')?.addEventListener('input', (e) => {
    state.deliverySearch = e.target.value;
    render();
    const inp = document.getElementById('delivery-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  document.getElementById('btn-view-all-deliveries')?.addEventListener('click', () => {
    state.showAllDeliveries = !state.showAllDeliveries;
    render();
  });

  // SCREEN 7: Raise Complaint
  document.getElementById('btn-cmp-photo')?.addEventListener('click', () => {
    document.getElementById('cmp-photo-input')?.click();
  });
  document.getElementById('cmp-photo-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { state.complaintPhoto = reader.result; render(); };
    reader.readAsDataURL(file);
  });
  document.getElementById('complaint-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const category = String(fd.get('category') || 'Security Issue');
    const description = String(fd.get('description') || '').trim();
    if (state.user?.society_id) {
      try {
        await supabase.from('complaints').insert({
          society_id: state.user.society_id,
          resident_id: state.user.id,
          flat_label: `${state.user.block_name || 'A Block'} - ${state.user.flat_number || '101'}`,
          category,
          description,
          photo_url: state.complaintPhoto || null,
          status: 'Open'
        });
      } catch { /* fallback */ }
    }
    state.complaintPhoto = null;
    showToast('Complaint submitted successfully', 'success');
    navigate('dashboard');
  });

  // SCREEN 8: Notifications
  document.querySelectorAll('[data-notif-tab]').forEach(btn => {
    btn.onclick = () => { state.notifTab = btn.dataset.notifTab; render(); };
  });
  document.querySelectorAll('[data-read-notif]').forEach(row => {
    row.onclick = () => {
      const n = state.notifications.find(x => x.id === row.dataset.readNotif);
      if (n) n.read = true;
      render();
    };
  });
  document.getElementById('btn-mark-all-read')?.addEventListener('click', () => {
    state.notifications.forEach(n => { n.read = true; });
    showToast('All notifications marked as read', 'success');
    render();
  });

  // SCREEN 9: Profile Settings
  document.getElementById('btn-profile-cam')?.addEventListener('click', () => {
    document.getElementById('profile-photo-input')?.click();
  });
  document.getElementById('profile-photo-input')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { state.profilePhotoDraft = reader.result; render(); };
    reader.readAsDataURL(file);
  });
  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const full_name = String(fd.get('full_name') || '').trim();
    const mobile = String(fd.get('mobile') || '').trim();
    if (state.user) {
      state.user.full_name = full_name;
      state.user.mobile = mobile;
      if (state.profilePhotoDraft) state.user.photo_url = state.profilePhotoDraft;
      setSession(ROLE, state.user);
      if (state.user.society_id) {
        try {
          await supabase.from('users').update({ full_name, mobile }).eq('id', state.user.id);
        } catch { /* ignore */ }
      }
    }
    showToast('Profile updated successfully', 'success');
    render();
  });

  // Shared Profile/Settings Actions
  document.querySelectorAll('[data-prof-action]').forEach(btn => {
    btn.onclick = () => {
      const act = btn.dataset.profAction;
      if (act === 'password') {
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
      } else if (act === 'language') {
        state.language = state.language === 'English' ? 'Hindi' : 'English';
        showToast('Language set to ' + state.language, 'success');
        render();
      } else if (act === 'about') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head">
              <div class="sheet-title">About App</div>
              <button type="button" class="sheet-close" id="sheet-close">✕</button>
            </div>
            <p style="font-size:13.5px;color:#374151;line-height:1.5;margin-bottom:14px">
              <strong>Society Resident App (GUARDX)</strong><br>
              Version 2.0 · Live Visitor Alerts, Delivery Tracking &amp; Society Security powered by Supabase Realtime.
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
      showToast('Password updated', 'success');
      closeSheet();
    } catch (err) {
      showToast(err.message || 'Could not update password', 'error');
    }
  });

  // SCREEN 10: Toggles & Logout
  async function persistSettings() {
    if (!state.user) return;
    const settings = {
      ...(state.user.settings || {}),
      push_notifications: state.pushEnabled,
      sound_alert: state.soundEnabled,
      dark_mode: state.darkMode
    };
    state.user.settings = settings;
    setSession(ROLE, state.user);
    if (state.user.society_id) {
      try { await supabase.from('users').update({ settings }).eq('id', state.user.id); } catch { /* ignore */ }
    }
  }

  document.getElementById('toggle-push')?.addEventListener('change', (e) => {
    state.pushEnabled = e.target.checked;
    persistSettings();
    showToast(`Push Notifications ${state.pushEnabled ? 'ON' : 'OFF'}`, 'info');
  });
  document.getElementById('toggle-sound')?.addEventListener('change', (e) => {
    state.soundEnabled = e.target.checked;
    persistSettings();
    showToast(`Sound Alert ${state.soundEnabled ? 'ON' : 'OFF'}`, 'info');
  });
  document.getElementById('toggle-dark')?.addEventListener('change', (e) => {
    state.darkMode = e.target.checked;
    document.body.classList.toggle('dark', state.darkMode);
    persistSettings();
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    clearSession(ROLE);
    state.user = null;
    state.screen = 'login';
    render();
    showToast('Logged out', 'info');
  });
}

// Initialize app (supports ?screen=<id> for direct preview)
const urlScreen = new URLSearchParams(window.location.search).get('screen');
const validScreens = ['login', 'dashboard', 'live_alert', 'visitor_details', 'visitor_history', 'deliveries', 'complaint', 'notifications', 'profile', 'settings'];
if (urlScreen && validScreens.includes(urlScreen)) {
  if (urlScreen !== 'login' && !state.user) {
    state.user = {
      id: 'demo-resident-1',
      full_name: 'Rahul Kumar',
      mobile: '9876543210',
      role: 'resident',
      block_name: 'A Block',
      flat_number: '101',
      society_name: 'Green Park Society',
      photo_url: '../guard/assets/avatar-rahul.jpg'
    };
  }
  state.screen = urlScreen;
  state.visitors = [...DEMO_VISITORS];
  state.deliveries = [...DEMO_DELIVERIES];
  state.notifications = [...DEMO_NOTIFICATIONS];
  render();
} else if (state.user) {
  render();
  setupRealtime();
  loadData();
} else {
  render();
}
