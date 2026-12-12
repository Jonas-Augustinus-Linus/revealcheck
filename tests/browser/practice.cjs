const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const site = require('./site.cjs')
const vote = require('../../examples/gnodev/vote-A.json')
const { sampleTag } = require('../../web/messages.en.json')

// Use a public test vector as a local import, with no real voter secrets.
const copy = {
  name: 'local-copy.json', mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(vote))
}

test('imported backups replace practice files and keep only user-supplied references', async t => {
  const origin = await site(t)
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
  t.after(() => browser.close())
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(6000)
  const problems = []
  page.on('pageerror', err => problems.push(err.message))
  await page.context().route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin === origin && req.method() === 'GET' && !req.postData()) {
      return route.continue()
    }
    problems.push('Unexpected ' + req.resourceType() + ' request')
    return route.abort()
  })

  const files = page.locator('#list [data-file]')
  const reference = page.locator('#hash')
  async function practice() {
    await page.click('#practice')
    assert.equal(await files.count(), 2)
    assert.match(await reference.inputValue(), /^[a-f0-9]{64}$/)
    assert.equal(await page.locator('#list .match').count(), 1)
  }
  async function importCopy(expectedHash = '') {
    await page.setInputFiles('#input', copy)
    const imported = files.filter({ hasText: copy.name })
    await imported.waitFor()
    assert.equal(await files.count(), 1)
    assert.equal(await reference.inputValue(), expectedHash)
    assert.equal(await page.locator('#list .match').count(), expectedHash ? 1 : 0)
    assert.equal(await page.locator('#list .unknown').count(), expectedHash ? 0 : 1)
    assert.equal((await page.innerText('#outcome')).includes(sampleTag), false)
  }

  await page.goto(origin + '/?view=verify')
  await practice()
  await importCopy()
  await page.click('#clear')

  await practice()
  await page.click('#clear')
  assert.equal(await reference.inputValue(), '')
  assert.equal(await files.count(), 0)

  await practice()
  for (let remaining = 1; remaining >= 0; remaining--) {
    await files.first().click()
    await page.click('#remove')
    await page.locator('#dialog').waitFor({ state: 'hidden' })
    assert.equal(await files.count(), remaining)
  }
  assert.equal(await reference.inputValue(), '')
  await importCopy()

  // Even identical file contents cannot turn an automatic replay hash into
  // a trusted reference. The user must choose it independently.
  await page.click('[data-mode="replay"]')
  await page.click('[data-block="25"]')
  await page.click('#comparePair')
  assert.equal(await reference.inputValue(), vote.hash)
  await importCopy()

  await page.click('[data-mode="demo"]')
  await page.click('#download')
  await page.click('#tryPair')
  assert.notEqual(await reference.inputValue(), vote.hash)
  await reference.fill(vote.hash)
  await importCopy(vote.hash)
  assert.deepEqual(problems, [])
})
