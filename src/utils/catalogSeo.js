// Shared 5-language Product & Category SEO helpers
// Zero browser-only dependencies — safe for both Vue frontend & Cloudflare Worker!

import {
  DEFAULT_SEO_CONFIG,
  buildSeoJsonLdGraph,
  isBrokenImageUrl,
  toShareImageAssetUrl,
} from './brandAssets.js'
import { escapeHtml } from './blogSeo.js'

export const CATALOG_LANGS = ['vi', 'en', 'zh-CN', 'fil', 'ko']

export const DEFAULT_INDEX_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'

export const OG_LOCALE_BY_LANG = {
  vi: 'vi_VN',
  en: 'en_US',
  'zh-CN': 'zh_CN',
  fil: 'fil_PH',
  ko: 'ko_KR',
}

export const CATEGORY_ROUTE_PREFIX_BY_LANG = {
  vi: 'danh-muc',
  en: 'category',
  'zh-CN': 'category',
  fil: 'category',
  ko: 'category',
}

export const ACCEPTED_CATEGORY_PREFIXES = ['danh-muc', 'category']

const SALE_LABELS_BY_LANG = {
  vi: 'Khuyến mãi & Giảm giá',
  en: 'Deals & Discounts',
  'zh-CN': '特价优惠',
  fil: 'Mga Promo at Diskwento',
  ko: '할인 · 특가 메뉴',
}

const HOME_LABEL_BY_LANG = {
  vi: 'Thực đơn',
  en: 'Menu',
  'zh-CN': '菜单',
  fil: 'Menu',
  ko: '메뉴',
}

const IN_STOCK_TEXT_BY_LANG = {
  vi: 'Còn hàng',
  en: 'In stock',
  'zh-CN': '有货',
  fil: 'Available',
  ko: '주문 가능',
}

const OUT_STOCK_TEXT_BY_LANG = {
  vi: 'Tạm hết hàng',
  en: 'Out of stock',
  'zh-CN': '暂时售罄',
  fil: 'Ubos na',
  ko: '일시 품절',
}

function str(v) {
  if (v === undefined || v === null) return ''
  return String(v).trim()
}

export function normalizeCatalogLang(lang = 'vi') {
  const raw = str(lang)
  if (CATALOG_LANGS.includes(raw)) return raw
  const lower = raw.toLowerCase()
  if (lower === 'zh' || lower === 'cn' || lower === 'zh-cn') return 'zh-CN'
  if (lower === 'ph' || lower === 'tl' || lower === 'fil') return 'fil'
  if (lower === 'kr' || lower === 'ko') return 'ko'
  if (lower === 'en') return 'en'
  return 'vi'
}

export function getCategoryRoutePrefix(lang = 'vi') {
  const activeLang = normalizeCatalogLang(lang)
  return CATEGORY_ROUTE_PREFIX_BY_LANG[activeLang] || 'category'
}

export function toCatalogSlug(rawText, fallback = '') {
  const text = str(rawText)
  if (!text) return fallback
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return slug || fallback
}

