// GUARDX Shared Supabase Client & Utilities
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { icon } from './icons.js';

export const SUPABASE_URL = 'https://kkdpcyypwzoqikwscpom.supabase.co';
// Publishable key (designed for public frontend usage with RLS)
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_0X4YuBT1rgLPA7TM29ssTw_2OquCVAK';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  realtime: { params: { eventsPerSecond: 5 } }
});

// Session Management (per-role key so user can test all 4 portals in separate tabs simultaneously!)
export function getSession(role) {
  try {
    const raw = localStorage.getItem(`guardx_session_${role}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(role, user) {
  localStorage.setItem(`guardx_session_${role}`, JSON.stringify(user));
  applyUserTheme(user);
}

export function clearSession(role) {
  localStorage.removeItem(`guardx_session_${role}`);
}

export function applyUserTheme(user) {
  if (user?.settings?.dark_mode) {
    document.body.classList.add('dark');
  } else {
    document.body.classList.remove('dark');
  }
}

// Authentication via secure bcrypt Postgres RPC
export async function loginUser(identifier, password, role) {
  const { data, error } = await supabase.rpc('guardx_login', {
    p_identifier: identifier.trim(),
    p_password: password,
    p_role: role
  });
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('Invalid credentials or inactive account.');
  }
  const user = data[0];
  setSession(role, user);
  return user;
}

export async function createGuardxUser(payload) {
  const { data, error } = await supabase.rpc('guardx_create_user', {
    p_society_id: payload.society_id || null,
    p_role: payload.role,
    p_full_name: payload.full_name,
    p_mobile: payload.mobile,
    p_email: payload.email || null,
    p_block_name: payload.block_name || null,
    p_flat_number: payload.flat_number || null,
    p_password: payload.password || '123456'
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function changeGuardxPassword(userId, oldPassword, newPassword) {
  const { data, error } = await supabase.rpc('guardx_change_password', {
    p_user_id: userId,
    p_old_password: oldPassword,
    p_new_password: newPassword
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Current password is incorrect.');
  return true;
}

export async function adminResetGuardxPassword(userId, newPassword) {
  const { data, error } = await supabase.rpc('guardx_admin_reset_password', {
    p_user_id: userId,
    p_new_password: newPassword
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Could not reset password.');
  return true;
}

// Toast notifications
export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const icons = {
    success: icon('checkCircle', 16),
    error: icon('alertCircle', 16),
    info: icon('info', 16)
  };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span style="display:inline-flex;color:${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#f59e0b'}">${icons[type] || icons.info}</span><span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initials(name) {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() || '')
    .join('');
}

export function formatTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function statusBadge(status) {
  const map = {
    Inside: 'badge-green',
    Active: 'badge-green',
    Paid: 'badge-green',
    Allowed: 'badge-green',
    Resolved: 'badge-green',
    Pending: 'badge-amber',
    'In Progress': 'badge-amber',
    Open: 'badge-amber',
    Out: 'badge-red',
    Rejected: 'badge-red',
    Blocked: 'badge-red',
    Overdue: 'badge-red',
    Suspended: 'badge-red',
    Inactive: 'badge-red'
  };
  return `<span class="badge ${map[status] || 'badge-blue'}">${escapeHtml(status)}</span>`;
}

export function avatarHtml(name, photoUrl, size = 40) {
  const style = `width:${size}px;height:${size}px;`;
  if (photoUrl) {
    return `<div class="avatar" style="${style}"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(name)}"></div>`;
  }
  return `<div class="avatar" style="${style}">${escapeHtml(initials(name))}</div>`;
}

export function downloadCSV(filename, rows) {
  if (!rows || !rows.length) {
    showToast('No records to export', 'info');
    return;
  }
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Downloaded ${filename}`, 'success');
}

// Simple deterministic SVG QR visual generator for Visitor Pass codes
export function renderQrSvg(code, size = 156) {
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = ((hash << 5) - hash + code.charCodeAt(i)) | 0;
  const cells = 15;
  const cellSize = Math.floor(size / cells);
  let rects = '';
  const isFinder = (r, c) =>
    (r < 5 && c < 5) || (r < 5 && c >= cells - 5) || (r >= cells - 5 && c < 5);

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      let filled = false;
      if (isFinder(r, c)) {
        const lr = r < 5 ? r : r - (cells - 5);
        const lc = c < 5 ? c : c - (cells - 5);
        filled = lr === 0 || lr === 4 || lc === 0 || lc === 4 || (lr === 2 && lc === 2);
      } else {
        const bit = Math.abs((hash ^ (r * 31 + c * 17) ^ (r * c * 13)) % 7);
        filled = bit < 3;
      }
      if (filled) {
        rects += `<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}" fill="#0f172a" rx="1"/>`;
      }
    }
  }
  return `<svg width="${cells * cellSize}" height="${cells * cellSize}" viewBox="0 0 ${cells * cellSize} ${cells * cellSize}" style="background:#fff;padding:10px;border-radius:12px;border:1px solid #e2e8f0">${rects}</svg>`;
}

export function playAlertBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch { /* ignore autoplay blocks */ }
}

export function renderLoadingSkeleton() {
  return `
    <div class="kpi-grid">
      ${[1, 2, 3, 4].map(() => `<div class="kpi-card"><div class="skeleton" style="width:44px;height:44px;border-radius:12px"></div><div style="flex:1"><div class="skeleton" style="height:12px;width:65%;margin-bottom:8px"></div><div class="skeleton" style="height:24px;width:45%"></div></div></div>`).join('')}
    </div>
    <div class="card">
      <div class="skeleton" style="height:18px;width:180px;margin-bottom:18px"></div>
      <div class="skeleton" style="height:140px;width:100%"></div>
    </div>
  `;
}
