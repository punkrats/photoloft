import { html, nothing } from 'lit-html'
import { classMap } from 'lit-html/directives/class-map.js'
import { keyed } from 'lit-html/directives/keyed.js'
import { repeat } from 'lit-html/directives/repeat.js'
import { mediaUrl } from '../drives'
import { formatBytes } from '../format'
import type { AppState, DriveBrowser, DriveFile, Drives } from '../state'
import { videoExt } from '../storage'
import { historyButtons } from './library'

// The folder shown on a drive: its subfolders, which open on a click,
// and its photos and videos, which select like the grid's cells and
// show whether the library holds them. While one of them shows in full
// the folder beneath takes neither clicks nor keys.
export function driveBrowser(state: AppState) {
  const { browser, drives, view } = state
  if (!browser || !drives || view.kind !== 'drive') return nothing

  return html`
    <section class="library" ?inert=${browser.shown !== null}>
      ${toolbar(state, view.id, browser)}
      ${selectionBar(state, browser)}
      <div class="drive-grid">${contents(drives, view.id, browser)}</div>
    </section>
    ${viewer(drives, view.id, browser)}
  `
}

function toolbar(state: AppState, drive: string, browser: DriveBrowser) {
  const n = browser.listing?.files.length ?? 0
  const count = browser.listing ? `${n} ${n === 1 ? 'photo' : 'photos'}` : ''

  return html`
    <header class="toolbar">
      <div class="toolbar-title">
        <nav class="drive-crumbs">${crumbs(drive, browser.path)}</nav>
        <span class="toolbar-count">${count}</span>
      </div>
      <div class="toolbar-actions">
        <button
          class="button primary"
          data-action="drive-import-folder"
          title="Import this folder with all its subfolders"
          ?disabled=${state.progress !== null || !browser.listing}
        >
          <i class="icon-folder-plus"></i> Import folder
        </button>
        <span class="toolbar-gap"></span>
        ${historyButtons(state)}
        <button
          class="icon-button"
          data-action="help"
          title="Keyboard shortcuts (?)"
        >
          <i class="icon-keyboard"></i>
        </button>
      </div>
    </header>
  `
}

// The drive and each folder on the way to the one shown.
function crumbs(drive: string, path: string[]) {
  return [drive, ...path].map((name, i) => html`
    ${i ? html`<i class="icon-chevron-right"></i>` : nothing}
    <button
      class="drive-crumb"
      data-action="drive-folder"
      data-path=${path.slice(0, i).join('/')}
    >
      ${name}
    </button>
  `)
}

function selectionBar(state: AppState, browser: DriveBrowser) {
  const count = browser.selection.size
  if (count === 0) return nothing

  return html`
    <div class="selection-bar">
      <span class="selection-count">${count} selected</span>
      <button
        class="button primary"
        data-action="drive-import"
        ?disabled=${state.progress !== null}
      >
        <i class="icon-image-plus"></i> Import
      </button>
      <span class="toolbar-gap"></span>
      <button class="button" data-action="drive-select-all">Select all</button>
      <button class="button" data-action="drive-clear">Clear</button>
    </div>
  `
}

function contents(drives: Drives, drive: string, browser: DriveBrowser) {
  if (browser.error) {
    const text = `Could not read this folder: ${browser.error}`
    return note('icon-hard-drive', text)
  }
  if (!browser.listing) {
    return note('icon-loader-circle', 'Reading the drive…')
  }

  const { folders, files } = browser.listing
  if (!folders.length && !files.length) {
    return note('icon-folder', 'No photos, videos or folders here.')
  }
  return html`
    ${folders.map(name => folderTile(browser, name))}
    ${repeat(files, f => f.path, f => fileTile(drives, drive, browser, f))}
  `
}

function folderTile(browser: DriveBrowser, name: string) {
  return html`
    <button
      class="drive-tile drive-folder"
      data-action="drive-folder"
      data-path=${[...browser.path, name].join('/')}
    >
      <span class="drive-thumb"><i class="icon-folder"></i></span>
      <span class="drive-name">${name}</span>
    </button>
  `
}

