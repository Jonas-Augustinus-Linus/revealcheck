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
