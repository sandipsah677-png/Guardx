import {
  supabase, getSession, setSession, clearSession, applyUserTheme,
  loginUser, changeGuardxPassword,
  showToast, escapeHtml, formatTime, formatDateTime, statusBadge, avatarHtml, playAlertBeep, renderLoadingSkeleton
} from '../shared/supabase-client.js';
import { icon } from '../shared/icons.js';

const ROLE = 'resident';
const root = document.getElementById('app');

const state = {
  user: getSession(ROLE),
  loading: true,
  tab: 'dashboard',
  search: '',
  visitors: [],
  complaints: [],
  notifications: [],
  liveAlert: null,
  complaintPhoto: null,
  modal: null
};

applyUserTheme(state.user);

const NAV = [
  { id: 'dashboard', label: 'Resident Home', icon: 'home' },
  { id: 'visitors', label: 'Visitor History', icon: 'clipboard' },
  { id: 'deliveries', label: 'Delivery History', icon: 'package' },
  { id: 'complaint', label: 'Raise Complaint', icon: 'message' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'profile', label: 'Profile Settings', icon: 'user' },
  { id: 'settings', label: 'App Settings', icon: 'settings' }
];

async function loadData(showPendingAlert = false) {
  if (!state.user) return;
  const [vis, cmp, ntf] = await Promise.all([
    supabase.from('visitors').select('*').eq('resident_id', state.user.id).order('entry_time', { ascending: false }).limit(100),
    supabase.from('complaints').select('*').eq('resident_id', state.user.id).order('created_at', { ascending: false }),
    supabase.from('notifications').select('*')
      .or(`target_user_id.eq.${state.user.id},and(society_id.eq.${state.user.society_id},target_role.in.(all,resident),target_user_id.is.null)`)
      .order('created_at', { ascending: false }).limit(50)
  ]);
  state.visitors = vis.data || [];
  state.complaints = cmp.data || [];
  state.notifications = ntf.data || [];
  state.loading = false;

  if (showPendingAlert) {
    const pending = state.visitors.find(v => v.status === 'Pending');
    if (pending) state.liveAlert = pending;
  }
  render();
}

let rt = false;
function setupRealtime() {
  if (rt) return;
  rt = true;
  supabase
    .channel('guardx-resident-live')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'visitors' }, (payload) => {
      const v = payload.new;
      if (v.resident_id === state.user?.id) {
        if (state.user?.settings?.sound_alert !== false) playAlertBeep();
        state.liveAlert = v;
        showToast(`New Visitor Alert: ${v.visitor_name} (${v.category})`, 'info');
        loadData(false);
      }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'visitors' }, (payload) => {
      if (payload.new.resident_id === state.user?.id) loadData(false);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, () => loadData(false))
    .subscribe();
}

