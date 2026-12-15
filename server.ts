import express from 'express';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { sanitizeInput } from './src/utils/security';
import {
  buildSheetRowValues,
  buildZohoEmailContent,
  extractSpreadsheetId,
  WorkspaceInquiryPayload,
} from './src/utils/workspaceApi';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIELD_LIMITS = {
  fullName: 100,
  email: 254,
  companyName: 100,
  phone: 30,
  projectDescription: 2000,
  selectedServiceItem: 100,
  selectedServicesMaxCount: 25,
  complexity: 40,
  platformItem: 50,
  platformsMaxCount: 20,
  estimatedCostRange: 60,
  recommendedTeamSummary: 300,
  submittedAtIso: 40,
} as const;

const EMAIL_REGEX =
  /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,63}$/;

export interface EmailDeliveryConfig {
  configured: boolean;
  mode: 'smtp' | 'webhook' | 'none';
  smtpHost: string;
  smtpPort: number;
  smtpUser?: string;
  smtpPass?: string;
  zohoWebhookUrl?: string;
  recipientEmail: string;
}

export type InquiryValidationResult =
  | { ok: true; data: WorkspaceInquiryPayload }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sanitizeText(value: string, maxLength: number, allowNewlines = false): string {
  let cleaned = value;
  if (allowNewlines) {
    cleaned = cleaned.replace(/\r\n?/g, '\n');
    cleaned = cleaned.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F\u0080-\u009F\u2028\u2029]/g, '');
  } else {
    cleaned = cleaned.replace(/[\r\n\t]+/g, ' ');
    cleaned = cleaned.replace(/[\x00-\x1F\x7F\u0080-\u009F\u2028\u2029]/g, '');
  }
  return sanitizeInput(cleaned, maxLength);
}

function validateRequiredString(
  raw: unknown,
  fieldName: string,
  maxLength: number,
  allowNewlines = false
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: `${fieldName} must be a non-empty string.` };
  }
  if (raw.length > maxLength) {
    return { ok: false, error: `${fieldName} must not exceed ${maxLength} characters.` };
  }
  const sanitized = sanitizeText(raw, maxLength, allowNewlines);
  if (!sanitized) {
    return { ok: false, error: `${fieldName} must be a non-empty string.` };
  }
  return { ok: true, value: sanitized };
}

function validateOptionalString(
  raw: unknown,
  fieldName: string,
  maxLength: number
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: `${fieldName} must be a string.` };
  }
  if (raw.length > maxLength) {
    return { ok: false, error: `${fieldName} must not exceed ${maxLength} characters.` };
  }
  return { ok: true, value: sanitizeText(raw, maxLength, false) };
}

function validateOptionalStringArray(
  raw: unknown,
  fieldName: string,
  maxItems: number,
  maxItemLength: number
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: `${fieldName} must be an array of strings.` };
  }
  if (raw.length > maxItems) {
    return { ok: false, error: `${fieldName} must contain at most ${maxItems} items.` };
  }
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      return { ok: false, error: `${fieldName} must be an array of strings.` };
    }
    if (item.length > maxItemLength) {
      return {
        ok: false,
        error: `Each item in ${fieldName} must not exceed ${maxItemLength} characters.`,
      };
    }
    const sanitized = sanitizeText(item, maxItemLength, false);
    if (sanitized) {
      result.push(sanitized);
    }
  }
  return { ok: true, value: result };
}

function validateOptionalNumber(
  raw: unknown,
  fieldName: string,
  defaultValue: number
): { ok: true; value: number } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: defaultValue };
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    return { ok: false, error: `${fieldName} must be a valid non-negative number.` };
  }
  return { ok: true, value: raw };
}

