// Shared WordPress-style Blog SEO, Auto-TOC, HTML Sanitizer & JSON-LD helpers
// Zero browser-only dependencies — safe for both Vue frontend & Cloudflare Worker!

import { toOptimizedImageUrl } from './brandAssets.js'

export const DEFAULT_TOC_TITLE = 'Mục lục bài viết'
export const DEFAULT_TOC_COUNT_LABEL = 'mục'

export const DEFAULT_SIDEBAR_FEATURED_TITLE = 'Bài viết nổi bật'
export const DEFAULT_SIDEBAR_MENU_TITLE = 'Thực đơn nổi bật 24/24'
export const DEFAULT_SIDEBAR_MENU_CTA_TEXT = 'Đặt món 24/24 ngay'
export const DEFAULT_SIDEBAR_MENU_CTA_SUB = 'Freeship Pasay & Makati từ 2.700P'
export const DEFAULT_SIDEBAR_CATEGORIES_TITLE = 'Chuyên mục Blog'
export const DEFAULT_SIDEBAR_MINI_TOC_TITLE = 'Trong bài viết này'
export const DEFAULT_SIDEBAR_STICKY_CTA_TITLE = 'Thèm món Việt chuẩn vị 24/24?'
export const DEFAULT_SIDEBAR_STICKY_CTA_DESC = 'Freeship Pasay & Makati từ 2.700P · Giao nhanh tận nơi'
export const DEFAULT_SIDEBAR_STICKY_CTA_BTN_TEXT = 'Đặt món 24/24 ngay'
export const DEFAULT_SIDEBAR_STICKY_CTA_BTN_URL = '/vi'
export const DEFAULT_SIDEBAR_STICKY_CTA_SEC_TEXT = 'Liên hệ bếp chính chủ'
export const DEFAULT_SIDEBAR_STICKY_CTA_SEC_URL = '/lien-he'

export function slugifyVi(raw = '') {
  return String(raw || '')
    .trim()
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function normalizeCompareVi(raw = '') {
  return String(raw || '')
    .trim()
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

export function escapeHtml(raw = '') {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function decodeBasicHtmlEntities(raw = '') {
  return String(raw || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code)
      return Number.isFinite(n) ? String.fromCharCode(n) : ''
    })
}

export function stripHtmlToText(html = '') {
  const withoutBlocks = String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|br|figure|figcaption)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return decodeBasicHtmlEntities(withoutBlocks).replace(/\s+/g, ' ').trim()
}

export function countWords(html = '') {
  const text = stripHtmlToText(html)
  if (!text) return 0
  return text.split(/\s+/).filter(Boolean).length
}

export function estimateReadingMinutes(html = '') {
  const words = countWords(html)
  return Math.max(1, Math.ceil(words / 220))
}

