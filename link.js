// Reads what a link holds. Everything after # stays in the browser and is not trusted.

const MAX_BYTES = 1024 * 1024
const MAX_ITEMS = 1000
const MAX_TEXT = 500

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

/** { title, items }, title being the one of a list. Throws when damaged. */
export async function decode(code) {
  const json = JSON.parse(await inflate(fromBase64Url(code.slice(1))))
  if (Object(json) !== json) throw new Error('not a description')
  const isList = Array.isArray(json.e)
  const items = (isList ? json.e : [json]).slice(0, MAX_ITEMS).map(item).filter(Boolean)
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
    durationMs: number(raw.l),
    year: number(raw.y),
    parent: text(raw.p),
    number: number(raw.n),
    group: number(raw.g),
    count: number(raw.x),
  }
}

const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : null)

const number = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : null)

// Control characters and those that turn the writing direction around could disguise a text.
const text = (value) =>
  typeof value === 'string'
    ? value
        .slice(0, MAX_TEXT)
        .replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, ' ')
        .trim() || null
    : null