export function validateInquiryPayload(body: unknown): InquiryValidationResult {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'Request body must be a plain JSON object.' };
  }

  const fullNameResult = validateRequiredString(body.fullName, 'fullName', FIELD_LIMITS.fullName);
  if (!fullNameResult.ok) return fullNameResult;

  if (typeof body.email !== 'string') {
    return { ok: false, error: 'email must be a non-empty string.' };
  }
  if (body.email.length > FIELD_LIMITS.email) {
    return { ok: false, error: `email must not exceed ${FIELD_LIMITS.email} characters.` };
  }
  if (/[\x00-\x1F\x7F<>]/.test(body.email)) {
    return { ok: false, error: 'email contains invalid characters.' };
  }
  const trimmedEmail = body.email.trim();
  if (!trimmedEmail) {
    return { ok: false, error: 'email must be a non-empty string.' };
  }
  if (!EMAIL_REGEX.test(trimmedEmail)) {
    return { ok: false, error: 'email must be a valid email address with a domain and TLD.' };
  }

  const projectDescResult = validateRequiredString(
    body.projectDescription,
    'projectDescription',
    FIELD_LIMITS.projectDescription,
    true
  );
  if (!projectDescResult.ok) return projectDescResult;

  const companyNameResult = validateOptionalString(
    body.companyName,
    'companyName',
    FIELD_LIMITS.companyName
  );
  if (!companyNameResult.ok) return companyNameResult;

  const phoneResult = validateOptionalString(body.phone, 'phone', FIELD_LIMITS.phone);
  if (!phoneResult.ok) return phoneResult;

  const selectedServicesResult = validateOptionalStringArray(
    body.selectedServices,
    'selectedServices',
    FIELD_LIMITS.selectedServicesMaxCount,
    FIELD_LIMITS.selectedServiceItem
  );
  if (!selectedServicesResult.ok) return selectedServicesResult;

  const complexityResult = validateOptionalString(
    body.complexity,
    'complexity',
    FIELD_LIMITS.complexity
  );
  if (!complexityResult.ok) return complexityResult;

  const platformsResult = validateOptionalStringArray(
    body.platforms,
    'platforms',
    FIELD_LIMITS.platformsMaxCount,
    FIELD_LIMITS.platformItem
  );
  if (!platformsResult.ok) return platformsResult;

  const weeksMinResult = validateOptionalNumber(body.estimatedWeeksMin, 'estimatedWeeksMin', 0);
  if (!weeksMinResult.ok) return weeksMinResult;

  const weeksMaxResult = validateOptionalNumber(body.estimatedWeeksMax, 'estimatedWeeksMax', 0);
  if (!weeksMaxResult.ok) return weeksMaxResult;

  const costRangeResult = validateOptionalString(
    body.estimatedCostRange,
    'estimatedCostRange',
    FIELD_LIMITS.estimatedCostRange
  );
  if (!costRangeResult.ok) return costRangeResult;

  const teamSummaryResult = validateOptionalString(
    body.recommendedTeamSummary,
    'recommendedTeamSummary',
    FIELD_LIMITS.recommendedTeamSummary
  );
  if (!teamSummaryResult.ok) return teamSummaryResult;

  const submittedAtResult = validateOptionalString(
    body.submittedAtIso,
    'submittedAtIso',
    FIELD_LIMITS.submittedAtIso
  );
  if (!submittedAtResult.ok) return submittedAtResult;

  return {
    ok: true,
    data: {
      fullName: fullNameResult.value,
      email: trimmedEmail,
      companyName: companyNameResult.value,
      phone: phoneResult.value,
      projectDescription: projectDescResult.value,
      selectedServices: selectedServicesResult.value,
      complexity: complexityResult.value || 'custom',
      platforms: platformsResult.value,
      estimatedWeeksMin: weeksMinResult.value,
      estimatedWeeksMax: weeksMaxResult.value,
      estimatedCostRange: costRangeResult.value || 'Not specified',
      recommendedTeamSummary: teamSummaryResult.value || 'Not specified',
      submittedAtIso: submittedAtResult.value || new Date().toISOString(),
    },
  };
}

export function getEmailDeliveryConfig(): EmailDeliveryConfig {
  const smtpHost = process.env.ZOHO_MAIL_HOST?.trim() || 'smtp.zoho.com';
  const parsedPort = Number(process.env.ZOHO_MAIL_PORT);
  const smtpPort = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;
  const smtpUser = process.env.ZOHO_MAIL_USER?.trim() || '';
  const smtpPass = process.env.ZOHO_MAIL_PASSWORD?.trim() || '';
  const zohoWebhookUrl = process.env.ZOHO_WEBHOOK_URL?.trim() || '';
  const recipientEmail = process.env.ZOHO_RECIPIENT_EMAIL?.trim() || 'trever@hypepensec.com';

  if (smtpUser && smtpPass) {
    return {
      configured: true,
      mode: 'smtp',
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
      recipientEmail,
    };
  }

  if (zohoWebhookUrl) {
    return {
      configured: true,
      mode: 'webhook',
      smtpHost,
      smtpPort,
      zohoWebhookUrl,
      recipientEmail,
    };
  }

  return {
    configured: false,
    mode: 'none',
    smtpHost,
    smtpPort,
    recipientEmail,
  };
}

