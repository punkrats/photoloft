import { heldSources, importFound, type Source } from './importer'
import { render } from './render'
import { serviceToken } from './service'
import {
  clickSelection, showToast, type AppState, type DriveBrowser,
  type DriveFile, type Drives, type Listing
} from './state'
import { videoExt } from './storage'

type Walk = { files: DriveFile[], skipped: number }

const POLL_MS = 2000
const COLLATOR = new Intl.Collator(undefined, {
  numeric: true, sensitivity: 'base'
})

// Asks the Photoloft service for the drives connected every POLL_MS for
// as long as the page runs, with a new token after a restart of the
// service. Without the service there are no drives.
export async function watchDrives(state: AppState) {
  let token = await serviceToken()
  if (!token) return

  for (;;) {
    const names = await driveNames(token)
    if (names) updateDrives(state, { token, names })
    else token = (await serviceToken()) ?? token
    await new Promise(resolve => setTimeout(resolve, POLL_MS))
  }
}

async function driveNames(token: string) {
  const init = { headers: tokenHeader(token) }
  const response = await fetch('/api/drives', init).catch(() => null)
  if (!response?.ok) return null
  return (await response.json()).drives as string[]
}

// A drive pulled out while shown takes its view back to All photos.
function updateDrives(state: AppState, drives: Drives) {
  const before = state.drives
  const same = before?.token === drives.token &&
    before.names.join('/') === drives.names.join('/')
  if (same) return

  state.drives = drives
  const view = state.view
  if (view.kind === 'drive' && !drives.names.includes(view.id)) {
    state.view = { kind: 'all' }
    state.browser = null
    showToast(state, `${view.id} was disconnected.`)
  }
  render(state)
}

// Shows the folder at `path` on the drive and reads what it holds.
export async function openDrive(
  state: AppState, drive: string, path: string[]
) {
  const drives = state.drives
  if (!drives) return

  const browser: DriveBrowser = {
    path,
    listing: null,
    error: null,
    selection: new Set(),
    anchor: null,
    shown: null,
    loaded: null,
    held: new Set(),
    checked: null
  }
  state.view = { kind: 'drive', id: drive }
  state.browser = browser
  state.selection = new Set()
  state.mode = 'grid'
  render(state)

  try {
    const query = path.join('/')
    const listing = await ask<Listing>(drives.token, 'list', drive, query)
    listing.folders.sort(COLLATOR.compare)
    listing.files.sort((a, b) => COLLATOR.compare(a.name, b.name))
    browser.listing = listing
  } catch (error) {
    browser.error = String(error)
  }
  render(state)
}

// Finds the files shown that the library holds, again whenever the
// library changed since, once no import or export runs.
export function checkHeld(state: AppState) {
  const { browser, drives, library, view } = state
  if (!browser?.listing || !drives || !library || state.progress) return
  if (view.kind !== 'drive' || browser.checked === library) return

  browser.checked = library
  const files = browser.listing.files
  const sources = files.map(f => driveSource(drives.token, view.id, f))
  void heldSources(state, sources).then(held => {
    if (browser.checked !== library) return
    browser.held = new Set(files.filter((_, i) => held[i]).map(f => f.path))
    render(state)
  })
}

// A click on a file selects it the way a click on a grid cell does.
export function pickFile(state: AppState, path: string, event: MouseEvent) {
  const browser = state.browser
  if (!browser?.listing) return

  const paths = browser.listing.files.map(f => f.path)
  const { selection, anchor } = browser
  Object.assign(browser, clickSelection(paths, selection, anchor, path, event))
}

export function selectAllFiles(state: AppState) {
  const browser = state.browser
  if (!browser?.listing) return
  browser.selection = new Set(browser.listing.files.map(f => f.path))
}

// Shows a file in full: the one at `path`, else the one last clicked or
// shown, else the first selected, else the folder's first.
export function showFile(state: AppState, path?: string) {
  const browser = state.browser
  const files = browser?.listing?.files ?? []
  const file = files.find(f => f.path === (path ?? browser?.anchor)) ??
    files.find(f => browser?.selection.has(f.path)) ?? files[0]
  if (!browser || !file) return

  browser.shown = file.path
  browser.anchor = file.path
}

