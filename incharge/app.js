import {
  supabase, getSession, setSession, clearSession, applyUserTheme,
  loginUser, createGuardxUser, changeGuardxPassword,
  showToast, escapeHtml, formatTime, formatDateTime, statusBadge, avatarHtml, downloadCSV, renderLoadingSkeleton
} from '../shared/supabase-client.js';
import { buildTrendData, renderBarChart } from '../shared/charts.js';
import { icon } from '../shared/icons.js';

const ROLE = 'incharge';
const root = document.getElementById('app');

const state = {
  user: getSession(ROLE),
  loading: true,
  tab: 'dashboard',
  reportRange: 'Weekly',
  notifFilter: 'All',
  search: '',
  society: null,
  guards: [],
  residents: [],
  visitors: [],
  gates: [],
  blocked: [],
  complaints: [],
  notifications: [],
  modal: null
};

applyUserTheme(state.user);

const NAV = [
  { id: 'dashboard', label: 'Incharge Dashboard', icon: 'dashboard' },
  { id: 'visitors', label: 'View Visitors', icon: 'clipboard' },
  { id: 'live', label: 'Live Visitors', icon: 'live' },
  { id: 'reports', label: 'Reports & Analytics', icon: 'chart' },
  { id: 'guards', label: 'Manage Guards', icon: 'guard' },
  { id: 'residents', label: 'Manage Residents', icon: 'home' },
  { id: 'blocked', label: 'Block / Allow List', icon: 'ban' },
  { id: 'complaints', label: 'Resident Complaints', icon: 'message' },
  { id: 'gates', label: 'Gate Management', icon: 'gate' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'settings', label: 'Settings', icon: 'settings' }
];

async function loadData() {
  if (!state.user?.society_id) return;
  const sid = state.user.society_id;
  const [soc, usr, vis, gat, blk, cmp, ntf] = await Promise.all([
    supabase.from('societies').select('*').eq('id', sid).single(),
    supabase.from('users').select('*').eq('society_id', sid).order('created_at', { ascending: false }),
    supabase.from('visitors').select('*').eq('society_id', sid).order('entry_time', { ascending: false }).limit(200),
    supabase.from('gates').select('*').eq('society_id', sid).order('created_at', { ascending: true }),
    supabase.from('blocked_persons').select('*').eq('society_id', sid).order('created_at', { ascending: false }),
    supabase.from('complaints').select('*').eq('society_id', sid).order('created_at', { ascending: false }),
    supabase.from('notifications').select('*').or(`society_id.eq.${sid},society_id.is.null`).order('created_at', { ascending: false }).limit(60)
  ]);
  state.society = soc.data;
  const allUsers = usr.data || [];
  state.guards = allUsers.filter(u => u.role === 'guard');
  state.residents = allUsers.filter(u => u.role === 'resident');
  state.visitors = vis.data || [];
  state.gates = gat.data || [];
  state.blocked = blk.data || [];
  state.complaints = cmp.data || [];
  state.notifications = ntf.data || [];
  state.loading = false;
  render();
}

let rt = false;
function setupRealtime() {
  if (rt) return;
  rt = true;
  supabase
    .channel('guardx-incharge-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'visitors' }, () => loadData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'complaints' }, () => loadData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => loadData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gates' }, () => loadData())
    .subscribe();
}