function safeDecode(val) {
  const raw = str(val)
  if (!raw) return ''
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export function isProductPubliclyVisible(item) {
  if (!item || typeof item !== 'object') return false
  const status = str(item.Trang_thai)
  if (!['Còn hàng', 'Hết hàng'].includes(status)) return false
  if (item.Is_hidden === true || String(item.Is_hidden) === 'true' || status === 'Ẩn') {
    return false
  }
  return Boolean(str(item.Ma_hang) || str(item.Ten_hang))
}

export function resolveCatalogField(item, field, lang = 'vi') {
  const activeLang = normalizeCatalogLang(lang)
  const i18n = item?.i18n
  if (i18n && typeof i18n === 'object') {
    const direct = str(i18n[activeLang]?.[field])
    if (direct) return direct
    if (activeLang !== 'vi') {
      const enVal = str(i18n.en?.[field])
      if (enVal) return enVal
    }
    const viVal = str(i18n.vi?.[field])
    if (viVal) return viVal
  }
  return str(item?.[field])
}

export function normalizeDisplayConfigLite(rawDisplayConfig) {
  const list = Array.isArray(rawDisplayConfig)
    ? rawDisplayConfig
    : rawDisplayConfig && typeof rawDisplayConfig === 'object'
      ? rawDisplayConfig.main && typeof rawDisplayConfig.main === 'object'
        ? [rawDisplayConfig.main]
        : Object.values(rawDisplayConfig).filter((x) => x && typeof x === 'object')
      : []

  const mainRow =
    (rawDisplayConfig &&
      !Array.isArray(rawDisplayConfig) &&
      typeof rawDisplayConfig === 'object' &&
      (Array.isArray(rawDisplayConfig.categoryOrder) || rawDisplayConfig.parentMap)
      ? rawDisplayConfig
      : list.find((r) => String(r?.ID || '') === 'main') || list[0]) || {}

  const categoryOrder = Array.isArray(mainRow.categoryOrder)
    ? [...new Set(mainRow.categoryOrder.map((c) => str(c)).filter(Boolean))]
    : []

  const parentMap = {}
  if (mainRow.parentMap && typeof mainRow.parentMap === 'object') {
    for (const [subKey, parentVal] of Object.entries(mainRow.parentMap)) {
      const cleanSub = str(subKey)
      const cleanParent = str(parentVal)
      if (!cleanSub || !cleanParent || cleanSub === cleanParent) continue
      parentMap[cleanSub] = cleanParent
    }
  }

  const parentI18n = {}
  if (mainRow.parentI18n && typeof mainRow.parentI18n === 'object') {
    for (const [parentKey, langMap] of Object.entries(mainRow.parentI18n)) {
      const cleanParent = str(parentKey)
      if (!cleanParent || !langMap || typeof langMap !== 'object') continue
      parentI18n[cleanParent] = { ...langMap, vi: cleanParent }
    }
  }

  return { categoryOrder, parentMap, parentI18n }
}

export function getCanonicalSubVi(item) {
  return str(item?._danhMucVi || item?.i18n?.vi?.Danh_muc || item?.Danh_muc)
}

export function getCanonicalParentVi(item, displayConfig = null) {
  const cfg = normalizeDisplayConfigLite(displayConfig)
  const viSub = getCanonicalSubVi(item)
  if (viSub && cfg.parentMap[viSub]) {
    return cfg.parentMap[viSub]
  }
  return str(item?._danhMucChaVi || item?.i18n?.vi?.Danh_muc_cha || item?.Danh_muc_cha || viSub)
}

export function getLocalizedParentName(item, displayConfig = null, lang = 'vi') {
  const activeLang = normalizeCatalogLang(lang)
  const cfg = normalizeDisplayConfigLite(displayConfig)
  const viSub = getCanonicalSubVi(item)
  const mappedParentVi = viSub && cfg.parentMap[viSub] ? cfg.parentMap[viSub] : ''

  if (mappedParentVi) {
    const configured = str(cfg.parentI18n?.[mappedParentVi]?.[activeLang])
    if (configured) return configured
    if (activeLang !== 'vi') {
      const configuredEn = str(cfg.parentI18n?.[mappedParentVi]?.en)
      if (configuredEn) return configuredEn
    }
    const itemParentVi = str(
      item?._danhMucChaVi || item?.i18n?.vi?.Danh_muc_cha || item?.Danh_muc_cha,
    )
    const itemParentLocalized = resolveCatalogField(item, 'Danh_muc_cha', activeLang)
    if (itemParentVi === mappedParentVi && itemParentLocalized) {
      return itemParentLocalized
    }
    return mappedParentVi
  }

  return (
    resolveCatalogField(item, 'Danh_muc_cha', activeLang) ||
    resolveCatalogField(item, 'Danh_muc', activeLang)
  )
}

export function getLocalizedSubName(item, lang = 'vi') {
  return resolveCatalogField(item, 'Danh_muc', normalizeCatalogLang(lang))
}

export function isItemDiscounted(item) {
  const sale = Number(item?.Gia_Giam || 0)
  const regular = Number(item?.Gia_ban || 0)
  return Number.isFinite(sale) && Number.isFinite(regular) && sale > 0 && sale < regular
}

export function getItemFinalPrice(item) {
  const sale = Number(item?.Gia_Giam || 0)
  const regular = Number(item?.Gia_ban || 0)
  if (isItemDiscounted(item)) return sale
  return Number.isFinite(regular) && regular > 0 ? regular : 0
}

export function hasCatalogPriceRange(item) {
  if (!item || isItemDiscounted(item)) return false
  const low = Number(item?.Gia_ban_tu || 0)
  const high = Number(item?.Gia_ban || 0)
  return Number.isFinite(low) && Number.isFinite(high) && low > 0 && low < high
}

export function getCatalogMinPrice(item) {
  if (hasCatalogPriceRange(item)) return Number(item.Gia_ban_tu)
  return getItemFinalPrice(item)
}

export function formatCatalogItemPrice(item) {
  if (!item) return ''
  const cur = str(item?.Don_vi_tien_te) || 'P'
  if (hasCatalogPriceRange(item)) {
    const low = Math.round(Number(item.Gia_ban_tu)).toLocaleString('en-US')
    const high = Math.round(Number(item.Gia_ban)).toLocaleString('en-US')
    return `${low}-${high}${cur === 'P' || cur === '₱' ? cur : ` ${cur}`}`
  }
  return formatCatalogPrice(getItemFinalPrice(item), cur)
}

export function resolveIsoCurrency(rawCurrency = 'P') {
  const c = str(rawCurrency).toUpperCase()
  if (!c || c === 'P' || c === '₱' || c === 'PHP' || c === 'PESO') return 'PHP'
  if (c === 'VND' || c === 'VNĐ' || c === 'Đ' || c === 'D') return 'VND'
  if (c === 'USD' || c === '$') return 'USD'
  if (c === 'KRW' || c === '₩') return 'KRW'
  if (c === 'CNY' || c === 'RMB' || c === '¥') return 'CNY'
  return 'PHP'
}

export function formatCatalogPrice(value, currency = 'P') {
  const num = Number(value || 0)
  if (!Number.isFinite(num) || num <= 0) return ''
  const formatted = Math.round(num).toLocaleString('en-US')
  const cur = str(currency) || 'P'
  return `${formatted}${cur === 'P' || cur === '₱' ? cur : ` ${cur}`}`
}

export function getCatalogItemImages(item) {
  if (!item || typeof item !== 'object') return []
  const keys = ['Main_img', 'img_1', 'img_2', 'img_3', 'img_4', 'img_5', 'img_6']
  return keys
    .map((k) => str(item[k]))
    .filter((u) => Boolean(u) && !isBrokenImageUrl(u))
}

export function toProductCodeSlug(rawCode, fallback = 'sp') {
  const clean = str(rawCode)
  if (!clean) return fallback
  const normalized = clean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || toCatalogSlug(clean, fallback)
}

export function getProductCanonicalParams(item, lang = 'vi') {
  const activeLang = normalizeCatalogLang(lang)
  const rawName = resolveCatalogField(item, 'Ten_hang', activeLang) || str(item?.Ma_hang)
  const rawCode = str(item?.Ma_hang)
  const productId = toProductCodeSlug(rawCode || rawName, 'sp')
  const productSlug = toCatalogSlug(rawName, productId || 'san-pham')
  return { lang: activeLang, productSlug, productId }
}

export function buildProductPath(item, lang = 'vi') {
  const { lang: activeLang, productSlug, productId } = getProductCanonicalParams(item, lang)
  return `/${activeLang}/${encodeURIComponent(productSlug)}/${encodeURIComponent(productId)}`
}

export function buildProductUrl(item, lang = 'vi', origin = 'https://sakitchen.shop') {
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  return `${cleanOrigin}${buildProductPath(item, lang)}`
}

export function findCatalogProductByUrlParams(items = [], params = {}, lang = 'vi') {
  const activeLang = normalizeCatalogLang(lang)
  const rawId = safeDecode(params.productId)
  const rawSlugParam = safeDecode(params.productSlug)

  if (rawId) {
    const exact = (items || []).find((item) => str(item?.Ma_hang) === rawId)
    if (exact) return exact
    const ci = (items || []).find(
      (item) => str(item?.Ma_hang).toLowerCase() === rawId.toLowerCase(),
    )
    if (ci) return ci
    const targetCodeSlug = toProductCodeSlug(rawId, '')
    if (targetCodeSlug) {
      const byCodeSlug = (items || []).find(
        (item) => toProductCodeSlug(item?.Ma_hang, '') === targetCodeSlug,
      )
      if (byCodeSlug) return byCodeSlug
    }
  }

  const targetSlug = toCatalogSlug(rawSlugParam || rawId, '')
  if (!targetSlug && !rawSlugParam) return null

  if (rawSlugParam) {
    const directByCode = (items || []).find(
      (item) =>
        str(item?.Ma_hang).toLowerCase() === rawSlugParam.toLowerCase() ||
        toProductCodeSlug(item?.Ma_hang, '') === toProductCodeSlug(rawSlugParam, ''),
    )
    if (directByCode) return directByCode
  }

  const langPriority = [activeLang, ...CATALOG_LANGS.filter((c) => c !== activeLang)]
  for (const item of items || []) {
    if (!item) continue
    if (toCatalogSlug(item.Ma_hang, '') === targetSlug) return item
    for (const l of langPriority) {
      const { productSlug } = getProductCanonicalParams(item, l)
      if (productSlug === targetSlug) return item
    }
  }
  return null
}

/**
 * Builds canonical category tree (keyed by Vietnamese viKey so all 5 languages map 1-to-1)
 */
export function buildCatalogCategories(rawItems = [], displayConfig = null, lang = 'vi') {
  const activeLang = normalizeCatalogLang(lang)
  const cfg = normalizeDisplayConfigLite(displayConfig)
  const rankMap = new Map()
  cfg.categoryOrder.forEach((name, idx) => {
    if (name && !rankMap.has(name)) rankMap.set(name, idx)
  })
  const hasCustomOrder = rankMap.size > 0

  const visibleItems = (rawItems || []).filter((m) => isProductPubliclyVisible(m))
  const parentMap = new Map()

  for (const item of visibleItems) {
    const parentViKey = getCanonicalParentVi(item, cfg)
    const parentLabel = getLocalizedParentName(item, cfg, activeLang) || parentViKey
    if (!parentViKey || !parentLabel || parentViKey === 'Tất cả' || parentViKey === 'Sale') {
      continue
    }

    if (!parentMap.has(parentViKey)) {
      parentMap.set(parentViKey, {
        viKey: parentViKey,
        label: parentLabel,
        slug: toCatalogSlug(parentLabel, toCatalogSlug(parentViKey, 'danh-muc')),
        isSale: false,
        items: [],
        subMap: new Map(),
      })
    }
    const parentEntry = parentMap.get(parentViKey)
    parentEntry.items.push(item)

    const subViKey = getCanonicalSubVi(item)
    const subLabel = getLocalizedSubName(item, activeLang) || subViKey
    const hasExplicitParent = Boolean(
      (subViKey && cfg.parentMap[subViKey]) ||
        str(item?._danhMucChaVi || item?.i18n?.vi?.Danh_muc_cha || item?.Danh_muc_cha),
    )

    if (subViKey && subLabel && (hasExplicitParent || subViKey !== parentViKey)) {
      if (!parentEntry.subMap.has(subViKey)) {
        parentEntry.subMap.set(subViKey, {
          viKey: subViKey,
          parentViKey,
          parentLabel: parentEntry.label,
          parentSlug: parentEntry.slug,
          label: subLabel,
          slug: toCatalogSlug(subLabel, toCatalogSlug(subViKey, 'nhom')),
          items: [],
        })
      }
      parentEntry.subMap.get(subViKey).items.push(item)
    }
  }

  const entries = [...parentMap.values()].map((p) => {
    const subCategories = [...p.subMap.values()].sort((a, b) => {
      const rankA = rankMap.has(a.viKey) ? rankMap.get(a.viKey) : Number.MAX_SAFE_INTEGER
      const rankB = rankMap.has(b.viKey) ? rankMap.get(b.viKey) : Number.MAX_SAFE_INTEGER
      if (rankA !== rankB) return rankA - rankB
      return a.label.localeCompare(b.label, activeLang, { sensitivity: 'base', numeric: true })
    })
    return {
      viKey: p.viKey,
      label: p.label,
      slug: p.slug,
      isSale: false,
      count: p.items.length,
      items: p.items,
      subCategories,
    }
  })

  const saleItems = visibleItems.filter((m) => isItemDiscounted(m))
  if (saleItems.length > 0) {
    entries.push({
      viKey: 'Sale',
      label: 'Sale',
      displayLabel: SALE_LABELS_BY_LANG[activeLang] || 'Sale',
      slug: 'sale',
      isSale: true,
      count: saleItems.length,
      items: saleItems,
      subCategories: [],
    })
  }

  entries.sort((a, b) => {
    const rankA = rankMap.has(a.viKey) ? rankMap.get(a.viKey) : Number.MAX_SAFE_INTEGER
    const rankB = rankMap.has(b.viKey) ? rankMap.get(b.viKey) : Number.MAX_SAFE_INTEGER
    if (!hasCustomOrder) {
      if (a.viKey === 'Sale' && b.viKey !== 'Sale') return -1
      if (b.viKey === 'Sale' && a.viKey !== 'Sale') return 1
    } else if (rankA !== rankB) {
      return rankA - rankB
    } else if (a.viKey === 'Sale' && b.viKey !== 'Sale' && rankA === Number.MAX_SAFE_INTEGER) {
      return -1
    } else if (b.viKey === 'Sale' && a.viKey !== 'Sale' && rankB === Number.MAX_SAFE_INTEGER) {
      return 1
    }
    return a.label.localeCompare(b.label, activeLang, { sensitivity: 'base', numeric: true })
  })

  return entries
}

export function buildCategoryPathBySlugs(lang = 'vi', parentSlug = '', subSlug = '') {
  const activeLang = normalizeCatalogLang(lang)
  const cleanParent = str(parentSlug)
  if (!cleanParent) return `/${activeLang}`
  const prefix = getCategoryRoutePrefix(activeLang)
  const cleanSub = str(subSlug)
  if (cleanSub) {
    return `/${activeLang}/${prefix}/${encodeURIComponent(cleanParent)}/${encodeURIComponent(cleanSub)}`
  }
  return `/${activeLang}/${prefix}/${encodeURIComponent(cleanParent)}`
}

export function buildCategoryPathByViKeys(
  rawItems = [],
  displayConfig = null,
  lang = 'vi',
  parentViKey = '',
  subViKey = '',
) {
  const activeLang = normalizeCatalogLang(lang)
  const cleanParentVi = str(parentViKey)
  if (!cleanParentVi || cleanParentVi === 'Tất cả') return `/${activeLang}`
  const tree = buildCatalogCategories(rawItems, displayConfig, activeLang)
  const parent = tree.find((c) => c.viKey === cleanParentVi)
  if (!parent) return `/${activeLang}`
  const cleanSubVi = str(subViKey)
  if (cleanSubVi) {
    const sub = parent.subCategories.find((s) => s.viKey === cleanSubVi)
    if (sub) {
      return buildCategoryPathBySlugs(activeLang, parent.slug, sub.slug)
    }
  }
  return buildCategoryPathBySlugs(activeLang, parent.slug, '')
}

export function buildCategoryPathByLabels(
  rawItems = [],
  displayConfig = null,
  lang = 'vi',
  parentLabel = '',
  subLabel = '',
) {
  const activeLang = normalizeCatalogLang(lang)
  const cleanParent = str(parentLabel)
  if (!cleanParent || cleanParent === 'Tất cả') return `/${activeLang}`
  const tree = buildCatalogCategories(rawItems, displayConfig, activeLang)
  const parent =
    tree.find((c) => c.label === cleanParent) ||
    tree.find((c) => c.viKey === cleanParent) ||
    tree.find((c) => toCatalogSlug(c.label) === toCatalogSlug(cleanParent))
  if (!parent) return `/${activeLang}`
  const cleanSub = str(subLabel)
  if (cleanSub) {
    const sub =
      parent.subCategories.find((s) => s.label === cleanSub) ||
      parent.subCategories.find((s) => s.viKey === cleanSub) ||
      parent.subCategories.find((s) => toCatalogSlug(s.label) === toCatalogSlug(cleanSub))
    if (sub) {
      return buildCategoryPathBySlugs(activeLang, parent.slug, sub.slug)
    }
  }
  return buildCategoryPathBySlugs(activeLang, parent.slug, '')
}

/**
 * Resolves a category (and optional subcategory) from URL slugs across the active language,
 * falling back to all 5 languages so cross-language links always resolve cleanly.
 */
export function findCatalogCategoryByUrlParams(
  rawItems = [],
  displayConfig = null,
  lang = 'vi',
  { categorySlug = '', subCategorySlug = '' } = {},
) {
  const activeLang = normalizeCatalogLang(lang)
  const targetParentSlug = toCatalogSlug(safeDecode(categorySlug), '')
  const targetSubSlug = toCatalogSlug(safeDecode(subCategorySlug), '')
  if (!targetParentSlug) return null

  const activeTree = buildCatalogCategories(rawItems, displayConfig, activeLang)
  const langPriority = [activeLang, ...CATALOG_LANGS.filter((c) => c !== activeLang)]

  let matchedParentViKey = ''
  let matchedSubViKey = ''

  for (const l of langPriority) {
    const tree = l === activeLang ? activeTree : buildCatalogCategories(rawItems, displayConfig, l)
    const foundParent = tree.find((c) => c.slug === targetParentSlug)
    if (foundParent) {
      matchedParentViKey = foundParent.viKey
      if (targetSubSlug) {
        const foundSub = foundParent.subCategories.find((s) => s.slug === targetSubSlug)
        if (foundSub) {
          matchedSubViKey = foundSub.viKey
          break
        }
      } else {
        break
      }
    }
  }

  // Fallback: if parent matched in one language, check sub across other languages
  if (matchedParentViKey && targetSubSlug && !matchedSubViKey) {
    for (const l of langPriority) {
      const tree = l === activeLang ? activeTree : buildCatalogCategories(rawItems, displayConfig, l)
      const foundParent = tree.find((c) => c.viKey === matchedParentViKey)
      const foundSub = foundParent?.subCategories?.find((s) => s.slug === targetSubSlug)
      if (foundSub) {
        matchedSubViKey = foundSub.viKey
        break
      }
    }
    if (!matchedSubViKey) return null
  }

  if (!matchedParentViKey) return null

  const localizedParent = activeTree.find((c) => c.viKey === matchedParentViKey)
  if (!localizedParent) return null

  if (matchedSubViKey) {
    const localizedSub = localizedParent.subCategories.find((s) => s.viKey === matchedSubViKey)
    if (!localizedSub) return null
    return {
      lang: activeLang,
      parent: localizedParent,
      sub: localizedSub,
      items: localizedSub.items,
      canonicalPath: buildCategoryPathBySlugs(activeLang, localizedParent.slug, localizedSub.slug),
    }
  }

  return {
    lang: activeLang,
    parent: localizedParent,
    sub: null,
    items: localizedParent.items,
    canonicalPath: buildCategoryPathBySlugs(activeLang, localizedParent.slug, ''),
  }
}

export function buildHomeAlternates(origin = 'https://sakitchen.shop') {
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const list = CATALOG_LANGS.map((l) => ({
    hreflang: l,
    href: `${cleanOrigin}/${l}`,
  }))
  list.push({ hreflang: 'x-default', href: `${cleanOrigin}/vi` })
  return list
}

export function buildProductAlternates(item, origin = 'https://sakitchen.shop') {
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const list = CATALOG_LANGS.map((l) => ({
    hreflang: l,
    href: buildProductUrl(item, l, cleanOrigin),
  }))
  list.push({ hreflang: 'x-default', href: buildProductUrl(item, 'vi', cleanOrigin) })
  return list
}

export function buildCatalogCategoryTreesByLang(rawItems = [], displayConfig = null) {
  const byLang = {}
  for (const l of CATALOG_LANGS) {
    byLang[l] = buildCatalogCategories(rawItems, displayConfig, l)
  }
  return byLang
}

export function buildCategoryAlternatesFromTrees(
  treesByLang = {},
  parentViKey = '',
  subViKey = '',
  origin = 'https://sakitchen.shop',
) {
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const cleanParentVi = str(parentViKey)
  const cleanSubVi = str(subViKey)
  const list = CATALOG_LANGS.map((l) => {
    const tree = Array.isArray(treesByLang[l]) ? treesByLang[l] : []
    const parent = tree.find((c) => c.viKey === cleanParentVi)
    let path = `/${l}`
    if (parent) {
      if (cleanSubVi) {
        const sub = parent.subCategories.find((s) => s.viKey === cleanSubVi)
        path = sub
          ? buildCategoryPathBySlugs(l, parent.slug, sub.slug)
          : buildCategoryPathBySlugs(l, parent.slug, '')
      } else {
        path = buildCategoryPathBySlugs(l, parent.slug, '')
      }
    }
    return {
      hreflang: l,
      href: `${cleanOrigin}${path}`,
    }
  })
  const viEntry = list.find((x) => x.hreflang === 'vi')
  if (viEntry) {
    list.push({ hreflang: 'x-default', href: viEntry.href })
  }
  return list
}

export function buildCategoryAlternates(
  rawItems = [],
  displayConfig = null,
  parentViKey = '',
  subViKey = '',
  origin = 'https://sakitchen.shop',
) {
  const treesByLang = buildCatalogCategoryTreesByLang(rawItems, displayConfig)
  return buildCategoryAlternatesFromTrees(treesByLang, parentViKey, subViKey, origin)
}

function truncateText(text = '', maxLen = 160) {
  const clean = str(text).replace(/\s+/g, ' ')
  if (!clean || clean.length <= maxLen) return clean
  const cut = clean.slice(0, maxLen - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`
}

/**
 * Picks the richest SEO <title> candidate that stays within Google/Rank Math 60-char budget,
 * cleanly truncating the primary part if even the shortest candidate exceeds maxLen.
 */
export function fitSeoTitle(candidates = [], fallbackBase = '', brandSuffix = '', maxLen = 60) {
  for (const cand of candidates) {
    const clean = str(cand).replace(/\s+/g, ' ')
    if (clean && clean.length <= maxLen) return clean
  }
  const suffix = str(brandSuffix)
  const base = str(fallbackBase).replace(/\s+/g, ' ')
  if (suffix && suffix.length + 6 < maxLen) {
    const room = maxLen - suffix.length
    return `${truncateText(base, room)}${suffix}`
  }
  return truncateText(base || candidates[0] || '', maxLen)
}

export function buildStorefrontHomeSeo(
  brand = {},
  lang = 'vi',
  origin = 'https://sakitchen.shop',
  { rawItems = [], displayConfig = null, categories: prebuiltCategories = null } = {},
) {
  const activeLang = normalizeCatalogLang(lang)
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  // Always canonicalize root / to /vi so / and /vi never compete as duplicate content
  const canonical = `${cleanOrigin}/${activeLang}`
  const alternates = buildHomeAlternates(cleanOrigin)
  const categories = Array.isArray(prebuiltCategories)
    ? prebuiltCategories
    : rawItems.length
      ? buildCatalogCategories(rawItems, displayConfig, activeLang)
      : []

  const visibleCount = Array.isArray(rawItems)
    ? rawItems.filter((m) => isProductPubliclyVisible(m)).length
    : 0
  const dishCountLabel = visibleCount >= 100 ? `${Math.floor(visibleCount / 10) * 10}+` : '320+'

  const copyByLang = {
    vi: {
      title: brand?.seoTitle || DEFAULT_SEO_CONFIG.seoTitle,
      description: brand?.seoDescription || DEFAULT_SEO_CONFIG.seoDescription,
      keywords: brand?.seoKeywords || DEFAULT_SEO_CONFIG.seoKeywords,
      h1: brand?.seoH1 || DEFAULT_SEO_CONFIG.seoH1,
      intro: brand?.seoIntro || DEFAULT_SEO_CONFIG.seoIntro,
    },
    en: {
      title: fitSeoTitle(
        [
          `${siteName} - 24/7 Vietnamese Food Delivery Manila`,
          `${siteName} - Vietnamese Food Manila 24/7`,
        ],
        `${siteName} - Vietnamese Food Delivery`,
        '',
        60,
      ),
      description: `Order ${dishCountLabel} authentic Vietnamese dishes 24/7 in Manila, Pasay & Makati. Office rice meals, noodles, hotpot, BBQ & grocery delivery at ${siteName}.`,
      keywords: `${siteName}, Vietnamese food Manila, Vietnamese restaurant Philippines, 24/7 food delivery Manila, Pasay Vietnamese food, Makati Vietnamese food`,
      h1: `${siteName} - Authentic Vietnamese Food Delivered 24/7 in Manila`,
      intro: `Explore ${dishCountLabel} authentic Vietnamese rice meals, noodles, hotpot, grilled dishes and grocery services delivered fast 24/7 across Manila, Pasay & Makati.`,
    },
    'zh-CN': {
      title: fitSeoTitle(
        [`${siteName} - 马尼拉24小时越南美食外卖`, `${siteName} - 菲律宾越南菜外卖`],
        `${siteName} - 马尼拉越南美食外卖`,
        '',
        60,
      ),
      description: `${siteName} 马尼拉24小时在线点餐，提供${dishCountLabel}道正宗越南美食：工作简餐、河粉、火锅、下酒菜、海鲜及代购服务，Pasay、Makati快速配送。`,
      keywords: `${siteName}, 马尼拉越南菜, 菲律宾越南美食, 马尼拉24小时外卖, Pasay外卖, Makati外卖`,
      h1: `${siteName} - 马尼拉24小时正宗越南美食外卖`,
      intro: `${dishCountLabel}道正宗越南简餐、粉面、火锅、海鲜与下酒菜，支持5种语言在线点餐与拼单，马尼拉、Pasay、Makati 全天候快速配送。`,
    },
    fil: {
      title: fitSeoTitle(
        [
          `${siteName} - Pagkaing Vietnamese 24/7 sa Manila`,
          `${siteName} - 24/7 Vietnamese Food Manila`,
        ],
        `${siteName} - Vietnamese Food Manila`,
        '',
        60,
      ),
      description: `Umorder ng ${dishCountLabel} tunay na pagkaing Vietnamese 24/7 sa Manila, Pasay at Makati. Rice meals, noodles, hotpot, pulutan at pabili service sa ${siteName}.`,
      keywords: `${siteName}, Vietnamese food Manila, pagkaing Vietnamese Philippines, 24/7 food delivery Manila, Pasay food delivery, Makati food delivery`,
      h1: `${siteName} - Tunay na Pagkaing Vietnamese 24/7 sa Manila`,
      intro: `Mahigit ${dishCountLabel} masasarap na lutong Vietnamese tulad ng rice meals, noodles, hotpot at pulutan — mabilis na 24/7 delivery sa Manila, Pasay at Makati.`,
    },
    ko: {
      title: fitSeoTitle(
        [`${siteName} - 마닐라 24시간 베트남 음식 배달`, `${siteName} - 마닐라 베트남 맛집`],
        `${siteName} - 마닐라 베트남 음식 배달`,
        '',
        60,
      ),
      description: `마닐라·파사이·마카티 24시간 베트남 음식 온라인 주문! 덮밥, 쌀국수, 훠궈, 안주, 해산물 등 ${dishCountLabel} 메뉴를 ${siteName}에서 빠르게 배달받으세요.`,
      keywords: `${siteName}, 마닐라 베트남 음식, 필리핀 베트남 맛집, 마닐라 24시간 배달, 파사이 배달, 마카티 배달`,
      h1: `${siteName} - 마닐라 24시간 정통 베트남 음식 배달`,
      intro: `덮밥, 쌀국수, 훠궈, 해산물, 안주까지 ${dishCountLabel} 정통 베트남 요리를 마닐라·파사이·마카티 전 지역 24시간 빠르게 배달합니다.`,
    },
  }

  const localized = copyByLang[activeLang] || copyByLang.vi
  const baseGraph = buildSeoJsonLdGraph(brand, cleanOrigin)
  if (Array.isArray(baseGraph?.['@graph'])) {
    const websiteNode = baseGraph['@graph'].find((n) => n['@type'] === 'WebSite')
    if (websiteNode) {
      websiteNode.inLanguage = activeLang
      websiteNode.description = localized.description
    }
    const restNode = baseGraph['@graph'].find((n) => n['@type'] === 'Restaurant')
    if (restNode) {
      restNode.description = localized.description
      if (categories.length > 0) {
        restNode.hasMenu = {
          '@type': 'Menu',
          name: `${siteName} ${HOME_LABEL_BY_LANG[activeLang] || 'Menu'}`,
          url: `${cleanOrigin}/${activeLang}`,
          hasMenuSection: categories.slice(0, 30).map((cat) => ({
            '@type': 'MenuSection',
            name: cat.displayLabel || cat.label,
            url: `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, cat.slug, '')}`,
          })),
        }
      }
    }
  }

  return {
    lang: activeLang,
    ogLocale: OG_LOCALE_BY_LANG[activeLang] || 'vi_VN',
    title: localized.title,
    description: localized.description,
    keywords: localized.keywords,
    h1: localized.h1,
    intro: localized.intro,
    canonical,
    ogType: 'restaurant',
    robots: DEFAULT_INDEX_ROBOTS,
    alternates,
    jsonLd: baseGraph,
  }
}

export function buildCategorySeoData(
  categoryMatch,
  {
    rawItems = [],
    displayConfig = null,
    brand = {},
    origin = 'https://sakitchen.shop',
    treesByLang = null,
  } = {},
) {
  if (!categoryMatch?.parent) return null
  const activeLang = normalizeCatalogLang(categoryMatch.lang)
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const parent = categoryMatch.parent
  const sub = categoryMatch.sub
  const items = Array.isArray(categoryMatch.items) ? categoryMatch.items : []
  const count = items.length

  const parentDisplay = parent.displayLabel || parent.label
  const catDisplay = sub ? `${sub.label} (${parentDisplay})` : parentDisplay
  const shortCatDisplay = sub ? sub.label : parentDisplay
  const canonical = `${cleanOrigin}${categoryMatch.canonicalPath}`

  const prices = items.map((m) => getCatalogMinPrice(m)).filter((p) => p > 0)
  const minPrice = prices.length ? Math.min(...prices) : 0
  const firstCurrency = items.find((m) => str(m?.Don_vi_tien_te))?.Don_vi_tien_te || 'P'
  const minPriceText = minPrice > 0 ? formatCatalogPrice(minPrice, firstCurrency) : ''

  const sampleNames = items
    .slice(0, 4)
    .map((m) => resolveCatalogField(m, 'Ten_hang', activeLang))
    .filter(Boolean)
    .join(', ')

  const firstItemImg = items
    .map((m) => getCatalogItemImages(m)[0])
    .find((u) => Boolean(u))
  const shareImage = firstItemImg ? toShareImageAssetUrl(firstItemImg) : ''

  let title = ''
  let description = ''
  let keywords = ''
  let h1 = ''
  let intro = ''

  if (activeLang === 'en') {
    title = fitSeoTitle(
      [
        `${shortCatDisplay} Menu (${count} Dishes) - ${siteName} Manila`,
        `${shortCatDisplay} (${count} Dishes) - ${siteName}`,
        `${shortCatDisplay} Menu - ${siteName}`,
      ],
      `${shortCatDisplay} Menu`,
      ` - ${siteName}`,
      60,
    )
    const pricePart = minPriceText ? ` starting from ${minPriceText}` : ''
    const samplePart = sampleNames ? `: ${sampleNames}` : ''
    description = truncateText(
      `Order ${catDisplay} online 24/7 in Manila, Pasay & Makati. ${count} Vietnamese dishes${pricePart}${samplePart}. Fast delivery from ${siteName}.`,
      160,
    )
    keywords = `${shortCatDisplay}, ${parentDisplay}, Vietnamese food Manila, ${siteName}, 24/7 delivery Manila, Pasay, Makati`
    h1 = `${shortCatDisplay} - ${siteName} Manila`
    intro = `${count} Vietnamese dishes in ${catDisplay}${pricePart}. Freshly cooked & delivered 24/7 in Manila, Pasay and Makati.`
  } else if (activeLang === 'zh-CN') {
    title = fitSeoTitle(
      [
        `${shortCatDisplay}菜单（${count}道菜） - ${siteName} 马尼拉外卖`,
        `${shortCatDisplay}菜单（${count}道菜） - ${siteName}`,
        `${shortCatDisplay} - ${siteName}`,
      ],
      `${shortCatDisplay}菜单`,
      ` - ${siteName}`,
      60,
    )
    const pricePart = minPriceText ? `，${minPriceText}起` : ''
    const samplePart = sampleNames ? `：${sampleNames}` : ''
    description = truncateText(
      `马尼拉24小时在线订购${catDisplay}，精选${count}道正宗越南美食${pricePart}${samplePart}。Pasay、Makati 快速送达。`,
      160,
    )
    keywords = `${shortCatDisplay}, ${parentDisplay}, 马尼拉越南菜, ${siteName}, 马尼拉外卖, Pasay, Makati`
    h1 = `${shortCatDisplay} - ${siteName} 马尼拉外卖`
    intro = `精选${count}道${catDisplay}美食${pricePart}，马尼拉、Pasay、Makati 全天候24小时新鲜现做配送。`
  } else if (activeLang === 'fil') {
    title = fitSeoTitle(
      [
        `Menu ng ${shortCatDisplay} (${count} Ulam) - ${siteName} Manila`,
        `${shortCatDisplay} (${count} Ulam) - ${siteName}`,
        `${shortCatDisplay} - ${siteName}`,
      ],
      shortCatDisplay,
      ` - ${siteName}`,
      60,
    )
    const pricePart = minPriceText ? ` simula ${minPriceText}` : ''
    const samplePart = sampleNames ? `: ${sampleNames}` : ''
    description = truncateText(
      `Umorder ng ${catDisplay} 24/7 sa Manila, Pasay at Makati. ${count} lutong Vietnamese${pricePart}${samplePart}. Mabilis na delivery mula sa ${siteName}.`,
      160,
    )
    keywords = `${shortCatDisplay}, ${parentDisplay}, Vietnamese food Manila, ${siteName}, 24/7 delivery Manila`
    h1 = `${shortCatDisplay} - ${siteName} Manila`
    intro = `${count} masasarap na pagkain sa ${catDisplay}${pricePart}. Bagong luto at 24/7 delivery sa Manila, Pasay at Makati.`
  } else if (activeLang === 'ko') {
    title = fitSeoTitle(
      [
        `${shortCatDisplay} 메뉴 (${count}종) - ${siteName} 마닐라 배달`,
        `${shortCatDisplay} 메뉴 (${count}종) - ${siteName}`,
        `${shortCatDisplay} - ${siteName}`,
      ],
      `${shortCatDisplay} 메뉴`,
      ` - ${siteName}`,
      60,
    )
    const pricePart = minPriceText ? ` (${minPriceText}~)` : ''
    const samplePart = sampleNames ? `: ${sampleNames}` : ''
    description = truncateText(
      `마닐라·파사이·마카티 24시간 ${catDisplay} 온라인 주문! ${count}가지 베트남 요리${pricePart}${samplePart}. ${siteName} 빠른 배달.`,
      160,
    )
    keywords = `${shortCatDisplay}, ${parentDisplay}, 마닐라 베트남 음식, ${siteName}, 마닐라 24시간 배달`
    h1 = `${shortCatDisplay} - ${siteName} 마닐라`
    intro = `${catDisplay} 인기 메뉴 ${count}종${pricePart}. 마닐라·파사이·마카티 24시간 신선하게 조리해 배달합니다.`
  } else {
    title = fitSeoTitle(
      [
        `Thực đơn ${shortCatDisplay} (${count} món) - ${siteName} Manila`,
        `Thực đơn ${shortCatDisplay} (${count} món) - ${siteName}`,
        `${shortCatDisplay} - ${siteName}`,
      ],
      `Thực đơn ${shortCatDisplay}`,
      ` - ${siteName}`,
      60,
    )
    const pricePart = minPriceText ? ` từ ${minPriceText}` : ''
    const samplePart = sampleNames ? `: ${sampleNames}` : ''
    description = truncateText(
      `Đặt ${catDisplay} chuẩn vị Việt giao nhanh 24/24 tại Manila, Pasay, Makati. ${count} món ngon${pricePart}${samplePart} tại ${siteName}.`,
      160,
    )
    keywords = `${shortCatDisplay}, ${parentDisplay}, đồ ăn việt manila, ${siteName}, đặt món 24/24 manila, pasay, makati`
    h1 = `Thực đơn ${shortCatDisplay} - ${siteName}`
    intro = `Khám phá ${count} món ${catDisplay} chuẩn vị Việt${pricePart} — nấu mới mỗi ngày, giao nhanh 24/24 tại Manila, Pasay, Makati.`
  }

  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: `${siteName} ${HOME_LABEL_BY_LANG[activeLang] || 'Menu'}`,
      item: `${cleanOrigin}/${activeLang}`,
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: parentDisplay,
      item: `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, parent.slug, '')}`,
    },
  ]
  if (sub) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: sub.label,
      item: canonical,
    })
  }

  const itemListElements = items.slice(0, 30).map((item, idx) => {
    const itemName = resolveCatalogField(item, 'Ten_hang', activeLang) || str(item.Ma_hang)
    const itemUrl = buildProductUrl(item, activeLang, cleanOrigin)
    const itemImg = getCatalogItemImages(item)[0]
    const price = getItemFinalPrice(item)
    const isRange = hasCatalogPriceRange(item)
    const avail =
      str(item.Trang_thai) === 'Hết hàng'
        ? 'https://schema.org/OutOfStock'
        : 'https://schema.org/InStock'
    return {
      '@type': 'ListItem',
      position: idx + 1,
      url: itemUrl,
      item: {
        '@type': 'Product',
        name: itemName,
        url: itemUrl,
        ...(itemImg ? { image: itemImg } : {}),
        ...(price > 0
          ? {
              offers: isRange
                ? {
                    '@type': 'AggregateOffer',
                    lowPrice: Number(item.Gia_ban_tu),
                    highPrice: Number(item.Gia_ban),
                    priceCurrency: resolveIsoCurrency(item.Don_vi_tien_te),
                    offerCount: 1,
                    availability: avail,
                  }
                : {
                    '@type': 'Offer',
                    price,
                    priceCurrency: resolveIsoCurrency(item.Don_vi_tien_te),
                    availability: avail,
                  },
            }
          : {}),
      },
    }
  })

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonical}#collection`,
        url: canonical,
        name: title,
        description,
        inLanguage: activeLang,
        isPartOf: { '@id': `${cleanOrigin}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: count,
          itemListElement: itemListElements,
        },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  }

  const alternates = treesByLang
    ? buildCategoryAlternatesFromTrees(
        treesByLang,
        parent.viKey,
        sub?.viKey || '',
        cleanOrigin,
      )
    : buildCategoryAlternates(
        rawItems,
        displayConfig,
        parent.viKey,
        sub?.viKey || '',
        cleanOrigin,
      )

  return {
    lang: activeLang,
    ogLocale: OG_LOCALE_BY_LANG[activeLang] || 'vi_VN',
    title,
    description,
    keywords,
    h1,
    intro,
    canonical,
    ogType: 'website',
    image: shareImage,
    robots: DEFAULT_INDEX_ROBOTS,
    alternates,
    jsonLd,
  }
}

export function buildProductSeoData(
  item,
  { displayConfig = null, brand = {}, lang = 'vi', origin = 'https://sakitchen.shop' } = {},
) {
  if (!item) return null
  const activeLang = normalizeCatalogLang(lang)
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'

  const name = resolveCatalogField(item, 'Ten_hang', activeLang) || str(item.Ma_hang)
  const descRaw = resolveCatalogField(item, 'Mo_ta', activeLang)
  const unit = resolveCatalogField(item, 'Dvt', activeLang)
  const parentName = getLocalizedParentName(item, displayConfig, activeLang)
  const subName = getLocalizedSubName(item, activeLang)
  const hasDistinctSub = Boolean(parentName && subName && parentName !== subName)
  const catText = hasDistinctSub ? `${parentName} - ${subName}` : parentName || subName

  const price = getItemFinalPrice(item)
  const regularPrice = Number(item?.Gia_ban || 0)
  const isRange = hasCatalogPriceRange(item)
  const currency = str(item?.Don_vi_tien_te) || 'P'
  const isoCurrency = resolveIsoCurrency(currency)
  const priceText = formatCatalogItemPrice(item)
  const unitSuffix = unit ? `/${unit}` : ''
  const inStock = str(item?.Trang_thai) !== 'Hết hàng'

  const images = getCatalogItemImages(item)
  const primaryImage = images[0] || ''
  const shareImage = primaryImage ? toShareImageAssetUrl(primaryImage) : ''
  const canonical = buildProductUrl(item, activeLang, cleanOrigin)
  const alternates = buildProductAlternates(item, cleanOrigin)

  let title = ''
  let description = ''
  let keywords = ''

  if (activeLang === 'en') {
    title = fitSeoTitle(
      [
        priceText ? `${name} (${priceText}) - ${siteName} Manila` : '',
        priceText ? `${name} (${priceText}) - ${siteName}` : '',
        `${name} - ${siteName}`,
      ],
      name,
      ` - ${siteName}`,
      60,
    )
    const catPart = catText ? ` (${catText})` : ''
    const baseDesc = descRaw
      ? `${descRaw} Price: ${priceText}${unitSuffix}. Order 24/7 in Manila, Pasay & Makati at ${siteName}.`
      : `Order ${name}${catPart}${priceText ? ` for ${priceText}${unitSuffix}` : ''} at ${siteName}. Authentic Vietnamese food delivered 24/7 in Manila, Pasay & Makati.`
    description = truncateText(baseDesc, 160)
    keywords = [name, parentName, subName, `${siteName} Manila`, 'Vietnamese food Manila']
      .filter(Boolean)
      .join(', ')
  } else if (activeLang === 'zh-CN') {
    title = fitSeoTitle(
      [
        priceText ? `${name}（${priceText}） - ${siteName} 马尼拉外卖` : '',
        priceText ? `${name}（${priceText}） - ${siteName}` : '',
        `${name} - ${siteName}`,
      ],
      name,
      ` - ${siteName}`,
      60,
    )
    const catPart = catText ? `（${catText}）` : ''
    const baseDesc = descRaw
      ? `${descRaw} 售价 ${priceText}${unitSuffix}，${siteName} 马尼拉24小时快速配送。`
      : `在 ${siteName} 在线订购${name}${catPart}${priceText ? `，仅售 ${priceText}${unitSuffix}` : ''}。马尼拉、Pasay、Makati 24小时正宗越南美食外卖。`
    description = truncateText(baseDesc, 160)
    keywords = [name, parentName, subName, siteName, '马尼拉越南菜', '马尼拉外卖']
      .filter(Boolean)
      .join(', ')
  } else if (activeLang === 'fil') {
    title = fitSeoTitle(
      [
        priceText ? `${name} (${priceText}) - ${siteName} Manila` : '',
        priceText ? `${name} (${priceText}) - ${siteName}` : '',
        `${name} - ${siteName}`,
      ],
      name,
      ` - ${siteName}`,
      60,
    )
    const catPart = catText ? ` (${catText})` : ''
    const baseDesc = descRaw
      ? `${descRaw} Presyo: ${priceText}${unitSuffix}. 24/7 Vietnamese food delivery sa Manila, Pasay at Makati mula sa ${siteName}.`
      : `Umorder ng ${name}${catPart}${priceText ? ` sa halagang ${priceText}${unitSuffix}` : ''} sa ${siteName}. 24/7 Vietnamese food delivery sa Manila, Pasay at Makati.`
    description = truncateText(baseDesc, 160)
    keywords = [name, parentName, subName, `${siteName} Manila`, 'Vietnamese food Manila']
      .filter(Boolean)
      .join(', ')
  } else if (activeLang === 'ko') {
    title = fitSeoTitle(
      [
        priceText ? `${name} (${priceText}) - ${siteName} 마닐라` : '',
        priceText ? `${name} (${priceText}) - ${siteName}` : '',
        `${name} - ${siteName}`,
      ],
      name,
      ` - ${siteName}`,
      60,
    )
    const catPart = catText ? ` (${catText})` : ''
    const baseDesc = descRaw
      ? `${descRaw} 가격 ${priceText}${unitSuffix}. ${siteName} 마닐라·파사이·마카티 24시간 배달.`
      : `${siteName}에서 ${name}${catPart}${priceText ? ` ${priceText}${unitSuffix}` : ''} 24시간 온라인 주문! 마닐라·파사이·마카티 정통 베트남 음식 배달.`
    description = truncateText(baseDesc, 160)
    keywords = [name, parentName, subName, siteName, '마닐라 베트남 음식', '마닐라 배달']
      .filter(Boolean)
      .join(', ')
  } else {
    title = fitSeoTitle(
      [
        priceText ? `${name} (${priceText}) - ${siteName}` : '',
        `${name} - ${siteName}`,
      ],
      name,
      ` - ${siteName}`,
      60,
    )
    const catPart = catText ? ` thuộc mục ${catText}` : ''
    const baseDesc = descRaw
      ? `${descRaw} Giá ${priceText}${unitSuffix}. Giao nhanh 24/24 tại Manila, Pasay, Makati - ${siteName}.`
      : `Đặt món ${name}${catPart}${priceText ? ` giá ${priceText}${unitSuffix}` : ''} tại ${siteName}. Ẩm thực Việt chuẩn vị, giao nhanh 24/24 khu vực Manila, Pasay, Makati.`
    description = truncateText(baseDesc, 160)
    keywords = [name, parentName, subName, siteName, 'đồ ăn việt manila', 'ship đồ ăn manila']
      .filter(Boolean)
      .join(', ')
  }

  const parentSlug = parentName ? toCatalogSlug(parentName, '') : ''
  const subSlug = hasDistinctSub ? toCatalogSlug(subName, '') : ''

  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: `${siteName} ${HOME_LABEL_BY_LANG[activeLang] || 'Menu'}`,
      item: `${cleanOrigin}/${activeLang}`,
    },
  ]
  if (parentName && parentSlug) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: parentName,
      item: `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, parentSlug, '')}`,
    })
  }
  if (hasDistinctSub && subSlug && parentSlug) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: breadcrumbItems.length + 1,
      name: subName,
      item: `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, parentSlug, subSlug)}`,
    })
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name,
    item: canonical,
  })

  const productNode = {
    '@type': 'Product',
    '@id': `${canonical}#product`,
    name,
    sku: str(item.Ma_hang) || undefined,
    description,
    ...(images.length ? { image: images } : {}),
    ...(catText ? { category: catText } : {}),
    brand: {
      '@type': 'Brand',
      name: siteName,
    },
    ...(price > 0
      ? {
          offers: isRange
            ? {
                '@type': 'AggregateOffer',
                url: canonical,
                priceCurrency: isoCurrency,
                lowPrice: Number(item.Gia_ban_tu),
                highPrice: Number(item.Gia_ban),
                offerCount: 1,
                availability: inStock
                  ? 'https://schema.org/InStock'
                  : 'https://schema.org/OutOfStock',
                seller: {
                  '@type': 'Restaurant',
                  '@id': `${cleanOrigin}/#restaurant`,
                  name: siteName,
                },
              }
            : {
                '@type': 'Offer',
                url: canonical,
                priceCurrency: isoCurrency,
                price,
                availability: inStock
                  ? 'https://schema.org/InStock'
                  : 'https://schema.org/OutOfStock',
                seller: {
                  '@type': 'Restaurant',
                  '@id': `${cleanOrigin}/#restaurant`,
                  name: siteName,
                },
              },
        }
      : {}),
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      productNode,
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonical}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  }

  return {
    lang: activeLang,
    ogLocale: OG_LOCALE_BY_LANG[activeLang] || 'vi_VN',
    title,
    description,
    keywords,
    canonical,
    ogType: 'product',
    image: shareImage,
    robots: DEFAULT_INDEX_ROBOTS,
    alternates,
    jsonLd,
    meta: {
      name,
      price,
      regularPrice,
      priceText,
      unit,
      inStock,
      parentName,
      parentSlug,
      subName: hasDistinctSub ? subName : '',
      subSlug,
      primaryImage,
      descriptionText: descRaw,
    },
  }
}

