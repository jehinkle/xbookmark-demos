// Web Crypto: SHA-256 hash chain + ECDSA P-256 demo keys (in-memory, NOT Part 11).
const enc = new TextEncoder()
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('')
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export const sha256 = async (str) => hex(await crypto.subtle.digest('SHA-256', enc.encode(str)))
export function canon(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
  return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
}
export async function genKeys(roles) {
  const out = {}
  for (const r of roles) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const raw = await crypto.subtle.exportKey('raw', kp.publicKey)
    out[r] = { ...kp, fp: (await sha256(String.fromCharCode(...new Uint8Array(raw)))).slice(0, 16) }
  }
  return out
}
export const sign = async (key, msg) => b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(msg)))
export const verifySig = async (key, sig, msg) => crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(sig), enc.encode(msg))
