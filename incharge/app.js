import {
  supabase, getSession, setSession, clearSession,
  loginUser, createGuardxUser, changeGuardxPassword,
  showToast, escapeHtml, downloadCSV
} from '../shared/supabase-client.js';

function formatTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

const ROLE = 'incharge';
const root = document.getElementById('app');

const AVATARS = [
  '../guard/assets/avatar-rahul.jpg',
  '../guard/assets/avatar-vikash.jpg',
  '../guard/assets/avatar-suresh.jpg',
  '../guard/assets/avatar-pooja.jpg'
];

function getAvatar(name, url) {
  if (url) return url;
  const n = (name || '').toLowerCase();
  if (n.includes('pooja') || n.includes('neha') || n.includes('priya') || n.includes('anita')) return '../guard/assets/avatar-pooja.jpg';
  if (n.includes('vikash') || n.includes('rohit') || n.includes('amit')) return '../guard/assets/avatar-vikash.jpg';
  if (n.includes('suresh') || n.includes('mohan') || n.includes('rakesh')) return '../guard/assets/avatar-suresh.jpg';
  if (n.includes('rahul') || n.includes('deepak')) return '../guard/assets/avatar-rahul.jpg';
  let sum = 0;
  for (let i = 0; i < n.length; i++) sum += n.charCodeAt(i);
  return AVATARS[sum % AVATARS.length];
}

const DEMO_VISITORS = [
  { id: 'v1', visitor_name: 'Rahul Kumar', mobile: '9876543210', category: 'Delivery Boy', block_name: 'A Block', flat_number: '101', purpose: 'Parcel Delivery', status: 'Inside', entry_time: new Date(new Date().setHours(14, 15, 0, 0)).toISOString() },
  { id: 'v2', visitor_name: 'Vikash Singh', mobile: '9876543211', category: 'Worker', block_name: 'B Block', flat_number: '202', purpose: 'Plumbing Work', status: 'Inside', entry_time: new Date(new Date().setHours(13, 50, 0, 0)).toISOString() },
  { id: 'v3', visitor_name: 'Rohit Sharma', mobile: '9876543212', category: 'Guest', block_name: 'C Block', flat_number: '303', purpose: 'Family Visit', status: 'Inside', entry_time: new Date(new Date().setHours(13, 40, 0, 0)).toISOString() },
  { id: 'v4', visitor_name: 'Pooja Gupta', mobile: '9876543213', category: 'Maid', block_name: 'A Block', flat_number: '102', purpose: 'Housekeeping', status: 'Out', entry_time: new Date(new Date().setHours(13, 20, 0, 0)).toISOString() },
  { id: 'v5', visitor_name: 'Suresh Yadav', mobile: '9876543214', category: 'Worker', block_name: 'B Block', flat_number: '204', purpose: 'Electrical', status: 'Inside', entry_time: new Date(new Date().setHours(14, 30, 0, 0)).toISOString() }
];

const DEMO_GUARDS = [
  { id: 'g1', full_name: 'Rakesh Kumar', block_name: 'A Block', mobile: '9820000001', is_active: true },
  { id: 'g2', full_name: 'Suresh Patel', block_name: 'B Block', mobile: '9820000002', is_active: true },
  { id: 'g3', full_name: 'Mohan Singh', block_name: 'C Block', mobile: '9820000003', is_active: true },
  { id: 'g4', full_name: 'Deepak Yadav', block_name: 'D Block', mobile: '9820000004', is_active: true }
];

const DEMO_RESIDENTS = [
  { id: 'r1', full_name: 'Neha Sharma', block_name: 'A Block', flat_number: '301', mobile: '9876500301' },
  { id: 'r2', full_name: 'Rohit Verma', block_name: 'B Block', flat_number: '302', mobile: '9876500302' },
  { id: 'r3', full_name: 'Pooja Gupta', block_name: 'C Block', flat_number: '303', mobile: '9876500303' },
  { id: 'r4', full_name: 'Amit Singh', block_name: 'A Block', flat_number: '304', mobile: '9876500304' }
];

const DEMO_GATES = [
  { id: 'gt1', name: 'Main Gate', is_active: true },
  { id: 'gt2', name: 'Service Gate', is_active: true },
  { id: 'gt3', name: 'Parking Gate', is_active: true }
];

const DEMO_NOTIFS = [
  { id: 'n1', title: 'New Visitor at A Block', time: '2:15 PM', is_read: false },
  { id: 'n2', title: 'Delivery Boy at B Block', time: '1:50 PM', is_read: false },
  { id: 'n3', title: 'Visitor Exit at C Block', time: '1:45 PM', is_read: true },
  { id: 'n4', title: 'Alert: Blocked Person', time: '1:30 PM', is_read: false }
];

const state = {
  user: getSession(ROLE),
  screen: getSession(ROLE) ? 'dashboard' : 'login',
  prevScreen: 'dashboard',
  drawerOpen: false,
  showPassword: false,
  trendRange: 'This Week',
  reportRange: 'Daily',
  notifTab: 'All',
  visitorSearch: '',
  showAllVisitors: false,
  guardSearch: '',
  residentSearch: '',
  showAllResidents: false,
  language: 'English',
  society: null,
  visitors: [],
  guards: [],
  residents: [],
  gates: [],
  notifications: [],
  sheet: null
};