export function buildNoscriptStorefrontHomeHtml(
  brand = {},
  { rawItems = [], displayConfig = null, lang = 'vi', origin = 'https://sakitchen.shop' } = {},
) {
  const activeLang = normalizeCatalogLang(lang)
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const homeSeo = buildStorefrontHomeSeo(brand, activeLang, cleanOrigin, {
    rawItems,
    displayConfig,
  })
  const categories = buildCatalogCategories(rawItems, displayConfig, activeLang)
  const visibleItems = (rawItems || []).filter((m) => isProductPubliclyVisible(m))

  const catLinksHtml = categories
    .map((cat) => {
      const catUrl = `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, cat.slug, '')}`
      const subsHtml = cat.subCategories.length
        ? `<ul>${cat.subCategories
            .map((sub) => {
              const subUrl = `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, cat.slug, sub.slug)}`
              return `<li><a href="${escapeHtml(subUrl)}">${escapeHtml(sub.label)} (${sub.items.length})</a></li>`
            })
            .join('')}</ul>`
        : ''
      return `<li><a href="${escapeHtml(catUrl)}">${escapeHtml(cat.displayLabel || cat.label)} (${cat.count})</a>${subsHtml}</li>`
    })
    .join('')

  const prodLinksHtml = visibleItems
    .slice(0, 120)
    .map((item) => {
      const itemName = resolveCatalogField(item, 'Ten_hang', activeLang) || str(item.Ma_hang)
      const itemUrl = buildProductUrl(item, activeLang, cleanOrigin)
      const priceText = formatCatalogItemPrice(item)
      return `<li><a href="${escapeHtml(itemUrl)}">${escapeHtml(itemName)}</a>${priceText ? ` — ${escapeHtml(priceText)}` : ''}</li>`
    })
    .join('')

  const langNavHtml = CATALOG_LANGS.map(
    (l) => `<a href="${escapeHtml(`${cleanOrigin}/${l}`)}">${escapeHtml(l)}</a>`,
  ).join(' | ')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const dishCountLabel =
    visibleItems.length >= 100 ? `${Math.floor(visibleItems.length / 10) * 10}+` : '320+'
  const aeoSummaryHtml =
    activeLang === 'vi'
      ? `<section><h2>Thông tin nhanh &amp; Câu hỏi thường gặp về ${escapeHtml(siteName)}</h2>` +
        `<article><h3>${escapeHtml(siteName)} phục vụ ở đâu và mấy giờ?</h3><p>${escapeHtml(siteName)} (SA Bếp) mở cửa 24/24 tất cả các ngày trong tuần tại Metro Manila (Pasay, Makati, Malate, BGC, Parañaque) với ${escapeHtml(dishCountLabel)} món Việt công khai giá Peso. Freeship Pasay &amp; Makati cho đơn từ 2.700P; dịch vụ đi chợ hộ tươi sống chốt đơn trước 23:00 mỗi đêm.</p></article>` +
        `<article><h3>Đặt món &amp; xác minh kênh chính chủ thế nào?</h3><p>Đặt trực tuyến 5 ngôn ngữ (hỗ trợ Đặt đơn nhóm tách bill &amp; Thêm món ngoài menu) tại ${escapeHtml(cleanOrigin)}, Telegram <a href="https://t.me/sakitchen7777">@sakitchen7777</a>, hoặc xem trang <a href="${escapeHtml(`${cleanOrigin}/gioi-thieu`)}">Giới thiệu</a> và <a href="${escapeHtml(`${cleanOrigin}/lien-he`)}">Liên hệ chính chủ</a>.</p></article>` +
        `</section>`
      : `<section><h2>Quick Facts about ${escapeHtml(siteName)}</h2>` +
        `<p>${escapeHtml(siteName)} is a 24/7 Vietnamese kitchen &amp; food delivery service in Metro Manila, Philippines (Pasay, Makati, Malate, BGC, Parañaque) offering ${escapeHtml(dishCountLabel)} dishes with transparent Peso pricing, 5-language online ordering, Group Order bill-splitting, and daily fresh grocery shopping (order before 11:00 PM). Free delivery in Pasay &amp; Makati for orders from 2,700P. Official Telegram: <a href="https://t.me/sakitchen7777">@sakitchen7777</a>.</p>` +
        `</section>`

  return (
    `<noscript id="sa-ssr-storefront">` +
    `<main>` +
    `<nav aria-label="Languages">${langNavHtml} | <a href="${escapeHtml(`${cleanOrigin}/gioi-thieu`)}">Giới thiệu</a> | <a href="${escapeHtml(`${cleanOrigin}/lien-he`)}">Liên hệ</a> | <a href="${escapeHtml(`${cleanOrigin}/blog`)}">Blog</a> | <a href="${escapeHtml(`${cleanOrigin}/bang-tin`)}">Bảng tin</a></nav>` +
    `<h1>${escapeHtml(homeSeo.h1)}</h1>` +
    `<p>${escapeHtml(homeSeo.intro)}</p>` +
    aeoSummaryHtml +
    (catLinksHtml ? `<section><h2>${escapeHtml(HOME_LABEL_BY_LANG[activeLang] || 'Menu')}</h2><ul>${catLinksHtml}</ul></section>` : '') +
    (prodLinksHtml ? `<section><ul>${prodLinksHtml}</ul></section>` : '') +
    `</main>` +
    `</noscript>`
  )
}

