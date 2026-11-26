const state = {
  user: null,
  scholarships: [],
  applications: [],
  alerts: [],
  inboxMessages: [],
  activeView: 'discover',
  trackerMode: 'timeline',
  filters: {
    q: '',
    category: 'All',
    noEssay: false,
    urgentOnly: false,
    sort: 'match',
  },
  selectedFile: null,
  pendingActionAfterAuth: null,
  largeText: false,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateReadable(isoDate) {
  if (!isoDate) return 'Open';
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function formatDeadlineBadge(daysLeft, deadlineIso) {
  if (daysLeft < 0) return { text: 'Closed', cls: 'urgency-urgent' };
  if (daysLeft === 0) return { text: '🔥 Due TODAY!', cls: 'urgency-urgent' };
  if (daysLeft <= 7) return { text: `🔥 ${daysLeft}d left • ${formatDateReadable(deadlineIso)}`, cls: 'urgency-urgent' };
  if (daysLeft <= 21) return { text: `⏳ ${daysLeft}d left • ${formatDateReadable(deadlineIso)}`, cls: 'urgency-soon' };
  return { text: `📅 ${daysLeft}d left • ${formatDateReadable(deadlineIso)}`, cls: 'urgency-open' };
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3400);
}

const DEMO_SCHOLARSHIPS = [
  {
    id: 'sch-stem-1',
    title: 'Future Engineers & STEM Innovators Grant',
    provider: 'National Tech & Education Fund',
    category: 'STEM & Tech',
    amount: 2500,
    amountLabel: '$2,500',
    renewable: true,
    essayRequired: false,
    estimatedMinutes: 15,
    effortLevel: 'Quick',
    daysLeft: 12,
    deadline: '2026-12-08',
    matchScore: 92,
    summaryPlain: 'Supports undergraduate students in engineering, computer science, and applied sciences with no essay required.',
    essaySummary: 'No essay required — short profile & transcript check only.',
    eligibilityPlain: ['Enrolled full-time in an accredited college or university', 'Interest or coursework in STEM or engineering'],
    checklistTemplate: ['Confirm enrollment status', 'Review eligibility items', 'Submit quick application'],
    professorTip: 'Highlight hands-on lab work, projects, or coursework even if you are early in your degree.',
    jargonNotes: [{ term: 'Renewable', plain: 'You can apply or qualify again in a following year if you still meet the rules.' }],
    eligibilityChecks: [
      { status: 'pass', label: 'STEM / Engineering friendly' },
      { status: 'pass', label: 'No essay required' },
      { status: 'info', label: 'Undergraduate students' }
    ]
  },
  {
    id: 'sch-access-2',
    title: 'Plain-English Access & Tuition Bridge Award',
    provider: 'Student Opportunity Alliance',
    category: 'No Essay Needed',
    amount: 1500,
    amountLabel: '$1,500',
    renewable: false,
    essayRequired: false,
    estimatedMinutes: 10,
    effortLevel: 'Fast',
    daysLeft: 5,
    deadline: '2026-12-01',
    matchScore: 84,
    summaryPlain: 'Fast-turnaround award aimed at helping students cover books, exam fees, or tuition gaps.',
    essaySummary: 'No long essay — quick eligibility questionnaire.',
    eligibilityPlain: ['Open to current students across majors', 'Submitted before the deadline'],
    checklistTemplate: ['Check deadline countdown', 'Complete short form', 'Save confirmation code'],
    professorTip: 'Apply early so any missing document or detail can be fixed before the final day.',
    jargonNotes: [],
    eligibilityChecks: [
      { status: 'pass', label: 'Open to any major' },
      { status: 'pass', label: '10-minute setup' },
      { status: 'warn', label: 'Due soon' }
    ]
  }
];

function getStaticStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(`sc_static_${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setStaticStorage(key, value) {
  try {
    localStorage.setItem(`sc_static_${key}`, JSON.stringify(value));
  } catch {}
}

function staticApiFallback(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const cleanPath = path.split('?')[0];

  if (cleanPath === '/api/auth/me') {
    return { user: getStaticStorage('user', null) };
  }
  if (cleanPath === '/api/auth/demo' || cleanPath === '/api/auth/login' || cleanPath === '/api/auth/register') {
    const user = body.user || {
      name: 'Maya Lin',
      email: 'maya.lin@example.edu',
      verification: { trustLevel: 'Verified Student' },
      profile: { preferredFontSize: 'normal' }
    };
    setStaticStorage('user', user);
    return { user };
  }
  if (cleanPath === '/api/auth/logout') {
    setStaticStorage('user', null);
    return { ok: true };
  }
  if (cleanPath === '/api/scholarships') {
    const urlObj = new URL(path, 'https://example.local');
    const q = (urlObj.searchParams.get('q') || '').toLowerCase();
    const category = urlObj.searchParams.get('category') || 'All';
    const noEssay = urlObj.searchParams.get('noEssay') === 'true';
    const urgentOnly = urlObj.searchParams.get('urgentOnly') === 'true';
    const sort = urlObj.searchParams.get('sort') || 'match';

    let list = [...DEMO_SCHOLARSHIPS];
    if (q) {
      list = list.filter((s) =>
        `${s.title} ${s.provider} ${s.summaryPlain} ${s.category}`.toLowerCase().includes(q)
      );
    }
    if (category !== 'All') {
      if (category === 'No Essay Needed') list = list.filter((s) => !s.essayRequired);
      else if (category === 'Due Soon') list = list.filter((s) => s.daysLeft <= 14);
      else list = list.filter((s) => s.category === category);
    }
    if (noEssay) list = list.filter((s) => !s.essayRequired);
    if (urgentOnly) list = list.filter((s) => s.daysLeft <= 14);
    if (sort === 'amount') list.sort((a, b) => b.amount - a.amount);
    else if (sort === 'deadline') list.sort((a, b) => a.daysLeft - b.daysLeft);
    else list.sort((a, b) => b.matchScore - a.matchScore);

    return { scholarships: list };
  }
  if (cleanPath === '/api/applications') {
    const apps = getStaticStorage('applications', []);
    if (method === 'POST') {
      const next = [...apps, { id: `app-${Date.now()}`, status: 'Saved', updatedAt: new Date().toISOString(), ...body }];
      setStaticStorage('applications', next);
      return { applications: next, application: next[next.length - 1] };
    }
    return { applications: apps };
  }
  if (cleanPath.startsWith('/api/applications/')) {
    const id = cleanPath.split('/').pop();
    let apps = getStaticStorage('applications', []);
    if (method === 'PATCH' || method === 'PUT') {
      apps = apps.map((a) => (a.id === id ? { ...a, ...body, updatedAt: new Date().toISOString() } : a));
      setStaticStorage('applications', apps);
    }
    return { applications: apps };
  }
  if (cleanPath === '/api/notifications') {
    const apps = getStaticStorage('applications', []);
    const alerts = apps
      .filter((a) => a.status !== 'Submitted' && a.status !== 'Awarded')
      .map((a) => {
        const sch = DEMO_SCHOLARSHIPS.find((s) => s.id === a.scholarshipId) || DEMO_SCHOLARSHIPS[0];
        return {
          title: sch.title,
          amountLabel: sch.amountLabel,
          status: a.status,
          daysLeft: sch.daysLeft
        };
      })
      .filter((x) => x.daysLeft <= 14);
    return { alerts };
  }
  if (cleanPath === '/api/verify/inbox') {
    return { messages: getStaticStorage('inbox', []) };
  }
  return {};
}

async function api(path, options = {}) {
  try {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Request failed');
    }
    return data;
  } catch {
    try {
      return staticApiFallback(path, options) || {};
    } catch {
      return {};
    }
  }
}

function openModal(id) {
  document.getElementById(id)?.classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
}

function switchView(viewName) {
  state.activeView = viewName;
  document.querySelectorAll('.view-section').forEach((sec) => sec.classList.add('hidden'));
  document.getElementById(`view-${viewName}`)?.classList.remove('hidden');

  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.nav === viewName);
  });

  if (viewName === 'tracker') renderTracker();
  if (viewName === 'verify') renderVerifyCenter();
}

async function refreshAll() {
  const me = await api('/api/auth/me');
  state.user = me.user;

  if (state.user?.profile?.preferredFontSize === 'large' && !state.largeText) {
    setLargeText(true, false);
  }

  await Promise.all([loadScholarships(), loadApplications(), loadAlerts(), loadInbox()]);
  renderHeaderAndHero();
  renderDiscover();
  if (state.activeView === 'tracker') renderTracker();
  if (state.activeView === 'verify') renderVerifyCenter();
}

async function loadScholarships() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set('q', state.filters.q);
  if (state.filters.category && state.filters.category !== 'All') {
    params.set('category', state.filters.category);
  }
  if (state.filters.noEssay) params.set('noEssay', 'true');
  if (state.filters.urgentOnly) params.set('urgentOnly', 'true');
  params.set('sort', state.filters.sort);

  const data = await api(`/api/scholarships?${params.toString()}`);
  state.scholarships = data.scholarships || [];
}

async function loadApplications() {
  if (!state.user) {
    state.applications = [];
    return;
  }
  const data = await api('/api/applications');
  state.applications = data.applications || [];
}

async function loadAlerts() {
  if (!state.user) {
    state.alerts = [];
    return;
  }
  const data = await api('/api/notifications');
  state.alerts = data.alerts || [];
}

async function loadInbox() {
  if (!state.user) {
    state.inboxMessages = [];
    return;
  }
  const data = await api('/api/verify/inbox');
  state.inboxMessages = data.messages || [];
}

function getAppForScholarship(schId) {
  return state.applications.find((a) => a.scholarshipId === schId) || null;
}

function renderHeaderAndHero() {
  const userArea = document.getElementById('user-menu-area');
  const trustPill = document.getElementById('hero-trust-pill');
  const verifyDot = document.getElementById('nav-verify-dot');
  const heroTitle = document.getElementById('hero-title');
  const demoBtn = document.getElementById('btn-demo-login');

  document.getElementById('nav-tracker-count').textContent = String(state.applications.length);
  document.getElementById('alert-count').textContent = String(state.alerts.length);
  renderAlertsPopover();

  if (state.user) {
    const trust = state.user.verification?.trustLevel || 'Unverified';
    const isVerified = trust === 'Verified Student';
    const isPartial = trust === 'Partially Verified';

    trustPill.textContent = isVerified
      ? '✅ Verified Student'
      : isPartial
      ? '⏳ Partially Verified'
      : '🔓 Account Unverified';
    trustPill.className = `trust-pill ${
      isVerified ? 'trust-verified' : isPartial ? 'trust-partial' : 'trust-unverified'
    }`;

    verifyDot.className = `verify-dot ${isVerified ? 'verified' : isPartial ? 'partial' : ''}`;
    heroTitle.textContent = `Welcome back, ${state.user.name.split(' ')[0]} — your personalized scholarship plan is ready.`;
    demoBtn.classList.add('hidden');

    userArea.innerHTML = `
      <span class="user-chip" title="${escapeHtml(state.user.email)}">
        <span>${isVerified ? '🛡️' : '🎓'}</span>
        <span>${escapeHtml(state.user.name)}</span>
      </span>
      <button id="btn-logout" class="btn btn-outline btn-sm" type="button">Sign Out</button>
    `;
    document.getElementById('btn-logout').addEventListener('click', handleLogout);
  } else {
    trustPill.textContent = 'Guest Preview';
    trustPill.className = 'trust-pill trust-unverified';
    verifyDot.className = 'verify-dot';
    heroTitle.textContent = 'Find scholarships written in plain English—never miss a deadline.';
    demoBtn.classList.remove('hidden');

    userArea.innerHTML = `
      <button id="btn-open-auth" class="btn btn-secondary btn-sm" type="button">Sign In / Join</button>
    `;
    document.getElementById('btn-open-auth').addEventListener('click', () => openModal('modal-auth'));
  }

  // Hero Stats
  const matchedTotal = state.scholarships
    .filter((s) => s.matchScore >= 70 && s.daysLeft >= 0)
    .reduce((sum, s) => sum + s.amount, 0);
  const submittedCount = state.applications.filter(
    (a) => a.status === 'Submitted' || a.status === 'Awarded'
  ).length;

  document.getElementById('stat-matched-funding').textContent = `$${matchedTotal.toLocaleString()}`;
  document.getElementById('stat-urgent-count').textContent = String(state.alerts.length);
  document.getElementById('stat-tracked-count').textContent = String(state.applications.length);
  document.getElementById('stat-submitted-hint').textContent = `${submittedCount} submitted so far`;
}

function renderAlertsPopover() {
  const body = document.getElementById('alerts-popover-body');
  if (!state.user) {
    body.innerHTML = `<p class="muted">Sign in or try Demo Student to see deadline reminders for your saved scholarships.</p>`;
    return;
  }
  if (state.alerts.length === 0) {
    body.innerHTML = `<p class="muted">You're all caught up! No unsubmitted deadlines in the next 14 days.</p>`;
    return;
  }
  body.innerHTML = state.alerts
    .map(
      (a) => `
      <div class="alert-row">
        <div>
          <strong>${escapeHtml(a.title)}</strong>
          <div class="muted" style="font-size:0.82rem;">${escapeHtml(a.amountLabel)} • Status: ${escapeHtml(a.status)}</div>
        </div>
        <span class="deadline-pill ${a.daysLeft <= 7 ? 'urgency-urgent' : 'urgency-soon'}">
          ${a.daysLeft === 0 ? 'Today!' : `${a.daysLeft}d left`}
        </span>
      </div>
    `
    )
    .join('');
}

