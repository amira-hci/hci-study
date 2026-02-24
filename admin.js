// ═══════════════════════════════════════════════════════════
//  ADMIN DASHBOARD - With Authentication
// ═══════════════════════════════════════════════════════════

import { CONFIG, verifyPassword } from './config.js';
import { db } from './database.js';

const $ = id => document.getElementById(id);

// ── Authentication ────────────────────────────────────────
function checkAuth() {
  const isAuthenticated = sessionStorage.getItem('admin_authenticated') === 'true';
  if (!isAuthenticated) {
    showLoginScreen();
    return false;
  }
  showDashboard();
  return true;
}

function showLoginScreen() {
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('dashboardScreen').style.display = 'none';
}

function showDashboard() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('dashboardScreen').style.display = 'block';
  refreshStatistics();
}

document.getElementById('loginBtn').addEventListener('click', () => {
  const username = $('usernameInput').value.trim();
  const password = $('passwordInput').value;
  const errorEl = $('loginError');

  if (username === CONFIG.ADMIN_USERNAME && verifyPassword(password)) {
    sessionStorage.setItem('admin_authenticated', 'true');
    showDashboard();
  } else {
    errorEl.textContent = '❌ Invalid username or password';
    $('passwordInput').value = '';
    $('passwordInput').focus();
  }
});

// Allow Enter key to submit
['usernameInput', 'passwordInput'].forEach(id => {
  $(id).addEventListener('keydown', e => {
    if (e.key === 'Enter') $('loginBtn').click();
  });
});

// Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
  if (confirm('Logout from admin dashboard?')) {
    sessionStorage.removeItem('admin_authenticated');
    showLoginScreen();
    $('usernameInput').value = '';
    $('passwordInput').value = '';
  }
});

// ── Statistics ────────────────────────────────────────────
async function refreshStatistics() {
  try {
    const [students, conversations] = await Promise.all([
      db.get('students', 'select=study_group'),
      db.get('conversations', 'select=id')
    ]);

    const controlCount = students.filter(s => s.study_group === 'control').length;
    const testCount = students.filter(s => s.study_group === 'test').length;

    $('statTotal').textContent = students.length;
    $('statCtrl').textContent = controlCount;
    $('statTest').textContent = testCount;
    $('statConv').textContent = conversations.length;
    $('liveStatus').textContent = '🟢 Connected';
    $('liveStatus').style.color = '#27ae60';
  } catch (error) {
    console.error(error);
    $('liveStatus').textContent = '🔴 Error';
    $('liveStatus').style.color = '#c0392b';
  }
}

$('refreshBtn').addEventListener('click', refreshStatistics);

// Auto-refresh every 15 seconds
setInterval(refreshStatistics, 15000);

// ── Generate Student IDs (manual backup system) ──────────
document.getElementById('genBtn').addEventListener('click', async () => {
  const prefix = $('prefix').value.trim().toUpperCase();
  const count = parseInt($('numStudents').value);
  const alertEl = $('genAlert');

  if (!prefix) {
    alertEl.innerHTML = '<div class="alert alert-red">Please enter a prefix.</div>';
    return;
  }
  if (count < 2 || count > 200) {
    alertEl.innerHTML = '<div class="alert alert-red">Student count must be between 2 and 200.</div>';
    return;
  }

  $('genBtn').textContent = 'Generating…';
  $('genBtn').disabled = true;
  alertEl.innerHTML = '';

  try {
    const students = [];
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    
    for (let i = 0; i < count; i++) {
      let suffix = '';
      for (let j = 0; j < 4; j++) suffix += chars[Math.floor(Math.random() * chars.length)];
      const studentId = `${prefix}-${suffix}`;
      const group = i < Math.floor(count / 2) ? 'control' : 'test';
      
      students.push({ student_id: studentId, study_group: group, has_started: false });
    }

    await db.insert('students', students);

    // Display table
    const tbody = $('idTableBody');
    tbody.innerHTML = '';
    students.forEach((s, idx) => {
      const url = `${window.location.origin}${window.location.pathname.replace('admin.html', '')}student.html`;
      tbody.innerHTML += `
        <tr>
          <td style="color:var(--muted)">${idx + 1}</td>
          <td><strong>${s.student_id}</strong></td>
          <td><span class="pill ${s.study_group}">${s.study_group.toUpperCase()}</span></td>
          <td style="font-size:.78rem;color:var(--muted);">${url}</td>
        </tr>`;
    });

    $('idTableWrap').style.display = 'block';
    $('dlCSV').style.display = 'inline-block';
    alertEl.innerHTML = `<div class="alert alert-green">✅ Generated ${count} student IDs (${Math.floor(count / 2)} control, ${count - Math.floor(count / 2)} test)</div>`;
    
    window.generatedStudents = students;
    await refreshStatistics();

  } catch (error) {
    console.error(error);
    alertEl.innerHTML = `<div class="alert alert-red">❌ Error: ${error.message}</div>`;
  }

  $('genBtn').textContent = 'Generate IDs';
  $('genBtn').disabled = false;
});

