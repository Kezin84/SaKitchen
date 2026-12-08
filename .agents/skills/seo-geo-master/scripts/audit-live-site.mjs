#!/usr/bin/env node
/**
 * Live Production SEO, GEO & AEO Site Auditor
 *
 * Usage:
 *   node .agents/skills/seo-geo-master/scripts/audit-live-site.mjs https://example.com
 *   node .agents/skills/seo-geo-master/scripts/audit-live-site.mjs https://example.com --extra /pricing,/about,/contact
 *
 * Runs end-to-end live HTTP checks against a deployed website (with Googlebot & OAI-SearchBot UAs):
 *   1. HTTP -> HTTPS & www -> root 301 redirects
 *   2. GET & HEAD security headers (HSTS, X-Content-Type-Options, CSP)
 *   3. robots.txt AI search bot rules & staging domain leak detection
 *   4. /llms.txt & /llms-full.txt Markdown availability across Accept headers
 *   5. Sitemap Index & child sitemaps health + hreflang/image counts
 *   6. Soft 404 checks (top-level, missing static file, blog slug, blog category) & /admin, /login noindex
 *   7. Per-page On-page, SSR HTML, JSON-LD cleanliness (0 &amp;), FAQ-SSR parity, AEO & Favicon checks
 */

const rawArg = process.argv[2]
if (!rawArg || !/^https?:\/\//i.test(rawArg)) {
  console.error(
    'Usage: node audit-live-site.mjs <https://domain> [--extra /path1,/path2]',
  )
  process.exit(2)
}

