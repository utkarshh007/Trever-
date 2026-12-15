import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createInquiryApp, SECURITY_HEADERS } from './server';

let apiServer: http.Server;
let apiBaseUrl: string;
let mockWebhookServer: http.Server;
let mockWebhookUrl: string;
let capturedWebhooks: Array<Record<string, any>> = [];

const originalEnv = { ...process.env };

before(async () => {
  mockWebhookServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        capturedWebhooks.push(JSON.parse(body));
      } catch {
        capturedWebhooks.push({ raw: body });
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise<void>(resolve => {
    mockWebhookServer.listen(0, '127.0.0.1', () => resolve());
  });
  const webhookAddr = mockWebhookServer.address() as AddressInfo;
  mockWebhookUrl = `http://127.0.0.1:${webhookAddr.port}/zoho-hook`;

  const app = createInquiryApp();
  apiServer = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => {
    apiServer.once('listening', () => resolve());
  });
  const apiAddr = apiServer.address() as AddressInfo;
  apiBaseUrl = `http://127.0.0.1:${apiAddr.port}`;
});

after(async () => {
  process.env = { ...originalEnv };
  await new Promise<void>(resolve => apiServer.close(() => resolve()));
  await new Promise<void>(resolve => mockWebhookServer.close(() => resolve()));
});

