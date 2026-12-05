import { hasSettings } from './auto'
import type { MapView, Place } from './geo'
import { emptyHistory, recordChange, type History } from './history'
import { plain, type Section } from './grid-layout'
import {
  albumSections, libraryCounts, viewPhotos, type Library, type Sort,
  type View
} from './library'
import type { Handle } from './geometry'
import type { PlaceMap } from './map'
import type { Location } from './meta'
import type { Renderer } from './pipeline'
import type { Colour, Crop } from './schema'
import type { Dirs } from './storage'
import type { Histogram } from './ui/histogram'

export type Mode = 'grid' | 'edit' | 'crop'
type Counts = ReturnType<typeof libraryCounts>

// The Export dialog, for albums or, with `photoIds`, for photos picked
// in the order shown. `folder` is the name of the folder picked for the
// album or the photos, or null for Exports in the library folder;
// `picked` is a folder newly chosen in the dialog. Like the other
// fields they take effect when Export is pressed.
export type ExportForm = {
  albumIds: string[]
  photoIds: string[]
  name: string
  start: number
  naming: 'album' | 'original'
  size: string
  customSize: number
  limit: string
  customLimit: number
  quality: number
  stripGps: boolean
  videoSide: string
  videoEncoding: 'quality' | 'bitrate'
  videoCrf: number
  videoBitrate: number
  videoTwoPass: boolean
  folder: string | null
  picked: FileSystemDirectoryHandle | null
}

export type InfoField =
  'title' | 'description' | 'keywords' | 'author' | 'copyright'

// The Info dialog: the text in each field, the pin and whether the user
// placed or removed it, where the map looks (a new object moves it),
// and the place search. `searches` counts searches sent, so only the
// latest answer shows.
export type InfoForm = {
  ids: string[]
  text: Record<InfoField, string>
  pin: Location | null
  moved: boolean
  view: MapView
  query: string
  places: Place[]
  note: string | null
  searches: number
}

// An album ticked in the album picker: one of the library's, or a new
// one by the name typed for it.
export type AlbumPick = { id: string } | { name: string }

// The album picker: the filter typed and the albums ticked, in the
// order ticked. Albums that hold every one of the photos show ticked
// without being listed here. `taken` is the album whose name Enter
// found in the field, shown as an error until the field changes.
export type Picker = {
  kind: 'picker'
  query: string
  ticked: AlbumPick[]
  taken: string | null
}

export type Dialog =
  | Picker
  | { kind: 'export', form: ExportForm }
  | { kind: 'confirm', message: string, confirm: string, action: string }
  | { kind: 'help' }
  | { kind: 'date', ids: string[], reference: string, value: string }
  | { kind: 'info', form: InfoForm }
  | { kind: 'rename', ids: string[], pattern: string, start: number }

// A long task in the progress bar. Cancel aborts `cancel`, which every
// task checks between items; an export also passes it to the requests
// of a video, so ffmpeg stops at once.
export type Progress = {
  label: string
  done: number
  total: number
  cancel: AbortController
}

// The drives the Photoloft service sees, by name, and the token its
// requests carry.
export type Drives = { token: string, names: string[] }

// A photo or video on a drive, by its path from the drive's top folder.
export type DriveFile = {
  path: string
  name: string
  size: number
  modified: number
}

// A folder on a drive: its subfolders and its photos and videos.
export type Listing = { folders: string[], files: DriveFile[] }

// The drive browser: the folder shown, as the parts of its path, what
// it holds once read, the files selected by path with the anchor of a
// Shift range, the path of the file shown in full, the path of the
// photo whose file has arrived over its thumbnail, and the paths of the
// files the library holds as of the library `checked`.
export type DriveBrowser = {
  path: string[]
  listing: Listing | null
  error: string | null
  selection: Set<string>
  anchor: string | null
  shown: string | null
  loaded: string | null
  held: Set<string>
  checked: Library | null
}

export type Point = { x: number, y: number }

export type CropDrag = {
  handle: Handle
  start: Point
  crop: Crop
  last: Crop
  ratio: number | null
}

// Auto for the photo shown in the editor: the pixels it judges, taken
// once per photo, and the settings they gave under each white balance
// judged so far, white balance included.
export type EditorAuto = {
  id: string
  sample: Promise<Uint8ClampedArray>
  settings: Omit<Colour, 'saturation'>[]
}

export type Editor = {
  renderer: Renderer | null
  loaded: string | null
  loading: string | null
  bitmap: ImageBitmap | null
  sampler: OffscreenCanvasRenderingContext2D | null
  stage: { width: number, height: number }
  drag: CropDrag | null
  horizon: { start: Point, end: Point } | null
  tool: 'none' | 'horizon' | 'eyedropper'
  histogram: Histogram | null
  histogramKey: unknown
  histogramTimer: number | null
  centre: boolean
  stripFor: string | null
  video: HTMLVideoElement | null
  playing: boolean
  time: number
  auto: EditorAuto | null
}

export type AppState = {
  root: HTMLElement
  library: Library | null
  dirs: Dirs | null
  remembered: FileSystemDirectoryHandle | null
  error: string | null

  view: View
  sort: Sort
  selection: Set<string>
  anchor: string | null
  current: string | null
  mode: Mode
  before: boolean
  zoom: boolean

  drives: Drives | null
  browser: DriveBrowser | null

  dialog: Dialog | null
  renaming: { kind: 'album' | 'photo', id: string } | null
  progress: Progress | null
  toast: { text: string, at: number } | null

  history: History
  clipboard: Colour | null

  grid: { width: number, height: number, scroll: number, reveal: boolean }
  marquee: { start: Point, end: Point, base: Set<string> } | null
  marqueeMoved: boolean
  dragIds: string[]
  dropIndex: number | null
  dropAlbum: string | null
  draggingFiles: boolean

  thumbs: Map<string, string>
  thumbsPending: Set<string>
  thumbQueue: Set<string>
  thumbTimer: number | null
  thumbBusy: boolean
  offscreen: Renderer | null
  map: PlaceMap | null
  viewCache: { key: unknown[], ids: string[] } | null
  countsCache: { library: Library, counts: Counts } | null
  editor: Editor
  saveTimer: number | null
  saving: Promise<void> | null
  saveQueued: boolean
  dirtySince: number | null
  frame: number
  toastTimer: number | null
}

