import {
  supabase, getSession, setSession, clearSession, applyUserTheme,
  loginUser, changeGuardxPassword,
  showToast, escapeHtml, formatTime, formatDateTime, statusBadge, avatarHtml, downloadCSV, renderQrSvg, playAlertBeep, renderLoadingSkeleton
} from '../shared/supabase-client.js';
import { buildTrendData, renderBarChart } from '../shared/charts.js';
import { icon } from '../shared/icons.js';

const ROLE = 'guard';
const root = document.getElementById('app');

const state = {
  user: getSession(ROLE),
  loading: true,
  tab: 'dashboard',
  reportRange: 'Weekly',
  search: '',
  capturedPhoto: null,
  cameraStream: null,
  qrResult: null,
  visitors: [],
  residents: [],
  gates: [],
  blocked: [],
  modal: null
};

applyUserTheme(state.user);

const NAV = [
  { id: 'dashboard', label: 'Guard Dashboard', icon: 'dashboard' },
  { id: 'new_entry', label: 'New Visitor Entry', icon: 'plus' },
  { id: 'live', label: 'Live Visitors', icon: 'live' },
  { id: 'history', label: 'Visitor History', icon: 'clipboard' },
  { id: 'qr', label: 'Scan QR Pass', icon: 'qr' },
  { id: 'reports', label: 'Reports', icon: 'chart' },
  { id: 'blocked', label: 'Block / Allow', icon: 'ban' },
  { id: 'settings', label: 'Settings', icon: 'settings' }
];

function stopCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach(t => t.stop());
    state.cameraStream = null;
  }
}

async function loadData() {
  if (!state.user?.society_id) return;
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
  state.loading = false;
  render();
}

let rt = false;
function setupRealtime() {
  if (rt) return;
  rt = true;
  supabase
    .channel('guardx-guard-live')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'visitors' }, (payload) => {
      if (payload.new.society_id === state.user?.society_id) {
        if (payload.new.status === 'Inside' && payload.old.status === 'Pending') {
          playAlertBeep();
          showToast(`Resident APPROVED ${payload.new.visitor_name} (${payload.new.block_name}-${payload.new.flat_number})`, 'success');
        } else if (payload.new.status === 'Rejected') {
          playAlertBeep();
          showToast(`Resident REJECTED ${payload.new.visitor_name}`, 'error');
        }
        loadData();
      }
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'visitors' }, () => loadData())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_persons' }, () => loadData())
    .subscribe();
}