const extraIdx = process.argv.indexOf('--extra')
const extraPaths =
  extraIdx >= 0 && process.argv[extraIdx + 1]
    ? process.argv[extraIdx + 1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []

const baseUrl = new URL(rawArg)
const origin = baseUrl.origin.replace(/\/+$/, '')
const hostname = baseUrl.hostname
const isStagingOrigin = /\.(?:workers\.dev|pages\.dev|vercel\.app|netlify\.app)$/i.test(hostname)

const STAGING_LEAK_RE = /https?:\/\/[a-z0-9-]+\.(?:workers\.dev|pages\.dev|vercel\.app|netlify\.app)\b/i
const FREE_IMG_HOST_RE = /https?:\/\/(?:i\.ibb\.co|ibb\.co|i\.imgur\.com|postimg\.cc|tinypic\.com)\b/i

const results = []
function record(level, category, label, detail = '') {
  results.push({ level, category, label, detail })
  const tag = level === 'PASS' ? '[PASS]' : level === 'WARN' ? '[WARN]' : '[FAIL]'
  console.log(`${tag} [${category}] ${label}${detail ? ` — ${detail}` : ''}`)
}

function decodeEntities(raw = '') {
  return String(raw || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
}

function stripTags(html = '') {
  return decodeEntities(
    String(html || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
}

async function safeFetch(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      redirect: 'manual',
      signal: controller.signal,
      ...options,
    })
  } catch (err) {
    return { error: err?.message || String(err) }
  } finally {
    clearTimeout(timer)
  }
}

console.log(`\n=== LIVE SEO / GEO / AEO AUDIT: ${origin} ===\n`)

// 1. Redirects (HTTP -> HTTPS & www -> root)
if (!isStagingOrigin && hostname !== 'localhost') {
  const httpRes = await safeFetch(`http://${hostname}/`)
  if (httpRes.error) {
    record('WARN', 'TECH', 'HTTP -> HTTPS redirect', `Request error: ${httpRes.error}`)
  } else if (httpRes.status === 301 && String(httpRes.headers.get('location') || '').startsWith(`https://${hostname}`)) {
    record('PASS', 'TECH', 'HTTP -> HTTPS 301 redirect', httpRes.headers.get('location'))
  } else {
    record('FAIL', 'TECH', 'HTTP -> HTTPS 301 redirect', `Expected 301 to https://${hostname}, got ${httpRes.status} (${httpRes.headers.get('location') || 'no Location'})`)
  }

  const rootHost = hostname.replace(/^www\./i, '')
  const wwwRes = await safeFetch(`https://www.${rootHost}/`)
  if (wwwRes.error) {
    record('WARN', 'TECH', 'www -> root redirect', `Could not reach www.${rootHost} (${wwwRes.error})`)
  } else if (wwwRes.status === 301 && String(wwwRes.headers.get('location') || '').startsWith(`https://${rootHost}`)) {
    record('PASS', 'TECH', 'www -> root 301 redirect', wwwRes.headers.get('location'))
  } else {
    record('WARN', 'TECH', 'www -> root 301 redirect', `Got ${wwwRes.status} (${wwwRes.headers.get('location') || 'no Location'})`)
  }
}

// 2. HEAD / Security Headers
const headRes = await safeFetch(`${origin}/`, { method: 'HEAD', headers: { 'User-Agent': 'Googlebot/2.1' } })
if (headRes.error) {
  record('FAIL', 'TECH', 'HEAD / request', headRes.error)
} else {
  const hsts = Boolean(headRes.headers.get('strict-transport-security'))
  const xcto = Boolean(headRes.headers.get('x-content-type-options'))
  if (headRes.status === 200 && hsts && xcto) {
    record('PASS', 'TECH', 'HEAD / status & security headers', '200 OK + HSTS + X-Content-Type-Options')
  } else {
    record('WARN', 'TECH', 'HEAD / status & security headers', `status=${headRes.status}, HSTS=${hsts}, XCTO=${xcto}`)
  }
}

// 3. robots.txt Audit
const robotsDisallowedPaths = []
const robotsRes = await safeFetch(`${origin}/robots.txt`, { headers: { 'User-Agent': 'Googlebot/2.1' } })
if (robotsRes.error || robotsRes.status !== 200) {
  record('FAIL', 'TECH', '/robots.txt availability', robotsRes.error || `HTTP ${robotsRes.status}`)
} else {
  const robotsTxt = await robotsRes.text()
  const hasSitemap = /^Sitemap:\s*https?:\/\//im.test(robotsTxt)
  const sitemapMatch = robotsTxt.match(/^Sitemap:\s*(\S+)/im)
  const sitemapUrl = sitemapMatch ? sitemapMatch[1] : ''
  if (!hasSitemap) {
    record('FAIL', 'TECH', '/robots.txt Sitemap directive', 'Missing Sitemap: declaration')
  } else if (!isStagingOrigin && STAGING_LEAK_RE.test(sitemapUrl)) {
    record('FAIL', 'TECH', '/robots.txt Sitemap staging leak', `Points to staging host: ${sitemapUrl}`)
  } else {
    record('PASS', 'TECH', '/robots.txt Sitemap directive', sitemapUrl)
  }

  // Parse blocks per User-agent
  const blocks = []
  let current = null
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) {
      current = null
      continue
    }
    const [rawKey, ...rest] = line.split(':')
    const key = rawKey.trim().toLowerCase()
    const val = rest.join(':').trim()
    if (key === 'user-agent') {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] }
        blocks.push(current)
      }
      current.agents.push(val.toLowerCase())
    } else if (current && (key === 'allow' || key === 'disallow')) {
      current.rules.push({ key, val })
      if (key === 'disallow' && val) robotsDisallowedPaths.push(val)
    }
  }

  const keyAiBots = ['oai-searchbot', 'chatgpt-user', 'perplexitybot', 'claudebot', 'google-extended']
  const missingAiBots = []
  const leakyAiBots = []
  for (const bot of keyAiBots) {
    const block = blocks.find((b) => b.agents.includes(bot))
    if (!block) {
      missingAiBots.push(bot)
    } else {
      const hasAdminDisallow = block.rules.some((r) => r.key === 'disallow' && r.val.startsWith('/admin'))
      if (!hasAdminDisallow) leakyAiBots.push(bot)
    }
  }
  if (missingAiBots.length) {
    record('WARN', 'GEO', 'robots.txt AI Search bots', `Not explicitly listed: ${missingAiBots.join(', ')}`)
  } else if (leakyAiBots.length) {
    record('WARN', 'GEO', 'robots.txt AI bot Disallow parity', `Custom AI blocks miss Disallow /admin (RFC 9309 ignores User-agent:*): ${leakyAiBots.join(', ')}`)
  } else {
    record('PASS', 'GEO', 'robots.txt AI Search bots', 'All major AI bots explicitly allowed with Disallow parity')
  }
}