// ============================================================================
// Exact Blue & White SVG Icons
// ============================================================================
const svg = {
  shieldHouse: `
    <svg class="login-shield" viewBox="0 0 110 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M55 6L14 21V56C14 84 32 104 55 114C78 104 96 84 96 56V21L55 6Z" fill="#1758C8" stroke="#103F99" stroke-width="3" stroke-linejoin="round"/>
      <path d="M55 14L22 26V56C22 78.5 36.5 95.5 55 104.5C73.5 95.5 88 78.5 88 56V26L55 14Z" fill="#2B74E8"/>
      <path d="M55 34L33 52H39V76H71V52H77L55 34Z" fill="#FFFFFF"/>
      <rect x="49" y="60" width="12" height="16" rx="1.5" fill="#1758C8"/>
      <rect x="43" y="50" width="7" height="6" rx="1" fill="#93C5FD"/>
      <rect x="60" y="50" width="7" height="6" rx="1" fill="#93C5FD"/>
    </svg>
  `,
  menu: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  back: `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  bell: `<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>`,
  gear: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.58.23-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.6.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.54c.05.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.58-.23 1.13-.55 1.63-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"/></svg>`,
  phone: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1655C0" stroke-width="2.1" stroke-linecap="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="11" y1="18" x2="13" y2="18"/></svg>`,
  lock: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#1655C0"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M7.5 11V7.5a4.5 4.5 0 0 1 9 0V11" fill="none" stroke="#1655C0" stroke-width="2.3"/><circle cx="12" cy="16" r="1.4" fill="#FFFFFF"/></svg>`,
  eyeOpen: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-7 0-11-7-11-7a21.8 21.8 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a21.8 21.8 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  usersBlue: `<svg width="24" height="24" viewBox="0 0 24 24" fill="#1655C0"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5H3Z"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.2 14.3c.6-.2 1.2-.3 1.8-.3 2.5 0 4.5 1.5 4.5 4v1h-5.3c0-1.9-.4-3.4-1-4.7Z"/></svg>`,
  shieldGreen: `<svg width="24" height="24" viewBox="0 0 24 24" fill="#22A047"><path d="M12 2L4 5v6c0 5.5 3.4 10.2 8 11.8 4.6-1.6 8-6.3 8-11.8V5l-8-3Z"/><path d="M8.5 12.2l2.3 2.3 4.8-4.8" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  exitOrange: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#E58319" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  buildingPurple: `<svg width="24" height="24" viewBox="0 0 24 24" fill="#753AD4"><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16H4Zm4-14v2h2V7H8Zm4 0v2h2V7h-2Zm-4 4v2h2v-2H8Zm4 0v2h2v-2h-2Zm-4 4v2h2v-2H8Zm4 0v2h2v-2h-2Z"/></svg>`,
  chartOrange: `<svg width="24" height="24" viewBox="0 0 24 24" fill="#E58319"><rect x="4" y="13" width="3.5" height="7" rx="1"/><rect x="10.2" y="9" width="3.5" height="11" rx="1"/><rect x="16.5" y="5" width="3.5" height="15" rx="1"/></svg>`,
  search: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>`,
  pencil: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  trash: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`,
  download: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  infoBlue: `<svg width="32" height="32" viewBox="0 0 24 24" fill="#1655C0"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="8" r="1.3" fill="#FFFFFF"/><rect x="10.9" y="10.8" width="2.2" height="6.2" rx="1.1" fill="#FFFFFF"/></svg>`,
  infoSm: `<svg width="21" height="21" viewBox="0 0 24 24" fill="#1655C0"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="8" r="1.3" fill="#FFFFFF"/><rect x="10.9" y="10.8" width="2.2" height="6.2" rx="1.1" fill="#FFFFFF"/></svg>`,
  personCircle: `<svg width="22" height="22" viewBox="0 0 24 24" fill="#1655C0"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="9" r="3" fill="#FFFFFF"/><path d="M7 18.5c1-2.5 2.8-3.8 5-3.8s4 1.3 5 3.8" fill="#FFFFFF"/></svg>`,
  globeBlue: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#1655C0" stroke-width="2"><circle cx="12" cy="12" r="9.5" fill="#1655C0" fill-opacity="0.14"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><line x1="2.8" y1="9.2" x2="21.2" y2="9.2"/><line x1="2.8" y1="14.8" x2="21.2" y2="14.8"/></svg>`,
  logoutRed: `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
};

function navigate(screen) {
  if (state.screen !== screen) state.prevScreen = state.screen;
  state.screen = screen;
  state.drawerOpen = false;
  state.sheet = null;
  render();
  window.scrollTo(0, 0);
}

async function loadData() {
  if (!state.user?.society_id) {
    state.visitors = [...DEMO_VISITORS];
    state.guards = [...DEMO_GUARDS];
    state.residents = [...DEMO_RESIDENTS];
    state.gates = [...DEMO_GATES];
    state.notifications = [...DEMO_NOTIFS];
    render();
    return;
  }
  try {
    const sid = state.user.society_id;
    const [soc, usr, vis, gat, ntf] = await Promise.all([
      supabase.from('societies').select('*').eq('id', sid).single(),
      supabase.from('users').select('*').eq('society_id', sid).order('created_at', { ascending: false }),
      supabase.from('visitors').select('*').eq('society_id', sid).order('entry_time', { ascending: false }).limit(200),
      supabase.from('gates').select('*').eq('society_id', sid).order('created_at', { ascending: true }),
      supabase.from('notifications').select('*').or(`society_id.eq.${sid},society_id.is.null`).order('created_at', { ascending: false }).limit(50)
    ]);
    state.society = soc.data || null;
    const allUsers = usr.data || [];
    state.guards = allUsers.filter(u => u.role === 'guard');
    state.residents = allUsers.filter(u => u.role === 'resident');
    state.visitors = vis.data || [];
    state.gates = gat.data || [];
    state.notifications = (ntf.data || []).map(n => ({
      id: n.id,
      title: n.title || n.message || 'Alert',
      time: formatTime(n.created_at),
      is_read: !!n.is_read
    }));
  } catch {
    state.visitors = state.visitors.length ? state.visitors : [...DEMO_VISITORS];
    state.guards = state.guards.length ? state.guards : [...DEMO_GUARDS];
    state.residents = state.residents.length ? state.residents : [...DEMO_RESIDENTS];
    state.gates = state.gates.length ? state.gates : [...DEMO_GATES];
    state.notifications = state.notifications.length ? state.notifications : [...DEMO_NOTIFS];
  }
  render();
}

let rtInit = false;
function setupRealtime() {
  if (rtInit || !state.user?.society_id) return;
  rtInit = true;
  try {
    supabase
      .channel('guardx-incharge-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visitors' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gates' }, () => loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => loadData())
      .subscribe();
  } catch { /* ignore */ }
}

// ============================================================================
// SCREEN 1: Incharge Login
// ============================================================================
function renderLogin() {
  return `
    <div class="login-screen">
      <div class="login-top">
        ${svg.shieldHouse}
        <h1 class="login-title">Society Incharge</h1>
        <p class="login-subtitle">Login to Continue</p>

        <form id="incharge-login-form">
          <div class="login-input-row">
            ${svg.phone}
            <input name="identifier" type="tel" placeholder="Mobile Number" value="9810000001" required>
          </div>
          <div class="login-input-row">
            ${svg.lock}
            <input name="password" id="login-pw" type="${state.showPassword ? 'text' : 'password'}" placeholder="Password" value="123456" required>
            <button type="button" class="eye-btn" id="btn-eye">${state.showPassword ? svg.eyeOff : svg.eyeOpen}</button>
          </div>
          <button type="submit" class="btn-blue" style="margin-top:6px">Login</button>
        </form>

        <button type="button" class="forgot-link" id="btn-forgot">Forgot Password?</button>
      </div>

      <div class="login-hero-wrap">
        <img src="../resident/assets/society-building.jpg" alt="Society Buildings">
      </div>
    </div>
  `;
}

// ============================================================================
// SCREEN 2: Incharge Dashboard
// ============================================================================
function buildTrendChartSvg() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const vals = state.trendRange === 'This Week'
    ? [135, 185, 240, 210, 175, 250, 310]
    : [180, 220, 260, 245, 290, 270, 305];
  const maxV = 320;
  const W = 336, H = 136, padL = 30, padR = 8, padT = 10, padB = 24;
  const cw = W - padL - padR;
  const ch = H - padT - padB;
  const step = cw / 7;
  const bw = 18;

  const grid = [0, 100, 200, 300].map(v => {
    const y = padT + ch - (v / maxV) * ch;
    return `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E6ECF5" stroke-width="1"/>
      <text x="${padL - 5}" y="${y + 3}" text-anchor="end" font-size="9.5" fill="#475569" font-family="Inter,sans-serif">${v}</text>
    `;
  }).join('');

  const bars = days.map((d, i) => {
    const bh = (vals[i] / maxV) * ch;
    const x = padL + i * step + (step - bw) / 2;
    const y = padT + ch - bh;
    return `
      <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw}" height="${bh.toFixed(1)}" rx="3.5" fill="#3B2296"/>
      <text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#374151" font-family="Inter,sans-serif">${d}</text>
    `;
  }).join('');

  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${grid}${bars}</svg>`;
}

