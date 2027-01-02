import {
  supabase, getSession, setSession, clearSession, applyUserTheme,
  loginUser, createGuardxUser, changeGuardxPassword, adminResetGuardxPassword,
  showToast, escapeHtml, formatTime, formatDateTime, statusBadge, avatarHtml, downloadCSV, renderLoadingSkeleton
} from '../shared/supabase-client.js';
import { buildTrendData, renderBarChart } from '../shared/charts.js';
import { icon } from '../shared/icons.js';

const ROLE = 'super_admin';
const root = document.getElementById('app');

const state = {
  user: getSession(ROLE),
  loading: true,
  tab: 'dashboard',
  reportRange: 'Weekly',
  notifFilter: 'All',
  search: '',
  societies: [],
  users: [],
  visitors: [],
  blocked: [],
  gates: [],
  notifications: [],
  payments: [],
  complaints: [],
  modal: null
};

applyUserTheme(state.user);

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'societies', label: 'Manage Societies', icon: 'building' },
  { id: 'incharges', label: 'Society Incharges', icon: 'users' },
  { id: 'guards', label: 'Guard Management', icon: 'guard' },
  { id: 'residents', label: 'Resident Management', icon: 'home' },
  { id: 'visitors', label: 'Visitor Records', icon: 'clipboard' },
  { id: 'live', label: 'Live Visitors', icon: 'live' },
  { id: 'reports', label: 'Reports & Analytics', icon: 'chart' },
  { id: 'blocked', label: 'Block / Allow Person', icon: 'ban' },
  { id: 'gates', label: 'Multiple Gates', icon: 'gate' },
  { id: 'billing', label: 'Payments & Billing', icon: 'card' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'settings', label: 'Settings', icon: 'settings' }
];

async function loadAllData() {
  const [soc, usr, vis, blk, gat, ntf, pay, cmp] = await Promise.all([
    supabase.from('societies').select('*').order('created_at', { ascending: false }),
    supabase.from('users').select('*').order('created_at', { ascending: false }),
    supabase.from('visitors').select('*').order('entry_time', { ascending: false }).limit(200),
    supabase.from('blocked_persons').select('*').order('created_at', { ascending: false }),
    supabase.from('gates').select('*').order('created_at', { ascending: true }),
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(80),
    supabase.from('payments').select('*').order('billing_date', { ascending: false }),
    supabase.from('complaints').select('*').order('created_at', { ascending: false })
  ]);
  state.societies = soc.data || [];
  state.users = usr.data || [];
  state.visitors = vis.data || [];
  state.blocked = blk.data || [];
  state.gates = gat.data || [];
  state.notifications = ntf.data || [];
  state.payments = pay.data || [];
  state.complaints = cmp.data || [];
  state.loading = false;
  render();
}

let realtimeSubscribed = false;
function setupRealtime() {
  if (realtimeSubscribed) return;
  realtimeSubscribed = true;
  supabase
    .channel('guardx-admin-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'visitors' }, () => loadAllData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => loadAllData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'societies' }, () => loadAllData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => loadAllData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gates' }, () => loadAllData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_persons' }, () => loadAllData())
    .subscribe();
}

function societyName(id) {
  return state.societies.find(s => s.id === id)?.name || 'All Societies';
}

