// Pure comparison and format helpers. No network, persistence or DOM access.
export const REALM = 'gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1'
export const HOUSE = 'gno.land/r/g1gk2pslhmpps3net7957gm64tw3lu97dw20jrnz/house/v1'
export const FORMAT = 'revealcheck/v1'
const bech32Alphabet = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
const bech32Generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]

// Gno hashes the canonical lowercase address. BIP-173 expands the prefix
// "g" to [3, 0, 7], followed by a 20-byte payload and six checksum symbols.
export function address(v) {
  if (typeof v !== 'string' || v.length !== 40 || !v.startsWith('g1')) return false
  let check = 1
  for (const symbol of [3, 0, 7, ...Array.from(v.slice(2), c => bech32Alphabet.indexOf(c))]) {
    if (symbol < 0) return false
    const high = check >>> 25
    check = ((check & 0x1ffffff) << 5) ^ symbol
    for (let i = 0; i < 5; i++) {
      if (high & (1 << i)) check ^= bech32Generators[i]
    }
  }
  return check === 1
}

export const hex = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
export const pollId = v => Number.isSafeInteger(v) && v > 0
const field = v => typeof v === 'string' && v.length > 0 && v.length <= 512 && !/[|\x00-\x1f\ufffd\ud800-\udfff]/u.test(v)
export const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
export async function sha(input) {
  const data = new TextEncoder().encode(input)
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
}

function requireValid(condition) {
  if (!condition) throw new Error('Invalid ballot')
}

export function canonical(record) {
  const {format, chain, realm, poll, voter, choice, salt} = record
  requireValid(format === FORMAT && ['onyx-1', 'dev', 'gnoland-1'].includes(chain))
  requireValid(realm === REALM && pollId(poll) && address(voter))
  requireValid(['yes', 'no'].includes(choice) && hex(salt))
  return [format, chain, realm, poll, voter, choice, salt].join('|')
}

export async function prepare(chain, poll, voter, choice) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(32)))
  const file = { format: FORMAT, chain, realm: REALM, poll, voter, choice, salt }
  return {...file, hash: await sha(canonical(file))}
}

// Chapter TXT v1 exports may contain a display name before the address.
function chapter(text) {
  const lines = text.trimEnd().split(/\r?\n/)
  requireValid(lines.length === 7 && lines[0].startsWith('Chapter sealed vote.'))
  const values = ['organisation', 'election', 'voter', 'candidate', 'salt', 'sealed hash'].map((name,i) => {
    const prefix = name + ': '
    requireValid(lines[i+1].startsWith(prefix))
    return lines[i+1].slice(prefix.length)
  })
  const [org, poll, voter, display, salt, hash] = values
  const candidate = display.match(/\((g1[a-z0-9]+)\)$/)?.[1] || display
  requireValid(/^[a-z0-9-]{3,32}$/.test(org) && /^[1-9][0-9]{0,18}$/.test(poll))
  requireValid(/^[A-Za-z0-9_-]{16,128}$/.test(salt) && address(voter) && address(candidate))
  return {format: 'chapter/v1', context:{org,poll,voter}, input:['chapter/v1',org,poll,voter,candidate,salt].join('|'),hash}
}

function parseReceipt(text) {
  let obj
  // Native syntax errors can quote part of a private backup.
  try { obj = JSON.parse(text) } catch { throw new Error('Invalid ballot') }
  requireValid(obj && !Array.isArray(obj) && typeof obj === 'object')
  // Both exports are flat. Count member separators outside string literals
  // to catch keys overwritten by JSON.parse, including escaped duplicates.
  const structure = text.replace(/"(?:[^"\\]|\\.)*"/g, '')
  requireValid(structure.split(':').length - 1 === Object.keys(obj).length)
  // A fractional or exponential poll number can round to a valid integer.
  requireValid(!/[.eE]/.test(structure))
  return obj
}

// Explicit formats only. Return hashes and public context, never private payloads.
export async function inspect(text) {
  requireValid(typeof text === 'string' && text.length <= 65536 && new TextEncoder().encode(text).length <= 65536)
  let input, hash, format, context
  if (text.startsWith('Chapter sealed vote.')) {
    ;({input, hash, format, context} = chapter(text))
  } else {
    const obj = parseReceipt(text)
    hash = obj.hash
    if (obj.format === FORMAT) {
      requireValid(Object.keys(obj).length === 8)
      input = canonical(obj)
      const {chain, realm, poll, voter} = obj
      context = {chain, realm, poll, voter}
      format = FORMAT
    } else {
      const {lot,bid,salt,bidder} = obj
      const fields = ['v','house','chain','lot','bid','deposit','salt','hash','bidder','at','status']
      requireValid(obj.v === undefined || obj.v === 1)
      requireValid(Object.keys(obj).every(k => fields.includes(k) && (k === 'v' || typeof obj[k] === 'string')))
      requireValid([lot,bid,salt].every(field) && address(bidder))
      requireValid(/^[1-9][0-9]*$/.test(lot) && /^[1-9][0-9]*$/.test(bid))
      requireValid(bid.length < 19 || (bid.length === 19 && bid <= '9223372036854775807'))
      format = 'hushbid/v1'
      // The digest omits chain and house. Only a receipt explicitly naming
      // this deployment can take part in a live lookup.
      if (obj.house===HOUSE && obj.chain==='onyx-1')
        context = {chain:obj.chain, realm:HOUSE, poll:lot, voter:bidder}
      input = [format,lot,bid,salt,bidder].join('|')
    }
  }
  requireValid(hex(hash))
  const computed = await sha(input)
  return {format, hash:computed, intact:computed===hash, context}
}

export function compare(file, ref) {
  if (!file) return 'invalid'
  if (!file.intact) return 'corrupt'
  if (ref?.lookup) ref=ref.lookup(file)
  if (ref?.other) return 'other'
  if (!ref || !hex(ref.hash)) return 'unknown'
  if (ref.context) {
    if (file.format!==FORMAT || !file.context || ['chain','realm','voter','poll'].some(k=>file.context[k]!==ref.context[k])) return 'other'
  }
  return file.hash === ref.hash ? 'match' : 'different'
}

export function parseProof(text, ctx) {
  const parts = text.split('|')
  const [tag,chain,poll,voter,revision,hash,opened,phase,height] = parts
  const positive = x => /^[1-9][0-9]*$/.test(x) && Number.isSafeInteger(Number(x))
  requireValid(parts.length===9 && tag==='rc1' && chain===ctx.chain && ctx.realm===REALM)
  requireValid(poll===String(ctx.poll) && pollId(ctx.poll) && voter===ctx.voter && address(voter))
  requireValid((revision==='0' ? hash==='' && opened==='false' : positive(revision) && hex(hash)))
  requireValid(['true','false'].includes(opened) && ['voting','reveal','closed'].includes(phase) && positive(height))
  requireValid(phase!=='voting' || opened==='false')
  return {hash, revision:Number(revision), opened:opened==='true', phase, height:Number(height),context:ctx}
}