export function initialState(root: HTMLElement): AppState {
  return {
    root,
    library: null,
    dirs: null,
    remembered: null,
    error: null,
    view: { kind: 'all' },
    sort: 'date',
    selection: new Set(),
    anchor: null,
    current: null,
    mode: 'grid',
    before: false,
    zoom: false,
    drives: null,
    browser: null,
    dialog: null,
    renaming: null,
    progress: null,
    toast: null,
    history: emptyHistory(),
    clipboard: null,
    grid: { width: 0, height: 0, scroll: 0, reveal: false },
    marquee: null,
    marqueeMoved: false,
    dragIds: [],
    dropIndex: null,
    dropAlbum: null,
    draggingFiles: false,
    thumbs: new Map(),
    thumbsPending: new Set(),
    thumbQueue: new Set(),
    thumbTimer: null,
    thumbBusy: false,
    offscreen: null,
    map: null,
    viewCache: null,
    countsCache: null,
    editor: {
      renderer: null,
      loaded: null,
      loading: null,
      bitmap: null,
      sampler: null,
      stage: { width: 0, height: 0 },
      drag: null,
      horizon: null,
      tool: 'none',
      histogram: null,
      histogramKey: null,
      histogramTimer: null,
      centre: false,
      stripFor: null,
      video: null,
      playing: false,
      time: 0,
      auto: null
    },
    saveTimer: null,
    saving: null,
    saveQueued: false,
    dirtySince: null,
    frame: 0,
    toastTimer: null
  }
}

// Ids of the photos in the current view, recomputed only when the
// library, view or sort changed.
export function viewIds(state: AppState) {
  if (!state.library) return []

  const key = [state.library, state.view, state.sort]
  const cached = state.viewCache
  if (cached && cached.key.every((part, i) => part === key[i])) {
    return cached.ids
  }

  const ids = viewPhotos(state.library, state.view, state.sort)
  state.viewCache = { key, ids }
  return ids
}

// Selected ids in the order they appear in the view, each once: the In
// albums view shows a photo once per album holding it.
export function selectedIds(state: AppState) {
  return [...new Set(viewIds(state))].filter(id => state.selection.has(id))
}

// The selection after a click on `id` among `ids`: Shift takes the
// range from the anchor, Ctrl adds it or toggles the one, a plain click
// selects only it.
export function clickSelection(
  ids: string[], selection: Set<string>, anchor: string | null, id: string,
  event: MouseEvent
) {
  const additive = event.ctrlKey || event.metaKey
  if (event.shiftKey && anchor && ids.includes(anchor)) {
    const ends = [ids.indexOf(anchor), ids.indexOf(id)]
    const [a, b] = ends.sort((x, y) => x - y)
    const range = ids.slice(a, b + 1)
    return {
      selection: new Set(additive ? [...selection, ...range] : range),
      anchor
    }
  }
  if (!additive) return { selection: new Set([id]), anchor: id }

  const next = new Set(selection)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return { selection: next, anchor: id }
}

// The photos an action applies to: the one shown in the editor, else
// the selection.
export function targets(state: AppState) {
  if (state.mode !== 'grid') return state.current ? [state.current] : []
  return selectedIds(state)
}

export function counts(state: AppState, library: Library) {
  if (state.countsCache?.library !== library) {
    state.countsCache = { library, counts: libraryCounts(library) }
  }
  return state.countsCache.counts
}

// Sections of the current view for the grid: one per album in the In
// albums view, one without a header elsewhere.
export function viewSections(state: AppState): Section[] {
  if (!state.library) return []
  if (state.view.kind !== 'albums') return plain(viewIds(state).length)

  return albumSections(state.library).map(s => ({
    title: s.album.name, count: s.ids.length, key: s.album.id
  }))
}

export function currentPhoto(state: AppState) {
  if (!state.library || !state.current) return null
  return state.library.photos[state.current] ?? null
}

// Whether the photo shown has the settings Auto gives it under its
// white balance, so pressing Auto would change nothing.
export function hasAutoSettings(state: AppState) {
  const photo = currentPhoto(state)
  const auto = state.editor.auto
  if (!photo || auto?.id !== photo.id) return false

  return auto.settings.some(values => hasSettings(photo.edit, values))
}

export function infoForm(state: AppState) {
  return state.dialog?.kind === 'info' ? state.dialog.form : null
}

export function currentAlbum(state: AppState) {
  const view = state.view
  if (view.kind !== 'album' || !state.library) return null
  return state.library.albums.find(a => a.id === view.id) ?? null
}

// Records the change for undo and swaps the library in.
export function applyLibrary(
  state: AppState, next: Library, tag: string | null = null
) {
  const before = state.library
  if (!before || next === before) return null

  state.history = recordChange(state.history, before, tag, Date.now())
  state.library = next
  return before
}

export function isSaved(state: AppState) {
  return !state.saveTimer && !state.saving && !state.saveQueued
}

export function endCoalescing(state: AppState) {
  state.history = { ...state.history, tag: null }
}

export function showToast(state: AppState, text: string) {
  state.toast = { text, at: Date.now() }
}
