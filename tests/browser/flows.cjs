const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright')
const site = require('./site.cjs')

const providers = ['https://onyx.rpc.onbloc.xyz', 'https://rpc.onyx.testnets.gno.land']
function mockReads({ realm, poll, voter, hash }) {
  const key = Buffer.from(`${realm}:proof/${poll}/${voter}`).toString('hex')
  const proof = `rc1|onyx-1|${poll}|${voter}|1|${hash}|false|reveal|189`
  const status = { node_info: { network: 'onyx-1' }, sync_info: {
    latest_block_height: '189', latest_block_time: new Date().toISOString(), catching_up: false
  } }
  const response = { ResponseBase: { Data: Buffer.from(proof).toString('base64') } }
  return new Map(providers.flatMap(origin => [
    [origin + '/status', status],
    [origin + '/abci_query?path=%22vm%2Fqrender%22&data=0x' + key, { response }]
  ]))
}

for (const [lang, width] of [['en', 1280], ['ko', 375]]) {
  test(`${lang} at ${width}px • backup lifecycle and privacy`, async t => {
    const origin = await site(t)
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width, height: 850 }, serviceWorkers: 'block' })
    page.setDefaultTimeout(6000)
    const problems = []
    page.on('pageerror', e => problems.push(e.message))
    let loading = true, favicon, pending = new Map()
    await page.context().route('**/*', route => {
      const req = route.request()
      if (req.method() === 'GET' && !req.postData()) {
        // Chromium may reload the same site icon when the app changes its view URL.
        if (new URL(req.url()).origin === origin && (loading || req.url() === favicon)) return route.continue()
        // Permit only the exact public lookup URLs once the user clicks Read.
        const result = pending.get(req.url())
        if (result) {
          pending.delete(req.url())
          return route.fulfill({ headers: { 'Access-Control-Allow-Origin': origin }, json: { result } })
        }
      }
      problems.push('Unexpected request: ' + req.method() + ' ' + req.resourceType())
      return route.abort()
    })

    await page.goto(origin + '/?lang=' + lang)
    favicon = await page.locator('link[rel=icon]').evaluate(el => el.href)
    const row = (i, state) => page.locator(`#list [data-file="${i}"].${state}`).waitFor()
    await row(1, 'match')
    await row(0, 'different')
    loading = false
    assert.equal(await page.locator('html').getAttribute('lang'), lang)
    await page.click('[data-i="0"]')
    await row(0, 'match')
    await row(1, 'different')
    await page.click('[data-i="2"]')
    await row(0, 'unknown')
    await row(1, 'unknown')

    // Check both the replay and its handoff against the independent on-disk fixtures.
    for (const [block, letter] of [[25, 'A'], [27, 'B'], [85, 'B']]) {
      const name = `vote-${letter}.json`
      const { hash } = JSON.parse(readFileSync(join(__dirname, '../../examples/gnodev', name)))
      await page.click('[data-mode="replay"]')
      const step = page.locator(`[data-block="${block}"]`)
      await step.click()
      assert.equal(await step.getAttribute('aria-pressed'), 'true')
      const matched = page.locator('#list .match')
      assert.ok((await matched.innerText()).includes(name))
      await page.click('#comparePair')
      assert.equal(await page.getAttribute('#manual', 'aria-pressed'), 'true')
      assert.equal(await page.inputValue('#hash'), hash)
      assert.ok((await matched.innerText()).includes(name))
      assert.equal(await page.locator('#list .different').count(), 1)
    }

    const { voter } = await import('../../docs/samples.js')
    await page.click('[data-mode="new"]')
    await page.fill('#poll', '17')
    await page.fill('#who', voter)
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#make')])
    const path = await download.path()
    const backup = JSON.parse(readFileSync(path, 'utf8'))
    assert.equal(backup.poll, 17)
    assert.equal(backup.voter, voter)
    assert.equal(backup.hash, await page.locator('#draft code').first().innerText())
    const saltVisible = () => page.evaluate(salt => document.body.textContent.includes(salt), backup.salt)
    assert.equal(await saltVisible(), false)
    const jsonFile = obj => ({ name: 'private-copy.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(obj)) })
    const changed = { ...backup, choice: backup.choice === 'yes' ? 'no' : 'yes' }
    const damaged = jsonFile(changed)
    const payload = [backup.format, backup.chain, backup.realm, 17, voter, changed.choice, backup.salt]
    const different = jsonFile({ ...changed, hash: createHash('sha256').update(payload.join('|')).digest('hex') })

    // A later failure must revoke the previous successful check.
    const copy = jsonFile(backup)
    for (const [file, state] of [[copy,'match'], [damaged,'corrupt'], [different,'different'],
      [jsonFile({}),'invalid'], [copy,'match']]) {
      await page.setInputFiles('#receiptInput', file)
      await page.locator(`#receiptResult[data-state="${state}"]`).waitFor()
      assert.equal(await page.isVisible('#compareOnyx'), state === 'match')
    }
    await page.click('#compareOnyx')
    await row(0, 'unknown')
    assert.equal(await page.getAttribute('#live', 'aria-pressed'), 'true')
    assert.equal(await page.inputValue('#poll'), '17')
    assert.equal(await page.inputValue('#who'), voter)
    assert.ok((await page.innerText('#list')).includes(copy.name))
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { lang, view: 'onyx' })
    assert.deepEqual(problems, [])
    pending = mockReads(backup)
    await page.click('#read')
    await row(0, 'match')
    assert.equal(pending.size, 0)
    await page.fill('#poll', '18')
    await row(0, 'unknown')
    await page.click('#clear')

    await page.click('#manual')
    await page.setInputFiles('#input', path)
    await row(0, 'unknown')
    await page.fill('#hash', '0'.repeat(64))
    await row(0, 'different')
    await page.fill('#hash', backup.hash)
    await row(0, 'match')
    await page.setInputFiles('#input', damaged)
    await row(1, 'corrupt')
    assert.equal(await saltVisible(), false)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

    await page.click('#live')
    await row(0, 'unknown')
    await page.click('#clear')
    assert.equal(await page.locator('#list [data-file]').count(), 0)
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    assert.deepEqual(problems, [])
  })
}
