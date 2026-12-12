const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { chromium } = require('playwright')
const site = require('./site.cjs')

const main = 'gnoland-1', onyx = 'onyx-1'
const providers = {
  [main]: ['https://rpc.gno.land'],
  [onyx]: ['https://onyx.rpc.onbloc.xyz', 'https://rpc.onyx.testnets.gno.land']
}

test('mainnet activation, local backup and network changes keep commitments separate', async t => {
  const { REALM } = await import('../../docs/core.js')
  const { voter } = await import('../../docs/samples.js')
  const origin = await site(t)
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 375, height: 840 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(6000)
  const pending = new Map(), problems = []
  page.on('pageerror', e => problems.push(e.message))
  let loading = true
  await page.context().route('**/*', async route => {
    const req = route.request()
    if (req.method() === 'GET' && !req.postData()) {
      if (loading && new URL(req.url()).origin === origin) return route.continue()
      // Only one exact public query and its status check per expected provider.
      if (pending.has(req.url())) {
        const result = pending.get(req.url())
        pending.delete(req.url())
        return route.fulfill({ headers: { 'Access-Control-Allow-Origin': origin }, json: { result: await result } })
      }
    }
    problems.push('Unexpected ' + req.method() + ' ' + req.resourceType())
    return route.abort()
  })
  function expectQuery(chain, kind, key, data) {
    assert.deepEqual(problems, [])
    assert.equal(pending.size, 0)
    const hex = Buffer.from(key).toString('hex')
    const suffix = kind === 'qpkgmeta_json' ? '&height=189' : ''
    const response = { Height: '0', ResponseBase: { Error: null, Data: Buffer.from(data).toString('base64') } }
    for (const rpc of providers[chain]) {
      pending.set(rpc + '/status', {
        node_info: { network: chain }, sync_info: {
          latest_block_height: '189', latest_block_time: new Date().toISOString(), catching_up: false
        }
      })
      pending.set(rpc + '/abci_query?path=%22vm%2F' + kind + '%22&data=0x' + hex + suffix, { response })
    }
  }
  async function check(meta, allowed) {
    expectQuery(main, 'qpkgmeta_json', REALM, JSON.stringify({ path: REALM, ...meta }))
    await page.click('#checkPackage')
    await page.locator('#checkPackage:enabled').waitFor()
    assert.equal(pending.size, 0)
    assert.equal(await page.isEnabled('#make'), allowed)
    assert.equal(await page.isVisible('.realm-action'), allowed)
  }

  await page.goto(origin)
  await page.locator('#list .match').waitFor()
  loading = false
  await page.click('[data-mode="new"]')
  assert.equal(await page.inputValue('#network'), onyx)
  await page.selectOption('#network', main)
  assert.equal(await page.isEnabled('#make'), false)

  // A late mainnet status from the first visit must not unlock another visit.
  expectQuery(main, 'qpkgmeta_json', REALM, JSON.stringify({ path: REALM, status: 'live', height: 165 }))
  const metadataURL = [...pending.keys()].find(url => url.includes('qpkgmeta_json'))
  const previous = pending.get(metadataURL)
  const delayed = Promise.withResolvers()
  pending.set(metadataURL, delayed.promise)
  await Promise.all([page.waitForRequest(metadataURL), page.click('#checkPackage')])
  await page.selectOption('#network', onyx)
  await page.selectOption('#network', main)
  const finished = page.waitForEvent('requestfinished', req => req.url() === metadataURL)
  delayed.resolve(previous)
  await finished
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  assert.equal(await page.isEnabled('#make'), false)
  assert.equal(await page.isVisible('.realm-action'), false)

  await page.fill('#poll', '17')
  await page.fill('#who', voter)
  assert.equal(await page.isEnabled('#make'), false)
  await check({ status: 'absent' }, false)
  await check({ status: 'inert', pending: true, height: 165 }, false)
  await check({ status: 'live', pending: true, height: 165 }, false)
  await check({ status: 'live', height: 9999 }, false) // Invalid future block
  await check({ status: 'live', height: 165 }, true)
  await check({ status: 'absent' }, false)
  await check({ status: 'live', height: 165 }, true)
  assert.equal(new URL(await page.getAttribute('.realm-action', 'href')).origin, 'https://gno.land')

  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#make')])
  const path = await download.path()
  const ballot = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(ballot.chain, main)
  assert.equal(ballot.realm, REALM)
  assert.equal(ballot.voter, voter)
  assert.equal(ballot.poll, 17)
  assert.match(ballot.salt, /^[a-f0-9]{64}$/)
  const input = ['revealcheck/v1', main, REALM, 17, voter, ballot.choice, ballot.salt].join('|')
  assert.equal(ballot.hash, createHash('sha256').update(input).digest('hex'))
  assert.equal(await page.isVisible('#verifyReceipt'), true)
  await page.setInputFiles('#receiptInput', path)
  await page.locator('#receiptResult[data-state="match"]').waitFor()
  await page.click('#compareOnyx')
  await page.locator('#list .unknown').waitFor()
  assert.equal(await page.inputValue('#network'), main)
  assert.equal(await page.inputValue('#poll'), '17')
  assert.equal(await page.inputValue('#who'), voter)
  assert.equal(await page.getAttribute('#live', 'aria-pressed'), 'true')

  // Supply the identical public hash on each chain. Even an exact hash match
  // does not override the chain encoded in the locally selected backup.
  for (const [chain, verdict] of [[main, 'match'], [onyx, 'other']]) {
    if (chain === onyx) {
      await page.selectOption('#network', onyx)
      await page.locator('#list .unknown').waitFor()
      assert.equal(await page.locator('#list .match').count(), 0)
      await page.fill('#poll', '17')
      await page.fill('#who', voter)
    }
    assert.equal(await page.locator('#list .file').count(), 1)
    assert.ok(!page.url().includes(voter))
    expectQuery(chain, 'qrender', REALM + ':proof/17/' + voter,
      ['rc1', chain, 17, voter, 1, ballot.hash, false, 'voting', 189].join('|'))
    await page.click('#read')
    await page.locator('#list .' + verdict).waitFor()
    assert.equal(pending.size, 0)
    assert.deepEqual(problems, [])
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
})