function renderDiscover() {
  const grid = document.getElementById('scholarship-grid');
  const summary = document.getElementById('results-summary');
  const resetBtn = document.getElementById('btn-reset-filters');

  const hasFilters =
    Boolean(state.filters.q) ||
    state.filters.category !== 'All' ||
    state.filters.noEssay ||
    state.filters.urgentOnly;

  resetBtn.classList.toggle('hidden', !hasFilters);
  summary.textContent = `Showing ${state.scholarships.length} scholarship${
    state.scholarships.length === 1 ? '' : 's'
  }${state.user ? ' matched to your student profile' : ''}`;

  if (state.scholarships.length === 0) {
    grid.innerHTML = `
      <div class="card empty-state" style="grid-column: 1 / -1;">
        <div class="empty-icon">🔍</div>
        <h3>No scholarships matched those exact filters</h3>
        <p class="muted">Try clearing one filter or searching a broader keyword like "any major" or "tuition".</p>
        <button class="btn btn-primary" id="btn-empty-reset" type="button">Show All Opportunities</button>
      </div>
    `;
    document.getElementById('btn-empty-reset').addEventListener('click', resetFilters);
    return;
  }

  grid.innerHTML = state.scholarships
    .map((s) => {
      const deadlineBadge = formatDeadlineBadge(s.daysLeft, s.deadline);
      const tracked = getAppForScholarship(s.id);

      return `
      <article class="sch-card">
        <div>
          <div class="sch-card-top">
            <span class="deadline-pill ${deadlineBadge.cls}">${escapeHtml(deadlineBadge.text)}</span>
            <span class="match-badge">${s.matchScore}% Match</span>
          </div>

          <div class="sch-provider">${escapeHtml(s.provider)}</div>
          <h3>${escapeHtml(s.title)}</h3>

          <div class="sch-amount-row">
            <span class="sch-amount">${escapeHtml(s.amountLabel)}</span>
            <span class="sch-meta-pill">⏱️ ~${s.estimatedMinutes} mins</span>
            ${s.renewable ? '<span class="sch-meta-pill">♻️ Renewable</span>' : ''}
            ${!s.essayRequired ? '<span class="sch-meta-pill">⚡ No Essay</span>' : ''}
          </div>

          <p class="sch-summary">${escapeHtml(s.summaryPlain)}</p>

          <ul class="eligibility-mini" aria-label="Quick eligibility check">
            ${(s.eligibilityChecks || [])
              .slice(0, 3)
              .map(
                (c) => `
              <li class="elig-${escapeHtml(c.status)}">
                <span aria-hidden="true">${c.status === 'pass' ? '✔' : c.status === 'warn' ? '⚠' : 'ℹ'}</span>
                <span>${escapeHtml(c.label)}</span>
              </li>`
              )
              .join('')}
          </ul>
        </div>

        <div class="sch-card-actions">
          <button class="btn btn-outline btn-sm btn-details" data-open-sch="${escapeHtml(s.id)}" type="button">
            Guide
          </button>
          ${
            tracked
              ? `<button class="btn btn-ghost btn-sm" data-goto-tracker="${escapeHtml(s.id)}" type="button">
                  ✓ ${escapeHtml(tracked.status)}
                </button>`
              : `<button class="btn btn-outline btn-sm" data-track-sch="${escapeHtml(s.id)}" type="button">
                  + Track
                </button>`
          }
          ${
            tracked && (tracked.status === 'Submitted' || tracked.status === 'Awarded')
              ? `<button class="btn btn-secondary btn-sm" data-apply-sch="${escapeHtml(s.id)}" type="button">
                  View Receipt
                </button>`
              : `<button class="btn btn-primary btn-sm" data-apply-sch="${escapeHtml(s.id)}" type="button">
                  Apply Now
                </button>`
          }
        </div>
      </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-open-sch]').forEach((btn) =>
    btn.addEventListener('click', () => openScholarshipModal(btn.dataset.openSch))
  );
  grid.querySelectorAll('[data-track-sch]').forEach((btn) =>
    btn.addEventListener('click', () => handleTrackScholarship(btn.dataset.trackSch))
  );
  grid.querySelectorAll('[data-goto-tracker]').forEach((btn) =>
    btn.addEventListener('click', () => switchView('tracker'))
  );
  grid.querySelectorAll('[data-apply-sch]').forEach((btn) =>
    btn.addEventListener('click', () => openApplyModal(btn.dataset.applySch))
  );
}

function openScholarshipModal(schId) {
  const s = state.scholarships.find((item) => item.id === schId);
  if (!s) return;

  const tracked = getAppForScholarship(s.id);
  const badge = formatDeadlineBadge(s.daysLeft, s.deadline);
  const body = document.getElementById('modal-sch-body');

  body.innerHTML = `
    <span class="deadline-pill ${badge.cls}">${escapeHtml(badge.text)}</span>
    <h2 id="modal-sch-title" style="margin-top:0.55rem;">${escapeHtml(s.title)}</h2>
    <p class="muted">Offered by <strong>${escapeHtml(s.provider)}</strong> • Category: ${escapeHtml(s.category)}</p>

    <div class="detail-strip">
      <div class="detail-box">
        <span>Award Amount</span>
        <strong>${escapeHtml(s.amountLabel)}${s.renewable ? ' / yr' : ''}</strong>
      </div>
      <div class="detail-box">
        <span>Deadline</span>
        <strong>${escapeHtml(formatDateReadable(s.deadline))}</strong>
      </div>
      <div class="detail-box">
        <span>Time Needed</span>
        <strong>~${s.estimatedMinutes} mins (${escapeHtml(s.effortLevel)})</strong>
      </div>
      <div class="detail-box">
        <span>Your Match</span>
        <strong>${s.matchScore}% Match</strong>
      </div>
    </div>

    <h3>In Plain English</h3>
    <p>${escapeHtml(s.summaryPlain)}</p>
    <p><strong>Writing Requirement:</strong> ${escapeHtml(s.essaySummary)}</p>

    <h3>Who Can Apply?</h3>
    <ul>
      ${(s.eligibilityPlain || []).map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
    </ul>

    <h3>What You Will Need (Application Checklist)</h3>
    <ul>
      ${(s.checklistTemplate || []).map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
    </ul>

    <div class="professor-box">
      <strong>🎓 Professor's Tip for Winning This</strong>
      <p style="margin:0.3rem 0 0;">${escapeHtml(s.professorTip)}</p>
    </div>

    ${
      s.jargonNotes && s.jargonNotes.length
        ? `
      <h3>📖 Confusing Terms Explained</h3>
      <div class="jargon-grid">
        ${s.jargonNotes
          .map(
            (j) => `
          <div class="jargon-card">
            <strong>${escapeHtml(j.term)}:</strong> ${escapeHtml(j.plain)}
          </div>
        `
          )
          .join('')}
      </div>
    `
        : ''
    }

    <div class="modal-footer-actions mt-md" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; padding-top:1rem; border-top:1px solid var(--border);">
      ${
        tracked
          ? `
          <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
            <label for="modal-status-select" style="font-weight:700;">My Status:</label>
            <select id="modal-status-select" class="status-select">
              ${['Saved', 'In Progress', 'Submitted', 'Awarded', 'Archived']
                .map((st) => `<option value="${st}" ${tracked.status === st ? 'selected' : ''}>${st}</option>`)
                .join('')}
            </select>
            <button id="modal-goto-tracker" class="btn btn-secondary btn-sm" type="button">Open Checklist in Tracker</button>
          </div>
        `
          : `<button id="modal-track-btn" class="btn btn-outline" type="button">+ Save to Tracker</button>`
      }
      <button id="modal-apply-btn" class="btn btn-primary" type="button">
        ${tracked && (tracked.status === 'Submitted' || tracked.status === 'Awarded') ? '📄 View Submission Receipt' : '🚀 Apply Now Inside App'}
      </button>
    </div>
  `;

  if (tracked) {
    document.getElementById('modal-status-select').addEventListener('change', async (e) => {
      await updateApplication(tracked.id, { status: e.target.value });
      showToast(`Updated status to "${e.target.value}"`);
    });
    document.getElementById('modal-goto-tracker').addEventListener('click', () => {
      closeModal('modal-scholarship');
      switchView('tracker');
    });
  } else {
    document.getElementById('modal-track-btn').addEventListener('click', async () => {
      await handleTrackScholarship(s.id);
      openScholarshipModal(s.id);
    });
  }

  document.getElementById('modal-apply-btn').addEventListener('click', () => {
    closeModal('modal-scholarship');
    openApplyModal(s.id);
  });

  openModal('modal-scholarship');
}

function renderReceiptHtml(sch, app) {
  const sub = app.submission || {};
  const code = sub.confirmationCode || `SC-${app.id.slice(-6).toUpperCase()}`;
  const submittedAt = sub.submittedAt
    ? new Date(sub.submittedAt).toLocaleString()
    : new Date(app.updatedAt || Date.now()).toLocaleString();

  return `
    <span class="trust-pill trust-verified">✅ Application Submitted</span>
    <h2 id="modal-apply-title" style="margin-top:0.55rem;">${escapeHtml(sch.title)}</h2>
    <p class="muted">Offered by <strong>${escapeHtml(sch.provider)}</strong> • Award: <strong>${escapeHtml(sch.amountLabel)}</strong></p>

    <div class="receipt-card">
      <strong>🎉 Your scholarship application has been submitted!</strong>
      <div>Confirmation Receipt ID:</div>
      <div class="receipt-code">${escapeHtml(code)}</div>
      <p class="muted" style="margin:0.4rem 0 0; font-size:0.88rem;">
        Submitted on ${escapeHtml(submittedAt)} • Your tracker status has been updated to <strong>${escapeHtml(app.status)}</strong>.
      </p>
    </div>

    <div class="apply-student-summary">
      <div><span>Applicant</span><strong>${escapeHtml(sub.applicantName || state.user?.name || '')}</strong></div>
      <div><span>Verified Email</span><strong>${escapeHtml(sub.applicantEmail || state.user?.email || '')}</strong></div>
      <div><span>School / ID</span><strong>${escapeHtml(sub.school || state.user?.school || '')} (${escapeHtml(sub.studentIdNumber || state.user?.studentIdNumber || '')})</strong></div>
      <div><span>Attached Document</span><strong>${escapeHtml(sub.attachmentName || 'Verified Student Profile')}</strong></div>
    </div>

    ${
      sub.essayResponse
        ? `<div>
            <strong>Submitted Statement</strong>
            <div class="jargon-card" style="margin-top:0.35rem; white-space:pre-wrap;">${escapeHtml(sub.essayResponse)}</div>
          </div>`
        : ''
    }

    <div style="display:flex; justify-content:flex-end; gap:0.65rem; margin-top:1.1rem;">
      <button id="btn-receipt-tracker" class="btn btn-secondary" type="button">View in My Tracker</button>
      <button id="btn-receipt-done" class="btn btn-primary" type="button">Done</button>
    </div>
  `;
}

function openApplyModal(schId) {
  if (!state.user) {
    state.pendingActionAfterAuth = () => openApplyModal(schId);
    openModal('modal-auth');
    showToast('Sign in or click "Instant Demo Student" to submit your application!');
    return;
  }

  const s = state.scholarships.find((item) => item.id === schId);
  if (!s) return;

  const existing = getAppForScholarship(s.id);
  const body = document.getElementById('modal-apply-body');

  if (existing && (existing.status === 'Submitted' || existing.status === 'Awarded')) {
    body.innerHTML = renderReceiptHtml(s, existing);
    document.getElementById('btn-receipt-tracker').addEventListener('click', () => {
      closeModal('modal-apply');
      switchView('tracker');
    });
    document.getElementById('btn-receipt-done').addEventListener('click', () => {
      closeModal('modal-apply');
    });
    openModal('modal-apply');
    return;
  }

  const trust = state.user.verification?.trustLevel || 'Unverified';
  const badge = formatDeadlineBadge(s.daysLeft, s.deadline);
  let attachedName = state.user.verification?.idCardVerified ? 'unofficial_transcript_verified.pdf' : '';

  body.innerHTML = `
    <span class="deadline-pill ${badge.cls}">${escapeHtml(badge.text)}</span>
    <h2 id="modal-apply-title" style="margin-top:0.55rem;">Apply: ${escapeHtml(s.title)}</h2>
    <p class="muted">${escapeHtml(s.provider)} • Award: <strong>${escapeHtml(s.amountLabel)}</strong> • ~${s.estimatedMinutes} mins</p>

    <div class="apply-student-summary">
      <div><span>Your Name</span><strong>${escapeHtml(state.user.name)}</strong></div>
      <div><span>Email</span><strong>${escapeHtml(state.user.verification?.verifiedEmail || state.user.email)}</strong></div>
      <div><span>School &amp; Degree</span><strong>${escapeHtml(state.user.school)} (${escapeHtml(state.user.profile?.degreeLevel || 'Student')})</strong></div>
      <div><span>Identity Status</span><strong>${trust === 'Verified Student' ? '✅ Verified Student' : escapeHtml(trust)}</strong></div>
    </div>

    ${
      trust !== 'Verified Student'
        ? `<div class="callout callout-tip" style="margin-bottom:0.85rem;">
            <div>
              <strong>Tip:</strong> You can still submit now, or <button id="apply-goto-verify" class="btn-link" type="button">verify your Student ID</button> first to attach a Verified Student badge.
            </div>
          </div>`
        : ''
    }

    <div class="professor-box" style="margin:0.75rem 0;">
      <strong>🎓 Professor's Quick Tip</strong>
      <p style="margin:0.25rem 0 0;">${escapeHtml(s.professorTip)}</p>
    </div>

    <form id="form-apply-scholarship" class="stack-form">
      <label class="field-label" for="apply-essay">
        ${s.essayRequired ? `Your Written Response (${escapeHtml(s.essaySummary)})` : `Short Goal Note (Optional — ${escapeHtml(s.essaySummary)})`}
      </label>
      <textarea
        id="apply-essay"
        rows="5"
        ${s.essayRequired ? 'required minlength="20"' : ''}
        placeholder="${
          s.essayRequired
            ? 'Write in plain, honest language—focus on your story, goals, or community impact...'
            : 'Optional: write 1-2 sentences about how this scholarship will help your classes or supplies...'
        }"
      ></textarea>
      <div class="word-count-row">
        <span>${s.essayRequired ? 'Minimum 20 characters required' : 'No formal essay required!'}</span>
        <span id="apply-word-count">0 words</span>
      </div>

      <label class="field-label" for="apply-file-input">Supporting Document (Unofficial Transcript / Creative Sample)</label>
      <div class="upload-box">
        <input id="apply-file-input" type="file" accept="image/*,.pdf,.doc,.docx" />
        <div class="upload-actions">
          <span id="apply-file-label" class="muted">${attachedName ? `Auto-attached: ${escapeHtml(attachedName)}` : 'No file selected yet'}</span>
          <button id="btn-sample-transcript" class="btn btn-ghost btn-sm" type="button">📄 Attach Sample Transcript (Demo)</button>
        </div>
      </div>

      <label class="field-label" for="apply-recommender">Teacher / Mentor Contact Email (Optional)</label>
      <input id="apply-recommender" type="email" placeholder="e.g. prof.rivera@college.edu" />

      <label class="check-card" style="margin-top:0.5rem;">
        <input id="apply-confirm" type="checkbox" required />
        <span>I confirm that my student information and application details are accurate and ready to submit.</span>
      </label>

      <div id="apply-error" class="form-error hidden"></div>

      <div style="display:flex; justify-content:flex-end; gap:0.65rem; margin-top:0.75rem;">
        <button class="btn btn-ghost" data-close-apply="true" type="button">Cancel</button>
        <button id="btn-submit-application" class="btn btn-primary" type="submit">Submit Scholarship Application</button>
      </div>
    </form>
  `;

  if (document.getElementById('apply-goto-verify')) {
    document.getElementById('apply-goto-verify').addEventListener('click', () => {
      closeModal('modal-apply');
      switchView('verify');
    });
  }

  body.querySelector('[data-close-apply]').addEventListener('click', () => closeModal('modal-apply'));

  const essayInput = document.getElementById('apply-essay');
  const wcEl = document.getElementById('apply-word-count');
  essayInput.addEventListener('input', () => {
    const words = essayInput.value.trim() ? essayInput.value.trim().split(/\s+/).length : 0;
    wcEl.textContent = `${words} word${words === 1 ? '' : 's'}`;
  });

  document.getElementById('apply-file-input').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) {
      attachedName = f.name;
      document.getElementById('apply-file-label').textContent = `Selected: ${f.name}`;
    }
  });

  document.getElementById('btn-sample-transcript').addEventListener('click', () => {
    attachedName = 'unofficial_transcript_2026.pdf';
    document.getElementById('apply-file-label').textContent = `Attached: ${attachedName} (Demo)`;
    showToast('Sample unofficial transcript attached!');
  });

  document.getElementById('form-apply-scholarship').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('apply-error');
    const submitBtn = document.getElementById('btn-submit-application');
    errEl.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
      const res = await api('/api/applications/submit', {
        method: 'POST',
        body: JSON.stringify({
          scholarshipId: s.id,
          essayResponse: essayInput.value,
          attachmentName: attachedName || 'Verified Student Profile',
          recommenderEmail: document.getElementById('apply-recommender').value,
          school: state.user.school,
          confirmTruth: document.getElementById('apply-confirm').checked,
        }),
      });
      await refreshAll();
      body.innerHTML = renderReceiptHtml(s, res.application);
      document.getElementById('btn-receipt-tracker').addEventListener('click', () => {
        closeModal('modal-apply');
        switchView('tracker');
      });
      document.getElementById('btn-receipt-done').addEventListener('click', () => {
        closeModal('modal-apply');
      });
      showToast(`Submitted! Receipt ID: ${res.confirmationCode}`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Scholarship Application';
    }
  });

  openModal('modal-apply');
}

async function handleTrackScholarship(scholarshipId) {
  if (!state.user) {
    state.pendingActionAfterAuth = () => handleTrackScholarship(scholarshipId);
    openModal('modal-auth');
    showToast('Sign in or try Demo Student to track scholarships!');
    return;
  }
  await api('/api/applications', {
    method: 'POST',
    body: JSON.stringify({ scholarshipId, status: 'Saved' }),
  });
  await refreshAll();
  showToast('Added to My Tracker with step-by-step checklist!');
}

async function updateApplication(appId, patch) {
  await api(`/api/applications/${encodeURIComponent(appId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  await Promise.all([loadApplications(), loadAlerts()]);
  renderHeaderAndHero();
  renderDiscover();
  if (state.activeView === 'tracker') renderTracker();
}

async function deleteApplication(appId) {
  await api(`/api/applications/${encodeURIComponent(appId)}`, { method: 'DELETE' });
  await Promise.all([loadApplications(), loadAlerts()]);
  renderHeaderAndHero();
  renderDiscover();
  renderTracker();
  showToast('Removed from tracker.');
}

function renderTracker() {
  const authNotice = document.getElementById('tracker-auth-notice');
  const strip = document.getElementById('tracker-summary-strip');
  const content = document.getElementById('tracker-content');

  document.getElementById('btn-mode-timeline').className =
    state.trackerMode === 'timeline' ? 'btn btn-sm btn-secondary' : 'btn btn-sm btn-ghost';
  document.getElementById('btn-mode-board').className =
    state.trackerMode === 'board' ? 'btn btn-sm btn-secondary' : 'btn btn-sm btn-ghost';

  if (!state.user) {
    authNotice.classList.remove('hidden');
    strip.innerHTML = '';
    content.innerHTML = `
      <div class="card empty-state">
        <div class="empty-icon">📅</div>
        <h3>Your personal deadline calendar lives here</h3>
        <p class="muted">Click "Try Demo Student" or create a free account to organize deadlines, check off documents, and update application statuses.</p>
      </div>
    `;
    return;
  }

  authNotice.classList.add('hidden');

  const counts = { Saved: 0, 'In Progress': 0, Submitted: 0, Awarded: 0 };
  let totalPotential = 0;
  for (const app of state.applications) {
    if (counts[app.status] !== undefined) counts[app.status] += 1;
    if (app.scholarship && app.status !== 'Archived') totalPotential += app.scholarship.amount;
  }

  strip.innerHTML = `
    <div class="tracker-mini-stat"><span>Saved</span><strong>${counts.Saved}</strong></div>
    <div class="tracker-mini-stat"><span>In Progress</span><strong>${counts['In Progress']}</strong></div>
    <div class="tracker-mini-stat"><span>Submitted</span><strong>${counts.Submitted}</strong></div>
    <div class="tracker-mini-stat"><span>Potential Total</span><strong>$${totalPotential.toLocaleString()}</strong></div>
  `;

  if (state.applications.length === 0) {
    content.innerHTML = `
      <div class="card empty-state">
        <div class="empty-icon">🌱</div>
        <h3>No scholarships tracked yet</h3>
        <p class="muted">Head over to Discover and click <strong>+ Track</strong> on any scholarship that catches your eye.</p>
        <button class="btn btn-primary" id="btn-back-discover" type="button">Browse Scholarships</button>
      </div>
    `;
    document.getElementById('btn-back-discover').addEventListener('click', () => switchView('discover'));
    return;
  }

  if (state.trackerMode === 'board') {
    const columns = ['Saved', 'In Progress', 'Submitted', 'Awarded'];
    content.innerHTML = `
      <div class="board-grid">
        ${columns
          .map((col) => {
            const colApps = state.applications.filter((a) => a.status === col);
            return `
            <div class="board-col">
              <div class="board-col-head">
                <span>${escapeHtml(col)}</span>
                <span class="pill-count">${colApps.length}</span>
              </div>
              ${
                colApps.length === 0
                  ? `<p class="muted" style="font-size:0.85rem;">Nothing in ${escapeHtml(col)} yet.</p>`
                  : colApps
                      .map((app) => {
                        const sch = app.scholarship;
                        const badge = formatDeadlineBadge(sch?.daysLeft ?? 99, sch?.deadline);
                        const doneCount = (app.checklist || []).filter((c) => c.done).length;
                        const totalCount = (app.checklist || []).length;
                        return `
                        <div class="board-mini-card">
                          <span class="deadline-pill ${badge.cls}" style="font-size:0.74rem;">${escapeHtml(badge.text)}</span>
                          <h4 style="margin-top:0.45rem;">${escapeHtml(sch?.title || 'Scholarship')}</h4>
                          <div class="muted" style="font-size:0.84rem; margin-bottom:0.5rem;">
                            ${escapeHtml(sch?.amountLabel || '')} • ${doneCount}/${totalCount} steps done
                          </div>
                          <select class="status-select" style="width:100%; font-size:0.84rem;" data-app-status="${escapeHtml(app.id)}">
                            ${['Saved', 'In Progress', 'Submitted', 'Awarded', 'Archived']
                              .map((st) => `<option value="${st}" ${app.status === st ? 'selected' : ''}>Move to: ${st}</option>`)
                              .join('')}
                          </select>
                        </div>
                      `;
                      })
                      .join('')
              }
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  } else {
    content.innerHTML = `
      <div class="tracker-list">
        ${state.applications
          .map((app) => {
            const sch = app.scholarship;
            const badge = formatDeadlineBadge(sch?.daysLeft ?? 99, sch?.deadline);
            const checklist = app.checklist || [];
            const doneCount = checklist.filter((c) => c.done).length;
            const pct = checklist.length ? Math.round((doneCount / checklist.length) * 100) : 0;

            return `
            <article class="tracker-card">
              <div class="tracker-card-header">
                <div>
                  <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap; margin-bottom:0.35rem;">
                    <span class="deadline-pill ${badge.cls}">${escapeHtml(badge.text)}</span>
                    <span class="sch-meta-pill">${escapeHtml(sch?.amountLabel || '')}</span>
                    <span class="muted" style="font-size:0.84rem;">${escapeHtml(sch?.provider || '')}</span>
                  </div>
                  <h3>${escapeHtml(sch?.title || 'Scholarship')}</h3>
                </div>

                <div class="status-controls">
                  <label class="sr-only" for="status-${escapeHtml(app.id)}">Application status</label>
                  <select id="status-${escapeHtml(app.id)}" class="status-select status-${escapeHtml(app.status)}" data-app-status="${escapeHtml(app.id)}">
                    ${['Saved', 'In Progress', 'Submitted', 'Awarded', 'Archived']
                      .map((st) => `<option value="${st}" ${app.status === st ? 'selected' : ''}>${st}</option>`)
                      .join('')}
                  </select>
                  <button class="btn btn-outline btn-sm" data-open-guide="${escapeHtml(sch?.id || '')}" type="button">Guide</button>
                  <button class="btn ${app.status === 'Submitted' || app.status === 'Awarded' ? 'btn-secondary' : 'btn-primary'} btn-sm" data-tracker-apply="${escapeHtml(sch?.id || '')}" type="button">
                    ${app.status === 'Submitted' || app.status === 'Awarded' ? 'Receipt' : 'Apply Now'}
                  </button>
                  <button class="btn btn-ghost btn-sm" data-remove-app="${escapeHtml(app.id)}" type="button" title="Remove from tracker">✕</button>
                </div>
              </div>

              <div class="progress-row">
                <div class="progress-track" aria-label="Checklist completion ${pct}%">
                  <div class="progress-fill" style="width:${pct}%"></div>
                </div>
                <strong style="font-size:0.86rem;">${doneCount} of ${checklist.length} steps done</strong>
              </div>

              <div class="tracker-details-grid">
                <div>
                  <strong style="display:block; margin-bottom:0.45rem; font-size:0.9rem;">Step-by-Step Checklist</strong>
                  <div class="checklist-items">
                    ${checklist
                      .map(
                        (item) => `
                      <label class="checklist-item ${item.done ? 'is-done' : ''}">
                        <input type="checkbox" ${item.done ? 'checked' : ''} data-toggle-app="${escapeHtml(app.id)}" data-toggle-chk="${escapeHtml(item.id)}" />
                        <span>${escapeHtml(item.label)}</span>
                      </label>
                    `
                      )
                      .join('')}
                  </div>
                </div>

                <div>
                  <label class="field-label" for="notes-${escapeHtml(app.id)}" style="margin-top:0;">Personal Notes &amp; Reminders</label>
                  <textarea id="notes-${escapeHtml(app.id)}" class="notes-box" placeholder="Jot down essay ideas, recommender emails, or login hints..." data-notes-app="${escapeHtml(app.id)}">${escapeHtml(app.notes || '')}</textarea>
                  <div class="reminder-pills">
                    ${[7, 3, 1]
                      .map((day) => {
                        const active = (app.reminderDays || []).includes(day);
                        return `
                        <label class="reminder-pill">
                          <input type="checkbox" ${active ? 'checked' : ''} data-rem-app="${escapeHtml(app.id)}" data-rem-day="${day}" />
                          <span>Remind ${day}d before</span>
                        </label>
                      `;
                      })
                      .join('')}
                  </div>
                </div>
              </div>
            </article>
          `;
          })
          .join('')}
      </div>
    `;
  }

  content.querySelectorAll('[data-app-status]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await updateApplication(sel.dataset.appStatus, { status: sel.value });
      showToast(`Status updated to "${sel.value}"`);
    });
  });

  content.querySelectorAll('[data-toggle-app]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      await updateApplication(cb.dataset.toggleApp, { toggleChecklistId: cb.dataset.toggleChk });
    });
  });

  content.querySelectorAll('[data-notes-app]').forEach((ta) => {
    ta.addEventListener('blur', async () => {
      const app = state.applications.find((a) => a.id === ta.dataset.notesApp);
      if (app && app.notes !== ta.value) {
        await updateApplication(app.id, { notes: ta.value });
        showToast('Notes saved.');
      }
    });
  });

  content.querySelectorAll('[data-rem-app]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const appId = cb.dataset.remApp;
      const day = Number(cb.dataset.remDay);
      const app = state.applications.find((a) => a.id === appId);
      if (!app) return;
      const next = new Set(app.reminderDays || []);
      if (cb.checked) next.add(day);
      else next.delete(day);
      await updateApplication(appId, { reminderDays: Array.from(next).sort((a, b) => b - a) });
      showToast('Reminder preference updated.');
    });
  });

  content.querySelectorAll('[data-open-guide]').forEach((btn) =>
    btn.addEventListener('click', () => openScholarshipModal(btn.dataset.openGuide))
  );
  content.querySelectorAll('[data-tracker-apply]').forEach((btn) =>
    btn.addEventListener('click', () => openApplyModal(btn.dataset.trackerApply))
  );
  content.querySelectorAll('[data-remove-app]').forEach((btn) =>
    btn.addEventListener('click', () => deleteApplication(btn.dataset.removeApp))
  );
}

