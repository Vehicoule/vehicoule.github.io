// Reads what a link holds. Everything after # stays in the browser and is not trusted.

// The app never makes a link above 2,000: more goes in a file. It also bounds what a browser may
// inflate before it lets us count.
const MAX_CODE = 4096
const MAX_BYTES = 1024 * 1024
const MAX_ITEMS = 1000
const MAX_TEXT = 200

const universes = { m: 'music', v: 'video', b: 'books' }
const kinds = {
  t: 'track',
  a: 'album',
  l: 'playlist',
  f: 'film',
  s: 'series',
  n: 'season',
  e: 'episode',
  b: 'book',
  c: 'chapter',
  p: 'person',
}
const sections = { a: 'anime', c: 'comic', m: 'manga' }

/** The part after # when the app may understand it, a newer version included, else null. */
export const readHash = (hash) => /^#([1-9][A-Za-z0-9_-]+)$/.exec(hash)?.[1] ?? null

export function canDecode() {
  try {
    return Boolean(new DecompressionStream('deflate-raw'))
  } catch {
    return false
  }
}

/** { title, isList, items }, title being the one of a list. Throws when damaged. */
export async function decode(code) {
  if (code.length > MAX_CODE) throw new Error('too long')
  const json = JSON.parse(await inflate(fromBase64Url(code.slice(1))))
  if (Object(json) !== json) throw new Error('not a description')
  const isList = Object.hasOwn(json, 'e')
  const all = isList ? json.e : [json]
  if (!Array.isArray(all) || all.length > MAX_ITEMS) throw new Error('not a list we can show')
  const items = all.map(item).filter(Boolean)
  if (!isList && items.length === 0) throw new Error('nothing known')
  return { title: isList ? text(json.t) : null, isList, items }
}

function fromBase64Url(code) {
  const binary = atob(code.replaceAll('-', '+').replaceAll('_', '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

async function inflate(bytes) {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return out + decoder.decode()
    size += value.length
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new Error('too large')
    }
    out += decoder.decode(value, { stream: true })
  }
}

function item(raw) {
  if (Object(raw) !== raw) return null
  const universe = own(universes, raw.u)
  const kind = own(kinds, raw.k)
  const title = text(raw.t)
  if (!universe || !kind || !title) return null
  return {
    universe,
    kind,
    section: own(sections, raw.s),
    title,
    creators: Array.isArray(raw.c) ? raw.c.slice(0, 20).map(text).filter(Boolean) : [],
    durationMs: number(raw.l, 1000 * 3600 * 1000),
    year: number(raw.y, 9999),
    parent: text(raw.p),
    number: number(raw.n, 99_999),
    group: number(raw.g, 99_999),
    count: number(raw.x, 99_999),
  }
}

const own = (table, key) =>
  (typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : null)

const number = (value, max) => (Number.isInteger(value) && value >= 0 && value <= max ? value : null)

// Control characters and those that turn the writing direction around could disguise a text. One
// with nothing to see is none.
function text(value) {
  if (typeof value !== 'string') return null
  const clean = value.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, ' ').trim()
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(clean)) return null
  const letters = [...clean]
  return letters.length > MAX_TEXT ? letters.slice(0, MAX_TEXT).join('') + '…' : clean
}