// Shows the file `delta` places on and stops at the folder's ends.
export function stepShown(state: AppState, delta: number) {
  const files = state.browser?.listing?.files ?? []
  const at = files.findIndex(f => f.path === state.browser?.shown)
  const next = at < 0 ? null : files[at + delta]
  if (next) showFile(state, next.path)
}

// Selects the file shown for import, or takes it out again.
export function pickShown(state: AppState) {
  const browser = state.browser
  if (!browser?.shown) return

  const selection = new Set(browser.selection)
  if (!selection.delete(browser.shown)) selection.add(browser.shown)
  browser.selection = selection
}

// The photo shown has arrived: its thumbnail goes, and the page asks
// for the photo after it, which the card then has read by the time it
// shows.
export function fileLoaded(state: AppState, path: string) {
  const { browser, drives, view } = state
  if (!browser?.listing || !drives || view.kind !== 'drive') return
  if (browser.shown !== path) return

  browser.loaded = path
  const files = browser.listing.files
  const next = files[files.findIndex(f => f.path === path) + 1]
  if (!next || videoExt(next.name)) return
  new Image().src = mediaUrl(drives, 'file', view.id, next.path)
}

// Keeps the folder beneath scrolled to the file shown in full.
export function followShown(state: AppState) {
  const tile = state.root.querySelector('.drive-file.shown')
  tile?.scrollIntoView({ block: 'nearest' })
}

export function importPicked(state: AppState) {
  const { browser, drives, view } = state
  if (!browser?.listing || !drives || view.kind !== 'drive') return

  const files = browser.listing.files.filter(f => browser.selection.has(f.path))
  if (!files.length) return
  browser.selection = new Set()
  const sources = files.map(f => driveSource(drives.token, view.id, f))
  void importFound(state, async () => ({ sources, skipped: 0 }))
}

// Imports the folder shown with all its subfolders.
export function importDriveFolder(state: AppState) {
  const { browser, drives, view } = state
  if (!browser || !drives || view.kind !== 'drive') return

  const path = browser.path.join('/')
  void importFound(state, async () => {
    const found = await ask<Walk>(drives.token, 'walk', view.id, path)
    const sources = found.files.map(f => driveSource(drives.token, view.id, f))
    return { sources, skipped: found.skipped }
  })
}

// The address of a file or its thumbnail for an image or a video, which
// send no headers of their own, so it carries the token.
export function mediaUrl(
  drives: Drives, kind: 'file' | 'thumb', drive: string, path: string
) {
  const query = new URLSearchParams({ drive, path, token: drives.token })
  return `/api/drive/${kind}?${query}`
}

// A file on a drive, read in parts or whole through the service.
function driveSource(token: string, drive: string, file: DriveFile): Source {
  const url = driveUrl('file', drive, file.path)
  const headers = tokenHeader(token)
  const fail = () => new Error(`Could not read ${file.name} on ${drive}`)

  return {
    name: file.name,
    size: file.size,
    read: async (start, end) => {
      if (end <= start) return new Uint8Array()
      const range = `bytes=${start}-${end - 1}`
      const init = { headers: { ...headers, Range: range } }
      const response = await fetch(url, init)
      if (response.status !== 206) throw fail()
      return new Uint8Array(await response.arrayBuffer())
    },
    file: async () => {
      const response = await fetch(url, { headers })
      if (!response.ok) throw fail()
      const blob = await response.blob()
      return new File([blob], file.name, { lastModified: file.modified })
    }
  }
}

async function ask<T>(
  token: string, kind: string, drive: string, path: string
) {
  const init = { headers: tokenHeader(token) }
  const response = await fetch(driveUrl(kind, drive, path), init)
  if (!response.ok) throw new Error(`the drive answered ${response.status}`)
  return (await response.json()) as T
}

function driveUrl(kind: string, drive: string, path: string) {
  return `/api/drive/${kind}?${new URLSearchParams({ drive, path })}`
}

function tokenHeader(token: string) {
  return { 'X-Photoloft-Token': token }
}