function renderLogin() {
  root.innerHTML = `
    <div class="login-shell">
      <div class="login-card">
        <div class="login-brand">
          <div class="login-logo">${icon('shield', 30)}</div>
          <h1>guard<span style="color:var(--primary)">x</span> Admin</h1>
          <p>Super Admin Console · Login to Continue</p>
        </div>
        <form id="login-form">
          <div class="form-group">
            <label class="form-label">Email / Mobile Number</label>
            <input class="form-control" name="identifier" placeholder="admin@guardx.app or 9999999999" required value="admin@guardx.app">
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-control" type="password" name="password" placeholder="Enter password" required value="admin123">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Login to Admin Panel</button>
        </form>
        <div class="demo-box">
          <strong>Super Admin Credentials:</strong><br>
          Email: <strong>admin@guardx.app</strong> (or <strong>9999999999</strong>) · Pass: <strong>admin123</strong><br>
          <a href="../" style="color:var(--primary);font-weight:700;display:inline-block;margin-top:6px">← Back to GUARDX Portal Hub</a>
        </div>
      </div>
    </div>
  `;
  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      state.user = await loginUser(fd.get('identifier'), fd.get('password'), ROLE);
      showToast('Welcome back, ' + state.user.full_name, 'success');
      setupRealtime();
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function renderDashboard() {
  const guards = state.users.filter(u => u.role === 'guard');
  const residents = state.users.filter(u => u.role === 'resident');
  const inside = state.visitors.filter(v => v.status === 'Inside');
  const trend = buildTrendData(state.visitors, state.reportRange);

  return `
    <div class="promo-banner">
      <div>
        <div style="font-size:12px;font-weight:700;opacity:.75;text-transform:uppercase;letter-spacing:.05em">Super Admin Overview</div>
        <div style="font-size:21px;font-weight:800;letter-spacing:-.02em;margin-top:2px">Managing ${state.societies.length} Active Societies</div>
        <div style="font-size:13px;opacity:.8">Real-time visitor monitoring, billing, and multi-gate security.</div>
      </div>
      <button class="btn btn-primary" id="qa-add-society">${icon('plus', 16)} Add Society</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-icon kpi-blue">${icon('building', 22)}</div>
        <div><div class="kpi-label">Total Societies</div><div class="kpi-value">${state.societies.length}</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon kpi-green">${icon('guard', 22)}</div>
        <div><div class="kpi-label">Total Guards</div><div class="kpi-value">${guards.length}</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon kpi-amber">${icon('home', 22)}</div>
        <div><div class="kpi-label">Total Residents</div><div class="kpi-value">${residents.length}</div></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon kpi-purple">${icon('live', 22)}</div>
        <div><div class="kpi-label">Live Inside Now</div><div class="kpi-value">${inside.length}</div></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div><div class="card-title">Visitor Trend</div><div class="card-sub">Across all registered societies</div></div>
          <div class="tabs">
            ${['Daily', 'Weekly', 'Monthly'].map(r => `<button class="tab-btn ${state.reportRange === r ? 'active' : ''}" data-range="${r}">${r}</button>`).join('')}
          </div>
        </div>
        ${renderBarChart(trend, '#3B2296')}
      </div>

      <div class="card">
        <div class="card-header">
          <div><div class="card-title">Recent Activities</div><div class="card-sub">Latest gate entries &amp; exits</div></div>
          <button class="btn btn-outline btn-sm" data-nav="visitors">View All →</button>
        </div>
        ${state.visitors.slice(0, 5).map(v => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border);gap:10px">
            <div class="person-cell">
              ${avatarHtml(v.visitor_name, v.photo_url, 38)}
              <div>
                <div style="font-weight:700;font-size:13.5px">${escapeHtml(v.visitor_name)}</div>
                <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(v.category)} · ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
              </div>
            </div>
            <div style="text-align:right">
              ${statusBadge(v.status)}
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${formatTime(v.entry_time)}</div>
            </div>
          </div>
        `).join('') || '<div class="empty-state">No visitor activity yet.</div>'}
      </div>
    </div>

    <div class="card">
      <div class="card-header"><div class="card-title">Quick Actions</div></div>
      <div class="quick-grid">
        <button class="quick-tile" data-nav="societies"><span class="tile-icon">${icon('building', 20)}</span>Societies</button>
        <button class="quick-tile" id="qa-create-guard"><span class="tile-icon">${icon('guard', 20)}</span>Create Security Guard</button>
        <button class="quick-tile" data-nav="incharges"><span class="tile-icon">${icon('users', 20)}</span>Incharges</button>
        <button class="quick-tile" data-nav="live"><span class="tile-icon">${icon('live', 20)}</span>Live Visitors</button>
        <button class="quick-tile" data-nav="reports"><span class="tile-icon">${icon('chart', 20)}</span>Reports</button>
        <button class="quick-tile" data-nav="gates"><span class="tile-icon">${icon('gate', 20)}</span>Gates</button>
        <button class="quick-tile" data-nav="billing"><span class="tile-icon">${icon('card', 20)}</span>Billing</button>
      </div>
    </div>
  `;
}

function renderSocieties() {
  const q = state.search.toLowerCase();
  const rows = state.societies.filter(s => s.name.toLowerCase().includes(q) || s.location.toLowerCase().includes(q));
  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search society or city..." value="${escapeHtml(state.search)}">
        <button class="btn btn-primary" id="btn-add-society">+ Add Society</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Society Name</th><th>Location</th><th>Flats</th><th>Plan</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${rows.map(s => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td>${escapeHtml(s.location)}</td>
                <td>${s.total_flats}</td>
                <td><span class="badge badge-blue">${escapeHtml(s.subscription_plan)}</span></td>
                <td>${statusBadge(s.subscription_status)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" data-edit-society="${s.id}">Edit</button>
                  <button class="btn btn-danger btn-sm" data-del-society="${s.id}">Delete</button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="empty-state">No societies found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderUserManagement(roleKey, title) {
  const q = state.search.toLowerCase();
  const list = state.users
    .filter(u => u.role === roleKey)
    .filter(u => u.full_name.toLowerCase().includes(q) || u.mobile.includes(q) || (u.flat_number || '').toLowerCase().includes(q));

  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search ${title.toLowerCase()}..." value="${escapeHtml(state.search)}">
        <button class="btn btn-primary" id="btn-add-user" data-role="${roleKey}">+ Add ${title}</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Mobile</th><th>Society</th><th>Block / Flat</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${list.map(u => `
              <tr>
                <td><div class="person-cell">${avatarHtml(u.full_name, u.avatar_url, 36)}<div><strong>${escapeHtml(u.full_name)}</strong><div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(u.email || '')}</div></div></div></td>
                <td>${escapeHtml(u.mobile)}</td>
                <td>${escapeHtml(societyName(u.society_id))}</td>
                <td>${escapeHtml([u.block_name, u.flat_number].filter(Boolean).join(' - ') || '—')}</td>
                <td>${statusBadge(u.is_active ? 'Active' : 'Inactive')}</td>
                <td style="display:flex;gap:6px;flex-wrap:wrap">
                  <button class="btn btn-outline btn-sm" data-edit-user="${u.id}">Edit</button>
                  <button class="btn btn-outline btn-sm" data-reset-pw="${u.id}">Reset PW</button>
                  <button class="btn btn-outline btn-sm" data-toggle-user="${u.id}">${u.is_active ? 'Disable' : 'Enable'}</button>
                  <button class="btn btn-danger btn-sm" data-del-user="${u.id}">Delete</button>
                </td>
              </tr>
            `).join('') || `<tr><td colspan="6" class="empty-state">No ${title.toLowerCase()}s found.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderVisitors(liveOnly = false) {
  const q = state.search.toLowerCase();
  const list = state.visitors
    .filter(v => (!liveOnly || v.status === 'Inside'))
    .filter(v => v.visitor_name.toLowerCase().includes(q) || v.mobile.includes(q) || v.flat_number.toLowerCase().includes(q) || v.category.toLowerCase().includes(q));

  if (liveOnly) {
    return `
      <div class="card">
        <div class="card-header">
          <div><div class="card-title">Live Visitors Inside</div><div class="card-sub">Real-time tracking across all societies</div></div>
          <span class="badge badge-green">● ${list.length} Online</span>
        </div>
        <div class="grid-auto">
          ${list.map(v => `
            <div class="card" style="margin:0;padding:16px">
              <div class="person-cell" style="margin-bottom:12px">
                ${avatarHtml(v.visitor_name, v.photo_url, 52)}
                <div>
                  <div style="font-weight:800;font-size:15px">${escapeHtml(v.visitor_name)}</div>
                  <div style="font-size:12.5px;color:var(--text-muted)">${escapeHtml(v.category)} · ${escapeHtml(societyName(v.society_id))}</div>
                  <div style="font-size:12px;color:var(--primary);font-weight:700">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
                </div>
              </div>
              <div style="background:var(--accent-emerald-bg);padding:8px 12px;border-radius:10px;font-size:12px;font-weight:700;color:#047857;margin-bottom:12px">
                Inside Since ${formatTime(v.entry_time)}
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn btn-primary btn-sm" style="flex:1" data-view-visitor="${v.id}">View Details</button>
                <button class="btn btn-danger btn-sm" data-exit-visitor="${v.id}">Mark Out</button>
              </div>
            </div>
          `).join('') || '<div class="empty-state"><div class="empty-icon">🟢</div>No visitors currently inside.</div>'}
        </div>
      </div>
    `;
  }

  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search visitor, mobile, flat..." value="${escapeHtml(state.search)}">
        <button class="btn btn-outline" id="btn-export-visitors">${icon('download', 15)} Export CSV</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Visitor</th><th>Society / Flat</th><th>Category</th><th>Entry Time</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${list.map(v => `
              <tr>
                <td><div class="person-cell">${avatarHtml(v.visitor_name, v.photo_url, 36)}<div><strong>${escapeHtml(v.visitor_name)}</strong><div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(v.mobile)}</div></div></div></td>
                <td>${escapeHtml(societyName(v.society_id))}<div style="font-size:12px;color:var(--text-muted)">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div></td>
                <td>${escapeHtml(v.category)}${v.delivery_company ? ` (${escapeHtml(v.delivery_company)})` : ''}</td>
                <td>${formatDateTime(v.entry_time)}</td>
                <td>${statusBadge(v.status)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" data-view-visitor="${v.id}">Details</button>
                  ${v.status === 'Inside' ? `<button class="btn btn-danger btn-sm" data-exit-visitor="${v.id}">Out</button>` : ''}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="empty-state">No visitor records found.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderReports() {
  const total = state.visitors.length;
  const inHouse = state.visitors.filter(v => v.status === 'Inside').length;
  const out = state.visitors.filter(v => v.status === 'Out').length;
  const trend = buildTrendData(state.visitors, state.reportRange);
  return `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Global Reports &amp; Analytics</div><div class="card-sub">Visitor footfall summary</div></div>
        <div class="tabs">
          ${['Daily', 'Weekly', 'Monthly'].map(r => `<button class="tab-btn ${state.reportRange === r ? 'active' : ''}" data-range="${r}">${r}</button>`).join('')}
        </div>
      </div>
      ${renderBarChart(trend, '#3B2296')}
      <div class="kpi-grid" style="margin-top:20px;margin-bottom:16px">
        <div class="kpi-card"><div class="kpi-icon kpi-blue">${icon('users', 20)}</div><div><div class="kpi-label">Total Visitors</div><div class="kpi-value">${total}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon kpi-green">${icon('home', 20)}</div><div><div class="kpi-label">In House</div><div class="kpi-value">${inHouse}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon kpi-amber">${icon('logout', 20)}</div><div><div class="kpi-label">Exited (Out)</div><div class="kpi-value">${out}</div></div></div>
      </div>
      <button class="btn btn-primary" id="btn-export-visitors">${icon('download', 15)} Download Full CSV Report</button>
    </div>
  `;
}

function renderBlocked() {
  const q = state.search.toLowerCase();
  const list = state.blocked.filter(b => b.full_name.toLowerCase().includes(q) || b.mobile.includes(q));
  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search person or mobile..." value="${escapeHtml(state.search)}">
        <button class="btn btn-danger" id="btn-add-blocked">+ Add to Block List</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Person</th><th>Mobile</th><th>Society</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${list.map(b => `
              <tr>
                <td><strong>${escapeHtml(b.full_name)}</strong></td>
                <td>${escapeHtml(b.mobile)}</td>
                <td>${escapeHtml(societyName(b.society_id))}</td>
                <td>${escapeHtml(b.reason)}</td>
                <td>${statusBadge(b.status)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" data-toggle-block="${b.id}">${b.status === 'Blocked' ? 'Allow' : 'Block'}</button>
                  <button class="btn btn-danger btn-sm" data-del-block="${b.id}">Remove</button>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="empty-state">No blocked persons.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderGates() {
  return `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Multiple Gate Management</div><div class="card-sub">Toggle gate status in real time</div></div>
        <button class="btn btn-primary btn-sm" id="btn-add-gate">+ Add Gate</button>
      </div>
      <div class="grid-auto">
        ${state.gates.map(g => `
          <div class="card" style="margin:0;display:flex;align-items:center;justify-content:space-between;gap:12px">
            <div>
              <div style="font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px">${icon('gate', 16)} ${escapeHtml(g.name)}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px">${escapeHtml(societyName(g.society_id))}</div>
              <div style="margin-top:8px">${statusBadge(g.is_active ? 'Active' : 'Inactive')}</div>
            </div>
            <label class="switch">
              <input type="checkbox" data-toggle-gate="${g.id}" ${g.is_active ? 'checked' : ''}>
              <span class="slider"></span>
            </label>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderBilling() {
  const revenue = state.payments.filter(p => p.status === 'Paid').reduce((a, b) => a + Number(b.amount || 0), 0);
  return `
    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-icon kpi-green">${icon('card', 20)}</div><div><div class="kpi-label">Collected Revenue</div><div class="kpi-value">₹${revenue.toLocaleString('en-IN')}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-amber">${icon('clock', 20)}</div><div><div class="kpi-label">Pending Invoices</div><div class="kpi-value">${state.payments.filter(p => p.status !== 'Paid').length}</div></div></div>
    </div>
    <div class="card">
      <div class="card-header">
        <div class="card-title">Subscriptions &amp; Payments</div>
        <button class="btn btn-primary btn-sm" id="btn-add-payment">+ Record Payment</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Society</th><th>Plan</th><th>Amount</th><th>Date</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${state.payments.map(p => `
              <tr>
                <td><strong>${escapeHtml(societyName(p.society_id))}</strong></td>
                <td>${escapeHtml(p.plan_name)}</td>
                <td><strong>₹${Number(p.amount).toLocaleString('en-IN')}</strong></td>
                <td>${escapeHtml(p.billing_date)}</td>
                <td>${statusBadge(p.status)}</td>
                <td><button class="btn btn-outline btn-sm" data-toggle-pay="${p.id}">${p.status === 'Paid' ? 'Mark Pending' : 'Mark Paid'}</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderNotifications() {
  const list = state.notifFilter === 'Unread' ? state.notifications.filter(n => !n.is_read) : state.notifications;
  return `
    <div class="card">
      <div class="card-header">
        <div class="tabs">
          <button class="tab-btn ${state.notifFilter === 'All' ? 'active' : ''}" data-nfilter="All">All</button>
          <button class="tab-btn ${state.notifFilter === 'Unread' ? 'active' : ''}" data-nfilter="Unread">Unread</button>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-outline btn-sm" id="btn-send-broadcast">${icon('send', 14)} Send Broadcast</button>
          <button class="btn btn-primary btn-sm" id="btn-mark-read">${icon('check', 14)} Mark All Read</button>
        </div>
      </div>
      ${list.map(n => `
        <div style="display:flex;align-items:flex-start;justify-content:space-between;padding:13px 14px;border-radius:12px;margin-bottom:8px;background:${n.is_read ? 'var(--surface-subtle)' : 'var(--primary-light)'};border:1px solid var(--border)">
          <div>
            <div style="font-weight:600;font-size:14px;display:flex;align-items:center;gap:7px">${icon('bell', 14)} ${escapeHtml(n.title)} ${!n.is_read ? '<span class="badge badge-red">New</span>' : ''}</div>
            <div style="font-size:13px;color:var(--text-muted);margin-top:2px">${escapeHtml(n.message)}</div>
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);white-space:nowrap">${formatTime(n.created_at)}</div>
        </div>
      `).join('') || '<div class="empty-state">No notifications.</div>'}
    </div>
  `;
}

function renderSettings() {
  const dark = !!state.user?.settings?.dark_mode;
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">Profile Settings</div>
        <form id="profile-form">
          <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" value="${escapeHtml(state.user.full_name)}" required></div>
          <div class="form-group"><label class="form-label">Mobile</label><input class="form-control" name="mobile" value="${escapeHtml(state.user.mobile)}" required></div>
          <div class="form-group"><label class="form-label">Email</label><input class="form-control" name="email" value="${escapeHtml(state.user.email || '')}"></div>
          <button class="btn btn-primary">Update Profile</button>
        </form>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">Change Password &amp; Preferences</div>
        <form id="pw-form" style="margin-bottom:18px">
          <div class="form-group"><label class="form-label">Current Password</label><input class="form-control" type="password" name="old_pw" required></div>
          <div class="form-group"><label class="form-label">New Password</label><input class="form-control" type="password" name="new_pw" minlength="4" required></div>
          <button class="btn btn-outline">Change Password</button>
        </form>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid var(--border)">
          <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('moon', 16)} Dark Mode</span>
          <label class="switch"><input type="checkbox" id="toggle-dark" ${dark ? 'checked' : ''}><span class="slider"></span></label>
        </div>
        <div style="padding-top:12px;border-top:1px solid var(--border)">
          <button class="btn btn-danger btn-block" id="btn-logout">Logout</button>
        </div>
      </div>
    </div>
  `;
}

function renderTabBody() {
  if (state.loading) return renderLoadingSkeleton();
  switch (state.tab) {
    case 'dashboard': return renderDashboard();
    case 'societies': return renderSocieties();
    case 'incharges': return renderUserManagement('incharge', 'Incharge');
    case 'guards': return renderUserManagement('guard', 'Guard');
    case 'residents': return renderUserManagement('resident', 'Resident');
    case 'visitors': return renderVisitors(false);
    case 'live': return renderVisitors(true);
    case 'reports': return renderReports();
    case 'blocked': return renderBlocked();
    case 'gates': return renderGates();
    case 'billing': return renderBilling();
    case 'notifications': return renderNotifications();
    case 'settings': return renderSettings();
    default: return renderDashboard();
  }
}

function render() {
  if (!state.user) return renderLogin();
  const unread = state.notifications.filter(n => !n.is_read).length;
  const activeNav = NAV.find(n => n.id === state.tab) || NAV[0];

  root.innerHTML = `
    <div class="app-shell">
      <div class="sidebar-backdrop" id="backdrop"></div>
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-header">
          <div class="sidebar-badge">${icon('shield', 20)}</div>
          <div>
            <div class="sidebar-title">guard<span style="color:var(--primary)">x</span></div>
            <div class="sidebar-sub">Super Admin Panel</div>
          </div>
        </div>
        <nav class="sidebar-nav">
          ${NAV.map(n => `
            <button class="nav-item ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}">
              <span class="nav-icon">${icon(n.icon, 17)}</span>
              <span>${n.label}</span>
              ${n.id === 'notifications' && unread ? `<span class="nav-pill">${unread}</span>` : ''}
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-footer">
          <a href="../" class="btn btn-outline btn-sm btn-block">${icon('switchPortal', 15)} Switch Portal</a>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button class="menu-btn" id="menu-btn">${icon('menu', 19)}</button>
            <div class="topbar-title">${icon(activeNav.icon, 19)} ${activeNav.label}</div>
          </div>
          <div class="topbar-right">
            <span class="live-dot">Live</span>
            <button class="icon-btn" data-nav="notifications" title="Notifications">${icon('bell', 18)}${unread ? `<span class="badge-count">${unread}</span>` : ''}</button>
            <button class="icon-btn" data-nav="settings" title="Settings">${icon('settings', 18)}</button>
          </div>
        </header>
        <main class="content">${renderTabBody()}</main>
      </div>

      <nav class="mobile-nav">
        ${[
          { id: 'dashboard', icon: 'dashboard', label: 'Home' },
          { id: 'societies', icon: 'building', label: 'Societies' },
          { id: 'live', icon: 'live', label: 'Live' },
          { id: 'reports', icon: 'chart', label: 'Reports' },
          { id: 'settings', icon: 'settings', label: 'Settings' }
        ].map(m => `<button class="mobile-nav-btn ${state.tab === m.id ? 'active' : ''}" data-nav="${m.id}"><span>${icon(m.icon, 19)}</span><span>${m.label}</span></button>`).join('')}
      </nav>
    </div>
    ${state.modal ? `<div class="modal-overlay" id="modal-overlay">${state.modal}</div>` : ''}
  `;

  bindEvents();
}

function openModal(html) { state.modal = html; render(); }
function closeModal() { state.modal = null; render(); }

function openSocietyModal(soc = null) {
  openModal(`
    <div class="modal">
      <div class="modal-head"><strong>${soc ? 'Edit Society' : 'Add New Society'}</strong><button class="icon-btn" id="close-modal">✕</button></div>
      <form id="society-form">
        <div class="modal-body">
          <div class="form-group"><label class="form-label">Society Name</label><input class="form-control" name="name" required value="${escapeHtml(soc?.name || '')}"></div>
          <div class="form-group"><label class="form-label">Location</label><input class="form-control" name="location" required value="${escapeHtml(soc?.location || '')}"></div>
          <div class="form-group"><label class="form-label">Total Flats</label><input class="form-control" type="number" name="total_flats" required value="${soc?.total_flats ?? 200}"></div>
          <div class="form-group">
            <label class="form-label">Subscription Plan</label>
            <select class="form-control" name="subscription_plan">
              ${['Basic', 'Standard', 'Premium', 'Enterprise'].map(p => `<option ${soc?.subscription_plan === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="form-control" name="subscription_status">
              ${['Active', 'Pending', 'Suspended'].map(p => `<option ${soc?.subscription_status === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button>
          <button type="submit" class="btn btn-primary">${soc ? 'Save Changes' : 'Add Society'}</button>
        </div>
      </form>
    </div>
  `);
  document.getElementById('society-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      name: fd.get('name'),
      location: fd.get('location'),
      total_flats: Number(fd.get('total_flats')),
      subscription_plan: fd.get('subscription_plan'),
      subscription_status: fd.get('subscription_status')
    };
    const res = soc
      ? await supabase.from('societies').update(payload).eq('id', soc.id)
      : await supabase.from('societies').insert(payload);
    if (res.error) return showToast(res.error.message, 'error');
    showToast(soc ? 'Society updated' : 'Society added', 'success');
    closeModal();
    loadAllData();
  };
}

function openAddUserModal(roleKey) {
  openModal(`
    <div class="modal">
      <div class="modal-head"><strong>Add New ${roleKey.toUpperCase()}</strong><button class="icon-btn" id="close-modal">✕</button></div>
      <form id="add-user-form">
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">Society</label>
            <select class="form-control" name="society_id" required>
              ${state.societies.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" required></div>
          <div class="form-group"><label class="form-label">Mobile Number</label><input class="form-control" name="mobile" required></div>
          <div class="form-group"><label class="form-label">Email (Optional)</label><input class="form-control" type="email" name="email"></div>
          <div class="grid-2">
            <div class="form-group"><label class="form-label">Block</label><input class="form-control" name="block_name" placeholder="A Block"></div>
            <div class="form-group"><label class="form-label">Flat / Gate</label><input class="form-control" name="flat_number" placeholder="101"></div>
          </div>
          <div class="form-group"><label class="form-label">Initial Password</label><input class="form-control" name="password" value="123456" required></div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button>
          <button type="submit" class="btn btn-primary">Create Account</button>
        </div>
      </form>
    </div>
  `);
  document.getElementById('add-user-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await createGuardxUser({
        society_id: fd.get('society_id'),
        role: roleKey,
        full_name: fd.get('full_name'),
        mobile: fd.get('mobile'),
        email: fd.get('email'),
        block_name: fd.get('block_name'),
        flat_number: fd.get('flat_number'),
        password: fd.get('password')
      });
      showToast('Account created successfully', 'success');
      closeModal();
      loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function bindEvents() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('backdrop');
  document.getElementById('menu-btn')?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('show');
  });
  backdrop?.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  });

  document.querySelectorAll('[data-nav]').forEach(el => {
    el.onclick = () => {
      state.tab = el.dataset.nav;
      state.search = '';
      sidebar?.classList.remove('open');
      backdrop?.classList.remove('show');
      render();
    };
  });

  document.querySelectorAll('[data-range]').forEach(el => {
    el.onclick = () => { state.reportRange = el.dataset.range; render(); };
  });

  document.querySelectorAll('[data-nfilter]').forEach(el => {
    el.onclick = () => { state.notifFilter = el.dataset.nfilter; render(); };
  });

  document.getElementById('search-box')?.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
    const sb = document.getElementById('search-box');
    if (sb) { sb.focus(); sb.setSelectionRange(sb.value.length, sb.value.length); }
  });

  document.getElementById('close-modal')?.addEventListener('click', closeModal);
  document.getElementById('close-modal-2')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });

  // Societies
  document.getElementById('btn-add-society')?.addEventListener('click', () => openSocietyModal());
  document.getElementById('qa-add-society')?.addEventListener('click', () => openSocietyModal());
  document.getElementById('qa-create-guard')?.addEventListener('click', () => openAddUserModal('guard'));
  document.querySelectorAll('[data-edit-society]').forEach(btn => {
    btn.onclick = () => openSocietyModal(state.societies.find(s => s.id === btn.dataset.editSociety));
  });
  document.querySelectorAll('[data-del-society]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Delete this society and its related records?')) return;
      const { error } = await supabase.from('societies').delete().eq('id', btn.dataset.delSociety);
      if (error) return showToast(error.message, 'error');
      showToast('Society deleted', 'success');
      loadAllData();
    };
  });

  // Users
  document.getElementById('btn-add-user')?.addEventListener('click', (e) => openAddUserModal(e.target.dataset.role));
  document.querySelectorAll('[data-edit-user]').forEach(btn => {
    btn.onclick = () => {
      const u = state.users.find(x => x.id === btn.dataset.editUser);
      if (!u) return;
      openModal(`
        <div class="modal">
          <div class="modal-head"><strong>Edit ${escapeHtml(u.role.toUpperCase())}</strong><button class="icon-btn" id="close-modal">✕</button></div>
          <form id="edit-user-form">
            <div class="modal-body">
              <div class="form-group">
                <label class="form-label">Assigned Society</label>
                <select class="form-control" name="society_id" required>
                  ${state.societies.map(s => `<option value="${s.id}" ${s.id === u.society_id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" required value="${escapeHtml(u.full_name)}"></div>
              <div class="form-group"><label class="form-label">Mobile Number (Login ID)</label><input class="form-control" name="mobile" required value="${escapeHtml(u.mobile)}"></div>
              <div class="form-group"><label class="form-label">Email</label><input class="form-control" type="email" name="email" value="${escapeHtml(u.email || '')}"></div>
              <div class="grid-2">
                <div class="form-group"><label class="form-label">Block / Building</label><input class="form-control" name="block_name" value="${escapeHtml(u.block_name || '')}"></div>
                <div class="form-group"><label class="form-label">Flat / Assigned Gate</label><input class="form-control" name="flat_number" value="${escapeHtml(u.flat_number || '')}"></div>
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      `);
      document.getElementById('edit-user-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const { error } = await supabase.from('users').update({
          society_id: fd.get('society_id'),
          full_name: String(fd.get('full_name')).trim(),
          mobile: String(fd.get('mobile')).trim(),
          email: String(fd.get('email') || '').trim() || null,
          block_name: String(fd.get('block_name') || '').trim() || null,
          flat_number: String(fd.get('flat_number') || '').trim() || null
        }).eq('id', u.id);
        if (error) return showToast(error.message, 'error');
        showToast('User updated successfully', 'success');
        closeModal();
        loadAllData();
      };
    };
  });
  document.querySelectorAll('[data-reset-pw]').forEach(btn => {
    btn.onclick = () => {
      const u = state.users.find(x => x.id === btn.dataset.resetPw);
      if (!u) return;
      openModal(`
        <div class="modal">
          <div class="modal-head"><strong>Reset Password — ${escapeHtml(u.full_name)}</strong><button class="icon-btn" id="close-modal">✕</button></div>
          <form id="reset-pw-form">
            <div class="modal-body">
              <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px">Login ID: <strong>${escapeHtml(u.mobile)}</strong> (${escapeHtml(u.role)})</p>
              <div class="form-group"><label class="form-label">New Password</label><input class="form-control" name="new_pw" minlength="4" value="123456" required></div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button>
              <button type="submit" class="btn btn-primary">Reset Password</button>
            </div>
          </form>
        </div>
      `);
      document.getElementById('reset-pw-form').onsubmit = async (e) => {
        e.preventDefault();
        const newPw = String(new FormData(e.target).get('new_pw')).trim();
        try {
          await adminResetGuardxPassword(u.id, newPw);
          showToast(`Password reset for ${u.full_name}`, 'success');
          closeModal();
        } catch (err) {
          showToast(err.message, 'error');
        }
      };
    };
  });
  document.querySelectorAll('[data-toggle-user]').forEach(btn => {
    btn.onclick = async () => {
      const u = state.users.find(x => x.id === btn.dataset.toggleUser);
      await supabase.from('users').update({ is_active: !u.is_active }).eq('id', u.id);
      showToast('User status updated', 'success');
      loadAllData();
    };
  });
  document.querySelectorAll('[data-del-user]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Delete this user?')) return;
      await supabase.from('users').delete().eq('id', btn.dataset.delUser);
      showToast('User removed', 'success');
      loadAllData();
    };
  });

  // Visitors
  document.querySelectorAll('[data-view-visitor]').forEach(btn => {
    btn.onclick = () => {
      const v = state.visitors.find(x => x.id === btn.dataset.viewVisitor);
      openModal(`
        <div class="modal">
          <div class="modal-head"><strong>Visitor Details</strong><button class="icon-btn" id="close-modal">✕</button></div>
          <div class="modal-body" style="text-align:center">
            <div style="display:flex;justify-content:center;margin-bottom:12px">${avatarHtml(v.visitor_name, v.photo_url, 84)}</div>
            <h3 style="font-size:18px;font-weight:800">${escapeHtml(v.visitor_name)}</h3>
            <p style="color:var(--text-muted);font-size:13px;margin-bottom:14px">${escapeHtml(v.category)} · ${statusBadge(v.status)}</p>
            <div style="text-align:left;background:var(--surface-alt);border-radius:12px;padding:14px;display:grid;gap:8px;font-size:13.5px">
              <div><strong>Mobile:</strong> ${escapeHtml(v.mobile)}</div>
              <div><strong>Society:</strong> ${escapeHtml(societyName(v.society_id))}</div>
              <div><strong>Flat:</strong> ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
              <div><strong>Purpose:</strong> ${escapeHtml(v.purpose || '—')}</div>
              <div><strong>Entry:</strong> ${formatDateTime(v.entry_time)}</div>
              <div><strong>Exit:</strong> ${v.exit_time ? formatDateTime(v.exit_time) : 'Still Inside'}</div>
              <div><strong>QR Pass:</strong> <code>${escapeHtml(v.qr_code || '')}</code></div>
            </div>
          </div>
          <div class="modal-foot"><button class="btn btn-primary" id="close-modal-2">Close</button></div>
        </div>
      `);
    };
  });

  document.querySelectorAll('[data-exit-visitor]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('visitors').update({ status: 'Out', exit_time: new Date().toISOString() }).eq('id', btn.dataset.exitVisitor);
      showToast('Visitor marked Out', 'success');
      loadAllData();
    };
  });

  document.getElementById('btn-export-visitors')?.addEventListener('click', () => {
    downloadCSV('guardx-visitors-report.csv', state.visitors.map(v => ({
      Visitor: v.visitor_name, Mobile: v.mobile, Category: v.category,
      Society: societyName(v.society_id), Flat: `${v.block_name}-${v.flat_number}`,
      Status: v.status, Entry: v.entry_time, Exit: v.exit_time || ''
    })));
  });

  // Blocked
  document.getElementById('btn-add-blocked')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Add Person to Block List</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="block-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Society</label><select class="form-control" name="society_id">${state.societies.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')}</select></div>
            <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" required></div>
            <div class="form-group"><label class="form-label">Mobile Number</label><input class="form-control" name="mobile" required></div>
            <div class="form-group"><label class="form-label">Reason</label><input class="form-control" name="reason" required placeholder="e.g. Security Risk / Spamming"></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-danger">Block Person</button></div>
        </form>
      </div>
    `);
    document.getElementById('block-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await supabase.from('blocked_persons').insert({
        society_id: fd.get('society_id'), full_name: fd.get('full_name'),
        mobile: fd.get('mobile'), reason: fd.get('reason'), status: 'Blocked', blocked_by: state.user.id
      });
      showToast('Added to block list', 'success');
      closeModal();
      loadAllData();
    };
  });

  document.querySelectorAll('[data-toggle-block]').forEach(btn => {
    btn.onclick = async () => {
      const b = state.blocked.find(x => x.id === btn.dataset.toggleBlock);
      await supabase.from('blocked_persons').update({ status: b.status === 'Blocked' ? 'Allowed' : 'Blocked' }).eq('id', b.id);
      showToast('Updated block status', 'success');
      loadAllData();
    };
  });
  document.querySelectorAll('[data-del-block]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('blocked_persons').delete().eq('id', btn.dataset.delBlock);
      showToast('Removed from list', 'success');
      loadAllData();
    };
  });

  // Gates
  document.getElementById('btn-add-gate')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Add Society Gate</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="gate-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Society</label><select class="form-control" name="society_id">${state.societies.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')}</select></div>
            <div class="form-group"><label class="form-label">Gate Name</label><input class="form-control" name="name" required placeholder="e.g. East Gate"></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-primary">Add Gate</button></div>
        </form>
      </div>
    `);
    document.getElementById('gate-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await supabase.from('gates').insert({ society_id: fd.get('society_id'), name: fd.get('name'), is_active: true });
      showToast('Gate added', 'success');
      closeModal();
      loadAllData();
    };
  });

  document.querySelectorAll('[data-toggle-gate]').forEach(inp => {
    inp.onchange = async () => {
      await supabase.from('gates').update({ is_active: inp.checked }).eq('id', inp.dataset.toggleGate);
      showToast(`Gate ${inp.checked ? 'activated' : 'deactivated'}`, 'info');
      loadAllData();
    };
  });

  // Billing
  document.getElementById('btn-add-payment')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Record Payment</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="pay-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Society</label><select class="form-control" name="society_id">${state.societies.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('')}</select></div>
            <div class="form-group"><label class="form-label">Plan</label><select class="form-control" name="plan_name"><option>Basic</option><option>Standard</option><option>Premium</option><option>Enterprise</option></select></div>
            <div class="form-group"><label class="form-label">Amount (₹)</label><input class="form-control" type="number" name="amount" value="4999" required></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-primary">Save Payment</button></div>
        </form>
      </div>
    `);
    document.getElementById('pay-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await supabase.from('payments').insert({
        society_id: fd.get('society_id'), plan_name: fd.get('plan_name'), amount: Number(fd.get('amount')), status: 'Paid'
      });
      showToast('Payment recorded', 'success');
      closeModal();
      loadAllData();
    };
  });

  document.querySelectorAll('[data-toggle-pay]').forEach(btn => {
    btn.onclick = async () => {
      const p = state.payments.find(x => x.id === btn.dataset.togglePay);
      await supabase.from('payments').update({ status: p.status === 'Paid' ? 'Pending' : 'Paid' }).eq('id', p.id);
      showToast('Invoice updated', 'success');
      loadAllData();
    };
  });

  // Notifications
  document.getElementById('btn-mark-read')?.addEventListener('click', async () => {
    await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    showToast('All notifications marked read', 'success');
    loadAllData();
  });

  document.getElementById('btn-send-broadcast')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Send Broadcast Notification</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="bc-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Target Audience</label><select class="form-control" name="target_role"><option value="all">Everyone</option><option value="incharge">Incharges</option><option value="guard">Security Guards</option><option value="resident">Residents</option></select></div>
            <div class="form-group"><label class="form-label">Title</label><input class="form-control" name="title" required placeholder="Security Advisory"></div>
            <div class="form-group"><label class="form-label">Message</label><textarea class="form-control" name="message" rows="3" required></textarea></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-primary">Send Now</button></div>
        </form>
      </div>
    `);
    document.getElementById('bc-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      await supabase.from('notifications').insert({
        target_role: fd.get('target_role'), title: fd.get('title'), message: fd.get('message'), type: 'alert'
      });
      showToast('Broadcast sent!', 'success');
      closeModal();
      loadAllData();
    };
  });

  // Settings
  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { data, error } = await supabase.from('users').update({
      full_name: fd.get('full_name'), mobile: fd.get('mobile'), email: fd.get('email')
    }).eq('id', state.user.id).select().single();
    if (error) return showToast(error.message, 'error');
    state.user = { ...state.user, ...data };
    setSession(ROLE, state.user);
    showToast('Profile updated', 'success');
    render();
  });

  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await changeGuardxPassword(state.user.id, fd.get('old_pw'), fd.get('new_pw'));
      showToast('Password changed successfully', 'success');
      e.target.reset();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('toggle-dark')?.addEventListener('change', async (e) => {
    const settings = { ...(state.user.settings || {}), dark_mode: e.target.checked };
    await supabase.from('users').update({ settings }).eq('id', state.user.id);
    state.user.settings = settings;
    setSession(ROLE, state.user);
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    clearSession(ROLE);
    state.user = null;
    render();
  });
}

if (state.user) {
  render();
  setupRealtime();
  loadAllData();
} else {
  render();
}