function fileTile(
  drives: Drives, drive: string, browser: DriveBrowser, file: DriveFile
) {
  const held = browser.held.has(file.path)
  const classes = {
    'drive-tile': true,
    'drive-file': true,
    selected: browser.selection.has(file.path),
    shown: browser.shown === file.path,
    held
  }

  return html`
    <button
      class=${classMap(classes)}
      data-action="drive-pick"
      data-dblclick="drive-show"
      data-path=${file.path}
      title=${`${file.name}, ${formatBytes(file.size)}`}
    >
      <span class="drive-thumb">
        <img
          loading="lazy"
          alt=""
          src=${mediaUrl(drives, 'thumb', drive, file.path)}
        >
      </span>
      <span class="drive-name">${file.name}</span>
      ${held
        ? html`<i class="icon-circle-check drive-held" title="Imported"></i>`
        : nothing}
    </button>
  `
}

// One file of the folder filling the window, with its place in the
// folder and whether it is selected for import.
function viewer(drives: Drives, drive: string, browser: DriveBrowser) {
  const files = browser.listing?.files ?? []
  const at = files.findIndex(f => f.path === browser.shown)
  if (at < 0) return nothing

  const file = files[at]
  const picked = browser.selection.has(file.path)
  const count = browser.selection.size

  return html`
    <div class="drive-view">
      <header class="editor-bar">
        <button
          class="icon-button"
          data-action="drive-close"
          title="Back to the folder (Esc)"
        >
          <i class="icon-arrow-left"></i>
        </button>
        <h2 class="editor-name">${file.name}</h2>
        <span class="toolbar-count drive-position">
          ${at + 1} / ${files.length}
        </span>
        ${browser.held.has(file.path)
          ? html`<span class="toolbar-count">Imported</span>`
          : nothing}
        <span class="toolbar-gap"></span>
        ${count
          ? html`
            <span class="toolbar-count drive-picked">${count} selected</span>
          `
          : nothing}
        <button
          class=${classMap({ 'icon-button': true, on: picked })}
          data-action="drive-pick-shown"
          title="Select for import (X)"
        >
          <i class="icon-image-plus"></i>
        </button>
        ${stepButton(-1, at > 0, 'icon-chevron-left', 'Previous (Left)')}
        ${stepButton(1, at < files.length - 1, 'icon-chevron-right',
          'Next (Right)')}
      </header>
      <div class="drive-stage">
        ${keyed(file.path, media(drives, drive, browser, file))}
        ${picked
          ? html`<span class="stage-badge">Selected for import</span>`
          : nothing}
      </div>
    </div>
  `
}

function stepButton(step: number, on: boolean, icon: string, title: string) {
  return html`
    <button
      class="icon-button"
      data-action="drive-step"
      data-step=${step}
      title=${title}
      ?disabled=${!on}
    >
      <i class=${icon}></i>
    </button>
  `
}

// A video with its thumbnail as the poster, or a photo over its
// thumbnail, which goes once the photo has arrived.
function media(
  drives: Drives, drive: string, browser: DriveBrowser, file: DriveFile
) {
  const url = mediaUrl(drives, 'file', drive, file.path)
  const thumb = mediaUrl(drives, 'thumb', drive, file.path)
  if (videoExt(file.name)) {
    return html`
      <video class="drive-full" src=${url} poster=${thumb} controls></video>
    `
  }

  return html`
    ${browser.loaded === file.path
      ? nothing
      : html`<img class="drive-ahead" src=${thumb} alt="">`}
    <img class="drive-full" src=${url} alt="" data-loads=${file.path}>
  `
}

function note(icon: string, text: string) {
  return html`
    <div class="grid-empty drive-note">
      <i class=${icon}></i>
      <p>${text}</p>
    </div>
  `
}