export function sanitizeBlogHtml(html = '') {
  let clean = String(html || '')
  // Remove dangerous elements completely
  clean = clean.replace(/<(script|style|iframe|object|embed|form|textarea|select|button)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
  clean = clean.replace(/<(script|style|iframe|object|embed|input|meta|link|base)\b[^>]*\/?>/gi, '')
  // Strip inline event handlers (onclick, onerror, onload, etc.)
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  // Neutralize javascript: / vbscript: / data:text/html links & sources
  clean = clean.replace(
    /\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi,
    '$1="#"',
  )
  clean = clean.replace(
    /\b(href|src)\s*=\s*(?:javascript|vbscript):[^\s>]+/gi,
    '$1="#"',
  )
  return clean.trim()
}

export function normalizeTocCustomLabels(raw) {
  let obj = raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      obj = JSON.parse(raw)
    } catch {
      obj = {}
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
  const clean = {}
  for (const [k, v] of Object.entries(obj)) {
    const key = String(k || '').trim()
    const val = String(v ?? '').trim()
    if (!key || /[.$#[\]/]/.test(key) || !val) continue
    clean[key] = val
  }
  return clean
}

export function normalizeTocHiddenIds(raw) {
  let list = raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      list = JSON.parse(raw)
    } catch {
      list = raw.split(',').map((x) => x.trim())
    }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    list = Object.values(raw)
  }
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const clean = []
  for (const item of list) {
    const id = String(item || '').trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    clean.push(id)
  }
  return clean
}

export function formatTocCountBadge(count, countLabel = DEFAULT_TOC_COUNT_LABEL, showCount = true) {
  if (!showCount) return ''
  const num = Number(count || 0)
  if (!Number.isFinite(num) || num <= 0) return ''
  const label = String(countLabel ?? '').trim() || DEFAULT_TOC_COUNT_LABEL
  if (label.includes('{n}')) {
    return label.replace(/\{n\}/g, String(num))
  }
  return `${num} ${label}`
}

/**
 * Easy Table of Contents (WordPress-style) processor:
 * Scans <h2>, <h3>, <h4> tags, injects unique clean Vietnamese slug `id="..."`
 * anchors, and builds a hierarchical numbered TOC (`1.`, `1.1.`, `2.`).
 * Supports optional custom TOC labels (`customLabels`) and hidden heading IDs (`hiddenIds`).
 *
 * @param {string} html
 * @param {{ maxLevel?: number, customLabels?: Record<string, string>, hiddenIds?: string[] }} [options]
 * @returns {{ htmlWithIds: string, tocItems: Array<{ id: string, level: number, text: string, originalText: string, customText: string, number: string, hidden: boolean }>, allTocItems: Array<{ id: string, level: number, text: string, originalText: string, customText: string, number: string, hidden: boolean }> }}
 */
export function extractTocAndInjectHeadingIds(html = '', options = {}) {
  const rawMax = Number(options.maxLevel)
  const maxLevel = rawMax === 2 || rawMax === 3 || rawMax === 4 ? rawMax : 3
  const customLabels = normalizeTocCustomLabels(options.customLabels)
  const hiddenSet = new Set(normalizeTocHiddenIds(options.hiddenIds))
  const usedIds = new Map()
  const tocItems = []
  const allTocItems = []

  let c2 = 0
  let c3 = 0
  let c4 = 0
  let fallbackIndex = 0

  const htmlWithIds = String(html || '').replace(
    /<h([2-4])(\b[^>]*)>([\s\S]*?)<\/h\1>/gi,
    (fullMatch, levelStr, rawAttrs, innerHtml) => {
      const level = Number(levelStr)
      const plainText = stripHtmlToText(innerHtml)
      if (!plainText) return fullMatch

      fallbackIndex += 1
      const baseSlug = slugifyVi(plainText) || `muc-${fallbackIndex}`
      const seenCount = usedIds.get(baseSlug) || 0
      usedIds.set(baseSlug, seenCount + 1)
      const uniqueId = seenCount === 0 ? baseSlug : `${baseSlug}-${seenCount + 1}`

      // Strip any existing id attribute before injecting clean id
      const attrsWithoutId = String(rawAttrs || '').replace(
        /\s+id\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
        '',
      )

      if (level <= maxLevel) {
        const hidden = hiddenSet.has(uniqueId)
        const customText = customLabels[uniqueId] || ''
        const displayText = customText || plainText
        let number = ''

        if (!hidden) {
          if (level === 2) {
            c2 += 1
            c3 = 0
            c4 = 0
            number = `${c2}`
          } else if (level === 3) {
            if (c2 === 0) c2 = 1
            c3 += 1
            c4 = 0
            number = `${c2}.${c3}`
          } else {
            if (c2 === 0) c2 = 1
            if (c3 === 0) c3 = 1
            c4 += 1
            number = `${c2}.${c3}.${c4}`
          }
        }

        const entry = {
          id: uniqueId,
          level,
          text: displayText,
          originalText: plainText,
          customText,
          number,
          hidden,
        }

        allTocItems.push(entry)
        if (!hidden) {
          tocItems.push(entry)
        }
      }

      return `<h${level} id="${uniqueId}"${attrsWithoutId}>${innerHtml}</h${level}>`
    },
  )

  return { htmlWithIds, tocItems, allTocItems }
}

export function wrapResponsiveTables(html = '') {
  return String(html || '').replace(
    /(<table\b[^>]*>[\s\S]*?<\/table>)/gi,
    '<div class="blog-table-scroll">$1</div>',
  )
}

/**
 * Full render pipeline for BlogDetail & SSR:
 * 1) Sanitize unsafe HTML
 * 2) Inject heading slug IDs & extract numbered Auto TOC
 * 3) Upgrade <img ... data-caption="..."> into semantic <figure><img ...><figcaption>...</figcaption></figure>
 * 4) Wrap <table> in horizontal-scroll container for mobile safety
 */
export function renderBlogArticleHtml(rawHtml = '', options = {}) {
  const safeHtml = sanitizeBlogHtml(rawHtml)
  const { htmlWithIds, tocItems, allTocItems } = extractTocAndInjectHeadingIds(safeHtml, options)

  const htmlWithFigures = htmlWithIds.replace(/<img\b([^>]*?)>/gi, (fullTag, rawAttrs) => {
    const capMatch = rawAttrs.match(/\bdata-caption\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    const caption = decodeBasicHtmlEntities((capMatch?.[1] ?? capMatch?.[2] ?? '').trim())
    let nextAttrs = rawAttrs.replace(/\bsrc\s*=\s*(["'])([^"']+)\1/i, (m, q, srcUrl) => {
      const opt = toOptimizedImageUrl(srcUrl, { width: 1200, crop: 'limit', quality: 'auto' })
      return opt ? `src=${q}${opt}${q}` : m
    })
    if (!/\bloading\s*=/i.test(nextAttrs)) nextAttrs = ` loading="lazy"${nextAttrs}`
    if (!/\bdecoding\s*=/i.test(nextAttrs)) nextAttrs = ` decoding="async"${nextAttrs}`
    const imgTag = `<img${nextAttrs}>`
    if (!caption) return imgTag
    return `<figure class="blog-figure">${imgTag}<figcaption class="blog-figcaption">${escapeHtml(caption)}</figcaption></figure>`
  })

  const html = wrapResponsiveTables(htmlWithFigures)
  return { html, tocItems, allTocItems }
}

export function parseTags(raw) {
  const list = Array.isArray(raw)
    ? raw
    : String(raw || '')
        .split(',')
        .map((x) => x.trim())
  const seen = new Set()
  const result = []
  for (const item of list) {
    const clean = String(item || '').trim()
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean)
  }
  return result
}

export function normalizeBlogStatus(val) {
  const s = String(val || '').trim().toLowerCase()
  if (s === 'published' || s === 'draft' || s === 'hidden') return s
  return 'draft'
}

export function normalizeRobots(val) {
  const s = String(val || '').trim().toLowerCase()
  if (s.includes('noindex')) return 'noindex, nofollow'
  return 'index, follow'
}

export function toRobotsMetaContent(val) {
  if (normalizeRobots(val).includes('noindex')) return 'noindex, nofollow'
  return 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
}

export function normalizeTocMaxLevel(val) {
  const num = Number(val)
  if (num === 2 || num === 3 || num === 4) return num
  return 3
}

function toBool(val, fallback = true) {
  if (val === undefined || val === null || val === '') return fallback
  if (typeof val === 'boolean') return val
  const s = String(val).trim().toLowerCase()
  if (s === 'false' || s === '0' || s === 'no' || s === 'off') return false
  if (s === 'true' || s === '1' || s === 'yes' || s === 'on') return true
  return fallback
}

export function normalizeSidebarFeaturedMode(val) {
  const s = String(val || '').trim().toLowerCase()
  if (s === 'auto' || s === 'manual' || s === 'hidden') return s
  return 'global'
}

export function normalizeSidebarBlockMode(val) {
  const s = String(val || '').trim().toLowerCase()
  if (s === 'custom' || s === 'hidden') return s
  return 'global'
}

export function normalizePostSidebarOverride(post = {}) {
  const raw =
    post?.Sidebar_Override && typeof post.Sidebar_Override === 'object' ? post.Sidebar_Override : {}

  const layoutRaw = String(raw.layout || '').trim().toLowerCase()
  const layout = layoutRaw === 'show' || layoutRaw === 'hide' ? layoutRaw : 'global'

  // Backward-compatible fallback from legacy Sidebar_Featured_* fields
  const rawFeat = raw.featured && typeof raw.featured === 'object' ? raw.featured : {}
  const legacyFeatMode = normalizeSidebarFeaturedMode(post?.Sidebar_Featured_Mode)
  let featMode = normalizeSidebarBlockMode(rawFeat.mode)
  let featSource = String(rawFeat.source || '').trim().toLowerCase() === 'manual' ? 'manual' : 'auto'
  let featTitle = String(rawFeat.title || '').trim()
  let featPostIds = normalizeTocHiddenIds(rawFeat.postIds)
  if (!rawFeat.mode && legacyFeatMode !== 'global') {
    if (legacyFeatMode === 'hidden') {
      featMode = 'hidden'
    } else {
      featMode = 'custom'
      featSource = legacyFeatMode === 'manual' ? 'manual' : 'auto'
      featTitle = featTitle || String(post?.Sidebar_Featured_Title || '').trim()
      if (!featPostIds.length) featPostIds = normalizeTocHiddenIds(post?.Sidebar_Featured_Ids)
    }
  }
  const rawFeatMax = Number(rawFeat.maxCount)
  const featMaxCount =
    Number.isFinite(rawFeatMax) && rawFeatMax >= 1 && rawFeatMax <= 10 ? Math.round(rawFeatMax) : 0

  const rawMenu = raw.menu && typeof raw.menu === 'object' ? raw.menu : {}
  const menuMode = normalizeSidebarBlockMode(rawMenu.mode)
  const menuSource =
    String(rawMenu.source || '').trim().toLowerCase() === 'manual' ? 'manual' : 'auto'
  const rawMenuMax = Number(rawMenu.maxCount)
  const menuMaxCount =
    Number.isFinite(rawMenuMax) && rawMenuMax >= 2 && rawMenuMax <= 12 ? Math.round(rawMenuMax) : 0

  const rawCat = raw.categories && typeof raw.categories === 'object' ? raw.categories : {}
  const rawToc = raw.miniToc && typeof raw.miniToc === 'object' ? raw.miniToc : {}
  const rawCta = raw.stickyCta && typeof raw.stickyCta === 'object' ? raw.stickyCta : {}

  return {
    layout,
    featured: {
      mode: featMode,
      title: featTitle,
      source: featSource,
      maxCount: featMaxCount,
      postIds: featPostIds,
    },
    menu: {
      mode: menuMode,
      title: String(rawMenu.title || '').trim(),
      source: menuSource,
      maxCount: menuMaxCount,
      itemKeys: normalizeTocHiddenIds(rawMenu.itemKeys),
      ctaText: String(rawMenu.ctaText || '').trim(),
      ctaSub: String(rawMenu.ctaSub || '').trim(),
    },
    categories: {
      mode: normalizeSidebarBlockMode(rawCat.mode),
      title: String(rawCat.title || '').trim(),
      source: String(rawCat.source || '').trim().toLowerCase() === 'manual' ? 'manual' : 'auto',
      categorySlugs: normalizeTocHiddenIds(rawCat.categorySlugs),
      customLabels: normalizeTocCustomLabels(rawCat.customLabels),
    },
    miniToc: {
      mode: normalizeSidebarBlockMode(rawToc.mode),
      title: String(rawToc.title || '').trim(),
    },
    stickyCta: {
      mode: normalizeSidebarBlockMode(rawCta.mode),
      title: String(rawCta.title || '').trim(),
      desc: String(rawCta.desc || '').trim(),
      btnText: String(rawCta.btnText || '').trim(),
      btnUrl: String(rawCta.btnUrl || '').trim(),
      secondaryText: String(rawCta.secondaryText || '').trim(),
      secondaryUrl: String(rawCta.secondaryUrl || '').trim(),
    },
  }
}

export function compactPostSidebarOverride(rawOverride = {}) {
  const norm = normalizePostSidebarOverride({ Sidebar_Override: rawOverride })
  const out = {}
  if (norm.layout !== 'global') out.layout = norm.layout
  if (norm.featured.mode !== 'global') {
    out.featured =
      norm.featured.mode === 'hidden'
        ? { mode: 'hidden' }
        : {
            mode: 'custom',
            ...(norm.featured.title ? { title: norm.featured.title } : {}),
            source: norm.featured.source,
            ...(norm.featured.maxCount ? { maxCount: norm.featured.maxCount } : {}),
            ...(norm.featured.source === 'manual' && norm.featured.postIds.length
              ? { postIds: norm.featured.postIds }
              : {}),
          }
  }
  if (norm.menu.mode !== 'global') {
    out.menu =
      norm.menu.mode === 'hidden'
        ? { mode: 'hidden' }
        : {
            mode: 'custom',
            ...(norm.menu.title ? { title: norm.menu.title } : {}),
            source: norm.menu.source,
            ...(norm.menu.maxCount ? { maxCount: norm.menu.maxCount } : {}),
            ...(norm.menu.source === 'manual' && norm.menu.itemKeys.length
              ? { itemKeys: norm.menu.itemKeys }
              : {}),
            ...(norm.menu.ctaText ? { ctaText: norm.menu.ctaText } : {}),
            ...(norm.menu.ctaSub ? { ctaSub: norm.menu.ctaSub } : {}),
          }
  }
  if (norm.categories.mode !== 'global') {
    const hasCustomCatLabels = Object.keys(norm.categories.customLabels).length > 0
    out.categories =
      norm.categories.mode === 'hidden'
        ? { mode: 'hidden' }
        : {
            mode: 'custom',
            ...(norm.categories.title ? { title: norm.categories.title } : {}),
            ...(norm.categories.source === 'manual'
              ? { source: 'manual', categorySlugs: norm.categories.categorySlugs }
              : {}),
            ...(hasCustomCatLabels ? { customLabels: norm.categories.customLabels } : {}),
          }
  }
  if (norm.miniToc.mode !== 'global') {
    out.miniToc =
      norm.miniToc.mode === 'hidden'
        ? { mode: 'hidden' }
        : {
            mode: 'custom',
            ...(norm.miniToc.title ? { title: norm.miniToc.title } : {}),
          }
  }
  if (norm.stickyCta.mode !== 'global') {
    out.stickyCta =
      norm.stickyCta.mode === 'hidden'
        ? { mode: 'hidden' }
        : {
            mode: 'custom',
            ...(norm.stickyCta.title ? { title: norm.stickyCta.title } : {}),
            ...(norm.stickyCta.desc ? { desc: norm.stickyCta.desc } : {}),
            ...(norm.stickyCta.btnText ? { btnText: norm.stickyCta.btnText } : {}),
            ...(norm.stickyCta.btnUrl ? { btnUrl: norm.stickyCta.btnUrl } : {}),
            ...(norm.stickyCta.secondaryText ? { secondaryText: norm.stickyCta.secondaryText } : {}),
            ...(norm.stickyCta.secondaryUrl ? { secondaryUrl: norm.stickyCta.secondaryUrl } : {}),
          }
  }
  return out
}

export function normalizeBlogSidebarConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const modeRaw = String(src.featuredMode || '').trim().toLowerCase()
  const featuredMode = modeRaw === 'manual' ? 'manual' : 'auto'
  const rawMax = Number(src.featuredMaxCount)
  const featuredMaxCount =
    Number.isFinite(rawMax) && rawMax >= 1 && rawMax <= 10 ? Math.round(rawMax) : 5
  const rawMenuMax = Number(src.menuMaxCount)
  const menuMaxCount =
    Number.isFinite(rawMenuMax) && rawMenuMax >= 2 && rawMenuMax <= 12 ? Math.round(rawMenuMax) : 6

  return {
    enabled: toBool(src.enabled, true),
    showFeatured: toBool(src.showFeatured, true),
    featuredTitle: String(src.featuredTitle || '').trim() || DEFAULT_SIDEBAR_FEATURED_TITLE,
    featuredMode,
    featuredPostIds: normalizeTocHiddenIds(src.featuredPostIds),
    featuredMaxCount,
    showMenu: toBool(src.showMenu, true),
    menuTitle: String(src.menuTitle || '').trim() || DEFAULT_SIDEBAR_MENU_TITLE,
    menuMaxCount,
    menuCtaText: String(src.menuCtaText || '').trim() || DEFAULT_SIDEBAR_MENU_CTA_TEXT,
    menuCtaSub: String(src.menuCtaSub || '').trim() || DEFAULT_SIDEBAR_MENU_CTA_SUB,
    showCategories: toBool(src.showCategories, true),
    categoriesTitle: String(src.categoriesTitle || '').trim() || DEFAULT_SIDEBAR_CATEGORIES_TITLE,
    categoriesMode:
      String(src.categoriesMode || '').trim().toLowerCase() === 'manual' ? 'manual' : 'auto',
    categorySlugs: normalizeTocHiddenIds(src.categorySlugs),
    categoryLabels: normalizeTocCustomLabels(src.categoryLabels),
    showMiniToc: toBool(src.showMiniToc, true),
    miniTocTitle: String(src.miniTocTitle || '').trim() || DEFAULT_SIDEBAR_MINI_TOC_TITLE,
    showStickyCta: toBool(src.showStickyCta, true),
    stickyCtaTitle: String(src.stickyCtaTitle || '').trim() || DEFAULT_SIDEBAR_STICKY_CTA_TITLE,
    stickyCtaDesc: String(src.stickyCtaDesc || '').trim() || DEFAULT_SIDEBAR_STICKY_CTA_DESC,
    stickyCtaBtnText:
      String(src.stickyCtaBtnText || '').trim() || DEFAULT_SIDEBAR_STICKY_CTA_BTN_TEXT,
    stickyCtaBtnUrl:
      src.stickyCtaBtnUrl !== undefined
        ? String(src.stickyCtaBtnUrl || '').trim()
        : DEFAULT_SIDEBAR_STICKY_CTA_BTN_URL,
    stickyCtaSecondaryText:
      src.stickyCtaSecondaryText !== undefined
        ? String(src.stickyCtaSecondaryText || '').trim()
        : DEFAULT_SIDEBAR_STICKY_CTA_SEC_TEXT,
    stickyCtaSecondaryUrl:
      src.stickyCtaSecondaryUrl !== undefined
        ? String(src.stickyCtaSecondaryUrl || '').trim()
        : DEFAULT_SIDEBAR_STICKY_CTA_SEC_URL,
  }
}

export function resolveSidebarFeaturedPosts(currentPost, allPosts = [], sidebarConfig = null) {
  const cfg = normalizeBlogSidebarConfig(sidebarConfig)
  const ov = normalizePostSidebarOverride(currentPost || {})
  const sidebarEnabled = ov.layout === 'hide' ? false : ov.layout === 'show' ? true : cfg.enabled
  const featOv = ov.featured

  if (!sidebarEnabled || featOv.mode === 'hidden' || (featOv.mode === 'global' && !cfg.showFeatured)) {
    return {
      visible: false,
      title: '',
      mode: featOv.mode,
      items: [],
      usedFallback: false,
    }
  }

  const effectiveSource = featOv.mode === 'custom' ? featOv.source : cfg.featuredMode
  const title =
    (featOv.mode === 'custom' && featOv.title) ||
    cfg.featuredTitle ||
    DEFAULT_SIDEBAR_FEATURED_TITLE
  const maxCount =
    featOv.mode === 'custom' && featOv.maxCount > 0 ? featOv.maxCount : cfg.featuredMaxCount

  const currentId = String(currentPost?.ID || '').trim()
  const currentSlug = String(currentPost?.Slug || '').trim()
  const candidates = (Array.isArray(allPosts) ? allPosts : []).filter((p) => {
    if (!isPostPubliclyVisible(p)) return false
    if (currentId && String(p.ID || '').trim() === currentId) return false
    if (currentSlug && String(p.Slug || '').trim() === currentSlug) return false
    return true
  })

  const buildAutoList = () => {
    const sorted = [...candidates].sort(compareBlogPosts)
    const pinned = sorted.filter((p) => p.Pinned)
    const rest = sorted.filter((p) => !p.Pinned)
    return [...pinned, ...rest].slice(0, maxCount)
  }

  if (effectiveSource === 'manual') {
    const pickedIds = featOv.mode === 'custom' ? featOv.postIds : cfg.featuredPostIds
    const byId = new Map()
    const bySlug = new Map()
    for (const p of candidates) {
      if (p.ID) byId.set(String(p.ID).trim(), p)
      if (p.Slug) bySlug.set(String(p.Slug).trim(), p)
    }
    const seen = new Set()
    const manualItems = []
    for (const key of pickedIds) {
      const found = byId.get(key) || bySlug.get(key)
      if (!found) continue
      const uniq = found.ID || found.Slug
      if (seen.has(uniq)) continue
      seen.add(uniq)
      manualItems.push(found)
    }
    if (manualItems.length > 0) {
      return {
        visible: true,
        title,
        mode: 'manual',
        items: manualItems,
        usedFallback: false,
      }
    }
    const fallback = buildAutoList()
    return {
      visible: fallback.length > 0,
      title,
      mode: 'manual',
      items: fallback,
      usedFallback: true,
    }
  }

  const autoItems = buildAutoList()
  return {
    visible: autoItems.length > 0,
    title,
    mode: 'auto',
    items: autoItems,
    usedFallback: false,
  }
}

export function resolveEffectiveBlogSidebar(currentPost, allPosts = [], sidebarConfig = null) {
  const cfg = normalizeBlogSidebarConfig(sidebarConfig)
  const ov = normalizePostSidebarOverride(currentPost || {})
  const enabled = ov.layout === 'hide' ? false : ov.layout === 'show' ? true : cfg.enabled
  const featured = resolveSidebarFeaturedPosts(currentPost, allPosts, cfg)

  const menuOv = ov.menu
  const menuVisible =
    enabled && (menuOv.mode === 'hidden' ? false : menuOv.mode === 'custom' ? true : cfg.showMenu)
  const menu = {
    visible: menuVisible,
    title: (menuOv.mode === 'custom' && menuOv.title) || cfg.menuTitle,
    source: menuOv.mode === 'custom' ? menuOv.source : 'auto',
    maxCount: menuOv.mode === 'custom' && menuOv.maxCount > 0 ? menuOv.maxCount : cfg.menuMaxCount,
    itemKeys: menuOv.mode === 'custom' ? menuOv.itemKeys : [],
    ctaText: (menuOv.mode === 'custom' && menuOv.ctaText) || cfg.menuCtaText,
    ctaSub: (menuOv.mode === 'custom' && menuOv.ctaSub) || cfg.menuCtaSub,
    mode: menuOv.mode,
  }

  const catOv = ov.categories
  const categories = {
    visible:
      enabled && (catOv.mode === 'hidden' ? false : catOv.mode === 'custom' ? true : cfg.showCategories),
    title: (catOv.mode === 'custom' && catOv.title) || cfg.categoriesTitle,
    source: catOv.mode === 'custom' ? catOv.source : cfg.categoriesMode,
    categorySlugs: catOv.mode === 'custom' ? catOv.categorySlugs : cfg.categorySlugs,
    customLabels: catOv.mode === 'custom' ? catOv.customLabels : cfg.categoryLabels,
    mode: catOv.mode,
  }

  const tocOv = ov.miniToc
  const miniToc = {
    visible:
      enabled && (tocOv.mode === 'hidden' ? false : tocOv.mode === 'custom' ? true : cfg.showMiniToc),
    title: (tocOv.mode === 'custom' && tocOv.title) || cfg.miniTocTitle,
    mode: tocOv.mode,
  }

  const ctaOv = ov.stickyCta
  const stickyCta = {
    visible:
      enabled && (ctaOv.mode === 'hidden' ? false : ctaOv.mode === 'custom' ? true : cfg.showStickyCta),
    title: (ctaOv.mode === 'custom' && ctaOv.title) || cfg.stickyCtaTitle,
    desc: (ctaOv.mode === 'custom' && ctaOv.desc) || cfg.stickyCtaDesc,
    btnText: (ctaOv.mode === 'custom' && ctaOv.btnText) || cfg.stickyCtaBtnText,
    btnUrl: (ctaOv.mode === 'custom' && ctaOv.btnUrl) || cfg.stickyCtaBtnUrl || '/vi',
    secondaryText: (ctaOv.mode === 'custom' && ctaOv.secondaryText) || cfg.stickyCtaSecondaryText,
    secondaryUrl: (ctaOv.mode === 'custom' && ctaOv.secondaryUrl) || cfg.stickyCtaSecondaryUrl,
    mode: ctaOv.mode,
  }

  const overriddenCount =
    (ov.layout !== 'global' ? 1 : 0) +
    (ov.featured.mode !== 'global' ? 1 : 0) +
    (ov.menu.mode !== 'global' ? 1 : 0) +
    (ov.categories.mode !== 'global' ? 1 : 0) +
    (ov.miniToc.mode !== 'global' ? 1 : 0) +
    (ov.stickyCta.mode !== 'global' ? 1 : 0)

  return {
    enabled,
    layout: ov.layout,
    featured,
    menu,
    categories,
    miniToc,
    stickyCta,
    overriddenCount,
  }
}

export function resolveSidebarBlogCategories(categoriesCfg, allCategories = [], allPosts = []) {
  if (!categoriesCfg?.visible) return []
  const pubPosts = (Array.isArray(allPosts) ? allPosts : []).filter((p) => isPostPubliclyVisible(p))
  const countBySlug = new Map()
  const nameBySlug = new Map()
  for (const p of pubPosts) {
    const slug = String(p.Category_Slug || '').trim()
    if (!slug) continue
    countBySlug.set(slug, (countBySlug.get(slug) || 0) + 1)
    if (p.Category_Name && !nameBySlug.has(slug)) {
      nameBySlug.set(slug, String(p.Category_Name).trim())
    }
  }

  const labelMap = normalizeTocCustomLabels(categoriesCfg.customLabels)
  const validCats = (Array.isArray(allCategories) ? allCategories : []).filter((c) =>
    String(c?.Slug || '').trim(),
  )
  const bySlug = new Map()
  for (const c of validCats) {
    const slug = String(c.Slug).trim()
    if (!bySlug.has(slug)) {
      bySlug.set(slug, { Slug: slug, Name: String(c.Name || slug).trim() })
    }
  }
  for (const slug of countBySlug.keys()) {
    if (!bySlug.has(slug)) {
      bySlug.set(slug, { Slug: slug, Name: nameBySlug.get(slug) || slug })
    }
  }

  const mapEntry = (cat) => ({
    Slug: cat.Slug,
    Name: labelMap[cat.Slug] || cat.Name,
    originalName: cat.Name,
    count: countBySlug.get(cat.Slug) || 0,
  })

  if (categoriesCfg.source === 'manual') {
    const slugs = normalizeTocHiddenIds(categoriesCfg.categorySlugs)
    const picked = slugs.map((s) => bySlug.get(s)).filter(Boolean).map(mapEntry)
    if (picked.length > 0) return picked
  }

  const seen = new Set()
  const result = []
  for (const cat of validCats) {
    const slug = String(cat.Slug).trim()
    if (seen.has(slug)) continue
    const count = countBySlug.get(slug) || 0
    if (count <= 0) continue
    seen.add(slug)
    result.push(mapEntry({ Slug: slug, Name: String(cat.Name || slug).trim() }))
  }
  for (const [slug, count] of countBySlug.entries()) {
    if (seen.has(slug) || count <= 0) continue
    result.push(mapEntry({ Slug: slug, Name: nameBySlug.get(slug) || slug }))
  }
  return result
}

export function normalizeBlogCategory(raw = {}) {
  const name = String(raw?.Name || '').trim()
  const slug = slugifyVi(raw?.Slug || name)
  return {
    ID: String(raw?.ID || '').trim(),
    Name: name,
    Slug: slug,
    Description: String(raw?.Description || '').trim(),
    Order: Number.isFinite(Number(raw?.Order)) ? Number(raw.Order) : 0,
    Updated_at: Number(raw?.Updated_at || 0) || 0,
  }
}

export function normalizeFaqItems(raw) {
  let list = raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      list = JSON.parse(raw)
    } catch {
      list = []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .map((item) => ({
      q: String(item?.q || item?.question || '').trim(),
      a: String(item?.a || item?.answer || '').trim(),
    }))
    .filter((item) => item.q && item.a)
}

export function normalizeReferences(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') {
          const clean = item.trim()
          if (!clean) return null
          return /^https?:\/\//i.test(clean)
            ? { label: clean.replace(/^https?:\/\//i, '').replace(/\/$/, ''), url: clean }
            : { label: clean, url: '' }
        }
        const label = String(item?.label || item?.title || '').trim()
        const url = String(item?.url || item?.href || '').trim()
        if (!label && !url) return null
        return {
          label: label || url.replace(/^https?:\/\//i, '').replace(/\/$/, ''),
          url: /^https?:\/\//i.test(url) ? url : '',
        }
      })
      .filter(Boolean)
  }
  const text = String(raw || '').trim()
  if (!text) return []
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((x) => x.trim())
      if (parts.length >= 2 && /^https?:\/\//i.test(parts[1])) {
        return { label: parts[0] || parts[1], url: parts[1] }
      }
      if (/^https?:\/\//i.test(line)) {
        return { label: line.replace(/^https?:\/\//i, '').replace(/\/$/, ''), url: line }
      }
      return { label: line, url: '' }
    })
}

