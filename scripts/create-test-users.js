/**
 * Creates confirmed test accounts that sign in with a password (no email code needed),
 * for trying Circle on two phones at once. Safe to re-run: existing accounts get a new password.
 *
 *   node --env-file=.env scripts/create-test-users.js tester1@circle.test tester2@circle.test
 *
 * Needs EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env. Prints each email and password once.
 */
const crypto = require('crypto');

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error('Set EXPO_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env');
  process.exit(1);
}

const emails = process.argv.slice(2);
if (!emails.length) {
  console.error('Usage: node --env-file=.env scripts/create-test-users.js <email> [email…]');
  process.exit(1);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

async function admin(path, init = {}) {
  const res = await fetch(`${url}/auth/v1/admin${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${body.msg ?? body.message ?? JSON.stringify(body)}`);
  return body;
}

async function findUser(email) {
  for (let page = 1; ; page++) {
    const { users } = await admin(`/users?page=${page}&per_page=200`);
    const hit = users.find((u) => u.email === email);
    if (hit || users.length < 200) return hit ?? null;
  }
}

(async () => {
  for (const email of emails.map((e) => e.trim().toLowerCase())) {
    const password = `Circle-${crypto.randomBytes(4).toString('hex')}`;
    const existing = await findUser(email);
    if (existing) {
      await admin(`/users/${existing.id}`, { method: 'PUT', body: JSON.stringify({ password, email_confirm: true }) });
      console.log(`updated  ${email}  ${password}`);
    } else {
      await admin('/users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true }) });
      console.log(`created  ${email}  ${password}`);
    }
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