function renderLogin() {
  root.innerHTML = `
    <div class="login-shell">
      <div class="login-card">
        <div class="login-brand">
          <div class="login-logo">${icon('users', 28)}</div>
          <h1>Society Incharge</h1>
          <p>guardx Security Manager · Login to Continue</p>
        </div>
        <form id="login-form">
          <div class="form-group">
            <label class="form-label">Mobile Number</label>
            <input class="form-control" name="identifier" placeholder="9810000001" required value="9810000001">
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-control" type="password" name="password" placeholder="Enter password" required value="123456">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Login as Incharge</button>
        </form>
        <div class="demo-box">
          <strong>Demo Society Incharge (Green Park):</strong><br>
          Mobile: <strong>9810000001</strong> · Pass: <strong>123456</strong><br>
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
      showToast('Welcome, ' + state.user.full_name, 'success');
      setupRealtime();
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };
}

function renderDashboard() {
  const inside = state.visitors.filter(v => v.status === 'Inside').length;
  const todayStr = new Date().toDateString();
  const todayExit = state.visitors.filter(v => v.status === 'Out' && v.exit_time && new Date(v.exit_time).toDateString() === todayStr).length;
  const trend = buildTrendData(state.visitors, state.reportRange);

  return `
    <div class="promo-banner">
      <div>
        <div style="font-size:12px;font-weight:700;opacity:.75;text-transform:uppercase;letter-spacing:.05em">${icon('mapPin', 13)} ${escapeHtml(state.society?.location || 'Society Operations')}</div>
        <div style="font-size:21px;font-weight:800;letter-spacing:-.02em;margin-top:2px">${escapeHtml(state.society?.name || 'Society')} Security Hub</div>
        <div style="font-size:13px;opacity:.8">${inside} visitors currently inside · ${state.gates.filter(g => g.is_active).length}/${state.gates.length} gates active</div>
      </div>
      <button class="btn btn-primary" data-nav="live">${icon('live', 16)} Live Visitors</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-icon kpi-blue">${icon('users', 22)}</div><div><div class="kpi-label">Total Visitors</div><div class="kpi-value">${state.visitors.length}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-green">${icon('live', 22)}</div><div><div class="kpi-label">Inside Now</div><div class="kpi-value">${inside}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-amber">${icon('logout', 22)}</div><div><div class="kpi-label">Today Exit</div><div class="kpi-value">${todayExit}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-purple">${icon('building', 22)}</div><div><div class="kpi-label">Total Flats</div><div class="kpi-value">${state.society?.total_flats || 0}</div></div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div><div class="card-title">Visitor Trend</div><div class="card-sub">${escapeHtml(state.society?.name || '')}</div></div>
          <div class="tabs">
            ${['Daily', 'Weekly', 'Monthly'].map(r => `<button class="tab-btn ${state.reportRange === r ? 'active' : ''}" data-range="${r}">${r}</button>`).join('')}
          </div>
        </div>
        ${renderBarChart(trend, '#059669')}
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Quick Actions</div></div>
        <div class="quick-grid">
          <button class="quick-tile" data-nav="visitors"><span class="tile-icon">${icon('clipboard', 20)}</span>Visitors</button>
          <button class="quick-tile" data-nav="guards"><span class="tile-icon">${icon('guard', 20)}</span>Guards</button>
          <button class="quick-tile" data-nav="reports"><span class="tile-icon">${icon('chart', 20)}</span>Reports</button>
          <button class="quick-tile" data-nav="gates"><span class="tile-icon">${icon('gate', 20)}</span>Gates</button>
          <button class="quick-tile" data-nav="blocked"><span class="tile-icon">${icon('ban', 20)}</span>Block List</button>
          <button class="quick-tile" data-nav="complaints"><span class="tile-icon">${icon('message', 20)}</span>Complaints (${state.complaints.filter(c => c.status !== 'Resolved').length})</button>
        </div>
      </div>
    </div>
  `;
}

function renderVisitors(liveOnly = false) {
  const q = state.search.toLowerCase();
  const list = state.visitors
    .filter(v => (!liveOnly || v.status === 'Inside'))
    .filter(v => v.visitor_name.toLowerCase().includes(q) || v.mobile.includes(q) || v.flat_number.toLowerCase().includes(q));

  if (liveOnly) {
    return `
      <div class="card">
        <div class="card-header">
          <div><div class="card-title">Live Visitors Inside</div><div class="card-sub">${escapeHtml(state.society?.name || '')}</div></div>
          <span class="badge badge-green">● ${list.length} Online</span>
        </div>
        <div class="grid-auto">
          ${list.map(v => `
            <div class="card" style="margin:0;padding:16px">
              <div class="person-cell" style="margin-bottom:12px">
                ${avatarHtml(v.visitor_name, v.photo_url, 50)}
                <div>
                  <div style="font-weight:800">${escapeHtml(v.visitor_name)}</div>
                  <div style="font-size:12.5px;color:var(--text-muted)">${escapeHtml(v.category)} · ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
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
          `).join('') || '<div class="empty-state">No live visitors right now.</div>'}
        </div>
      </div>
    `;
  }

  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search visitor, mobile, flat..." value="${escapeHtml(state.search)}">
        <button class="btn btn-outline" id="btn-export">${icon('download', 15)} Export CSV</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Visitor</th><th>Category</th><th>Flat</th><th>Entry</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${list.map(v => `
              <tr>
                <td><div class="person-cell">${avatarHtml(v.visitor_name, v.photo_url, 36)}<div><strong>${escapeHtml(v.visitor_name)}</strong><div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(v.mobile)}</div></div></div></td>
                <td>${escapeHtml(v.category)}</td>
                <td>${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</td>
                <td>${formatTime(v.entry_time)}</td>
                <td>${statusBadge(v.status)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" data-view-visitor="${v.id}">Details</button>
                  ${v.status === 'Inside' ? `<button class="btn btn-danger btn-sm" data-exit-visitor="${v.id}">Out</button>` : ''}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="empty-state">No visitors found.</td></tr>'}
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
  return `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Society Security Reports</div><div class="card-sub">${escapeHtml(state.society?.name || '')}</div></div>
        <div class="tabs">
          ${['Daily', 'Weekly', 'Monthly'].map(r => `<button class="tab-btn ${state.reportRange === r ? 'active' : ''}" data-range="${r}">${r}</button>`).join('')}
        </div>
      </div>
      ${renderBarChart(buildTrendData(state.visitors, state.reportRange), '#059669')}
      <div class="kpi-grid" style="margin-top:20px">
        <div class="kpi-card"><div class="kpi-icon kpi-blue">${icon('users', 20)}</div><div><div class="kpi-label">Total Visitors</div><div class="kpi-value">${total}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon kpi-green">${icon('home', 20)}</div><div><div class="kpi-label">In House</div><div class="kpi-value">${inHouse}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon kpi-amber">${icon('logout', 20)}</div><div><div class="kpi-label">Out</div><div class="kpi-value">${out}</div></div></div>
      </div>
      <button class="btn btn-primary" id="btn-export">${icon('download', 15)} Download Report (CSV)</button>
    </div>
  `;
}

function renderPeople(list, roleKey, label) {
  const q = state.search.toLowerCase();
  const filtered = list.filter(u => u.full_name.toLowerCase().includes(q) || u.mobile.includes(q) || (u.flat_number || '').toLowerCase().includes(q));
  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search ${label.toLowerCase()}..." value="${escapeHtml(state.search)}">
        <button class="btn btn-primary" id="btn-add-person" data-role="${roleKey}">+ Add ${label}</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Mobile</th><th>Block / Flat</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${filtered.map(u => `
              <tr>
                <td><div class="person-cell">${avatarHtml(u.full_name, u.avatar_url, 36)}<strong>${escapeHtml(u.full_name)}</strong></div></td>
                <td>${escapeHtml(u.mobile)}</td>
                <td>${escapeHtml([u.block_name, u.flat_number].filter(Boolean).join(' - ') || '—')}</td>
                <td>${statusBadge(u.is_active ? 'Active' : 'Inactive')}</td>
                <td>
                  <button class="btn btn-outline btn-sm" data-toggle-user="${u.id}">${u.is_active ? 'Disable' : 'Enable'}</button>
                  <button class="btn btn-danger btn-sm" data-del-user="${u.id}">Delete</button>
                </td>
              </tr>
            `).join('') || `<tr><td colspan="5" class="empty-state">No ${label.toLowerCase()}s found.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderBlocked() {
  return `
    <div class="card">
      <div class="toolbar">
        <div class="card-title">Blocked / Allowed Persons</div>
        <button class="btn btn-danger" id="btn-add-blocked">+ Block Person</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Mobile</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${state.blocked.map(b => `
              <tr>
                <td><strong>${escapeHtml(b.full_name)}</strong></td>
                <td>${escapeHtml(b.mobile)}</td>
                <td>${escapeHtml(b.reason)}</td>
                <td>${statusBadge(b.status)}</td>
                <td><button class="btn btn-outline btn-sm" data-toggle-block="${b.id}">${b.status === 'Blocked' ? 'Allow' : 'Block'}</button></td>
              </tr>
            `).join('') || '<tr><td colspan="5" class="empty-state">No entries.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderComplaints() {
  return `
    <div class="card">
      <div class="card-header"><div class="card-title">Resident Complaints</div></div>
      ${state.complaints.map(c => `
        <div style="padding:14px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:var(--surface-alt);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div>
            <div style="font-weight:800">${escapeHtml(c.category)} · <span style="color:var(--primary)">${escapeHtml(c.flat_label)}</span></div>
            <div style="font-size:13.5px;margin-top:4px">${escapeHtml(c.description)}</div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px">${formatDateTime(c.created_at)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            ${statusBadge(c.status)}
            ${c.status !== 'Resolved' ? `<button class="btn btn-success btn-sm" data-resolve-cmp="${c.id}">Mark Resolved</button>` : ''}
          </div>
        </div>
      `).join('') || '<div class="empty-state">No complaints submitted.</div>'}
    </div>
  `;
}

function renderGates() {
  const allActive = state.gates.length > 0 && state.gates.every(g => g.is_active);
  return `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Gate Management</div><div class="card-sub">Control society entry gates</div></div>
        <button class="btn btn-primary btn-sm" id="btn-add-gate">+ Add Gate</button>
      </div>
      <div class="grid-auto" style="margin-bottom:16px">
        ${state.gates.map(g => `
          <div class="card" style="margin:0;display:flex;align-items:center;justify-content:space-between">
            <div><div style="font-weight:700;display:flex;align-items:center;gap:8px">${icon('gate', 16)} ${escapeHtml(g.name)}</div><div style="margin-top:6px">${statusBadge(g.is_active ? 'Active' : 'Inactive')}</div></div>
            <label class="switch"><input type="checkbox" data-toggle-gate="${g.id}" ${g.is_active ? 'checked' : ''}><span class="slider"></span></label>
          </div>
        `).join('')}
      </div>
      <div style="padding:12px 16px;border-radius:12px;background:${allActive ? 'var(--accent-emerald-bg)' : 'var(--accent-amber-bg)'};font-weight:600;font-size:13px;display:flex;align-items:center;gap:8px">
        ${icon(allActive ? 'checkCircle' : 'alertCircle', 16)} ${allActive ? 'All Gates are Active and Working Fine' : 'One or more gates are currently Inactive'}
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
          <button class="btn btn-outline btn-sm" id="btn-send-alert">${icon('send', 14)} Send Alert</button>
          <button class="btn btn-primary btn-sm" id="btn-mark-read">${icon('check', 14)} Mark All Read</button>
        </div>
      </div>
      ${list.map(n => `
        <div style="padding:13px 14px;border-radius:12px;margin-bottom:8px;background:${n.is_read ? 'var(--surface-subtle)' : 'var(--primary-light)'};border:1px solid var(--border);display:flex;justify-content:space-between;gap:10px">
          <div><div style="font-weight:600;display:flex;align-items:center;gap:7px">${icon('bell', 14)} ${escapeHtml(n.title)}</div><div style="font-size:13px;color:var(--text-muted);margin-top:2px">${escapeHtml(n.message)}</div></div>
          <div style="font-size:11.5px;color:var(--text-muted)">${formatTime(n.created_at)}</div>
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
          <button class="btn btn-primary">Update Profile</button>
        </form>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">Security &amp; Preferences</div>
        <form id="pw-form" style="margin-bottom:16px">
          <div class="form-group"><label class="form-label">Current Password</label><input class="form-control" type="password" name="old_pw" required></div>
          <div class="form-group"><label class="form-label">New Password</label><input class="form-control" type="password" name="new_pw" minlength="4" required></div>
          <button class="btn btn-outline">Change Password</button>
        </form>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid var(--border)">
          <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('moon', 16)} Dark Mode</span>
          <label class="switch"><input type="checkbox" id="toggle-dark" ${dark ? 'checked' : ''}><span class="slider"></span></label>
        </div>
        <button class="btn btn-danger btn-block" id="btn-logout" style="margin-top:10px">Logout</button>
      </div>
    </div>
  `;
}

function renderBody() {
  if (state.loading) return renderLoadingSkeleton();
  switch (state.tab) {
    case 'dashboard': return renderDashboard();
    case 'visitors': return renderVisitors(false);
    case 'live': return renderVisitors(true);
    case 'reports': return renderReports();
    case 'guards': return renderPeople(state.guards, 'guard', 'Guard');
    case 'residents': return renderPeople(state.residents, 'resident', 'Resident');
    case 'blocked': return renderBlocked();
    case 'complaints': return renderComplaints();
    case 'gates': return renderGates();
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
          <div class="sidebar-badge">${icon('users', 20)}</div>
          <div>
            <div class="sidebar-title">${escapeHtml(state.society?.name || 'Society')}</div>
            <div class="sidebar-sub">Incharge · ${escapeHtml(state.user.full_name)}</div>
          </div>
        </div>
        <nav class="sidebar-nav">
          ${NAV.map(n => `
            <button class="nav-item ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}">
              <span class="nav-icon">${icon(n.icon, 17)}</span><span>${n.label}</span>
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
            <button class="icon-btn" data-nav="notifications">${icon('bell', 18)}${unread ? `<span class="badge-count">${unread}</span>` : ''}</button>
          </div>
        </header>
        <main class="content">${renderBody()}</main>
      </div>
      <nav class="mobile-nav">
        ${[
          { id: 'dashboard', icon: 'dashboard', label: 'Home' },
          { id: 'live', icon: 'live', label: 'Live' },
          { id: 'guards', icon: 'guard', label: 'Guards' },
          { id: 'gates', icon: 'gate', label: 'Gates' },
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

function bindEvents() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('backdrop');
  document.getElementById('menu-btn')?.addEventListener('click', () => { sidebar.classList.toggle('open'); backdrop.classList.toggle('show'); });
  backdrop?.addEventListener('click', () => { sidebar.classList.remove('open'); backdrop.classList.remove('show'); });
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.onclick = () => { state.tab = el.dataset.nav; state.search = ''; sidebar?.classList.remove('open'); backdrop?.classList.remove('show'); render(); };
  });
  document.querySelectorAll('[data-range]').forEach(el => { el.onclick = () => { state.reportRange = el.dataset.range; render(); }; });
  document.querySelectorAll('[data-nfilter]').forEach(el => { el.onclick = () => { state.notifFilter = el.dataset.nfilter; render(); }; });
  document.getElementById('search-box')?.addEventListener('input', (e) => {
    state.search = e.target.value; render();
    const sb = document.getElementById('search-box'); if (sb) { sb.focus(); sb.setSelectionRange(sb.value.length, sb.value.length); }
  });
  document.getElementById('close-modal')?.addEventListener('click', closeModal);
  document.getElementById('close-modal-2')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => { if (e.target.id === 'modal-overlay') closeModal(); });

  document.querySelectorAll('[data-view-visitor]').forEach(btn => {
    btn.onclick = () => {
      const v = state.visitors.find(x => x.id === btn.dataset.viewVisitor);
      openModal(`
        <div class="modal">
          <div class="modal-head"><strong>Visitor Details</strong><button class="icon-btn" id="close-modal">✕</button></div>
          <div class="modal-body" style="text-align:center">
            <div style="display:flex;justify-content:center;margin-bottom:10px">${avatarHtml(v.visitor_name, v.photo_url, 80)}</div>
            <h3>${escapeHtml(v.visitor_name)}</h3>
            <p style="margin:4px 0 12px">${statusBadge(v.status)}</p>
            <div style="text-align:left;background:var(--surface-alt);padding:14px;border-radius:12px;display:grid;gap:7px;font-size:13.5px">
              <div><strong>Mobile:</strong> ${escapeHtml(v.mobile)}</div>
              <div><strong>Category:</strong> ${escapeHtml(v.category)}</div>
              <div><strong>Flat:</strong> ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
              <div><strong>Purpose:</strong> ${escapeHtml(v.purpose || '—')}</div>
              <div><strong>Entry:</strong> ${formatDateTime(v.entry_time)}</div>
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
      loadData();
    };
  });

  document.getElementById('btn-export')?.addEventListener('click', () => {
    downloadCSV(`${(state.society?.name || 'society').toLowerCase().replace(/\s+/g, '-')}-visitors.csv`, state.visitors.map(v => ({
      Name: v.visitor_name, Mobile: v.mobile, Category: v.category, Flat: `${v.block_name}-${v.flat_number}`, Status: v.status, Entry: v.entry_time, Exit: v.exit_time || ''
    })));
  });

  document.getElementById('btn-add-person')?.addEventListener('click', (e) => {
    const rk = e.target.dataset.role;
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Add New ${rk.toUpperCase()}</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="person-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" required></div>
            <div class="form-group"><label class="form-label">Mobile Number</label><input class="form-control" name="mobile" required></div>
            <div class="grid-2">
              <div class="form-group"><label class="form-label">Block</label><input class="form-control" name="block_name" placeholder="A Block"></div>
              <div class="form-group"><label class="form-label">Flat / Gate</label><input class="form-control" name="flat_number" placeholder="101"></div>
            </div>
            <div class="form-group"><label class="form-label">Password</label><input class="form-control" name="password" value="123456" required></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-primary">Save</button></div>
        </form>
      </div>
    `);
    document.getElementById('person-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try {
        await createGuardxUser({
          society_id: state.user.society_id, role: rk,
          full_name: fd.get('full_name'), mobile: fd.get('mobile'),
          block_name: fd.get('block_name'), flat_number: fd.get('flat_number'), password: fd.get('password')
        });
        showToast('Account added!', 'success');
        closeModal();
        loadData();
      } catch (err) { showToast(err.message, 'error'); }
    };
  });

  document.querySelectorAll('[data-toggle-user]').forEach(btn => {
    btn.onclick = async () => {
      const u = [...state.guards, ...state.residents].find(x => x.id === btn.dataset.toggleUser);
      await supabase.from('users').update({ is_active: !u.is_active }).eq('id', u.id);
      showToast('Status updated', 'success'); loadData();
    };
  });
  document.querySelectorAll('[data-del-user]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Remove this account?')) return;
      await supabase.from('users').delete().eq('id', btn.dataset.delUser);
      showToast('Removed', 'success'); loadData();
    };
  });

  document.getElementById('btn-add-blocked')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Block Suspicious Person</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="blk-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" required></div>
            <div class="form-group"><label class="form-label">Mobile</label><input class="form-control" name="mobile" required></div>
            <div class="form-group"><label class="form-label">Reason</label><input class="form-control" name="reason" required></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-danger">Block Person</button></div>
        </form>
      </div>
    `);
    document.getElementById('blk-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      await supabase.from('blocked_persons').insert({
        society_id: state.user.society_id, full_name: fd.get('full_name'),
        mobile: fd.get('mobile'), reason: fd.get('reason'), status: 'Blocked', blocked_by: state.user.id
      });
      showToast('Person blocked', 'success'); closeModal(); loadData();
    };
  });

  document.querySelectorAll('[data-toggle-block]').forEach(btn => {
    btn.onclick = async () => {
      const b = state.blocked.find(x => x.id === btn.dataset.toggleBlock);
      await supabase.from('blocked_persons').update({ status: b.status === 'Blocked' ? 'Allowed' : 'Blocked' }).eq('id', b.id);
      showToast('Updated', 'success'); loadData();
    };
  });

  document.querySelectorAll('[data-resolve-cmp]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('complaints').update({ status: 'Resolved' }).eq('id', btn.dataset.resolveCmp);
      showToast('Complaint resolved', 'success'); loadData();
    };
  });

  document.getElementById('btn-add-gate')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Add Gate</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="g-form">
          <div class="modal-body"><div class="form-group"><label class="form-label">Gate Name</label><input class="form-control" name="name" required placeholder="West Gate"></div></div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-primary">Add</button></div>
        </form>
      </div>
    `);
    document.getElementById('g-form').onsubmit = async (ev) => {
      ev.preventDefault();
      await supabase.from('gates').insert({ society_id: state.user.society_id, name: new FormData(ev.target).get('name'), is_active: true });
      showToast('Gate added', 'success'); closeModal(); loadData();
    };
  });

  document.querySelectorAll('[data-toggle-gate]').forEach(inp => {
    inp.onchange = async () => {
      await supabase.from('gates').update({ is_active: inp.checked }).eq('id', inp.dataset.toggleGate);
      showToast('Gate updated', 'info'); loadData();
    };
  });

  document.getElementById('btn-mark-read')?.addEventListener('click', async () => {
    await supabase.from('notifications').update({ is_read: true }).eq('society_id', state.user.society_id);
    showToast('Marked all as read', 'success'); loadData();
  });

  document.getElementById('btn-send-alert')?.addEventListener('click', () => {
    openModal(`
      <div class="modal">
        <div class="modal-head"><strong>Send Society Alert</strong><button class="icon-btn" id="close-modal">✕</button></div>
        <form id="al-form">
          <div class="modal-body">
            <div class="form-group"><label class="form-label">Target</label><select class="form-control" name="target_role"><option value="all">All Society Members</option><option value="guard">Guards Only</option><option value="resident">Residents Only</option></select></div>
            <div class="form-group"><label class="form-label">Title</label><input class="form-control" name="title" required></div>
            <div class="form-group"><label class="form-label">Message</label><textarea class="form-control" name="message" rows="3" required></textarea></div>
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-outline" id="close-modal-2">Cancel</button><button class="btn btn-primary">Send Alert</button></div>
        </form>
      </div>
    `);
    document.getElementById('al-form').onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      await supabase.from('notifications').insert({
        society_id: state.user.society_id, target_role: fd.get('target_role'),
        title: fd.get('title'), message: fd.get('message'), type: 'alert'
      });
      showToast('Alert sent!', 'success'); closeModal(); loadData();
    };
  });

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { data, error } = await supabase.from('users').update({ full_name: fd.get('full_name'), mobile: fd.get('mobile') }).eq('id', state.user.id).select().single();
    if (error) return showToast(error.message, 'error');
    state.user = { ...state.user, ...data }; setSession(ROLE, state.user); showToast('Profile updated', 'success'); render();
  });

  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await changeGuardxPassword(state.user.id, fd.get('old_pw'), fd.get('new_pw')); showToast('Password changed', 'success'); e.target.reset(); }
    catch (err) { showToast(err.message, 'error'); }
  });

  document.getElementById('toggle-dark')?.addEventListener('change', async (e) => {
    const settings = { ...(state.user.settings || {}), dark_mode: e.target.checked };
    await supabase.from('users').update({ settings }).eq('id', state.user.id);
    state.user.settings = settings; setSession(ROLE, state.user);
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => { clearSession(ROLE); state.user = null; render(); });
}

if (state.user) { render(); setupRealtime(); loadData(); } else { render(); }
