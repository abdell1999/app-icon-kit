# Changelog

## 0.1.2

- `check`: extension icons written as `/icons/icon-16.png` in `manifest.json` are read from the extension folder.

## 0.1.1

- Extension: `name`, `sizes` and `store` choose the file names, the sizes and where the Chrome Web Store icon goes (`false` leaves it out).
- `variants.small` is now also used by Tauri, Electron and Linux, and for `favicon.svg`. If your config has it, those icons change the next time you generate them.
- `smallUpTo`: the largest size drawn from `variants.small` (48 by default).

## 0.1.0

- First release.
