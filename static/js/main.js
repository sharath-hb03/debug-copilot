const CSRF = window.CSRF_TOKEN;
let activeConversationId = window.ACTIVE_CONVERSATION_ID || null;

function escapeHtml(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function buildDebugResult(data) {
    let html = '';

    if (data.issues && data.issues.length > 0) {
        let issuesHtml = data.issues.map(issue => `
            <div class="issue-item">
                <div class="issue-title">${escapeHtml(issue.title || '')}</div>
                <div class="issue-desc">${escapeHtml(issue.description || '')}</div>
            </div>
        `).join('');
        html += `
            <div class="result-section section-issues">
                <div class="result-section-header">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                    Issues Found (${data.issues.length})
                </div>
                <div class="result-section-body">${issuesHtml}</div>
            </div>`;
    }

    if (data.root_cause) {
        html += `
            <div class="result-section section-root-cause">
                <div class="result-section-header">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    Root Cause
                </div>
                <div class="result-section-body">
                    <p class="root-cause-text">${escapeHtml(data.root_cause)}</p>
                </div>
            </div>`;
    }

    if (data.fixed_code) {
        const uid = 'fc-' + Math.random().toString(36).slice(2, 8);
        html += `
            <div class="result-section section-fixed">
                <div class="result-section-header">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                    Fixed Code
                </div>
                <div class="result-section-body">
                    <div class="fixed-code-wrap">
                        <button class="copy-btn" data-target="${uid}">Copy</button>
                        <pre id="${uid}">${escapeHtml(data.fixed_code)}</pre>
                    </div>
                </div>
            </div>`;
    }

    if (data.improvements && data.improvements.length > 0) {
        let items = data.improvements.map(i => `<div class="list-item">${escapeHtml(i)}</div>`).join('');
        html += `
            <div class="result-section section-improvements">
                <div class="result-section-header">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
                    Improvements
                </div>
                <div class="result-section-body"><div class="list-items">${items}</div></div>
            </div>`;
    }

    if (data.edge_cases && data.edge_cases.length > 0) {
        let items = data.edge_cases.map(i => `<div class="list-item">${escapeHtml(i)}</div>`).join('');
        html += `
            <div class="result-section section-edge-cases">
                <div class="result-section-header">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"/></svg>
                    Edge Cases
                </div>
                <div class="result-section-body"><div class="list-items">${items}</div></div>
            </div>`;
    }

    return html;
}

function renderStoredMessages() {
    document.querySelectorAll('.assistant-message[data-raw]').forEach(el => {
        const raw = el.getAttribute('data-raw');
        const body = el.querySelector('.debug-result');
        if (!body) return;
        try {
            const data = JSON.parse(raw);
            body.innerHTML = buildDebugResult(data);
        } catch {
            body.textContent = raw;
        }
    });
}

function appendUserMessage(code) {
    const chatArea = document.getElementById('chatArea');
    const emptyState = document.getElementById('emptyState');
    if (emptyState) emptyState.remove();

    const el = document.createElement('div');
    el.className = 'message user-message';
    const initial = (document.querySelector('.user-avatar-sm') || { textContent: '?' }).textContent;
    el.innerHTML = `
        <div class="msg-avatar user-avatar-sm">${initial}</div>
        <div class="msg-body">
            <pre class="code-input">${escapeHtml(code)}</pre>
        </div>`;
    chatArea.appendChild(el);
    return el;
}

function appendLoadingMessage() {
    const chatArea = document.getElementById('chatArea');
    const el = document.createElement('div');
    el.className = 'message assistant-message';
    el.innerHTML = `
        <div class="msg-avatar ai-avatar">
            <svg width="16" height="16" viewBox="0 0 32 32" fill="none">
                <path d="M8 12h4l3 8 3-12 3 8 2-4h1" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        </div>
        <div class="msg-body">
            <div class="loading-indicator">
                <div class="loading-dots"><span></span><span></span><span></span></div>
                Analyzing code...
            </div>
        </div>`;
    chatArea.appendChild(el);
    chatArea.scrollTop = chatArea.scrollHeight;
    return el;
}

function replaceLoadingMessage(el, data) {
    const body = el.querySelector('.msg-body');
    const resultDiv = document.createElement('div');
    resultDiv.className = 'debug-result';
    resultDiv.innerHTML = buildDebugResult(data);
    body.innerHTML = '';
    body.appendChild(resultDiv);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showError(msg) {
    const chatArea = document.getElementById('chatArea');
    const el = document.createElement('div');
    el.className = 'error-toast';
    el.textContent = msg;
    chatArea.appendChild(el);
    chatArea.scrollTop = chatArea.scrollHeight;
    setTimeout(() => el.remove(), 6000);
}

async function submitCode() {
    const input = document.getElementById('codeInput');
    const btn = document.getElementById('sendBtn');
    const language = document.getElementById('languageSelect').value;
    const code = input.value.trim();

    if (!code) return;

    btn.disabled = true;
    input.value = '';
    input.style.height = '';

    appendUserMessage(code);
    const loadingEl = appendLoadingMessage();

    try {
        const res = await fetch('/api/debug/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': CSRF,
            },
            body: JSON.stringify({
                code,
                language,
                conversation_id: activeConversationId,
            }),
        });

        const data = await res.json();

        if (!res.ok) {
            loadingEl.remove();
            showError(data.error || 'Something went wrong.');
            return;
        }

        if (data.conversation_id && data.conversation_id !== activeConversationId) {
            activeConversationId = data.conversation_id;
            window.history.replaceState(null, '', `/c/${activeConversationId}/`);
            addToSidebar(activeConversationId, code.slice(0, 30));
        }

        replaceLoadingMessage(loadingEl, data.result);

    } catch (e) {
        loadingEl.remove();
        showError('Network error. Please try again.');
    } finally {
        btn.disabled = false;
        input.focus();
    }
}

