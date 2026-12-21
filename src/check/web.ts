import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { checkImage, error, show, warning, type Problem } from './files'

interface Link {
  rel: string[]
  href: string
}

function links(html: string): Link[] {
  return [...html.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => {
    const attr = (n: string) => new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
    const get = (n: string) => { const m = attr(n); return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '' }
    return { rel: get('rel').toLowerCase().split(/\s+/).filter(Boolean), href: get('href') }
  })
}

const isRemote = (href: string) => /^(https?:)?\/\//i.test(href) || href.startsWith('data:')

/** Where a URL in a page or manifest points on disk: `/x` from the site root, `x` from the file that cites it. */
function onDisk(href: string, siteRoot: string, from: string): string {
  const clean = href.split(/[?#]/)[0]!
  return clean.startsWith('/') ? join(siteRoot, clean) : resolve(from, clean)
}

/**
 * Checks a built site (or the web target's out folder): the manifest icons and the favicon and
 * apple-touch links of index.html.
 */
export function checkWeb(dir: string, root: string): Problem[] {
  const problems: Problem[] = []
  const indexPath = join(dir, 'index.html')
  const pageLinks = existsSync(indexPath) ? links(readFileSync(indexPath, 'utf8')) : []

  // Manifest.
  const manifestLink = pageLinks.find((l) => l.rel.includes('manifest'))
  let manifestPath: string | undefined
  if (manifestLink && !isRemote(manifestLink.href)) manifestPath = onDisk(manifestLink.href, dir, dir)
  else manifestPath = ['manifest.webmanifest', 'site.webmanifest', 'manifest.json'].map((n) => join(dir, n)).find(existsSync)
  if (!manifestPath) problems.push(warning(`no manifest found in ${show(dir, root)}: pass the built folder`))
  else if (!existsSync(manifestPath)) problems.push(error(`${show(manifestPath, root)}: missing (linked from index.html)`))
  else {
    let manifest: { icons?: { src?: string; sizes?: string; purpose?: string }[] }
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    } catch (e) {
      return [...problems, error(`${show(manifestPath, root)}: not valid JSON (${(e as Error).message})`)]
    }
    const where = show(manifestPath, root)
    const icons = Array.isArray(manifest.icons) ? manifest.icons : []
    for (const icon of icons) {
      if (typeof icon.src !== 'string') {
        problems.push(error(`${where}: an icon has no src`))
        continue
      }
      if (isRemote(icon.src)) {
        problems.push(warning(`${where}: ${icon.src} is remote, not checked`))
        continue
      }
      const path = onDisk(icon.src, dir, dirname(manifestPath))
      const declared = (icon.sizes ?? '').split(/\s+/).map((s) => /^(\d+)x(\d+)$/i.exec(s)).filter((m) => m && m[1] === m[2]).map((m) => Number(m![1]))
      const context = icon.sizes ? `manifest says ${icon.sizes}` : undefined
      problems.push(...checkImage(path, root, { ...(declared.length && /\.(png|ico)$/i.test(path) ? { sizes: declared } : {}), ...(context ? { context } : {}) }))
    }
    const has = (size: number, purpose: string) => icons.some((i) => {
      const purposes = (i.purpose ?? 'any').split(/\s+/)
      const sizes = (i.sizes ?? '').split(/\s+/)
      return purposes.includes(purpose) && (size === 0 || sizes.includes(`${size}x${size}`))
    })
    if (!has(192, 'any')) problems.push(error(`${where}: needs a 192x192 icon without purpose (or with "any")`))
    if (!has(512, 'any')) problems.push(error(`${where}: needs a 512x512 icon without purpose (or with "any")`))
    if (!has(0, 'maskable')) problems.push(error(`${where}: needs an icon with purpose "maskable"`))
  }

  // Favicon and apple-touch icon.
  const icons = pageLinks.filter((l) => l.rel.includes('icon') && !isRemote(l.href))
  for (const l of icons) problems.push(...checkImage(onDisk(l.href, dir, dir), root, { context: 'linked from index.html' }))
  if (icons.length === 0 && !existsSync(join(dir, 'favicon.ico'))) {
    problems.push(error(`no favicon in ${show(dir, root)}: no <link rel="icon"> in index.html and no favicon.ico`))
  }
  for (const l of pageLinks.filter((l) => l.rel.includes('apple-touch-icon') && !isRemote(l.href))) {
    problems.push(...checkImage(onDisk(l.href, dir, dir), root, { sizes: [180], opaque: true, context: 'apple-touch-icon' }))
  }
  return problems
}
