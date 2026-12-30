# Changelog

## 0.1.4

- Tauri and Electron: the 32 px image goes first in `icon.ico`. Older Tauri versions (seen in `tauri-codegen` 2.6.2 and earlier) use the first image for the window and the tray, so they showed the 16 px one enlarged. Run `app-icon-kit` again to update the file.

## 0.1.3

- Smaller PNG, ICO and ICNS files, with exactly the same pixels.
- Extension: when `manifest` points to a build output such as `.output/chrome-mv3/manifest.json`, the printed `icons` paths start from `public/`.

## 0.1.2

- `check`: extension icons written as `/icons/icon-16.png` in `manifest.json` are read from the extension folder.

## 0.1.1

- Extension: `name`, `sizes` and `store` choose the file names, the sizes and where the Chrome Web Store icon goes (`false` leaves it out).
- `variants.small` is now also used by Tauri, Electron and Linux, and for `favicon.svg`. If your config has it, those icons change the next time you generate them.
- `smallUpTo`: the largest size drawn from `variants.small` (48 by default).

## 0.1.0

- First release.
