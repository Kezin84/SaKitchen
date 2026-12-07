import { onRequest as handleTelegramOrder } from '../functions/api/telegram-order.js'
import {
  handleTelegramCustomerWebhook,
  handleTelegramCustomerNotify,
} from '../functions/api/telegram-customer.js'
import { onRequest as handleCloudinarySign } from '../functions/api/cloudinary-sign.js'
import {
  resolveBrandAssets,
  buildSeoJsonLdGraph,
  toFaviconAssetUrl,
  toMobileIconAssetUrl,
  toShareImageAssetUrl,
} from '../src/utils/brandAssets.js'
import {
  normalizeBlogPost,
  normalizeBlogCategory,
  compareBlogPosts,
  isPostPubliclyVisible,
  renderBlogArticleHtml,
  escapeHtml,
  buildAutoExcerpt,
  buildBlogJsonLd,
  buildBlogListJsonLd,
} from '../src/utils/blogSeo.js'
import { stripFeedCaptionToPlainText } from '../src/utils/feedCaption.js'
import {
  CATALOG_LANGS,
  ACCEPTED_CATEGORY_PREFIXES,
  isProductPubliclyVisible,
  normalizeDisplayConfigLite,
  buildCatalogCategoryTreesByLang,
  buildCategoryPathBySlugs,
  buildCategoryAlternatesFromTrees,
  buildHomeAlternates,
  buildProductPath,
  buildProductUrl,
  buildProductAlternates,
  findCatalogCategoryByUrlParams,
  findCatalogProductByUrlParams,
  buildStorefrontHomeSeo,
  buildCategorySeoData,
  buildProductSeoData,
  buildNoscriptStorefrontHomeHtml,
  buildNoscriptCategoryHtml,
  buildNoscriptProductHtml,
} from '../src/utils/catalogSeo.js'

const FIREBASE_RTDB_BASE =
  'https://sakitchen-default-rtdb.asia-southeast1.firebasedatabase.app'
const BRAND_CACHE_TTL_MS = 60 * 1000
const BLOG_CACHE_TTL_MS = 60 * 1000
const CATALOG_CACHE_TTL_MS = 60 * 1000

let cachedBrand = null
let cachedBrandAt = 0
let cachedBlog = null
let cachedBlogAt = 0
let cachedCatalog = null
let cachedCatalogAt = 0

function pickFirstRow(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return null
  if (Array.isArray(rawObj)) {
    return rawObj.find((x) => x && typeof x === 'object') || null
  }
  const values = Object.values(rawObj)
  return values.find((x) => x && typeof x === 'object') || null
}

function rawObjectToList(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return []
  const values = Array.isArray(rawObj) ? rawObj : Object.values(rawObj)
  return values.filter((x) => x && typeof x === 'object')
}

async function fetchJsonWithTimeout(url, timeoutMs = 2200) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function getLiveBrandConfig(env, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && cachedBrand && now - cachedBrandAt < BRAND_CACHE_TTL_MS) {
    return cachedBrand
  }

  const dbBase = String(env?.FIREBASE_DATABASE_URL || FIREBASE_RTDB_BASE).replace(/\/+$/, '')
  const [logoRaw, displayRaw] = await Promise.all([
    fetchJsonWithTimeout(`${dbBase}/logo.json`),
    fetchJsonWithTimeout(`${dbBase}/display_config.json`),
  ])

  const logoRow = pickFirstRow(logoRaw)
  const brand = resolveBrandAssets(logoRow, 'SA KITCHEN')

  let themeColor = '#059669'
  const displayRow =
    (displayRaw && typeof displayRaw === 'object' && displayRaw.main) || pickFirstRow(displayRaw)
  const rawPrimary = String(displayRow?.themeConfig?.primaryColor || '').trim()
  if (/^#[0-9a-fA-F]{6}$/.test(rawPrimary)) {
    themeColor = rawPrimary.toLowerCase()
  }

  const version = String(
    brand.updatedAt ||
      (brand.faviconUrl + brand.mobileIconUrl + brand.shareImageUrl + brand.seoTitle).length ||
      1,
  )

  const resolved = {
    ...brand,
    themeColor,
    version,
  }

  if (logoRow) {
    cachedBrand = resolved
    cachedBrandAt = now
  }

  return resolved
}

