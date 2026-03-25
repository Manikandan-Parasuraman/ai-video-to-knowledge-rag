/* ============================================================
   VideoRAG App Logic
   ============================================================ */

'use strict';

// ======================== CONFIG ========================
// When served via nginx (Docker), use /api prefix.
// When opened directly as a file or on localhost:5500 etc., fall back to backend port.
const API_BASE = (window.location.port === '80' || window.location.port === '')
  ? '/api'
  : 'http://localhost:8000';

// ======================== STATE ========================
const state = {
  currentView: 'process',
  loadedVideo: null,   // { userId, videoId }
  history: JSON.parse(localStorage.getItem('vr_history') || '[]'),
};

// ======================== UTILS ========================
function $(id) { return document.getElementById(id); }
function $q(sel, ctx = document) { return ctx.querySelector(sel); }

function saveHistory() {
  localStorage.setItem('vr_history', JSON.stringify(state.history));
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function formatDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function autoResize(textarea) {
  textarea.style.height = 'auto';
  textarea.style.height = Math.min(textarea.scrollHeight, 160) + 'px';
}

// ======================== TOAST ========================
const toastContainer = $('toast-container');

function showToast(type, title, msg, duration = 4000) {
  const icons = {
    success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
    error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type]}</span>
    <div class="toast-body">
      <div class="toast-title">${title}</div>
      ${msg ? `<div class="toast-msg">${msg}</div>` : ''}
    </div>
    <button class="toast-close" aria-label="Close notification">&times;</button>
  `;
  toastContainer.appendChild(toast);

  const remove = () => {
    toast.classList.add('removing');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  };
  $q('.toast-close', toast).addEventListener('click', remove);
  setTimeout(remove, duration);
}

// ======================== NAVIGATION ========================
const navBtns = document.querySelectorAll('.nav-item');
const views   = document.querySelectorAll('.view');

function switchView(viewId) {
  state.currentView = viewId;

  navBtns.forEach(btn => {
    const active = btn.dataset.view === viewId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  views.forEach(view => {
    const shouldShow = view.id === `view-${viewId}`;
    view.classList.toggle('active', shouldShow);
    view.hidden = !shouldShow;
  });

  // Refresh history view when opened
  if (viewId === 'history') renderHistory();
}

navBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    switchView(btn.dataset.view);
    closeMobileMenu();
  });
});

// Mobile menu
const sidebar      = document.getElementById('sidebar');
const hamburgerBtn = $('hamburger-btn');

function closeMobileMenu() {
  sidebar.classList.remove('open');
  hamburgerBtn.classList.remove('open');
}

hamburgerBtn.addEventListener('click', () => {
  const isOpen = sidebar.classList.toggle('open');
  hamburgerBtn.classList.toggle('open', isOpen);
});

// close on outside click
document.addEventListener('click', e => {
  if (sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      !hamburgerBtn.contains(e.target)) {
    closeMobileMenu();
  }
});

// ======================== FORM VALIDATION ========================
function validateField(input, errorElId, msg) {
  const val = input.value.trim();
  if (!val) {
    input.classList.add('invalid');
    $(errorElId).textContent = msg;
    return false;
  }
  input.classList.remove('invalid');
  $(errorElId).textContent = '';
  return true;
}

function validateUrl(input, errorElId) {
  const val = input.value.trim();
  if (!val) {
    input.classList.add('invalid');
    $(errorElId).textContent = 'Video URL is required.';
    return false;
  }
  try { new URL(val); } catch {
    input.classList.add('invalid');
    $(errorElId).textContent = 'Please enter a valid URL.';
    return false;
  }
  input.classList.remove('invalid');
  $(errorElId).textContent = '';
  return true;
}

// Clear on input
['user-id', 'video-id', 'video-url'].forEach(id => {
  $(id)?.addEventListener('input', () => {
    $(id).classList.remove('invalid');
    $(`${id}-error`).textContent = '';
  });
});

['q-user-id', 'q-video-id', 's-user-id', 's-video-id', 's-text'].forEach(id => {
  $(id)?.addEventListener('input', () => {
    $(id)?.classList.remove('invalid');
    $(`${id}-error`) && ($(`${id}-error`).textContent = '');
  });
});

// ======================== VIEW: PROCESS VIDEO ========================

function setStatusArea(html) {
  const area = $('process-status');
  area.innerHTML = html;
}

function renderProcessingStatus(userId, videoId, url) {
  setStatusArea(`
    <div class="status-card processing">
      <div class="spinner"></div>
      <div class="status-content">
        <div class="status-title">Processing "${videoId}"…</div>
        <div class="status-desc">Transcribing audio and building your knowledge index.</div>
        <div class="progress-bar-wrap"><div class="progress-bar"></div></div>
      </div>
    </div>
  `);
}

function renderSuccessStatus(videoId) {
  setStatusArea(`
    <div class="status-card success">
      <svg class="status-icon" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
      <div class="status-content">
        <div class="status-title">"${videoId}" queued successfully!</div>
        <div class="status-desc">Your video is being processed in the background. Ask questions once it's ready.</div>
      </div>
    </div>
  `);
}

function renderErrorStatus(message) {
  setStatusArea(`
    <div class="status-card error">
      <svg class="status-icon" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2">
        <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
      </svg>
      <div class="status-content">
        <div class="status-title">Processing failed</div>
        <div class="status-desc">${message}</div>
      </div>
    </div>
  `);
}

function addToHistory(entry) {
  state.history.unshift(entry);
  if (state.history.length > 50) state.history.pop();
  saveHistory();
  renderRecentList();
}

function renderRecentList() {
  const list    = $('recent-list');
  const counter = $('recent-count');
  counter.textContent = `${state.history.length} video${state.history.length !== 1 ? 's' : ''}`;

  if (!state.history.length) {
    list.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M15 10l4.553-2.069A1 1 0 0121 8.82V15.18a1 1 0 01-1.447.89L15 14"/>
          <rect x="1" y="6" width="14" height="12" rx="2"/>
        </svg>
        <p>No videos processed yet.</p>
        <span>Submit your first video above to get started.</span>
      </div>`;
    return;
  }

  list.innerHTML = state.history.slice(0, 5).map(item => `
    <div class="recent-item">
      <div class="recent-item-info">
        <div class="recent-item-id">${escapeHtml(item.videoId)} <span style="opacity:.5;font-weight:400;">· ${escapeHtml(item.userId)}</span></div>
        <div class="recent-item-url">${escapeHtml(item.url)}</div>
      </div>
      <span class="recent-item-status ${item.status}">${item.status}</span>
    </div>
  `).join('');
}

