import { expect, test, type Page } from '@playwright/test'
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { MEDIA_ROOT } from './media'

const FIXTURES = join(import.meta.dirname, '..', 'test', 'fixtures')

// ─── Helpers ─────────────────────────────────────────────────────────

// The native folder picker cannot be driven, so it hands out a folder
// in the browser's private file system as the library.
async function openLibrary(page: Page) {
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory()
      return root.getDirectoryHandle('library', { create: true })
    }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Choose library folder' }).click()
  await expect(page.locator('.sidebar')).toBeVisible()
}

// Connects a drive: a folder under the media folder the Photoloft
// service watches, holding fixtures at the paths given. Returns what
// pulls it out again.
function connect(name: string, files: Record<string, string>) {
  const root = join(MEDIA_ROOT, name)
  for (const [path, fixture] of Object.entries(files)) {
    const target = join(root, path)
    mkdirSync(dirname(target), { recursive: true })
    cpSync(join(FIXTURES, fixture), target)
  }
  return () => rmSync(root, { recursive: true, force: true })
}

// Closes the message showing, if any, in one step in the page, as a
// message also closes by itself after 5 s.
async function dismissToast(page: Page) {
  const toast = page.locator('.toast')
  await toast.evaluateAll((found: HTMLElement[]) => {
    found.forEach(el => el.click())
  })
  await expect(toast).toBeHidden()
}

// ─── Flows ───────────────────────────────────────────────────────────

test('imports photos picked on a drive and marks them', async ({ page }) => {
  const name = `CARD-${test.info().workerIndex}-${Date.now()}`
  const drive = page.locator('.sidebar .nav-item', { hasText: name })
  const folders = page.locator('.drive-folder')
  const files = page.locator('.drive-file')
  const held = files.filter({ has: page.locator('.drive-held') })
  const count = page.locator('.selection-count')
  const toast = page.locator('.toast')
  await openLibrary(page)
  await expect(drive).toHaveCount(0)

  const pull = connect(name, {
    'DCIM/100TEST/P2.JPG': 'e2e-a.jpg',
    'DCIM/100TEST/P10.jpg': 'e2e-portrait.jpg',
    'DCIM/100TEST/C1.MOV': 'clip.mp4',
    'DCIM/100TEST/notes.png': 'not-a-jpeg.png',
    'DCIM/thumbs/T.jpg': 'e2e-c.jpg',
    '.Trashes/D.jpg': 'e2e-d.jpg',
    'MISC/B.jpg': 'e2e-b.jpg'
  })
  try {
    // The drive shows in the sidebar and opens at its top folder.
    await expect(drive).toBeVisible()
    await drive.click()
    await expect(page.locator('.drive-crumbs')).toHaveText(name)
    await expect(folders).toHaveText(['DCIM', 'MISC'])
    await expect(files).toHaveCount(0)

    // Photos and videos show in name order with thumbnails, the
    // sideways photo upright.
    await folders.filter({ hasText: 'DCIM' }).click()
    await expect(folders).toHaveText(['100TEST', 'thumbs'])
    await folders.filter({ hasText: '100TEST' }).click()
    await expect(page.locator('.drive-crumbs button')).
      toHaveText([name, 'DCIM', '100TEST'])
    await expect(files.locator('.drive-name')).
      toHaveText(['C1.MOV', 'P2.JPG', 'P10.jpg'])
    const portrait = files.filter({ hasText: 'P10.jpg' }).locator('img')
    await expect(portrait).toHaveJSProperty('complete', true)
    const shape = await portrait.evaluate((img: HTMLImageElement) => {
      return [img.naturalWidth, img.naturalHeight]
    })
    expect(shape[1]).toBeGreaterThan(0)
    expect(shape[0]).toBeGreaterThan(shape[1])

    // Ctrl+A picks every file, Esc none.
    await page.keyboard.press('Control+a')
    await expect(count).toHaveText('3 selected')
    await page.keyboard.press('Escape')
    await expect(count).toHaveCount(0)

    // Two picked go in and show as imported.
    await files.filter({ hasText: 'P2.JPG' }).click()
    await files.filter({ hasText: 'C1.MOV' }).click({ modifiers: ['Control'] })
    await expect(count).toHaveText('2 selected')
    await page.locator('[data-action="drive-import"]').click()
    await expect(toast).toContainText('Imported 2 photos.')
    await expect(held.locator('.drive-name')).toHaveText(['C1.MOV', 'P2.JPG'])
    await expect(count).toHaveCount(0)

    // Import folder at the top takes the rest. Imported, hidden and
    // cached files stay out; the PNG counts as skipped.
    await page.locator('.drive-crumbs button', { hasText: name }).click()
    await dismissToast(page)
    await page.locator('[data-action="drive-import-folder"]').click()
    await expect(toast).toContainText(
      'Imported 2 photos. 2 already imported. 1 skipped')
    await page.locator('.nav-item', { hasText: 'All photos' }).click()
    await expect(page.locator('.cell')).toHaveCount(4)

    // Pulling the drive takes it off the sidebar, and its view goes
    // back to All photos.
    await drive.click()
    await expect(folders).toHaveText(['DCIM', 'MISC'])
    await dismissToast(page)
    pull()
    await expect(drive).toHaveCount(0)
    await expect(page.locator('.toolbar-heading')).toHaveText('All photos')
    await expect(toast).toHaveText(`${name} was disconnected.`)
  } finally {
    pull()
  }
})

