const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { JsonStore } = require('./lib/store');
const {
  SESSION_TTL_MS,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  generateOtpCode,
  isAcademicEmail,
  fingerprintDocument,
  parseCookies,
} = require('./lib/security');
const { scoreScholarshipForUser } = require('./lib/matcher');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const VALID_STATUSES = ['Saved', 'In Progress', 'Submitted', 'Awarded', 'Archived'];

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function makeSessionCookie(token, clear = false) {
  const maxAge = clear ? 0 : Math.floor(SESSION_TTL_MS / 1000);
  const value = clear ? '' : encodeURIComponent(token);
  return `sc_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

function recalcTrustLevel(user) {
  const v = user.verification;
  if (v.emailVerified && v.idCardVerified) {
    v.trustLevel = 'Verified Student';
    v.verifiedAt = v.verifiedAt || new Date().toISOString();
  } else if (v.emailVerified || v.idCardVerified) {
    v.trustLevel = 'Partially Verified';
  } else {
    v.trustLevel = 'Unverified';
  }
}

function appendSecurityLog(user, event, status = 'Info') {
  user.securityLog.unshift({
    id: `log-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    event,
    status,
  });
  user.securityLog = user.securityLog.slice(0, 20);
}

function createApp(options = {}) {
  const dbPath = options.dbPath || path.join(__dirname, 'data', 'db.json');
  const publicDir = options.publicDir || path.join(__dirname, 'public');
  const store = new JsonStore(dbPath);

  function getAuthUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : null;
    const token = cookies.sc_session || bearer;
    const payload = verifySessionToken(token);
    if (!payload) return null;
    return store.getUserById(payload.uid);
  }

  function serveStatic(reqPath, res) {
    const safePath = reqPath === '/' ? '/index.html' : reqPath;
    const resolved = path.normalize(path.join(publicDir, safePath));
    if (!resolved.startsWith(publicDir)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.readFile(resolved, (err, content) => {
      if (err) {
        if (err.code === 'ENOENT') {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        res.writeHead(500);
        res.end('Server Error');
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(content);
    });
  }

  async function handleRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    try {
      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'ScholarCompass' });
      }

      // Auth: current user
      if (method === 'GET' && pathname === '/api/auth/me') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 200, { user: null });
        return sendJson(res, 200, { user: store.getPublicUser(user) });
      }

      // Auth: Demo 1-click login for Hackathon judges
      if (method === 'POST' && pathname === '/api/auth/demo') {
        const demoUser = store.getUserByEmail('maya.lin@stateuniversity.edu');
        if (!demoUser) return sendJson(res, 404, { error: 'Demo user not found.' });
        const token = signSessionToken(demoUser.id);
        appendSecurityLog(demoUser, 'Signed in via Demo Student Mode', 'Success');
        store.save();
        return sendJson(
          res,
          200,
          { user: store.getPublicUser(demoUser), token },
          { 'Set-Cookie': makeSessionCookie(token) }
        );
      }

      // Auth: Register new student
      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const school = String(body.school || '').trim() || 'Independent / Prospective Student';
        const studentIdNumber = String(body.studentIdNumber || '').trim();

        if (name.length < 2) {
          return sendJson(res, 400, { error: 'Please enter your full name (at least 2 characters).' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return sendJson(res, 400, { error: 'Please enter a valid email address.' });
        }
        if (password.length < 6) {
          return sendJson(res, 400, { error: 'Please choose a password of at least 6 characters.' });
        }
        if (store.getUserByEmail(email)) {
          return sendJson(res, 409, { error: 'An account with that email already exists. Try signing in instead.' });
        }

        const nowIso = new Date().toISOString();
        const newUser = {
          id: store.createId('usr'),
          name,
          email,
          passwordHash: hashPassword(password),
          school,
          studentIdNumber: studentIdNumber || `STU-${Math.floor(100000 + Math.random() * 900000)}`,
          profile: {
            degreeLevel: body.degreeLevel || 'Undergraduate',
            fieldOfStudy: body.fieldOfStudy || 'Any Major',
            gpa: Number(body.gpa ?? 3.2),
            firstGen: Boolean(body.firstGen),
            financialNeed: Boolean(body.financialNeed ?? true),
            international: Boolean(body.international),
            preferredFontSize: 'normal',
          },
          verification: {
            emailVerified: false,
            verifiedEmail: null,
            idCardVerified: false,
            idFileName: null,
            idDocHash: null,
            verifiedAt: null,
            trustLevel: 'Unverified',
          },
          securityLog: [
            {
              id: store.createId('log'),
              timestamp: nowIso,
              event: 'Account created with salted scrypt password protection',
              status: 'Success',
            },
          ],
          createdAt: nowIso,
        };

        store.data.users.push(newUser);
        store.save();

        const token = signSessionToken(newUser.id);
        return sendJson(
          res,
          201,
          { user: store.getPublicUser(newUser), token },
          { 'Set-Cookie': makeSessionCookie(token) }
        );
      }

      // Auth: Login
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const user = store.getUserByEmail(email);

        if (!user || !verifyPassword(password, user.passwordHash)) {
          return sendJson(res, 401, { error: 'Email or password did not match. Please check and try again.' });
        }

        const token = signSessionToken(user.id);
        appendSecurityLog(user, 'Signed in with verified password', 'Success');
        store.save();

        return sendJson(
          res,
          200,
          { user: store.getPublicUser(user), token },
          { 'Set-Cookie': makeSessionCookie(token) }
        );
      }

      // Auth: Logout
      if (method === 'POST' && pathname === '/api/auth/logout') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': makeSessionCookie('', true) }
        );
      }

      // Profile update (wizard / accessibility preferences)
      if (method === 'PUT' && pathname === '/api/profile') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

        const body = await readJsonBody(req);
        if (body.name && String(body.name).trim().length >= 2) {
          user.name = String(body.name).trim();
        }
        if (body.school !== undefined) {
          user.school = String(body.school).trim() || user.school;
        }
        if (body.studentIdNumber !== undefined) {
          user.studentIdNumber = String(body.studentIdNumber).trim() || user.studentIdNumber;
        }
        user.profile = {
          ...user.profile,
          ...(body.degreeLevel ? { degreeLevel: String(body.degreeLevel) } : {}),
          ...(body.fieldOfStudy ? { fieldOfStudy: String(body.fieldOfStudy) } : {}),
          ...(body.gpa !== undefined ? { gpa: Math.max(0, Math.min(4.0, Number(body.gpa) || 0)) } : {}),
          ...(body.firstGen !== undefined ? { firstGen: Boolean(body.firstGen) } : {}),
          ...(body.financialNeed !== undefined ? { financialNeed: Boolean(body.financialNeed) } : {}),
          ...(body.international !== undefined ? { international: Boolean(body.international) } : {}),
          ...(body.preferredFontSize ? { preferredFontSize: body.preferredFontSize === 'large' ? 'large' : 'normal' } : {}),
        };
        store.save();
        return sendJson(res, 200, { user: store.getPublicUser(user) });
      }

      // Verification Step 1: Request 6-digit OTP for academic email
      if (method === 'POST' && pathname === '/api/verify/email/request') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

        const body = await readJsonBody(req);
        const academicEmail = String(body.academicEmail || user.email || '').trim().toLowerCase();
        if (!isAcademicEmail(academicEmail)) {
          return sendJson(res, 400, {
            error:
              'Please enter a school or university email (e.g., ending in .edu, .ac.uk, .edu.in, or your college domain).',
          });
        }

        const code = generateOtpCode();
        const expiresAt = Date.now() + 10 * 60 * 1000;
        store.data.pendingOtps[user.id] = {
          code,
          email: academicEmail,
          expiresAt,
          attempts: 0,
        };

        const inboxEntry = {
          id: store.createId('msg'),
          to: academicEmail,
          subject: `ScholarCompass Verification Code: ${code}`,
          preview: `Hi ${user.name}, enter ${code} to confirm your student status. Expires in 10 minutes.`,
          code,
          sentAt: new Date().toISOString(),
        };
        store.data.inboxMessages[user.id] = [
          inboxEntry,
          ...(store.data.inboxMessages[user.id] || []),
        ].slice(0, 5);

        appendSecurityLog(user, `Sent 6-digit verification code to ${academicEmail}`, 'Pending');
        store.save();

        return sendJson(res, 200, {
          ok: true,
          message: `We sent a 6-digit code to ${academicEmail}.`,
          demoInboxPreview: inboxEntry,
        });
      }

      // Verification Step 1b: Confirm 6-digit OTP
      if (method === 'POST' && pathname === '/api/verify/email/confirm') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

        const body = await readJsonBody(req);
        const code = String(body.code || '').trim();
        const pending = store.data.pendingOtps[user.id];

        if (!pending) {
          return sendJson(res, 400, { error: 'No verification code is active. Please request a new code.' });
        }
        if (Date.now() > pending.expiresAt) {
          delete store.data.pendingOtps[user.id];
          store.save();
          return sendJson(res, 400, { error: 'That verification code expired. Please request a fresh code.' });
        }
        pending.attempts += 1;
        if (pending.attempts > 5) {
          delete store.data.pendingOtps[user.id];
          store.save();
          return sendJson(res, 429, { error: 'Too many incorrect attempts. Please request a new code.' });
        }
        if (code !== pending.code) {
          store.save();
          return sendJson(res, 400, { error: 'That 6-digit code did not match. Please double-check your inbox.' });
        }

        user.verification.emailVerified = true;
        user.verification.verifiedEmail = pending.email;
        recalcTrustLevel(user);
        delete store.data.pendingOtps[user.id];
        appendSecurityLog(user, `Verified academic email ${pending.email}`, 'Verified');
        store.save();

        return sendJson(res, 200, {
          ok: true,
          user: store.getPublicUser(user),
        });
      }

      // Verification: Get simulated campus inbox messages for demo usability
      if (method === 'GET' && pathname === '/api/verify/inbox') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });
        return sendJson(res, 200, { messages: store.data.inboxMessages[user.id] || [] });
      }

      // Verification Step 2: Upload / Verify Student ID card
      if (method === 'POST' && pathname === '/api/verify/id-card') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

        const body = await readJsonBody(req);
        const fileName = String(body.fileName || '').trim();
        const studentIdNumber = String(body.studentIdNumber || user.studentIdNumber || '').trim();
        const school = String(body.school || user.school || '').trim();
        const contentBase64 = String(body.contentBase64 || '');

        if (!fileName) {
          return sendJson(res, 400, { error: 'Please attach a Student ID photo/PDF or choose Sample ID.' });
        }
        if (studentIdNumber.length < 3) {
          return sendJson(res, 400, { error: 'Please enter your Student ID number (at least 3 characters).' });
        }

        const docHash = fingerprintDocument(fileName, contentBase64);
        user.school = school || user.school;
        user.studentIdNumber = studentIdNumber;
        user.verification.idCardVerified = true;
        user.verification.idFileName = fileName;
        user.verification.idDocHash = docHash;
        recalcTrustLevel(user);
        appendSecurityLog(user, `Verified Student ID (${fileName} • Hash ${docHash})`, 'Verified');
        store.save();

        return sendJson(res, 200, {
          ok: true,
          docHash,
          user: store.getPublicUser(user),
        });
      }

      // Scholarships discovery with smart matching and filtering
      if (method === 'GET' && pathname === '/api/scholarships') {
        const user = getAuthUser(req);
        const query = (url.searchParams.get('q') || '').trim().toLowerCase();
        const category = url.searchParams.get('category') || 'All';
        const noEssay = url.searchParams.get('noEssay') === 'true';
        const urgentOnly = url.searchParams.get('urgentOnly') === 'true';
        const sort = url.searchParams.get('sort') || 'match';

        let items = store.data.scholarships.map((s) => scoreScholarshipForUser(s, user));

        if (query) {
          items = items.filter((s) => {
            const haystack = [
              s.title,
              s.provider,
              s.category,
              s.summaryPlain,
              ...(s.tags || []),
              ...(s.fields || []),
            ]
              .join(' ')
              .toLowerCase();
            return haystack.includes(query);
          });
        }

        if (category && category !== 'All') {
          items = items.filter(
            (s) =>
              s.category === category ||
              (s.tags && s.tags.includes(category)) ||
              (s.fields && s.fields.includes(category))
          );
        }

        if (noEssay) {
          items = items.filter((s) => !s.essayRequired);
        }

        if (urgentOnly) {
          items = items.filter((s) => s.daysLeft >= 0 && s.daysLeft <= 14);
        }

        if (sort === 'deadline') {
          items.sort((a, b) => a.daysLeft - b.daysLeft);
        } else if (sort === 'amount') {
          items.sort((a, b) => b.amount - a.amount);
        } else if (sort === 'quickest') {
          items.sort((a, b) => a.estimatedMinutes - b.estimatedMinutes);
        } else {
          items.sort((a, b) => b.matchScore - a.matchScore || a.daysLeft - b.daysLeft);
        }

        return sendJson(res, 200, { scholarships: items });
      }

      // Applications: list tracked scholarships for current user
      if (method === 'GET' && pathname === '/api/applications') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 200, { applications: [] });

        const userApps = store.data.applications
          .filter((a) => a.userId === user.id)
          .map((app) => {
            const sch = store.data.scholarships.find((s) => s.id === app.scholarshipId);
            const enriched = sch ? scoreScholarshipForUser(sch, user) : null;
            return {
              ...app,
              scholarship: enriched,
            };
          })
          .sort((a, b) => (a.scholarship?.daysLeft ?? 999) - (b.scholarship?.daysLeft ?? 999));

        return sendJson(res, 200, { applications: userApps });
      }

      // Applications: save/track a scholarship
      if (method === 'POST' && pathname === '/api/applications') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in to save and track scholarships.' });

        const body = await readJsonBody(req);
        const scholarshipId = String(body.scholarshipId || '').trim();
        const sch = store.data.scholarships.find((s) => s.id === scholarshipId);
        if (!sch) return sendJson(res, 404, { error: 'Scholarship not found.' });

        const existing = store.data.applications.find(
          (a) => a.userId === user.id && a.scholarshipId === scholarshipId
        );
        if (existing) {
          return sendJson(res, 200, {
            application: { ...existing, scholarship: scoreScholarshipForUser(sch, user) },
          });
        }

        const status = VALID_STATUSES.includes(body.status) ? body.status : 'Saved';
        const nowIso = new Date().toISOString();
        const newApp = {
          id: store.createId('app'),
          userId: user.id,
          scholarshipId,
          status,
          notes: String(body.notes || ''),
          reminderDays: Array.isArray(body.reminderDays) ? body.reminderDays : [7, 3, 1],
          checklist: (sch.checklistTemplate || []).map((label, idx) => ({
            id: `chk-${idx + 1}`,
            label,
            done: false,
          })),
          updatedAt: nowIso,
        };

        store.data.applications.push(newApp);
        store.save();

        return sendJson(res, 201, {
          application: { ...newApp, scholarship: scoreScholarshipForUser(sch, user) },
        });
      }

      // Applications: submit a complete scholarship application directly inside ScholarCompass
      if (method === 'POST' && pathname === '/api/applications/submit') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in to submit your scholarship application.' });

        const body = await readJsonBody(req);
        const scholarshipId = String(body.scholarshipId || '').trim();
        const sch = store.data.scholarships.find((s) => s.id === scholarshipId);
        if (!sch) return sendJson(res, 404, { error: 'Scholarship not found.' });

        const essayResponse = String(body.essayResponse || '').trim();
        const attachmentName = String(body.attachmentName || '').trim();
        const recommenderEmail = String(body.recommenderEmail || '').trim();
        const school = String(body.school || user.school || '').trim() || 'Not specified';
        const confirmTruth = Boolean(body.confirmTruth);

        if (sch.essayRequired && essayResponse.length < 20) {
          return sendJson(res, 400, {
            error: 'Please write a short response (at least 20 characters) for this scholarship prompt before submitting.',
          });
        }
        if (!confirmTruth) {
          return sendJson(res, 400, {
            error: 'Please tick the confirmation checkbox to verify your details are accurate.',
          });
        }

        const nowIso = new Date().toISOString();
        const confirmationCode = `SC-${new Date().getUTCFullYear()}-${Math.random()
          .toString(36)
          .slice(2, 8)
          .toUpperCase()}`;

        let app = store.data.applications.find(
          (a) => a.userId === user.id && a.scholarshipId === scholarshipId
        );

        const completedChecklist = (app?.checklist?.length
          ? app.checklist
          : (sch.checklistTemplate || []).map((label, idx) => ({
              id: `chk-${idx + 1}`,
              label,
              done: true,
            }))
        ).map((item) => ({ ...item, done: true }));

        const submission = {
          confirmationCode,
          submittedAt: nowIso,
          applicantName: user.name,
          applicantEmail: user.verification?.verifiedEmail || user.email,
          school,
          studentIdNumber: user.studentIdNumber,
          trustLevel: user.verification?.trustLevel || 'Unverified',
          essayResponse,
          attachmentName: attachmentName || 'Verified Student Profile',
          recommenderEmail,
        };

        if (app) {
          app.status = 'Submitted';
          app.checklist = completedChecklist;
          app.submission = submission;
          app.notes = app.notes
            ? `${app.notes}\nSubmitted inside ScholarCompass (Receipt ${confirmationCode}).`
            : `Submitted inside ScholarCompass (Receipt ${confirmationCode}).`;
          app.updatedAt = nowIso;
        } else {
          app = {
            id: store.createId('app'),
            userId: user.id,
            scholarshipId,
            status: 'Submitted',
            notes: `Submitted inside ScholarCompass (Receipt ${confirmationCode}).`,
            reminderDays: [7, 3, 1],
            checklist: completedChecklist,
            submission,
            updatedAt: nowIso,
          };
          store.data.applications.push(app);
        }

        appendSecurityLog(user, `Submitted "${sch.title}" (Receipt ${confirmationCode})`, 'Submitted');
        store.save();

        return sendJson(res, 201, {
          ok: true,
          confirmationCode,
          application: { ...app, scholarship: scoreScholarshipForUser(sch, user) },
          user: store.getPublicUser(user),
        });
      }

      // Applications: update status, checklist, notes, or reminder schedule
      if (method === 'PATCH' && pathname.startsWith('/api/applications/')) {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

        const appId = pathname.slice('/api/applications/'.length);
        const app = store.data.applications.find((a) => a.id === appId && a.userId === user.id);
        if (!app) return sendJson(res, 404, { error: 'Application not found.' });

        const body = await readJsonBody(req);
        if (body.status !== undefined) {
          if (!VALID_STATUSES.includes(body.status)) {
            return sendJson(res, 400, { error: 'Invalid application status.' });
          }
          app.status = body.status;
        }
        if (body.notes !== undefined) {
          app.notes = String(body.notes).slice(0, 2000);
        }
        if (Array.isArray(body.reminderDays)) {
          app.reminderDays = body.reminderDays.filter((n) => Number.isFinite(Number(n))).map(Number);
        }
        if (Array.isArray(body.checklist)) {
          app.checklist = body.checklist.map((item, idx) => ({
            id: String(item.id || `chk-${idx + 1}`),
            label: String(item.label || '').slice(0, 240),
            done: Boolean(item.done),
          }));
        }
        if (body.toggleChecklistId) {
          const item = app.checklist.find((c) => c.id === body.toggleChecklistId);
          if (item) item.done = !item.done;
        }
        app.updatedAt = new Date().toISOString();
        store.save();

        const sch = store.data.scholarships.find((s) => s.id === app.scholarshipId);
        return sendJson(res, 200, {
          application: { ...app, scholarship: sch ? scoreScholarshipForUser(sch, user) : null },
        });
      }

      // Applications: remove from tracker
      if (method === 'DELETE' && pathname.startsWith('/api/applications/')) {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 401, { error: 'Please sign in first.' });

        const appId = pathname.slice('/api/applications/'.length);
        const idx = store.data.applications.findIndex((a) => a.id === appId && a.userId === user.id);
        if (idx === -1) return sendJson(res, 404, { error: 'Application not found.' });

        store.data.applications.splice(idx, 1);
        store.save();
        return sendJson(res, 200, { ok: true });
      }

      // Deadline alerts summary
      if (method === 'GET' && pathname === '/api/notifications') {
        const user = getAuthUser(req);
        if (!user) return sendJson(res, 200, { alerts: [] });

        const alerts = store.data.applications
          .filter((a) => a.userId === user.id && a.status !== 'Submitted' && a.status !== 'Awarded' && a.status !== 'Archived')
          .map((a) => {
            const sch = store.data.scholarships.find((s) => s.id === a.scholarshipId);
            if (!sch) return null;
            const enriched = scoreScholarshipForUser(sch, user);
            if (enriched.daysLeft < 0 || enriched.daysLeft > 14) return null;
            return {
              applicationId: a.id,
              scholarshipId: sch.id,
              title: sch.title,
              amountLabel: sch.amountLabel,
              daysLeft: enriched.daysLeft,
              deadline: sch.deadline,
              status: a.status,
              urgency: enriched.urgency,
            };
          })
          .filter(Boolean)
          .sort((a, b) => a.daysLeft - b.daysLeft);

        return sendJson(res, 200, { alerts });
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API route not found.' });
      }

      return serveStatic(pathname, res);
    } catch (err) {
      if (err.message === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { error: 'Uploaded file or request is too large (max 2MB).' });
      }
      if (err.message === 'INVALID_JSON') {
        return sendJson(res, 400, { error: 'Invalid request format.' });
      }
      console.error('Server error:', err);
      return sendJson(res, 500, { error: 'Something went wrong on our server. Please try again.' });
    }
  }

  const server = http.createServer(handleRequest);

  return { server, store, handleRequest };
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const { server } = createApp();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`ScholarCompass running at http://127.0.0.1:${PORT}`);
  });
}

module.exports = { createApp };
