const { createServer } = require('node:http')
const { once } = require('node:events')
const { readFileSync } = require('node:fs')
const { join, extname } = require('node:path')

// Serve built assets on an unused loopback port. Localhost supports Web Crypto.
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
module.exports = async function site(t) {
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    const file = path === '/' ? 'index.html' : path.slice(1)
    const type = mime[extname(file)]
    if (type && file.split('/').every(part => /^[\w-][\w.-]*$/.test(part))) {
      try {
        const data = readFileSync(join(__dirname, '../../docs', file))
        return res.writeHead(200, { 'Content-Type': type }).end(data)
      } catch { /* missing asset */ }
    }
    res.writeHead(404).end()
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}