function addToSidebar(id, title) {
    const list = document.getElementById('historyList');
    const empty = list.querySelector('.history-empty');
    if (empty) empty.remove();

    const existing = list.querySelector(`[data-id="${id}"]`);
    if (existing) return;

    const el = document.createElement('a');
    el.href = `/c/${id}/`;
    el.className = 'history-item active';
    el.dataset.id = id;
    el.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
        </svg>
        <span>${escapeHtml(title)}...</span>
        <button class="delete-btn" data-id="${id}" title="Delete">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
        </button>`;

    list.querySelectorAll('.history-item').forEach(i => i.classList.remove('active'));
    list.prepend(el);
}

document.getElementById('sendBtn').addEventListener('click', submitCode);

document.getElementById('codeInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitCode();
    }
});

document.getElementById('codeInput').addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 320) + 'px';
});

document.getElementById('newChatBtn').addEventListener('click', async () => {
    activeConversationId = null;
    window.history.pushState(null, '', '/');
    document.getElementById('chatArea').innerHTML = `
        <div class="empty-state" id="emptyState">
            <div class="empty-icon">
                <svg width="48" height="48" viewBox="0 0 32 32" fill="none">
                    <rect width="32" height="32" rx="8" fill="#10B981" fill-opacity="0.15"/>
                    <path d="M8 12h4l3 8 3-12 3 8 2-4h1" stroke="#10B981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
            </div>
            <h2>Debug Copilot</h2>
            <p>Paste your code below and I'll find the bugs, explain the root cause, and give you a fixed version.</p>
            <div class="capability-list">
                <div class="capability">Detect bugs and logic errors</div>
                <div class="capability">Explain root causes clearly</div>
                <div class="capability">Return clean, fixed code</div>
                <div class="capability">Suggest improvements</div>
            </div>
        </div>`;
    document.querySelectorAll('.history-item').forEach(i => i.classList.remove('active'));
    document.getElementById('codeInput').focus();
});

document.getElementById('historyList').addEventListener('click', async e => {
    const deleteBtn = e.target.closest('.delete-btn');
    if (!deleteBtn) return;

    e.preventDefault();
    e.stopPropagation();

    const id = deleteBtn.dataset.id;
    if (!confirm('Delete this session?')) return;

    const res = await fetch(`/api/delete-conversation/${id}/`, {
        method: 'POST',
        headers: { 'X-CSRFToken': CSRF },
    });

    if (res.ok) {
        const item = document.querySelector(`.history-item[data-id="${id}"]`);
        if (item) item.remove();
        if (String(activeConversationId) === String(id)) {
            document.getElementById('newChatBtn').click();
        }
    }
});

document.addEventListener('click', e => {
    const copyBtn = e.target.closest('.copy-btn');
    if (!copyBtn) return;
    const targetId = copyBtn.dataset.target;
    const pre = document.getElementById(targetId);
    if (!pre) return;
    navigator.clipboard.writeText(pre.textContent).then(() => {
        copyBtn.textContent = 'Copied';
        copyBtn.classList.add('copied');
        setTimeout(() => {
            copyBtn.textContent = 'Copy';
            copyBtn.classList.remove('copied');
        }, 2000);
    });
});

renderStoredMessages();
