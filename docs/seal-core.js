// Portleaf Seal v1. All amounts are canonical decimal strings in micro-GNOT.
// Never sign, fetch, or persist anything in this module.
import {address, hex, pollId, REALM, sha, toHex} from './core.js'

export const SEAL_REALM = REALM.replace('/revealcheck/', '/portleaf/')
export const validId = s => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s)
const uint = s => typeof s === 'string' && /^[1-9][0-9]{0,15}$/.test(s) && Number.isSafeInteger(Number(s))
function check(ok) {
  if (!ok) throw Error('Invalid Seal record')
}

export function microGnot(text) {
  check(typeof text === 'string' && /^(0|[1-9]\d{0,9})(\.\d{1,6})?$/.test(text))
  const [whole, part = ''] = text.split('.')
  const units = (whole + part.padEnd(6, '0')).replace(/^0+/, '')
  check(uint(units))
  return units
}

export function gnot(amount) {
  check(uint(amount))
  const digits = amount.padStart(7, '0')
  const fraction = digits.slice(-6).replace(/0+$/, '')
  return digits.slice(0, -6) + (fraction ? '.' + fraction : '')
}

function terms(r) {
  check(['dev', 'onyx-1', 'gnoland-1'].includes(r.chain) && validId(r.id))
  check(address(r.owner) && address(r.issuer) && address(r.payee))
  check(hex(r.fileHash) && uint(r.amount) && pollId(r.expires))
  return [r.chain, SEAL_REALM, REALM, r.owner, r.id, r.issuer, r.fileHash,
    r.payee, 'ugnot', r.amount, r.expires].join('|')
}

export function digest(r) {
  return sha('portleaf/v1|' + terms(r))
}

// The title commits to the terms before a poll ID exists. The signed Open
// transaction binds the resulting poll ID. A local line is never proof of it.
export async function receiptLine(r) {
  check(pollId(r.poll) && Number.isSafeInteger(r.issuedAt) && r.issuedAt >= 0 && r.issuedAt < r.expires)
  return ['ps1', terms(r), r.poll, await digest(r), r.issuedAt].join('|')
}

export async function parseReceipt(line, chain, owner, id) {
  check(typeof line === 'string' && line.length <= 1024)
  const f = line.split('|')
  check(f.length === 15 && f[1] === chain && f[4] === owner && f[5] === id)
  const r = {chain, owner, id, issuer:f[6], fileHash:f[7], payee:f[8], amount:f[10],
    expires:Number(f[11]), poll:Number(f[12]), digest:f[13], issuedAt:Number(f[14])}
  check(line === await receiptLine(r))
  return r
}

export async function hashFile(file) {
  check(file && file.size <= 32 * 1024 * 1024)
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())))
}

export function matches(r, fileHash, payee, price) {
  try {
    return hex(fileHash) && r.fileHash === fileHash && address(payee) &&
      r.payee === payee && r.amount === microGnot(price)
  } catch { return false }
}

export function canIssue(record, poll, now) {
  return record.issuedAt === 0 && now < record.expires && poll?.phase === 'closed' &&
    (poll.yes > 0 || poll.no > 0)
}