function renderVerifyCenter() {
  const guestGate = document.getElementById('verify-guest-gate');
  const workspace = document.getElementById('verify-workspace');

  if (!state.user) {
    guestGate.classList.remove('hidden');
    workspace.classList.add('hidden');
    return;
  }

  guestGate.classList.add('hidden');
  workspace.classList.remove('hidden');

  const v = state.user.verification || {};
  const trust = v.trustLevel || 'Unverified';
  const shield = document.getElementById('verify-shield-badge');
  const heading = document.getElementById('verify-status-heading');

  heading.textContent =
    trust === 'Verified Student'
      ? `Verified Student (${state.user.school})`
      : trust === 'Partially Verified'
      ? 'Almost Done — Complete 1 Remaining Step'
      : 'Unverified Account — Let’s Confirm Your Student Status';

  shield.textContent = trust;
  shield.className = `trust-pill ${
    trust === 'Verified Student'
      ? 'trust-verified'
      : trust === 'Partially Verified'
      ? 'trust-partial'
      : 'trust-unverified'
  }`;

  const stepEmailBox = document.getElementById('step-email-box');
  const stepEmailDesc = document.getElementById('step-email-desc');
  const tagEmail = document.getElementById('tag-email-verified');
  stepEmailBox.classList.toggle('done', Boolean(v.emailVerified));
  stepEmailDesc.textContent = v.emailVerified
    ? `Confirmed: ${v.verifiedEmail}`
    : 'Pending 6-digit OTP confirmation';
  tagEmail.textContent = v.emailVerified ? '✔ Verified' : 'Required';
  tagEmail.classList.toggle('done', Boolean(v.emailVerified));

  const stepIdBox = document.getElementById('step-id-box');
  const stepIdDesc = document.getElementById('step-id-desc');
  const tagId = document.getElementById('tag-id-verified');
  stepIdBox.classList.toggle('done', Boolean(v.idCardVerified));
  stepIdDesc.textContent = v.idCardVerified
    ? `Verified (${v.idFileName})`
    : 'Pending document fingerprint';
  tagId.textContent = v.idCardVerified ? '✔ Verified' : 'Required';
  tagId.classList.toggle('done', Boolean(v.idCardVerified));

  // Pre-fill inputs
  const emailInput = document.getElementById('input-academic-email');
  if (!emailInput.value) emailInput.value = v.verifiedEmail || state.user.email || '';
  document.getElementById('input-school-name').value = state.user.school || '';
  document.getElementById('input-student-id').value = state.user.studentIdNumber || '';

  const fpBox = document.getElementById('id-fingerprint-box');
  if (v.idCardVerified && v.idDocHash) {
    fpBox.classList.remove('hidden');
    document.getElementById('id-fingerprint-value').textContent = `${v.idDocHash} (${v.idFileName})`;
  } else {
    fpBox.classList.add('hidden');
  }

  // Campus inbox preview
  const inboxList = document.getElementById('campus-inbox-list');
  if (!state.inboxMessages.length) {
    inboxList.innerHTML = `<p class="muted">Click "Send 6-Digit Code" above to see your verification email arrive here.</p>`;
  } else {
    inboxList.innerHTML = state.inboxMessages
      .map(
        (m) => `
      <div class="inbox-msg">
        <div class="inbox-msg-top">
          <strong>${escapeHtml(m.subject)}</strong>
          <button class="btn btn-sm btn-outline" data-fill-otp="${escapeHtml(m.code)}" type="button">Auto-fill ${escapeHtml(m.code)}</button>
        </div>
        <div class="muted" style="margin-top:0.25rem;">To: ${escapeHtml(m.to)} — ${escapeHtml(m.preview)}</div>
      </div>
    `
      )
      .join('');
    inboxList.querySelectorAll('[data-fill-otp]').forEach((btn) =>
      btn.addEventListener('click', () => {
        document.getElementById('input-otp-code').value = btn.dataset.fillOtp;
        showToast(`Filled code ${btn.dataset.fillOtp}. Click Verify Code!`);
      })
    );
  }

  // Security Log
  const logList = document.getElementById('security-log-list');
  logList.innerHTML = (state.user.securityLog || [])
    .map(
      (entry) => `
      <li>
        <span>${escapeHtml(entry.event)}</span>
        <span class="muted">${new Date(entry.timestamp).toLocaleString()} • <strong>${escapeHtml(entry.status)}</strong></span>
      </li>
    `
    )
    .join('');
}