$('process-form').addEventListener('submit', async e => {
  e.preventDefault();

  const userId  = $('user-id');
  const videoId = $('video-id');
  const url     = $('video-url');

  const v1 = validateField(userId,  'user-id-error',  'User ID is required.');
  const v2 = validateField(videoId, 'video-id-error', 'Video ID is required.');
  const v3 = validateUrl(url, 'video-url-error');
  if (!v1 || !v2 || !v3) return;

  const submitBtn = $('submit-process');
  submitBtn.disabled = true;
  renderProcessingStatus(userId.value.trim(), videoId.value.trim(), url.value.trim());

  // Update sidebar user display
  $('display-user-id').textContent = userId.value.trim();

  const entry = {
    userId:   userId.value.trim(),
    videoId:  videoId.value.trim(),
    url:      url.value.trim(),
    status:   'queued',
    timestamp: new Date().toISOString(),
  };

  try {
    const params = new URLSearchParams({
      user_id:  entry.userId,
      video_id: entry.videoId,
      url:      entry.url,
    });
    const res = await fetch(`${API_BASE}/process?${params}`, { method: 'POST' });

    if (!res.ok) throw new Error(`Server error: ${res.status}`);

    entry.status = 'queued';
    addToHistory(entry);
    renderSuccessStatus(entry.videoId);
    showToast('success', 'Video queued!', `"${entry.videoId}" is being processed.`);

    // Pre-fill query fields
    $('q-user-id').value  = entry.userId;
    $('q-video-id').value = entry.videoId;
    $('s-user-id').value  = entry.userId;
    $('s-video-id').value = entry.videoId;

  } catch (err) {
    // Demo mode — still track locally
    if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
      entry.status = 'queued';
      addToHistory(entry);
      renderSuccessStatus(entry.videoId);
      showToast('info', 'Demo mode', 'Backend not reachable. Entry saved locally.');
      $('q-user-id').value  = entry.userId;
      $('q-video-id').value = entry.videoId;
      $('s-user-id').value  = entry.userId;
      $('s-video-id').value = entry.videoId;
    } else {
      entry.status = 'error';
      addToHistory(entry);
      renderErrorStatus(err.message);
      showToast('error', 'Failed', err.message);
    }
  } finally {
    submitBtn.disabled = false;
  }
});