async function dispatchSheetAndZoho(
  inquiry: WorkspaceInquiryPayload,
  emailConfig: EmailDeliveryConfig
) {
  const emailContent = buildZohoEmailContent(emailConfig.recipientEmail, inquiry);
  const rowValues = buildSheetRowValues(inquiry);

  // 1. Server-Side Google Sheets Logging via .env
  const sheetsWebhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const sheetId = extractSpreadsheetId(process.env.GOOGLE_SHEET_ID);
  const sheetsToken = process.env.GOOGLE_SHEETS_ACCESS_TOKEN?.trim();

  if (sheetsWebhookUrl) {
    try {
      await fetch(sheetsWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          row: rowValues,
          inquiry,
        }),
      });
    } catch (err) {
      console.error('Google Sheets webhook error:', err);
    }
  } else if (sheetId && sheetsToken) {
    try {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          sheetId
        )}?fields=sheets.properties.title`,
        {
          headers: { Authorization: `Bearer ${sheetsToken}` },
        }
      );
      let tabName = 'Sheet1';
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        tabName = metaData?.sheets?.[0]?.properties?.title || 'Sheet1';
      }

      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          sheetId
        )}/values/${encodeURIComponent(tabName)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sheetsToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            majorDimension: 'ROWS',
            values: [rowValues],
          }),
        }
      );
    } catch (err) {
      console.error('Google Sheets API error:', err);
    }
  }

  // 2. Server-Side Zoho Mail Notification via .env
  if (emailConfig.mode === 'smtp' && emailConfig.smtpUser && emailConfig.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: emailConfig.smtpHost,
      port: emailConfig.smtpPort,
      secure: emailConfig.smtpPort === 465,
      auth: {
        user: emailConfig.smtpUser,
        pass: emailConfig.smtpPass,
      },
    });

    await transporter.sendMail({
      from: `"Trever Project Inquiries" <${emailConfig.smtpUser}>`,
      to: emailContent.recipientEmail,
      replyTo: emailContent.replyTo || emailConfig.smtpUser,
      subject: emailContent.subject,
      text: emailContent.textBody,
      html: emailContent.htmlBody,
    });
  } else if (emailConfig.mode === 'webhook' && emailConfig.zohoWebhookUrl) {
    const response = await fetch(emailConfig.zohoWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientEmail: emailContent.recipientEmail,
        replyTo: emailContent.replyTo,
        subject: emailContent.subject,
        textBody: emailContent.textBody,
        inquiry,
      }),
    });
    if (!response.ok) {
      throw new Error(`Zoho webhook returned HTTP ${response.status}`);
    }
  } else {
    throw new Error(
      'Email delivery is not configured. Set ZOHO_MAIL_USER/ZOHO_MAIL_PASSWORD or ZOHO_WEBHOOK_URL.'
    );
  }
}

export const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  'upgrade-insecure-requests',
].join('; ') + ';';

export const DEV_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self' ws: wss:",
  "frame-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join('; ') + ';';

export const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': PRODUCTION_CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

function createSecurityHeadersMiddleware(devCsp = false) {
  const headers: Record<string, string> = devCsp
    ? { ...SECURITY_HEADERS, 'Content-Security-Policy': DEV_CSP }
    : SECURITY_HEADERS;

  return function securityHeadersMiddleware(
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    for (const [header, value] of Object.entries(headers)) {
      res.setHeader(header, value);
    }
    next();
  };
}

export function createInquiryApp(options: { devCsp?: boolean } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(createSecurityHeadersMiddleware(Boolean(options.devCsp)));
  app.use(express.json({ limit: '256kb' }));
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ ok: false, error: 'Invalid JSON request body.' });
        return;
      }
      if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large') {
        res.status(400).json({ ok: false, error: 'Request payload exceeds maximum allowed size.' });
        return;
      }
      next(err);
    }
  );

  // Keep the PHP endpoint URL working when the app is served by Node.
  const submitInquiry = async (req: express.Request, res: express.Response) => {
    try {
      const validation = validateInquiryPayload(req.body);
      if (!validation.ok) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const emailConfig = getEmailDeliveryConfig();
      if (!emailConfig.configured) {
        console.warn(
          'Inquiry submission skipped: missing Zoho email configuration (set ZOHO_MAIL_USER/ZOHO_MAIL_PASSWORD or ZOHO_WEBHOOK_URL).'
        );
        res.status(503).json({
          ok: false,
          error:
            'Email delivery is not configured. Set ZOHO_MAIL_USER and ZOHO_MAIL_PASSWORD, or ZOHO_WEBHOOK_URL.',
        });
        return;
      }

      await dispatchSheetAndZoho(validation.data, emailConfig);

      res.json({
        ok: true,
        timestamp: new Date().toISOString(),
      });
    } catch (error: unknown) {
      console.error('Inquiry submission error:', error);
      res.status(500).json({
        ok: false,
        error: 'Failed to process inquiry submission.',
      });
    }
  };
  app.post(['/send-demo.php', '/api/inquiries/submit'], submitInquiry);

  return app;
}

async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';
  const app = createInquiryApp({ devCsp: isDev });
  const PORT = 3000;

  if (!getEmailDeliveryConfig().configured) {
    console.warn(
      '[Trever] Warning: Email delivery is not configured. Set ZOHO_MAIL_USER/ZOHO_MAIL_PASSWORD or ZOHO_WEBHOOK_URL in .env.'
    );
  }

  if (isDev) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Trever server listening on http://localhost:${PORT}`);
  });
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  (process.platform === 'win32'
    ? path.resolve(process.argv[1]).toLowerCase() === __filename.toLowerCase()
    : path.resolve(process.argv[1]) === __filename);

if (isDirectExecution) {
  startServer();
}