// 4. GEO /llms.txt & /llms-full.txt Audit (test BOTH text/markdown and text/html Accept headers)
for (const llmsPath of ['/llms.txt', '/llms-full.txt']) {
  const mdRes = await safeFetch(`${origin}${llmsPath}`, {
    headers: { 'User-Agent': 'OAI-SearchBot/1.0', Accept: 'text/markdown,*/*;q=0.8' },
  })
  const htmlAcceptRes = await safeFetch(`${origin}${llmsPath}`, {
    headers: { 'User-Agent': 'OAI-SearchBot/1.0', Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
  })

  if (mdRes.error || mdRes.status !== 200) {
    record('FAIL', 'GEO', `${llmsPath} availability`, mdRes.error || `HTTP ${mdRes.status}`)
    continue
  }
  const ctMd = String(mdRes.headers.get('content-type') || '').toLowerCase()
  const ctHtml = htmlAcceptRes.error ? '' : String(htmlAcceptRes.headers.get('content-type') || '').toLowerCase()
  const bodyMd = await mdRes.text()
  const bodyHtml = htmlAcceptRes.error ? '' : await htmlAcceptRes.text()

  const looksLikeHtml = ctMd.includes('text/html') || /^\s*<!doctype\s+html/i.test(bodyMd) || ctHtml.includes('text/html') || /^\s*<!doctype\s+html/i.test(bodyHtml)
  if (looksLikeHtml) {
    record('FAIL', 'GEO', `${llmsPath} SPA fallback trap`, `Returned HTML instead of Markdown (ctMd=${ctMd}, ctHtml=${ctHtml})`)
  } else if (!isStagingOrigin && STAGING_LEAK_RE.test(bodyMd)) {
    record('FAIL', 'GEO', `${llmsPath} staging URL leak`, 'Contains workers.dev / pages.dev / vercel.app links')
  } else if (!ctMd.includes('text/markdown')) {
    record('WARN', 'GEO', `${llmsPath} Content-Type`, `Got "${ctMd}" (${bodyMd.length} bytes) — may be serving static text/plain instead of dynamic text/markdown`)
  } else {
    record('PASS', 'GEO', `${llmsPath} dynamic Markdown`, `200 ${ctMd} (${bodyMd.length} bytes)`)
  }
}

// 5. Sitemap Index & Discovery
const discoveredPageUrls = new Set([`${origin}/`])
let sampleBlogUrl = ''
const smIndexRes = await safeFetch(`${origin}/sitemap_index.xml`, { headers: { 'User-Agent': 'Googlebot/2.1' } })
if (smIndexRes.error || smIndexRes.status !== 200) {
  record('FAIL', 'SEO', '/sitemap_index.xml', smIndexRes.error || `HTTP ${smIndexRes.status}`)
} else {
  const smXml = await smIndexRes.text()
  const childMaps = [...smXml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1].trim())
  if (!isStagingOrigin && STAGING_LEAK_RE.test(smXml)) {
    record('FAIL', 'SEO', '/sitemap_index.xml staging leak', 'Contains staging host URLs')
  } else {
    record('PASS', 'SEO', '/sitemap_index.xml', `${childMaps.length} child sitemaps`)
  }

  for (const childUrl of childMaps) {
    const cr = await safeFetch(childUrl, { headers: { 'User-Agent': 'Googlebot/2.1' } })
    if (cr.error || cr.status !== 200) {
      record('FAIL', 'SEO', `Child sitemap ${childUrl}`, cr.error || `HTTP ${cr.status}`)
      continue
    }
    const cXml = await cr.text()
    const locs = [...cXml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1].trim())
    const imgs = (cXml.match(/<image:loc>/gi) || []).length
    const hrefs = (cXml.match(/hreflang=/gi) || []).length
    const shortName = new URL(childUrl).pathname
    if (!isStagingOrigin && STAGING_LEAK_RE.test(cXml)) {
      record('FAIL', 'SEO', `Sitemap ${shortName} staging leak`, 'Contains staging URLs')
    } else {
      record('PASS', 'SEO', `Sitemap ${shortName}`, `${locs.length} URLs, ${imgs} images, ${hrefs} hreflangs`)
    }
    if (shortName.includes('page-sitemap')) {
      for (const l of locs.slice(0, 8)) discoveredPageUrls.add(l)
    }
    if (shortName.includes('post-sitemap') && locs.length > 0 && !sampleBlogUrl) {
      sampleBlogUrl = locs[0]
    }
  }
}