$('btn-clear-form').addEventListener('click', () => {
  $('process-form').reset();
  ['user-id','video-id','video-url'].forEach(id => {
    $(id)?.classList.remove('invalid');
    $(`${id}-error`) && ($(`${id}-error`).textContent = '');
  });
  setStatusArea('');
});

// ======================== VIEW: QUERY ========================

const chatMessages = $('chat-messages');

function appendBubble(role, text) {
  // Remove welcome message on first chat
  const welcome = $q('.chat-welcome', chatMessages);
  if (welcome) welcome.remove();

  const isUser  = role === 'user';
  const now     = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const bubble  = document.createElement('div');
  bubble.className = `chat-bubble ${isUser ? 'user' : 'ai'}`;
  bubble.innerHTML = `
    <div class="chat-avatar">${isUser ? '👤' : '🤖'}</div>
    <div>
      <div class="bubble-text">${escapeHtml(text)}</div>
      <div class="bubble-time">${now}</div>
    </div>
  `;
  chatMessages.appendChild(bubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

function appendTypingIndicator() {
  const div = document.createElement('div');
  div.className = 'chat-bubble ai';
  div.id = 'typing-indicator';
  div.innerHTML = `
    <div class="chat-avatar">🤖</div>
    <div class="bubble-text" style="display:flex;gap:6px;align-items:center;">
      <span class="spinner" style="width:14px;height:14px;border-width:2px;"></span>
      <span style="color:var(--text-muted);font-size:0.82rem;">Thinking…</span>
    </div>
  `;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

$('query-config-form').addEventListener('submit', e => {
  e.preventDefault();
  const uid = $('q-user-id').value.trim();
  const vid = $('q-video-id').value.trim();

  const v1 = validateField($('q-user-id'), 'q-user-id-error', 'Required');
  const v2 = validateField($('q-video-id'), 'q-video-id-error', 'Required');
  if (!v1 || !v2) return;

  state.loadedVideo = { userId: uid, videoId: vid };

  $('loaded-video-info').hidden = false;
  $('loaded-video-label').textContent = `${vid} (${uid})`;
  showToast('success', 'Video loaded', `Ready to answer questions about "${vid}".`);
});

const queryForm   = $('query-form');
const queryInput  = $('query-input');

queryInput.addEventListener('input', () => autoResize(queryInput));
queryInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    queryForm.dispatchEvent(new Event('submit'));
  }
});

queryForm.addEventListener('submit', async e => {
  e.preventDefault();
  const question = queryInput.value.trim();
  if (!question) return;

  if (!state.loadedVideo) {
    showToast('info', 'No video loaded', 'Please load a video context first.');
    return;
  }

  queryInput.value = '';
  autoResize(queryInput);

  appendBubble('user', question);
  const typingEl = appendTypingIndicator();
  $('query-submit').disabled = true;

  try {
    const params = new URLSearchParams({
      user_id:  state.loadedVideo.userId,
      video_id: state.loadedVideo.videoId,
      query:    question,
    });
    const res  = await fetch(`${API_BASE}/query?${params}`, { method: 'POST' });
    if (!res.ok) throw new Error(`Server error: ${res.status}`);
    const data = await res.json();
    typingEl.remove();
    appendBubble('ai', data.answer || data.result || JSON.stringify(data));
  } catch (err) {
    typingEl.remove();
    // Demo fallback
    const demoAnswer = generateDemoAnswer(question);
    appendBubble('ai', demoAnswer);
    if (!err.message.includes('Failed to fetch')) showToast('error', 'Query failed', err.message);
  } finally {
    $('query-submit').disabled = false;
    queryInput.focus();
  }
});

