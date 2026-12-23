# app-icon-kit

Draw every icon an app needs from one SVG: favicon and PWA icons, Chrome extension, Tauri, Android, Electron and Linux. Then check that what the app ships points at icons that exist and have the right size.

The SVG is drawn straight at each size with [resvg](https://github.com/RazrFalcon/resvg), so small icons stay sharp. ICO and ICNS files are packed by the tool itself. The only runtime dependency is `@resvg/resvg-js`, which ships prebuilt binaries for Windows, macOS and Linux.

## Install

```sh
npm install --save-dev @abdell1999/app-icon-kit
```

Node 20 or newer. Or run it once with `npx @abdell1999/app-icon-kit`. The command it installs is `app-icon-kit`.

## Configuration

Create `icons.config.json` and run `app-icon-kit` from the same folder. Every path in the file is relative to the file itself. List only the targets your app has.

```json
{
  "source": "assets/icon.svg",
  "variants": {
    "small": "assets/icon-small.svg",
    "foreground": "assets/icon-foreground.svg",
    "monochrome": "assets/icon-monochrome.svg"
  },
  "background": "#1c1917",
  "targets": {
    "web": { "out": "public" },
    "extension": { "out": "extension/icons", "manifest": "extension/manifest.json" },
    "tauri": { "out": "src-tauri/icons", "conf": "src-tauri/tauri.conf.json" },
    "android": { "out": "src-tauri/gen/android/app/src/main/res", "mirror": "src-tauri/icons/android" },
    "electron": { "out": "build" },
    "linux": { "out": "packaging/hicolor", "name": "dev.example.app" }
  }
}
```

- `source`: a square SVG (by its `viewBox`, or by `width` and `height` when there is no `viewBox`). Text is drawn with the fonts installed on the machine, so the tool warns when it finds `<text>`: convert it to paths for the same result everywhere. Images inside the SVG must be embedded as `data:` URIs; one linked by path is refused.
- `variants` (all optional):
  - `small`: a simpler drawing for icons up to 48 px on web, extension, Tauri, Electron and Linux, and for `favicon.svg`. Change the limit with `"smallUpTo": 32` next to `variants`.
  - `foreground`: the drawing for maskable and adaptive icons, without its own background. Without it, `source` is used.
  - `monochrome`: a one-colour silhouette for themed icons (PWA and Android 13+). Without it, no monochrome icon is made.
- `background`: an opaque colour, `#rgb` or `#rrggbb`, for the apple-touch icon, maskable icons, the Android adaptive background and the Play Store icon. Needed with `web` or `android`.

## What each target makes

| Target | Files |
|---|---|
| `web` | `favicon.ico` (16, 32, 48), `favicon.svg` (copy of `small`, or of the source), `apple-touch-icon.png` (180, opaque), `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `icon-monochrome-512.png` (only with the variant) |
| `extension` | `icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png`, `store-icon-128.png` (96 px drawing inside 128, as the Chrome Web Store asks) |
| `tauri` | `32x32.png`, `64x64.png`, `128x128.png`, `128x128@2x.png`, `icon.png` (512), `icon.ico` (16 to 256), `icon.icns` (16 to 1024), `Square*Logo.png` and `StoreLogo.png` for the Microsoft Store |
| `android` | in each `mipmap-mdpi` … `mipmap-xxxhdpi`: `ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png`, `ic_launcher_monochrome.png` (only with the variant); `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml`; `values/ic_launcher_background.xml`. `play-store-512.png` goes to the folder that holds `res`, because Android refuses loose files inside `res`. `mirror` writes the same `res` files to a second folder. |
| `electron` | `icon.ico`, `icon.icns`, `icon.png` (512): what electron-builder looks for in its build resources folder |
| `linux` | `<n>x<n>/apps/<name>.png` for 16, 22, 24, 32, 48, 64, 128, 256 and 512, and `scalable/apps/<name>.svg`. `out` is the `hicolor` folder itself. |

The `extension` target takes three more options:

- `name`: the file name, with `{size}` in it. Default `icon-{size}.png`; WXT projects often use `{size}.png`.
- `sizes`: default `[16, 32, 48, 128]`.
- `store`: path of the Chrome Web Store icon, so it can live outside the folder you ship, or `false` to leave it out. Point it at the manifest's own 128 px file to use the padded drawing for both.

Safe zones: maskable PWA icons draw the foreground inside the centre 80 %, Android adaptive layers inside 66 of 108 dp, and the extension store icon inside 96 of 128 px, all on the `background` colour where the platform needs an opaque icon.

After writing, the tool prints what to paste into your own files: the `icons` array of the web manifest and the `<link>` tags, the `icons` of the extension's `manifest.json`, Tauri's `bundle.icon`, the Android manifest attributes and the `Icon=` line of a `.desktop` file. It does not edit those files.

## Commands

```sh
app-icon-kit                       # generate (same as: app-icon-kit generate)
app-icon-kit --dry-run             # list what would be written
app-icon-kit --config other.json   # use another config file
app-icon-kit check                 # check the icons and the files that point at them
app-icon-kit check dist            # check a built site instead of the web out folder
```

`generate` draws every file in memory first and writes nothing if one fails. It only writes the files in the tables above and never deletes anything, so other files in the output folders stay as they are. Running it twice gives the same bytes.

`check` prints `error: …` and `warning: …` lines, or `ok`, and exits with 1 if there is any error. It checks:

- that every generated file exists, has its size and, where it must be, has no transparent pixel;
- web: the manifest linked from `index.html` (or `manifest.webmanifest`, `site.webmanifest`, `manifest.json`): every local `src` exists and has the size its `sizes` says, there is a 192 and a 512 icon with no `purpose` or with `any`, and a `maskable` one. `/x` paths are read from the site folder and `x` from the manifest's folder, like a browser does; remote ones are only listed. The `<link rel="icon">` files exist, the apple-touch icon is an opaque 180 PNG, and there is a favicon;
- extension: every icon in `icons` and `action.default_icon` of `manifest.json` exists and has the size of its key;
- tauri: every path in `bundle.icon` of `tauri.conf.json` exists and can be read;
- android: every `@mipmap`, `@drawable` and `@color` the adaptive icon XML cites exists, and no launcher icon is left in another format (such as the `.webp` files of Android Studio's template), which Gradle refuses as duplicate resources. `generate` warns about those too, but does not delete them.

A missing manifest, `manifest.json` or `tauri.conf.json` is a warning, not an error.

## What it does not do

- Edit your manifests, HTML or `tauri.conf.json`.
- iOS app icons, splash screens and Open Graph images.
- Raster sources: the source must be an SVG.

## License

MIT