async function getLiveBlogData(env, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && cachedBlog && now - cachedBlogAt < BLOG_CACHE_TTL_MS) {
    return cachedBlog
  }

  const dbBase = String(env?.FIREBASE_DATABASE_URL || FIREBASE_RTDB_BASE).replace(/\/+$/, '')
  const [postsRaw, catsRaw] = await Promise.all([
    fetchJsonWithTimeout(`${dbBase}/blog_posts.json`, 2500),
    fetchJsonWithTimeout(`${dbBase}/blog_categories.json`, 2500),
  ])

  const posts = rawObjectToList(postsRaw)
    .map((row) => normalizeBlogPost(row))
    .filter((p) => isPostPubliclyVisible(p))
    .sort(compareBlogPosts)

  const categories = rawObjectToList(catsRaw)
    .map((row) => normalizeBlogCategory(row))
    .filter((c) => c.Name && c.Slug)
    .sort((a, b) => a.Order - b.Order || a.Name.localeCompare(b.Name))

  const resolved = { posts, categories }
  if (postsRaw !== null || catsRaw !== null) {
    cachedBlog = resolved
    cachedBlogAt = now
  }
  return resolved
}

async function getLiveCatalogData(env, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && cachedCatalog && now - cachedCatalogAt < CATALOG_CACHE_TTL_MS) {
    return cachedCatalog
  }

  const dbBase = String(env?.FIREBASE_DATABASE_URL || FIREBASE_RTDB_BASE).replace(/\/+$/, '')
  const [hangHoaRaw, displayRaw] = await Promise.all([
    fetchJsonWithTimeout(`${dbBase}/hang_hoa.json`, 3500),
    fetchJsonWithTimeout(`${dbBase}/display_config.json`, 2500),
  ])

  if (hangHoaRaw === null && cachedCatalog) {
    return cachedCatalog
  }

  const seenCodes = new Set()
  const items = rawObjectToList(hangHoaRaw).filter((row) => {
    if (!isProductPubliclyVisible(row)) return false
    const code = String(row.Ma_hang || '').trim()
    if (code) {
      if (seenCodes.has(code)) return false
      seenCodes.add(code)
    }
    return true
  })

  const displayConfig = normalizeDisplayConfigLite(displayRaw)
  const resolved = {
    items,
    displayConfig,
    loaded: hangHoaRaw !== null,
  }

  if (hangHoaRaw !== null) {
    cachedCatalog = resolved
    cachedCatalogAt = now
  }
  return resolved
}

function decodePathSafe(pathStr = '') {
  return String(pathStr || '')
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg)
      } catch {
        return seg
      }
    })
    .join('/')
}

async function proxyRemoteBrandImage(targetUrl, fallbackContentType, request, env) {
  const cleanTarget = String(targetUrl || '').trim()
  if (cleanTarget && /^https?:\/\//i.test(cleanTarget)) {
    try {
      const upstream = await fetch(cleanTarget, {
        cf: { cacheTtl: 300, cacheEverything: true },
      })
      if (upstream.ok) {
        const headers = new Headers()
        headers.set('Content-Type', upstream.headers.get('Content-Type') || fallbackContentType)
        headers.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600')
        headers.set('Access-Control-Allow-Origin', '*')
        return new Response(upstream.body, { status: 200, headers })
      }
    } catch {
      // Fall back to static asset below
    }
  } else if (cleanTarget.startsWith('/') && env?.ASSETS) {
    try {
      const url = new URL(request.url)
      const localAsset = await env.ASSETS.fetch(new Request(new URL(cleanTarget, url.origin), request))
      if (
        localAsset.ok &&
        !String(localAsset.headers.get('Content-Type') || '').includes('text/html')
      ) {
        return localAsset
      }
    } catch {
      // Fall back below
    }
  }

  if (env?.ASSETS) {
    const direct = await env.ASSETS.fetch(request)
    if (direct.ok && !String(direct.headers.get('Content-Type') || '').includes('text/html')) {
      return direct
    }
    const url = new URL(request.url)
    const fallbackPath =
      url.pathname === '/og-share.jpg'
        ? '/logo-sa.jpg'
        : url.pathname === '/favicon.ico' || url.pathname === '/favicon-192.png'
          ? '/icon-192.png'
          : '/apple-touch-icon.png'
    return env.ASSETS.fetch(new Request(new URL(fallbackPath, url.origin), request))
  }

  return new Response('Not Found', { status: 404 })
}