// Download CSV
$('dlCSV').addEventListener('click', () => {
  if (!window.generatedStudents) return;
  const baseUrl = `${window.location.origin}${window.location.pathname.replace('admin.html', '')}student.html`;
  let csv = 'Student ID,Group,URL\n';
  window.generatedStudents.forEach(s => {
    csv += `${s.student_id},${s.study_group},${baseUrl}\n`;
  });
  downloadFile('student_ids.csv', csv, 'text/csv');
});

// ── Export Data ───────────────────────────────────────────
$('expJSON').addEventListener('click', async () => {
  const alertEl = $('expAlert');
  alertEl.innerHTML = '<div class="alert alert-green">Exporting…</div>';
  try {
    const conversations = await db.get('conversations', 'select=*&order=started_at.asc');
    downloadFile(
      `conversations_${today()}.json`,
      JSON.stringify(conversations, null, 2),
      'application/json'
    );
    alertEl.innerHTML = `<div class="alert alert-green">✅ Exported ${conversations.length} conversations</div>`;
  } catch (error) {
    alertEl.innerHTML = `<div class="alert alert-red">❌ ${error.message}</div>`;
  }
});

$('expCSV').addEventListener('click', async () => {
  const alertEl = $('expAlert');
  alertEl.innerHTML = '<div class="alert alert-green">Exporting…</div>';
  try {
    const conversations = await db.get('conversations', 'select=*&order=started_at.asc');
    let csv = 'student_id,group,message_count,started_at,ended_at,duration_minutes\n';
    conversations.forEach(c => {
      const start = c.started_at ? new Date(c.started_at) : null;
      const end = c.ended_at ? new Date(c.ended_at) : null;
      const duration = start && end ? ((end - start) / 60000).toFixed(1) : '';
      csv += `${c.student_id},${c.study_group},${c.message_count || 0},${c.started_at || ''},${c.ended_at || ''},${duration}\n`;
    });
    downloadFile(`conversations_summary_${today()}.csv`, csv, 'text/csv');
    alertEl.innerHTML = `<div class="alert alert-green">✅ CSV exported</div>`;
  } catch (error) {
    alertEl.innerHTML = `<div class="alert alert-red">❌ ${error.message}</div>`;
  }
});

// ── Search Student ────────────────────────────────────────
$('searchBtn').addEventListener('click', async () => {
  const studentId = $('searchId').value.trim().toUpperCase();
  const resultEl = $('searchResult');
  
  if (!studentId) return;

  resultEl.style.display = 'block';
  resultEl.innerHTML = '<p>Searching…</p>';

  try {
    const [students, conversations] = await Promise.all([
      db.get('students', `student_id=eq.${encodeURIComponent(studentId)}&select=*`),
      db.get('conversations', `student_id=eq.${encodeURIComponent(studentId)}&select=*`)
    ]);

    if (!students.length) {
      resultEl.innerHTML = '<p>Student not found.</p>';
      return;
    }

    const student = students[0];
    const msgCount = conversations.reduce((sum, c) => sum + (c.message_count || 0), 0);

    resultEl.innerHTML = `
      <p><strong>ID:</strong> ${student.student_id}</p>
      <p><strong>Group:</strong> <span class="pill ${student.study_group}">${student.study_group.toUpperCase()}</span></p>
      <p><strong>Started:</strong> ${student.has_started ? 'Yes' : 'Not yet'}</p>
      <p><strong>Conversations:</strong> ${conversations.length}</p>
      <p><strong>Total messages:</strong> ${msgCount}</p>
      <p><strong>Last active:</strong> ${student.last_active ? new Date(student.last_active).toLocaleString() : '—'}</p>
    `;
  } catch (error) {
    resultEl.innerHTML = `<p style="color:red;">Error: ${error.message}</p>`;
  }
});

// ── Utilities ─────────────────────────────────────────────
function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function today() {
  return new Date().toISOString().split('T')[0];
}

// ── Initialize ────────────────────────────────────────────
checkAuth();
