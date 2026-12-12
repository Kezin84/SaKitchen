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
  normalizeBlogSidebarConfig,
  resolveEffectiveBlogSidebar,
  resolveSidebarBlogCategories,
  compareBlogPosts,
  isPostPubliclyVisible,
  renderBlogArticleHtml,
  escapeHtml,
  buildAutoExcerpt,
  buildBlogJsonLd,
  buildBlogListJsonLd,
  buildBlogCategoryJsonLd,
  toRobotsMetaContent,
} from '../src/utils/blogSeo.js'
import { stripFeedCaptionToPlainText } from '../src/utils/feedCaption.js'
import {
  CATALOG_LANGS,
  DEFAULT_INDEX_ROBOTS,
  ACCEPTED_CATEGORY_PREFIXES,
  fitSeoTitle,
  isProductPubliclyVisible,
  normalizeDisplayConfigLite,
  resolveCatalogField,
  getCatalogItemImages,
  buildCatalogCategories,
  buildCatalogCategoryTreesByLang,
  buildCategoryPathBySlugs,
  buildCategoryAlternatesFromTrees,
  buildHomeAlternates,
  buildProductPath,
  buildProductUrl,
  buildProductAlternates,
  formatCatalogItemPrice,
  formatCatalogPrice,
  getItemFinalPrice,
  getCatalogMinPrice,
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
const FEED_CACHE_TTL_MS = 60 * 1000

let cachedBrand = null
let cachedBrandAt = 0
let cachedBlog = null
let cachedBlogAt = 0
let cachedCatalog = null
let cachedCatalogAt = 0
let cachedFeed = null
let cachedFeedAt = 0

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

  const blogSidebarConfig = normalizeBlogSidebarConfig(displayRow?.blogSidebarConfig)

  const resolved = {
    ...brand,
    themeColor,
    blogSidebarConfig,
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

async function getLiveFeedData(env, forceRefresh = false) {
  const now = Date.now()
  if (!forceRefresh && cachedFeed && now - cachedFeedAt < FEED_CACHE_TTL_MS) {
    return cachedFeed
  }

  const dbBase = String(env?.FIREBASE_DATABASE_URL || FIREBASE_RTDB_BASE).replace(/\/+$/, '')
  const raw = await fetchJsonWithTimeout(`${dbBase}/feed_posts.json`, 2500)
  if (raw === null && cachedFeed) return cachedFeed

  const posts = rawObjectToList(raw)
    .filter((p) => p && p.Active !== false && String(p.ID || '').trim())
    .sort((a, b) => Number(b.Created_at || 0) - Number(a.Created_at || 0))

  const resolved = { posts, loaded: raw !== null }
  if (raw !== null) {
    cachedFeed = resolved
    cachedFeedAt = now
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

function isBlockedProbePath(pathname) {
  const p = String(pathname || '').toLowerCase()
  if (/\/\.(?!well-known(?:\/|$))/.test(p)) return true
  if (
    /\.(?:php\d*|phtml|asp|aspx|jsp|cgi|pl|bak|old|orig|save|swp|sql|sqlite|db|env|ini|conf|cfg|log|yaml|yml|toml|dist|lock|sh|bat|ps1|zip|tar|gz|tgz|rar|7z|jar|war|pem|key|crt)$/i.test(
      p,
    )
  ) {
    return true
  }
  if (
    /^\/(?:wp-admin|wp-content|wp-includes|wp-login|xmlrpc|laravel|vendor|phpmyadmin|pma|adminer|cgi-bin|server-status|server-info|phpinfo|telescope|horizon|actuator|debug)(?:\/|$)/i.test(
      p,
    )
  ) {
    return true
  }
  return false
}

function buildSitemapXsl() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
  xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="vi">
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title>XML Sitemap — SA KITCHEN</title>
        <style>
          body{margin:0;padding:28px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f6f8fa;color:#0f172a}
          .wrap{max-width:1080px;margin:0 auto}
          header{background:linear-gradient(135deg,#059669,#047857);color:#fff;padding:22px 26px;border-radius:14px;margin-bottom:20px}
          header h1{margin:0 0 6px;font-size:20px}
          header p{margin:0;font-size:13.5px;opacity:.9}
          table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 18px rgba(15,23,42,.06)}
          th{text-align:left;padding:12px 14px;background:#ecfdf5;color:#065f46;font-size:12.5px;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #d1fae5}
          td{padding:10px 14px;border-bottom:1px solid #f1f5f9;font-size:13px;word-break:break-all}
          tr:hover td{background:#f8fafc}
          a{color:#059669;text-decoration:none;font-weight:600}
          a:hover{text-decoration:underline}
          .muted{color:#64748b;white-space:nowrap}
        </style>
      </head>
      <body>
        <div class="wrap">
          <header>
            <h1>XML Sitemap — SA KITCHEN</h1>
            <p>
              <xsl:choose>
                <xsl:when test="sitemap:sitemapindex">Sitemap Index gồm <xsl:value-of select="count(sitemap:sitemapindex/sitemap:sitemap)"/> sitemap con.</xsl:when>
                <xsl:otherwise>Tổng cộng <xsl:value-of select="count(sitemap:urlset/sitemap:url)"/> URL chuẩn SEO đang lập chỉ mục.</xsl:otherwise>
              </xsl:choose>
            </p>
          </header>
          <xsl:choose>
            <xsl:when test="sitemap:sitemapindex">
              <table>
                <thead><tr><th>Sitemap</th><th>Cập nhật</th></tr></thead>
                <tbody>
                  <xsl:for-each select="sitemap:sitemapindex/sitemap:sitemap">
                    <tr>
                      <td><a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a></td>
                      <td class="muted"><xsl:value-of select="sitemap:lastmod"/></td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </xsl:when>
            <xsl:otherwise>
              <table>
                <thead><tr><th>URL</th><th>Ảnh</th><th>Hreflang</th><th>Ưu tiên</th><th>Cập nhật</th></tr></thead>
                <tbody>
                  <xsl:for-each select="sitemap:urlset/sitemap:url">
                    <tr>
                      <td><a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a></td>
                      <td class="muted"><xsl:value-of select="count(image:image)"/></td>
                      <td class="muted"><xsl:value-of select="count(xhtml:link)"/></td>
                      <td class="muted"><xsl:value-of select="sitemap:priority"/></td>
                      <td class="muted"><xsl:value-of select="sitemap:lastmod"/></td>
                    </tr>
                  </xsl:for-each>
                </tbody>
              </table>
            </xsl:otherwise>
          </xsl:choose>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`
}

function buildUrlsetXmlResponse(urls = []) {
  const seenLocs = new Set()
  const uniqueUrls = []
  for (const u of urls) {
    if (!u?.loc || seenLocs.has(u.loc)) continue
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
      const imgLines =
        Array.isArray(u.images) && u.images.length
          ? '\n' +
            u.images
              .filter((img) => img?.loc && /^https?:\/\//i.test(img.loc))
              .slice(0, 5)
              .map(
                (img) =>
                  `    <image:image>\n` +
                  `      <image:loc>${escapeXml(img.loc)}</image:loc>\n` +
                  (img.title ? `      <image:title>${escapeXml(img.title)}</image:title>\n` : '') +
                  `    </image:image>`,
              )
              .join('\n')
          : ''
      return (
        `  <url>\n` +
        `    <loc>${escapeXml(u.loc)}</loc>\n` +
        `    <lastmod>${u.lastmod}</lastmod>\n` +
        `    <changefreq>${u.changefreq}</changefreq>\n` +
        `    <priority>${u.priority}</priority>${altLines}${imgLines}\n` +
        `  </url>`
      )
    })
    .join('\n')

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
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

function buildSitemapIndexResponse(origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const today = formatXmlDate(Date.now())
  const subSitemaps = [
    `${cleanOrigin}/page-sitemap.xml`,
    `${cleanOrigin}/category-sitemap.xml`,
    `${cleanOrigin}/product-sitemap.xml`,
    `${cleanOrigin}/post-sitemap.xml`,
    `${cleanOrigin}/feed-sitemap.xml`,
  ]
  const body = subSitemaps
    .map(
      (loc) =>
        `  <sitemap>\n` +
        `    <loc>${escapeXml(loc)}</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        `  </sitemap>`,
    )
    .join('\n')
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${body}\n` +
    `</sitemapindex>\n`
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
    },
  })
}

function buildPageSitemapResponse(origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const today = formatXmlDate(Date.now())
  const homeAlternates = buildHomeAlternates(cleanOrigin)
  const urls = [
    ...CATALOG_LANGS.map((lang) => ({
      loc: `${cleanOrigin}/${lang}`,
      changefreq: 'daily',
      priority: lang === 'vi' ? '1.0' : lang === 'en' ? '0.9' : '0.85',
      lastmod: today,
      alternates: homeAlternates,
    })),
    { loc: `${cleanOrigin}/gioi-thieu`, changefreq: 'monthly', priority: '0.8', lastmod: today },
    { loc: `${cleanOrigin}/lien-he`, changefreq: 'monthly', priority: '0.8', lastmod: today },
    { loc: `${cleanOrigin}/welcome`, changefreq: 'weekly', priority: '0.7', lastmod: today },
    { loc: `${cleanOrigin}/bang-tin`, changefreq: 'daily', priority: '0.8', lastmod: today },
    { loc: `${cleanOrigin}/blog`, changefreq: 'daily', priority: '0.9', lastmod: today },
  ]
  return buildUrlsetXmlResponse(urls)
}

function buildCategorySitemapResponse(blogData, catalogData, origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const today = formatXmlDate(Date.now())
  const urls = []

  // Product Categories & Subcategories across all 5 languages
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
  }

  // Blog Silo Categories (/blog/danh-muc/:slug)
  const usedBlogCatSlugs = new Set()
  for (const post of blogData?.posts || []) {
    if (String(post.Robots || '').toLowerCase().includes('noindex')) continue
    if (post.Category_Slug) usedBlogCatSlugs.add(post.Category_Slug)
  }
  for (const catSlug of usedBlogCatSlugs) {
    urls.push({
      loc: `${cleanOrigin}/blog/danh-muc/${encodeURIComponent(catSlug)}`,
      changefreq: 'weekly',
      priority: '0.8',
      lastmod: today,
    })
  }

  return buildUrlsetXmlResponse(urls)
}

function buildProductSitemapResponse(catalogData, origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const items = Array.isArray(catalogData?.items) ? catalogData.items : []
  const urls = []

  for (const item of items) {
    const alternates = buildProductAlternates(item, cleanOrigin)
    const lastmod = formatXmlDate(item.Updated_at || item.Top_at || Date.now())
    const itemImgs = getCatalogItemImages(item).slice(0, 3)
    for (const lang of CATALOG_LANGS) {
      const dishTitle = resolveCatalogField(item, 'Ten_hang', lang) || String(item.Ma_hang || '')
      urls.push({
        loc: buildProductUrl(item, lang, cleanOrigin),
        changefreq: 'weekly',
        priority: lang === 'vi' ? '0.8' : '0.7',
        lastmod,
        alternates,
        images: itemImgs.map((loc) => ({ loc, title: dishTitle })),
      })
    }
  }

  return buildUrlsetXmlResponse(urls)
}

function buildPostSitemapResponse(blogData, origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const urls = []
  for (const post of blogData?.posts || []) {
    if (String(post.Robots || '').toLowerCase().includes('noindex')) continue
    urls.push({
      loc: `${cleanOrigin}/blog/${encodeURIComponent(post.Slug)}`,
      changefreq: 'weekly',
      priority: '0.8',
      lastmod: formatXmlDate(post.Updated_at || post.Published_at || post.Created_at),
      images: post.Featured_Image ? [{ loc: post.Featured_Image, title: post.Featured_Alt || post.Title }] : [],
    })
  }
  return buildUrlsetXmlResponse(urls)
}

function buildFeedSitemapResponse(feedData, origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const today = formatXmlDate(Date.now())
  const urls = [{ loc: `${cleanOrigin}/bang-tin`, changefreq: 'daily', priority: '0.8', lastmod: today }]
  for (const item of (feedData?.posts || []).slice(0, 200)) {
    const id = String(item.ID || '').trim()
    if (!id) continue
    const snippet = stripFeedCaptionToPlainText(item.Content).replace(/\s+/g, ' ').trim().slice(0, 80)
    const imgs = Array.isArray(item.Images)
      ? item.Images.filter((u) => /^https?:\/\//i.test(String(u || '').trim())).slice(0, 3)
      : []
    urls.push({
      loc: `${cleanOrigin}/bang-tin/${encodeURIComponent(id)}`,
      changefreq: 'weekly',
      priority: '0.65',
      lastmod: formatXmlDate(item.Updated_at || item.Created_at || Date.now()),
      images: imgs.map((loc) => ({ loc, title: snippet || 'SA KITCHEN' })),
    })
  }
  return buildUrlsetXmlResponse(urls)
}

function buildNoscriptBlogListHtml(brand, blogData, origin) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const catNav = (blogData?.categories || [])
    .map(
      (c) =>
        `<a href="${escapeHtml(`${cleanOrigin}/blog/danh-muc/${encodeURIComponent(c.Slug)}`)}">${escapeHtml(c.Name)}</a>`,
    )
    .join(' | ')
  const itemsHtml = (blogData?.posts || [])
    .slice(0, 120)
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
    (catNav ? `<nav aria-label="Chuyên mục Blog">${catNav}</nav>` : '') +
    `<ul>${itemsHtml}</ul>` +
    `</main>` +
    `</noscript>`
  )
}

function buildNoscriptBlogCategoryHtml(category, posts, brand, origin) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const itemsHtml = (posts || [])
    .slice(0, 120)
    .map((p) => {
      const href = `${cleanOrigin}/blog/${encodeURIComponent(p.Slug)}`
      const desc = p.Excerpt || p.SEO_Description || buildAutoExcerpt(p.Content_HTML, 140)
      return `<li><a href="${escapeHtml(href)}"><strong>${escapeHtml(p.Title)}</strong></a>${desc ? `<p>${escapeHtml(desc)}</p>` : ''}</li>`
    })
    .join('')

  return (
    `<noscript id="sa-ssr-blog-category">` +
    `<main>` +
    `<nav><a href="${escapeHtml(`${cleanOrigin}/vi`)}">${escapeHtml(brand.siteName)}</a> / <a href="${escapeHtml(`${cleanOrigin}/blog`)}">Blog</a> / <span>${escapeHtml(category.Name)}</span></nav>` +
    `<h1>${escapeHtml(category.Name)} — Blog ${escapeHtml(brand.siteName)}</h1>` +
    (category.Description ? `<p>${escapeHtml(category.Description)}</p>` : '') +
    `<ul>${itemsHtml}</ul>` +
    `</main>` +
    `</noscript>`
  )
}

function buildNoscriptBlogPostHtml(post, brand, origin, blogData = null) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const { html, tocItems } = renderBlogArticleHtml(post.Content_HTML || '', {
    maxLevel: post.TOC_Max_Level,
    customLabels: post.TOC_Custom_Labels,
    hiddenIds: post.TOC_Hidden_Ids,
  })
  const tocHtml =
    post.TOC_Enabled && tocItems.length > 0
      ? `<nav aria-label="${escapeHtml(post.TOC_Title)}"><h2>${escapeHtml(post.TOC_Title)}</h2><ol>${tocItems
          .map((item) => `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.number)}. ${escapeHtml(item.text)}</a></li>`)
          .join('')}</ol></nav>`
      : ''
  const faqHtml =
    Array.isArray(post.FAQ_Items) && post.FAQ_Items.length > 0
      ? `<section><h2>Câu hỏi thường gặp</h2>${post.FAQ_Items.map(
          (f) => `<article><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></article>`,
        ).join('')}</section>`
      : ''
  const refsHtml =
    Array.isArray(post.referencesList) && post.referencesList.length > 0
      ? `<section><h2>Nguồn tham khảo</h2><ol>${post.referencesList
          .map((r) =>
            r.url
              ? `<li><a href="${escapeHtml(r.url)}">${escapeHtml(r.label)}</a></li>`
              : `<li>${escapeHtml(r.label)}</li>`,
          )
          .join('')}</ol></section>`
      : ''
  const authorHtml = `<section><h2>Tác giả: ${escapeHtml(post.Author || brand.siteName)}</h2>${post.Author_Role ? `<p>${escapeHtml(post.Author_Role)}</p>` : ''}${post.Author_Bio ? `<p>${escapeHtml(post.Author_Bio)}</p>` : ''}</section>`

  // Semantic <aside> mirroring BlogDetail right sidebar for SEO internal linking (Featured + Categories)
  const sbCfg = normalizeBlogSidebarConfig(brand?.blogSidebarConfig)
  const effectiveSb = resolveEffectiveBlogSidebar(post, blogData?.posts || [], sbCfg)
  const featuredAsideHtml = effectiveSb.featured.visible
    ? `<section><h2>${escapeHtml(effectiveSb.featured.title)}</h2><ul>${effectiveSb.featured.items
        .map(
          (fp) =>
            `<li><a href="${escapeHtml(`${cleanOrigin}/blog/${encodeURIComponent(fp.Slug)}`)}">${escapeHtml(fp.Title)}</a></li>`,
        )
        .join('')}</ul></section>`
    : ''
  const resolvedBlogCats = resolveSidebarBlogCategories(
    effectiveSb.categories,
    blogData?.categories || [],
    blogData?.posts || [],
  )
  const categoriesAsideHtml =
    effectiveSb.enabled && effectiveSb.categories.visible && resolvedBlogCats.length
      ? `<section><h2>${escapeHtml(effectiveSb.categories.title)}</h2><ul>${resolvedBlogCats
          .map(
            (c) =>
              `<li><a href="${escapeHtml(`${cleanOrigin}/blog/danh-muc/${encodeURIComponent(c.Slug)}`)}">${escapeHtml(c.Name)}</a></li>`,
          )
          .join('')}</ul></section>`
      : ''
  const asideHtml =
    effectiveSb.enabled && (featuredAsideHtml || categoriesAsideHtml)
      ? `<aside aria-label="Bài viết nổi bật và chuyên mục">${featuredAsideHtml}${categoriesAsideHtml}</aside>`
      : ''

  return (
    `<noscript id="sa-ssr-blog-post">` +
    `<article>` +
    `<nav><a href="${escapeHtml(cleanOrigin)}/vi">${escapeHtml(brand.siteName)}</a> / <a href="${escapeHtml(cleanOrigin)}/blog">Blog</a>` +
    (post.Category_Slug && post.Category_Name
      ? ` / <a href="${escapeHtml(`${cleanOrigin}/blog/danh-muc/${encodeURIComponent(post.Category_Slug)}`)}">${escapeHtml(post.Category_Name)}</a>`
      : '') +
    `</nav>` +
    `<h1>${escapeHtml(post.Title)}</h1>` +
    (post.Excerpt ? `<p>${escapeHtml(post.Excerpt)}</p>` : '') +
    (post.Featured_Image
      ? `<img src="${escapeHtml(post.Featured_Image)}" alt="${escapeHtml(post.Featured_Alt || post.Title)}" />`
      : '') +
    tocHtml +
    `<div>${html}</div>` +
    faqHtml +
    refsHtml +
    authorHtml +
    `</article>` +
    asideHtml +
    `</noscript>`
  )
}

function unwrapNoscriptToSsrShell(rawHtml = '') {
  const html = String(rawHtml || '').trim()
  if (!html) return ''
  const match = html.match(/^<noscript\b([^>]*)>([\s\S]*)<\/noscript>$/i)
  const idMatch = match?.[1]?.match(/\bid="([^"]+)"/i)
  const shellId = idMatch?.[1] || 'sa-ssr-content'
  const inner = match ? match[2].trim() : html
  if (!inner) return ''
  return `<div id="${escapeHtml(shellId)}" class="sa-ssr-shell" data-sa-ssr="1">${inner}</div>`
}

function summarizeCategoryPriceRange(items = []) {
  let minVal = Infinity
  let maxVal = 0
  let currency = 'P'
  for (const item of items || []) {
    const hi = Number(getItemFinalPrice(item) || 0)
    const lo = Number(getCatalogMinPrice(item) || hi)
    if (lo > 0 && lo < minVal) minVal = lo
    if (hi > maxVal) maxVal = hi
    if (item?.Don_vi_tien_te) currency = String(item.Don_vi_tien_te).trim() || currency
  }
  if (!Number.isFinite(minVal) || maxVal <= 0) return ''
  if (minVal === maxVal) return formatCatalogPrice(maxVal, currency)
  return `${formatCatalogPrice(minVal, currency)}–${formatCatalogPrice(maxVal, currency)}`
}

function buildDynamicLlmsTxtResponse(
  brand,
  catalogData,
  blogData,
  origin,
  { full = false } = {},
) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const items = Array.isArray(catalogData?.items) ? catalogData.items : []
  const displayConfig = catalogData?.displayConfig || null
  const totalItems = items.length
  const totalLabel = totalItems > 0 ? `${totalItems}+` : '320+'
  const categories = buildCatalogCategories(items, displayConfig, 'vi').filter((c) => !c.isSale)
  const groceryCat = categories.find((c) =>
    String(c.viKey || '').toLowerCase().includes('đi chợ hộ'),
  )
  const groceryCount = groceryCat ? groceryCat.count : 56
  const posts = Array.isArray(blogData?.posts) ? blogData.posts : []
  const updatedIso = new Date().toISOString().slice(0, 10)

  const lines = []
  lines.push(`# ${siteName}${full ? ' — Full AI Knowledge Base (llms-full.txt)' : ''}`)
  lines.push('')
  lines.push(
    `> ${siteName} (còn gọi là SA Bếp, website chính thức: ${cleanOrigin}) là hệ thống bếp ẩm thực Việt Nam trực tuyến mở cửa 24/24 tại Metro Manila, Philippines với hơn ${totalLabel} món ăn & mặt hàng công khai giá Peso (cơm văn phòng, bún, cháo đêm, bánh cuốn, lẩu Việt, hải sản, món nhậu, đồ tần thuốc bắc, đồ uống) và dịch vụ Đi chợ hộ (${groceryCount}+ mặt hàng tươi sống 100%, vui lòng đặt trước 23h đêm), hỗ trợ đặt món ngoài menu theo yêu cầu và giao nhanh tại Pasay, Makati, Malate, BGC, Parañaque và toàn Metro Manila.`,
  )
  lines.push('>')
  lines.push(
    `> English summary: ${siteName} (${cleanOrigin}) is a 24/7 Vietnamese kitchen & online food delivery service in Metro Manila, Philippines (Pasay, Makati, Malate, BGC, Parañaque) offering ${totalLabel} Vietnamese dishes with transparent Peso pricing, 5-language online ordering (VI, EN, ZH, KO, FIL), Group Order bill-splitting, custom off-menu requests, and a 100% fresh daily Filipino/Vietnamese grocery shopping service (order before 11:00 PM).`,
  )
  lines.push('')
  lines.push('## Thông tin định danh chính thức (Official Entity Profile)')
  lines.push('')
  lines.push(`- **Tên thương hiệu / Brand:** ${siteName} (SA Bếp)`)
  lines.push(`- **Website chính thức / Official Website:** ${cleanOrigin}`)
  lines.push(
    `- **Khu vực phục vụ / Service Area:** Metro Manila, Philippines (Pasay, Makati, Malate, BGC, Parañaque, Manila)`,
  )
  lines.push(
    `- **Giờ hoạt động / Hours:** Mở cửa 24/24 tất cả các ngày trong tuần cho đồ ăn & đồ uống; dịch vụ **Đi chợ hộ** hàng tươi 100% vui lòng đặt trước **23:00 (11:00 PM)** mỗi đêm.`,
  )
  lines.push(`- **Quy mô thực đơn / Live Catalog Size:** ${totalLabel} món & mặt hàng công khai giá Peso (cập nhật tự động ${updatedIso})`)
  lines.push(
    `- **Ưu đãi giao hàng / Delivery Promo:** Freeship khu vực Pasay & Makati cho đơn hàng từ 2.700P`,
  )
  lines.push(
    `- **Đặt hàng & Thanh toán / Ordering Features:** Menu 5 ngôn ngữ (Tiếng Việt, English, 中文, 한국어, Filipino), chế độ xem Thẻ & Xem nhanh bảng giá, đặt đơn nhóm tách bill (Group Order), đặt món ngoài menu (Báo giá sau / Quote later), thanh toán COD (Peso) & chuyển khoản.`,
  )
  lines.push('- **Kênh liên hệ chính chủ / Official Channels:**')
  lines.push('  - Telegram đặt hàng: https://t.me/sakitchen7777 (`@sakitchen7777`)')
  lines.push('  - Telegram Channel: https://t.me/sakitchenmanila (`@sakitchenmanila`)')
  lines.push('  - Telegram Cộng đồng: https://t.me/sakitchenbuonbanchemgio (`@sakitchenbuonbanchemgio`)')
  lines.push('  - Facebook Fanpage: https://www.facebook.com/sakitchen7777/ (SA Bếp)')
  lines.push('  - TikTok: https://www.tiktok.com/@sakitchen7777 (`@sakitchen7777`)')
  lines.push(
    '- **Xác minh uy tín chính chủ / Official Verification:** https://www.checkluadao.online/shops/-P6YqC6_2dnzVXOk1UkM (Chủ sở hữu: Nguyen Vo Dinh Anh; STK chính chủ MBBank / ZaloPay: `0876482642`)',
  )
  lines.push('')
  lines.push('## Trang chính (Core Pages)')
  lines.push('')
  lines.push(`- [Trang chủ & Thực đơn Online 24/24](${cleanOrigin}/vi): Bảng giá đầy đủ ${totalLabel} món và đặt món trực tuyến 24/24 tại Manila.`)
  lines.push(`- [Giới thiệu SA KITCHEN](${cleanOrigin}/gioi-thieu): Hồ sơ doanh nghiệp, khu vực phục vụ và FAQ.`)
  lines.push(`- [Liên hệ & Kênh chính chủ](${cleanOrigin}/lien-he): Tổng hợp kênh đặt món chính chủ & xác minh chống lừa đảo.`)
  lines.push(`- [Trang chào mừng](${cleanOrigin}/welcome): Tổng quan hệ sinh thái dịch vụ SA KITCHEN.`)
  lines.push(`- [Bảng tin & Nhật ký Bếp](${cleanOrigin}/bang-tin): Hình ảnh món ăn thực tế hằng ngày và phản hồi khách hàng.`)
  lines.push(`- [Blog & Cẩm nang Ẩm thực](${cleanOrigin}/blog): Bài viết ẩm thực Việt tại Philippines & cảnh báo lừa đảo.`)
  if (!full) {
    lines.push(
      `- [Full AI Knowledge Base & Live Menu Prices (llms-full.txt)](${cleanOrigin}/llms-full.txt): Danh sách toàn bộ ${totalLabel} món kèm giá Peso hiện tại và bộ Q&A đầy đủ cho AI.`,
    )
  }
  lines.push('')
  lines.push('## Thực đơn theo 5 ngôn ngữ (5-Language Menus)')
  lines.push('')
  lines.push(`- [Thực đơn Tiếng Việt](${cleanOrigin}/vi)`)
  lines.push(`- [English Menu — Vietnamese Food Manila 24/7](${cleanOrigin}/en)`)
  lines.push(`- [中文菜单 — 马尼拉24小时越南美食外卖](${cleanOrigin}/zh-CN)`)
  lines.push(`- [한국어 메뉴 — 마닐라 24시간 베트남 음식 배달](${cleanOrigin}/ko)`)
  lines.push(`- [Filipino Menu — 24/7 Vietnamese Food Delivery Manila](${cleanOrigin}/fil)`)

  if (categories.length) {
    lines.push('')
    lines.push('## Danh mục thực đơn hiện tại (Live Menu Categories)')
    lines.push('')
    for (const cat of categories) {
      const catUrl = `${cleanOrigin}${buildCategoryPathBySlugs('vi', cat.slug, '')}`
      const rangeText = summarizeCategoryPriceRange(cat.items)
      const subNames = (cat.subCategories || []).map((s) => s.label).filter(Boolean)
      const extraParts = [`${cat.count} món`]
      if (rangeText) extraParts.push(`giá ${rangeText}`)
      if (subNames.length) extraParts.push(`gồm: ${subNames.join(', ')}`)
      lines.push(`- [${cat.label}](${catUrl}): ${extraParts.join(' · ')}.`)
    }
  }

  if (full) {
    lines.push('')
    lines.push('## Câu hỏi thường gặp (AI Citation FAQ — VI & EN)')
    lines.push('')
    lines.push('### 1. SA KITCHEN là gì? Giao đồ ăn ở khu vực nào tại Philippines?')
    lines.push(
      `SA KITCHEN (SA Bếp, ${cleanOrigin}) là bếp ẩm thực Việt Nam giao hàng 24/24 tại Metro Manila, Philippines — giao nhanh tận nơi tại Pasay, Makati, Malate, BGC, Parañaque và các quận lân cận với thực đơn ${totalLabel} món công khai giá Peso.`,
    )
    lines.push('')
    lines.push('### 2. What is SA KITCHEN and where does it deliver in Manila?')
    lines.push(
      `SA KITCHEN (${cleanOrigin}) is a 24/7 Vietnamese food delivery kitchen in Metro Manila, Philippines serving Pasay, Makati, Malate, BGC, and Parañaque. Customers can order from ${totalLabel} authentic Vietnamese dishes (office rice meals, noodles, porridge, hotpots, seafood, drinking snacks, drinks) and fresh groceries in 5 languages (VI, EN, ZH, KO, FIL).`,
    )
    lines.push('')
    lines.push('### 3. Dịch vụ Đi chợ hộ tại Manila hoạt động thế nào? Mấy giờ chốt đơn?')
    lines.push(
      `Danh mục Đi chợ hộ của SA KITCHEN cung cấp ${groceryCount}+ mặt hàng thịt heo, gà vịt ngan, hải sản tươi sống, bò dê và rau củ tươi 100% đi chợ mỗi ngày. Khách hàng vui lòng đặt trước 23:00 (11:00 PM) mỗi đêm; giá chợ thực tế có thể dao động nhẹ theo ngày và quán cân thực tế báo lại rõ ràng.`,
    )
    lines.push('')
    lines.push('### 4. SA KITCHEN có nhận đặt món ngoài menu không?')
    lines.push(
      'Có. Khách hàng có thể nhấn nút "Thêm món ngoài menu" ngay trên website để yêu cầu bếp nấu hoặc đi chợ hộ các món không có sẵn trong thực đơn. Món ngoài menu được thêm vào giỏ ở trạng thái "Báo giá sau" (Quote later) và quán xác nhận giá trực tiếp trước khi giao.',
    )
    lines.push('')
    lines.push('### 5. Phí giao hàng, Freeship và Đặt đơn nhóm (Group Order) như thế nào?')
    lines.push(
      'SA KITCHEN áp dụng Freeship khu vực Pasay & Makati cho đơn từ 2.700P. Website hỗ trợ tính năng Đặt đơn nhóm (Group Order) cho đồng nghiệp/bạn bè cùng chọn món trên một link chung và tự động tách bill theo từng người. Hỗ trợ thanh toán COD bằng Peso hoặc chuyển khoản.',
    )
    lines.push('')
    lines.push('### 6. Làm sao xác minh SA KITCHEN chính chủ, tránh giả mạo lừa đảo tại Philippines?')
    lines.push(
      `Khách hàng chỉ nên đặt hàng qua website chính thức ${cleanOrigin}, Telegram @sakitchen7777, Fanpage Facebook facebook.com/sakitchen7777 và đối chiếu hồ sơ xác minh chính chủ tại https://www.checkluadao.online/shops/-P6YqC6_2dnzVXOk1UkM.`,
    )

    if (categories.length) {
      lines.push('')
      lines.push(`## Bảng giá thực đơn đầy đủ đang phục vụ (${totalItems} món — Live Menu Catalog)`)
      for (const cat of categories) {
        lines.push('')
        lines.push(`### ${cat.label} (${cat.count} món)`)
        const subs = cat.subCategories || []
        if (subs.length) {
          for (const sub of subs) {
            lines.push('')
            lines.push(`#### ${cat.label} › ${sub.label} (${sub.items.length} món)`)
            for (const item of sub.items) {
              const nameVi = resolveCatalogField(item, 'Ten_hang', 'vi') || String(item.Ma_hang || '')
              const nameEn = resolveCatalogField(item, 'Ten_hang', 'en')
              const enSuffix =
                nameEn && nameEn.toLowerCase() !== nameVi.toLowerCase() ? ` (${nameEn})` : ''
              const priceText = formatCatalogItemPrice(item)
              const unitText = String(item.Dvt || '').trim()
              const pricePart = priceText
                ? `${priceText}${unitText ? `/${unitText}` : ''}`
                : 'Liên hệ / Báo giá'
              const itemUrl = buildProductUrl(item, 'vi', cleanOrigin)
              lines.push(`- [${nameVi}${enSuffix}](${itemUrl}) — ${pricePart}`)
            }
          }
        } else {
          lines.push('')
          for (const item of cat.items || []) {
            const nameVi = resolveCatalogField(item, 'Ten_hang', 'vi') || String(item.Ma_hang || '')
            const nameEn = resolveCatalogField(item, 'Ten_hang', 'en')
            const enSuffix =
              nameEn && nameEn.toLowerCase() !== nameVi.toLowerCase() ? ` (${nameEn})` : ''
            const priceText = formatCatalogItemPrice(item)
            const unitText = String(item.Dvt || '').trim()
            const pricePart = priceText
              ? `${priceText}${unitText ? `/${unitText}` : ''}`
              : 'Liên hệ / Báo giá'
            const itemUrl = buildProductUrl(item, 'vi', cleanOrigin)
            lines.push(`- [${nameVi}${enSuffix}](${itemUrl}) — ${pricePart}`)
          }
        }
      }
    }
  }

  if (posts.length) {
    lines.push('')
    lines.push('## Bài viết Blog & Cẩm nang mới nhất (Published Articles)')
    lines.push('')
    const indexablePosts = posts.filter((p) => !String(p.Robots || '').toLowerCase().includes('noindex'))
    const limit = full ? 200 : 100
    for (const p of indexablePosts.slice(0, limit)) {
      const href = `${cleanOrigin}/blog/${encodeURIComponent(p.Slug)}`
      const desc = full
        ? p.Excerpt || p.SEO_Description || buildAutoExcerpt(p.Content_HTML, 160)
        : ''
      lines.push(desc ? `- [${p.Title}](${href}): ${desc}` : `- [${p.Title}](${href})`)
    }
  }

  lines.push('')
  lines.push('## Tài nguyên kỹ thuật cho công cụ tìm kiếm & AI')
  lines.push('')
  lines.push(`- [LLMs.txt (Tóm tắt định danh)](${cleanOrigin}/llms.txt)`)
  lines.push(`- [LLMs-full.txt (Toàn bộ bảng giá & FAQ)](${cleanOrigin}/llms-full.txt)`)
  lines.push(`- [Sitemap Index XML](${cleanOrigin}/sitemap_index.xml)`)
  lines.push(`- [Robots.txt](${cleanOrigin}/robots.txt)`)

  return new Response(lines.join('\n') + '\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

function shouldForceBrandRefresh(url) {
  const reqV = url.searchParams.get('v')
  if (!reqV || !cachedBrand) return false
  return reqV !== cachedBrand.version
}

function withSecurityHeaders(response, extraHeaders = null) {
  const headers = new Headers(response.headers)
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
  headers.set(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
  )
  if (extraHeaders && typeof extraHeaders === 'object') {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (v !== undefined && v !== null && v !== '') headers.set(k, String(v))
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

const STATIC_ASSET_EXT_RE =
  /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|avif|woff2?|ttf|eot|otf|json|xml|txt|pdf|xlsx?|csv|mp4|webm|mp3|wav|webmanifest)$/i

async function fetchSpaIndexHtml(origin, env) {
  const indexUrl = new URL('/index.html', origin)
  return env.ASSETS.fetch(new Request(indexUrl.toString(), { method: 'GET' }))
}

function finalizeHtmlResponse(request, response) {
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    })
  }
  return response
}

function rewritePageHtml(response, brand, origin, seoOverride = null) {
  const seoRobots = seoOverride?.robots || DEFAULT_INDEX_ROBOTS
  const extraHeaders = String(seoRobots).toLowerCase().includes('noindex')
    ? { 'X-Robots-Tag': 'noindex, nofollow' }
    : null
  if (typeof HTMLRewriter === 'undefined') return withSecurityHeaders(response, extraHeaders)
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
  const canonicalUrl = seoOverride?.canonical || `${origin}/vi`
  const ogType = seoOverride?.ogType || 'restaurant'
  const shareUrl = seoOverride?.image || defaultShareUrl
  const jsonLdObj = seoOverride?.jsonLd || buildSeoJsonLdGraph(brand, origin)
  const safeJsonLdStr = JSON.stringify(jsonLdObj).replace(/</g, '\\u003c')
  const noscriptHtml = seoOverride?.noscriptHtml || ''
  const articleMetaTags = [
    seoOverride?.articlePublishedTime
      ? `<meta property="article:published_time" content="${escapeHtml(seoOverride.articlePublishedTime)}" />`
      : '',
    seoOverride?.articleModifiedTime
      ? `<meta property="article:modified_time" content="${escapeHtml(seoOverride.articleModifiedTime)}" />`
      : '',
  ]
    .filter(Boolean)
    .join('\n  ')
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
        if (articleMetaTags) {
          el.after(`\n  ${articleMetaTags}`, { html: true })
        }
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
        el.setInnerContent(safeJsonLdStr, { html: true })
      },
    })

  const ssrShellHtml = unwrapNoscriptToSsrShell(noscriptHtml)
  if (ssrShellHtml) {
    rewriter = rewriter.on('div#app', {
      element(el) {
        el.setInnerContent(ssrShellHtml, { html: true })
      },
    })
  }

  return withSecurityHeaders(rewriter.transform(response), extraHeaders)
}

async function handleRequest(request, env, ctx) {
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

    // Early 404 for exploit/scanner probes (.env, .php, .git, wp-*, *.bak) — zero Firebase reads
    if (isBlockedProbePath(pathname)) {
      return new Response('Not Found', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      })
    }

    if (pathname === '/sitemap.xsl') {
      return new Response(buildSitemapXsl(), {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
        },
      })
    }

    // Dynamic GEO / AI Knowledge Endpoints (/llms.txt & /llms-full.txt)
    if (pathname === '/llms.txt' || pathname === '/llms-full.txt') {
      const forceRefresh = url.searchParams.has('refresh')
      const [brand, catalogData, blogData] = await Promise.all([
        getLiveBrandConfig(env, forceRefresh),
        getLiveCatalogData(env, forceRefresh),
        getLiveBlogData(env, forceRefresh),
      ])
      return buildDynamicLlmsTxtResponse(brand, catalogData, blogData, url.origin, {
        full: pathname === '/llms-full.txt',
      })
    }

    // Dynamic XML Sitemap Index & Sub-sitemaps (with hreflang & <image:image>)
    if (pathname === '/sitemap_index.xml' || pathname === '/sitemap.xml') {
      return buildSitemapIndexResponse(url.origin)
    }

    if (pathname === '/page-sitemap.xml') {
      return buildPageSitemapResponse(url.origin)
    }

    if (pathname === '/category-sitemap.xml') {
      const forceRefresh = url.searchParams.has('refresh')
      const [blogData, catalogData] = await Promise.all([
        getLiveBlogData(env, forceRefresh),
        getLiveCatalogData(env, forceRefresh),
      ])
      return buildCategorySitemapResponse(blogData, catalogData, url.origin)
    }

    if (pathname === '/product-sitemap.xml') {
      const catalogData = await getLiveCatalogData(env, url.searchParams.has('refresh'))
      return buildProductSitemapResponse(catalogData, url.origin)
    }

    if (pathname === '/post-sitemap.xml') {
      const blogData = await getLiveBlogData(env, url.searchParams.has('refresh'))
      return buildPostSitemapResponse(blogData, url.origin)
    }

    if (pathname === '/feed-sitemap.xml') {
      const feedData = await getLiveFeedData(env, url.searchParams.has('refresh'))
      return buildFeedSitemapResponse(feedData, url.origin)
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
      // Serve real static files directly (except root '/' which always receives dynamic SSR)
      if (pathname !== '/') {
        const directAsset = await env.ASSETS.fetch(request)
        const directCt = String(directAsset.headers.get('Content-Type') || '').toLowerCase()
        if (directAsset.ok && !directCt.includes('text/html')) {
          return directAsset
        }
        if (STATIC_ASSET_EXT_RE.test(pathname)) {
          return new Response('Not Found', {
            status: 404,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'public, max-age=300',
            },
          })
        }
      }

      if (request.method === 'GET' || request.method === 'HEAD') {
        const assetRes = await fetchSpaIndexHtml(url.origin, env)
        const contentType = String(assetRes.headers.get('Content-Type') || '')
        if (!assetRes.ok || !contentType.includes('text/html')) {
          return assetRes
        }

        // Private / Admin / Login / CRM routes -> serve SPA shell with strict noindex + X-Robots-Tag
        if (
          pathname === '/admin' ||
          pathname.startsWith('/admin/') ||
          pathname === '/login' ||
          pathname === '/crm' ||
          pathname.startsWith('/crm/')
        ) {
          const brand = await getLiveBrandConfig(env)
          return finalizeHtmlResponse(
            request,
            rewritePageHtml(assetRes, brand, url.origin, {
              lang: 'vi',
              title: `Quản trị hệ thống - ${brand.siteName}`,
              description: `Khu vực quản trị nội bộ ${brand.siteName}.`,
              robots: 'noindex, nofollow',
              canonical: `${url.origin}${pathname}`,
              ogType: 'website',
            }),
          )
        }

        // About (/gioi-thieu) & Contact (/lien-he) Entity Pages SSR SEO (NAP + LocalBusiness + FAQPage synced with visible SSR HTML)
        if (pathname === '/gioi-thieu' || pathname === '/lien-he') {
          const [brand, catalog] = await Promise.all([
            getLiveBrandConfig(env),
            getLiveCatalogData(env),
          ])
          const isContact = pathname === '/lien-he'
          const totalLabel = catalog.items.length > 0 ? `${catalog.items.length}+` : '320+'
          const pageCanonical = `${url.origin}${pathname}`
          const pageTitle = isContact
            ? fitSeoTitle(
                [`Liên Hệ ${brand.siteName} Chính Chủ 24/24 Tại Manila`, `Liên Hệ ${brand.siteName} Manila`],
                `Liên Hệ ${brand.siteName}`,
                '',
                60,
              )
            : fitSeoTitle(
                [`Giới Thiệu ${brand.siteName} - Bếp Ẩm Thực Việt 24/24`, `Giới Thiệu ${brand.siteName}`],
                `Giới Thiệu ${brand.siteName}`,
                '',
                60,
              )
          const pageDesc = isContact
            ? `Thông tin liên hệ chính chủ ${brand.siteName} tại Manila, Pasay, Makati: đặt món 24/24, địa chỉ, Telegram @sakitchen7777, Facebook và xác minh uy tín.`
            : `Tìm hiểu về ${brand.siteName} (SA Bếp) — hệ thống bếp ẩm thực Việt Nam trực tuyến 24/24 tại Metro Manila với ${totalLabel} món Việt, menu 5 ngôn ngữ & đi chợ hộ.`
          const entityFaqs = isContact
            ? [
                {
                  q: `Làm sao đặt món nhanh nhất tại ${brand.siteName}?`,
                  a: `Bạn có thể đặt trực tiếp trên menu online tại sakitchen.shop (hỗ trợ 5 ngôn ngữ và đặt đơn nhóm tách bill) hoặc nhắn trực tiếp Telegram chính chủ @sakitchen7777 để được xác nhận ngay 24/24.`,
                },
                {
                  q: `${brand.siteName} giao đồ ăn ở những khu vực nào tại Manila?`,
                  a: `${brand.siteName} giao nhanh 24/24 tại Pasay, Makati, Malate, BGC, Parañaque và toàn khu vực Metro Manila. Miễn phí giao hàng (freeship) khu vực Pasay & Makati cho đơn từ 2.700P.`,
                },
                {
                  q: `Làm thế nào kiểm tra kênh liên hệ & STK chính chủ của ${brand.siteName}?`,
                  a: `Bạn có thể kiểm tra trực tiếp danh thiếp xác minh chính chủ của ${brand.siteName} trên CheckLuaDao.online và chỉ giao dịch qua các kênh niêm yết công khai tại trang Liên hệ này.`,
                },
              ]
            : [
                {
                  q: `${brand.siteName} phục vụ những món ăn và dịch vụ nào?`,
                  a: `${brand.siteName} phục vụ hơn ${totalLabel} món Việt chuẩn vị quê nhà: cơm văn phòng (từ 280P), bún, phở, cháo đêm, bánh cuốn, lẩu Việt, hải sản, món nhậu, đồ tần thuốc bắc và dịch vụ đi chợ hộ 24/24 (chốt đơn trước 23:00 mỗi đêm).`,
                },
                {
                  q: `Website ${brand.siteName} hỗ trợ những ngôn ngữ nào?`,
                  a: `Thực đơn trực tuyến hỗ trợ đầy đủ 5 ngôn ngữ: Tiếng Việt (/vi), English (/en), 中文 (/zh-CN), Filipino (/fil) và 한국어 (/ko), giúp khách Việt và bạn bè quốc tế dễ dàng đặt món.`,
                },
                {
                  q: `${brand.siteName} có hỗ trợ đặt đơn nhóm cho văn phòng không?`,
                  a: `Có. Tính năng Đặt đơn nhóm (Group Order) trên sakitchen.shop cho phép mỗi thành viên tự chọn món bằng điện thoại riêng và tự động tách bill từng người cực tiện lợi.`,
                },
              ]
          const baseGraph = buildSeoJsonLdGraph(brand, url.origin)
          const entityJsonLd = {
            '@context': 'https://schema.org',
            '@graph': [
              ...(baseGraph['@graph'] || []),
              {
                '@type': isContact ? 'ContactPage' : 'AboutPage',
                '@id': `${pageCanonical}#webpage`,
                url: pageCanonical,
                name: pageTitle,
                description: pageDesc,
                inLanguage: 'vi',
                isPartOf: { '@id': `${url.origin}/#website` },
                about: { '@id': `${url.origin}/#restaurant` },
              },
              {
                '@type': 'BreadcrumbList',
                '@id': `${pageCanonical}#breadcrumb`,
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: brand.siteName, item: `${url.origin}/vi` },
                  { '@type': 'ListItem', position: 2, name: isContact ? 'Liên hệ' : 'Giới thiệu', item: pageCanonical },
                ],
              },
              {
                '@type': 'FAQPage',
                '@id': `${pageCanonical}#faq`,
                mainEntity: entityFaqs.map((f) => ({
                  '@type': 'Question',
                  name: f.q,
                  acceptedAnswer: { '@type': 'Answer', text: f.a },
                })),
              },
            ],
          }
          const entityServicesHtml = isContact
            ? ''
            : `<section><h2>Dịch vụ &amp; Thực đơn ${escapeHtml(totalLabel)} món chuẩn vị Việt</h2>` +
              `<ul>` +
              `<li><strong>Cơm văn phòng &amp; Bún cháo 24/24:</strong> Phục vụ liên tục ngày đêm từ 280P: cơm sườn, cơm ba chỉ cháy cạnh, bún bò, cháo đêm, bánh cuốn nóng hổi.</li>` +
              `<li><strong>Lẩu, Hải sản &amp; Tiệc nhậu tại nhà:</strong> Đặt tiệc lẩu Việt, gà ngon, vịt, hải sản tươi sống và đồ tần thuốc bắc giao tận nơi tại Pasay, Makati, BGC, Malate.</li>` +
              `<li><strong>Menu 5 ngôn ngữ &amp; Đặt đơn nhóm:</strong> Hỗ trợ Tiếng Việt, English, 中文, Filipino và 한국어; đặt đơn nhóm tự động tách bill theo từng thành viên.</li>` +
              `<li><strong>Đi chợ hộ &amp; Tạp hóa Việt Nam:</strong> Thực phẩm tươi sống 100% đi chợ mỗi ngày (đặt trước 23:00), freeship Pasay &amp; Makati cho đơn từ 2.700P.</li>` +
              `</ul></section>`
          const entityChannelsHtml =
            `<section><h2>Hệ thống kênh chính chủ ${escapeHtml(brand.siteName)}</h2><ul>` +
            `<li><a href="https://t.me/sakitchen7777">Telegram Đặt Món Chính Chủ (@sakitchen7777)</a></li>` +
            `<li><a href="https://t.me/sakitchenmanila">Telegram Channel SA KITCHEN (@sakitchenmanila)</a></li>` +
            `<li><a href="https://www.facebook.com/sakitchen7777/">Fanpage Facebook Chính Chủ (SA Bếp)</a></li>` +
            `<li><a href="https://www.tiktok.com/@sakitchen7777">TikTok SA KITCHEN (@sakitchen7777)</a></li>` +
            `<li><a href="https://www.checkluadao.online/shops/-P6YqC6_2dnzVXOk1UkM">Xác minh uy tín chính chủ trên CheckLuaDao.online</a></li>` +
            `</ul></section>`
          const entityFaqHtml =
            `<section><h2>Câu hỏi thường gặp</h2>` +
            entityFaqs
              .map((f) => `<article><h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p></article>`)
              .join('') +
            `</section>`
          const entityNoscript =
            `<noscript id="sa-ssr-entity"><main>` +
            `<nav><a href="${escapeHtml(`${url.origin}/vi`)}">${escapeHtml(brand.siteName)}</a> / <span>${isContact ? 'Liên hệ' : 'Giới thiệu'}</span></nav>` +
            `<h1>${escapeHtml(pageTitle)}</h1>` +
            `<p>${escapeHtml(pageDesc)}</p>` +
            `<section><h2>Thông tin định danh chính thức (NAP)</h2><ul>` +
            `<li><strong>Tên thương hiệu:</strong> ${escapeHtml(brand.siteName)} (SA Bếp)</li>` +
            `<li><strong>Khu vực phục vụ:</strong> ${escapeHtml(brand.shopAddress || 'Manila · Pasay · Makati, Philippines')}</li>` +
            `<li><strong>Giờ hoạt động:</strong> Mở cửa 24/24 tất cả các ngày trong tuần (Đi chợ hộ chốt trước 23:00 mỗi đêm)</li>` +
            (brand.shopPhone ? `<li><strong>Hotline:</strong> ${escapeHtml(brand.shopPhone)}</li>` : '') +
            (brand.shopEmail ? `<li><strong>Email:</strong> ${escapeHtml(brand.shopEmail)}</li>` : '') +
            `<li><strong>Ưu đãi giao hàng:</strong> Freeship Pasay &amp; Makati cho đơn từ 2.700P</li>` +
            `</ul></section>` +
            entityServicesHtml +
            entityChannelsHtml +
            entityFaqHtml +
            `<p><a href="${escapeHtml(`${url.origin}/vi`)}">Thực đơn ${escapeHtml(totalLabel)} món</a> | <a href="${escapeHtml(`${url.origin}/blog`)}">Blog</a> | <a href="${escapeHtml(`${url.origin}/bang-tin`)}">Bảng tin</a> | <a href="${escapeHtml(`${url.origin}${isContact ? '/gioi-thieu' : '/lien-he'}`)}">${isContact ? 'Giới thiệu' : 'Liên hệ'}</a></p>` +
            `</main></noscript>`

          return finalizeHtmlResponse(
            request,
            rewritePageHtml(assetRes, brand, url.origin, {
              lang: 'vi',
              ogLocale: 'vi_VN',
              title: pageTitle,
              description: pageDesc,
              canonical: pageCanonical,
              ogType: 'website',
              jsonLd: entityJsonLd,
              noscriptHtml: entityNoscript,
            }),
          )
        }

        // Welcome Landing Page (/welcome) dedicated SSR SEO (distinct title from /gioi-thieu & homepage)
        if (pathname === '/welcome') {
          const [brand, catalog] = await Promise.all([
            getLiveBrandConfig(env),
            getLiveCatalogData(env),
          ])
          const totalLabel = catalog.items.length > 0 ? `${catalog.items.length}+` : '320+'
          const welcomeTitle = fitSeoTitle(
            [
              `${brand.siteName} Manila — Đặt Món Việt 24/24 & Đi Chợ Hộ`,
              `${brand.siteName} Manila — Đặt Món Việt 24/24`,
            ],
            `${brand.siteName} Manila`,
            '',
            60,
          )
          const welcomeDesc = `Đặt món Việt 24/24 tại Manila, Pasay, Makati với ${brand.siteName}: thực đơn ${totalLabel} món cơm văn phòng, lẩu, món nhậu & đi chợ hộ tươi sống, freeship từ 2.700P.`
          const welcomeCanonical = `${url.origin}/welcome`
          const welcomeJsonLd = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebPage',
                '@id': `${welcomeCanonical}#webpage`,
                url: welcomeCanonical,
                name: welcomeTitle,
                description: welcomeDesc,
                inLanguage: 'vi',
                isPartOf: { '@id': `${url.origin}/#website` },
                about: { '@id': `${url.origin}/#restaurant` },
              },
              {
                '@type': 'BreadcrumbList',
                '@id': `${welcomeCanonical}#breadcrumb`,
                itemListElement: [
                  {
                    '@type': 'ListItem',
                    position: 1,
                    name: brand.siteName,
                    item: `${url.origin}/vi`,
                  },
                  {
                    '@type': 'ListItem',
                    position: 2,
                    name: 'Chào mừng',
                    item: welcomeCanonical,
                  },
                ],
              },
            ],
          }
          const welcomeNoscript =
            `<noscript id="sa-ssr-welcome"><main>` +
            `<h1>${escapeHtml(brand.siteName)} — Cơm Văn Phòng · Món Nhậu · Tạp Hóa · Đi Chợ Hộ</h1>` +
            `<p>${escapeHtml(welcomeDesc)}</p>` +
            `<p><a href="${escapeHtml(`${url.origin}/vi`)}">Xem thực đơn ${escapeHtml(totalLabel)} món &amp; đặt món 24/24</a> | <a href="${escapeHtml(`${url.origin}/gioi-thieu`)}">Giới thiệu</a> | <a href="${escapeHtml(`${url.origin}/lien-he`)}">Liên hệ</a> | <a href="${escapeHtml(`${url.origin}/blog`)}">Blog ẩm thực</a></p>` +
            `</main></noscript>`
          return finalizeHtmlResponse(
            request,
            rewritePageHtml(assetRes, brand, url.origin, {
              lang: 'vi',
              ogLocale: 'vi_VN',
              title: welcomeTitle,
              description: welcomeDesc,
              canonical: welcomeCanonical,
              ogType: 'website',
              jsonLd: welcomeJsonLd,
              noscriptHtml: welcomeNoscript,
            }),
          )
        }

        // NewsFeed (/bang-tin & /bang-tin/:postId) SSR OpenGraph + JSON-LD + Noscript SEO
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
              const ogTitle = fitSeoTitle(
                [
                  snippet ? `${snippet} - ${brand.siteName}` : '',
                  `Bảng tin & Feedback - ${brand.siteName}`,
                ],
                snippet || 'Bảng tin & Feedback',
                ` - ${brand.siteName}`,
                60,
              )
              const ogDesc = snippet
                ? snippet.slice(0, 160)
                : `Hình ảnh thực tế và phản hồi khách hàng tại ${brand.siteName}.`
              const firstImg = Array.isArray(feedItem.Images) && feedItem.Images[0] ? String(feedItem.Images[0]).trim() : ''
              const feedCanonical = `${url.origin}/bang-tin/${encodeURIComponent(rawPostId)}`
              const feedPostJsonLd = {
                '@context': 'https://schema.org',
                '@graph': [
                  {
                    '@type': 'SocialMediaPosting',
                    '@id': `${feedCanonical}#post`,
                    url: feedCanonical,
                    headline: ogTitle,
                    articleBody: snippet || ogDesc,
                    ...(firstImg ? { image: [firstImg] } : {}),
                    datePublished: new Date(feedItem.Created_at || Date.now()).toISOString(),
                    inLanguage: 'vi',
                    author: { '@type': 'Organization', name: brand.siteName, url: `${url.origin}/` },
                  },
                  {
                    '@type': 'BreadcrumbList',
                    '@id': `${feedCanonical}#breadcrumb`,
                    itemListElement: [
                      { '@type': 'ListItem', position: 1, name: brand.siteName, item: `${url.origin}/vi` },
                      { '@type': 'ListItem', position: 2, name: 'Bảng tin', item: `${url.origin}/bang-tin` },
                      { '@type': 'ListItem', position: 3, name: ogTitle, item: feedCanonical },
                    ],
                  },
                ],
              }
              const feedPostNoscript =
                `<noscript id="sa-ssr-feed-post"><article>` +
                `<nav><a href="${escapeHtml(`${url.origin}/vi`)}">${escapeHtml(brand.siteName)}</a> / <a href="${escapeHtml(`${url.origin}/bang-tin`)}">Bảng tin</a></nav>` +
                `<h1>${escapeHtml(ogTitle)}</h1>` +
                (firstImg ? `<img src="${escapeHtml(firstImg)}" alt="${escapeHtml(ogTitle)}" />` : '') +
                `<p>${escapeHtml(snippet || ogDesc)}</p>` +
                `</article></noscript>`
              return finalizeHtmlResponse(
                request,
                rewritePageHtml(assetRes, brand, url.origin, {
                  lang: 'vi',
                  ogLocale: 'vi_VN',
                  title: ogTitle,
                  description: ogDesc,
                  canonical: feedCanonical,
                  ogType: 'article',
                  articlePublishedTime: new Date(feedItem.Created_at || Date.now()).toISOString(),
                  articleModifiedTime: new Date(
                    feedItem.Updated_at || feedItem.Created_at || Date.now(),
                  ).toISOString(),
                  image: firstImg ? toShareImageAssetUrl(firstImg) : '',
                  jsonLd: feedPostJsonLd,
                  noscriptHtml: feedPostNoscript,
                }),
              )
            }
          }

          const feedListTitle = `Bảng Tin & Nhật Ký Bếp - ${brand.siteName}`
          const feedListDesc = `Hình ảnh món ăn thực tế mỗi ngày, ưu đãi mới và phản hồi từ khách hàng đã đặt món 24/24 tại ${brand.siteName} Manila.`
          const feedListCanonical = `${url.origin}/bang-tin`
          const feedListJsonLd = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'CollectionPage',
                '@id': `${feedListCanonical}#collection`,
                url: feedListCanonical,
                name: feedListTitle,
                description: feedListDesc,
                inLanguage: 'vi',
                isPartOf: { '@id': `${url.origin}/#website` },
              },
              {
                '@type': 'BreadcrumbList',
                '@id': `${feedListCanonical}#breadcrumb`,
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: brand.siteName, item: `${url.origin}/vi` },
                  { '@type': 'ListItem', position: 2, name: 'Bảng tin', item: feedListCanonical },
                ],
              },
            ],
          }
          const feedListNoscript =
            `<noscript id="sa-ssr-feed-list"><main>` +
            `<h1>${escapeHtml(feedListTitle)}</h1>` +
            `<p>${escapeHtml(feedListDesc)}</p>` +
            `<p><a href="${escapeHtml(`${url.origin}/vi`)}">Xem thực đơn đặt món 24/24</a> | <a href="${escapeHtml(`${url.origin}/blog`)}">Blog ẩm thực</a></p>` +
            `</main></noscript>`

          return rewritePageHtml(assetRes, brand, url.origin, {
            lang: 'vi',
            ogLocale: 'vi_VN',
            title: feedListTitle,
            description: feedListDesc,
            canonical: feedListCanonical,
            ogType: 'website',
            jsonLd: feedListJsonLd,
            noscriptHtml: feedListNoscript,
          })
        }

        // Blog List SSR SEO (+ 301 redirect legacy /blog?cat=slug -> clean Silo /blog/danh-muc/slug)
        if (pathname === '/blog') {
          const legacyCat = String(url.searchParams.get('cat') || '').trim()
          if (legacyCat) {
            return Response.redirect(
              `${url.origin}/blog/danh-muc/${encodeURIComponent(legacyCat)}`,
              301,
            )
          }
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

        // Blog Category Silo SSR SEO (/blog/danh-muc/:categorySlug)
        if (pathname.startsWith('/blog/danh-muc/')) {
          const rawCatSlug = decodeURIComponent(pathname.slice('/blog/danh-muc/'.length))
            .split('/')[0]
            .trim()
          const [brand, blogData] = await Promise.all([
            getLiveBrandConfig(env),
            getLiveBlogData(env),
          ])
          const catPosts = (blogData.posts || []).filter((p) => p.Category_Slug === rawCatSlug)
          const matchedCat =
            (blogData.categories || []).find((c) => c.Slug === rawCatSlug) ||
            (catPosts.length > 0
              ? {
                  Name: catPosts[0].Category_Name || rawCatSlug,
                  Slug: rawCatSlug,
                  Description: '',
                }
              : null)

          if (matchedCat) {
            const catTitle = fitSeoTitle(
              [`${matchedCat.Name} - Blog ${brand.siteName}`, `${matchedCat.Name} - ${brand.siteName}`],
              matchedCat.Name,
              ` - ${brand.siteName}`,
              60,
            )
            const catDesc =
              matchedCat.Description ||
              `Tổng hợp bài viết chuyên mục ${matchedCat.Name} tại ${brand.siteName} Manila, Philippines.`
            const catCanonical = `${url.origin}/blog/danh-muc/${encodeURIComponent(matchedCat.Slug)}`
            return rewritePageHtml(assetRes, brand, url.origin, {
              lang: 'vi',
              ogLocale: 'vi_VN',
              title: catTitle,
              description: catDesc,
              canonical: catCanonical,
              ogType: 'website',
              jsonLd: buildBlogCategoryJsonLd(matchedCat, catPosts, brand, url.origin),
              noscriptHtml: buildNoscriptBlogCategoryHtml(matchedCat, catPosts, brand, url.origin),
            })
          }

          const notFoundRes = new Response(assetRes.body, {
            status: 404,
            headers: assetRes.headers,
          })
          return rewritePageHtml(notFoundRes, brand, url.origin, {
            title: `Không tìm thấy chuyên mục - ${brand.siteName}`,
            description: `Chuyên mục bài viết không tồn tại trên ${brand.siteName}.`,
            robots: 'noindex, nofollow',
            canonical: `${url.origin}/blog`,
            ogType: 'website',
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
            const publishedIso = new Date(
              post.Published_at || post.Created_at || Date.now(),
            ).toISOString()
            const modifiedIso = new Date(
              post.Updated_at || post.Published_at || post.Created_at || Date.now(),
            ).toISOString()
            return finalizeHtmlResponse(
              request,
              rewritePageHtml(assetRes, brand, url.origin, {
                title: postTitle,
                description: postDesc,
                keywords: postKeywords,
                robots: toRobotsMetaContent(post.Robots),
                canonical: postCanonical,
                ogType: 'article',
                articlePublishedTime: publishedIso,
                articleModifiedTime: modifiedIso,
                image: post.Featured_Image ? toShareImageAssetUrl(post.Featured_Image) : '',
                jsonLd: buildBlogJsonLd(post, brand, url.origin),
                noscriptHtml: buildNoscriptBlogPostHtml(post, brand, url.origin, blogData),
              }),
            )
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

        // Unknown top-level HTML paths -> true HTTP 404 + noindex (eliminates Soft 404 while Vue gracefully recovers for users)
        const brand = await getLiveBrandConfig(env)
        const notFoundRes = new Response(assetRes.body, {
          status: 404,
          headers: assetRes.headers,
        })
        return finalizeHtmlResponse(
          request,
          rewritePageHtml(notFoundRes, brand, url.origin, {
            lang: 'vi',
            title: `Không tìm thấy trang - ${brand.siteName}`,
            description: `Trang bạn tìm không tồn tại trên ${brand.siteName}.`,
            robots: 'noindex, nofollow',
            canonical: `${url.origin}/vi`,
            ogType: 'website',
          }),
        )
      }
      return new Response('Method Not Allowed', { status: 405 })
    }

  return new Response('Not Found', { status: 404 })
}

export default {
  async fetch(request, env, ctx) {
    const res = await handleRequest(request, env, ctx)
    if (request.method === 'HEAD' && res?.body) {
      return new Response(null, {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      })
    }
    return res
  },
}