function generateDemoAnswer(q) {
  const answers = [
    `Based on the video content, ${q.toLowerCase().includes('what') ? 'this relates to the key concepts discussed in the lecture.' : 'the answer depends on context covered in the video.'}`,
    `The video explains this topic in detail. The main point is that AI-powered RAG systems allow you to query video knowledge effectively.`,
    `According to the processed transcript, this is a fundamental concept covered in the video. The AI has indexed all relevant segments for accurate retrieval.`,
    `Great question! The video covers this in the middle section. The key takeaway is that vector embeddings enable semantic search across the full transcript.`,
  ];
  return answers[Math.floor(Math.random() * answers.length)];
}

// ======================== VIEW: STUDY MODE ========================

$('study-form').addEventListener('submit', async e => {
  e.preventDefault();

  const uid  = $('s-user-id');
  const vid  = $('s-video-id');
  const text = $('s-text');

  const v1 = validateField(uid,  's-user-id-error', 'Required');
  const v2 = validateField(vid,  's-video-id-error', 'Required');
  const v3 = validateField(text, 's-text-error',    'Transcript text is required.');
  if (!v1 || !v2 || !v3) return;

  const opts = {
    summary:    $('opt-summary').checked,
    notes:      $('opt-notes').checked,
    flashcards: $('opt-flashcards').checked,
    quiz:       $('opt-quiz').checked,
  };

  const submitBtn = $('study-submit');
  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Generating…`;

  const resultsDiv = $('study-results');
  resultsDiv.innerHTML = '';

  try {
    const res = await fetch(`${API_BASE}/study`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: uid.value.trim(), video_id: vid.value.trim(), text: text.value.trim() }),
    });
    if (!res.ok) throw new Error(`Server error: ${res.status}`);
    const data = await res.json();
    renderStudyPack(data, opts);
    showToast('success', 'Study pack ready!', 'Your AI-generated materials are below.');
  } catch (err) {
    // Demo fallback
    const demo = generateDemoStudyPack(text.value.trim());
    renderStudyPack(demo, opts);
    if (!err.message.includes('Failed to fetch')) showToast('error', 'Study API failed', err.message);
    else showToast('info', 'Demo mode', 'Showing sample study pack.');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `
      <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>
      </svg>
      Generate Study Pack`;
  }
});

function renderStudyPack(data, opts) {
  const packs = [];
  if (opts.summary    && data.summary)    packs.push({ key:'summary',    label:'Summary',    icon:'📋', content: data.summary });
  if (opts.notes      && data.notes)      packs.push({ key:'notes',      label:'Study Notes', icon:'📝', content: data.notes });
  if (opts.flashcards && data.flashcards) packs.push({ key:'flashcards', label:'Flashcards',  icon:'🃏', content: data.flashcards });
  if (opts.quiz       && data.quiz)       packs.push({ key:'quiz',       label:'Quiz',        icon:'❓', content: data.quiz });

  if (!packs.length) {
    $('study-results').innerHTML = `<div class="card"><div class="empty-state"><p>No output selected.</p></div></div>`;
    return;
  }

  $('study-results').innerHTML = `
    <div class="study-pack-grid">
      ${packs.map(p => `
        <div class="study-pack-card">
          <div class="study-pack-header">
            <div class="study-pack-icon ${p.key}">${p.icon}</div>
            <span class="study-pack-title">${p.label}</span>
          </div>
          <div class="study-pack-body">${escapeHtml(p.content)}</div>
        </div>
      `).join('')}
    </div>
  `;
}

function generateDemoStudyPack(text) {
  const snippet = text.slice(0, 120);
  return {
    summary:    `This video covers: "${snippet}…"\n\nKey concepts include AI-powered video transcription using Whisper, semantic chunking, FAISS vector storage, and LLM-based question answering via LangChain. The system supports multi-user isolation and async processing through Celery.`,
    notes:      `• Whisper is used for transcription\n• Text is split into 500-character chunks\n• HuggingFace embeddings convert text to vectors\n• FAISS stores vectors per user/video\n• Celery + Redis handles async processing\n• LangChain orchestrates the RAG pipeline\n• Ollama runs local LLMs (llama3)`,
    flashcards: `Q: What model transcribes video audio?\nA: Whisper (base model)\n\nQ: How are texts stored for search?\nA: As vector embeddings in FAISS\n\nQ: What queues video processing jobs?\nA: Celery with Redis as broker\n\nQ: What LLM is used for study mode?\nA: Ollama with llama3`,
    quiz:       `1. Which tool is used for audio transcription?\n   a) Whisper ✓\n   b) FFmpeg\n   c) DeepSpeech\n\n2. What vector store is used per user?\n   a) Pinecone\n   b) FAISS ✓\n   c) Weaviate\n\n3. What message broker powers async jobs?\n   a) RabbitMQ\n   b) Kafka\n   c) Redis ✓`,
  };
}

// ======================== VIEW: HISTORY ========================

function renderHistory(filter = '') {
  const list = $('history-list');
  const items = state.history.filter(h =>
    (h.videoId + h.userId + h.url).toLowerCase().includes(filter.toLowerCase())
  );

  if (!items.length) {
    list.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
        </svg>
        <p>${filter ? 'No results found.' : 'No history yet.'}</p>
        <span>${filter ? 'Try a different search term.' : 'Processed videos will appear here.'}</span>
      </div>`;
    return;
  }

  list.innerHTML = items.map((item, i) => `
    <div class="history-item" data-index="${i}">
      <div class="history-item-main">
        <div class="history-item-title">${escapeHtml(item.videoId)}</div>
        <div class="history-item-meta">
          <span>👤 ${escapeHtml(item.userId)}</span>
          <span>🕒 ${formatDateTime(item.timestamp)}</span>
          <span class="recent-item-status ${item.status}" style="display:inline-flex;">${item.status}</span>
        </div>
        <div style="font-size:.76rem;color:var(--text-muted);margin-top:4px;word-break:break-all;">${escapeHtml(item.url)}</div>
      </div>
      <div class="history-item-actions">
        <button class="action-btn" title="Load for Q&A" onclick="loadForQuery(${i})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
          </svg>
        </button>
        <button class="action-btn" title="Delete" onclick="deleteHistoryItem(${i})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>
          </svg>
        </button>
      </div>
    </div>
  `).join('');
}

window.loadForQuery = (index) => {
  const item = state.history[index];
  if (!item) return;
  $('q-user-id').value  = item.userId;
  $('q-video-id').value = item.videoId;
  switchView('query');
  showToast('info', 'Context loaded', `Switched to Q&A for "${item.videoId}".`);
};

window.deleteHistoryItem = (index) => {
  state.history.splice(index, 1);
  saveHistory();
  renderHistory($('history-search').value);
  renderRecentList();
  showToast('success', 'Deleted', 'History entry removed.');
};

$('history-search').addEventListener('input', e => renderHistory(e.target.value));

$('clear-history-btn').addEventListener('click', () => {
  if (!state.history.length) return;
  state.history.length = 0;
  saveHistory();
  renderHistory();
  renderRecentList();
  showToast('info', 'History cleared', 'All session history has been removed.');
});

// ======================== HELPERS ========================
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

// ======================== INIT ========================
function init() {
  // Show initial view
  switchView('process');
  renderRecentList();

  // Restore last user id hint
  const lastHistory = state.history[0];
  if (lastHistory) {
    $('display-user-id').textContent = lastHistory.userId;
  }
}

init();
