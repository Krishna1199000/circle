// Makes a VAPID key pair for web push. Run once: node scripts/vapid-keys.mjs
// - EXPO_PUBLIC_VAPID_PUBLIC_KEY → .env and the Render static site's environment (it's public)
// - VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT → Supabase function secrets (never commit the private key)
import { webcrypto } from 'node:crypto';

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = b64url(await webcrypto.subtle.exportKey('raw', pair.publicKey));
const { d } = await webcrypto.subtle.exportKey('jwk', pair.privateKey);

console.log(`EXPO_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${d}`);