function buildDynamicManifestResponse(brand) {
  const v = encodeURIComponent(brand.version)
  const manifest = {
    name: brand.seoTitle || `${brand.name} - Ẩm Thực Việt Tại Philippines`,
    short_name: brand.shortName,
    start_url: '/vi',
    scope: '/',
    display: 'standalone',
    background_color: '#f6f8fa',
    theme_color: brand.themeColor,
    icons: [
      {
        src: `/icon-192.png?v=${v}`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: `/icon-512.png?v=${v}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  }

  return new Response(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=120, stale-while-revalidate=600',
    },
  })
}

function formatXmlDate(ts) {
  const d = ts ? new Date(ts) : new Date()
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10)
  return d.toISOString().slice(0, 10)
}

function escapeXml(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildDynamicSitemapResponse(blogData, catalogData, origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const today = formatXmlDate(Date.now())
  const homeAlternates = buildHomeAlternates(cleanOrigin)

  const urls = [
    { loc: `${cleanOrigin}/`, changefreq: 'daily', priority: '1.0', lastmod: today, alternates: homeAlternates },
    ...CATALOG_LANGS.map((lang) => ({
      loc: `${cleanOrigin}/${lang}`,
      changefreq: 'daily',
      priority: lang === 'vi' ? '1.0' : lang === 'en' ? '0.9' : '0.85',
      lastmod: today,
      alternates: homeAlternates,
    })),
    { loc: `${cleanOrigin}/welcome`, changefreq: 'weekly', priority: '0.7', lastmod: today },
    { loc: `${cleanOrigin}/bang-tin`, changefreq: 'daily', priority: '0.8', lastmod: today },
    { loc: `${cleanOrigin}/blog`, changefreq: 'daily', priority: '0.9', lastmod: today },
  ]

  // Blog posts
  for (const post of blogData?.posts || []) {
    if (String(post.Robots || '').toLowerCase().includes('noindex')) continue
    urls.push({
      loc: `${cleanOrigin}/blog/${encodeURIComponent(post.Slug)}`,
      changefreq: 'weekly',
      priority: '0.8',
      lastmod: formatXmlDate(post.Updated_at || post.Published_at || post.Created_at),
    })
  }

  // Categories & Subcategories across all 5 languages (auto-generated from live DB)
  const items = Array.isArray(catalogData?.items) ? catalogData.items : []
  const displayConfig = catalogData?.displayConfig || null
  if (items.length > 0) {
    const treesByLang = buildCatalogCategoryTreesByLang(items, displayConfig)
    const catAltsCache = new Map()
    const getCatAlts = (parentViKey, subViKey = '') => {
      const cacheKey = `${parentViKey}::${subViKey}`
      if (!catAltsCache.has(cacheKey)) {
        catAltsCache.set(
          cacheKey,
          buildCategoryAlternatesFromTrees(treesByLang, parentViKey, subViKey, cleanOrigin),
        )
      }
      return catAltsCache.get(cacheKey)
    }

    for (const lang of CATALOG_LANGS) {
      const tree = treesByLang[lang] || []
      for (const cat of tree) {
        urls.push({
          loc: `${cleanOrigin}${buildCategoryPathBySlugs(lang, cat.slug, '')}`,
          changefreq: 'daily',
          priority: lang === 'vi' ? '0.9' : '0.8',
          lastmod: today,
          alternates: getCatAlts(cat.viKey, ''),
        })
        for (const sub of cat.subCategories || []) {
          urls.push({
            loc: `${cleanOrigin}${buildCategoryPathBySlugs(lang, cat.slug, sub.slug)}`,
            changefreq: 'daily',
            priority: lang === 'vi' ? '0.85' : '0.75',
            lastmod: today,
            alternates: getCatAlts(cat.viKey, sub.viKey),
          })
        }
      }
    }

    // Products across all 5 languages (auto-generated from live DB)
    for (const item of items) {
      const alternates = buildProductAlternates(item, cleanOrigin)
      const lastmod = formatXmlDate(item.Updated_at || item.Top_at || Date.now())
      for (const lang of CATALOG_LANGS) {
        urls.push({
          loc: buildProductUrl(item, lang, cleanOrigin),
          changefreq: 'weekly',
          priority: lang === 'vi' ? '0.8' : '0.7',
          lastmod,
          alternates,
        })
      }
    }
  }

  const seenLocs = new Set()
  const uniqueUrls = []
  for (const u of urls) {
    if (!u.loc || seenLocs.has(u.loc)) continue
    seenLocs.add(u.loc)
    uniqueUrls.push(u)
  }

  const body = uniqueUrls
    .map((u) => {
      const altLines =
        Array.isArray(u.alternates) && u.alternates.length
          ? '\n' +
            u.alternates
              .map(
                (a) =>
                  `    <xhtml:link rel="alternate" hreflang="${escapeXml(a.hreflang)}" href="${escapeXml(a.href)}" />`,
              )
              .join('\n')
          : ''
      return (
        `  <url>\n` +
        `    <loc>${escapeXml(u.loc)}</loc>\n` +
        `    <lastmod>${u.lastmod}</lastmod>\n` +
        `    <changefreq>${u.changefreq}</changefreq>\n` +
        `    <priority>${u.priority}</priority>${altLines}\n` +
        `  </url>`
      )
    })
    .join('\n')

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${body}\n` +
    `</urlset>\n`

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
    },
  })
}

