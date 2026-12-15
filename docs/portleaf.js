// Local adapter for Portleaf's development receipt.json (reference.js and archive.js).
// Matching the request reference cannot authenticate the signer or prove settlement.
import {address, hex, sha} from './core.js'

const devRealm = 'gno.land/r/demo/portleaf/v1'
const receiptFields = ['invoice','network','realm','height','hash','hex','time']
const invoiceFields = ['id','status','recipient','ugnot','created','expires','file','revision',
  'sha256','reference','payer','paid','height','cancelled']
const positive = value => Number.isSafeInteger(value) && value > 0

export async function fingerprint(hash, bytes) {
  if (!hex(hash) || !positive(bytes)) throw new Error('Invalid Portleaf fingerprint')
  // Both field order and whitespace belong to the attachment being hashed.
  return sha(JSON.stringify({format:'portleaf.sha256.v1', bytes, sha256:hash}, null, 2))
}

function requireValid(ok) {
  if (!ok) throw new Error('Invalid Portleaf receipt')
}

function checkKeys(value, names) {
  requireValid(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key)))
}

function decode(text) {
  requireValid(typeof text === 'string' && text.length <= 65536 &&
    new TextEncoder().encode(text).length <= 65536)
  let record
  try { record = JSON.parse(text) } catch { throw new Error('Invalid Portleaf receipt') }
  checkKeys(record, receiptFields)
  checkKeys(record.invoice, invoiceFields)
  // Both levels have fixed fields. Count all members, including any overwritten
  // by JSON.parse, and allow only unsigned decimal integers outside strings.
  const structure = text.replace(/"(?:[^"\\]|\\.)*"/g, '')
  requireValid(structure.split(':').length - 1 === receiptFields.length + invoiceFields.length &&
    !/[^0-9\s{},:]/.test(structure))
  return record
}

export async function parsePortleaf(text) {
  const r = decode(text)
  const p = r.invoice
  requireValid(r.network === 'dev' && r.realm === devRealm && positive(r.height) && hex(r.hex))
  const tx = r.hex.match(/../g).map(pair => parseInt(pair, 16))
  requireValid(btoa(String.fromCharCode(...tx)) === r.hash)
  requireValid(p.status === 'paid' && p.cancelled === 0 && r.height === p.height &&
    address(p.payer) && address(p.recipient) && p.payer !== p.recipient)
  requireValid(positive(p.created) && positive(p.paid) && positive(p.expires) &&
    p.created <= p.paid && p.paid < p.expires)
  const lifetime = p.expires - p.created
  requireValid(lifetime >= 300 && lifetime <= 2592000 && lifetime % 60 === 0)
  requireValid(typeof r.time === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(r.time) &&
    Math.floor(Date.parse(r.time)/1000) === p.paid)
  // Date.parse accepts dates such as February 30 and rolls them forward.
  const day = r.time.slice(0, 10)
  requireValid(new Date(day).toISOString().slice(0, 10) === day && Number(r.time.slice(11,13)) < 24)
  requireValid(positive(p.id) && p.id < 1e12 && typeof p.ugnot === 'string' &&
    /^[1-9][0-9]{0,12}$/.test(p.ugnot) && Number(p.ugnot) <= 1e12)
  requireValid(typeof p.file === 'string' && /^[0-9a-f]{32}$/.test(p.file) &&
    positive(p.revision) && hex(p.sha256) && hex(p.reference))

  const reference = await sha(['portleaf/request/v1', r.network, r.realm, p.id, p.recipient,
    p.ugnot, p.created, p.expires, p.file, p.revision, p.sha256].join('|'))
  requireValid(reference === p.reference)
  return {reference, invoiceId:String(p.id), payee:p.recipient, amount:p.ugnot,
    fileHash:p.sha256, expires:p.expires}
}
