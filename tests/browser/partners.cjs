const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { chromium } = require('playwright')
const site = require('./site.cjs')
const messages = require('../../web/partner-messages.json').en

const peers = ['https://onyx.rpc.onbloc.xyz', 'https://rpc.onyx.testnets.gno.land']
const chapter = 'gno.land/r/g1knxnvg0h96mzt62n3j75tmja2gx0njj04ua4mp/chapter/v2'
const house = 'gno.land/r/g1gk2pslhmpps3net7957gm64tw3lu97dw20jrnz/house/v1'
const candidate = 'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5'
const sale = { v: 1, house, chain: 'onyx-1', lot: '1', bid: '60000000', salt: '00ff', bidder: candidate,
  hash: '0004523f329414ace851d419530256cd0ffa758b4fe88d8624792dd542ce748d' }
const sha = data => createHash('sha256').update(data).digest('hex')
const path = chapter + ':org/studio/e/4'
const bid = '("1|' + candidate + '|' + sale.hash + '|1," string)'

function fixtures(voter) {
  function ballot(salt) {
    const hash = sha(['chapter/v1', 'studio', 4, voter, candidate, salt].join('|'))
    const text = ['Chapter sealed vote.', 'organisation: studio', 'election: 4', 'voter: ' + voter,
      'candidate: Artist (' + candidate + ')', 'salt: ' + salt, 'sealed hash: ' + hash].join('\n')
    return { hash, file: { name: salt + '.txt', mimeType: 'text/plain', buffer: Buffer.from(text) } }
  }
  const a = ballot('sample-recovery-only'), b = ballot('unsigned-example')
  const table = ['# Opened ballots: election 4', '', '[Back to the election](' + path.slice(8) + ')', '',
    'Each opened vote is public. Sealed votes that were never opened are listed without a choice.', '',
    '| Voter | Sealed hash | Opened for |', '|---|---|---|', '| `' + voter + '` | `' + a.hash + '` | not opened |', ''].join('\n')
  return { table, conflict: table.replace(a.hash, b.hash), files: [a.file, b.file,
    { name: 'receipt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sale)) }] }
}

// Only local assets and two exact, single-use GETs per peer are allowed. No
// user address, vote, hash, filename or salt may change even a byte of a query.
async function setup(t, view) {
  const origin = await site(t)
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 375, height: 820 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(6000)
  const errors = [], pending = new Map()
  page.on('pageerror', e => errors.push(e.message))
  let modules = 0
  await page.context().route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (req.method() === 'GET' && !req.postData()) {
      if (url.origin === origin) {
        if (url.href === origin + '/?view=' + view ||
            /^\/(site\.js|ubuntu\.woff2)(\?v=[a-f0-9]+)?$/.test(url.pathname + url.search)) return route.continue()
        if (/^\/boards\.js\?v=[a-f0-9]+$/.test(url.pathname + url.search)) {
          modules++
          return route.continue()
        }
      }
      const key = url.origin + url.pathname
      if (pending.has(key) && !req.headers().referer && !req.headers().cookie) {
        const { result, app } = pending.get(key)
        pending.delete(key)
        if (app) {
          const data = url.searchParams.get('data') || ''
          const kind = app === 'chapter' ? 'qrender' : 'qeval'
          const expression = Buffer.from(data.slice(2), 'hex')
          // Pin the reviewed House.GetBid expression for public lot 1.
          const allowed = app === 'chapter' ? sha(path + '/ballots') :
            'afe7abc9658c4477e9b45736cc054798a8d4a96f663fe6ce3d12185f17a32dec'
          if (sha(expression) !== allowed ||
              url.search !== '?path=%22vm%2F' + kind + '%22&data=0x' + expression.toString('hex') + '&height=201') {
            errors.push('Unexpected board payload')
          }
        } else if (url.search) errors.push('Unexpected status parameters')
        return route.fulfill({ headers: { 'Access-Control-Allow-Origin': origin }, json: { result: await result } })
      }
    }
    errors.push('Unexpected ' + req.method() + ' ' + req.resourceType())
    return route.abort()
  })
  await page.goto(origin + '/?view=' + view)
  await page.locator('#source').waitFor()
  assert.equal(await page.inputValue('#source'), view === 'onyx' ? 'rc' : view)
  const clean = () => {
    assert.deepEqual(errors, [])
    assert.equal(pending.size, 0)
    assert.ok(modules <= 1)
  }
  const schedule = (app, first, second = first) => {
    clean()
    for (const [i, rpc] of peers.entries()) {
      pending.set(rpc + '/status', { result: { node_info: { network: 'onyx-1' }, sync_info: {
        latest_block_height: String(202 - i), latest_block_time: new Date().toISOString(), catching_up: false
      } } })
      pending.set(rpc + '/abci_query', { app, result: Promise.resolve(i ? second : first).then(text => ({
        response: { Height: '0', ResponseBase: { Data: Buffer.from(text).toString('base64') } }
      })) })
    }
  }
  const row = (n, state) => page.locator('#list [data-file="' + n + '"].' + state).waitFor()
  const { voter } = await import('../../docs/samples.js')
  const { table, conflict, files } = fixtures(voter)
  return { page, clean, schedule, row, table, conflict, files, modules: () => modules }
}

test('Chapter reads only on demand, matches files by voter and revokes a verdict on conflict or edit', async t => {
  const { page, clean, schedule, row, files, table, conflict } = await setup(t, 'chapter')
  await page.click('#boardExample')
  assert.equal(await page.inputValue('#boardOrg'), 'chapter-demo')
  assert.equal(await page.inputValue('#boardId'), '5')
  await page.fill('#boardOrg', 'bad/path')
  await page.click('#readBoard')
  await page.locator('#notice').filter({ hasText: messages.bad }).waitFor()
  clean()
  await page.fill('#boardOrg', 'studio')
  await page.fill('#boardId', '4')
  await page.setInputFiles('#input', files)
  await row(2, 'unknown')
  schedule('chapter', table)
  await page.click('#readBoard')
  await row(0, 'match')
  await row(1, 'different')
  await row(2, 'other')
  assert.ok((await page.innerText('#outcome')).includes(messages.check))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  schedule('chapter', table, conflict)
  await page.click('#readBoard')
  await page.locator('#notice').filter({ hasText: messages.unknown }).waitFor()
  await row(0, 'unknown')
  await row(1, 'unknown')
  assert.equal(await page.locator('#list .match').count(), 0)
  schedule('chapter', table)
  await page.click('#readBoard')
  await row(0, 'match')
  await page.fill('#boardOrg', 'another')
  await row(0, 'unknown')
  clean()
})

test('Hushbid sends only the lot query and resets verdicts on app changes', async t => {
  const { page, clean, schedule, row, files } = await setup(t, 'hushbid')
  await page.click('#boardExample')
  assert.equal(await page.isVisible('#boardOrg'), false)
  assert.equal(await page.inputValue('#boardId'), '4')
  await page.setInputFiles('#input', files)
  await row(2, 'unknown')
  await page.fill('#boardId', '1')
  schedule('hushbid', bid)
  await page.click('#readBoard')
  await row(2, 'match')
  await row(0, 'other')
  assert.ok((await page.innerText('#outcome')).includes(messages.opened))
  await page.fill('#boardId', '4')
  await row(2, 'unknown')
  assert.ok(!(await page.innerText('#outcome')).includes(messages.opened))
  await page.fill('#boardId', '1')
  schedule('hushbid', bid)
  await page.click('#readBoard')
  await row(2, 'match')
  await page.selectOption('#source', 'rc')
  await row(2, 'unknown')
  assert.equal(await page.locator('#list .match').count(), 0)
  clean()
})

test('Onyx defaults to RevealCheck and a late reply cannot overwrite a new app selection', async t => {
  const { page, clean, schedule, row, files, modules } = await setup(t, 'onyx')
  await page.click('#manual')
  await page.click('#live')
  assert.equal(modules(), 0)
  await page.selectOption('#source', 'hushbid')
  await page.fill('#boardId', '1')
  await page.setInputFiles('#input', files[2])
  await row(0, 'unknown')
  const delayed = Promise.withResolvers()
  schedule('hushbid', bid, delayed.promise)
  const peer = peers[1] + '/abci_query?'
  await Promise.all([page.waitForRequest(req => req.url().startsWith(peer)), page.click('#readBoard')])
  await page.selectOption('#source', 'chapter')
  await page.locator('#boardOrg').waitFor()
  const finished = page.waitForEvent('requestfinished', req => req.url().startsWith(peer))
  delayed.resolve(bid)
  await finished
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await row(0, 'unknown')
  assert.equal(await page.locator('#list .match').count(), 0)
  clean()
})

test('unconfirmed records offer a clean manual comparison without dropping files', async t => {
  const {page,clean,schedule,row,files,table,conflict}=await setup(t,'chapter')
  await page.click('#manual')
  await page.fill('#hash',sale.hash)
  await page.click('#live')
  await page.selectOption('#source','chapter')
  await page.fill('#boardOrg','studio')
  await page.fill('#boardId','4')
  await page.setInputFiles('#input',files)
  schedule('chapter',table,conflict)
  await page.click('#readBoard')
  await page.locator('#notice').filter({hasText:messages.unknown}).waitFor()
  assert.ok(await page.isVisible('#manualFallback'))
  await page.click('#manualFallback')
  assert.equal(await page.inputValue('#hash'),'')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'hash')
  await row(2,'unknown')
  await page.fill('#hash',sale.hash)
  await row(2,'match')
  clean()
})

test('a live board and its open detail expire together', async t => {
  const {page,clean,schedule,row,files,table}=await setup(t,'chapter')
  await page.clock.install()
  await page.fill('#boardOrg','studio')
  await page.fill('#boardId','4')
  await page.setInputFiles('#input',files)
  schedule('chapter',table)
  await page.click('#readBoard')
  await row(0,'match')
  await page.click('#list .match')
  await page.locator('#dialog[open]').waitFor()
  await page.clock.fastForward(61000)
  await row(0,'unknown')
  assert.equal(await page.isVisible('#dialog'),false)
  clean()
})