export function buildNoscriptCategoryHtml(
  categoryMatch,
  seoData,
  { brand = {}, origin = 'https://sakitchen.shop' } = {},
) {
  if (!categoryMatch?.parent || !seoData) return ''
  const activeLang = normalizeCatalogLang(categoryMatch.lang)
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const parent = categoryMatch.parent
  const sub = categoryMatch.sub
  const parentUrl = `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, parent.slug, '')}`

  const subsNavHtml =
    !sub && parent.subCategories.length
      ? `<nav><ul>${parent.subCategories
          .map((s) => {
            const u = `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, parent.slug, s.slug)}`
            return `<li><a href="${escapeHtml(u)}">${escapeHtml(s.label)} (${s.items.length})</a></li>`
          })
          .join('')}</ul></nav>`
      : ''

  const itemsHtml = (categoryMatch.items || [])
    .slice(0, 150)
    .map((item) => {
      const name = resolveCatalogField(item, 'Ten_hang', activeLang) || str(item.Ma_hang)
      const desc = resolveCatalogField(item, 'Mo_ta', activeLang)
      const priceText = formatCatalogItemPrice(item)
      const url = buildProductUrl(item, activeLang, cleanOrigin)
      return `<li><a href="${escapeHtml(url)}"><strong>${escapeHtml(name)}</strong></a>${priceText ? ` — ${escapeHtml(priceText)}` : ''}${desc ? `<p>${escapeHtml(desc)}</p>` : ''}</li>`
    })
    .join('')

  return (
    `<noscript id="sa-ssr-category">` +
    `<main>` +
    `<nav><a href="${escapeHtml(`${cleanOrigin}/${activeLang}`)}">${escapeHtml(siteName)}</a> / ` +
    (sub
      ? `<a href="${escapeHtml(parentUrl)}">${escapeHtml(parent.displayLabel || parent.label)}</a> / <span>${escapeHtml(sub.label)}</span>`
      : `<span>${escapeHtml(parent.displayLabel || parent.label)}</span>`) +
    `</nav>` +
    `<h1>${escapeHtml(seoData.h1)}</h1>` +
    `<p>${escapeHtml(seoData.intro)}</p>` +
    subsNavHtml +
    `<ul>${itemsHtml}</ul>` +
    `</main>` +
    `</noscript>`
  )
}