test('shows drive files in full and picks them with keys', async ({ page }) => {
  const name = `LOOK-${test.info().workerIndex}-${Date.now()}`
  const files = page.locator('.drive-file')
  const picked = page.locator('.drive-file.selected .drive-name')
  const count = page.locator('.selection-count')
  const viewer = page.locator('.drive-view')
  const shown = viewer.locator('.editor-name')
  const position = viewer.locator('.drive-position')
  const badge = viewer.locator('.stage-badge')
  const photo = viewer.locator('img.drive-full')
  const video = viewer.locator('video')
  const playing = () => video.evaluate((v: HTMLVideoElement) => !v.paused)
  await openLibrary(page)

  const pull = connect(name, {
    'DCIM/P1.jpg': 'e2e-a.jpg',
    'DCIM/P2.jpg': 'e2e-portrait.jpg',
    'DCIM/P3.jpg': 'e2e-b.jpg',
    'DCIM/V4.MOV': 'clip.mp4'
  })
  try {
    await page.locator('.sidebar .nav-item', { hasText: name }).click()
    await page.locator('.drive-folder', { hasText: 'DCIM' }).click()
    await expect(files).toHaveCount(4)

    // Space shows the first file itself, with nothing selected, and
    // the page asks for the next photo once this one has arrived.
    const ahead = page.waitForRequest(request => {
      const url = new URL(request.url())
      return url.pathname === '/api/drive/file' &&
        url.searchParams.get('path') === 'DCIM/P2.jpg'
    })
    await page.keyboard.press('Space')
    await expect(shown).toHaveText('P1.jpg')
    await expect(position).toHaveText('1 / 4')
    await expect(photo).toHaveAttribute('src', /\/api\/drive\/file\?/)
    await expect(photo).toHaveJSProperty('naturalWidth', 320)
    await expect(viewer.locator('.drive-ahead')).toHaveCount(0)
    await expect(badge).toHaveCount(0)
    await ahead

    // X selects the file shown, Right and Left step and stop at the
    // ends.
    await page.keyboard.press('x')
    await expect(badge).toHaveText('Selected for import')
    await page.keyboard.press('ArrowLeft')
    await expect(shown).toHaveText('P1.jpg')
    await page.keyboard.press('ArrowRight')
    await expect(shown).toHaveText('P2.jpg')
    await expect(badge).toHaveCount(0)
    await expect(photo).toHaveJSProperty('complete', true)
    await page.keyboard.press('x')
    await page.keyboard.press('x')
    await expect(badge).toHaveCount(0)
    await viewer.locator('[data-action="drive-step"][data-step="1"]').click()
    await expect(shown).toHaveText('P3.jpg')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(shown).toHaveText('V4.MOV')
    await expect(position).toHaveText('4 / 4')

    // On a video Space plays and pauses.
    await expect.poll(() => {
      return video.evaluate((v: HTMLVideoElement) => v.videoWidth)
    }).toBeGreaterThan(0)
    await page.keyboard.press('Space')
    await expect.poll(playing).toBe(true)
    await page.keyboard.press('Space')
    await expect.poll(playing).toBe(false)
    await viewer.locator('[data-action="drive-pick-shown"]').click()
    await expect(viewer.locator('.drive-picked')).toHaveText('2 selected')

    // Esc goes back to the folder with the files picked and a second
    // Esc clears them.
    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)
    await expect(picked).toHaveText(['P1.jpg', 'V4.MOV'])
    await expect(count).toHaveText('2 selected')

    // Space shows the file last shown again; on a photo it goes back.
    await page.keyboard.press('Space')
    await expect(shown).toHaveText('V4.MOV')
    await page.keyboard.press('ArrowLeft')
    await expect(shown).toHaveText('P3.jpg')
    await page.keyboard.press('Space')
    await expect(viewer).toHaveCount(0)
    await expect(count).toHaveText('2 selected')
    await page.keyboard.press('Escape')
    await expect(count).toHaveCount(0)

    // A double-click shows the file clicked, selected by its click, and
    // Enter the one clicked last. The folder beneath takes no keys.
    await files.filter({ hasText: 'P2.jpg' }).dblclick()
    await expect(shown).toHaveText('P2.jpg')
    await expect(badge).toHaveText('Selected for import')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('x')
    await page.keyboard.press('Enter')
    await viewer.locator('[data-action="drive-close"]').click()
    await expect(picked).toHaveText(['P2.jpg', 'P3.jpg'])
    await page.keyboard.press('Enter')
    await expect(shown).toHaveText('P3.jpg')
    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)

    // Enter on a focused button that is no file presses the button.
    // The folder takes the focus once the frame after Esc has drawn it.
    await page.locator('[data-action="drive-clear"]').focus()
    await page.keyboard.press('Enter')
    await expect(count).toHaveCount(0)
    await expect(viewer).toHaveCount(0)
  } finally {
    pull()
  }
})