// 6. Soft 404 & Private Route Protection
const notFoundChecks = [
  { path: '/__seo-audit-nonexistent-404__', expectPlain: false, label: 'Top-level unknown HTML route (Soft 404 check)' },
  { path: '/__seo-audit-missing__.json', expectPlain: true, label: 'Missing static .json file (no SPA fallback)' },
  { path: '/blog/__seo-audit-nonexistent-404__', expectPlain: false, label: 'Unknown /blog/:slug (Soft 404 check)' },
  { path: '/blog/danh-muc/__seo-audit-nonexistent-cat__', expectPlain: false, label: 'Unknown /blog/danh-muc/:slug (Soft 404 check)' },
]
for (const nf of notFoundChecks) {
  const r = await safeFetch(`${origin}${nf.path}`, {
    headers: { 'User-Agent': 'Googlebot/2.1', Accept: 'text/html,*/*;q=0.8' },
  })
  if (r.error) {
    record('WARN', 'TECH', nf.label, r.error)
    continue
  }
  const ct = String(r.headers.get('content-type') || '').toLowerCase()
  if (nf.expectPlain) {
    if (r.status === 404 && !ct.includes('text/html')) {
      record('PASS', 'TECH', nf.label, `404 ${ct}`)
    } else {
      record('FAIL', 'TECH', nf.label, `Expected 404 non-HTML, got ${r.status} ${ct}`)
    }
  } else if (r.status === 404) {
    const body = await r.text()
    const hasNoindex =
      String(r.headers.get('x-robots-tag') || '').toLowerCase().includes('noindex') ||
      /<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(body)
    if (hasNoindex) record('PASS', 'TECH', nf.label, '404 + noindex')
    else record('WARN', 'TECH', nf.label, '404 returned, but missing noindex meta/header')
  } else {
    record('FAIL', 'TECH', nf.label, `Soft 404! Returned HTTP ${r.status} instead of 404`)
  }
}

for (const priv of ['/admin', '/login']) {
  const r = await safeFetch(`${origin}${priv}`, {
    headers: { 'User-Agent': 'Googlebot/2.1', Accept: 'text/html,*/*;q=0.8' },
  })
  if (r.error) {
    record('WARN', 'TECH', `Private route ${priv}`, r.error)
    continue
  }
  const xRob = String(r.headers.get('x-robots-tag') || '').toLowerCase()
  const body = await r.text()
  const metaRob = (body.match(/<meta[^>]+name="robots"[^>]+content="([^"]*)"/i)?.[1] || '').toLowerCase()
  if (xRob.includes('noindex') && metaRob.includes('noindex')) {
    record('PASS', 'TECH', `Private route ${priv} noindex`, 'Both X-Robots-Tag and meta robots set to noindex')
  } else if (xRob.includes('noindex') || metaRob.includes('noindex')) {
    record('WARN', 'TECH', `Private route ${priv} noindex`, `Partial protection: X-Robots-Tag="${xRob || 'none'}", meta="${metaRob || 'none'}"`)
  } else {
    record('FAIL', 'TECH', `Private route ${priv} noindex`, `Indexable! X-Robots-Tag="${xRob || 'none'}", meta="${metaRob || 'none'}"`)
  }
}

