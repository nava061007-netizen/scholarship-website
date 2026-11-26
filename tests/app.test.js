const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../server');
const {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  isAcademicEmail,
} = require('../lib/security');

describe('Security helpers', () => {
  it('hashes and verifies passwords with per-user salts', () => {
    const h1 = hashPassword('MyCampusPass1');
    const h2 = hashPassword('MyCampusPass1');
    assert.notEqual(h1, h2);
    assert.equal(verifyPassword('MyCampusPass1', h1), true);
    assert.equal(verifyPassword('WrongPass', h1), false);
  });

  it('signs and verifies HMAC session tokens and rejects tampering', () => {
    const token = signSessionToken('usr-123');
    const payload = verifySessionToken(token);
    assert.equal(payload.uid, 'usr-123');

    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifySessionToken(tampered), null);
  });

  it('validates academic email domains', () => {
    assert.equal(isAcademicEmail('alex@state.edu'), true);
    assert.equal(isAcademicEmail('priya@iitb.ac.in'), true);
    assert.equal(isAcademicEmail('alex@gmail.com'), false);
  });
});

describe('ScholarCompass end-to-end API & static flow', () => {
  let app;
  let tmpDir;
  let cookieHeader = '';

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-test-'));
    const dbPath = path.join(tmpDir, 'db.json');
    app = createApp({ dbPath });
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function request(route, opts = {}) {
    const req = new PassThrough();
    req.url = route;
    req.method = opts.method || 'GET';
    req.headers = {
      host: '127.0.0.1:3000',
      'content-type': 'application/json',
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
      ...(opts.headers || {}),
    };

    if (opts.body) {
      req.end(opts.body);
    } else {
      req.end();
    }

    return new Promise((resolve, reject) => {
      const chunks = [];
      let statusCode = 200;
      let headers = {};

      const res = {
        writeHead(code, hdrs = {}) {
          statusCode = code;
          headers = Object.fromEntries(
            Object.entries(hdrs).map(([k, v]) => [k.toLowerCase(), v])
          );
        },
        end(chunk) {
          if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          const setCookie = headers['set-cookie'];
          if (setCookie) {
            cookieHeader = String(setCookie).split(';')[0];
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          let data = rawBody;
          if ((headers['content-type'] || '').includes('application/json')) {
            data = JSON.parse(rawBody);
          }
          resolve({ status: statusCode, headers, data });
        },
      };

      app.handleRequest(req, res).catch(reject);
    });
  }

  it('serves the frontend HTML and health check cleanly', async () => {
    const html = await request('/');
    assert.equal(html.status, 200);
    assert.match(html.data, /ScholarCompass/);

    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
  });

  it('registers a student, enforces academic email OTP, and verifies Student ID', async () => {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Samira Patel',
        email: 'samira@gmail.com',
        school: 'Oakridge Community College',
        password: 'Password123',
        degreeLevel: 'Community College',
      }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.verification.trustLevel, 'Unverified');

    // Reject non-academic email for OTP verification
    const badOtp = await request('/api/verify/email/request', {
      method: 'POST',
      body: JSON.stringify({ academicEmail: 'samira@gmail.com' }),
    });
    assert.equal(badOtp.status, 400);

    // Accept .edu email and confirm OTP
    const reqOtp = await request('/api/verify/email/request', {
      method: 'POST',
      body: JSON.stringify({ academicEmail: 'samira@oakridge.edu' }),
    });
    assert.equal(reqOtp.status, 200);
    const code = reqOtp.data.demoInboxPreview.code;
    assert.match(code, /^\d{6}$/);

    const confirmOtp = await request('/api/verify/email/confirm', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    assert.equal(confirmOtp.status, 200);
    assert.equal(confirmOtp.data.user.verification.emailVerified, true);
    assert.equal(confirmOtp.data.user.verification.trustLevel, 'Partially Verified');

    // Verify Student ID card -> full Verified Student badge
    const idVerify = await request('/api/verify/id-card', {
      method: 'POST',
      body: JSON.stringify({
        school: 'Oakridge Community College',
        studentIdNumber: 'OAK-99210',
        fileName: 'samira_id.png',
        contentBase64: 'SAMPLE_ID_BYTES',
      }),
    });
    assert.equal(idVerify.status, 200);
    assert.equal(idVerify.data.user.verification.idCardVerified, true);
    assert.equal(idVerify.data.user.verification.trustLevel, 'Verified Student');
    assert.ok(idVerify.data.docHash);
  });

  it('discovers scholarships, tracks deadlines, and updates status + checklist', async () => {
    const list = await request('/api/scholarships?noEssay=true&sort=deadline');
    assert.equal(list.status, 200);
    assert.ok(list.data.scholarships.length >= 2);
    assert.equal(list.data.scholarships.every((s) => s.essayRequired === false), true);

    const target = list.data.scholarships[0];
    const tracked = await request('/api/applications', {
      method: 'POST',
      body: JSON.stringify({ scholarshipId: target.id }),
    });
    assert.equal(tracked.status, 201);
    const appId = tracked.data.application.id;
    const firstChkId = tracked.data.application.checklist[0].id;

    // Update status and toggle checklist item
    const updated = await request(`/api/applications/${appId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'In Progress',
        notes: 'Uploaded transcript!',
        toggleChecklistId: firstChkId,
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.application.status, 'In Progress');
    assert.equal(updated.data.application.checklist[0].done, true);

    // Notifications include urgent tracked deadline
    const alerts = await request('/api/notifications');
    assert.equal(alerts.status, 200);
    assert.ok(Array.isArray(alerts.data.alerts));
  });

  it('submits a scholarship application directly in-app and generates a confirmation receipt', async () => {
    const missingConfirm = await request('/api/applications/submit', {
      method: 'POST',
      body: JSON.stringify({
        scholarshipId: 'sch-firstgen-bridge',
        essayResponse: 'Short',
        confirmTruth: false,
      }),
    });
    assert.equal(missingConfirm.status, 400);

    const submitted = await request('/api/applications/submit', {
      method: 'POST',
      body: JSON.stringify({
        scholarshipId: 'sch-firstgen-bridge',
        essayResponse:
          'I am the first in my family to attend college and want to bring healthcare literacy back to my community.',
        attachmentName: 'unofficial_transcript_2026.pdf',
        recommenderEmail: 'prof.rivera@oakridge.edu',
        confirmTruth: true,
      }),
    });
    assert.equal(submitted.status, 201);
    assert.equal(submitted.data.ok, true);
    assert.match(submitted.data.confirmationCode, /^SC-\d{4}-[A-Z0-9]+$/);
    assert.equal(submitted.data.application.status, 'Submitted');
    assert.equal(
      submitted.data.application.checklist.every((c) => c.done === true),
      true
    );
    assert.equal(submitted.data.application.submission.trustLevel, 'Verified Student');
  });
});
