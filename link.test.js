import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { deflateRawSync } from 'node:zlib'
import { decode, readHash } from './link.js'

const { links } = JSON.parse(readFileSync(new URL('links.json', import.meta.url)))
const pack = (value) => '1' + deflateRawSync(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')
const known = (item) => Object.fromEntries(Object.entries(item).filter(([, it]) => it !== null && String(it) !== ''))

for (const { name, link, title, items } of links)
  test(name, async () => {
    const read = await decode(readHash(new URL(link).hash))
    // The page does not show the public codes.
    assert.deepEqual(read.items.map(known), items.map(({ codes, ...item }) => item))
    assert.equal(read.title, title ?? null)
  })

test('only our own alphabet reaches the button', () => {
  for (const hash of ['', '#', '#1', '#0abc', '#1ab cd', '#1ab"', '#1ab%20', '#1ab#c', '#javascript:1', '#1a\n'])
    assert.equal(readHash(hash), null, hash)
  assert.equal(readHash('#2ab_-'), '2ab_-')
})

test('damaged links are refused', async () => {
  const good = pack({ u: 'm', k: 't', t: 'Low Water' })
  const bad = [good.slice(0, -4), '1a', '1abcdefgh', pack('null'), pack('3'), pack('[]'), pack('{'), pack({}), pack({ u: 'm', k: 't' }), pack({ u: 'm', k: 't', t: 'x', e: 'no' }), pack({ u: ['m'], k: ['t'], t: 'x' }), pack({ u: 'm', k: 't', t: '\u200B \u2060' })]
  for (const code of bad) await assert.rejects(decode(code), code)
})

test('a small link that inflates to a lot, or a long one, is refused', async () => {
  await assert.rejects(decode(pack(`{"u":"m","k":"t","t":"${'a'.repeat(2_000_000)}"}`)), /too large/)
  await assert.rejects(decode('1' + 'A'.repeat(5000)), /too long/)
})

test('strange values are dropped, not shown', async () => {
  const e = [
    { u: 'm', k: 't', t: 'Kept\u202Egnp', c: ['', 4, 'Ana'], l: -1, y: '1999', n: 1.5, x: 1e99 },
    { u: 'constructor', k: 't', t: 'x' },
    { u: 'm', k: '__proto__', t: 'x' },
    { u: 'm', k: 't', t: { a: 1 } },
    null,
    7,
  ]
  const { items } = await decode(pack({ e }))
  assert.deepEqual(items.map(known), [
    { universe: 'music', kind: 'track', title: 'Kept gnp', creators: ['Ana'] },
  ])
  const many = (count) => decode(pack({ e: Array(count).fill({ u: 'm', k: 't', t: 'a' }) }))
  assert.equal((await many(1000)).items.length, 1000)
  await assert.rejects(many(1001))
})

test('absurd numbers and long texts are cut', async () => {
  const [item] = (await decode(pack({ u: 'm', k: 'a', t: '🌊'.repeat(300), y: 2 ** 50, l: 2 ** 50, x: 2 ** 50 }))).items
  assert.deepEqual(known(item), { universe: 'music', kind: 'album', title: '🌊'.repeat(200) + '…' })
})