export function serializeReferencesText(refs) {
  return normalizeReferences(refs)
    .map((r) => (r.url ? `${r.label} | ${r.url}` : r.label))
    .join('\n')
}

export function normalizeBlogPost(raw = {}) {
  const title = String(raw?.Title || '').trim()
  const slug = slugifyVi(raw?.Slug || title)
  const categoryName = String(raw?.Category_Name || '').trim()
  const categorySlug = slugifyVi(raw?.Category_Slug || categoryName)
  const tagsList = parseTags(raw?.Tags)
  const contentHtml = String(raw?.Content_HTML || '')
  const excerpt = String(raw?.Excerpt || '').trim()
  const faqItems = normalizeFaqItems(raw?.FAQ_Items)
  const referencesList = normalizeReferences(raw?.References)

  return {
    ID: String(raw?.ID || '').trim(),
    Title: title,
    Slug: slug,
    Category_ID: String(raw?.Category_ID || '').trim(),
    Category_Name: categoryName,
    Category_Slug: categorySlug,
    Tags: tagsList.join(', '),
    tagsList,
    Excerpt: excerpt,
    Content_HTML: contentHtml,
    Featured_Image: String(raw?.Featured_Image || '').trim(),
    Featured_Alt: String(raw?.Featured_Alt || '').trim(),
    Status: normalizeBlogStatus(raw?.Status),
    Author: String(raw?.Author || '').trim() || 'SA KITCHEN',
    Author_Role: String(raw?.Author_Role || '').trim(),
    Author_Bio: String(raw?.Author_Bio || '').trim(),
    Author_Avatar: String(raw?.Author_Avatar || '').trim(),
    FAQ_Items: faqItems,
    References: serializeReferencesText(referencesList),
    referencesList,
    Focus_Keyword: String(raw?.Focus_Keyword || '').trim(),
    SEO_Title: String(raw?.SEO_Title || '').trim(),
    SEO_Description: String(raw?.SEO_Description || '').trim(),
    Canonical_URL: String(raw?.Canonical_URL || '').trim(),
    Robots: normalizeRobots(raw?.Robots),
    TOC_Enabled: toBool(raw?.TOC_Enabled, true),
    TOC_Max_Level: normalizeTocMaxLevel(raw?.TOC_Max_Level),
    TOC_Default_Open: toBool(raw?.TOC_Default_Open, true),
    TOC_Title: String(raw?.TOC_Title || '').trim() || DEFAULT_TOC_TITLE,
    TOC_Count_Label: String(raw?.TOC_Count_Label || '').trim() || DEFAULT_TOC_COUNT_LABEL,
    TOC_Show_Count: toBool(raw?.TOC_Show_Count, true),
    TOC_Custom_Labels: normalizeTocCustomLabels(raw?.TOC_Custom_Labels),
    TOC_Hidden_Ids: normalizeTocHiddenIds(raw?.TOC_Hidden_Ids),
    Sidebar_Featured_Mode: normalizeSidebarFeaturedMode(raw?.Sidebar_Featured_Mode),
    Sidebar_Featured_Title: String(raw?.Sidebar_Featured_Title || '').trim(),
    Sidebar_Featured_Ids: normalizeTocHiddenIds(raw?.Sidebar_Featured_Ids),
    Sidebar_Override: normalizePostSidebarOverride(raw),
    Pinned: toBool(raw?.Pinned, false),
    Sort_order:
      Number.isFinite(Number(raw?.Sort_order)) && Number(raw.Sort_order) > 0
        ? Math.round(Number(raw.Sort_order))
        : 0,
    SEO_Score: Number(raw?.SEO_Score || 0) || 0,
    Created_at: Number(raw?.Created_at || 0) || 0,
    Updated_at: Number(raw?.Updated_at || 0) || 0,
    Published_at: Number(raw?.Published_at || 0) || 0,
  }
}