function buildNoscriptBlogListHtml(brand, blogData, origin) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const itemsHtml = (blogData?.posts || [])
    .slice(0, 50)
    .map((p) => {
      const href = `${cleanOrigin}/blog/${encodeURIComponent(p.Slug)}`
      const desc = p.Excerpt || p.SEO_Description || buildAutoExcerpt(p.Content_HTML, 140)
      return `<li><a href="${escapeHtml(href)}"><strong>${escapeHtml(p.Title)}</strong></a>${desc ? `<p>${escapeHtml(desc)}</p>` : ''}</li>`
    })
    .join('')

  return (
    `<noscript id="sa-ssr-blog-list">` +
    `<main>` +
    `<h1>Blog &amp; Cẩm Nang Ẩm Thực - ${escapeHtml(brand.siteName)}</h1>` +
    `<p><a href="${escapeHtml(cleanOrigin)}/vi">Xem thực đơn đặt món 24/24</a></p>` +
    `<ul>${itemsHtml}</ul>` +
    `</main>` +
    `</noscript>`
  )
}

function buildNoscriptBlogPostHtml(post, brand, origin) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const { html, tocItems } = renderBlogArticleHtml(post.Content_HTML || '', {
    maxLevel: post.TOC_Max_Level,
  })
  const tocHtml =
    post.TOC_Enabled && tocItems.length > 0
      ? `<nav aria-label="${escapeHtml(post.TOC_Title)}"><h2>${escapeHtml(post.TOC_Title)}</h2><ol>${tocItems
          .map((item) => `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.number)}. ${escapeHtml(item.text)}</a></li>`)
          .join('')}</ol></nav>`
      : ''

  return (
    `<noscript id="sa-ssr-blog-post">` +
    `<article>` +
    `<nav><a href="${escapeHtml(cleanOrigin)}/">${escapeHtml(brand.siteName)}</a> / <a href="${escapeHtml(cleanOrigin)}/blog">Blog</a></nav>` +
    `<h1>${escapeHtml(post.Title)}</h1>` +
    (post.Excerpt ? `<p>${escapeHtml(post.Excerpt)}</p>` : '') +
    (post.Featured_Image
      ? `<img src="${escapeHtml(post.Featured_Image)}" alt="${escapeHtml(post.Featured_Alt || post.Title)}" />`
      : '') +
    tocHtml +
    `<div>${html}</div>` +
    `</article>` +
    `</noscript>`
  )
}

function shouldForceBrandRefresh(url) {
  const reqV = url.searchParams.get('v')
  if (!reqV || !cachedBrand) return false
  return reqV !== cachedBrand.version
}

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers)
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
  headers.set(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
  )
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