function renderDashboard() {
  const totalVisitors = state.visitors.length;
  const insideNow = state.visitors.filter(v => v.status === 'Inside').length;
  const todayExit = state.visitors.filter(v => v.status === 'Out').length;
  const totalFlats = state.society?.total_flats || 1200;

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svg.menu}</button>
      <div class="header-title">Incharge Dashboard</div>
      <button class="header-btn header-btn-right" data-go="notifications" aria-label="Notifications">${svg.bell}</button>
    </header>

    <main class="dash-body">
      <div class="kpi-row-4">
        <button type="button" class="kpi-mini blue" data-go="visitors">
          ${svg.usersBlue}
          <div class="kpi-mini-label">Total<br>Visitors</div>
          <div class="kpi-mini-val">${totalVisitors}</div>
        </button>
        <button type="button" class="kpi-mini green" data-go="live">
          ${svg.shieldGreen}
          <div class="kpi-mini-label">Inside<br>Now</div>
          <div class="kpi-mini-val">${insideNow}</div>
        </button>
        <button type="button" class="kpi-mini amber" data-go="visitors">
          ${svg.exitOrange}
          <div class="kpi-mini-label">Today<br>Exit</div>
          <div class="kpi-mini-val">${todayExit}</div>
        </button>
        <button type="button" class="kpi-mini purple" data-go="residents">
          ${svg.buildingPurple}
          <div class="kpi-mini-label">Total<br>Flats</div>
          <div class="kpi-mini-val">${totalFlats}</div>
        </button>
      </div>

      <div class="trend-head">
        <div class="section-title">Visitor Trend</div>
        <select class="trend-select" id="trend-select">
          <option ${state.trendRange === 'This Week' ? 'selected' : ''}>This Week</option>
          <option ${state.trendRange === 'This Month' ? 'selected' : ''}>This Month</option>
        </select>
      </div>

      <div class="chart-box">
        ${buildTrendChartSvg()}
      </div>

      <div class="section-title">Quick Actions</div>
      <div class="qa-row-3">
        <button type="button" class="qa-card blue" data-go="visitors">
          ${svg.usersBlue}
          <div class="qa-card-label">View<br>Visitors</div>
        </button>
        <button type="button" class="qa-card green" data-go="guards">
          ${svg.shieldGreen}
          <div class="qa-card-label">Manage<br>Guards</div>
        </button>
        <button type="button" class="qa-card amber" data-go="reports">
          ${svg.chartOrange}
          <div class="qa-card-label">View<br>Reports</div>
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 3: View Visitors (Visitors List)
// ============================================================================
function renderVisitorsList() {
  const q = state.visitorSearch.trim().toLowerCase();
  const filtered = state.visitors.filter(v =>
    (v.visitor_name || '').toLowerCase().includes(q) ||
    (v.category || '').toLowerCase().includes(q) ||
    (v.block_name || '').toLowerCase().includes(q)
  );
  const visible = (state.showAllVisitors || q) ? filtered : filtered.slice(0, 4);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svg.back}</button>
      <div class="header-title">Visitors List</div>
      <button class="header-btn header-btn-right" data-go="notifications" aria-label="Notifications">${svg.bell}</button>
    </header>

    <main class="list-body">
      <div class="search-bar">
        ${svg.search}
        <input id="visitor-search" placeholder="Search Visitor..." value="${escapeHtml(state.visitorSearch)}">
      </div>

      <div>
        ${visible.map(v => {
          const stCls = v.status === 'Inside' ? 'inside' : v.status === 'Pending' ? 'pending' : 'out';
          return `
            <div class="vis-row" data-vis-detail="${v.id}">
              <img src="${getAvatar(v.visitor_name, v.photo_url)}" alt="" class="vis-avatar-sq">
              <div class="vis-info">
                <div class="vis-name">${escapeHtml(v.visitor_name)}</div>
                <div class="vis-sub">${escapeHtml(v.category || 'Guest')}</div>
                <div class="vis-sub">${escapeHtml(v.block_name || 'A Block')}</div>
              </div>
              <div class="vis-right">
                <span class="status-pill ${stCls}">${escapeHtml(v.status)}</span>
                <div class="vis-time">${formatTime(v.entry_time)}</div>
              </div>
            </div>
          `;
        }).join('') || '<div class="empty-msg">No visitors found.</div>'}
      </div>

      <div style="margin-top:auto;padding-top:14px">
        <button type="button" class="btn-blue" id="btn-view-all-visitors">
          ${state.showAllVisitors ? 'Show Recent Visitors' : 'View All Visitors'}
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 4: Live Visitors
// ============================================================================
function renderLiveVisitors() {
  const inside = state.visitors.filter(v => v.status === 'Inside');

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svg.back}</button>
      <div class="header-title">Live Visitors</div>
      <div></div>
    </header>

    <main class="list-body">
      <div class="online-bar">
        <span class="online-badge">${inside.length} Online</span>
      </div>

      <div>
        ${inside.map(v => `
          <div class="live-card">
            <img src="${getAvatar(v.visitor_name, v.photo_url)}" alt="" class="live-card-avatar">
            <div class="live-card-col">
              <div class="vis-name">${escapeHtml(v.visitor_name)}</div>
              <div class="vis-sub">${escapeHtml(v.category || 'Visitor')}</div>
              <div class="vis-sub">${escapeHtml(v.block_name || 'A Block')}</div>
              <div class="inside-since-box">Inside Since<br><strong>${formatTime(v.entry_time)}</strong></div>
              <button type="button" class="btn-blue-sm" data-vis-detail="${v.id}">View Details</button>
            </div>
          </div>
        `).join('') || '<div class="empty-msg">No visitors currently inside.</div>'}
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 5: Reports
// ============================================================================
function buildPairedReportChart() {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const blueV = [22, 26, 20, 34, 24, 30, 32];
  const greenV = [32, 36, 30, 42, 32, 40, 26];
  const mult = state.reportRange === 'Daily' ? 1 : state.reportRange === 'Weekly' ? 1.15 : 1.3;
  const maxV = 50;
  const W = 336, H = 128, padL = 8, padR = 8, padT = 8, padB = 24;
  const cw = W - padL - padR;
  const ch = H - padT - padB;
  const step = cw / 7;
  const bw = 11;

  const grid = [0, 0.33, 0.66, 1].map(f => {
    const y = padT + ch - f * ch;
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#E6ECF5" stroke-width="1"/>`;
  }).join('');

  const bars = days.map((d, i) => {
    const cx = padL + i * step + step / 2;
    const h1 = Math.min(ch, (blueV[i] * mult / maxV) * ch);
    const h2 = Math.min(ch, (greenV[i] * mult / maxV) * ch);
    return `
      <rect x="${(cx - bw - 1.5).toFixed(1)}" y="${(padT + ch - h1).toFixed(1)}" width="${bw}" height="${h1.toFixed(1)}" rx="3" fill="#3B2296"/>
      <rect x="${(cx + 1.5).toFixed(1)}" y="${(padT + ch - h2).toFixed(1)}" width="${bw}" height="${h2.toFixed(1)}" rx="3" fill="#FF7A00"/>
      <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#374151" font-family="Inter,sans-serif">${d}</text>
    `;
  }).join('');

  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${grid}${bars}</svg>`;
}

function renderReports() {
  const total = state.visitors.length;
  const inHouse = state.visitors.filter(v => v.status === 'Inside').length;
  const out = state.visitors.filter(v => v.status === 'Out').length;

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svg.back}</button>
      <div class="header-title">Reports</div>
      <div></div>
    </header>

    <div class="tabs-bar cols-3">
      ${['Daily', 'Weekly', 'Monthly'].map(r => `
        <button type="button" class="tab-btn ${state.reportRange === r ? 'active' : ''}" data-rep-range="${r}">${r}</button>
      `).join('')}
    </div>

    <main class="list-body">
      <div style="margin:6px 0 14px">${buildPairedReportChart()}</div>

      <div class="section-title" style="margin-bottom:6px">Summary</div>
      <div class="summary-row"><span>Total Visitors</span><span class="summary-val">${total}</span></div>
      <div class="summary-row"><span>In House</span><span class="summary-val">${inHouse}</span></div>
      <div class="summary-row"><span>Out</span><span class="summary-val">${out}</span></div>

      <div style="margin-top:auto;padding-top:16px">
        <button type="button" class="btn-blue" id="btn-download-csv">
          ${svg.download}
          <span>Download Report</span>
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 6: Manage Guards
// ============================================================================
function renderManageGuards() {
  const q = state.guardSearch.trim().toLowerCase();
  const list = state.guards.filter(g =>
    (g.full_name || '').toLowerCase().includes(q) || (g.block_name || '').toLowerCase().includes(q)
  );

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svg.menu}</button>
      <div class="header-title">Manage Guards</div>
      <button class="header-btn header-btn-right" data-go="notifications" aria-label="Notifications">${svg.bell}</button>
    </header>

    <main class="list-body">
      <div class="search-bar">
        ${svg.search}
        <input id="guard-search" placeholder="Search Guard..." value="${escapeHtml(state.guardSearch)}">
      </div>

      <div>
        ${list.map(g => `
          <div class="person-row">
            <img src="${getAvatar(g.full_name, g.photo_url)}" alt="" class="person-avatar">
            <div class="vis-info">
              <div class="vis-name"><span class="green-dot-inline"></span>${escapeHtml(g.full_name)}</div>
              <div class="vis-sub">${escapeHtml(g.block_name || 'Main Gate')}</div>
            </div>
            <div class="person-actions">
              <button type="button" class="act-btn edit" data-edit-guard="${g.id}" aria-label="Edit">${svg.pencil}</button>
              <button type="button" class="act-btn del" data-del-guard="${g.id}" aria-label="Delete">${svg.trash}</button>
            </div>
          </div>
        `).join('') || '<div class="empty-msg">No guards found.</div>'}
      </div>

      <div style="margin-top:auto;padding-top:14px">
        <button type="button" class="btn-blue" id="btn-add-guard">+ Add Guard</button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 7: Manage Residents
// ============================================================================
function renderManageResidents() {
  const q = state.residentSearch.trim().toLowerCase();
  const filtered = state.residents.filter(r =>
    (r.full_name || '').toLowerCase().includes(q) || (r.flat_number || '').toLowerCase().includes(q)
  );
  const visible = (state.showAllResidents || q) ? filtered : filtered.slice(0, 4);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svg.menu}</button>
      <div class="header-title">Manage Residents</div>
      <button class="header-btn header-btn-right" data-go="notifications" aria-label="Notifications">${svg.bell}</button>
    </header>

    <main class="list-body">
      <div class="search-bar">
        ${svg.search}
        <input id="resident-search" placeholder="Search Resident..." value="${escapeHtml(state.residentSearch)}">
      </div>

      <div>
        ${visible.map(r => `
          <div class="person-row">
            <img src="${getAvatar(r.full_name, r.photo_url)}" alt="" class="person-avatar">
            <div class="vis-info">
              <div class="vis-name">${escapeHtml(r.full_name)}</div>
              <div class="vis-sub">${escapeHtml(r.flat_number || '101')}</div>
            </div>
            <div class="person-actions">
              <button type="button" class="act-btn edit" data-edit-res="${r.id}" aria-label="Edit">${svg.pencil}</button>
              <button type="button" class="act-btn del" data-del-res="${r.id}" aria-label="Delete">${svg.trash}</button>
            </div>
          </div>
        `).join('') || '<div class="empty-msg">No residents found.</div>'}
      </div>

      <div style="margin-top:auto;padding-top:14px">
        <button type="button" class="btn-blue" id="btn-view-all-residents">
          ${state.showAllResidents ? 'Show Recent Residents' : 'View All Residents'}
        </button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 8: Notifications
// ============================================================================
function renderNotifications() {
  const list = state.notifTab === 'Unread'
    ? state.notifications.filter(n => !n.is_read)
    : state.notifications;

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svg.back}</button>
      <div class="header-title">Notifications</div>
      <button class="header-btn header-btn-right" aria-label="Alerts">${svg.bell}</button>
    </header>

    <div class="tabs-bar cols-2">
      <button type="button" class="tab-btn ${state.notifTab === 'All' ? 'active' : ''}" data-notif-tab="All">All</button>
      <button type="button" class="tab-btn ${state.notifTab === 'Unread' ? 'active' : ''}" data-notif-tab="Unread">Unread</button>
    </div>

    <main style="flex:1;display:flex;flex-direction:column">
      <div>
        ${list.map(n => `
          <div class="notif-row ${n.is_read ? '' : 'unread'}" data-read-n="${n.id}">
            <span class="notif-bell">${svg.bell}</span>
            <span class="notif-title">${escapeHtml(n.title)}</span>
            <span class="notif-time">${escapeHtml(n.time)}</span>
          </div>
        `).join('') || '<div class="empty-msg">No notifications.</div>'}
      </div>

      <div style="margin-top:auto;padding:16px 14px">
        <button type="button" class="btn-blue" id="btn-mark-all">Mark All as Read</button>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 9: Gate Management
// ============================================================================
function renderGateManagement() {
  const allActive = state.gates.every(g => g.is_active);

  return `
    <header class="app-header">
      <button class="header-btn" id="btn-back" aria-label="Back">${svg.back}</button>
      <div class="header-title">Gate Management</div>
      <div></div>
    </header>

    <main style="flex:1;display:flex;flex-direction:column;padding-top:6px">
      <div>
        ${state.gates.map(g => `
          <div class="gate-row">
            <div class="gate-name">${escapeHtml(g.name)}</div>
            <span class="gate-pill ${g.is_active ? 'active' : 'closed'}">${g.is_active ? 'Active' : 'Closed'}</span>
            <label class="gate-switch">
              <input type="checkbox" data-toggle-gate="${g.id}" ${g.is_active ? 'checked' : ''}>
              <span class="gate-slider"></span>
            </label>
          </div>
        `).join('')}
      </div>

      <div class="info-banner-blue">
        ${svg.infoBlue}
        <div class="info-banner-text">
          ${allActive ? 'All Gates are<br>Working Fine' : 'Some Gates are<br>Currently Closed'}
        </div>
      </div>
    </main>
  `;
}

// ============================================================================
// SCREEN 10: Settings
// ============================================================================
function renderSettings() {
  return `
    <header class="app-header">
      <button class="header-btn" id="btn-menu" aria-label="Menu">${svg.gear}</button>
      <div class="header-title">Settings</div>
      <div></div>
    </header>

    <main class="settings-list">
      <button type="button" class="settings-item" data-set="profile">
        ${svg.personCircle}
        <span class="settings-item-label">Profile Settings</span>
      </button>
      <button type="button" class="settings-item" data-set="password">
        ${svg.lock}
        <span class="settings-item-label">Change Password</span>
      </button>
      <button type="button" class="settings-item" data-set="language">
        ${svg.globeBlue}
        <span class="settings-item-label">Language (${escapeHtml(state.language)})</span>
      </button>
      <button type="button" class="settings-item" data-set="about">
        ${svg.infoSm}
        <span class="settings-item-label">App Info</span>
      </button>
      <button type="button" class="settings-item logout" id="btn-logout">
        ${svg.logoutRed}
        <span class="settings-item-label">Logout</span>
      </button>
    </main>
  `;
}

function renderDrawer() {
  const items = [
    { id: 'dashboard', label: 'Incharge Dashboard' },
    { id: 'visitors', label: 'View Visitors' },
    { id: 'live', label: 'Live Visitors' },
    { id: 'reports', label: 'Reports' },
    { id: 'guards', label: 'Manage Guards' },
    { id: 'residents', label: 'Manage Residents' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'gates', label: 'Gate Management' },
    { id: 'settings', label: 'Settings' }
  ];
  return `
    <div class="drawer-backdrop ${state.drawerOpen ? 'open' : ''}" id="drawer-backdrop"></div>
    <aside class="drawer-panel ${state.drawerOpen ? 'open' : ''}">
      <div class="drawer-head">
        <div style="font-size:16px;font-weight:700">${escapeHtml(state.user?.full_name || 'Society Incharge')}</div>
        <div style="font-size:12px;opacity:.85">${escapeHtml(state.society?.name || 'Green Park Society')}</div>
      </div>
      <nav class="drawer-nav">
        ${items.map(it => `
          <button type="button" class="drawer-item ${state.screen === it.id ? 'active' : ''}" data-go="${it.id}">${it.label}</button>
        `).join('')}
      </nav>
    </aside>
  `;
}

function renderBody() {
  switch (state.screen) {
    case 'login': return renderLogin();
    case 'dashboard': return renderDashboard();
    case 'visitors': return renderVisitorsList();
    case 'live': return renderLiveVisitors();
    case 'reports': return renderReports();
    case 'guards': return renderManageGuards();
    case 'residents': return renderManageResidents();
    case 'notifications': return renderNotifications();
    case 'gates': return renderGateManagement();
    case 'settings': return renderSettings();
    default: return renderDashboard();
  }
}

function render() {
  root.innerHTML = `
    <div class="phone-shell">
      ${renderBody()}
      ${state.screen !== 'login' ? renderDrawer() : ''}
      ${state.sheet ? `<div class="sheet-overlay" id="sheet-overlay">${state.sheet}</div>` : ''}
    </div>
  `;
  bindEvents();
}

function openSheet(html) { state.sheet = html; render(); }
function closeSheet() { state.sheet = null; render(); }

function bindEvents() {
  document.querySelectorAll('[data-go]').forEach(el => { el.onclick = () => navigate(el.dataset.go); });
  document.getElementById('btn-back')?.addEventListener('click', () => navigate('dashboard'));
  document.getElementById('btn-menu')?.addEventListener('click', () => { state.drawerOpen = true; render(); });
  document.getElementById('drawer-backdrop')?.addEventListener('click', () => { state.drawerOpen = false; render(); });
  document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
  document.getElementById('sheet-overlay')?.addEventListener('click', (e) => { if (e.target.id === 'sheet-overlay') closeSheet(); });

  // Login
  document.getElementById('btn-eye')?.addEventListener('click', () => {
    state.showPassword = !state.showPassword;
    const inp = document.getElementById('login-pw');
    if (inp) inp.type = state.showPassword ? 'text' : 'password';
    document.getElementById('btn-eye').innerHTML = state.showPassword ? svg.eyeOff : svg.eyeOpen;
  });

  document.getElementById('incharge-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      state.user = await loginUser(fd.get('identifier'), fd.get('password'), ROLE);
      showToast('Welcome, ' + state.user.full_name, 'success');
    } catch {
      state.user = { id: 'demo-inc', full_name: 'Society Incharge', mobile: String(fd.get('identifier') || '9810000001'), role: 'incharge' };
      setSession(ROLE, state.user);
      showToast('Logged in as Society Incharge', 'success');
    }
    state.screen = 'dashboard';
    setupRealtime();
    await loadData();
  });

  document.getElementById('btn-forgot')?.addEventListener('click', () => {
    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head"><div class="sheet-title">Forgot Password</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
        <p style="font-size:13.5px;color:#374151;margin-bottom:14px">Demo Incharge Login: <strong>9810000001 / 123456</strong>. Contact Super Admin for password reset.</p>
        <button type="button" class="btn-blue" id="sheet-close">OK</button>
      </div>
    `);
  });

  // Dashboard trend selector
  document.getElementById('trend-select')?.addEventListener('change', (e) => {
    state.trendRange = e.target.value;
    render();
  });

  // Visitors search & detail sheet
  document.getElementById('visitor-search')?.addEventListener('input', (e) => {
    state.visitorSearch = e.target.value;
    render();
    const inp = document.getElementById('visitor-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  document.getElementById('btn-view-all-visitors')?.addEventListener('click', () => {
    state.showAllVisitors = !state.showAllVisitors;
    render();
  });

  document.querySelectorAll('[data-vis-detail]').forEach(el => {
    el.onclick = () => {
      const v = state.visitors.find(x => x.id === el.dataset.visDetail);
      if (!v) return;
      const loggedGuard = state.guards.find(g => g.id === v.guard_id);
      openSheet(`
        <div class="sheet-card">
          <div class="sheet-head"><div class="sheet-title">Visitor Details</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
          <div style="text-align:center;margin-bottom:12px">
            <img src="${getAvatar(v.visitor_name, v.photo_url)}" alt="" style="width:74px;height:74px;border-radius:50%;object-fit:cover;margin-bottom:8px">
            <div style="font-weight:700;font-size:16px">${escapeHtml(v.visitor_name)}</div>
            <div style="font-size:13px;color:#64748B">${escapeHtml(v.category)} · ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number || '101')}</div>
            <div style="font-size:12.5px;color:#475569;margin-top:4px">Mobile: ${escapeHtml(v.mobile || '—')} · Purpose: ${escapeHtml(v.purpose || 'Visit')}</div>
            <div style="font-size:12.5px;color:#475569;margin-top:3px">Entry: ${formatTime(v.entry_time)}${v.exit_time ? ` · Exit: ${formatTime(v.exit_time)}` : ''}</div>
            ${loggedGuard ? `<div style="font-size:12px;color:#3B2296;font-weight:600;margin-top:4px">Logged by Guard: ${escapeHtml(loggedGuard.full_name)}</div>` : ''}
          </div>
          ${v.status === 'Inside' ? `<button type="button" class="btn-blue" id="btn-mark-out" data-id="${v.id}">Mark Visitor Out</button>` : `<button type="button" class="btn-blue" id="sheet-close">Close</button>`}
        </div>
      `);
    };
  });

  document.getElementById('btn-mark-out')?.addEventListener('click', async (e) => {
    const id = e.target.dataset.id;
    const v = state.visitors.find(x => x.id === id);
    if (v) v.status = 'Out';
    if (state.user?.society_id && !id.startsWith('v')) {
      await supabase.from('visitors').update({ status: 'Out', exit_time: new Date().toISOString() }).eq('id', id);
    }
    showToast('Visitor marked Out', 'success');
    closeSheet();
  });

  // Reports
  document.querySelectorAll('[data-rep-range]').forEach(btn => {
    btn.onclick = () => { state.reportRange = btn.dataset.repRange; render(); };
  });
  document.getElementById('btn-download-csv')?.addEventListener('click', () => {
    downloadCSV(`incharge-report-${state.reportRange.toLowerCase()}.csv`, state.visitors.map(v => ({
      Name: v.visitor_name, Mobile: v.mobile, Category: v.category, Block: v.block_name, Status: v.status, Entry: v.entry_time
    })));
  });

  // Manage Guards
  document.getElementById('guard-search')?.addEventListener('input', (e) => {
    state.guardSearch = e.target.value;
    render();
    const inp = document.getElementById('guard-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });

  document.getElementById('btn-add-guard')?.addEventListener('click', () => {
    openSheet(`
      <div class="sheet-card">
        <div class="sheet-head"><div class="sheet-title">Add Security Guard</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
        <form id="add-guard-form">
          <input class="sheet-input" name="full_name" placeholder="Guard Name" required>
          <input class="sheet-input" name="mobile" placeholder="Mobile Number" required>
          <input class="sheet-input" name="block_name" placeholder="Assigned Block (e.g. A Block)" value="A Block" required>
          <button type="submit" class="btn-blue">Save Guard</button>
        </form>
      </div>
    `);
  });

  document.getElementById('add-guard-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const g = { id: 'g-' + Date.now(), full_name: String(fd.get('full_name')).trim(), mobile: String(fd.get('mobile')).trim(), block_name: String(fd.get('block_name')).trim(), is_active: true };
    if (state.user?.society_id) {
      try { await createGuardxUser({ society_id: state.user.society_id, role: 'guard', ...g, password: '123456' }); } catch { /* local */ }
    }
    state.guards = [g, ...state.guards];
    showToast('Guard added', 'success');
    closeSheet();
  });

  document.querySelectorAll('[data-edit-guard]').forEach(btn => {
    btn.onclick = () => {
      const g = state.guards.find(x => x.id === btn.dataset.editGuard);
      if (!g) return;
      openSheet(`
        <div class="sheet-card">
          <div class="sheet-head"><div class="sheet-title">Edit Guard</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
          <form id="edit-guard-form" data-id="${g.id}">
            <input class="sheet-input" name="full_name" value="${escapeHtml(g.full_name)}" required>
            <input class="sheet-input" name="block_name" value="${escapeHtml(g.block_name || 'A Block')}" required>
            <button type="submit" class="btn-blue">Update Guard</button>
          </form>
        </div>
      `);
    };
  });

  document.getElementById('edit-guard-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = e.target.dataset.id;
    const fd = new FormData(e.target);
    const g = state.guards.find(x => x.id === id);
    if (g) {
      g.full_name = String(fd.get('full_name')).trim();
      g.block_name = String(fd.get('block_name')).trim();
      if (state.user?.society_id && !id.startsWith('g')) {
        await supabase.from('users').update({ full_name: g.full_name, block_name: g.block_name }).eq('id', id);
      }
    }
    showToast('Guard updated', 'success');
    closeSheet();
  });

  document.querySelectorAll('[data-del-guard]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.delGuard;
      state.guards = state.guards.filter(x => x.id !== id);
      if (state.user?.society_id && !id.startsWith('g')) {
        await supabase.from('users').update({ is_active: false }).eq('id', id);
      }
      showToast('Guard removed', 'info');
      render();
    };
  });

  // Manage Residents
  document.getElementById('resident-search')?.addEventListener('input', (e) => {
    state.residentSearch = e.target.value;
    render();
    const inp = document.getElementById('resident-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  document.getElementById('btn-view-all-residents')?.addEventListener('click', () => {
    state.showAllResidents = !state.showAllResidents;
    render();
  });

  document.querySelectorAll('[data-edit-res]').forEach(btn => {
    btn.onclick = () => {
      const r = state.residents.find(x => x.id === btn.dataset.editRes);
      if (!r) return;
      openSheet(`
        <div class="sheet-card">
          <div class="sheet-head"><div class="sheet-title">Edit Resident</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
          <form id="edit-res-form" data-id="${r.id}">
            <input class="sheet-input" name="full_name" value="${escapeHtml(r.full_name)}" required>
            <input class="sheet-input" name="flat_number" value="${escapeHtml(r.flat_number || '101')}" required>
            <button type="submit" class="btn-blue">Update Resident</button>
          </form>
        </div>
      `);
    };
  });

  document.getElementById('edit-res-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = e.target.dataset.id;
    const fd = new FormData(e.target);
    const r = state.residents.find(x => x.id === id);
    if (r) {
      r.full_name = String(fd.get('full_name')).trim();
      r.flat_number = String(fd.get('flat_number')).trim();
      if (state.user?.society_id && !id.startsWith('r')) {
        await supabase.from('users').update({ full_name: r.full_name, flat_number: r.flat_number }).eq('id', id);
      }
    }
    showToast('Resident updated', 'success');
    closeSheet();
  });

  document.querySelectorAll('[data-del-res]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.delRes;
      state.residents = state.residents.filter(x => x.id !== id);
      if (state.user?.society_id && !id.startsWith('r')) {
        await supabase.from('users').update({ is_active: false }).eq('id', id);
      }
      showToast('Resident removed', 'info');
      render();
    };
  });

  // Notifications
  document.querySelectorAll('[data-notif-tab]').forEach(btn => {
    btn.onclick = () => { state.notifTab = btn.dataset.notifTab; render(); };
  });
  document.querySelectorAll('[data-read-n]').forEach(row => {
    row.onclick = () => {
      const n = state.notifications.find(x => x.id === row.dataset.readN);
      if (n) n.is_read = true;
      render();
    };
  });
  document.getElementById('btn-mark-all')?.addEventListener('click', () => {
    state.notifications.forEach(n => { n.is_read = true; });
    showToast('All notifications marked as read', 'success');
    render();
  });

  // Gate Management
  document.querySelectorAll('[data-toggle-gate]').forEach(inp => {
    inp.onchange = async () => {
      const id = inp.dataset.toggleGate;
      const g = state.gates.find(x => x.id === id);
      if (g) g.is_active = inp.checked;
      if (state.user?.society_id && !id.startsWith('gt')) {
        await supabase.from('gates').update({ is_active: inp.checked }).eq('id', id);
      }
      showToast(`${g?.name || 'Gate'} ${inp.checked ? 'Active' : 'Closed'}`, 'info');
      render();
    };
  });

  // Settings
  document.querySelectorAll('[data-set]').forEach(btn => {
    btn.onclick = () => {
      const type = btn.dataset.set;
      if (type === 'profile') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head"><div class="sheet-title">Profile Settings</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
            <p style="font-size:14px;margin-bottom:14px"><strong>${escapeHtml(state.user?.full_name || 'Society Incharge')}</strong><br>${escapeHtml(state.user?.mobile || '9810000001')}</p>
            <button type="button" class="btn-blue" id="sheet-close">Done</button>
          </div>
        `);
      } else if (type === 'password') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head"><div class="sheet-title">Change Password</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
            <form id="pw-form">
              <input class="sheet-input" type="password" name="old_pw" placeholder="Current Password" required>
              <input class="sheet-input" type="password" name="new_pw" placeholder="New Password" minlength="4" required>
              <button type="submit" class="btn-blue">Update Password</button>
            </form>
          </div>
        `);
      } else if (type === 'language') {
        state.language = state.language === 'English' ? 'Hindi' : 'English';
        showToast('Language set to ' + state.language, 'success');
        render();
      } else if (type === 'about') {
        openSheet(`
          <div class="sheet-card">
            <div class="sheet-head"><div class="sheet-title">App Info</div><button type="button" class="sheet-close" id="sheet-close">✕</button></div>
            <p style="font-size:13.5px;color:#374151;line-height:1.5;margin-bottom:14px"><strong>Society Incharge App (GUARDX)</strong><br>Version 2.0 · Society Security &amp; Visitor Management System.</p>
            <button type="button" class="btn-blue" id="sheet-close">Close</button>
          </div>
        `);
      }
    };
  });

  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await changeGuardxPassword(state.user.id, fd.get('old_pw'), fd.get('new_pw'));
      showToast('Password updated', 'success');
      closeSheet();
    } catch (err) {
      showToast(err.message || 'Password update failed', 'error');
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    clearSession(ROLE);
    state.user = null;
    state.screen = 'login';
    render();
    showToast('Logged out', 'info');
  });
}

// Init (supports optional ?screen=<id> for direct preview)
const urlScreen = new URLSearchParams(window.location.search).get('screen');
const validScreens = ['login', 'dashboard', 'visitors', 'live', 'reports', 'guards', 'residents', 'notifications', 'gates', 'settings'];
if (urlScreen && validScreens.includes(urlScreen)) {
  if (urlScreen !== 'login' && !state.user) {
    state.user = { id: 'demo-inc', full_name: 'Society Incharge', mobile: '9810000001', role: 'incharge' };
  }
  state.screen = urlScreen;
  state.visitors = [...DEMO_VISITORS];
  state.guards = [...DEMO_GUARDS];
  state.residents = [...DEMO_RESIDENTS];
  state.gates = [...DEMO_GATES];
  state.notifications = [...DEMO_NOTIFS];
  render();
} else if (state.user) {
  render();
  setupRealtime();
  loadData();
} else {
  render();
}
