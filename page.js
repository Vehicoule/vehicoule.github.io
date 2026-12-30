import { canDecode, decode, readHash } from './link.js'

const french = navigator.languages.find((it) => /^(fr|en)\b/i.test(it))?.toLowerCase().startsWith('fr')
const language = french ? 'fr' : 'en'

const words = {
  en: {
    shared: 'Someone shared this with you',
    open: 'Open in Vehicoule',
    missing: 'Nothing happens? Open this page in your browser, or check that Vehicoule is installed.',
    about: 'What is Vehicoule?',
    privacy: 'What you see is inside the link itself. This site does not receive it.',
    empty: 'No link here',
    emptyHint: 'This page opens the links shared from Vehicoule.',
    damaged: 'This link is damaged',
    damagedHint: 'It may have been cut when it was copied. Ask for it again.',
    newer: 'This page cannot show this link',
    newerHint: 'It was made by a newer version. The app may still open it.',
    oldHint: 'This browser is too old. The app may still open it.',
    list: 'List',
    count: { one: '# title', other: '# titles' },
    tracks: { one: '# track', other: '# tracks' },
    episodes: { one: '# episode', other: '# episodes' },
    volumes: { one: '# volume', other: '# volumes' },
    track: 'Track',
    album: 'Album',
    playlist: 'Playlist',
    film: 'Film',
    series: 'Series',
    season: 'Season',
    episode: 'Episode',
    book: 'Book',
    chapter: 'Chapter',
    person: 'Artist',
    creator: 'Creator',
    anime: 'Anime',
    comic: 'Comic',
    manga: 'Manga',
  },
  fr: {
    shared: 'On a partagé ceci avec toi',
    open: 'Ouvrir dans Vehicoule',
    missing: 'Rien ne se passe ? Ouvre cette page dans ton navigateur, ou vérifie que Vehicoule est installé.',
    about: 'C’est quoi, Vehicoule ?',
    privacy: 'Ce que tu vois est dans le lien lui-même. Ce site ne le reçoit pas.',
    empty: 'Aucun lien ici',
    emptyHint: 'Cette page ouvre les liens partagés depuis Vehicoule.',
    damaged: 'Ce lien est abîmé',
    damagedHint: 'Il a peut-être été coupé en le copiant. Demande-le à nouveau.',
    newer: 'Cette page ne peut pas afficher ce lien',
    newerHint: 'Il vient d’une version plus récente. L’app peut quand même l’ouvrir.',
    oldHint: 'Ce navigateur est trop ancien. L’app peut quand même l’ouvrir.',
    list: 'Liste',
    count: { one: '# titre', other: '# titres' },
    tracks: { one: '# morceau', other: '# morceaux' },
    episodes: { one: '# épisode', other: '# épisodes' },
    volumes: { one: '# volume', other: '# volumes' },
    track: 'Morceau',
    album: 'Album',
    playlist: 'Playlist',
    film: 'Film',
    series: 'Série',
    season: 'Saison',
    episode: 'Épisode',
    book: 'Livre',
    chapter: 'Chapitre',
    person: 'Artiste',
    creator: 'Créateur',
    anime: 'Anime',
    comic: 'BD',
    manga: 'Manga',
  },
}[language]

const plural = new Intl.PluralRules(language)
const counted = (forms, n) => (forms[plural.select(n)] ?? forms.other).replace('#', n)
const element = (id) => document.getElementById(id)

function duration(ms) {
  const seconds = Math.round(ms / 1000)
  const two = (n) => String(n).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return hours
    ? `${hours} h ${two(minutes)}`
    : `${minutes}:${two(seconds % 60)}`
}

function kindOf(item) {
  if (item.kind === 'person') return item.universe === 'music' ? words.person : words.creator
  if (item.section && (item.kind === 'book' || item.kind === 'series')) return words[item.section]
  return words[item.kind]
}

function holds(item) {
  const forms = {
    album: words.tracks,
    playlist: words.count,
    series: words.episodes,
    season: words.episodes,
    book: words.volumes,
  }[item.kind]
  return forms && item.count ? counted(forms, item.count) : null
}

// Names of any script stand next to each other: each one keeps its own direction.
function line(parts) {
  return parts.filter((it) => it?.length).flatMap((part, at) => [
    at ? ' · ' : '',
    ...[part].flat().flatMap((text, index) => {
      const name = document.createElement('bdi')
      name.textContent = text
      return index ? [', ', name] : [name]
    }),
  ])
}

function row(item) {
  const li = document.createElement('li')
  const title = document.createElement('span')
  title.className = 'title'
  title.dir = 'auto'
  title.textContent = item.title
  const details = document.createElement('span')
  details.className = 'details'
  details.append(...line([item.creators, item.durationMs && duration(item.durationMs)]))
  li.append(title, details)
  return li
}

function show({ kind, title, details = [], hint = '', items = [], code = null }) {
  element('kind').textContent = kind
  element('title').textContent = title
  element('details').replaceChildren(...line(details))
  element('hint').textContent = hint
  element('hint').className = ''
  element('items').replaceChildren(...items.map(row))
  element('items').hidden = items.length === 0
  element('open').hidden = !code
  element('missing').hidden = !code
  if (code) element('open').href = `vehicoule://open#${code}`
}

async function update() {
  const hash = location.hash
  const code = readHash(hash)
  const next = await describe(hash, code)
  // Another link may have replaced this one while it was read.
  if (hash === location.hash) show(next)
}

async function describe(hash, code) {
  if (hash.length < 2) return { kind: 'Vehicoule', title: words.empty, hint: words.emptyHint }
  if (!code) return { kind: 'Vehicoule', title: words.damaged, hint: words.damagedHint }
  if (code[0] !== '1') return { kind: 'Vehicoule', title: words.newer, hint: words.newerHint, code }
  if (!canDecode()) return { kind: 'Vehicoule', title: words.newer, hint: words.oldHint, code }
  try {
    const { title, isList, items } = await decode(code)
    if (isList)
      return {
        kind: words.shared,
        title: title ?? words.list,
        details: [words.list, counted(words.count, items.length)],
        items,
        code,
      }
    const [item] = items
    return {
      kind: words.shared,
      title: item.title,
      details: [
        kindOf(item),
        item.creators,
        item.parent,
        item.year && String(item.year),
        item.durationMs && duration(item.durationMs),
        holds(item),
      ],
      code,
    }
  } catch {
    return { kind: 'Vehicoule', title: words.damaged, hint: words.damagedHint }
  }
}

document.documentElement.lang = language
for (const id of ['open', 'missing', 'about', 'privacy']) element(id).textContent = words[id]
addEventListener('hashchange', async () => {
  // Never the button of the link before. The title takes the focus, so that a reader says it.
  element('open').hidden = true
  await update()
  element('title').focus()
})
update()