// 7. Per-Page On-page, SSR, JSON-LD & AEO Audit
for (const ep of extraPaths) {
  discoveredPageUrls.add(`${origin}${ep.startsWith('/') ? ep : `/${ep}`}`)
}
if (sampleBlogUrl) discoveredPageUrls.add(sampleBlogUrl)

const pagesToCheck = [...discoveredPageUrls].slice(0, 12)
console.log(`\n--- Checking ${pagesToCheck.length} Live Pages (On-page, SSR, JSON-LD, AEO) ---`)

for (const pageUrl of pagesToCheck) {
  const pathLabel = new URL(pageUrl).pathname
  const r = await safeFetch(pageUrl, {
    headers: { 'User-Agent': 'OAI-SearchBot/1.0', Accept: 'text/html,*/*;q=0.8' },
  })
  if (r.error || r.status !== 200) {
    record('FAIL', 'PAGE', `${pathLabel} status`, r.error || `HTTP ${r.status}`)
    continue
  }
  const html = await r.text()
  const pageIssues = []
  const pageWarns = []

  // Title & Description
  const titleRaw = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || ''
  const title = decodeEntities(titleRaw)
  const descRaw = html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1] || ''
  const desc = decodeEntities(descRaw)
  const canonical = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i)?.[1] || ''
  const ogSiteName = html.match(/<meta[^>]+property="og:site_name"[^>]+content="([^"]*)"/i)?.[1] || ''
  const llmsLink = html.match(/<link[^>]+rel="alternate"[^>]+href="([^"]*llms\.txt[^"]*)"/i)?.[1] || ''
  const iconHref = html.match(/<link[^>]+rel="icon"[^>]+href="([^"]*)"/i)?.[1] || ''

  if (!title) pageIssues.push('missing <title>')
  else if (title.length > 60) pageWarns.push(`title=${title.length}ch (>60)`)
  if (/\bPHILLIPINES\b/i.test(title)) pageIssues.push('typo "PHILLIPINES" in title')

  const htmlLang = html.match(/<html[^>]+lang="([^"]*)"/i)?.[1]?.toLowerCase() || 'vi'
  const isCjk = /^(zh|ja|ko)\b/.test(htmlLang)
  const descMin = isCjk ? 50 : 110
  const descMax = isCjk ? 110 : 165

  if (!desc) pageIssues.push('missing meta description')
  else if (desc.length < descMin || desc.length > descMax) pageWarns.push(`desc=${desc.length}ch (target ${descMin}-${descMax})`)

  if (!canonical) pageIssues.push('missing canonical')
  else if (!isStagingOrigin && STAGING_LEAK_RE.test(canonical)) pageIssues.push(`staging canonical: ${canonical}`)

  if (pathLabel === '/') {
    if (!ogSiteName) pageWarns.push('missing og:site_name')
    if (!llmsLink) pageWarns.push('missing <link rel="alternate" href=".../llms.txt">')
    else if (!/^https?:\/\//i.test(llmsLink)) pageWarns.push(`relative llms.txt link (${llmsLink})`)
    if (FREE_IMG_HOST_RE.test(iconHref)) pageWarns.push(`favicon hosted on free image host (${iconHref})`)
    if (/<link[^>]+(?:font-awesome|remixicon)[^>]+rel="stylesheet"[^>]*>/i.test(html) && !/media="print"/i.test(html)) {
      pageWarns.push('render-blocking external icon CSS')
    }
  }

  // SSR content inside <div id="app">
  const bodyHtml = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || ''
  const visibleBodyText = stripTags(bodyHtml)
  const h1Count = (bodyHtml.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) || []).length
  if (visibleBodyText.length < 120) pageIssues.push(`thin/empty SSR body (${visibleBodyText.length} chars)`)
  if (h1Count !== 1) pageWarns.push(`SSR H1 count=${h1Count} (expected 1)`)

  // JSON-LD parsing & hygiene
  const ldBlocks = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
  if (ldBlocks.length === 0) {
    pageIssues.push('missing JSON-LD')
  } else {
    for (const b of ldBlocks) {
      const rawLd = b[1].trim()
      if (rawLd.includes('&amp;')) {
        pageIssues.push('JSON-LD contains HTML-escaped "&amp;" (HTMLRewriter missing { html: true })')
      }
      try {
        const obj = JSON.parse(rawLd)
        const nodes = Array.isArray(obj['@graph']) ? obj['@graph'] : [obj]
        for (const node of nodes) {
          // Check SearchAction vs robots.txt Disallow conflict
          if (node['@type'] === 'WebSite' && node.potentialAction?.['@type'] === 'SearchAction') {
            const tmpl = String(node.potentialAction?.target?.urlTemplate || node.potentialAction?.target || '')
            const tmplPath = tmpl.replace(/^https?:\/\/[^/]+/i, '')
            const blocked = robotsDisallowedPaths.some((d) => d.includes('?') && tmplPath.startsWith(d.replace(/\*.*$/, '')))
            if (blocked) pageWarns.push(`SearchAction (${tmplPath}) conflicts with robots.txt Disallow`)
          }
          // Check FAQPage SSR-Schema parity
          if (node['@type'] === 'FAQPage' && Array.isArray(node.mainEntity) && node.mainEntity.length > 0) {
            const firstQ = String(node.mainEntity[0]?.name || '').trim()
            const probe = firstQ.slice(0, Math.min(28, firstQ.length))
            if (probe && !visibleBodyText.toLowerCase().includes(probe.toLowerCase())) {
              pageIssues.push(`FAQPage Schema question not visible in SSR HTML ("${probe}...")`)
            }
          }
          // Check sameAs for obvious demo/staging URLs
          if (Array.isArray(node.sameAs)) {
            const badSameAs = node.sameAs.filter((u) => /demo\.|localhost|workers\.dev|pages\.dev/i.test(String(u)))
            if (badSameAs.length) pageIssues.push(`Suspicious sameAs URL(s): ${badSameAs.join(', ')}`)
          }
          // Check BlogPosting AEO signals
          if (node['@type'] === 'BlogPosting') {
            if (!node.speakable) pageWarns.push('BlogPosting missing SpeakableSpecification')
            if (!html.includes('article:published_time')) pageWarns.push('missing article:published_time meta')
          }
        }
      } catch (e) {
        pageIssues.push(`invalid JSON-LD (${e.message})`)
      }
    }
  }

  const uniqIssues = [...new Set(pageIssues)]
  const uniqWarns = [...new Set(pageWarns)]
  if (uniqIssues.length) {
    record('FAIL', 'PAGE', pathLabel, [...uniqIssues, ...uniqWarns].join(' | '))
  } else if (uniqWarns.length) {
    record('WARN', 'PAGE', pathLabel, uniqWarns.join(' | '))
  } else {
    record('PASS', 'PAGE', pathLabel, `Title=${title.length}ch, Desc=${desc.length}ch, SSR=${visibleBodyText.length}ch, JSON-LD clean`)
  }
}

const passCount = results.filter((r) => r.level === 'PASS').length
const warnCount = results.filter((r) => r.level === 'WARN').length
const failCount = results.filter((r) => r.level === 'FAIL').length

console.log(`\n=== SUMMARY: ${passCount} PASS | ${warnCount} WARN | ${failCount} FAIL ===`)
process.exit(failCount > 0 ? 1 : 0)
