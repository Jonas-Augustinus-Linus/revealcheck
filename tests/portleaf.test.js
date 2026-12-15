import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {fingerprint, parsePortleaf} from '../docs/portleaf.js'

// Synthetic dev receipt with a three-byte attachment, "abc".
const digest = text => createHash('sha256').update(text).digest('hex')
const invoice = {
  id:8, status:'paid', recipient:'g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr',
  ugnot:'2500000', created:1797379200, expires:1797984000,
  file:'0f'.repeat(16), revision:2, sha256:digest('abc'),
  reference:'79fe3d26d9ed6dd8c750563310982eeed53f21b21f0c30728f0ce9d422da957c',
  payer:'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5', height:12,
  paid:1797379230, cancelled:0
}
const receipt = {
  network:'dev', realm:'gno.land/r/demo/portleaf/v1', invoice, height:12, hex:'ab'.repeat(32),
  hash:Buffer.alloc(32, 0xab).toString('base64'), time:'2026-12-16T00:00:30.000Z'
}
const encode = (changes={}, fields={}) => JSON.stringify({...receipt, ...changes, invoice:{...invoice,...fields}})
const reject = input => assert.rejects(parsePortleaf(input), {message:'Invalid Portleaf receipt'})

test('Portleaf exposes only the document and request fields, not a payment verdict', async () => {
  const expected = {
    reference:invoice.reference, invoiceId:'8', payee:invoice.recipient,
    amount:'2500000', fileHash:digest('abc'), expires:invoice.expires
  }
  assert.deepEqual(await parsePortleaf(JSON.stringify(receipt, null, 2)), expected)
  assert.deepEqual(await parsePortleaf(encode({time:'2026-12-16T09:00:30.123456789+09:00'})), expected)
})

test('Portleaf fingerprints bind the file size and exact marker encoding', async () => {
  const raw = digest('abc')
  const marker = await fingerprint(raw, 3)
  assert.equal(marker,'a54670e4df5b277b5ff44c717460bfccfe08ee88703dd03b15d540013ba0b209')
  assert.notEqual(marker, await fingerprint(raw, 4))
  const reference = digest(['portleaf/request/v1','dev',receipt.realm,8,invoice.recipient,
    invoice.ugnot,invoice.created,invoice.expires,invoice.file,2,marker].join('|'))
  assert.equal((await parsePortleaf(encode({}, {sha256:marker,reference}))).fileHash, marker)
  for (const bytes of [0,-1,3.2,Number.MAX_SAFE_INTEGER+1,'3',null]) {
    await assert.rejects(fingerprint(raw, bytes))
  }
  await assert.rejects(fingerprint(raw.toUpperCase(), 3))
})

test('Portleaf refuses mixed contexts, inconsistent transfer metadata and changed terms', async () => {
  for (const patch of [
    {network:'onyx-1'}, {realm:receipt.realm+'/other'}, {height:11}, {hex:'bc'.repeat(32)},
    {hash:receipt.hex}, {time:'2026-12-16T00:00:31Z'}, {time:null}, {extra:true}
  ]) await reject(encode(patch))
  for (const patch of [
    {status:'open'}, {cancelled:1}, {height:11}, {payer:invoice.recipient},
    {payer:'g1'+'x'.repeat(38)}, {recipient:'bad'}, {reference:digest('')}, {sha256:digest('xyz')},
    {file:'ab'.repeat(16)}, {revision:3}, {ugnot:invoice.ugnot.slice(1)}, {ugnot:2500000},
    {paid:invoice.expires}, {expires:invoice.expires+60}, {id:9}, {id:undefined}, {secret:'test'}
  ]) await reject(encode({},patch))
})

test('Portleaf refuses timestamps that normalize to a different calendar day', async () => {
  const paid = Date.parse('2026-03-02T00:00:00Z')/1000
  const p = {...invoice, paid, created:paid-60, expires:paid+600}
  p.reference = digest(['portleaf/request/v1','dev',receipt.realm,p.id,p.recipient,
    p.ugnot,p.created,p.expires,p.file,p.revision,p.sha256].join('|'))
  await reject(encode({time:'2026-02-30T00:00:00Z'},p))
  await reject(encode({time:'2026-03-01T24:00:00Z'},p))
})

test('Portleaf rejects invalid requests even with a recomputed reference',async () => {
  for (const patch of [
    {file:'',revision:0,sha256:''}, {revision:0}, {file:'wildcard'}, {sha256:'a'.repeat(63)},
    {ugnot:'01'}, {ugnot:'0'}, {ugnot:'1000000000001'}, {id:1e12},
    {created:invoice.created-1}, {expires:invoice.created+240}, {expires:invoice.created+2592060}
  ]) {
    const p = {...invoice,...patch}
    p.reference = digest(['portleaf/request/v1','dev',receipt.realm,p.id,p.recipient,
      p.ugnot,p.created,p.expires,p.file,p.revision,p.sha256].join('|'))
    await reject(encode({},p))
  }
})

test('Portleaf rejects ambiguous JSON, malformed or large input without echoing content', async () => {
  for (const input of [
    null, '[]', '{}', '{"invoice":null}', 'secret-not-json', ' '.repeat(65537)+encode(),
    encode().replace('"network":','"network":"mainnet","network":'),
    encode().replace('"id":','"\\u0069d":7,"id":'),
    encode().replace('"id":8','"id":8e0'),
    encode().replace('"id":8','"id":8.0000000000000001'),
    encode().replaceAll('"height":12','"height":9007199254740992'),
    encode().replace('"cancelled":0','"cancelled":-0')
  ]) await reject(input)
})
