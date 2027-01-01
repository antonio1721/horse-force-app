/**
 * The page that everybody can open, kept on this device. It opens without asking anybody, and gives its place only to one
 * whose card is signed by who writes Horse Force: whatever GitHub shows, a page without that signature is not taken.
 *
 * What is behind the door does not come from there: the page brings it from the computer at home, and here it is kept. It
 * has a card too, with the same signature: a link may lead to the computer of anybody, and what that one sends must not
 * get to run here.
 *
 * Everything is looked at again each time it is given out: what is kept can be written by any script of this address.
 */
const VERSION = '0.6.1'
/** The public half of the pair that signs the versions. */
const MAKER = 'de0cd06e15e453687183b5a8fd97707a93e8083893d1465c46da7059394fb61e'
/** What a signature is for: one given for something else is not good here. */
const FOR_PAGE = 'horse-force/pagina/1\n'
const FOR_ROOMS = 'horse-force/stanze/1\n'

const PAGES = 'pagina-'
const KEPT = PAGES + VERSION
const ROOMS = 'stanze'
const FIRST = 'index.html'
const PAGE_CARD = 'pagina.json'
const ROOMS_CARD = 'stanze.json'
/** The page has to ask home, that may be far. */
const PATIENCE = 60_000
/** On an iPhone the page of these versions did not keep who it was: who wrote a code there was at the door again the next time. */
const FORGETFUL = ['0.3.0', '0.4.0', '0.5.0', '0.6.0'].map((version) => PAGES + version)
/**
 * Where a page like that asks home who is on it. For its helper it asks only what begins like a piece, and on the way home the
 * address is put in order: this one is `/api/door`.
 */
const DOOR = 'assets/../api/door'
/** What a file is, by its name: who sends it has no say in it. */
const KINDS = { css: 'text/css', html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', png: 'image/png', txt: 'text/plain; charset=utf-8', woff2: 'font/woff2' }

const here = new URL('./', self.location.href)
/** Where the files of the page are kept, and those of the interface: at the addresses they are asked at. */
const ofPage = (name) => new URL(name, here).href
const ofRooms = (name) => new URL(`/${name}`, here).href

const bytesOf = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (two) => Number.parseInt(two, 16))
const hashOf = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('')

self.addEventListener('install', (e) => e.waitUntil(whole().then(() => self.skipWaiting())))

self.addEventListener('activate', (e) => e.waitUntil(settle()))

async function settle() {
  const old = (await caches.keys()).filter((name) => name.startsWith(PAGES) && name !== KEPT)
  await Promise.all(old.map((name) => caches.delete(name)))
  await self.clients.claim()
  // nobody waits for it: until this is over the pages that are open do not get their pieces
  if (old.some((name) => FORGETFUL.includes(name))) turn().catch((why) => console.warn('the page of before stays', why))
}

/**
 * Who had been let in, and is a stranger for home on the page of before, finds the door of this one. Who is inside stays there
 * until they open it again, and so does who cannot reach home: nothing is known of them.
 */
async function turn() {
  if (!(await filesIn(ROOMS, ofRooms(ROOMS_CARD), FOR_ROOMS))) return
  const pages = await self.clients.matchAll({ type: 'window' })
  await Promise.all(
    pages.map(async (page) => {
      const said = await brought(page, DOOR)
      if (!said || JSON.parse(new TextDecoder().decode(said)).data?.is !== 'fuori') return
      // with another question in it the address is another one, and is opened again. What comes after stays: it may be an invitation
      const there = new URL(page.url)
      there.search = VERSION
      await page.navigate(there.href)
    }),
  )
}

/** What a card says, if it has been signed by who writes Horse Force, and for this: a version, and its files with their hashes. */
async function signed(text, use) {
  const { said, mark } = JSON.parse(text)
  const key = await crypto.subtle.importKey('raw', bytesOf(MAKER), { name: 'Ed25519' }, false, ['verify'])
  const good = mark.who === MAKER && (await crypto.subtle.verify({ name: 'Ed25519' }, key, bytesOf(mark.sign), new TextEncoder().encode(use + said)))
  if (!good) throw new Error('this card is not signed by who writes Horse Force')
  return JSON.parse(said)
}

/** The files of a card that is kept here. `null`: there is none, or it is not ours any more. */
async function filesIn(cache, at, use) {
  const text = await (await (await caches.open(cache)).match(at))?.text()
  if (text === undefined) return null
  return signed(text, use).then(({ files }) => files, () => null)
}

/** What is kept there, if it is still what was signed. */
async function sound(cache, at, hash) {
  const bytes = await (await (await caches.open(cache)).match(at))?.arrayBuffer()
  return bytes && (await hashOf(bytes)) === hash ? bytes : null
}

function answer(name, bytes) {
  const type = KINDS[name.split('.').pop()] ?? 'application/octet-stream'
  // GitHub does not say it, and a page cannot say it by itself: nobody shows it inside one of theirs
  const alone = name === FIRST ? { 'content-security-policy': "frame-ancestors 'none'" } : {}
  return new Response(bytes, { headers: { 'content-type': type, 'x-content-type-options': 'nosniff', ...alone } })
}

