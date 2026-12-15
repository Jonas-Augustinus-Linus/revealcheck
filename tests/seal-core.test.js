import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {microGnot, gnot, digest, receiptLine, parseReceipt, hashFile, matches, canIssue} from '../docs/seal-core.js'

const owner = 'g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr'
const payee = 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5'
const id = '12'.repeat(16)
const record = {owner, issuer:owner, payee, id, chain:'onyx-1', amount:'1234567',
  fileHash:'ab'.repeat(32), expires:1900000000, poll:42, issuedAt:0}

test('micro-GNOT conversions avoid rounding, ambiguity and overflow', () => {
  for (const units of ['1','10','999999','1000000','1234567','9007199254740991']) {
    assert.equal(microGnot(gnot(units)), units)
  }
  assert.equal(microGnot('1.230000'), '1230000')
  for (const s of ['0.0','01','0.0000001','9007199254.740992','1e1','+1','-1','1.','1. 2',1]) {
    assert.throws(() => microGnot(s))
  }
})

test('receipt canonicalization binds the full request and checks an independent public context', async () => {
  const input = ['portleaf/v1','onyx-1','gno.land/r/'+owner+'/portleaf/v1',
    'gno.land/r/'+owner+'/revealcheck/v1',owner,id,owner,'ab'.repeat(32),
    payee,'ugnot','1234567','1900000000'].join('|')
  const hash = createHash('sha256').update(input).digest('hex')
  assert.equal(await digest(record), hash)
  const line = await receiptLine(record)
  assert.deepEqual(await parseReceipt(line,'onyx-1',owner,id), {...record, digest:hash})
  for (const bad of [line+'|x',line.replace('ugnot','gnot'),line.replace('1234567','1234568'),
    line.replace('|42|','|042|'),line.replace('/portleaf/', '/other/'),line.replace(/0$/, '1900000000'),
    line.replace(record.fileHash, 'ff'.repeat(32)),line.replace(hash, '00'.repeat(32))]) {
    await assert.rejects(parseReceipt(bad,'onyx-1',owner,id))
  }
  for (const ctx of [['dev',owner,id],['onyx-1',payee,id],['onyx-1',owner,'ff'.repeat(16)]]) {
    await assert.rejects(parseReceipt(line,...ctx))
  }
  for (const patch of [{id:'aa'}, {chain:'staging'}, {issuer:owner+' '}, {amount:'1.0'}, {expires:1.5}, {poll:0}]) {
    await assert.rejects(receiptLine({...record,...patch}))
  }
})

test('byte comparison, payment terms, closing and expiry are independent gates', async () => {
  const fileHash = await hashFile(new Blob(['abc']))
  const r = {...record,fileHash}
  assert.equal(fileHash,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.ok(matches(r,fileHash,payee,'1.234567'))
  assert.ok(!matches(r,await hashFile(new Blob(['abc\n'])),payee,'1.234567'))
  assert.ok(!matches(r,fileHash,owner,'1.234567'))
  assert.ok(!matches(r,fileHash,payee,'1.234568'))
  await assert.rejects(hashFile({size:33554433}))
  const poll = {phase:'closed',yes:0,no:1}
  assert.ok(canIssue(r,poll,r.expires-1))
  assert.ok(!canIssue(r,poll,r.expires))
  assert.ok(!canIssue({...r,issuedAt:123},poll,124))
  assert.ok(!canIssue(r,{...poll,no:0},1))
  assert.ok(!canIssue(r,{...poll,phase:'reveal'},1))
})

test('Web Crypto exactly reproduces the Gno TestSeal poll title', async()=>{
  assert.equal(await digest({...record,issuer:payee,
    payee:'g1f4v282mwyhu29afke4vq5r2xzcm6z3ftnugcnv',id:'ab'.repeat(16),
    amount:'3500000',expires:1800000400,fileHash:'12'.repeat(32)}),
    '3c6aa96df6a66e003ec075cacc91977c494addf8de2c64a6a6cf281330996bbc')
})
