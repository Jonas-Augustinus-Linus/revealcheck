import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {archived, proofs} from '../docs/samples.js'

const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8')
const bytes = path => Buffer.byteLength(read('docs/'+path))

test('replay uses the saved local votes and the original receipts', () => {
  const fixture = name => read('examples/gnodev/'+name)
  assert.deepEqual(proofs, fixture('receipts.txt').trim().split(/\r?\n/))
  assert.deepEqual(archived, ['A','B'].map(id => JSON.parse(fixture('vote-'+id+'.json'))))
})

test('all five languages have the same messages, placeholders and formatting', () => {
  const dictionary = lang => JSON.parse(read('web/messages.'+lang+'.json'))
  const english = dictionary('en')
  const keys = Object.keys(english).sort()
  const tokens = text => text.match(/<[^>]+>|\{\w+\}/g)
  for (const lang of ['fr','de','es','ko']) {
    const messages = dictionary(lang)
    assert.deepEqual(Object.keys(messages).sort(), keys, lang)
    for (const key of keys) {
      assert.ok(messages[key].trim(), lang+' '+key)
      assert.deepEqual(tokens(messages[key]), tokens(english[key]), lang+' '+key)
    }
  }
})

test('language packs follow English key order and reject mismatched app versions', async () => {
  const source = lang => JSON.parse(read('web/messages.'+lang+'.json'))
  const keys = Object.keys(source('en'))
  const [, revision] = read('docs/site.js').match(/\.\/lang-.*?(\.js\?v=[a-f0-9]{12})/)
  for (const lang of ['fr','de','es','ko']) {
    const path = '../docs/lang-'+lang
    const {default: pack} = await import(path+revision)
    const expected = source(lang)
    assert.ok(Array.isArray(pack), lang+' pack repeats source keys')
    assert.deepEqual(pack, keys.map(key => expected[key]), lang)
    await assert.rejects(import(path+'.js?v=stale'), /version/i)
  }
})

test('the English shell stays under 56 KiB without fonts and loads no videos or language packs', () => {
  const html = read('docs/index.html')
  assert.match(html, /<html lang="en">/)
  assert.ok(bytes('index.html') + bytes('site.js') <= 56*1024)
  assert.doesNotMatch(html, /<video|\.mp4|lang-[a-z]{2}\.js|rel="preload"/)
  assert.ok(bytes('revealcheck-offline.html') <= 100*1024)
})

test('CSP covers each inline script and stylesheet, and the offline page has no asset dependencies', () => {
  for (const file of ['index.html','revealcheck-offline.html']) {
    const html = read('docs/'+file)
    const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1]
    for (const [,tag,body] of html.matchAll(/<(style|script)>([\s\S]*?)<\/\1>/g)) {
      const hash = createHash('sha256').update(body).digest('base64')
      assert.ok(policy.split('; ').some(x=>x.startsWith(tag+'-src ') && x.includes("'sha256-"+hash+"'")))
    }
    if (file.startsWith('revealcheck-offline')) {
      assert.doesNotMatch(policy, /connect-src|media-src|font-src|'self'/)
      assert.doesNotMatch(html, /<script[^>]+src=|@font-face|@import|<link[^>]+href="(?!data:)/i)
    }
  }
})

test('external reads are an optional small module with localized public-field notices', async () => {
  const [,tag] = read('docs/site.js').match(/\.\/boards\.js\?v=([0-9a-f]{12})/) || []
  assert.ok(tag, 'No optional board reader')
  assert.equal(createHash('sha256').update(read('docs/boards.js')).digest('hex').slice(0,12),tag)
  assert.ok(bytes('boards.js') <= 16*1024)
  assert.doesNotMatch(read('docs/revealcheck-offline.html'), /boards\.js|vm%2Fqeval/)
  const labels = JSON.parse(read('web/partner-messages.json'))
  for (const code of ['en','fr','de','es','ko']) {
    assert.deepEqual(Object.keys(labels[code]).sort(),Object.keys(labels.en).sort())
    for (const [key,text] of Object.entries(labels[code])) {
      assert.ok(text.trim() && !/[<>]/.test(text))
      assert.deepEqual(text.match(/\{\w+\}/g),labels.en[key].match(/\{\w+\}/g))
    }
  }
})