const missing = (status) => new Response('', { status })

// ------------------------------------------------------------ the page

async function taken(name) {
  const got = await fetch(new URL(name, here), { cache: 'no-store' })
  if (!got.ok) throw new Error(`${name} is missing`)
  return got.arrayBuffer()
}

/** Every file of this version, or none: if one is not what it should be, the page of before stays. */
async function whole() {
  const card = await taken(PAGE_CARD)
  const { version, files } = await signed(new TextDecoder().decode(card), FOR_PAGE)
  if (version !== VERSION) throw new Error(`the card is of ${version}, and this is ${VERSION}`)
  const good = await Promise.all(
    Object.entries(files).map(async ([name, hash]) => {
      const bytes = await taken(name)
      if ((await hashOf(bytes)) !== hash) throw new Error(`${name} is not the one that was signed`)
      return [name, bytes]
    }),
  )
  // only now, all together: what is kept is always whole
  const kept = await caches.open(KEPT)
  await Promise.all([[PAGE_CARD, card], ...good].map(([name, bytes]) => kept.put(ofPage(name), new Response(bytes))))
}

/** A file of this page, as it was signed. If the phone has thrown it away, or somebody has changed it, it is taken again. */
async function ours(name) {
  const files = await filesIn(KEPT, ofPage(PAGE_CARD), FOR_PAGE)
  if (files && !Object.hasOwn(files, name)) return missing(404)
  const known = files && (await sound(KEPT, ofPage(name), files[name]))
  if (known) return answer(name, known)
  await whole()
  const again = await filesIn(KEPT, ofPage(PAGE_CARD), FOR_PAGE)
  const bytes = again && Object.hasOwn(again, name) && (await sound(KEPT, ofPage(name), again[name]))
  return bytes ? answer(name, bytes) : missing(404)
}

// ------------------------------------------------------------ the interface

/** The files of the interface of home. It is remembered while this helper is awake. */
let inside = null

self.addEventListener('message', (e) => {
  const { rooms, first } = e.data ?? {}
  const [port] = e.ports
  if (typeof rooms !== 'string' || !port) return
  const done = furnish(rooms, first).then(
    () => true,
    () => false,
  )
  e.waitUntil(done.then((good) => port.postMessage(good)))
})

/** The page has the interface of home: it is let in only with its card. The pieces of another version go away. */
async function furnish(text, first) {
  const { files } = await signed(text, FOR_ROOMS)
  if ((await hashOf(first)) !== files[FIRST]) throw new Error('its first page is not the one that was signed')
  inside = files
  const kept = await caches.open(ROOMS)
  const old = (await kept.keys()).filter(({ url }) => !Object.hasOwn(files, new URL(url).pathname.slice(1)))
  await Promise.all(old.map((one) => kept.delete(one)))
  // a phone may be full: it works all the same, as long as this helper is awake
  await kept.put(ofRooms(ROOMS_CARD), new Response(text)).catch(() => undefined)
}

/** The pieces that are on their way from home. */
const coming = new Map()

/** A piece of the interface: only what its card names, and only as it was signed. */
async function room(client, name) {
  inside ??= await filesIn(ROOMS, ofRooms(ROOMS_CARD), FOR_ROOMS)
  if (!inside) return missing(504)
  if (!Object.hasOwn(inside, name)) return missing(404)
  const hash = inside[name]
  // the letters are the same on both sides of the door: this page has them already
  const known = (await sound(ROOMS, ofRooms(name), hash)) ?? (await sound(KEPT, ofPage(name), hash))
  if (known) return answer(name, known)
  // whoever asks for the same piece meanwhile waits for the one that is coming: from far it takes its time
  if (!coming.has(name)) coming.set(name, fromHome(client, name, hash).finally(() => coming.delete(name)))
  const bytes = await coming.get(name)
  if (!bytes) return missing(504)
  await (await caches.open(ROOMS)).put(ofRooms(name), new Response(bytes)).catch(() => undefined)
  return answer(name, bytes)
}

/** Only the page has a line with home. `null`: home does not give it. `undefined`: the page has not answered. */
function brought(page, name) {
  const { port1, port2 } = new MessageChannel()
  return new Promise((done) => {
    port1.onmessage = (e) => done(e.data)
    setTimeout(() => done(undefined), PATIENCE)
    page.postMessage({ piece: `/${name}` }, [port2])
  })
}

async function fromHome(client, name, hash) {
  const page = await self.clients.get(client)
  const bytes = page && (await brought(page, name))
  return bytes && (await hashOf(bytes)) === hash ? bytes : null
}

self.addEventListener('fetch', (e) => {
  const { method, mode, url } = e.request
  const { origin, pathname } = new URL(url)
  if (method !== 'GET' || origin !== here.origin) return
  if (mode === 'navigate') e.respondWith(ours(FIRST))
  else if (pathname.startsWith(here.pathname)) e.respondWith(ours(pathname.slice(here.pathname.length)))
  else if (pathname.startsWith('/assets/')) e.respondWith(room(e.clientId, pathname.slice(1)))
})