function renderLogin() {
  root.innerHTML = `
    <div class="login-shell">
      <div class="login-card">
        <div class="login-brand">
          <div class="login-logo">${icon('guard', 28)}</div>
          <h1>Security Guard</h1>
          <p>guardx Gate Staff App · Login to Continue</p>
        </div>
        <form id="login-form">
          <div class="form-group">
            <label class="form-label">Mobile Number</label>
            <input class="form-control" name="identifier" placeholder="9820000001" required value="9820000001">
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-control" type="password" name="password" placeholder="Enter password" required value="123456">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Login as Guard</button>
        </form>
        <div class="demo-box">
          <strong>Demo Guard (Green Park - Main Gate):</strong><br>
          Mobile: <strong>9820000001</strong> · Pass: <strong>123456</strong><br>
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
      showToast('Duty started: ' + state.user.full_name, 'success');
      setupRealtime();
      await loadData();
    } catch (err) { showToast(err.message, 'error'); }
  };
}

function renderDashboard() {
  const todayStr = new Date().toDateString();
  const todayVisitors = state.visitors.filter(v => new Date(v.entry_time).toDateString() === todayStr).length;
  const inside = state.visitors.filter(v => v.status === 'Inside').length;
  const todayExit = state.visitors.filter(v => v.status === 'Out' && v.exit_time && new Date(v.exit_time).toDateString() === todayStr).length;
  const pending = state.visitors.filter(v => v.status === 'Pending');

  return `
    <div class="promo-banner">
      <div>
        <div style="font-size:12px;font-weight:700;opacity:.75;text-transform:uppercase;letter-spacing:.05em">${icon('mapPin', 13)} ${escapeHtml(state.user.society_name || 'Main Gate')} · On Duty</div>
        <div style="font-size:21px;font-weight:800;letter-spacing:-.02em;margin-top:2px">Hello, ${escapeHtml(state.user.full_name)}</div>
        <div style="font-size:13px;opacity:.8">${inside} visitors inside right now · ${pending.length} pending approval</div>
      </div>
      <button class="btn btn-primary" data-nav="new_entry">${icon('plus', 16)} New Visitor Entry</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card"><div class="kpi-icon kpi-blue">${icon('users', 22)}</div><div><div class="kpi-label">Today Visitors</div><div class="kpi-value">${todayVisitors}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-green">${icon('live', 22)}</div><div><div class="kpi-label">Inside Now</div><div class="kpi-value">${inside}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-amber">${icon('logout', 22)}</div><div><div class="kpi-label">Today Exit</div><div class="kpi-value">${todayExit}</div></div></div>
      <div class="kpi-card"><div class="kpi-icon kpi-purple">${icon('clock', 22)}</div><div><div class="kpi-label">Pending Approval</div><div class="kpi-value">${pending.length}</div></div></div>
    </div>

    <div class="card">
      <div class="card-header"><div class="card-title">Quick Actions</div></div>
      <div class="quick-grid">
        <button class="quick-tile" data-nav="new_entry"><span class="tile-icon">${icon('plus', 20)}</span>New Entry</button>
        <button class="quick-tile" data-nav="history"><span class="tile-icon">${icon('clipboard', 20)}</span>Visitor History</button>
        <button class="quick-tile" data-nav="qr"><span class="tile-icon">${icon('qr', 20)}</span>Scan QR</button>
        <button class="quick-tile" data-nav="reports"><span class="tile-icon">${icon('chart', 20)}</span>Reports</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Pending Resident Approvals</div><div class="card-sub">Waiting at gate for confirmation</div></div>
      </div>
      ${pending.map(v => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border);gap:10px;flex-wrap:wrap">
          <div class="person-cell">
            ${avatarHtml(v.visitor_name, v.photo_url, 44)}
            <div>
              <strong>${escapeHtml(v.visitor_name)}</strong> (${escapeHtml(v.category)})
              <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)} · ${formatTime(v.entry_time)}</div>
            </div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-success btn-sm" data-approve-v="${v.id}">${icon('check', 14)} Allow In</button>
            <button class="btn btn-danger btn-sm" data-reject-v="${v.id}">${icon('x', 14)} Reject</button>
          </div>
        </div>
      `).join('') || '<div class="empty-state">No visitors waiting for approval.</div>'}
    </div>
  `;
}

