# Learning notes

## Browser platform (Chromium 152)

- `file://` pages are a secure context: `showDirectoryPicker`, IndexedDB
  and inline module scripts work, so a single-file build needs no
  server. All `file://` pages share one origin.
- `getFileHandle(name, { create: true })` creates an empty file at
  once. A save interrupted before `close()` can leave that 0-byte file
  behind, so never trust a single library file; alternate two and
  treat empty files as missing.
- `createImageBitmap(file, { imageOrientation: 'from-image' })` applies
  EXIF orientation; resizing via a second `createImageBitmap(bitmap,
  { resizeQuality: 'high' })` avoids depending on the order of resize
  and orientation.
- `createImageBitmap` resizes ('high') depend on the steps: a 4000 x
  3000 JPEG shrunk straight to 256 px and one shrunk to 2048 first
  differ in 40 % of the bytes, by up to 4 levels. Results that must
  agree have to take the same steps from the same source.
- Chromium's JPEG encoder never goes below about 760 bytes (full
  Huffman tables), whatever the image size.
- Chromium does not persist File System Access permissions for
  `file://` pages, even after "Allow on every visit". Serve the page
  from a fixed http://127.0.0.1 address to get a persistent grant.
- Automatic white balance from grey-world statistics fails on grass,
  warm pavement and blue-hour scenes; camera JPEGs rarely need it.
  Keep it out of a one-click Auto; offer it separately.
- Levels and highlight decisions need per-channel maxima: a saturated
  sky clips in one channel while its luminance reads as mid grey.
- Chromium keeps the last folder of each `showDirectoryPicker` id per
  origin in the profile's `Preferences`
  (`file_system_last_picked_directory`, `custom-id-<id>`), and folder
  grants per origin and path. IndexedDB is per origin too. Renaming
  a picker id loses its start folder; changing the port loses all of
  it.
- A directory handle outlives its folder: after the folder is removed,
  `queryPermission` still answers granted, while `values().next()` and
  `getFileHandle(name, { create: true })` reject with NotFoundError.
  Step once through `values()` to tell whether a picked folder is still
  there.
- `isSameEntry` works across an IndexedDB round trip and compares by
  path: a folder removed and made again at the same path is the same
  entry, and the old handle works again. That makes it usable to find
  a library's own entry in a list stored in IndexedDB.
- A word with no break opportunity (a folder name with underscores)
  keeps a flex item at its full width and overflows the row;
  `overflow-wrap: anywhere` lets the item shrink and break it.
- `data-foo` without a value gives `el.dataset.foo === ''`, which is
  falsy. Test boolean data attributes with `el.matches('[data-foo]')`
  or `'foo' in el.dataset`.
- `preventDefault()` on a keydown for Enter stops the click a focused
  button would get from it. A window-level shortcut that claims Enter
  takes Enter from every button on screen.
- A click on a `<label>` around a checkbox focuses the checkbox and
  then clicks it; the label's own click finds no `data-action` of its
  own. A `data-action` on the checkbox therefore runs once per click,
  and a field that should keep the keys has to take focus back.
- Focusing a text field from a keydown handler, without
  `preventDefault()`, sends that key's character to the new field.
- `click()` on a disabled button does nothing, so pressing a button
  from a key handler needs no check of its own.
- lit's `map` reuses elements by position. When a list reorders, a
  focused row element keeps focus while it shows another item; give
  rows a key and move focus back after the render.
- Leaflet gives its map container `tabindex="0"` and pans on the arrow
  keys while it has focus.
- A text input keeps its selection while a button it lost focus to is
  pressed, and `focus()` from script brings that selection back. A
  button can therefore type into the field at the cursor with
  `setRangeText(text, start, end, 'end')`, which fires no `input`
  event.
- Chromium turns a MIME type in a file input's `accept` into the
  extensions it maps to that type, for `image/jpeg` also `.jfif`,
  `.pjpeg` and `.pjp`. To show just the files an importer takes, list
  its extensions alone.

- Chromium applies a video's rotation flag in `videoWidth/Height` and
  in `createImageBitmap(video)`; feeding frames as ImageBitmaps keeps
  rotated phone videos upright everywhere.
- ffmpeg's `color` source generates YUV with BT.601 even when the
  output is tagged BT.709. Generate RGB (`,format=rgb24`) and convert
  with `scale=out_color_matrix=bt709` for exact test colours.
- Python 3.13 removed `cgi`; stream uploads with a simple framing
  (header with lengths, then raw bytes) instead of multipart.