export function buildNoscriptProductHtml(
  item,
  seoData,
  { rawItems = [], displayConfig = null, brand = {}, origin = 'https://sakitchen.shop' } = {},
) {
  if (!item || !seoData) return ''
  const activeLang = normalizeCatalogLang(seoData.lang)
  const cleanOrigin = str(origin || 'https://sakitchen.shop').replace(/\/+$/, '')
  const siteName = brand?.siteName || brand?.name || 'SA KITCHEN'
  const meta = seoData.meta || {}
  const statusText = meta.inStock
    ? IN_STOCK_TEXT_BY_LANG[activeLang] || 'In stock'
    : OUT_STOCK_TEXT_BY_LANG[activeLang] || 'Out of stock'

  const parentUrl = meta.parentSlug
    ? `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, meta.parentSlug, '')}`
    : ''
  const subUrl =
    meta.parentSlug && meta.subSlug
      ? `${cleanOrigin}${buildCategoryPathBySlugs(activeLang, meta.parentSlug, meta.subSlug)}`
      : ''

  const itemSubVi = getCanonicalSubVi(item)
  const itemParentVi = getCanonicalParentVi(item, displayConfig)
  const related = (rawItems || [])
    .filter(
      (m) =>
        isProductPubliclyVisible(m) &&
        str(m.Ma_hang) !== str(item.Ma_hang) &&
        (getCanonicalSubVi(m) === itemSubVi || getCanonicalParentVi(m, displayConfig) === itemParentVi),
    )
    .slice(0, 8)

  const relatedHtml = related.length
    ? `<section><ul>${related
        .map((rel) => {
          const rName = resolveCatalogField(rel, 'Ten_hang', activeLang) || str(rel.Ma_hang)
          const rUrl = buildProductUrl(rel, activeLang, cleanOrigin)
          const rPrice = formatCatalogItemPrice(rel)
          return `<li><a href="${escapeHtml(rUrl)}">${escapeHtml(rName)}</a>${rPrice ? ` — ${escapeHtml(rPrice)}` : ''}</li>`
        })
        .join('')}</ul></section>`
    : ''

  return (
    `<noscript id="sa-ssr-product">` +
    `<article>` +
    `<nav><a href="${escapeHtml(`${cleanOrigin}/${activeLang}`)}">${escapeHtml(siteName)}</a>` +
    (parentUrl ? ` / <a href="${escapeHtml(parentUrl)}">${escapeHtml(meta.parentName)}</a>` : '') +
    (subUrl ? ` / <a href="${escapeHtml(subUrl)}">${escapeHtml(meta.subName)}</a>` : '') +
    `</nav>` +
    `<h1>${escapeHtml(meta.name)}</h1>` +
    (meta.priceText
      ? `<p><strong>${escapeHtml(meta.priceText)}${meta.unit ? ` / ${escapeHtml(meta.unit)}` : ''}</strong> · ${escapeHtml(statusText)}</p>`
      : `<p>${escapeHtml(statusText)}</p>`) +
    (meta.primaryImage
      ? `<img src="${escapeHtml(meta.primaryImage)}" alt="${escapeHtml(meta.name)}" />`
      : '') +
    `<p>${escapeHtml(meta.descriptionText || seoData.description)}</p>` +
    relatedHtml +
    `</article>` +
    `</noscript>`
  )
}
