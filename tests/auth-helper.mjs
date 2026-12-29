/* کمک‌تست v2.63: حساب‌های آزمایشی با رمز تصادفیِ همان لحظه ساخته
 * می‌شوند؛ هیچ رمز واقعی یا ثابتی در کد نیست. */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const AUTH = require('../lib/auth.js');

export function setupAuthEnv() {
  const adminPassword = crypto.randomBytes(18).toString('base64url');
  const holdingPassword = crypto.randomBytes(18).toString('base64url');
  process.env.KASHICHIN_ADMIN_EMAIL = 'admin@example.test';
  process.env.KASHICHIN_ADMIN_PASSWORD = adminPassword;
  process.env.KASHICHIN_HOLDING_PASSWORD = holdingPassword;
  process.env.KASHICHIN_SESSION_SECRET = crypto.randomBytes(36).toString('base64url');
  delete process.env.KASHICHIN_HOLDING_USERNAME;
  delete process.env.KASHICHIN_SESSION_HOURS;
  const admin = AUTH.verifyCredentials('admin@example.test', adminPassword, process.env);
  const holding = AUTH.verifyCredentials('holding', holdingPassword, process.env);
  const adminToken = AUTH.createSessionToken(admin, process.env).token;
  const holdingToken = AUTH.createSessionToken(holding, process.env).token;
  return {
    adminPassword, holdingPassword,
    adminCookie: AUTH.COOKIE_NAME + '=' + encodeURIComponent(adminToken),
    holdingCookie: AUTH.COOKIE_NAME + '=' + encodeURIComponent(holdingToken),
  };
}