function rewritePageHtml(response, brand, origin, seoOverride = null) {
  if (typeof HTMLRewriter === 'undefined') return withSecurityHeaders(response)
  const v = encodeURIComponent(brand.version)
  const defaultShareUrl = `${origin}/og-share.jpg?v=${v}`
  const faviconIcoHref = `/favicon.ico?v=${v}`
  const faviconPngHref = `/favicon-192.png?v=${v}`
  const appleHref = `/apple-touch-icon.png?v=${v}`
  const manifestHref = `/manifest.webmanifest?v=${v}`

  const htmlLang = seoOverride?.lang || 'vi'
  const ogLocale = seoOverride?.ogLocale || 'vi_VN'
  const seoTitle = seoOverride?.title || brand.seoTitle
  const seoDescription = seoOverride?.description || brand.seoDescription
  const seoKeywords = seoOverride?.keywords || brand.seoKeywords
  const seoRobots = seoOverride?.robots || 'index, follow'
  const canonicalUrl = seoOverride?.canonical || `${origin}/`
  const ogType = seoOverride?.ogType || 'restaurant'
  const shareUrl = seoOverride?.image || defaultShareUrl
  const jsonLdObj = seoOverride?.jsonLd || buildSeoJsonLdGraph(brand, origin)
  const jsonLdStr = JSON.stringify(jsonLdObj)
  const noscriptHtml = seoOverride?.noscriptHtml || ''
  const hreflangTagsHtml =
    Array.isArray(seoOverride?.alternates) && seoOverride.alternates.length
      ? '\n  ' +
        seoOverride.alternates
          .map(
            (a) =>
              `<link rel="alternate" hreflang="${escapeHtml(a.hreflang)}" href="${escapeHtml(a.href)}" />`,
          )
          .join('\n  ')
      : ''

  let rewriter = new HTMLRewriter()
    .on('html', {
      element(el) {
        el.setAttribute('lang', htmlLang)
      },
    })
    .on('title#page-title', {
      element(el) {
        el.setInnerContent(seoTitle)
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', seoDescription)
      },
    })
    .on('meta[name="keywords"]', {
      element(el) {
        el.setAttribute('content', seoKeywords)
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', seoRobots)
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', canonicalUrl)
        if (hreflangTagsHtml) {
          el.after(hreflangTagsHtml, { html: true })
        }
      },
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute('content', ogType)
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', canonicalUrl)
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', seoTitle)
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', seoDescription)
      },
    })
    .on('meta[property="og:site_name"]', {
      element(el) {
        el.setAttribute('content', brand.siteName)
      },
    })
    .on('meta[property="og:locale"]', {
      element(el) {
        el.setAttribute('content', ogLocale)
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', shareUrl)
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', seoTitle)
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', seoDescription)
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', shareUrl)
      },
    })
    .on('link[rel="icon"]', {
      element(el) {
        const sizes = String(el.getAttribute('sizes') || '')
        const href = String(el.getAttribute('href') || '')
        if (sizes.includes('192') || href.includes('favicon-192')) {
          el.setAttribute('href', faviconPngHref)
        } else {
          el.setAttribute('href', faviconIcoHref)
        }
      },
    })
    .on('link[rel="apple-touch-icon"]', {
      element(el) {
        el.setAttribute('href', appleHref)
      },
    })
    .on('link[rel="manifest"]', {
      element(el) {
        el.setAttribute('href', manifestHref)
      },
    })
    .on('meta[name="apple-mobile-web-app-title"]', {
      element(el) {
        el.setAttribute('content', brand.shortName)
      },
    })
    .on('meta[name="theme-color"]', {
      element(el) {
        el.setAttribute('content', brand.themeColor)
      },
    })
    .on('script#sa-seo-jsonld', {
      element(el) {
        el.setInnerContent(jsonLdStr)
      },
    })

  if (noscriptHtml) {
    rewriter = rewriter.on('div#app', {
      element(el) {
        el.after(noscriptHtml, { html: true })
      },
    })
  }

  return withSecurityHeaders(rewriter.transform(response))
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)

    // Enforce HTTPS + root domain for production requests so Google consolidates on https://sakitchen.shop
    if (
      (url.hostname === 'sakitchen.shop' || url.hostname === 'www.sakitchen.shop') &&
      (url.protocol === 'http:' || url.hostname === 'www.sakitchen.shop')
    ) {
      const target = new URL(url.pathname + url.search, 'https://sakitchen.shop')
      return Response.redirect(target.toString(), 301)
    }

    const pathname = url.pathname.replace(/\/+$/, '') || '/'

    if (pathname === '/api/telegram-order') {
      return handleTelegramOrder({ request, env, ctx })
    }

    if (pathname === '/api/telegram-customer-webhook') {
      return handleTelegramCustomerWebhook({ request, env, ctx })
    }

    if (pathname === '/api/telegram-customer-notify') {
      return handleTelegramCustomerNotify({ request, env, ctx })
    }

    if (pathname === '/api/cloudinary-sign') {
      return handleCloudinarySign({ request, env, ctx })
    }

    if (pathname.startsWith('/api/')) {
      return new Response(
        JSON.stringify({ success: false, message: 'API endpoint not found' }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        },
      )
    }

    // Prevent SPA HTML fallback on machine-readable well-known / ARD catalog endpoints
    if (
      pathname.startsWith('/.well-known/') ||
      pathname === '/.well-known' ||
      pathname === '/ai-catalog.json' ||
      pathname === '/ard.json'
    ) {
      if (env.ASSETS) {
        const wellKnownRes = await env.ASSETS.fetch(request)
        const wellKnownCt = String(wellKnownRes.headers.get('Content-Type') || '').toLowerCase()
        if (wellKnownRes.ok && !wellKnownCt.includes('text/html')) {
          return wellKnownRes
        }
      }
      return new Response('Not Found', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      })
    }

    // Dynamic XML Sitemap (Storefront 5 langs + All Categories + All Products + Published Blog Posts)
    if (pathname === '/sitemap.xml') {
      const forceRefresh = url.searchParams.has('refresh')
      const [blogData, catalogData] = await Promise.all([
        getLiveBlogData(env, forceRefresh),
        getLiveCatalogData(env, forceRefresh),
      ])
      return buildDynamicSitemapResponse(blogData, catalogData, url.origin)
    }

    // Dynamic PWA Manifest & Brand Icons
    if (pathname === '/manifest.webmanifest') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      return buildDynamicManifestResponse(brand)
    }

    if (pathname === '/favicon.ico') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      const target = toFaviconAssetUrl(brand.faviconUrl, 48)
      return proxyRemoteBrandImage(target, 'image/png', request, env)
    }

    if (pathname === '/favicon-192.png') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      const target = toFaviconAssetUrl(brand.faviconUrl, 192)
      return proxyRemoteBrandImage(target, 'image/png', request, env)
    }

    if (pathname === '/apple-touch-icon.png') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      const target = toMobileIconAssetUrl(brand.mobileIconUrl, 180)
      return proxyRemoteBrandImage(target, 'image/png', request, env)
    }

    if (pathname === '/icon-192.png') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      const target = toMobileIconAssetUrl(brand.mobileIconUrl, 192)
      return proxyRemoteBrandImage(target, 'image/png', request, env)
    }

    if (pathname === '/icon-512.png') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      const target = toMobileIconAssetUrl(brand.mobileIconUrl, 512)
      return proxyRemoteBrandImage(target, 'image/png', request, env)
    }

    if (pathname === '/og-share.jpg') {
      const brand = await getLiveBrandConfig(env, shouldForceBrandRefresh(url))
      const target = toShareImageAssetUrl(brand.shareImageUrl)
      return proxyRemoteBrandImage(target, 'image/jpeg', request, env)
    }

    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request)
      const contentType = String(assetRes.headers.get('Content-Type') || '')
      if (request.method === 'GET' && contentType.includes('text/html')) {
        // NewsFeed (/bang-tin & /bang-tin/:postId) SSR OpenGraph SEO
        if (pathname === '/bang-tin' || pathname.startsWith('/bang-tin/')) {
          const rawPostId = pathname.startsWith('/bang-tin/')
            ? decodeURIComponent(pathname.slice('/bang-tin/'.length)).split('/')[0].trim()
            : String(url.searchParams.get('post') || '').trim()
          const brand = await getLiveBrandConfig(env)

          if (rawPostId) {
            const safeKey = rawPostId.replace(/[.$#[\]/]/g, '_')
            const dbBase = String(env?.FIREBASE_DATABASE_URL || FIREBASE_RTDB_BASE).replace(/\/+$/, '')
            const feedItem = await fetchJsonWithTimeout(`${dbBase}/feed_posts/${encodeURIComponent(safeKey)}.json`, 2000)
            if (feedItem && typeof feedItem === 'object' && feedItem.Active !== false) {
              const snippet = stripFeedCaptionToPlainText(feedItem.Content).replace(/\s+/g, ' ').trim()
              const ogTitle = snippet
                ? `${snippet.slice(0, 68)}${snippet.length > 68 ? '...' : ''} - ${brand.siteName}`
                : `Bảng tin & Feedback - ${brand.siteName}`
              const ogDesc = snippet ? snippet.slice(0, 180) : `Hình ảnh thực tế và phản hồi khách hàng tại ${brand.siteName}.`
              const firstImg = Array.isArray(feedItem.Images) && feedItem.Images[0] ? String(feedItem.Images[0]).trim() : ''
              return rewritePageHtml(assetRes, brand, url.origin, {
                title: ogTitle,
                description: ogDesc,
                canonical: `${url.origin}/bang-tin/${encodeURIComponent(rawPostId)}`,
                ogType: 'article',
                image: firstImg ? toShareImageAssetUrl(firstImg) : '',
              })
            }
          }

          return rewritePageHtml(assetRes, brand, url.origin, {
            title: `Bảng tin & Nhật ký Bếp - ${brand.siteName}`,
            description: `Hình ảnh món ăn thực tế mỗi ngày và phản hồi từ khách hàng đã đặt món tại ${brand.siteName}.`,
            canonical: `${url.origin}/bang-tin`,
            ogType: 'website',
          })
        }

        // Blog List SSR SEO
        if (pathname === '/blog') {
          const [brand, blogData] = await Promise.all([
            getLiveBrandConfig(env),
            getLiveBlogData(env),
          ])
          return rewritePageHtml(assetRes, brand, url.origin, {
            title: `Blog & Cẩm Nang Ẩm Thực - ${brand.siteName}`,
            description: `Tổng hợp bài viết, cẩm nang ẩm thực Việt tại Manila, mẹo ăn ngon và tin tức mới nhất từ ${brand.siteName}.`,
            canonical: `${url.origin}/blog`,
            ogType: 'website',
            jsonLd: buildBlogListJsonLd(brand, url.origin),
            noscriptHtml: buildNoscriptBlogListHtml(brand, blogData, url.origin),
          })
        }

        // Blog Article Detail SSR SEO
        if (pathname.startsWith('/blog/')) {
          const rawSlug = decodeURIComponent(pathname.slice('/blog/'.length)).split('/')[0]
          const [brand, blogData] = await Promise.all([
            getLiveBrandConfig(env),
            getLiveBlogData(env),
          ])
          const post = (blogData.posts || []).find((p) => p.Slug === rawSlug)
          if (post) {
            const postTitle = post.SEO_Title || `${post.Title} - ${brand.siteName}`
            const postDesc =
              post.SEO_Description ||
              post.Excerpt ||
              buildAutoExcerpt(post.Content_HTML, 160) ||
              brand.seoDescription
            const postKeywords =
              [post.Focus_Keyword, ...post.tagsList].filter(Boolean).join(', ') || brand.seoKeywords
            const postCanonical = post.Canonical_URL || `${url.origin}/blog/${post.Slug}`
            return rewritePageHtml(assetRes, brand, url.origin, {
              title: postTitle,
              description: postDesc,
              keywords: postKeywords,
              robots: post.Robots || 'index, follow',
              canonical: postCanonical,
              ogType: 'article',
              image: post.Featured_Image ? toShareImageAssetUrl(post.Featured_Image) : '',
              jsonLd: buildBlogJsonLd(post, brand, url.origin),
              noscriptHtml: buildNoscriptBlogPostHtml(post, brand, url.origin),
            })
          }

          // Unknown blog slug -> soft-404 protection (HTTP 404 + noindex) while letting Vue render friendly 404 UI
          const notFoundRes = new Response(assetRes.body, {
            status: 404,
            headers: assetRes.headers,
          })
          return rewritePageHtml(notFoundRes, brand, url.origin, {
            title: `Không tìm thấy bài viết - ${brand.siteName}`,
            description: `Bài viết bạn đang tìm không tồn tại hoặc đã bị gỡ trên ${brand.siteName}.`,
            robots: 'noindex, nofollow',
            canonical: `${url.origin}/blog`,
            ogType: 'website',
          })
        }

        // 5-Language Storefront Home, Category & Product SSR SEO
        const segments = pathname === '/' ? [] : pathname.slice(1).split('/').filter(Boolean)
        const isStorefrontCatalogRoute =
          pathname === '/' || (segments.length >= 1 && CATALOG_LANGS.includes(segments[0]))

        if (isStorefrontCatalogRoute) {
          const activeLang = segments[0] || 'vi'
          const [brand, catalog] = await Promise.all([
            getLiveBrandConfig(env),
            getLiveCatalogData(env),
          ])
          const hasSensitiveQuery =
            url.searchParams.has('order') || url.searchParams.has('tgWebAppStartParam')

          // 1) Storefront Home: / or /:lang
          if (segments.length <= 1) {
            const homeSeo = buildStorefrontHomeSeo(brand, activeLang, url.origin, {
              rawItems: catalog.items,
              displayConfig: catalog.displayConfig,
              isRootPath: pathname === '/',
            })
            const noscriptHtml = buildNoscriptStorefrontHomeHtml(brand, {
              rawItems: catalog.items,
              displayConfig: catalog.displayConfig,
              lang: activeLang,
              origin: url.origin,
            })
            return rewritePageHtml(assetRes, brand, url.origin, {
              ...homeSeo,
              noscriptHtml,
            })
          }

          // 1b) Bare category prefix (/:lang/danh-muc or /:lang/category) -> redirect cleanly to /:lang
          if (segments.length === 2 && ACCEPTED_CATEGORY_PREFIXES.includes(segments[1])) {
            if (!hasSensitiveQuery) {
              return Response.redirect(`${url.origin}/${activeLang}${url.search}`, 301)
            }
          }

          // 2) Category & Subcategory Pages: /:lang/(danh-muc|category)/:categorySlug/:subCategorySlug?
          if (
            segments.length >= 3 &&
            segments.length <= 4 &&
            ACCEPTED_CATEGORY_PREFIXES.includes(segments[1])
          ) {
            const catMatch = findCatalogCategoryByUrlParams(
              catalog.items,
              catalog.displayConfig,
              activeLang,
              {
                categorySlug: segments[2] || '',
                subCategorySlug: segments[3] || '',
              },
            )
            if (catMatch) {
              if (
                !hasSensitiveQuery &&
                decodePathSafe(pathname) !== decodePathSafe(catMatch.canonicalPath)
              ) {
                return Response.redirect(
                  `${url.origin}${catMatch.canonicalPath}${url.search}`,
                  301,
                )
              }
              const catSeo = buildCategorySeoData(catMatch, {
                rawItems: catalog.items,
                displayConfig: catalog.displayConfig,
                brand,
                origin: url.origin,
              })
              const noscriptHtml = buildNoscriptCategoryHtml(catMatch, catSeo, {
                brand,
                origin: url.origin,
              })
              return rewritePageHtml(assetRes, brand, url.origin, {
                ...catSeo,
                noscriptHtml,
              })
            }

            if (catalog.loaded) {
              const notFoundRes = new Response(assetRes.body, {
                status: 404,
                headers: assetRes.headers,
              })
              return rewritePageHtml(notFoundRes, brand, url.origin, {
                lang: activeLang,
                title: `Không tìm thấy danh mục - ${brand.siteName}`,
                description: `Danh mục bạn tìm hiện không tồn tại trên ${brand.siteName}.`,
                robots: 'noindex, nofollow',
                canonical: `${url.origin}/${activeLang}`,
                ogType: 'website',
              })
            }
          }

          // 3) Product Pages: /:lang/:productSlug/:productId | /:lang/:productSlug | legacy 4-segment URL
          if (segments.length >= 2 && segments.length <= 4) {
            const prodParams =
              segments.length === 4
                ? {
                    parentSlug: segments[1],
                    subSlug: segments[2],
                    productSlug: segments[3],
                    productId: '',
                  }
                : segments.length === 3
                  ? { productSlug: segments[1], productId: segments[2] }
                  : { productSlug: segments[1], productId: '' }

            const product = findCatalogProductByUrlParams(catalog.items, prodParams, activeLang)
            if (product) {
              const canonicalPath = buildProductPath(product, activeLang)
              if (
                !hasSensitiveQuery &&
                decodePathSafe(pathname) !== decodePathSafe(canonicalPath)
              ) {
                return Response.redirect(`${url.origin}${canonicalPath}${url.search}`, 301)
              }
              const prodSeo = buildProductSeoData(product, {
                displayConfig: catalog.displayConfig,
                brand,
                lang: activeLang,
                origin: url.origin,
              })
              const noscriptHtml = buildNoscriptProductHtml(product, prodSeo, {
                rawItems: catalog.items,
                displayConfig: catalog.displayConfig,
                brand,
                origin: url.origin,
              })
              return rewritePageHtml(assetRes, brand, url.origin, {
                ...prodSeo,
                noscriptHtml,
              })
            }

            if (catalog.loaded) {
              const notFoundRes = new Response(assetRes.body, {
                status: 404,
                headers: assetRes.headers,
              })
              return rewritePageHtml(notFoundRes, brand, url.origin, {
                lang: activeLang,
                title: `Không tìm thấy món ăn - ${brand.siteName}`,
                description: `Món ăn bạn tìm không tồn tại hoặc đã ngừng phục vụ tại ${brand.siteName}.`,
                robots: 'noindex, nofollow',
                canonical: `${url.origin}/${activeLang}`,
                ogType: 'website',
              })
            }
          }

          // 4) Deep unknown storefront paths (5+ segments) -> 404 soft-404 protection
          if (segments.length > 4 && catalog.loaded) {
            const notFoundRes = new Response(assetRes.body, {
              status: 404,
              headers: assetRes.headers,
            })
            return rewritePageHtml(notFoundRes, brand, url.origin, {
              lang: activeLang,
              title: `Không tìm thấy trang - ${brand.siteName}`,
              description: `Trang bạn tìm không tồn tại trên ${brand.siteName}.`,
              robots: 'noindex, nofollow',
              canonical: `${url.origin}/${activeLang}`,
              ogType: 'website',
            })
          }

          // Fallback if catalog hasn't loaded (e.g. transient Firebase error)
          const homeSeo = buildStorefrontHomeSeo(brand, activeLang, url.origin, {
            rawItems: catalog.items,
            displayConfig: catalog.displayConfig,
            isRootPath: pathname === '/',
          })
          return rewritePageHtml(assetRes, brand, url.origin, homeSeo)
        }

        // Default Storefront HTML Rewrite (e.g. /welcome)
        const brand = await getLiveBrandConfig(env)
        const storefrontCanonical = pathname === '/' ? `${url.origin}/` : `${url.origin}${pathname}`
        return rewritePageHtml(assetRes, brand, url.origin, {
          canonical: storefrontCanonical,
        })
      }
      return assetRes
    }

    return new Response('Not Found', { status: 404 })
  },
}