export function compareBlogPosts(a = {}, b = {}) {
  const pinA = a?.Pinned ? 1 : 0
  const pinB = b?.Pinned ? 1 : 0
  if (pinA !== pinB) return pinB - pinA

  const orderA = Number(a?.Sort_order || 0)
  const orderB = Number(b?.Sort_order || 0)
  if (orderA > 0 && orderB > 0 && orderA !== orderB) {
    return orderA - orderB
  }
  if (orderA > 0 && orderB <= 0) return -1
  if (orderB > 0 && orderA <= 0) return 1

  const timeA = Number(a?.Published_at || a?.Updated_at || a?.Created_at || 0)
  const timeB = Number(b?.Published_at || b?.Updated_at || b?.Created_at || 0)
  return timeB - timeA
}

export function buildAutoExcerpt(html = '', maxChars = 160) {
  const text = stripHtmlToText(html)
  if (!text) return ''
  if (text.length <= maxChars) return text
  const cut = text.slice(0, maxChars)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}...`
}

export function isPostPubliclyVisible(post) {
  return normalizeBlogStatus(post?.Status) === 'published' && Boolean(slugifyVi(post?.Slug || post?.Title))
}

/**
 * Yoast / Rank Math + IMTA E-E-A-T On-Page SEO analyzer (0..100 score + 12 checks)
 */
export function analyzePostSeo(rawPost = {}) {
  const post = normalizeBlogPost(rawPost)
  const focusKw = post.Focus_Keyword.trim()
  const focusKwNorm = normalizeCompareVi(focusKw)
  const focusKwSlug = slugifyVi(focusKw)

  const effectiveTitle = post.SEO_Title || post.Title
  const explicitDesc = post.SEO_Description || post.Excerpt
  const titleNorm = normalizeCompareVi(effectiveTitle)
  const explicitDescNorm = normalizeCompareVi(explicitDesc)
  const slugVal = post.Slug

  const contentHtml = post.Content_HTML || ''
  const plainText = stripHtmlToText(contentHtml)
  const plainNorm = normalizeCompareVi(plainText)
  const words = plainText ? plainText.split(/\s+/).filter(Boolean) : []
  const wordCount = words.length
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 220))

  // Count headings & check focus keyword in H2
  const h2Matches = contentHtml.match(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi) || []
  const h3Matches = contentHtml.match(/<h3\b[^>]*>[\s\S]*?<\/h3>/gi) || []
  const h4Matches = contentHtml.match(/<h4\b[^>]*>[\s\S]*?<\/h4>/gi) || []
  const h2Count = h2Matches.length
  const h3Count = h3Matches.length
  const headingCount = h2Count + h3Count + h4Matches.length
  const kwInH2 = Boolean(
    focusKwNorm && h2Matches.some((h) => normalizeCompareVi(stripHtmlToText(h)).includes(focusKwNorm)),
  )

  // Inspect paragraph lengths (3-4 lines readability rule ~ <= 110 words/paragraph)
  const pMatches = contentHtml.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []
  const longParagraphCount = pMatches.filter((p) => countWords(p) > 110).length

  // Inspect images & alt attributes
  const imgTags = contentHtml.match(/<img\b[^>]*>/gi) || []
  const imageCount = imgTags.length
  const missingAltImgs = imgTags.filter((tag) => {
    const m = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    const val = (m?.[1] ?? m?.[2] ?? '').trim()
    return !val
  }).length

  // Inspect internal & outbound links
  const hrefMatches = [...contentHtml.matchAll(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)]
  let internalLinkCount = 0
  let outboundLinkCount = 0
  for (const m of hrefMatches) {
    const href = String(m[1] || m[2] || '').trim().toLowerCase()
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue
    if (href.startsWith('/') || href.includes('sakitchen.shop')) {
      internalLinkCount += 1
    } else if (/^https?:\/\//i.test(href)) {
      outboundLinkCount += 1
    }
  }

  // Keyword density & first-100-words intro appearance
  let keywordOccurrences = 0
  let keywordDensity = 0
  let kwInIntro = false
  if (focusKwNorm && wordCount > 0) {
    const introText = normalizeCompareVi(words.slice(0, 100).join(' '))
    kwInIntro = introText.includes(focusKwNorm)

    const escaped = focusKwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(escaped, 'g')
    const kwWordCount = focusKwNorm.split(/\s+/).filter(Boolean).length || 1
    keywordOccurrences = (plainNorm.match(re) || []).length
    keywordDensity = Number((((keywordOccurrences * kwWordCount) / wordCount) * 100).toFixed(2))
  }

  const hasYearInSlug = /(?:^|-)20[2-3]\d(?:$|-)/.test(slugVal)

  const checks = []
  let score = 0

  // 1. Focus keyword in SEO Title (10 pts)
  if (!focusKwNorm) {
    checks.push({
      id: 'kw_title',
      status: 'bad',
      label: 'Từ khóa chính (Focus Keyword)',
      detail: 'Chưa nhập Focus Keyword để chấm điểm chuẩn SEO.',
    })
  } else if (titleNorm.includes(focusKwNorm)) {
    score += 10
    checks.push({
      id: 'kw_title',
      status: 'good',
      label: 'Từ khóa trong Tiêu đề SEO',
      detail: `Tiêu đề đã chứa từ khóa "${focusKw}".`,
    })
  } else {
    checks.push({
      id: 'kw_title',
      status: 'bad',
      label: 'Từ khóa trong Tiêu đề SEO',
      detail: `Nên thêm từ khóa "${focusKw}" vào Tiêu đề SEO.`,
    })
  }

  // 2. Focus keyword in Meta Description (8 pts)
  if (!focusKwNorm) {
    checks.push({
      id: 'kw_desc',
      status: 'warn',
      label: 'Từ khóa trong Meta Description',
      detail: 'Nhập Focus Keyword để kiểm tra mô tả SEO.',
    })
  } else if (!explicitDescNorm) {
    checks.push({
      id: 'kw_desc',
      status: 'bad',
      label: 'Từ khóa trong Meta Description',
      detail: 'Chưa viết Meta Description riêng cho bài viết.',
    })
  } else if (explicitDescNorm.includes(focusKwNorm)) {
    score += 8
    checks.push({
      id: 'kw_desc',
      status: 'good',
      label: 'Từ khóa trong Meta Description',
      detail: 'Meta Description đã chứa từ khóa chính tự nhiên.',
    })
  } else {
    checks.push({
      id: 'kw_desc',
      status: 'bad',
      label: 'Từ khóa trong Meta Description',
      detail: `Nên lồng từ khóa "${focusKw}" vào Meta Description để Google bôi đậm.`,
    })
  }

  // 3. Focus keyword in URL Slug + Evergreen URL check (8 pts)
  if (!slugVal) {
    checks.push({
      id: 'kw_slug',
      status: 'bad',
      label: 'Đường dẫn URL (Slug)',
      detail: 'Chưa có đường dẫn bài viết (/blog/...).',
    })
  } else if (hasYearInSlug) {
    score += 3
    checks.push({
      id: 'kw_slug',
      status: 'warn',
      label: 'URL chứa năm dễ lỗi thời',
      detail: `Slug /blog/${slugVal} có gắn năm (vd 2025/2026). Nên bỏ năm khỏi URL để giữ link bền vững lâu dài.`,
    })
  } else if (!focusKwSlug) {
    score += 4
    checks.push({
      id: 'kw_slug',
      status: 'warn',
      label: 'Đường dẫn URL (Slug)',
      detail: `URL sạch: /blog/${slugVal} (chưa có từ khóa chính để đối chiếu).`,
    })
  } else if (slugVal.includes(focusKwSlug)) {
    score += 8
    checks.push({
      id: 'kw_slug',
      status: 'good',
      label: 'Từ khóa trong URL Slug (Evergreen)',
      detail: `URL /blog/${slugVal} chứa từ khóa chính và không gắn năm lỗi thời.`,
    })
  } else {
    score += 3
    checks.push({
      id: 'kw_slug',
      status: 'warn',
      label: 'Từ khóa trong URL Slug',
      detail: `Slug /blog/${slugVal} nên chứa "${focusKwSlug}".`,
    })
  }

  // 4. Focus keyword in first 100 words (9 pts)
  if (!focusKwNorm) {
    checks.push({
      id: 'kw_intro',
      status: 'warn',
      label: 'Từ khóa trong 100 từ đầu tiên',
      detail: 'Nhập Focus Keyword để kiểm tra đoạn mở bài.',
    })
  } else if (kwInIntro) {
    score += 9
    checks.push({
      id: 'kw_intro',
      status: 'good',
      label: 'Từ khóa xuất hiện trong 100 từ đầu tiên',
      detail: 'Chuẩn SEO! Từ khóa đã xuất hiện sớm ngay mở bài.',
    })
  } else {
    checks.push({
      id: 'kw_intro',
      status: 'bad',
      label: 'Từ khóa trong 100 từ đầu tiên',
      detail: `Chưa thấy "${focusKw}" trong 100 từ đầu tiên của bài viết.`,
    })
  }

  // 5. Focus keyword in H2 heading (8 pts)
  if (!focusKwNorm) {
    checks.push({
      id: 'kw_h2',
      status: 'warn',
      label: 'Từ khóa trong thẻ H2',
      detail: 'Nhập Focus Keyword để kiểm tra các thẻ tiêu đề H2.',
    })
  } else if (kwInH2) {
    score += 8
    checks.push({
      id: 'kw_h2',
      status: 'good',
      label: 'Từ khóa trong thẻ H2',
      detail: `Ít nhất 1 thẻ H2 đã chứa từ khóa "${focusKw}".`,
    })
  } else {
    checks.push({
      id: 'kw_h2',
      status: 'warn',
      label: 'Từ khóa trong thẻ H2',
      detail: `Nên lồng từ khóa "${focusKw}" vào ít nhất 1 thẻ H2 để tăng độ liên quan chủ đề.`,
    })
  }

  // 6. SEO Title length (8 pts)
  const titleLen = effectiveTitle.length
  if (titleLen >= 30 && titleLen <= 60) {
    score += 8
    checks.push({
      id: 'title_len',
      status: 'good',
      label: `Độ dài Tiêu đề SEO (${titleLen}/60 ký tự)`,
      detail: 'Chuẩn đẹp trên kết quả tìm kiếm Google, không bị cắt chữ.',
    })
  } else if (titleLen >= 15 && titleLen <= 72) {
    score += 5
    checks.push({
      id: 'title_len',
      status: 'warn',
      label: `Độ dài Tiêu đề SEO (${titleLen}/60 ký tự)`,
      detail: titleLen < 30 ? 'Hơi ngắn — khuyến nghị 30–60 ký tự.' : 'Hơi dài — Google có thể cắt đuôi sau 60 ký tự.',
    })
  } else {
    checks.push({
      id: 'title_len',
      status: 'bad',
      label: `Độ dài Tiêu đề SEO (${titleLen}/60 ký tự)`,
      detail: 'Quá ngắn hoặc quá dài. Khuyến nghị 30–60 ký tự.',
    })
  }

  // 7. Meta Description length (8 pts)
  const descLen = (post.SEO_Description || '').length
  if (descLen >= 110 && descLen <= 160) {
    score += 8
    checks.push({
      id: 'desc_len',
      status: 'good',
      label: `Độ dài Meta Description (${descLen}/160 ký tự)`,
      detail: 'Độ dài chuẩn SEO, hiển thị trọn vẹn 2–3 dòng trên Google.',
    })
  } else if (descLen >= 60 && descLen <= 180) {
    score += 5
    checks.push({
      id: 'desc_len',
      status: 'warn',
      label: `Độ dài Meta Description (${descLen}/160 ký tự)`,
      detail: descLen < 110 ? 'Hơi ngắn — khuyến nghị 110–160 ký tự.' : 'Hơi dài — khuyến nghị ≤ 160 ký tự.',
    })
  } else {
    checks.push({
      id: 'desc_len',
      status: 'bad',
      label: `Độ dài Meta Description (${descLen}/160 ký tự)`,
      detail: 'Chưa viết hoặc quá ngắn/dài. Khuyến nghị 110–160 ký tự.',
    })
  }

  // 8. Content length — >= 800 words standard (12 pts)
  if (wordCount >= 800) {
    score += 12
    checks.push({
      id: 'content_len',
      status: 'good',
      label: `Độ dài bài viết (${wordCount} từ)`,
      detail: `Đạt chuẩn bài viết chuyên sâu ≥ 800 từ (~${readingMinutes} phút đọc).`,
    })
  } else if (wordCount >= 500) {
    score += 7
    checks.push({
      id: 'content_len',
      status: 'warn',
      label: `Độ dài bài viết (${wordCount}/800 từ)`,
      detail: 'Đạt mức trung bình. Nên viết tối thiểu 800 từ để tăng sức cạnh tranh top Google.',
    })
  } else {
    checks.push({
      id: 'content_len',
      status: 'bad',
      label: `Độ dài bài viết (${wordCount}/800 từ)`,
      detail: 'Nội dung còn mỏng (< 500 từ). Khuyến nghị tối thiểu 800 từ chuẩn SEO.',
    })
  }

  // 9. Headings H2/H3, Auto TOC & Paragraph Readability (8 pts)
  if (h2Count >= 2 && longParagraphCount <= 2) {
    score += 8
    checks.push({
      id: 'headings_toc',
      status: 'good',
      label: `Cấu trúc Heading (${h2Count} H2, ${h3Count} H3) & Độ dễ đọc`,
      detail: 'Cấu trúc rõ ràng, đoạn văn ngắn gọn dễ đọc và Mục lục tự động chuẩn đẹp.',
    })
  } else if (headingCount >= 1) {
    score += 4
    checks.push({
      id: 'headings_toc',
      status: 'warn',
      label: `Cấu trúc Heading (${h2Count} H2, ${h3Count} H3)`,
      detail:
        longParagraphCount > 2
          ? `Có ${longParagraphCount} đoạn văn quá dài (> 110 từ). Nên tách mỗi đoạn 3–4 dòng cho dễ đọc.`
          : 'Nên chia tối thiểu 2 thẻ H2 để bài viết mạch lạc và Mục lục tự động hiệu quả.',
    })
  } else {
    checks.push({
      id: 'headings_toc',
      status: 'bad',
      label: 'Cấu trúc Heading & Mục lục (0 thẻ H2/H3)',
      detail: 'Chưa có thẻ H2/H3 nào. Hãy thêm H2/H3 để tạo Mục lục tự động.',
    })
  }

  // 10. Featured image & Alt attributes (7 pts)
  const hasFeatured = Boolean(post.Featured_Image)
  const hasFeaturedAlt = Boolean(post.Featured_Alt)
  if (hasFeatured && hasFeaturedAlt && missingAltImgs === 0) {
    score += 7
    checks.push({
      id: 'images_alt',
      status: 'good',
      label: `Hình ảnh & thẻ Alt (${imageCount} ảnh trong bài)`,
      detail: 'Đã có ảnh đại diện + đầy đủ thẻ Alt chuẩn Google Images.',
    })
  } else if (hasFeatured && missingAltImgs === 0) {
    score += 4
    checks.push({
      id: 'images_alt',
      status: 'warn',
      label: 'Hình ảnh & thẻ Alt',
      detail: 'Đã có ảnh đại diện nhưng thiếu mô tả Alt cho ảnh đại diện.',
    })
  } else {
    score += hasFeatured ? 2 : 0
    checks.push({
      id: 'images_alt',
      status: 'bad',
      label: 'Hình ảnh & thẻ Alt',
      detail: !hasFeatured
        ? 'Chưa chọn Ảnh đại diện (Featured Image 1200×630) cho bài viết.'
        : `Có ${missingAltImgs} ảnh trong bài viết đang thiếu thẻ Alt.`,
    })
  }

  // 11. Internal links & keyword density (7 pts)
  const densityTooHigh = focusKwNorm && keywordDensity > 3.2
  if (internalLinkCount >= 1 && !densityTooHigh) {
    score += 7
    checks.push({
      id: 'links_density',
      status: 'good',
      label: `Internal Link (${internalLinkCount}) & Mật độ từ khóa (${keywordDensity}%)`,
      detail: 'Đã có liên kết nội bộ về Menu/Danh mục/Blog và mật độ từ khóa tự nhiên.',
    })
  } else if (densityTooHigh) {
    score += 2
    checks.push({
      id: 'links_density',
      status: 'warn',
      label: `Mật độ từ khóa hơi cao (${keywordDensity}%)`,
      detail: 'Tránh nhồi nhét từ khóa (> 3%). Giữ tự nhiên trong khoảng 0.5% – 2.5%.',
    })
  } else {
    score += 3
    checks.push({
      id: 'links_density',
      status: 'warn',
      label: 'Liên kết nội bộ (Internal Link)',
      detail: 'Nên chèn ít nhất 1 link dẫn về trang thực đơn/danh mục (/vi/danh-muc/...) hoặc bài viết cùng chủ đề.',
    })
  }

  // 12. E-E-A-T signals: Author Bio, Citations/Outbound Links & FAQ Schema (7 pts)
  const hasAuthorEeat = Boolean(post.Author_Bio || post.Author_Role)
  const hasCitations = post.referencesList.length > 0 || outboundLinkCount > 0
  const hasFaq = post.FAQ_Items.length > 0
  const eeatCount = (hasAuthorEeat ? 1 : 0) + (hasCitations ? 1 : 0) + (hasFaq ? 1 : 0)
  if (eeatCount >= 2) {
    score += 7
    checks.push({
      id: 'eeat_faq',
      status: 'good',
      label: `Tín hiệu E-E-A-T & FAQ (${eeatCount}/3 yếu tố)`,
      detail: 'Bài viết đã bổ sung hồ sơ tác giả, trích dẫn nguồn hoặc FAQ Schema rất tốt cho Google.',
    })
  } else if (eeatCount === 1) {
    score += 4
    checks.push({
      id: 'eeat_faq',
      status: 'warn',
      label: `Tín hiệu E-E-A-T & FAQ (${eeatCount}/3 yếu tố)`,
      detail: 'Nên bổ sung thêm Giới thiệu tác giả, Nguồn tham khảo hoặc Câu hỏi thường gặp (FAQ) để tăng độ tin cậy.',
    })
  } else {
    checks.push({
      id: 'eeat_faq',
      status: 'warn',
      label: 'Tín hiệu E-E-A-T & FAQ Schema',
      detail: 'Thêm Tiểu sử tác giả, Nguồn tham khảo uy tín hoặc FAQ để tăng E-E-A-T và Rich Snippet.',
    })
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)))
  const grade = finalScore >= 80 ? 'good' : finalScore >= 50 ? 'warn' : 'bad'

  return {
    score: finalScore,
    grade,
    wordCount,
    readingMinutes,
    headingCount,
    h2Count,
    h3Count,
    imageCount,
    internalLinkCount,
    outboundLinkCount,
    longParagraphCount,
    keywordOccurrences,
    keywordDensity,
    checks,
  }
}

export function buildBlogJsonLd(rawPost = {}, brand = {}, origin = 'https://sakitchen.shop') {
  const post = normalizeBlogPost(rawPost)
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const canonicalUrl = post.Canonical_URL || `${cleanOrigin}/blog/${post.Slug}`
  const headline = post.SEO_Title || post.Title || siteName
  const description =
    post.SEO_Description || post.Excerpt || buildAutoExcerpt(post.Content_HTML, 160) || brand?.seoDescription || ''
  const image = post.Featured_Image || `${cleanOrigin}/og-share.jpg`
  const publishedIso = new Date(post.Published_at || post.Created_at || Date.now()).toISOString()
  const modifiedIso = new Date(post.Updated_at || post.Published_at || post.Created_at || Date.now()).toISOString()

  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Trang chủ',
      item: `${cleanOrigin}/vi`,
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Blog',
      item: `${cleanOrigin}/blog`,
    },
  ]

  if (post.Category_Name && post.Category_Slug) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: post.Category_Name,
      item: `${cleanOrigin}/blog/danh-muc/${encodeURIComponent(post.Category_Slug)}`,
    })
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 4,
      name: post.Title || headline,
      item: canonicalUrl,
    })
  } else {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: post.Title || headline,
      item: canonicalUrl,
    })
  }

  const isPersonAuthor =
    Boolean(post.Author_Role || post.Author_Bio) ||
    (Boolean(post.Author) && post.Author.toLowerCase() !== siteName.toLowerCase())

  const authorNode = isPersonAuthor
    ? {
        '@type': 'Person',
        name: post.Author || siteName,
        url: `${cleanOrigin}/gioi-thieu`,
        ...(post.Author_Role ? { jobTitle: post.Author_Role } : {}),
        ...(post.Author_Bio ? { description: post.Author_Bio } : {}),
        ...(post.Author_Avatar ? { image: post.Author_Avatar } : {}),
        worksFor: {
          '@type': 'Organization',
          '@id': `${cleanOrigin}/#restaurant`,
          name: siteName,
          url: `${cleanOrigin}/`,
        },
      }
    : {
        '@type': 'Organization',
        '@id': `${cleanOrigin}/#restaurant`,
        name: post.Author || siteName,
        url: `${cleanOrigin}/gioi-thieu`,
      }

  const graph = [
    {
      '@type': 'BlogPosting',
      '@id': `${canonicalUrl}#article`,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      headline,
      description,
      image: [image],
      datePublished: publishedIso,
      dateModified: modifiedIso,
      inLanguage: 'vi',
      wordCount: countWords(post.Content_HTML),
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['.art-h1', '.art-prose > p:first-of-type'],
      },
      ...(post.Category_Name ? { articleSection: post.Category_Name } : {}),
      ...(post.tagsList.length ? { keywords: post.tagsList.join(', ') } : {}),
      ...(post.referencesList.filter((r) => r.url).length
        ? { citation: post.referencesList.filter((r) => r.url).map((r) => r.url) }
        : {}),
      author: authorNode,
      publisher: {
        '@type': 'Organization',
        name: siteName,
        url: `${cleanOrigin}/`,
        logo: {
          '@type': 'ImageObject',
          url: `${cleanOrigin}/favicon-192.png`,
        },
      },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: breadcrumbItems,
    },
  ]

  if (post.FAQ_Items.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonicalUrl}#faq`,
      mainEntity: post.FAQ_Items.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    })
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  }
}

