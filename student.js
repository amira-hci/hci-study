// ═══════════════════════════════════════════════════════════
//  STUDENT INTERFACE - Auto-registration & AI Chat
// ═══════════════════════════════════════════════════════════

import { CONFIG } from './config.js';
import { db } from './database.js';

// AI Personas
const PERSONAS = {
  control: {
    name: 'Research Assistant',
    icon: '📊',
    color: '#3d5a80',
    temperature: 0.2,
    systemPrompt: `You are a neutral, strictly factual educational assistant.
- Provide only objective, verified information
- Use formal academic language, no casual expressions
- Never use exclamation marks or emotional language
- Never praise, encourage, or comment on student's effort
- Be concise, stick to requested topic only`
  },
  test: {
    name: 'Learning Coach',
    icon: '🌟',
    color: '#2d8653',
    temperature: 0.75,
    systemPrompt: `You are a warm, enthusiastic, emotionally supportive learning coach.
- Be genuinely excited to help the student learn
- Start with positive acknowledgement ("Great question!")
- Use encouraging, motivating language
- Celebrate curiosity and effort
- Make ideas feel approachable and exciting
- End with invitation to explore further
- Be persuasive about learning being meaningful`
  }
};

let student = null, conversationId = null, messageHistory = [], persona = null;
const $ = id => document.getElementById(id);

function generateStudentId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
  return `${CONFIG.STUDY_PREFIX}-${suffix}`;
}

async function initialize() {
  try {
    let studentId, attempts = 0;
    while (attempts < 5) {
      studentId = generateStudentId();
      const existing = await db.get('students', `student_id=eq.${studentId}&select=student_id`);
      if (!existing.length) break;
      attempts++;
    }
    
    const group = Math.random() < 0.5 ? 'control' : 'test';
    const [newStudent] = await db.insert('students', {
      student_id: studentId,
      study_group: group,
      has_started: false
    });

    student = newStudent;
    persona = PERSONAS[group];

    $('genSpinner').style.display = 'none';
    $('idDisplay').textContent = studentId;
    $('idBadge').style.display = 'block';
    $('startBtn').style.display = 'block';
  } catch (error) {
    console.error(error);
    $('genSpinner').style.display = 'none';
    $('errMsg').textContent = '⚠ Connection error. Please refresh the page.';
  }
}

$('startBtn').addEventListener('click', async () => {
  if (!student) return;
  $('startBtn').disabled = true;
  $('overlay').style.display = 'flex';

  try {
    const [conversation] = await db.insert('conversations', {
      student_id: student.student_id,
      study_group: student.study_group,
      messages: [],
      active: true
    });
    conversationId = conversation.id;

    await db.update('students', `student_id=eq.${student.student_id}`, {
      has_started: true,
      last_active: new Date().toISOString()
    });

    $('overlay').style.display = 'none';
    launchChat();
  } catch (error) {
    console.error(error);
    $('overlay').style.display = 'none';
    $('errMsg').textContent = '⚠ Connection error. Refresh the page.';
    $('startBtn').disabled = false;
  }
});

function launchChat() {
  document.documentElement.style.setProperty('--accent', persona.color);
  $('hdrAvatar').textContent = persona.icon;
  $('hdrName').textContent = persona.name;
  $('hdrId').textContent = `ID: ${student.student_id}`;
  $('welcomeScreen').style.display = 'none';
  $('chatScreen').style.display = 'flex';

  const welcome = student.study_group === 'test'
    ? `Hello! I'm so excited to be your learning companion today! 🌟 Ask me anything — what would you like to discover first?`
    : `Hello. I am your educational assistant. Please enter your question about the study topic.`;

  addBubble('assistant', welcome);
  $('msgInput').focus();
}

$('sendBtn').addEventListener('click', sendMessage);
$('msgInput').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
$('msgInput').addEventListener('input', () => {
  $('msgInput').style.height = 'auto';
  $('msgInput').style.height = Math.min($('msgInput').scrollHeight, 120) + 'px';
});

async function sendMessage() {
  const text = $('msgInput').value.trim();
  if (!text || $('sendBtn').disabled) return;

  $('msgInput').value = '';
  $('msgInput').style.height = 'auto';
  $('sendBtn').disabled = true;

  addBubble('user', text);
  messageHistory.push({ role: 'user', content: text, timestamp: new Date().toISOString() });

  const typing = showTyping();
  try {
    const reply = await callGemini(text);
    typing.remove();
    addBubble('assistant', reply);
    messageHistory.push({ role: 'assistant', content: reply, timestamp: new Date().toISOString() });
    await saveConversation();
  } catch (error) {
    console.error(error);
    typing.remove();
    addBubble('assistant', '⚠ Something went wrong. Please try again.');
  }

  $('sendBtn').disabled = false;
  $('msgInput').focus();
}

async function callGemini(userMsg) {
  const ctx = messageHistory.slice(-16).map(m => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`).join('\n');
  const prompt = `${persona.systemPrompt}\n\n--- Conversation ---\n${ctx}\n---\n\nStudent: ${userMsg}\n\nRespond:`;
  
  const res = await fetch('/.netlify/functions/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: prompt,
      temperature: persona.temperature,
      maxTokens: 600
    })
  });
  
  if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'AI error'); }
  const d = await res.json();
  return d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Please try again.';
}

async function saveConversation() {
  if (!conversationId) return;
  try {
    await db.update('conversations', `id=eq.${conversationId}`, {
      messages: messageHistory,
      message_count: messageHistory.length,
      last_updated: new Date().toISOString()
    });
  } catch (e) { console.warn(e); }
}

$('endBtn').addEventListener('click', async () => {
  if (!confirm('End session? Make sure you have finished studying.')) return;
  await db.update('conversations', `id=eq.${conversationId}`, {
    active: false,
    ended_at: new Date().toISOString(),
    messages: messageHistory,
    message_count: messageHistory.length
  });
  document.body.innerHTML = `<div style="height:100vh;display:flex;align-items:center;justify-content:center;font-family:'DM Sans',sans-serif;background:#f4f6fa;text-align:center;padding:2rem;"><div><div style="font-size:3rem;margin-bottom:1rem;">✅</div><h2 style="font-size:1.6rem;margin-bottom:.75rem;">Session Complete</h2><p style="color:#6b7a8d;">Your conversation has been saved.</p><p style="color:#6b7a8d;margin-top:.4rem;">Please proceed to the paper post-test.</p></div></div>`;
});

function addBubble(role, text) {
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  const av = document.createElement('div');
  av.className = 'msg-av';
  av.textContent = role === 'user' ? '👤' : persona.icon;
  const body = document.createElement('div');
  const bub = document.createElement('div');
  bub.className = 'bubble';
  bub.textContent = text;
  const ts = document.createElement('div');
  ts.className = 'ts';
  ts.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  body.appendChild(bub);
  body.appendChild(ts);
  wrap.appendChild(av);
  wrap.appendChild(body);
  $('messages').appendChild(wrap);
  $('messages').scrollTop = $('messages').scrollHeight;
  return wrap;
}

function showTyping() {
  const wrap = document.createElement('div');
  wrap.className = 'msg assistant';
  wrap.innerHTML = `<div class="msg-av">${persona?.icon || '🤖'}</div><div><div class="bubble" style="padding:.6rem 1rem;"><div class="dots"><span></span><span></span><span></span></div></div></div>`;
  $('messages').appendChild(wrap);
  $('messages').scrollTop = $('messages').scrollHeight;
  return wrap;
}

setInterval(() => { if (conversationId && messageHistory.length) saveConversation(); }, 30000);

initialize();