async function handleDemoLogin() {
  await api('/api/auth/demo', { method: 'POST', body: '{}' });
  closeModal('modal-auth');
  await refreshAll();
  showToast('Signed in as Maya Lin (Verified Demo Student)!');
  if (state.pendingActionAfterAuth) {
    const fn = state.pendingActionAfterAuth;
    state.pendingActionAfterAuth = null;
    await fn();
  }
}

async function handleLogout() {
  await api('/api/auth/logout', { method: 'POST', body: '{}' });
  state.user = null;
  state.applications = [];
  state.alerts = [];
  state.inboxMessages = [];
  await refreshAll();
  showToast('Signed out safely.');
}

function resetFilters() {
  state.filters = { q: '', category: 'All', noEssay: false, urgentOnly: false, sort: 'match' };
  document.getElementById('search-input').value = '';
  document.getElementById('sort-select').value = 'match';
  document.querySelectorAll('#category-chips .chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.cat === 'All');
  });
  loadScholarships().then(renderDiscover);
}

function setLargeText(enabled, persist = true) {
  state.largeText = enabled;
  document.documentElement.classList.toggle('large-text', enabled);
  const btn = document.getElementById('btn-font-toggle');
  btn.setAttribute('aria-pressed', String(enabled));
  btn.classList.toggle('btn-secondary', enabled);
  btn.classList.toggle('btn-ghost', !enabled);
  if (persist && state.user) {
    api('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({ preferredFontSize: enabled ? 'large' : 'normal' }),
    }).catch(() => {});
  }
}