- Range inputs stacked in one grid cell make a bar with several thumbs:
  the upper ones get `pointer-events: none` and their
  `::-webkit-slider-thumb` `pointer-events: auto`, so a press beside a
  thumb reaches the input underneath. A thumb's centre sits half its
  width in from either end: `calc(w / 2 + (100% - w) * share)`.
- Setting a video's `currentTime` always seeks and fires `timeupdate`,
  also to the time it already has.
- ffmpeg: `-ss` and `-t` before `-i` while re-encoding cut to the frame
  (accurate seeking is the default for input seeking); the output starts
  at 0, and `-progress`'s `out_time_us` counts from the cut.
- ffmpeg's `-progress` writes `out_time_us=N/A` (and N/A for
  `out_time_ms`, `out_time`, `bitrate`, `speed`) in each report before
  its muxer has a first packet. The first report comes after 0.5 s, so
  a silent clip (x264's lookahead holds the first packets) or a trim far
  past a keyframe (ffmpeg decodes and drops up to the in mark) reports
  N/A; small test clips finish before the first report.
- ffmpeg carries on through decode errors and exits 0, logging each one
  at `-loglevel error`: a 40 s damaged clip wrote 174 KiB to stderr. A
  stderr pipe read only after stdout fills at 64 KiB; the decoder then
  waits while the main thread keeps writing the same progress, so the
  reader never sees stdout end. Send stderr to a file.
- libx264 refuses a CRF in a second pass ("CRF/CQP is incompatible
  with 2pass"); two passes need `-b:v`. The first pass can write its
  video to `-f null /dev/null` while `-progress pipe:1` keeps stdout,
  and `-passlogfile <prefix>` puts the statistics (`<prefix>-0.log`,
  `.mbtree`) where the job's folder removes them.
- A page that aborts an upload closes the connection: the server's
  read ends early, and answering then raises BrokenPipeError, which
  `socketserver` prints as a traceback. Send no answer.
- The same goes for downloads: images a page drops, as when it leaves
  a folder of thumbnails, reset their connections. ConnectionError is
  a subclass of OSError, so catch it first.
- `BaseHTTPRequestHandler` serves every request of a keep-alive
  connection with one instance; a flag set on `self` carries over to
  the next request unless reset.
- ffmpeg 9 turns a JPEG upright by its EXIF orientation when decoding.
  `scale=W:H:force_original_aspect_ratio=decrease` also enlarges small
  inputs; `scale='min(W,iw)':'min(H,ih)':...` stops that.
- Cameras keep a 160 x 120 JPEG in EXIF IFD1, about 20 KB into the file
  (an Olympus card: offset 20160, 6.9 KB). ffmpeg needs 0.4 s for a
  7.7 MB photo on an SD card, mostly reading it; the stored thumbnail
  comes back at once. It carries no orientation of its own; an APP1
  segment with just the photo's orientation tag makes the browser
  show it upright.
- An `<img>` sends no headers of its own, so an image from a
  token-checked API carries the token in its address. Chromium opens
  at most 6 connections per host, which caps the thumbnails drawn at
  once.
- Chromium shows an `<img>` and plays a `<video>` whose response says
  `application/octet-stream`; it reads the kind from the bytes.
- A `load` event does not bubble; a capturing listener on the root
  (`addEventListener('load', fn, true)`) hears every image below it.
- `inert` on a section takes the focus off whatever in it had it and
  keeps Tab, clicks and keys out, while `scrollIntoView` on its
  elements still scrolls. `focus()` on a button in a section still
  inert does nothing and raises nothing.
- A response sent with `no-cache` and no validator is fetched again
  for a second element with the same address, once the first has
  loaded. Reading a photo ahead with `new Image()` still pays: the
  second read comes from the system's page cache, which on an SD card
  is most of the time.

## Testing

- Headless system Chromium renders WebGL2 in software with
  `--disable-gpu --use-angle=swiftshader --enable-unsafe-swiftshader`
  (SwiftShader, MAX_TEXTURE_SIZE 8192). Tests then never touch the GPU.
- The native folder picker cannot be driven; stub
  `window.showDirectoryPicker` with an OPFS directory in
  `page.addInitScript`. OPFS handles have the same API. They are always
  granted, so a refusal is simulated by replacing
  `FileSystemHandle.prototype.queryPermission` and `requestPermission`.
- An icon font's glyph is part of a button's accessible name
  (" Export"), so `getByRole('button', { name: 'Export', exact: true })`
  misses it. Without `exact` the name matches as a substring, also the
  title of an icon-only button ("Export all albums"); a `data-action`
  locator picks the one button meant.
- `expect(await locator.allTextContents()).toEqual(...)` does not wait
  for the next frame; use `await expect(locator).toHaveText([...])`.
- Wait for the sidebar's `[data-saved="true"]` before reloading in a
  test, otherwise the last changes may still be unsaved. The editor
  hides the sidebar, so there wait with `toHaveAttribute('data-saved',
  'true')` on `.sidebar-folder`; a visibility wait never passes.
- To show that an action saves nothing, wait for `saved` first, then
  read `data-saved` once with `getAttribute` right after the action.
  `toHaveAttribute` retries and passes once a scheduled save ends.
  The same read after an import proves the import saved nothing; to
  prove it recorded no undo step, make a change first and check that
  Ctrl+Z takes back that change. Shortcuts work right after
  `setInputFiles` on the hidden import input.
- `page.keyboard.press` does not wait for a frame, so a second key can
  arrive while a field the state just closed is still in the page and
  focused. To press keys within one frame on purpose, replace
  `window.requestAnimationFrame` from the test and run the held
  callbacks afterwards; Leaflet keeps the reference it took at load
  (`Util.requestFn`), so only the app's render waits.
- An input removed from the page keeps its value: take an
  `elementHandle()` before and read `el.value` with `evaluate` after,
  to check what a closed field received.
- A focused field hidden with `display: none` keeps focus, and takes
  keys, until the next frame; Chromium then moves focus to the body.
  `el.checkVisibility()` is false for a removed field and for a
  hidden one alike.
- Toasts sit over the bottom of the editor, the video's play bar
  included; dismiss them before pointer work there.
- A toast closes by itself after 5 s. `isVisible()` followed by
  `click()` can find it and then miss it: the click waits for a toast
  that never comes, until the test times out. Click it from
  `evaluateAll` in the page, which checks and clicks in one step.
- `toHaveCSS('--name', value)` reads custom properties too.
- `toHaveCount(0)` passes at once for a layer a key press opens in
  the next frame. After a key that should open nothing, first wait for
  what it should change, then check that the layer is absent.
- `setInputFiles` ignores the input's `accept`: MP4s went in through a
  picker that showed JPEGs only. Check the attribute to test what the
  picker shows.
- `test.use({ timezoneId: 'Pacific/Tahiti' })` inside a
  `test.describe` gives those tests' pages that zone, whatever the
  machine's. In Vitest, `process.env.TZ = '...'` at the top of a test
  file does the same for that file (Vitest 4 runs files in forked
  processes); run once with `TZ=UTC npm test` to see the pin hold.
- Playwright checks a `<label>` for actionability through its control:
  clicking a label whose checkbox is disabled waits until the timeout.
  `click({ force: true })` shows what the user's click does.
- Playwright starts headless Chromium with `--hide-scrollbars`, so
  scrollbars take no room in tests. `Emulation.setScrollbarsHidden`
  over CDP can only hide them, and `test.use({ launchOptions })` is
  refused inside a describe. A fixture that launches a second browser
  with `{ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] }`
  shows classic 15px scrollbars.
- The editor stays in the page while the grid shows, hidden with
  `display: none`; wait for it to be visible before measuring it.
- A scrollbar takes its thickness out of the box's padding box, so a
  strip of fixed height with `overflow-x: auto` loses that height
  below its content, and its `overflow-y` computes to `auto` as well.
- `route.fulfill` on the status poll of a video job keeps an export
  "encoding" for as long as a test needs, while the upload and the
  DELETE of a cancel still reach the real server (`route.continue()`
  for other methods).
- Server tests replace ffmpeg with a Python stand-in through
  `mock.patch.object(serve, 'ffmpeg_commands', return_value=[[
  sys.executable, '-c', script]])`, for output real ffmpeg gives only on
  slow or damaged clips. An export that can stall runs in a daemon
  thread joined with a timeout, so a stall fails the test and the suite
  goes on.

## Tooling

- Vite's CLI takes the project root as a positional argument
  (`vite build <root>`); there is no `--root` flag.
- TypeScript 7 ships its lib files in
  `node_modules/@typescript/typescript-linux-x64/lib/`.
- TypeScript checks for extra fields only on object literals: a
  variable of a wider type (an `Edit`) passes where `{ temperature,
  tint }` is declared, and a spread of that parameter takes every
  field. A function that spreads a narrow parameter should pick its
  fields by name.
- Vitest 3 pulled a vulnerable tinypool; Vitest 4.1.12 works with
  Vite 6 on Node 22.11 (Vite 7 needs Node 22.12+).
- Playwright's `webServer.env` adds to `process.env`, so the server
  still finds PATH and HOME.
- `omarchy-webapp-install` refuses anything other than http(s) URLs.
- `omarchy-webapp-remove <name>` deletes the launcher and its icons,
  succeeds even when there is none, and sends a notification unless
  `OMARCHY_REMOVE_NOTIFY=false`.
- To test a script that calls `systemctl --user`, put stand-ins first
  on `PATH`, use a temporary `HOME` and leave out
  `DBUS_SESSION_BUS_ADDRESS` and `XDG_RUNTIME_DIR`: the real
  systemctl then cannot reach the user manager.

## Packaging

- Omarchy runs udiskie, which mounts removable drives at
  `/run/media/<user>/<label or UUID>` and removes the folder when the
  drive goes.

- A user unit in `~/.config/systemd/user` wins over one of the same name
  in `/usr/lib/systemd/user`. Pacman's
  `30-systemd-daemon-reload-user.hook` reloads the user managers when a
  package changes `usr/lib/systemd/user/*`.
- `omarchy-webapp-install` copies the icon to
  `~/.local/share/icons/hicolor/256x256/apps/<name>.png` and writes
  `Icon=<name>`. `omarchy-launch-webapp` is in `/usr/bin` (package
  `omarchy`) and in `/usr/share/omarchy/bin`, which Omarchy puts on
  PATH.
- `systemctl --user show -P ActiveEnterTimestamp --timestamp=unix
  <unit>` prints `@<seconds>`, and an empty line for a unit never
  started.
- `makepkg -D <dir> --printsrcinfo` reads the PKGBUILD offline. makepkg
  takes a source file found in the PKGBUILD's folder or in `SRCDEST`
  under its source name without downloading, so a local tarball named
  `photoloft-<v>.tar.gz` there builds the real recipe before the tag is
  on GitHub (`npm ci` still needs the network). Without the `nodejs`
  and `npm` packages (Node from mise), build with `--nodeps`.
- `unshare -c -n <cmd>` runs a command as the same user without
  network; makepkg refuses the root that `unshare -r` maps to.
- A tarball of the working tree as the next commit would hold, without
  touching the index: `GIT_INDEX_FILE=<tmp> git read-tree HEAD`, `git
  add -A`, `git write-tree`, then `git archive` of that tree.
- `python3 -m unittest packaging/test_x.py` imports the pip `packaging`
  library instead of the folder, so Python tests stay in `scripts/`.
- ImageMagick's security policy refuses SVG from stdin (`svg:-`); write
  the SVG to a file first.

## Metadata

- `exiftool -DateTime1 clip.MOV` prints the clock text an Olympus
  camera writes into moov/udta/TAGS; `ffprobe -show_entries
  format_tags=creation_time` prints `mvhd` as UTC. Comparing the two
  tells whether the camera wrote local time into `mvhd`.
- Undo restores whole `Library` snapshots, except for the bookkeeping
  `withBookkeeping` in `src/library.ts` lists (export settings, export
  names and records, photo sizes), which keeps its latest values. A
  new field that undo must leave alone goes into that list and is set
  with `applyBookkeeping`, which ignores anything outside the list.
  The one-time repairs a library has had are saved beside the Library,
  in `Dirs` next to `seq`.
- ffmpeg's MP4 muxer writes `-metadata location=` only as a 3GPP
  `loci` box. Android and Google Photos read the QuickTime `©xyz`
  entry in moov/udta, which ffmpeg writes for MOV output only, so the
  server adds it after ffmpeg and shifts the stco/co64 chunk offsets.
- `-map_metadata 0` copies a phone video's own location into the
  export (as `loci`); an empty `-metadata location=` removes it.
- `exiftool '-UserData:GPSCoordinates=41.9, 12.5'` writes `©xyz` into
  an MP4 (language code 0, three decimals); Android writes language
  0x15c7 and four decimals.
- `exiftool -validate` wants YCbCrPositioning in IFD0 and ExifVersion
  plus ComponentsConfiguration in the EXIF IFD of a JPEG.
- `exiftool -j -validate file` prints only the Validate tag; add
  `-All` to get the values as well.
- `fetch()` throws on header values above U+00FF, so JSON sent in a
  header needs non-ASCII escaped as `\uXXXX` (Python's `json.dumps`
  does that by default).
