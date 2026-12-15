import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {build, transform} from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(root + path, 'utf8').replace(/\r\n?/g, '\n')
const sha = (text, encoding = 'hex') => createHash('sha256').update(text).digest(encoding)
const revision = text => sha(text).slice(0, 12)
const cspHash = text => "'sha256-" + sha(text, 'base64') + "'"
const template = read('web/index.html')
const css = read('web/style.css')
const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('docs/mark.svg')).toString('base64')
// Check the connection before parsing the body so a font request cannot
// compete with the verifier on a metered connection.
const dataSaver = "var c=navigator.connection;if(c&&(c.saveData||/2g/.test(c.effectiveType)))document.documentElement.className='lite'"
const assets = {}

// Keep the initial download English-only. The standalone file embeds all
// translations so even switching languages under file: needs no requests.
const languages = ['en', 'fr', 'de', 'es', 'ko']
const messages = Object.fromEntries(languages.map(code =>
  [code, JSON.parse(read('web/messages.' + code + '.json'))]
))
const {en, ...other} = messages
const keys = Object.keys(en)
const pack = strings => keys.map(key => strings[key])
const translations = {}
const localeRevision = revision(JSON.stringify({keys, messages}))
const tokens = text => JSON.stringify(text.match(/<[^>]+>|\{\w+\}/g))
for (const [code, strings] of Object.entries(other)) {
  if (keys.length !== Object.keys(strings).length ||
      keys.some(k => !strings[k] || tokens(strings[k]) !== tokens(en[k]))) {
    throw new Error('Mismatched keys, markup or placeholders in ' + code)
  }
  translations[code] = pack(strings)
  // An older tab must never display a different message at the same index.
  assets['lang-' + code + '.js'] =
    'if(!import.meta.url.endsWith("?v=' + localeRevision + '"))throw Error("Language version mismatch");\n' +
    'export default ' + JSON.stringify(translations[code]) + ';\n'
}

// Only rewrite arguments of t(), never unrelated strings such as DOM IDs.
// Support literal keys and simple conditionals. Refuse unresolved keys at build time.
function messageIndex(arg) {
  const literal = arg.match(/^(['"])(\w+)\1$/)
  if (literal && Object.hasOwn(en, literal[2])) return keys.indexOf(literal[2])
  const choice = arg.match(/^(\w+(?:\s*[!=]==\s*\w+)?)\s*\?\s*([^:]+):(.+)$/)
  if (choice) return choice[1] + '?' + messageIndex(choice[2].trim()) + ':' + messageIndex(choice[3].trim())
  throw new Error('Unknown or dynamic translation key: ' + arg)
}
const compactMessages = {
  name: 'compact-messages',
  setup(builder) {
    builder.onLoad({filter: /[\\/]web[\\/]messages\.en\.json$/}, () =>
      ({contents: JSON.stringify(pack(en)), loader: 'json'}))
    builder.onLoad({filter: /[\\/]web[\\/]app\.js$/}, () => ({
      contents: read('web/app.js').replace(/(?<![\w$.])t\s*\(([^)]*)\)/g,
        (_, arg) => 't(' + messageIndex(arg.trim()) + ')')
    }))
  }
}

const options = {minify: true, charset: 'utf8', legalComments: 'none'}
const boards = await build({
  ...options, absWorkingDir: root, entryPoints:['web/boards.js'],
  bundle:true, write:false, format:'esm', target:'es2020'
})
assets['boards.js'] = boards.outputFiles[0].text.trim()
async function page(offline) {
  const {outputFiles} = await build({
    ...options, absWorkingDir: root, entryPoints: ['web/app.js'],
    bundle: true, write: false, format: 'iife', target: 'es2020',
    plugins: [compactMessages],
    supported: {'inline-script': false},
    define: {
      __OFFLINE__: JSON.stringify(offline),
      __BOARDS__: JSON.stringify(offline ? '' : './boards.js?v=' + revision(assets['boards.js'])),
      __TRANSLATIONS__: JSON.stringify(offline ? translations : {}),
      __REVISION__: JSON.stringify(localeRevision)
    }
  })
  const js = outputFiles[0].text.trim()
  const source = offline ? css.replace(/@font-face\s*\{[^}]*\}/gi, '') : css
  const style = (await transform(source, {...options, loader: 'css'})).code.trim()
  if (/<\/style/i.test(style) || /<\/script/i.test(js)) throw new Error('Unsafe inline content')
  if (offline && /@font-face|@import|url\(/i.test(style)) throw new Error('Offline CSS references an asset')

  // Hash the exact bytes inserted between the tags, without extra whitespace.
  const policy = [
    "default-src 'none'",
    offline ? 'script-src ' + cspHash(js) : "script-src 'self' " + cspHash(dataSaver),
    'style-src ' + cspHash(style),
    'img-src data:',
    ...(offline ? [] : [
      "font-src 'self'", "media-src 'self'",
      'connect-src https://onyx.rpc.onbloc.xyz https://rpc.onyx.testnets.gno.land https://rpc.gno.land'
    ]),
    "form-action 'none'", "base-uri 'none'", "object-src 'none'"
  ]
  const parts = {
    SEAL: offline ? '' : '<a id="seal" class="link" href="seal.html?lang=en">Portleaf Seal ↗</a>',
    POLICY: policy.join('; '),
    ICON: icon,
    STYLE: style,
    BOOT: offline ? '' : '<script>' + dataSaver + '</script><script defer src="site.js?v=' + revision(js) + '"></script>',
    INLINE: offline ? '<script>' + js + '</script>' : ''
  }
  if (!offline) assets['site.js'] = js
  return template.replace(/@@([A-Z]+)@@/g, (_, key) => {
    if (!Object.hasOwn(parts, key)) throw new Error('Unknown template key ' + key)
    return parts[key]
  })
}

// A separate, portable page keeps Seal out of the verifier's startup bundle.
async function sealPage() {
  const {outputFiles} = await build({
    ...options, absWorkingDir: root, entryPoints: ['web/seal.js'],
    bundle: true, write: false, format: 'iife', target: 'es2020',
    supported: {'inline-script': false}
  })
  const js = outputFiles[0].text.trim()
  const style = (await transform(read('web/seal.css'), {...options, loader: 'css'})).code.trim()
  if (/<\/style/i.test(style) || /<\/script/i.test(js)) throw Error('Unsafe inline content')
  const policy = [
    "default-src 'none'", "script-src " + cspHash(js), "style-src " + cspHash(style),
    "img-src data:", "form-action 'none'", "base-uri 'none'",
    "connect-src https://onyx.rpc.onbloc.xyz https://rpc.onyx.testnets.gno.land https://rpc.gno.land"
  ].join('; ')
  const parts = {ICON:icon, JS:js, STYLE:style, POLICY:policy}
  return read('web/seal.html').replace(/@@([A-Z]+)@@/g, (_, key) => parts[key])
}
assets['seal.html'] = await sealPage()
assets['index.html'] = await page(false)
assets['revealcheck-offline.html'] = await page(true)
for (const [name, source] of Object.entries(assets)) {
  writeFileSync(root + 'docs/' + name, source)
  console.log('docs/' + name, Buffer.byteLength(source), 'bytes')
}
