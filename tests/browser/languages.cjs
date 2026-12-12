const { test } = require('node:test')
const assert = require('node:assert/strict')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')
const site = require('./site.cjs')

const pageFile = pathToFileURL(join(__dirname, '../../docs/revealcheck-offline.html')).href
const copies = ['vote-A.json', 'vote-B.json'].map(name => join(__dirname, '../../examples/gnodev', name))
const { hash } = require(copies[0])
const languages = ['fr', 'de', 'es', 'ko', 'en']

for (const offline of [false, true]) {
  test(`${offline ? 'Standalone file' : 'Local site'} • five languages and private navigation`, async t => {
    const start = offline ? pageFile : await site(t) + '/'
    const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
    t.after(() => browser.close())
    const page = await browser.newPage({
      locale: 'ko-KR', viewport: { width: 320, height: 800 }, offline, serviceWorkers: 'block'
    })
    page.setDefaultTimeout(6000)
    const problems = []
    page.on('pageerror', e => problems.push(e.message))
    page.on('response', res => { if (res.status() >= 400) problems.push(res.status()) })
    // No RPCs or CDNs. The offline document must also work without adjacent files.
    function allowed(req) {
      if (req.method() !== 'GET' || req.postData()) return false
      if (offline) return req.url() === start
      const url = new URL(req.url())
      return req.url().startsWith(start) && [...url.searchParams.keys()].every(k => k === 'v')
    }
    page.context().on('request', req => {
      if (!allowed(req)) problems.push('Unexpected ' + req.resourceType() + ' request')
    })
    await page.context().route('**/*', route => allowed(route.request()) ? route.continue() : route.abort())
    await page.goto(start)
    await page.locator('#list .match').waitFor()
    assert.equal(await page.evaluate(() => navigator.language), 'ko-KR')
    assert.equal(await page.evaluate(() => navigator.onLine), !offline)
    assert.equal(await page.inputValue('select#lang'), 'en')
    assert.equal(await page.getAttribute('html', 'lang'), 'en')

    async function switchLanguage(lang, view) {
      await page.selectOption('select#lang', lang)
      await page.locator(`html[lang="${lang}"]`).waitFor()
      const labels = require(`../../web/messages.${lang}.json`)
      const title = view === 'verify' ? labels.verifyYourBackups : labels.replayAVote
      assert.equal(await page.textContent('#headline'), title)
      const url = new URL(page.url())
      assert.equal(url.hash, '')
      assert.equal(url.pathname, new URL(start).pathname)
      if (!offline || url.search) {
        assert.equal(url.searchParams.size, 2)
        assert.deepEqual(Object.fromEntries(url.searchParams), { lang, view })
      }
      await page.evaluate(() => document.fonts.ready)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang + ' ' + view)
      assert.equal(await page.textContent('#list .match .status'), labels.matches)
      return labels
    }

    await page.click('[data-mode="verify"]')
    if (offline) assert.equal(await page.isVisible('#live'), false)
    await page.fill('#hash', hash)
    await page.setInputFiles('#input', copies)
    await page.locator('#list .match').waitFor()
    for (const lang of languages) {
      const labels = await switchLanguage(lang, 'verify')
      assert.equal(await page.inputValue('#hash'), hash)
      assert.ok((await page.textContent('#outcome')).includes(labels.matchingFilesCount.replace('{count}', '1')))
      assert.match(await page.innerText('#list .match'), /vote-A\.json/)
      assert.match(await page.innerText('#list .different'), /vote-B\.json/)
    }

    await page.setViewportSize({ width: 375, height: 800 })
    await page.click('[data-mode="replay"]')
    await page.click('[data-block="27"]')
    for (const lang of languages) {
      await switchLanguage(lang, 'replay')
      assert.equal(await page.getAttribute('[data-block="27"]', 'aria-pressed'), 'true')
      assert.match(await page.innerText('#list .match'), /vote-B\.json/)
    }
    assert.deepEqual(problems, [])
  })
}

test('data saving starts in English with only the page and verifier', async t => {
  const origin = await site(t)
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
  t.after(() => browser.close())
  const page = await browser.newPage({ serviceWorkers: 'block' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
  })
  const resources = []
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url())
    resources.push(url.origin + url.pathname)
    return url.origin === origin ? route.continue() : route.abort()
  })
  await page.goto(origin)
  await page.locator('#list .match').waitFor({ timeout: 6000 })
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.getAttribute('html', 'lang'), 'en')
  assert.deepEqual(resources, [origin+'/', origin+'/site.js'])
  await page.selectOption('#lang', 'es')
  await page.locator('html[lang="es"]').waitFor({ timeout: 6000 })
  assert.deepEqual(resources, [origin+'/', origin+'/site.js', origin+'/lang-es.js'])
})
