import {test} from 'node:test'
import assert from 'node:assert/strict'
import {address, canonical, FORMAT, inspect, parseProof, prepare, REALM, sha} from '../docs/core.js'
import {lookup} from '../docs/network.js'
import {voter} from '../docs/samples.js'

const other = 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5'
const typo = voter.slice(0,-1) + 'q'
const ctx = {chain:'onyx-1', realm:REALM, poll:1, voter}
const ballot = {format:FORMAT, ...ctx, choice:'yes', salt:'a'.repeat(64)}
ballot.hash = await sha(canonical(ballot))
const encoded = JSON.stringify(ballot)

test('Gno address checksum covers every payload and checksum symbol', () => {
  assert.ok(address(voter))
  assert.ok(address(other))
  for (let i = 2; i < voter.length; i++) {
    const change = voter[i] === 'q' ? 'p' : 'q'
    assert.equal(address(voter.slice(0,i) + change + voter.slice(i+1)), false)
  }
  for (const bad of [null, {}, voter.toUpperCase(), voter.slice(1), voter + ' ', 'a' + voter.slice(1)]) {
    assert.equal(address(bad), false)
  }
})

test('an address typo cannot create a ballot, pass a proof or reach an RPC', async () => {
  await assert.rejects(prepare(ctx.chain, 1, typo, 'yes'))
  await assert.rejects(inspect(encoded.replace(voter, typo)))
  const proof = ['rc1', ctx.chain, 1, typo, 1, ballot.hash, false, 'voting', 5].join('|')
  assert.throws(() => parseProof(proof, {...ctx, voter:typo}))
  let requests = 0
  await assert.rejects(lookup(1, typo, () => { requests++ }))
  assert.equal(requests, 0)
})

test('duplicate keys, mixed formats and rounded poll numbers cannot produce matches', async () => {
  for (const input of [
    '{"choice":"no",' + encoded.slice(1),
    '{"ch\\u006fice":"no",' + encoded.slice(1),
    JSON.stringify({...ballot, lot:'1', bid:'20', bidder:voter}),
    encoded.replace('"poll":1', '"poll":1.0000000000000001'),
    encoded.replace('"poll":1', '"poll":10e-1')
  ]) await assert.rejects(inspect(input))
})

test('backup parse errors do not quote file contents, and the size limit counts UTF-8 bytes', async () => {
  await assert.rejects(inspect('{"salt":private-value}'), {message:'Invalid ballot'})
  const input = ['Chapter sealed vote.', 'organisation: studio', 'election: 4', 'voter: '+voter,
    'candidate: '+other, 'salt: public-test-only', 'sealed hash: '+ballot.hash].join('\n')
  await assert.rejects(inspect(input.replace(other, typo)))
  const large = input.replace(other, '한'.repeat(22000)+' ('+other+')')
  assert.ok(large.length < 65536)
  await assert.rejects(inspect(large))
})

test('single Hushbid receipt preserves exported metadata compatibility and discards private fields', async () => {
  const data = {
    v:1, chain:'onyx-1', house:'gno.land/r/'+other+'/house/v1', lot:'1', bid:'60000000',
    deposit:'100000000', salt:'00ff', bidder:other, at:'2026-12-12T00:00:00.000Z', status:'pending',
    hash:'0004523f329414ace851d419530256cd0ffa758b4fe88d8624792dd542ce748d'
  }
  const inspected = await inspect(JSON.stringify(data, null, 2))
  assert.deepEqual(inspected, {format:'hushbid/v1', hash:data.hash, intact:true, context:undefined})
  for (const patch of [{v:2}, {format:null}, {bidder:typo}, {bid:25}, {bids:[data]}, {salt:'\ud800'}]) {
    await assert.rejects(inspect(JSON.stringify({...data, ...patch})))
  }
})