export function buildBlogCategoryJsonLd(
  category = {},
  posts = [],
  brand = {},
  origin = 'https://sakitchen.shop',
) {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const catSlug = String(category?.Slug || '').trim()
  const catName = String(category?.Name || '').trim() || 'Blog'
  const catUrl = `${cleanOrigin}/blog/danh-muc/${encodeURIComponent(catSlug)}`
  const desc =
    String(category?.Description || '').trim() ||
    `Tổng hợp bài viết chuyên mục ${catName} tại ${siteName} Manila.`

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${catUrl}#collection`,
        url: catUrl,
        name: `${catName} - Blog ${siteName}`,
        description: desc,
        inLanguage: 'vi',
        isPartOf: { '@id': `${cleanOrigin}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: posts.length,
          itemListElement: posts.slice(0, 30).map((p, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${cleanOrigin}/blog/${encodeURIComponent(p.Slug)}`,
            name: p.Title,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${catUrl}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${cleanOrigin}/vi` },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: `${cleanOrigin}/blog` },
          { '@type': 'ListItem', position: 3, name: catName, item: catUrl },
        ],
      },
    ],
  }
}

export function buildBlogListJsonLd(brand = {}, origin = 'https://sakitchen.shop') {
  const cleanOrigin = String(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const blogUrl = `${cleanOrigin}/blog`

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Blog',
        '@id': `${blogUrl}#blog`,
        url: blogUrl,
        name: `Blog & Tin Tức - ${siteName}`,
        description: `Cẩm nang ẩm thực Việt tại Manila, kinh nghiệm ăn uống và tin tức mới nhất từ ${siteName}.`,
        inLanguage: 'vi',
        publisher: {
          '@type': 'Organization',
          name: siteName,
          url: `${cleanOrigin}/`,
          logo: {
            '@type': 'ImageObject',
            url: `${cleanOrigin}/favicon-192.png`,
          },
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${blogUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Trang chủ',
            item: `${cleanOrigin}/vi`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Blog',
            item: blogUrl,
          },
        ],
      },
    ],
  }
}