function wireEvents() {
  // Navigation
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', () => switchView(el.dataset.nav));
  });

  // Modal close buttons & backdrop click
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd) bd.classList.add('hidden');
    });
  });

  // Accessibility font toggle
  document.getElementById('btn-font-toggle').addEventListener('click', () => {
    setLargeText(!state.largeText, true);
    showToast(state.largeText ? 'Larger reading text enabled.' : 'Standard text size restored.');
  });

  // Alerts popover
  const alertsPop = document.getElementById('alerts-popover');
  document.getElementById('btn-alerts').addEventListener('click', () => {
    alertsPop.classList.toggle('hidden');
  });
  document.getElementById('btn-close-alerts').addEventListener('click', () => {
    alertsPop.classList.add('hidden');
  });

  // Hero buttons
  document.getElementById('btn-demo-login').addEventListener('click', handleDemoLogin);
  document.getElementById('btn-modal-demo').addEventListener('click', handleDemoLogin);
  document.getElementById('btn-verify-demo').addEventListener('click', handleDemoLogin);
  document.getElementById('btn-open-jargon').addEventListener('click', () => openModal('modal-jargon'));
  document.getElementById('btn-tracker-signin').addEventListener('click', () => openModal('modal-auth'));
  document.getElementById('btn-verify-signin').addEventListener('click', () => openModal('modal-auth'));

  document.getElementById('btn-open-wizard').addEventListener('click', () => {
    if (state.user?.profile) {
      document.getElementById('wiz-degree').value = state.user.profile.degreeLevel || 'Undergraduate';
      document.getElementById('wiz-field').value = state.user.profile.fieldOfStudy || 'Any Major';
      document.getElementById('wiz-gpa').value = state.user.profile.gpa ?? 3.2;
      document.getElementById('wiz-firstgen').checked = Boolean(state.user.profile.firstGen);
      document.getElementById('wiz-need').checked = Boolean(state.user.profile.financialNeed);
      document.getElementById('wiz-intl').checked = Boolean(state.user.profile.international);
    }
    openModal('modal-wizard');
  });

  // Wizard submit
  document.getElementById('form-wizard').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.user) {
      closeModal('modal-wizard');
      openModal('modal-auth');
      showToast('Create a quick account or click Demo Student to save your match profile!');
      return;
    }
    await api('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({
        degreeLevel: document.getElementById('wiz-degree').value,
        fieldOfStudy: document.getElementById('wiz-field').value,
        gpa: Number(document.getElementById('wiz-gpa').value),
        firstGen: document.getElementById('wiz-firstgen').checked,
        financialNeed: document.getElementById('wiz-need').checked,
        international: document.getElementById('wiz-intl').checked,
      }),
    });
    closeModal('modal-wizard');
    await refreshAll();
    showToast('Updated your match scores based on your profile!');
  });

  // Search & filters
  let searchTimer = null;
  document.getElementById('search-input').addEventListener('input', (e) => {
    state.filters.q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadScholarships().then(renderDiscover), 160);
  });

  document.getElementById('sort-select').addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    loadScholarships().then(renderDiscover);
  });

  document.getElementById('btn-reset-filters').addEventListener('click', resetFilters);

  document.querySelectorAll('#category-chips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (chip.dataset.toggle === 'noEssay') {
        state.filters.noEssay = !state.filters.noEssay;
        chip.classList.toggle('active', state.filters.noEssay);
      } else if (chip.dataset.toggle === 'urgentOnly') {
        state.filters.urgentOnly = !state.filters.urgentOnly;
        chip.classList.toggle('active', state.filters.urgentOnly);
      } else if (chip.dataset.cat) {
        state.filters.category = chip.dataset.cat;
        document.querySelectorAll('#category-chips .chip[data-cat]').forEach((c) => {
          c.classList.toggle('active', c.dataset.cat === state.filters.category);
        });
      }
      loadScholarships().then(renderDiscover);
    });
  });

  // Tracker display mode
  document.getElementById('btn-mode-timeline').addEventListener('click', () => {
    state.trackerMode = 'timeline';
    renderTracker();
  });
  document.getElementById('btn-mode-board').addEventListener('click', () => {
    state.trackerMode = 'board';
    renderTracker();
  });

  // Auth modal tabs & forms
  const tabSignIn = document.getElementById('tab-signin');
  const tabRegister = document.getElementById('tab-register');
  const formLogin = document.getElementById('form-login');
  const formReg = document.getElementById('form-register');

  tabSignIn.addEventListener('click', () => {
    tabSignIn.classList.add('active');
    tabRegister.classList.remove('active');
    formLogin.classList.remove('hidden');
    formReg.classList.add('hidden');
  });
  tabRegister.addEventListener('click', () => {
    tabRegister.classList.add('active');
    tabSignIn.classList.remove('active');
    formReg.classList.remove('hidden');
    formLogin.classList.add('hidden');
  });

  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('login-error');
    errEl.classList.add('hidden');
    try {
      await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: document.getElementById('login-email').value,
          password: document.getElementById('login-password').value,
        }),
      });
      closeModal('modal-auth');
      await refreshAll();
      showToast('Welcome back!');
      if (state.pendingActionAfterAuth) {
        const fn = state.pendingActionAfterAuth;
        state.pendingActionAfterAuth = null;
        await fn();
      }
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  formReg.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('reg-error');
    errEl.classList.add('hidden');
    try {
      await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('reg-name').value,
          email: document.getElementById('reg-email').value,
          school: document.getElementById('reg-school').value,
          password: document.getElementById('reg-password').value,
        }),
      });
      closeModal('modal-auth');
      await refreshAll();
      showToast('Account created! Verify your student ID anytime for full trust badge.');
      if (state.pendingActionAfterAuth) {
        const fn = state.pendingActionAfterAuth;
        state.pendingActionAfterAuth = null;
        await fn();
      }
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  // Verify Center: Email OTP Request & Confirm
  document.getElementById('form-email-request').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const academicEmail = document.getElementById('input-academic-email').value;
      const res = await api('/api/verify/email/request', {
        method: 'POST',
        body: JSON.stringify({ academicEmail }),
      });
      await loadInbox();
      renderVerifyCenter();
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('form-email-confirm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const code = document.getElementById('input-otp-code').value;
      await api('/api/verify/email/confirm', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      document.getElementById('input-otp-code').value = '';
      await refreshAll();
      showToast('Academic email confirmed! 🎉');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Verify Center: Student ID file upload & Demo Sample ID
  document.getElementById('input-id-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.selectedFile = {
        fileName: file.name,
        contentBase64: String(reader.result || '').slice(0, 8000),
      };
      document.getElementById('selected-file-label').textContent = `Selected: ${file.name}`;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('btn-sample-id').addEventListener('click', () => {
    state.selectedFile = {
      fileName: 'sample_campus_id_2026.png',
      contentBase64: 'DEMO_VERIFIED_CAMPUS_ID_PAYLOAD',
    };
    document.getElementById('selected-file-label').textContent = 'Selected: sample_campus_id_2026.png (Demo)';
    showToast('Attached sample Student ID card! Click "Verify My Student ID".');
  });

  document.getElementById('form-id-verify').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.selectedFile) {
      showToast('Please choose an ID file or click "Use Sample Student ID (Demo)".');
      return;
    }
    try {
      const res = await api('/api/verify/id-card', {
        method: 'POST',
        body: JSON.stringify({
          school: document.getElementById('input-school-name').value,
          studentIdNumber: document.getElementById('input-student-id').value,
          fileName: state.selectedFile.fileName,
          contentBase64: state.selectedFile.contentBase64,
        }),
      });
      await refreshAll();
      showToast(`Student ID verified! Fingerprint: ${res.docHash}`);
    } catch (err) {
      showToast(err.message);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  wireEvents();
  refreshAll().catch((err) => {
    console.error(err);
    showToast('Could not connect to ScholarCompass server.');
  });
});
