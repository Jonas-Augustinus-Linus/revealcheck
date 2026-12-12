// Pure comparison and format helpers. No network, persistence or DOM access.
export const REALM = 'gno.land/r/g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr/revealcheck/v1'
export const FORMAT = 'revealcheck/v1'
export const address = v => typeof v === 'string' && /^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(v)
export const hex = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
export const pollId = v => Number.isSafeInteger(v) && v > 0
const field = v => typeof v === 'string' && v.length > 0 && v.length <= 512 && !/[|\x00-\x1f]/.test(v)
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
  requireValid([org,poll,salt].every(field) && address(voter) && address(candidate))
  return {format: 'chapter/v1', input:['chapter/v1',org,poll,voter,candidate,salt].join('|'),hash}
}

// Explicit formats only. Return hashes and public context, never private payloads.
export async function inspect(text) {
  requireValid(typeof text === 'string' && text.length <= 65536)
  let input, hash, format, context
  if (text.startsWith('Chapter sealed vote.')) {
    ;({input, hash, format} = chapter(text))
  } else {
    const obj = JSON.parse(text)
    requireValid(obj && !Array.isArray(obj) && typeof obj === 'object')
    hash = obj.hash
    if (obj.format === FORMAT) {
      input = canonical(obj)
      const {chain, realm, poll, voter} = obj
      context = {chain, realm, poll, voter}
      format = FORMAT
    } else {
      const {lot,bid,salt,bidder} = obj
      requireValid(!obj.format && [lot,bid,salt].every(field) && address(bidder))
      requireValid(/^\d+$/.test(lot) && /^\d+$/.test(bid))
      format = 'hushbid/v1'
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
  if (!ref || !hex(ref.hash)) return 'unknown'
  if (ref.context) {
    if (!file.context || ['chain','realm','voter','poll'].some(k=>file.context[k]!==ref.context[k])) return 'other'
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
