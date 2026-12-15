const bytes = text => new TextEncoder().encode(text);
const hex = data => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join('');
const fromHex = str => Uint8Array.from(str.match(/../g), b => parseInt(b, 16));
const hmac = secret => crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function verify(secret, data, signature) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  return crypto.subtle.verify('HMAC', await hmac(secret), fromHex(signature), data);
}

export async function issueSession(secret, supplied) {
  if (typeof supplied !== 'string') return;
  const key = await hmac(secret);
  const digest = await crypto.subtle.sign('HMAC', key, bytes(secret));
  if (!await crypto.subtle.verify('HMAC', key, digest, bytes(supplied))) return;
  const expiry = String(Date.now() + 7 * 86_400_000);
  return expiry + '.' + hex(await crypto.subtle.sign('HMAC', key, bytes(expiry)));
}

export function authenticated(secret, cookie) {
  const match = cookie?.match(/(?:^|;\s*)__Host-session=(\d+)\.([a-f0-9]{64})(?:;|$)/);
  return match && Number(match[1]) > Date.now() && verify(secret, bytes(match[1]), match[2]);
}

const aesKey = secret => crypto.subtle.importKey('raw', fromHex(secret), 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function seal(secret, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), bytes(token));
  return hex(iv) + hex(ciphertext);
}

export async function unseal(secret, sealed) {
  const iv = fromHex(sealed.slice(0, 24));
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aesKey(secret), fromHex(sealed.slice(24)));
  return new TextDecoder().decode(data);
}