function renderLogin() {
  root.innerHTML = `
    <div class="login-shell">
      <div class="login-card">
        <div class="login-brand">
          <div class="login-logo">${icon('home', 28)}</div>
          <h1>Society Resident</h1>
          <p>Know Who Came · View Details · Stay Secure</p>
        </div>
        <form id="login-form">
          <div class="form-group">
            <label class="form-label">Mobile Number</label>
            <input class="form-control" name="identifier" placeholder="9876543210" required value="9876543210">
          </div>
          <div class="form-group">
            <label class="form-label">Password</label>
            <input class="form-control" type="password" name="password" placeholder="Enter password" required value="123456">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Login</button>
        </form>
        <div class="demo-box">
          <strong>Demo Resident (Sandeep Sah · A Block - 101):</strong><br>
          Mobile: <strong>9876543210</strong> · Pass: <strong>123456</strong><br>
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
      showToast('Welcome home, ' + state.user.full_name, 'success');
      setupRealtime();
      await loadData(true);
    } catch (err) { showToast(err.message, 'error'); }
  };
}

function renderDashboard() {
  const liveCount = state.visitors.filter(v => v.status === 'Inside').length;
  const pending = state.visitors.filter(v => v.status === 'Pending');
  const deliveries = state.visitors.filter(v => v.category === 'Delivery Boy' || v.delivery_company);
  const flatLabel = `${state.user.block_name || 'A Block'} - ${state.user.flat_number || '101'}`;

  return `
    <div class="flat-banner">
      <div>
        <div style="font-size:12px;opacity:.78;font-weight:700;text-transform:uppercase;letter-spacing:.05em">${icon('mapPin', 13)} MY FLAT · ${escapeHtml(state.user.society_name || 'GUARDX Society')}</div>
        <div style="font-size:23px;font-weight:800;letter-spacing:-.025em;margin-top:2px">${escapeHtml(flatLabel)}</div>
        <div style="font-size:13px;opacity:.82">${escapeHtml(state.user.full_name)}</div>
      </div>
      ${pending.length ? `<button class="btn btn-danger" id="btn-open-pending">${icon('bell', 16)} ${pending.length} Pending Visitor Alert!</button>` : `<span class="badge badge-green">${icon('check', 13)} Gate Protected</span>`}
    </div>

    <div class="quick-grid" style="margin-bottom:20px">
      <button class="quick-tile" data-nav="visitors"><span class="tile-icon">${icon('live', 20)}</span>Live Visitors (${liveCount})</button>
      <button class="quick-tile" data-nav="visitors"><span class="tile-icon">${icon('clock', 20)}</span>History (${state.visitors.length})</button>
      <button class="quick-tile" data-nav="deliveries"><span class="tile-icon">${icon('package', 20)}</span>Deliveries (${deliveries.length})</button>
      <button class="quick-tile" data-nav="complaint"><span class="tile-icon">${icon('message', 20)}</span>Raise Complaint</button>
    </div>

    <div class="card">
      <div class="card-header">
        <div><div class="card-title">Quick View — Recent Visitors</div><div class="card-sub">Tap any visitor for full photo &amp; gate details</div></div>
        <button class="btn btn-outline btn-sm" data-nav="visitors">All Visitors →</button>
      </div>
      ${state.visitors.slice(0, 5).map(v => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:11px 0;border-bottom:1px solid var(--border);gap:10px;flex-wrap:wrap">
          <div class="person-cell">
            ${avatarHtml(v.visitor_name, v.photo_url, 44)}
            <div>
              <strong>${escapeHtml(v.visitor_name)}</strong>
              <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(v.category)}${v.delivery_company ? ` (${escapeHtml(v.delivery_company)})` : ''} · ${formatTime(v.entry_time)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            ${statusBadge(v.status)}
            ${v.status === 'Pending' ? `<button class="btn btn-success btn-sm" data-approve-v="${v.id}">Approve</button><button class="btn btn-danger btn-sm" data-reject-v="${v.id}">Reject</button>` : ''}
            <button class="btn btn-outline btn-sm" data-view-v="${v.id}">Details</button>
          </div>
        </div>
      `).join('') || '<div class="empty-state">No visitors recorded for your flat yet.</div>'}
    </div>
  `;
}

function renderVisitors() {
  const q = state.search.toLowerCase();
  const list = state.visitors.filter(v => v.visitor_name.toLowerCase().includes(q) || v.category.toLowerCase().includes(q) || v.mobile.includes(q));
  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search visitor history..." value="${escapeHtml(state.search)}">
      </div>
      ${list.map(v => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:8px;background:var(--surface-alt);gap:10px;flex-wrap:wrap">
          <div class="person-cell">
            ${avatarHtml(v.visitor_name, v.photo_url, 44)}
            <div>
              <strong>${escapeHtml(v.visitor_name)}</strong>
              <div style="font-size:12px;color:var(--text-muted)">${escapeHtml(v.category)} · ${formatDateTime(v.entry_time)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            ${statusBadge(v.status)}
            <button class="btn btn-outline btn-sm" data-view-v="${v.id}">View Details</button>
          </div>
        </div>
      `).join('') || '<div class="empty-state">No visitor history found.</div>'}
    </div>
  `;
}

function renderDeliveries() {
  const q = state.search.toLowerCase();
  const list = state.visitors
    .filter(v => v.category === 'Delivery Boy' || v.delivery_company)
    .filter(v => (v.delivery_company || v.visitor_name).toLowerCase().includes(q));
  const brandColor = { Amazon: '#f59e0b', Flipkart: '#2563eb', Zomato: '#ef4444', Swiggy: '#f97316', Blinkit: '#10b981' };
  return `
    <div class="card">
      <div class="toolbar">
        <input class="form-control search-input" id="search-box" placeholder="Search Amazon, Flipkart, Zomato..." value="${escapeHtml(state.search)}">
      </div>
      ${list.map(v => {
        const brand = v.delivery_company || 'Parcel';
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:var(--surface-alt);gap:10px">
            <div class="person-cell">
              <div class="avatar" style="background:${brandColor[brand] || '#7c3aed'};color:#fff;border:none;border-radius:12px">${escapeHtml(brand.slice(0, 2).toUpperCase())}</div>
              <div>
                <strong>${escapeHtml(brand)}</strong> · <span style="font-size:13px">${escapeHtml(v.visitor_name)}</span>
                <div style="font-size:12px;color:var(--text-muted)">${formatDateTime(v.entry_time)} · ${escapeHtml(v.purpose || 'Package Delivery')}</div>
              </div>
            </div>
            ${statusBadge(v.status)}
          </div>
        `;
      }).join('') || '<div class="empty-state">No deliveries recorded yet.</div>'}
    </div>
  `;
}

function renderComplaint() {
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">Raise a Complaint</div>
        <form id="complaint-form">
          <div class="form-group">
            <label class="form-label">Select Category</label>
            <select class="form-control" name="category">
              <option>Security Issue</option><option>Gate Delay</option><option>Delivery Issue</option><option>Maintenance</option><option>Noise</option><option>Other</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Your Complaint</label>
            <textarea class="form-control" name="description" rows="4" required placeholder="Describe the issue clearly..."></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Add Photo (Optional)</label>
            <input type="file" class="form-control" id="cmp-photo" accept="image/*">
          </div>
          <button type="submit" class="btn btn-primary btn-block">Submit Complaint</button>
        </form>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">My Submitted Complaints</div>
        ${state.complaints.map(c => `
          <div style="padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:var(--surface-alt)">
            <div style="display:flex;justify-content:space-between;align-items:center"><strong>${escapeHtml(c.category)}</strong>${statusBadge(c.status)}</div>
            <p style="font-size:13px;margin-top:6px">${escapeHtml(c.description)}</p>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px">${formatDateTime(c.created_at)}</div>
          </div>
        `).join('') || '<div class="empty-state">No complaints raised.</div>'}
      </div>
    </div>
  `;
}

function renderNotifications() {
  return `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Notifications</div>
        <button class="btn btn-primary btn-sm" id="btn-mark-read">Mark All as Read</button>
      </div>
      ${state.notifications.map(n => `
        <div style="padding:13px 14px;border-radius:12px;margin-bottom:8px;background:${n.is_read ? 'var(--surface-subtle)' : 'var(--primary-light)'};border:1px solid var(--border);display:flex;justify-content:space-between;gap:10px">
          <div><div style="font-weight:600;display:flex;align-items:center;gap:7px">${icon('bell', 14)} ${escapeHtml(n.title)} ${!n.is_read ? '<span class="badge badge-red">New</span>' : ''}</div><div style="font-size:13px;color:var(--text-muted);margin-top:2px">${escapeHtml(n.message)}</div></div>
          <div style="font-size:11.5px;color:var(--text-muted)">${formatTime(n.created_at)}</div>
        </div>
      `).join('') || '<div class="empty-state">No notifications.</div>'}
    </div>
  `;
}

function renderProfile() {
  return `
    <div class="grid-2">
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">Profile Settings</div>
        <form id="profile-form">
          <div class="form-group"><label class="form-label">Full Name</label><input class="form-control" name="full_name" value="${escapeHtml(state.user.full_name)}" required></div>
          <div class="form-group"><label class="form-label">Mobile Number</label><input class="form-control" name="mobile" value="${escapeHtml(state.user.mobile)}" required></div>
          <div class="grid-2">
            <div class="form-group"><label class="form-label">Block</label><input class="form-control" name="block_name" value="${escapeHtml(state.user.block_name || '')}"></div>
            <div class="form-group"><label class="form-label">Flat Number</label><input class="form-control" name="flat_number" value="${escapeHtml(state.user.flat_number || '')}"></div>
          </div>
          <button class="btn btn-primary btn-block">Update Profile</button>
        </form>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:14px">Change Password</div>
        <form id="pw-form">
          <div class="form-group"><label class="form-label">Current Password</label><input class="form-control" type="password" name="old_pw" required></div>
          <div class="form-group"><label class="form-label">New Password</label><input class="form-control" type="password" name="new_pw" minlength="4" required></div>
          <button class="btn btn-outline btn-block">Update Password</button>
        </form>
      </div>
    </div>
  `;
}

function renderSettings() {
  const s = state.user?.settings || {};
  return `
    <div class="card" style="max-width:520px">
      <div class="card-title" style="margin-bottom:14px">App Settings</div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid var(--border)">
        <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('bell', 16)} Push Notifications</span>
        <label class="switch"><input type="checkbox" data-setting="push_notifications" ${s.push_notifications !== false ? 'checked' : ''}><span class="slider"></span></label>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid var(--border)">
        <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('volume', 16)} Sound Alert</span>
        <label class="switch"><input type="checkbox" data-setting="sound_alert" ${s.sound_alert !== false ? 'checked' : ''}><span class="slider"></span></label>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid var(--border)">
        <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('moon', 16)} Dark Mode</span>
        <label class="switch"><input type="checkbox" data-setting="dark_mode" ${s.dark_mode ? 'checked' : ''}><span class="slider"></span></label>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid var(--border)">
        <span style="display:inline-flex;align-items:center;gap:8px;font-weight:500">${icon('globe', 16)} Language</span>
        <select class="form-control" id="lang-select" style="width:auto">
          <option ${s.language === 'English' ? 'selected' : ''}>English</option>
          <option ${s.language === 'Hindi' ? 'selected' : ''}>Hindi</option>
        </select>
      </div>
      <button class="btn btn-danger btn-block" id="btn-logout" style="margin-top:16px">Logout</button>
    </div>
  `;
}

function renderLiveAlertModal() {
  const v = state.liveAlert;
  if (!v) return '';
  return `
    <div class="modal-overlay" id="alert-overlay">
      <div class="modal">
        <div class="modal-head alert-red"><strong style="display:inline-flex;align-items:center;gap:8px">${icon('bell', 16)} New Visitor Alert</strong><button class="icon-btn" id="close-alert" style="background:rgba(255,255,255,0.2);color:#fff;border:none">${icon('x', 16)}</button></div>
        <div class="modal-body" style="text-align:center">
          <div style="display:flex;justify-content:center;margin-bottom:12px">${avatarHtml(v.visitor_name, v.photo_url, 92)}</div>
          <h2 style="font-size:20px;font-weight:800">${escapeHtml(v.visitor_name)}</h2>
          <p style="font-size:14px;color:var(--text-muted)">${escapeHtml(v.category)}${v.delivery_company ? ` (${escapeHtml(v.delivery_company)})` : ''}</p>
          <p style="font-size:13.5px;font-weight:600;color:var(--primary);margin:6px 0;display:inline-flex;align-items:center;gap:6px">${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)} · ${icon('clock', 14)} ${formatTime(v.entry_time)}</p>
          <p style="font-size:13px;color:var(--text-muted);margin-bottom:18px">Purpose: ${escapeHtml(v.purpose || 'Gate Entry')}</p>
          <div style="display:flex;gap:10px">
            <button class="btn btn-success" style="flex:1" data-approve-v="${v.id}">${icon('check', 15)} Approve Entry</button>
            <button class="btn btn-danger" style="flex:1" data-reject-v="${v.id}">${icon('x', 15)} Reject</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderBody() {
  if (state.loading) return renderLoadingSkeleton();
  switch (state.tab) {
    case 'dashboard': return renderDashboard();
    case 'visitors': return renderVisitors();
    case 'deliveries': return renderDeliveries();
    case 'complaint': return renderComplaint();
    case 'notifications': return renderNotifications();
    case 'profile': return renderProfile();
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
          <div class="sidebar-badge">${icon('home', 20)}</div>
          <div><div class="sidebar-title">Resident App</div><div class="sidebar-sub">${escapeHtml(state.user.block_name || '')} - ${escapeHtml(state.user.flat_number || '')}</div></div>
        </div>
        <nav class="sidebar-nav">
          ${NAV.map(n => `
            <button class="nav-item ${state.tab === n.id ? 'active' : ''}" data-nav="${n.id}">
              <span class="nav-icon">${icon(n.icon, 17)}</span><span>${n.label}</span>
              ${n.id === 'notifications' && unread ? `<span class="nav-pill">${unread}</span>` : ''}
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-footer"><a href="../" class="btn btn-outline btn-sm btn-block">${icon('switchPortal', 15)} Switch Portal</a></div>
      </aside>
      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left"><button class="menu-btn" id="menu-btn">${icon('menu', 19)}</button><div class="topbar-title">${icon(activeNav.icon, 19)} ${activeNav.label}</div></div>
          <div class="topbar-right">
            <span class="live-dot">Protected</span>
            <button class="icon-btn" data-nav="notifications">${icon('bell', 18)}${unread ? `<span class="badge-count">${unread}</span>` : ''}</button>
          </div>
        </header>
        <main class="content">${renderBody()}</main>
      </div>
      <nav class="mobile-nav">
        ${[
          { id: 'dashboard', icon: 'home', label: 'Home' },
          { id: 'visitors', icon: 'clipboard', label: 'Visitors' },
          { id: 'deliveries', icon: 'package', label: 'Deliveries' },
          { id: 'complaint', icon: 'message', label: 'Complaint' },
          { id: 'settings', icon: 'settings', label: 'Settings' }
        ].map(m => `<button class="mobile-nav-btn ${state.tab === m.id ? 'active' : ''}" data-nav="${m.id}"><span>${icon(m.icon, 19)}</span><span>${m.label}</span></button>`).join('')}
      </nav>
    </div>
    ${renderLiveAlertModal()}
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
  document.getElementById('search-box')?.addEventListener('input', (e) => {
    state.search = e.target.value; render();
    const sb = document.getElementById('search-box'); if (sb) { sb.focus(); sb.setSelectionRange(sb.value.length, sb.value.length); }
  });
  document.getElementById('close-modal')?.addEventListener('click', closeModal);
  document.getElementById('close-modal-2')?.addEventListener('click', closeModal);
  document.getElementById('close-alert')?.addEventListener('click', () => { state.liveAlert = null; render(); });
  document.getElementById('btn-open-pending')?.addEventListener('click', () => {
    state.liveAlert = state.visitors.find(v => v.status === 'Pending') || null;
    render();
  });

  document.querySelectorAll('[data-approve-v]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('visitors').update({ status: 'Inside' }).eq('id', btn.dataset.approveV);
      state.liveAlert = null;
      showToast('Visitor Approved! Guard notified.', 'success');
      loadData(false);
    };
  });
  document.querySelectorAll('[data-reject-v]').forEach(btn => {
    btn.onclick = async () => {
      await supabase.from('visitors').update({ status: 'Rejected' }).eq('id', btn.dataset.rejectV);
      state.liveAlert = null;
      showToast('Visitor Rejected at Gate.', 'info');
      loadData(false);
    };
  });

  document.querySelectorAll('[data-view-v]').forEach(btn => {
    btn.onclick = () => {
      const v = state.visitors.find(x => x.id === btn.dataset.viewV);
      openModal(`
        <div class="modal">
          <div class="modal-head"><strong>Visitor Details</strong><button class="icon-btn" id="close-modal">✕</button></div>
          <div class="modal-body" style="text-align:center">
            <div style="display:flex;justify-content:center;margin-bottom:10px">${avatarHtml(v.visitor_name, v.photo_url, 84)}</div>
            <h3>${escapeHtml(v.visitor_name)}</h3>
            <p style="margin:6px 0 12px">${statusBadge(v.status)}</p>
            <div style="text-align:left;background:var(--surface-alt);padding:14px;border-radius:12px;display:grid;gap:7px;font-size:13.5px">
              <div><strong>Mobile:</strong> ${escapeHtml(v.mobile)}</div>
              <div><strong>Category:</strong> ${escapeHtml(v.category)}</div>
              <div><strong>Flat:</strong> ${escapeHtml(v.block_name)} - ${escapeHtml(v.flat_number)}</div>
              <div><strong>Purpose:</strong> ${escapeHtml(v.purpose || '—')}</div>
              <div><strong>Entry Time:</strong> ${formatDateTime(v.entry_time)}</div>
              <div><strong>Exit Time:</strong> ${v.exit_time ? formatDateTime(v.exit_time) : 'Still Inside'}</div>
            </div>
          </div>
          <div class="modal-foot"><button class="btn btn-primary" id="close-modal-2">Close</button></div>
        </div>
      `);
    };
  });

  document.getElementById('cmp-photo')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { state.complaintPhoto = r.result; };
    r.readAsDataURL(f);
  });

  document.getElementById('complaint-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { error } = await supabase.from('complaints').insert({
      society_id: state.user.society_id,
      resident_id: state.user.id,
      flat_label: `${state.user.block_name || 'A Block'} - ${state.user.flat_number || '101'}`,
      category: fd.get('category'),
      description: fd.get('description'),
      photo_url: state.complaintPhoto
    });
    if (error) return showToast(error.message, 'error');
    state.complaintPhoto = null;
    showToast('Complaint submitted to Society Incharge', 'success');
    e.target.reset();
    loadData(false);
  });

  document.getElementById('btn-mark-read')?.addEventListener('click', async () => {
    await supabase.from('notifications').update({ is_read: true }).eq('target_user_id', state.user.id);
    showToast('All notifications marked read', 'success');
    loadData(false);
  });

  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const { data, error } = await supabase.from('users').update({
      full_name: fd.get('full_name'), mobile: fd.get('mobile'),
      block_name: fd.get('block_name'), flat_number: fd.get('flat_number')
    }).eq('id', state.user.id).select().single();
    if (error) return showToast(error.message, 'error');
    state.user = { ...state.user, ...data }; setSession(ROLE, state.user); showToast('Profile updated', 'success'); render();
  });

  document.getElementById('pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await changeGuardxPassword(state.user.id, fd.get('old_pw'), fd.get('new_pw')); showToast('Password changed', 'success'); e.target.reset(); }
    catch (err) { showToast(err.message, 'error'); }
  });

  document.querySelectorAll('[data-setting]').forEach(inp => {
    inp.onchange = async () => {
      const settings = { ...(state.user.settings || {}), [inp.dataset.setting]: inp.checked };
      await supabase.from('users').update({ settings }).eq('id', state.user.id);
      state.user.settings = settings; setSession(ROLE, state.user);
    };
  });

  document.getElementById('lang-select')?.addEventListener('change', async (e) => {
    const settings = { ...(state.user.settings || {}), language: e.target.value };
    await supabase.from('users').update({ settings }).eq('id', state.user.id);
    state.user.settings = settings; setSession(ROLE, state.user);
    showToast('Language set to ' + e.target.value, 'info');
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => { clearSession(ROLE); state.user = null; render(); });
}

if (state.user) { render(); setupRealtime(); loadData(true); } else { render(); }