async function postInquiry(
  payload: unknown,
  endpoint: '/send-demo.php' | '/api/inquiries/submit' = '/send-demo.php'
) {
  const res = await fetch(`${apiBaseUrl}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
  const json = (await res.json()) as { ok: boolean; error?: string; timestamp?: string };
  return { status: res.status, json };
}

function setWebhookEnv() {
  delete process.env.ZOHO_MAIL_USER;
  delete process.env.ZOHO_MAIL_PASSWORD;
  delete process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  delete process.env.GOOGLE_SHEET_ID;
  delete process.env.GOOGLE_SHEETS_ACCESS_TOKEN;
  process.env.ZOHO_WEBHOOK_URL = mockWebhookUrl;
}

function clearEmailEnv() {
  delete process.env.ZOHO_MAIL_USER;
  delete process.env.ZOHO_MAIL_PASSWORD;
  delete process.env.ZOHO_WEBHOOK_URL;
  delete process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  delete process.env.GOOGLE_SHEET_ID;
  delete process.env.GOOGLE_SHEETS_ACCESS_TOKEN;
}

test('returns 503 cleanly when email delivery credentials are missing', async () => {
  clearEmailEnv();
  const { status, json } = await postInquiry({
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    projectDescription: 'We need a scalable enterprise web platform.',
  });

  assert.equal(status, 503);
  assert.equal(json.ok, false);
  assert.match(json.error || '', /Email delivery is not configured/i);
});

test('accepts valid minimal and full payloads on both endpoints and sanitizes inputs', async () => {
  setWebhookEnv();
  capturedWebhooks = [];

  const minimal = await postInquiry(
    {
      fullName: '  Jane Doe\r\n  ',
      email: '  jane.doe@example.com  ',
      companyName: 'Acme\r\nBcc: evil@attacker.com <script>alert(1)</script>',
      phone: ' +1 555-010-2000\x00 ',
      projectDescription: '  Need an API\x07 and dashboard <script>alert(1)</script>  ',
      selectedServices: ['Web Development', 'Cloud & DevOps'],
    },
    '/send-demo.php'
  );

  assert.equal(minimal.status, 200);
  assert.equal(minimal.json.ok, true);
  assert.ok(minimal.json.timestamp);
  assert.equal(capturedWebhooks.length, 1);

  const delivered = capturedWebhooks[0].inquiry;
  assert.equal(delivered.fullName, 'Jane Doe');
  assert.equal(delivered.email, 'jane.doe@example.com');
  assert.equal(delivered.companyName.includes('\r'), false);
  assert.equal(delivered.companyName.includes('\n'), false);
  assert.equal(delivered.companyName.includes('<script>'), false);
  assert.equal(delivered.phone, '+1 555-010-2000');
  assert.equal(delivered.projectDescription.includes('\x07'), false);
  assert.equal(delivered.projectDescription.includes('<script>'), false);

  const full = await postInquiry(
    {
      fullName: 'Alex Vance',
      email: 'alex@vance.io',
      companyName: '',
      phone: '',
      projectDescription: 'Full architecture review and implementation.',
      selectedServices: ['Custom Software Development'],
      complexity: 'growth',
      platforms: ['web', 'cloud'],
      estimatedWeeksMin: 8,
      estimatedWeeksMax: 12,
      estimatedCostRange: '$54k - $90k',
      recommendedTeamSummary: 'Tech Lead (×1)',
    },
    '/api/inquiries/submit'
  );

  assert.equal(full.status, 200);
  assert.equal(full.json.ok, true);
});

test('returns 400 for non-object JSON bodies and malformed JSON', async () => {
  setWebhookEnv();

  for (const badBody of ['null', '[]', '"hello"', '12345', '{bad json']) {
    const { status, json } = await postInquiry(badBody);
    assert.equal(status, 400, `Expected 400 for body: ${badBody}`);
    assert.equal(json.ok, false);
    assert.ok(json.error);
  }
});

test('returns 400 for null fields and wrong data types (12345, booleans, objects)', async () => {
  setWebhookEnv();

  const baseValid = {
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    projectDescription: 'Valid project description text.',
  };

  const badCases: Array<[string, Record<string, unknown>]> = [
    ['null fullName', { ...baseValid, fullName: null }],
    ['null email', { ...baseValid, email: null }],
    ['null projectDescription', { ...baseValid, projectDescription: null }],
    ['null companyName', { ...baseValid, companyName: null }],
    ['null phone', { ...baseValid, phone: null }],
    ['null selectedServices', { ...baseValid, selectedServices: null }],
    ['number fullName', { ...baseValid, fullName: 12345 }],
    ['number email', { ...baseValid, email: 12345 }],
    ['number projectDescription', { ...baseValid, projectDescription: 12345 }],
    ['boolean companyName', { ...baseValid, companyName: true }],
    ['number phone', { ...baseValid, phone: 12345 }],
    ['string selectedServices', { ...baseValid, selectedServices: 'web-dev' }],
    ['number inside selectedServices', { ...baseValid, selectedServices: [12345] }],
    ['object fullName', { ...baseValid, fullName: { first: 'Jane' } }],
    ['empty required fullName', { ...baseValid, fullName: '   ' }],
    ['XSS-only fullName', { ...baseValid, fullName: '<script>alert(1)</script>' }],
  ];

  for (const [label, payload] of badCases) {
    const { status, json } = await postInquiry(payload);
    assert.equal(status, 400, `Expected 400 for ${label}`);
    assert.equal(json.ok, false);
    assert.ok(json.error, `Expected error message for ${label}`);
  }
});

test('returns 400 for oversized strings (5,000 chars and boundary + 1)', async () => {
  setWebhookEnv();

  const baseValid = {
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    projectDescription: 'Valid project description text.',
  };

  const oversized5000 = 'a'.repeat(5000);
  const oversizedCases: Array<[string, Record<string, unknown>]> = [
    ['fullName 5000 chars', { ...baseValid, fullName: oversized5000 }],
    ['fullName 101 chars', { ...baseValid, fullName: 'a'.repeat(101) }],
    ['email 5000 chars', { ...baseValid, email: `${oversized5000}@example.com` }],
    ['email 255 chars', { ...baseValid, email: `${'a'.repeat(243)}@example.com` }],
    ['companyName 5000 chars', { ...baseValid, companyName: oversized5000 }],
    ['companyName 101 chars', { ...baseValid, companyName: 'a'.repeat(101) }],
    ['phone 5000 chars', { ...baseValid, phone: oversized5000 }],
    ['phone 31 chars', { ...baseValid, phone: '1'.repeat(31) }],
    ['projectDescription 5000 chars', { ...baseValid, projectDescription: oversized5000 }],
    ['projectDescription 2001 chars', { ...baseValid, projectDescription: 'a'.repeat(2001) }],
  ];

  for (const [label, payload] of oversizedCases) {
    const { status, json } = await postInquiry(payload);
    assert.equal(status, 400, `Expected 400 for ${label}`);
    assert.equal(json.ok, false);
    assert.ok(json.error);
  }
});

test('returns 400 for malformed emails', async () => {
  setWebhookEnv();

  const badEmails = [
    'tester@',
    '@example.com',
    'tester',
    'tester@localhost',
    'tester@example.123',
    'tester@example.c',
    'tester..user@example.com',
    'user@example.com\r\nBcc: evil@attacker.com',
  ];

  for (const badEmail of badEmails) {
    const { status, json } = await postInquiry({
      fullName: 'Jane Doe',
      email: badEmail,
      projectDescription: 'Valid project description text.',
    });
    assert.equal(status, 400, `Expected 400 for email: ${JSON.stringify(badEmail)}`);
    assert.equal(json.ok, false);
    assert.ok(json.error);
  }
});

test('sets required security headers and removes X-Powered-By on all responses', async () => {
  setWebhookEnv();

  const spaApp = createInquiryApp();
  spaApp.get('/', (_req, res) => {
    res.type('html').send('<!doctype html><html><body>ok</body></html>');
  });
  const spaServer = spaApp.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => {
    spaServer.once('listening', () => resolve());
  });
  const spaAddr = spaServer.address() as AddressInfo;
  const spaBaseUrl = `http://127.0.0.1:${spaAddr.port}`;

  try {
    const okApiRes = await fetch(`${apiBaseUrl}/send-demo.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Jane Doe',
        email: 'jane@example.com',
        projectDescription: 'Security headers verification request.',
      }),
    });

    const badApiRes = await fetch(`${apiBaseUrl}/api/inquiries/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 123 }),
    });

    const spaRes = await fetch(`${spaBaseUrl}/`);

    for (const res of [okApiRes, badApiRes, spaRes]) {
      assert.equal(res.headers.get('x-powered-by'), null);
      for (const [header, expected] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(res.headers.get(header.toLowerCase()), expected);
      }
      const csp = res.headers.get('content-security-policy') || '';
      assert.match(csp, /default-src 'self'/);
      assert.match(csp, /script-src 'self' https:\/\/cdn\.jsdelivr\.net;/);
      assert.doesNotMatch(csp, /script-src[^;]*('unsafe-inline'|'unsafe-eval'|\*)/);
    }
  } finally {
    await new Promise<void>(resolve => spaServer.close(() => resolve()));
  }
});