function renderNewEntry() {
  return `
    <div class="card" style="max-width:680px;margin:0 auto">
      <div class="card-header">
        <div><div class="card-title">New Visitor Entry</div><div class="card-sub">Capture photo, verify flat, and notify resident instantly</div></div>
      </div>
      <form id="visitor-entry-form">
        <div class="camera-box" style="margin-bottom:16px">
          ${state.capturedPhoto
            ? `<img src="${state.capturedPhoto}" class="camera-preview" alt="Captured"><div class="badge badge-green" style="margin-bottom:8px">Photo Captured</div>`
            : `<video id="cam-video" autoplay playsinline style="display:none;width:220px;height:165px;border-radius:12px;object-fit:cover;margin:0 auto 10px"></video>
               <div id="cam-placeholder" class="empty-state-icon">${icon('camera', 22)}</div>`
          }
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button type="button" class="btn btn-outline btn-sm" id="btn-start-cam">${icon('camera', 14)} Open Camera</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-snap-cam" style="display:none">Capture Photo</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer">
              ${icon('upload', 14)} Upload Photo
              <input type="file" id="photo-file" accept="image/*" style="display:none">
            </label>
            ${state.capturedPhoto ? `<button type="button" class="btn btn-danger btn-sm" id="btn-clear-photo">Clear</button>` : ''}
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group"><label class="form-label">Visitor Full Name *</label><input class="form-control" name="visitor_name" required placeholder="e.g. Rahul Kumar"></div>
          <div class="form-group"><label class="form-label">Mobile Number *</label><input class="form-control" name="mobile" id="entry-mobile" required placeholder="9876543210"></div>
        </div>

        <div id="block-warning" style="display:none;background:var(--accent-red-bg);color:#b91c1c;padding:12px;border-radius:10px;font-weight:700;font-size:13px;margin-bottom:14px"></div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Category</label>
            <select class="form-control" name="category" id="entry-category">
              <option>Delivery Boy</option><option>Guest</option><option>Worker</option><option>Maid</option><option>Cab</option><option>Staff</option><option>Other</option>
            </select>
          </div>
          <div class="form-group" id="delivery-wrap">
            <label class="form-label">Delivery Company</label>
            <select class="form-control" name="delivery_company">
              <option value="">— Select —</option><option>Amazon</option><option>Flipkart</option><option>Zomato</option><option>Swiggy</option><option>Blinkit</option><option>BlueDart</option>
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Select Resident / Flat *</label>
            <select class="form-control" name="resident_id" required>
              ${state.residents.map(r => `<option value="${r.id}">${escapeHtml(r.block_name)} - ${escapeHtml(r.flat_number)} (${escapeHtml(r.full_name)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Entry Gate</label>
            <select class="form-control" name="gate_id">
              ${state.gates.map(g => `<option value="${g.id}">${escapeHtml(g.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-group"><label class="form-label">Purpose of Visit</label><input class="form-control" name="purpose" placeholder="e.g. Parcel Delivery, Family Visit, Plumbing"></div>

        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="submit" name="mode" value="Pending" class="btn btn-primary" style="flex:1">${icon('bell', 15)} Request Resident Approval</button>
          <button type="submit" name="mode" value="Inside" class="btn btn-success" style="flex:1">${icon('check', 15)} Direct Entry (Inside)</button>
        </div>
      </form>
    </div>
  `;
}

function renderLive() {
  const inside = state.visitors.filter(v => v.status === 'Inside');
  return `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Live Visitors Inside</div><div class="card-sub">Total Inside: ${inside.length}</div></div>
        <span class="badge badge-green">● ${inside.length} Online</span>
      </div>
      <div class="grid-auto">
        ${inside.map(v => `
          <div class="card" style="margin:0;padding:16px">
            <div class="person-cell" style="margin-bottom:10px">
              ${avatarHtml(v.visitor_name, v.photo_url, 48)}
              <div>
                <div style="font-weight:800">${escapeHtml(v.visitor_name)}</div>
                <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)} · ${formatTime(v.entry_time)}</div>
              </div>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px">
              <button class="btn btn-outline btn-sm" style="flex:1" data-view-v="${v.id}">QR &amp; Details</button>
              <button class="btn btn-danger btn-sm" data-exit-v="${v.id}">Mark Exit</button>
            </div>
          </div>
        `).join('') || '<div class="empty-state">No visitors currently inside.</div>'}
      </div>
    </div>
  `;
}

function renderHistory() {
  const q = state.search.toLowerCase();
  const list = state.visitors.filter(v => v.visitor_name.toLowerCase().includes(q) || v.mobile.includes(q) || v.flat_number.toLowerCase().includes(q));
  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search visitor, flat, mobile..." value="${escapeHtml(state.search)}">
        <button class="btn btn-primary btn-sm" data-nav="new_entry">+ New Entry</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Visitor</th><th>Flat</th><th>Category</th><th>Time</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${list.map(v => `
              <tr>
                <td><div class="person-cell">${avatarHtml(v.visitor_name, v.photo_url, 36)}<div><strong>${escapeHtml(v.visitor_name)}</strong><div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(v.mobile)}</div></div></div></td>
                <td>${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</td>
                <td>${escapeHtml(v.category)}</td>
                <td>${formatTime(v.entry_time)}</td>
                <td>${statusBadge(v.status)}</td>
                <td>
                  <button class="btn btn-outline btn-sm" data-view-v="${v.id}">View</button>
                  ${v.status === 'Inside' ? `<button class="btn btn-danger btn-sm" data-exit-v="${v.id}">Out</button>` : ''}
                </td>
              </tr>
            `).join('') || '<tr><td colspan="6" class="empty-state">No records.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderQrScan() {
  const sample = state.visitors.slice(0, 4);
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-title" style="margin-bottom:10px">Scan / Verify Visitor QR Pass</div>
        <p style="font-size:13px;color:var(--text-muted);margin-bottom:14px">Enter or scan a visitor QR pass code (e.g. <code>GX-...</code>) for instant gate verification and one-tap Entry/Exit.</p>
        <form id="qr-lookup-form" style="display:flex;gap:8px;margin-bottom:16px">
          <input class="form-control" name="qr_code" id="qr-input" placeholder="Enter GX-XXXXXXXX" required>
          <button class="btn btn-primary">Verify</button>
        </form>
        ${state.qrResult ? `
          <div class="qr-card">
            <div style="display:flex;justify-content:center;margin-bottom:10px">${avatarHtml(state.qrResult.visitor_name, state.qrResult.photo_url, 64)}</div>
            <h3 style="font-weight:800">${escapeHtml(state.qrResult.visitor_name)}</h3>
            <p style="font-size:13px;color:var(--text-muted)">${escapeHtml(state.qrResult.block_name)} - ${escapeHtml(state.qrResult.flat_number)} · ${statusBadge(state.qrResult.status)}</p>
            <div class="qr-code-text">${escapeHtml(state.qrResult.qr_code)}</div>
            <div style="display:flex;justify-content:center;gap:10px;margin-top:12px">
              ${state.qrResult.status !== 'Inside' ? `<button class="btn btn-success btn-sm" data-approve-v="${state.qrResult.id}">Mark Inside</button>` : ''}
              ${state.qrResult.status === 'Inside' ? `<button class="btn btn-danger btn-sm" data-exit-v="${state.qrResult.id}">Mark Exit</button>` : ''}
            </div>
          </div>
        ` : `<div class="qr-card"><div class="empty-state-icon">${icon('qr', 26)}</div><div style="font-weight:700;margin-top:6px">Ready to Scan Visitor QR Code</div></div>`}
      </div>

      <div class="card">
        <div class="card-title" style="margin-bottom:12px">Recent Active Passes (Quick Test)</div>
        ${sample.map(v => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px">
            <div>
              <strong>${escapeHtml(v.visitor_name)}</strong> · ${statusBadge(v.status)}
              <div style="font-size:12px;color:var(--text-muted)"><code>${escapeHtml(v.qr_code || '')}</code></div>
            </div>
            <button class="btn btn-outline btn-sm" data-quick-qr="${escapeHtml(v.qr_code || '')}">Scan</button>
          </div>
        `).join('')}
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
        <div class="card-title">Gate Shift Reports</div>
        <div class="tabs">${['Daily', 'Weekly', 'Monthly'].map(r => `<button class="tab-btn ${state.reportRange === r ? 'active' : ''}" data-range="${r}">${r}</button>`).join('')}</div>
      </div>
      ${renderBarChart(buildTrendData(state.visitors, state.reportRange), '#059669')}
      <div class="kpi-grid" style="margin-top:18px">
        <div class="kpi-card"><div class="kpi-icon kpi-blue">${icon('users', 20)}</div><div><div class="kpi-label">Total Visitors</div><div class="kpi-value">${total}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon kpi-green">${icon('live', 20)}</div><div><div class="kpi-label">In House</div><div class="kpi-value">${inHouse}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon kpi-amber">${icon('logout', 20)}</div><div><div class="kpi-label">Exited</div><div class="kpi-value">${out}</div></div></div>
      </div>
      <button class="btn btn-primary" id="btn-export">${icon('download', 15)} Download Shift CSV</button>
    </div>
  `;
}

function renderBlocked() {
  return `
    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Block / Allow List</div><div class="card-sub">Blocked persons are automatically flagged during entry</div></div>
      </div>
      ${state.blocked.map(b => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:8px;background:var(--surface-alt)">
          <div>
            <strong>${escapeHtml(b.full_name)}</strong> · <span style="font-size:12.5px;color:var(--text-muted)">${escapeHtml(b.mobile)}</span>
            <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(b.reason)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            ${statusBadge(b.status)}
            <button class="btn btn-outline btn-sm" data-toggle-block="${b.id}">${b.status === 'Blocked' ? 'Allow' : 'Block'}</button>
          </div>
        </div>
      `).join('') || '<div class="empty-state">No blocked persons.</div>'}
    </div>
  `;
}

function renderSettings() {
  const dark = !!state.user?.settings?.dark_mode;
  return `
    <div class="card" style="max-width:540px">
      <div class="card-title" style="margin-bottom:14px">Guard Profile &amp; Settings</div>
      <p style="margin-bottom:14px;font-size:13.5px"><strong>${escapeHtml(state.user.full_name)}</strong> · ${escapeHtml(state.user.mobile)} (${escapeHtml(state.user.society_name || '')})</p>
      <form id="pw-form" style="margin-bottom:16px">
        <div class="form-group"><label class="form-label">Current Password</label><input class="form-control" type="password" name="old_pw" required></div>
        <div class="form-group"><label class="form-label">New Password</label><input class="form-control" type="password" name="new_pw" minlength="4" required></div>
        <button class="btn btn-outline">Change Password</button>
      </form>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid var(--border)">
        <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('moon', 16)} Dark Mode</span>
        <label class="switch"><input type="checkbox" id="toggle-dark" ${dark ? 'checked' : ''}><span class="slider"></span></label>
      </div>
      <button class="btn btn-danger btn-block" id="btn-logout" style="margin-top:12px">Logout</button>
    </div>
  `;
}

function renderBody() {
  if (state.loading) return renderLoadingSkeleton();
  switch (state.tab) {
    case 'dashboard': return renderDashboard();
    case 'new_entry': return renderNewEntry();
    case 'live': return renderLive();
    case 'history': return renderHistory();
    case 'qr': return renderQrScan();
    case 'reports': return renderReports();
    case 'blocked': return renderBlocked();
    case 'settings': return renderSettings();
    default: return renderDashboard();
  }
}

function render() {
  if (!state.user) return renderLogin();
  const activeNav = NAV.find(n => n.id === state.tab) || NAV[0];
  root.innerHTML = `
    <div class="app-shell">
      <div class="sidebar-backdrop" id="backdrop"></div>
      <aside class="sidebar" id="sidebar">
        <div class="sidebar-header">
          <div class="sidebar-badge">${icon('guard', 20)}</div>
          <div><div class="sidebar-title">Security Guard</div><div class="sidebar-sub">${escapeHtml(state.user.full_name)}</div></div>
        </div>
        <nav class="sidebar-nav">
          ${NAV.map(n => `<button class="nav-item ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}"><span class="nav-icon">${icon(n.icon, 17)}</span><span>${n.label}</span></button>`).join('')}
        </nav>
        <div class="sidebar-footer"><a href="../" class="btn btn-outline btn-sm btn-block">${icon('switchPortal', 15)} Switch Portal</a></div>
      </aside>
      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left"><button class="menu-btn" id="menu-btn">${icon('menu', 19)}</button><div class="topbar-title">${icon(activeNav.icon, 19)} ${activeNav.label}</div></div>
          <div class="topbar-right"><span class="live-dot">On Duty</span></div>
        </header>
        <main class="content">${renderBody()}</main>
      </div>
      <nav class="mobile-nav">
        ${[
          { id: 'dashboard', icon: 'dashboard', label: 'Home' },
          { id: 'new_entry', icon: 'plus', label: 'Entry' },
          { id: 'live', icon: 'live', label: 'Inside' },
          { id: 'qr', icon: 'qr', label: 'QR' },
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
    el.onclick = () => { stopCamera(); state.tab = el.dataset.nav; state.search = ''; sidebar?.classList.remove('open'); backdrop?.classList.remove('show'); render(); };
  });
  document.querySelectorAll('[data-range]').forEach(el => { el.onclick = () => { state.reportRange = el.dataset.range; render(); }; });
  document.getElementById('search-box')?.addEventListener('input', (e) => {
    state.search = e.target.value; render();
    const sb = document.getElementById('search-box'); if (sb) { sb.focus(); sb.setSelectionRange(sb.value.length, sb.value.length); }
  });
  document.getElementById('close-modal')?.addEventListener('click', closeModal);
  document.getElementById('close-modal-2')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => { if (e.target.id === 'modal-overlay') closeModal(); });

  // Camera capture
  document.getElementById('btn-start-cam')?.addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      state.cameraStream = stream;
      const vid = document.getElementById('cam-video');
      vid.srcObject = stream;
      vid.style.display = 'block';
      document.getElementById('cam-placeholder')?.setAttribute('style', 'display:none');
      document.getElementById('btn-snap-cam').style.display = 'inline-flex';
    } catch {
      showToast('Camera unavailable. Use Upload Photo instead.', 'info');
    }
  });

  document.getElementById('btn-snap-cam')?.addEventListener('click', () => {
    const vid = document.getElementById('cam-video');
    const canvas = document.createElement('canvas');
    canvas.width = 240; canvas.height = 240;
    canvas.getContext('2d').drawImage(vid, 0, 0, 240, 240);
    state.capturedPhoto = canvas.toDataURL('image/jpeg', 0.72);
    stopCamera();
    render();
  });

  document.getElementById('photo-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { state.capturedPhoto = reader.result; render(); };
    reader.readAsDataURL(file);
  });

  document.getElementById('btn-clear-photo')?.addEventListener('click', () => { state.capturedPhoto = null; render(); });

  // Real-time block-list check on mobile input
  document.getElementById('entry-mobile')?.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    const match = state.blocked.find(b => b.status === 'Blocked' && b.mobile === val);
    const warn = document.getElementById('block-warning');
    if (match && warn) {
      warn.style.display = 'block';
      warn.textContent = `🚫 BLOCKED PERSON ALERT: ${match.full_name} is blocked (${match.reason}). Entry not allowed!`;
    } else if (warn) {
      warn.style.display = 'none';
    }
  });

  // Submit new visitor entry
  document.getElementById('visitor-entry-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const mobile = String(fd.get('mobile') || '').trim();
    const blockedMatch = state.blocked.find(b => b.status === 'Blocked' && b.mobile === mobile);
    if (blockedMatch) {
      showToast(`Entry blocked! ${blockedMatch.full_name} is on the Block List.`, 'error');
      return;
    }
    const mode = e.submitter?.value || 'Pending';
    const resident = state.residents.find(r => r.id === fd.get('resident_id'));
    const payload = {
      society_id: state.user.society_id,
      gate_id: fd.get('gate_id') || null,
      guard_id: state.user.id,
      resident_id: resident?.id || null,
      visitor_name: String(fd.get('visitor_name')).trim(),
      mobile,
      category: fd.get('category'),
      delivery_company: fd.get('delivery_company') || null,
      block_name: resident?.block_name || 'A Block',
      flat_number: resident?.flat_number || '101',
      purpose: fd.get('purpose') || '',
      photo_url: state.capturedPhoto,
      status: mode
    };
    const { data, error } = await supabase.from('visitors').insert(payload).select().single();
    if (error) return showToast(error.message, 'error');

    // Send live notification to the Resident
    await supabase.from('notifications').insert({
      society_id: state.user.society_id,
      target_role: 'resident',
      target_user_id: resident?.id || null,
      title: `New Visitor at ${payload.block_name}`,
      message: `${payload.visitor_name} (${payload.category}) at gate for ${payload.block_name} - ${payload.flat_number}.`,
      type: payload.category === 'Delivery Boy' ? 'delivery' : 'visitor'
    });

    state.capturedPhoto = null;
    showToast(`Visitor logged (${mode}) · QR: ${data.qr_code}`, 'success');
    state.tab = mode === 'Inside' ? 'live' : 'dashboard';
    loadData();
  });

  // Approve / Reject / Exit / View
  document.querySelectorAll('[data-approve-v]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('visitors').update({ status: 'Inside' }).eq('id', btn.dataset.approveV);
      showToast('Visitor approved & inside', 'success'); state.qrResult = null; loadData();
    };
  });
  document.querySelectorAll('[data-reject-v]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('visitors').update({ status: 'Rejected' }).eq('id', btn.dataset.rejectV);
      showToast('Visitor rejected', 'info'); loadData();
    };
  });
  document.querySelectorAll('[data-exit-v]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('visitors').update({ status: 'Out', exit_time: new Date().toISOString() }).eq('id', btn.dataset.exitV);
      showToast('Visitor exited', 'success'); state.qrResult = null; loadData();
    };
  });
  document.querySelectorAll('[data-view-v]').forEach(btn => {
    btn.onclick = () => {
      const v = state.visitors.find(x => x.id === btn.dataset.viewV);
      openModal(`
        <div class="modal">
          <div class="modal-head"><strong>Visitor Gate Pass</strong><button class="icon-btn" id="close-modal">✕</button></div>
          <div class="modal-body" style="text-align:center">
            <div style="display:flex;justify-content:center;margin-bottom:8px">${avatarHtml(v.visitor_name, v.photo_url, 72)}</div>
            <h3>${escapeHtml(v.visitor_name)}</h3>
            <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px">${escapeHtml(v.category)} · ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)} · ${statusBadge(v.status)}</p>
            ${renderQrSvg(v.qr_code || v.id)}
            <div class="qr-code-text">${escapeHtml(v.qr_code || '')}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">Entry: ${formatDateTime(v.entry_time)}</div>
          </div>
          <div class="modal-foot"><button class="btn btn-primary" id="close-modal-2">Done</button></div>
        </div>
      `);
    };
  });

  // QR lookup
  document.getElementById('qr-lookup-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = String(new FormData(e.target).get('qr_code')).trim().toUpperCase();
    const found = state.visitors.find(v => (v.qr_code || '').toUpperCase() === code);
    if (!found) return showToast('No visitor pass found for ' + code, 'error');
    state.qrResult = found;
    render();
  });
  document.querySelectorAll('[data-quick-qr]').forEach(btn => {
    btn.onclick = () => {
      state.qrResult = state.visitors.find(v => v.qr_code === btn.dataset.quickQr) || null;
      render();
    };
  });

  document.getElementById('btn-export')?.addEventListener('click', () => {
    downloadCSV('guard-shift-report.csv', state.visitors.map(v => ({
      Visitor: v.visitor_name, Mobile: v.mobile, Category: v.category, Flat: `${v.block_name}-${v.flat_number}`, Status: v.status, Entry: v.entry_time, Exit: v.exit_time || ''
    })));
  });

  document.querySelectorAll('[data-toggle-block]').forEach(btn => {
    btn.onclick = async () => {
      const b = state.blocked.find(x => x.id === btn.dataset.toggleBlock);
      await supabase.from('blocked_persons').update({ status: b.status === 'Blocked' ? 'Allowed' : 'Blocked' }).eq('id', b.id);
      showToast('Updated', 'success'); loadData();
    };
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
  document.getElementById('btn-logout')?.addEventListener('click', () => { stopCamera(); clearSession(ROLE); state.user = null; render(); });
}

if (state.user) { render(); setupRealtime(); loadData(); } else { render(); }
