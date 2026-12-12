<script setup>
import { ref, computed, nextTick, onMounted, onActivated, onUnmounted } from 'vue'
import BlogTipTapEditor from '@/components/BlogTipTapEditor.vue'
import { getOneSheet, dispatchAction } from '@/config/api'
import { uploadImageToCloudinary } from '@/utils/imageUpload.js'
import { resolveBrandAssets, toOptimizedImageUrl } from '@/utils/brandAssets.js'
import {
  DEFAULT_TOC_TITLE,
  DEFAULT_TOC_COUNT_LABEL,
  DEFAULT_SIDEBAR_FEATURED_TITLE,
  DEFAULT_SIDEBAR_MENU_TITLE,
  DEFAULT_SIDEBAR_MENU_CTA_TEXT,
  DEFAULT_SIDEBAR_MENU_CTA_SUB,
  DEFAULT_SIDEBAR_CATEGORIES_TITLE,
  DEFAULT_SIDEBAR_MINI_TOC_TITLE,
  DEFAULT_SIDEBAR_STICKY_CTA_TITLE,
  DEFAULT_SIDEBAR_STICKY_CTA_DESC,
  DEFAULT_SIDEBAR_STICKY_CTA_BTN_TEXT,
  formatTocCountBadge,
  slugifyVi,
  normalizeBlogPost,
  normalizeBlogCategory,
  normalizeBlogSidebarConfig,
  normalizePostSidebarOverride,
  resolveSidebarFeaturedPosts,
  resolveEffectiveBlogSidebar,
  resolveSidebarBlogCategories,
  normalizeTocHiddenIds,
  isPostPubliclyVisible,
  compareBlogPosts,
  extractTocAndInjectHeadingIds,
  analyzePostSeo,
  buildAutoExcerpt,
  parseTags,
} from '@/utils/blogSeo.js'
import {
  isProductPubliclyVisible,
  buildCatalogCategories,
  getCatalogItemImages,
} from '@/utils/catalogSeo.js'

const loading = ref(true)
const saving = ref(false)
const reorderingBlog = ref(false)
const pinningPostId = ref('')
const blogDragId = ref('')
const blogDragOverId = ref('')
const posts = ref([])
const categories = ref([])
const menuDishes = ref([])
const displayConfigRaw = ref(null)
const brand = ref(resolveBrandAssets(null, 'SA KITCHEN'))

// View mode: 'list' | 'categories' | 'editor'
const activeTab = ref('list')
const statusFilter = ref('all') // 'all' | 'published' | 'draft' | 'hidden'
const categoryFilter = ref('')
const searchQuery = ref('')

// Toast
const toast = ref({ message: '', type: 'success' })
let toastTimer = null
function showToast(message, type = 'success', duration = 3200) {
  toast.value = { message, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = { message: '', type: 'success' }
  }, duration)
}

// Editor form state
function createEmptyForm() {
  return {
    ID: '',
    Title: '',
    Slug: '',
    Category_ID: '',
    Category_Name: '',
    Category_Slug: '',
    Tags: '',
    Excerpt: '',
    Content_HTML: '',
    Featured_Image: '',
    Featured_Alt: '',
    Status: 'draft',
    Author: brand.value.siteName || 'SA KITCHEN',
    Author_Role: '',
    Author_Bio: '',
    Author_Avatar: '',
    FAQ_Items: [],
    References: '',
    Focus_Keyword: '',
    SEO_Title: '',
    SEO_Description: '',
    Canonical_URL: '',
    Robots: 'index, follow',
    TOC_Enabled: true,
    TOC_Max_Level: 3,
    TOC_Default_Open: true,
    TOC_Title: DEFAULT_TOC_TITLE,
    TOC_Count_Label: DEFAULT_TOC_COUNT_LABEL,
    TOC_Show_Count: true,
    TOC_Custom_Labels: {},
    TOC_Hidden_Ids: [],
    Sidebar_Featured_Mode: 'global',
    Sidebar_Featured_Title: '',
    Sidebar_Featured_Ids: [],
    Sidebar_Override: normalizePostSidebarOverride({}),
    Pinned: false,
    Sort_order: 0,
    Created_at: 0,
    Updated_at: 0,
    Published_at: 0,
  }
}

const form = ref(createEmptyForm())
const editorBaselineJson = ref('')
const autoSlugEnabled = ref(true)
const serpPreviewMode = ref('desktop') // 'desktop' | 'mobile'
const showAdvancedSeo = ref(false)
const featuredUploading = ref(false)
const featuredInputRef = ref(null)

function snapshotFormState(f) {
  return JSON.stringify({
    Title: f.Title,
    Slug: f.Slug,
    Category_ID: f.Category_ID,
    Tags: f.Tags,
    Excerpt: f.Excerpt,
    Content_HTML: String(f.Content_HTML || '').replace(/^<p>\s*<\/p>$/i, ''),
    Featured_Image: f.Featured_Image,
    Featured_Alt: f.Featured_Alt,
    Status: f.Status,
    Author: f.Author,
    Author_Role: f.Author_Role,
    Author_Bio: f.Author_Bio,
    Author_Avatar: f.Author_Avatar,
    FAQ_Items: Array.isArray(f.FAQ_Items) ? f.FAQ_Items : [],
    References: f.References,
    Focus_Keyword: f.Focus_Keyword,
    SEO_Title: f.SEO_Title,
    SEO_Description: f.SEO_Description,
    Canonical_URL: f.Canonical_URL,
    Robots: f.Robots,
    TOC_Enabled: f.TOC_Enabled,
    TOC_Max_Level: f.TOC_Max_Level,
    TOC_Default_Open: f.TOC_Default_Open,
    TOC_Title: f.TOC_Title,
    TOC_Count_Label: f.TOC_Count_Label,
    TOC_Show_Count: Boolean(f.TOC_Show_Count),
    TOC_Custom_Labels:
      f.TOC_Custom_Labels && typeof f.TOC_Custom_Labels === 'object' ? f.TOC_Custom_Labels : {},
    TOC_Hidden_Ids: Array.isArray(f.TOC_Hidden_Ids) ? f.TOC_Hidden_Ids : [],
    Sidebar_Featured_Mode: f.Sidebar_Featured_Mode || 'global',
    Sidebar_Featured_Title: String(f.Sidebar_Featured_Title || ''),
    Sidebar_Featured_Ids: Array.isArray(f.Sidebar_Featured_Ids) ? f.Sidebar_Featured_Ids : [],
    Sidebar_Override: normalizePostSidebarOverride(f),
    Pinned: Boolean(f.Pinned),
  })
}

const hasUnsavedEditorChanges = computed(
  () =>
    activeTab.value === 'editor' &&
    Boolean(editorBaselineJson.value) &&
    snapshotFormState(form.value) !== editorBaselineJson.value,
)

function scrollAdminTop() {
  if (typeof document !== 'undefined') {
    const mainEl = document.querySelector('.crm-main')
    if (mainEl) mainEl.scrollTo({ top: 0, behavior: 'smooth' })
  }
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

// Quick inline add category inside Editor sidebar
const quickCatName = ref('')
const quickCatSaving = ref(false)

// Tags chip input inside Editor sidebar
const tagInput = ref('')

// Category manager tab state
const catForm = ref({ ID: '', Name: '', Slug: '', Description: '', Order: 0 })
const catAutoSlug = ref(true)
const catSaving = ref(false)

// Global Blog Sidebar config tab state
const sidebarForm = ref(normalizeBlogSidebarConfig(null))
const sidebarSaving = ref(false)
const globalSidebarPostSearch = ref('')
const postSidebarSearch = ref('')
const postMenuSearch = ref('')

/* =========================================================
 * DATA LOADING
 * ========================================================= */
async function loadBlogCmsData() {
  loading.value = true
  try {
    const [postsRes, catsRes, logoRes, displayRes, dishesRes] = await Promise.all([
      getOneSheet('blog_posts'),
      getOneSheet('blog_categories'),
      getOneSheet('logo'),
      getOneSheet('display_config').catch(() => ({ data: [] })),
      getOneSheet('hang_hoa').catch(() => ({ data: [] })),
    ])
    posts.value = (postsRes?.data || [])
      .map((row) => normalizeBlogPost(row))
      .sort(compareBlogPosts)
    categories.value = (catsRes?.data || [])
      .map((row) => normalizeBlogCategory(row))
      .sort((a, b) => a.Order - b.Order || a.Name.localeCompare(b.Name))
    menuDishes.value = (dishesRes?.data || []).filter((m) => isProductPubliclyVisible(m))
    const logoRow = logoRes?.data?.[0] || null
    brand.value = resolveBrandAssets(logoRow, 'SA KITCHEN')
    const displayRow =
      (displayRes?.data || []).find((r) => r.ID === 'main' || r.ID === 'DEFAULT') ||
      displayRes?.data?.[0] ||
      null
    displayConfigRaw.value = displayRow
    sidebarForm.value = normalizeBlogSidebarConfig(displayRow?.blogSidebarConfig)
  } catch (err) {
    console.error('loadBlogCmsData error:', err)
    showToast('Không tải được dữ liệu bài viết. Kiểm tra kết nối Firebase Rules!', 'error', 4500)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadBlogCmsData()
})

let hasMountedOnce = false
onActivated(() => {
  if (!hasMountedOnce) {
    hasMountedOnce = true
    return
  }
  if (activeTab.value !== 'editor') {
    loadBlogCmsData()
  }
})

onUnmounted(() => {
  if (toastTimer) clearTimeout(toastTimer)
})

/* =========================================================
 * COMPUTEDS: COUNTS, FILTERS, LIVE TOC, LIVE SEO
 * ========================================================= */
const statusCounts = computed(() => {
  const all = posts.value.length
  let published = 0
  let draft = 0
  let hidden = 0
  for (const p of posts.value) {
    if (p.Status === 'published') published++
    else if (p.Status === 'hidden') hidden++
    else draft++
  }
  return { all, published, draft, hidden }
})

const categoryPostCountMap = computed(() => {
  const map = new Map()
  for (const p of posts.value) {
    const key = p.Category_ID || p.Category_Slug
    if (!key) continue
    map.set(key, (map.get(key) || 0) + 1)
  }
  return map
})

function getCategoryPostCount(cat) {
  return categoryPostCountMap.value.get(cat.ID) || categoryPostCountMap.value.get(cat.Slug) || 0
}

const filteredPosts = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return posts.value.filter((p) => {
    if (statusFilter.value !== 'all' && p.Status !== statusFilter.value) return false
    if (categoryFilter.value) {
      if (p.Category_ID !== categoryFilter.value && p.Category_Slug !== categoryFilter.value) {
        return false
      }
    }
    if (q) {
      const hay = `${p.Title} ${p.Slug} ${p.Focus_Keyword} ${p.Category_Name} ${p.Tags}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const canReorderBlog = computed(
  () =>
    statusFilter.value === 'all' &&
    !categoryFilter.value &&
    !searchQuery.value.trim() &&
    !reorderingBlog.value,
)

const pinnedBlogCount = computed(() => posts.value.filter((p) => Boolean(p.Pinned)).length)

const blogOrderIndexMap = computed(() => new Map(posts.value.map((p, idx) => [p.ID, idx])))

function getBlogGlobalPos(post) {
  return (blogOrderIndexMap.value.get(post?.ID) ?? 0) + 1
}

function getAllowedBlogPositions(post) {
  const total = posts.value.length
  if (!total) return [1]
  const pinnedTotal = pinnedBlogCount.value
  if (post?.Pinned) {
    return Array.from({ length: Math.max(1, pinnedTotal) }, (_, i) => i + 1)
  }
  const start = pinnedTotal + 1
  const count = Math.max(1, total - pinnedTotal)
  return Array.from({ length: count }, (_, i) => start + i)
}

function canMoveBlogPost(post, delta) {
  if (!canReorderBlog.value || !post?.ID) return false
  const curIdx = blogOrderIndexMap.value.get(post.ID)
  if (curIdx === undefined) return false
  const nextIdx = curIdx + delta
  const pinnedTotal = pinnedBlogCount.value
  const minIdx = post.Pinned ? 0 : pinnedTotal
  const maxIdx = post.Pinned ? pinnedTotal - 1 : posts.value.length - 1
  return nextIdx >= minIdx && nextIdx <= maxIdx
}

async function commitBlogOrder(nextOrdered, successMessage = 'Đã cập nhật vị trí bài viết') {
  if (reorderingBlog.value) return
  reorderingBlog.value = true
  const prevSnapshot = posts.value.map((item) => ({ ...item }))
  posts.value = nextOrdered.map((item, idx) => ({
    ...item,
    Sort_order: idx + 1,
  }))
  try {
    const res = await dispatchAction({
      action: 'reorderBlogPosts',
      ids: nextOrdered.map((item) => item.ID),
    })
    if (!res?.success) throw new Error(res?.message || 'Lỗi đổi vị trí')
    showToast(successMessage)
  } catch (err) {
    posts.value = prevSnapshot
    showToast(err?.message || 'Không thể đổi vị trí bài viết', 'error')
  } finally {
    reorderingBlog.value = false
  }
}

async function moveBlogPostByDelta(post, delta) {
  if (!canMoveBlogPost(post, delta)) return
  const list = [...posts.value]
  const curIdx = list.findIndex((item) => item.ID === post.ID)
  if (curIdx < 0) return
  const targetIdx = curIdx + delta
  const [moved] = list.splice(curIdx, 1)
  list.splice(targetIdx, 0, moved)
  await commitBlogOrder(list, `Đã chuyển bài viết sang vị trí #${targetIdx + 1}`)
}

async function jumpBlogPostToPosition(post, targetOneBased) {
  if (!canReorderBlog.value || !post?.ID) return
  const list = [...posts.value]
  const curIdx = list.findIndex((item) => item.ID === post.ID)
  if (curIdx < 0) return
  const pinnedTotal = pinnedBlogCount.value
  const minIdx = post.Pinned ? 0 : pinnedTotal
  const maxIdx = post.Pinned ? Math.max(0, pinnedTotal - 1) : list.length - 1
  const clampedIdx = Math.min(maxIdx, Math.max(minIdx, Number(targetOneBased || 1) - 1))
  if (clampedIdx === curIdx) return
  const [moved] = list.splice(curIdx, 1)
  list.splice(clampedIdx, 0, moved)
  await commitBlogOrder(list, `Đã chuyển bài viết sang vị trí #${clampedIdx + 1}`)
}

async function quickToggleBlogPin(post) {
  if (!post?.ID || pinningPostId.value) return
  const nextPinned = !Boolean(post.Pinned)
  pinningPostId.value = post.ID
  try {
    const res = await dispatchAction({
      action: 'toggleBlogPostPin',
      ID: post.ID,
      Pinned: nextPinned,
    })
    if (!res?.success) throw new Error(res?.message || 'Lỗi ghim bài viết')
    await loadBlogCmsData()
    showToast(nextPinned ? 'Đã ghim bài viết lên đầu trang Blog!' : 'Đã bỏ ghim bài viết')
  } catch (err) {
    showToast(err?.message || 'Không thể cập nhật trạng thái ghim', 'error')
  } finally {
    pinningPostId.value = ''
  }
}

function onBlogDragStart(e, post) {
  if (!canReorderBlog.value || !post?.ID) {
    e.preventDefault()
    return
  }
  blogDragId.value = post.ID
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', post.ID)
  }
}

function onBlogDragOver(e, post) {
  if (!blogDragId.value || !post?.ID || blogDragId.value === post.ID) return
  e.preventDefault()
  blogDragOverId.value = post.ID
}

async function onBlogDrop(e, targetPost) {
  e.preventDefault()
  const srcId = blogDragId.value
  blogDragId.value = ''
  blogDragOverId.value = ''
  if (!srcId || !targetPost?.ID || srcId === targetPost.ID || !canReorderBlog.value) return

  const list = [...posts.value]
  const srcIdx = list.findIndex((item) => item.ID === srcId)
  const rawTargetIdx = list.findIndex((item) => item.ID === targetPost.ID)
  if (srcIdx < 0 || rawTargetIdx < 0) return

  const srcPost = list[srcIdx]
  const pinnedTotal = pinnedBlogCount.value
  const minIdx = srcPost.Pinned ? 0 : pinnedTotal
  const maxIdx = srcPost.Pinned ? Math.max(0, pinnedTotal - 1) : list.length - 1
  const clampedIdx = Math.min(maxIdx, Math.max(minIdx, rawTargetIdx))
  if (clampedIdx === srcIdx) return

  const [moved] = list.splice(srcIdx, 1)
  list.splice(clampedIdx, 0, moved)
  await commitBlogOrder(list, `Đã chuyển bài viết sang vị trí #${clampedIdx + 1}`)
}

function onBlogDragEnd() {
  blogDragId.value = ''
  blogDragOverId.value = ''
}

// Live Auto TOC Preview for current editor content
const liveTocResult = computed(() =>
  extractTocAndInjectHeadingIds(form.value.Content_HTML || '', {
    maxLevel: form.value.TOC_Max_Level,
    customLabels: form.value.TOC_Custom_Labels,
    hiddenIds: form.value.TOC_Hidden_Ids,
  }),
)
const liveTocItems = computed(() => liveTocResult.value.tocItems)
const liveAllTocItems = computed(() => liveTocResult.value.allTocItems)
const liveTocPreviewTitle = computed(
  () => String(form.value.TOC_Title || '').trim() || DEFAULT_TOC_TITLE,
)
const liveTocCountText = computed(() =>
  formatTocCountBadge(
    liveTocItems.value.length,
    form.value.TOC_Count_Label,
    form.value.TOC_Show_Count,
  ),
)
const hasTocCustomizations = computed(() =>
  liveAllTocItems.value.some((item) => Boolean(item.customText) || item.hidden),
)

const tocTitleSuggestions = computed(() => {
  const list = []
  const kw = String(form.value.Focus_Keyword || '').trim()
  const rawTitle = String(form.value.Title || '').trim()
  if (kw) {
    const capKw = kw.charAt(0).toUpperCase() + kw.slice(1)
    list.push({ label: `Nội dung: ${capKw}`, value: `Nội dung chính: ${capKw}` })
    list.push({ label: `Mục lục ${kw}`, value: `Mục lục ${kw}` })
  }
  if (rawTitle) {
    const shortTitle =
      rawTitle.split(/[—–|:-]/)[0].trim().slice(0, 44) || rawTitle.slice(0, 44)
    if (shortTitle && (!kw || shortTitle.toLowerCase() !== kw.toLowerCase())) {
      list.push({ label: 'Theo tiêu đề bài', value: `Nội dung chính: ${shortTitle}` })
    }
  }
  list.push({ label: 'Nội dung chính', value: 'Nội dung chính bài viết' })
  list.push({ label: 'Mặc định', value: DEFAULT_TOC_TITLE })
  return list
})

const tocInputRefs = new Map()
function setTocInputRef(id, el) {
  if (el) tocInputRefs.set(id, el)
  else tocInputRefs.delete(id)
}

function getCustomTocLabel(id) {
  const map = form.value.TOC_Custom_Labels
  if (!map || typeof map !== 'object') return ''
  return String(map[id] ?? '')
}

function setCustomTocLabel(id, value) {
  const next = { ...form.value.TOC_Custom_Labels }
  if (String(value || '').trim()) {
    next[id] = String(value)
  } else {
    delete next[id]
  }
  form.value.TOC_Custom_Labels = next
}

function clearCustomTocLabel(id) {
  const next = { ...form.value.TOC_Custom_Labels }
  delete next[id]
  form.value.TOC_Custom_Labels = next
}

function copyOriginalToTocInput(item) {
  if (!item || item.hidden) return
  setCustomTocLabel(item.id, item.originalText)
  nextTick(() => {
    const inputEl = tocInputRefs.get(item.id)
    if (inputEl && typeof inputEl.focus === 'function') {
      inputEl.focus()
      if (typeof inputEl.select === 'function') inputEl.select()
    }
  })
}

function toggleTocItemHidden(id) {
  const current = Array.isArray(form.value.TOC_Hidden_Ids) ? [...form.value.TOC_Hidden_Ids] : []
  const idx = current.indexOf(id)
  if (idx >= 0) current.splice(idx, 1)
  else current.push(id)
  form.value.TOC_Hidden_Ids = current
}

function resetAllTocCustomizations() {
  form.value.TOC_Custom_Labels = {}
  form.value.TOC_Hidden_Ids = []
}

/* =========================================================
 * BLOG SIDEBAR CONFIG & FEATURED POST PICKERS (GLOBAL + PER-POST)
 * ========================================================= */
const publishedPostsPool = computed(() => posts.value.filter((p) => isPostPubliclyVisible(p)))

const allMenuCategoriesPool = computed(() => {
  if (!menuDishes.value.length) return []
  return buildCatalogCategories(menuDishes.value, displayConfigRaw.value, 'vi')
    .filter((c) => !c.isSale && c.count > 0)
    .map((c) => ({
      viKey: c.viKey,
      label: c.label,
      count: c.count,
      thumb: (c.items || []).map((m) => getCatalogItemImages(m)[0]).find(Boolean) || '',
    }))
})

const globalPreviewMenuCats = computed(() =>
  allMenuCategoriesPool.value.slice(0, Number(sidebarForm.value.menuMaxCount) || 6),
)

const allBlogCategoriesPool = computed(() => {
  const countMap = new Map()
  for (const p of publishedPostsPool.value) {
    if (!p.Category_Slug) continue
    countMap.set(p.Category_Slug, (countMap.get(p.Category_Slug) || 0) + 1)
  }
  return categories.value
    .filter((c) => c.Slug)
    .map((c) => ({
      Slug: c.Slug,
      Name: c.Name || c.Slug,
      count: countMap.get(c.Slug) || 0,
    }))
})

function buildBlogCategoryEditorRows(source, pickedSlugs, customLabels) {
  const pool = allBlogCategoriesPool.value
  const labelMap = customLabels && typeof customLabels === 'object' ? customLabels : {}
  const bySlug = new Map(pool.map((c) => [c.Slug, c]))

  if (source === 'manual') {
    const cleanSlugs = normalizeTocHiddenIds(pickedSlugs).filter((s) => bySlug.has(s))
    const pickedSet = new Set(cleanSlugs)
    const visibleRows = cleanSlugs.map((slug) => {
      const cat = bySlug.get(slug)
      return {
        Slug: cat.Slug,
        originalName: cat.Name,
        customLabel: String(labelMap[cat.Slug] || ''),
        count: cat.count,
        visible: true,
      }
    })
    const hiddenRows = pool
      .filter((c) => !pickedSet.has(c.Slug))
      .map((cat) => ({
        Slug: cat.Slug,
        originalName: cat.Name,
        customLabel: String(labelMap[cat.Slug] || ''),
        count: cat.count,
        visible: false,
      }))
    return [...visibleRows, ...hiddenRows]
  }

  const activeRows = pool
    .filter((c) => c.count > 0)
    .map((cat) => ({
      Slug: cat.Slug,
      originalName: cat.Name,
      customLabel: String(labelMap[cat.Slug] || ''),
      count: cat.count,
      visible: true,
    }))
  const zeroRows = pool
    .filter((c) => c.count <= 0)
    .map((cat) => ({
      Slug: cat.Slug,
      originalName: cat.Name,
      customLabel: String(labelMap[cat.Slug] || ''),
      count: cat.count,
      visible: false,
    }))
  return [...activeRows, ...zeroRows]
}

const globalCategoryEditorRows = computed(() =>
  buildBlogCategoryEditorRows(
    sidebarForm.value.categoriesMode,
    sidebarForm.value.categorySlugs,
    sidebarForm.value.categoryLabels,
  ),
)

const globalVisibleCategoryCount = computed(
  () => globalCategoryEditorRows.value.filter((r) => r.visible).length,
)

const hasGlobalCategoryCustomizations = computed(
  () =>
    sidebarForm.value.categoriesMode === 'manual' ||
    Object.keys(sidebarForm.value.categoryLabels || {}).length > 0,
)

const globalPreviewBlogCats = computed(() =>
  resolveSidebarBlogCategories(
    {
      visible: Boolean(sidebarForm.value.enabled && sidebarForm.value.showCategories),
      source: sidebarForm.value.categoriesMode,
      categorySlugs: sidebarForm.value.categorySlugs,
      customLabels: sidebarForm.value.categoryLabels,
    },
    categories.value,
    posts.value,
  ),
)

function toggleGlobalSidebarCategory(slug) {
  const visibleSlugs = globalCategoryEditorRows.value.filter((r) => r.visible).map((r) => r.Slug)
  const idx = visibleSlugs.indexOf(slug)
  if (idx >= 0) visibleSlugs.splice(idx, 1)
  else visibleSlugs.push(slug)
  sidebarForm.value.categoriesMode = 'manual'
  sidebarForm.value.categorySlugs = visibleSlugs
}

function moveGlobalSidebarCategory(slug, delta) {
  const visibleSlugs = globalCategoryEditorRows.value.filter((r) => r.visible).map((r) => r.Slug)
  const idx = visibleSlugs.indexOf(slug)
  const target = idx + delta
  if (idx < 0 || target < 0 || target >= visibleSlugs.length) return
  const [moved] = visibleSlugs.splice(idx, 1)
  visibleSlugs.splice(target, 0, moved)
  sidebarForm.value.categoriesMode = 'manual'
  sidebarForm.value.categorySlugs = visibleSlugs
}

function setGlobalSidebarCategoryLabel(slug, val) {
  const next = { ...sidebarForm.value.categoryLabels }
  if (String(val || '').trim()) next[slug] = String(val)
  else delete next[slug]
  sidebarForm.value.categoryLabels = next
}

function resetGlobalSidebarCategories() {
  sidebarForm.value.categoriesMode = 'auto'
  sidebarForm.value.categorySlugs = []
  sidebarForm.value.categoryLabels = {}
}

const globalSelectedFeaturedPosts = computed(() => {
  const byId = new Map(posts.value.map((p) => [p.ID, p]))
  return (sidebarForm.value.featuredPostIds || []).map((id) => byId.get(id)).filter(Boolean)
})

const globalPickerCandidates = computed(() => {
  const pickedSet = new Set(sidebarForm.value.featuredPostIds || [])
  const q = globalSidebarPostSearch.value.trim().toLowerCase()
  return publishedPostsPool.value
    .filter((p) => !pickedSet.has(p.ID))
    .filter((p) => {
      if (!q) return true
      return `${p.Title} ${p.Category_Name} ${p.Slug}`.toLowerCase().includes(q)
    })
    .slice(0, 12)
})

const globalSidebarPreview = computed(() =>
  resolveSidebarFeaturedPosts(null, posts.value, sidebarForm.value),
)

function addGlobalFeaturedPost(postId) {
  if (!postId) return
  const cur = Array.isArray(sidebarForm.value.featuredPostIds)
    ? [...sidebarForm.value.featuredPostIds]
    : []
  if (cur.includes(postId)) return
  cur.push(postId)
  sidebarForm.value.featuredPostIds = cur
}

function removeGlobalFeaturedPost(postId) {
  sidebarForm.value.featuredPostIds = (sidebarForm.value.featuredPostIds || []).filter(
    (id) => id !== postId,
  )
}

function moveGlobalFeaturedPost(idx, delta) {
  const list = [...(sidebarForm.value.featuredPostIds || [])]
  const nextIdx = idx + delta
  if (nextIdx < 0 || nextIdx >= list.length) return
  const [moved] = list.splice(idx, 1)
  list.splice(nextIdx, 0, moved)
  sidebarForm.value.featuredPostIds = list
}

async function saveSidebarConfig() {
  sidebarSaving.value = true
  try {
    const res = await dispatchAction({
      action: 'saveBlogSidebarConfig',
      data: { ...sidebarForm.value },
    })
    if (!res?.success) throw new Error(res?.message || 'Lưu cấu hình Sidebar thất bại')
    sidebarForm.value = normalizeBlogSidebarConfig(res.data || sidebarForm.value)
    showToast('Đã lưu cấu hình Sidebar cho trang đọc Blog!')
  } catch (err) {
    showToast(err?.message || 'Lưu cấu hình Sidebar thất bại', 'error', 4200)
  } finally {
    sidebarSaving.value = false
  }
}

function resetSidebarConfigDefaults() {
  sidebarForm.value = normalizeBlogSidebarConfig(null)
  showToast('Đã khôi phục mặc định (bấm Lưu cấu hình Sidebar để áp dụng)')
}

// Per-post 4-block Sidebar Override + Live Visual Preview helpers
const postSidebarOv = computed(() => normalizePostSidebarOverride(form.value))

const effectivePostSidebar = computed(() =>
  resolveEffectiveBlogSidebar(form.value, posts.value, sidebarForm.value),
)

function clonePostSidebarOverride() {
  const cur = normalizePostSidebarOverride(form.value)
  return {
    layout: cur.layout,
    featured: { ...cur.featured, postIds: [...cur.featured.postIds] },
    menu: { ...cur.menu, itemKeys: [...cur.menu.itemKeys] },
    categories: {
      ...cur.categories,
      categorySlugs: [...cur.categories.categorySlugs],
      customLabels: { ...cur.categories.customLabels },
    },
    miniToc: { ...cur.miniToc },
    stickyCta: { ...cur.stickyCta },
  }
}

function commitPostSidebarOverride(nextOv) {
  form.value.Sidebar_Override = nextOv
  if (nextOv.featured.mode === 'hidden') {
    form.value.Sidebar_Featured_Mode = 'hidden'
    form.value.Sidebar_Featured_Title = ''
    form.value.Sidebar_Featured_Ids = []
  } else if (nextOv.featured.mode === 'custom') {
    form.value.Sidebar_Featured_Mode = nextOv.featured.source === 'manual' ? 'manual' : 'auto'
    form.value.Sidebar_Featured_Title = nextOv.featured.title || ''
    form.value.Sidebar_Featured_Ids =
      nextOv.featured.source === 'manual' ? [...nextOv.featured.postIds] : []
  } else {
    form.value.Sidebar_Featured_Mode = 'global'
    form.value.Sidebar_Featured_Title = ''
    form.value.Sidebar_Featured_Ids = []
  }
}

function setPostSidebarLayout(val) {
  const next = clonePostSidebarOverride()
  next.layout = val === 'show' || val === 'hide' ? val : 'global'
  commitPostSidebarOverride(next)
}

function setPostSidebarBlockMode(blockKey, modeVal) {
  const next = clonePostSidebarOverride()
  if (!next[blockKey]) return
  next[blockKey].mode = modeVal === 'custom' || modeVal === 'hidden' ? modeVal : 'global'
  commitPostSidebarOverride(next)
}

function updatePostSidebarBlock(blockKey, patch) {
  const next = clonePostSidebarOverride()
  if (!next[blockKey]) return
  next[blockKey] = { ...next[blockKey], ...patch }
  commitPostSidebarOverride(next)
}

function resetPostSidebarToGlobal() {
  commitPostSidebarOverride(normalizePostSidebarOverride({}))
}

const postFeaturedRowSummary = computed(() => {
  const f = postSidebarOv.value.featured
  if (f.mode === 'hidden') return 'Đang ẩn riêng ở bài này'
  if (f.mode === 'custom') {
    const title = f.title || sidebarForm.value.featuredTitle
    return f.source === 'manual'
      ? `Tùy chỉnh: "${title}" · Tự chọn (${f.postIds.length} bài)`
      : `Tùy chỉnh: "${title}" · Tự động (${f.maxCount || sidebarForm.value.featuredMaxCount} bài)`
  }
  if (!sidebarForm.value.showFeatured) return 'Theo chung: Đang ẩn'
  return `Theo chung: "${sidebarForm.value.featuredTitle}" · ${
    sidebarForm.value.featuredMode === 'manual'
      ? `Tự chọn (${sidebarForm.value.featuredPostIds.length} bài)`
      : `Tự động (${sidebarForm.value.featuredMaxCount} bài)`
  }`
})

const postMenuRowSummary = computed(() => {
  const m = postSidebarOv.value.menu
  if (m.mode === 'hidden') return 'Đang ẩn riêng ở bài này'
  if (m.mode === 'custom') {
    const title = m.title || sidebarForm.value.menuTitle
    return m.source === 'manual'
      ? `Tùy chỉnh: "${title}" · Tự chọn (${m.itemKeys.length} nhóm món)`
      : `Tùy chỉnh: "${title}" · Tự động (${m.maxCount || sidebarForm.value.menuMaxCount} nhóm)`
  }
  if (!sidebarForm.value.showMenu) return 'Theo chung: Đang ẩn'
  return `Theo chung: "${sidebarForm.value.menuTitle}" (${sidebarForm.value.menuMaxCount} nhóm)`
})

const postCategoriesRowSummary = computed(() => {
  const c = postSidebarOv.value.categories
  if (c.mode === 'hidden') return 'Đang ẩn riêng ở bài này'
  if (c.mode === 'custom') {
    const title = c.title || sidebarForm.value.categoriesTitle
    if (c.source === 'manual') {
      return `Tùy chỉnh: "${title}" · ${c.categorySlugs.length}/${allBlogCategoriesPool.value.length} chuyên mục`
    }
    const renamed = Object.keys(c.customLabels || {}).length
    return renamed > 0
      ? `Tùy chỉnh: "${title}" · Đổi tên ${renamed} mục`
      : `Tùy chỉnh: "${title}" · Tự động`
  }
  return sidebarForm.value.showCategories
    ? `Theo chung: "${sidebarForm.value.categoriesTitle}"${
        sidebarForm.value.categoriesMode === 'manual'
          ? ` (${sidebarForm.value.categorySlugs.length} mục)`
          : ''
      }`
    : 'Theo chung: Đang ẩn'
})

// Per-post Blog Categories checklist & rename helpers
const postCategoryEditorRows = computed(() =>
  buildBlogCategoryEditorRows(
    postSidebarOv.value.categories.source,
    postSidebarOv.value.categories.categorySlugs,
    postSidebarOv.value.categories.customLabels,
  ),
)

const postVisibleCategoryCount = computed(
  () => postCategoryEditorRows.value.filter((r) => r.visible).length,
)

const hasPostCategoryCustomizations = computed(
  () =>
    postSidebarOv.value.categories.source === 'manual' ||
    Object.keys(postSidebarOv.value.categories.customLabels || {}).length > 0,
)

function togglePostSidebarCategory(slug) {
  const visibleSlugs = postCategoryEditorRows.value.filter((r) => r.visible).map((r) => r.Slug)
  const idx = visibleSlugs.indexOf(slug)
  if (idx >= 0) visibleSlugs.splice(idx, 1)
  else visibleSlugs.push(slug)
  updatePostSidebarBlock('categories', { source: 'manual', categorySlugs: visibleSlugs })
}

function movePostSidebarCategory(slug, delta) {
  const visibleSlugs = postCategoryEditorRows.value.filter((r) => r.visible).map((r) => r.Slug)
  const idx = visibleSlugs.indexOf(slug)
  const target = idx + delta
  if (idx < 0 || target < 0 || target >= visibleSlugs.length) return
  const [moved] = visibleSlugs.splice(idx, 1)
  visibleSlugs.splice(target, 0, moved)
  updatePostSidebarBlock('categories', { source: 'manual', categorySlugs: visibleSlugs })
}

function setPostSidebarCategoryLabel(slug, val) {
  const next = { ...postSidebarOv.value.categories.customLabels }
  if (String(val || '').trim()) next[slug] = String(val)
  else delete next[slug]
  updatePostSidebarBlock('categories', { customLabels: next })
}

function resetPostSidebarCategories() {
  updatePostSidebarBlock('categories', { source: 'auto', categorySlugs: [], customLabels: {} })
}

const postMiniTocRowSummary = computed(() => {
  const t = postSidebarOv.value.miniToc
  if (t.mode === 'hidden') return 'Đang ẩn riêng ở bài này'
  if (t.mode === 'custom') return `Tùy chỉnh: "${t.title || sidebarForm.value.miniTocTitle}"`
  return sidebarForm.value.showMiniToc
    ? `Theo chung: "${sidebarForm.value.miniTocTitle}"`
    : 'Theo chung: Đang ẩn'
})

const postStickyCtaRowSummary = computed(() => {
  const c = postSidebarOv.value.stickyCta
  if (c.mode === 'hidden') return 'Đang ẩn riêng ở bài này'
  if (c.mode === 'custom') {
    const btn = c.btnText || sidebarForm.value.stickyCtaBtnText
    return `Tùy chỉnh: "${btn}"${c.btnUrl ? ` → ${c.btnUrl}` : ''}`
  }
  return sidebarForm.value.showStickyCta
    ? `Theo chung: "${sidebarForm.value.stickyCtaBtnText}"`
    : 'Theo chung: Đang ẩn'
})

// Per-post featured posts manual picker helpers
const postSelectedFeaturedPosts = computed(() => {
  const byId = new Map(posts.value.map((p) => [p.ID, p]))
  return postSidebarOv.value.featured.postIds
    .filter((id) => !form.value.ID || id !== form.value.ID)
    .map((id) => byId.get(id))
    .filter(Boolean)
})

const postPickerCandidates = computed(() => {
  const pickedSet = new Set(postSidebarOv.value.featured.postIds)
  const q = postSidebarSearch.value.trim().toLowerCase()
  return publishedPostsPool.value
    .filter((p) => p.ID !== form.value.ID && !pickedSet.has(p.ID))
    .filter((p) => {
      if (!q) return true
      return `${p.Title} ${p.Category_Name} ${p.Slug}`.toLowerCase().includes(q)
    })
    .slice(0, 8)
})

function addPostFeaturedPost(postId) {
  if (!postId || postId === form.value.ID) return
  const cur = [...postSidebarOv.value.featured.postIds]
  if (cur.includes(postId)) return
  cur.push(postId)
  updatePostSidebarBlock('featured', { postIds: cur })
}

function removePostFeaturedPost(postId) {
  updatePostSidebarBlock('featured', {
    postIds: postSidebarOv.value.featured.postIds.filter((id) => id !== postId),
  })
}

function movePostFeaturedPost(idx, delta) {
  const list = [...postSidebarOv.value.featured.postIds]
  const nextIdx = idx + delta
  if (nextIdx < 0 || nextIdx >= list.length) return
  const [moved] = list.splice(idx, 1)
  list.splice(nextIdx, 0, moved)
  updatePostSidebarBlock('featured', { postIds: list })
}

// Per-post Menu Category manual picker helpers
const postSelectedMenuCats = computed(() => {
  const byKey = new Map(allMenuCategoriesPool.value.map((c) => [c.viKey, c]))
  return postSidebarOv.value.menu.itemKeys.map((k) => byKey.get(k)).filter(Boolean)
})

const postMenuCandidates = computed(() => {
  const pickedSet = new Set(postSidebarOv.value.menu.itemKeys)
  const q = postMenuSearch.value.trim().toLowerCase()
  return allMenuCategoriesPool.value
    .filter((c) => !pickedSet.has(c.viKey))
    .filter((c) => !q || `${c.label} ${c.viKey}`.toLowerCase().includes(q))
    .slice(0, 10)
})

function addPostMenuCat(viKey) {
  if (!viKey) return
  const cur = [...postSidebarOv.value.menu.itemKeys]
  if (cur.includes(viKey)) return
  cur.push(viKey)
  updatePostSidebarBlock('menu', { itemKeys: cur })
}

function removePostMenuCat(viKey) {
  updatePostSidebarBlock('menu', {
    itemKeys: postSidebarOv.value.menu.itemKeys.filter((k) => k !== viKey),
  })
}

function movePostMenuCat(idx, delta) {
  const list = [...postSidebarOv.value.menu.itemKeys]
  const nextIdx = idx + delta
  if (nextIdx < 0 || nextIdx >= list.length) return
  const [moved] = list.splice(idx, 1)
  list.splice(nextIdx, 0, moved)
  updatePostSidebarBlock('menu', { itemKeys: list })
}

// Live Visual Preview computeds for per-post Sidebar
const postPreviewMenuCats = computed(() => {
  const m = effectivePostSidebar.value.menu
  if (!m.visible) return []
  if (m.source === 'manual' && m.itemKeys.length > 0) {
    const byKey = new Map(allMenuCategoriesPool.value.map((c) => [c.viKey, c]))
    const picked = m.itemKeys.map((k) => byKey.get(k)).filter(Boolean)
    if (picked.length > 0) return picked
  }
  return allMenuCategoriesPool.value.slice(0, m.maxCount)
})

const postPreviewBlogCats = computed(() =>
  resolveSidebarBlogCategories(effectivePostSidebar.value.categories, categories.value, posts.value),
)

const postPreviewShowMiniToc = computed(() =>
  Boolean(
    effectivePostSidebar.value.enabled &&
      effectivePostSidebar.value.miniToc.visible &&
      form.value.TOC_Enabled &&
      liveTocItems.value.length > 0,
  ),
)

const postPreviewHasAnyWidget = computed(() =>
  Boolean(
    effectivePostSidebar.value.enabled &&
      (effectivePostSidebar.value.featured.visible ||
        effectivePostSidebar.value.menu.visible ||
        (effectivePostSidebar.value.categories.visible && postPreviewBlogCats.value.length > 0) ||
        postPreviewShowMiniToc.value ||
        effectivePostSidebar.value.stickyCta.visible),
  ),
)

// Live Yoast / Rank Math SEO analysis
const liveSeo = computed(() => analyzePostSeo(form.value))

const liveEffectiveSeoTitle = computed(
  () => form.value.SEO_Title.trim() || form.value.Title.trim() || `Tiêu đề bài viết - ${brand.value.siteName}`,
)
const liveEffectiveSeoDesc = computed(
  () =>
    form.value.SEO_Description.trim() ||
    form.value.Excerpt.trim() ||
    buildAutoExcerpt(form.value.Content_HTML, 155) ||
    'Mô tả ngắn (Meta Description) sẽ hiển thị dưới tiêu đề bài viết trên kết quả tìm kiếm Google...',
)
const livePermalinkPath = computed(() => `/blog/${slugifyVi(form.value.Slug || form.value.Title) || 'duong-dan-bai-viet'}`)

const seoTitleMeter = computed(() => {
  const len = liveEffectiveSeoTitle.value.length
  const pct = Math.min(100, Math.round((len / 65) * 100))
  const state = len >= 30 && len <= 60 ? 'good' : len >= 15 && len <= 72 ? 'warn' : 'bad'
  return { len, pct, state }
})

const seoDescMeter = computed(() => {
  const len = form.value.SEO_Description.trim().length
  const pct = Math.min(100, Math.round((len / 165) * 100))
  const state = len >= 110 && len <= 160 ? 'good' : len >= 60 && len <= 180 ? 'warn' : 'bad'
  return { len, pct, state }
})

const tagChips = computed(() => parseTags(form.value.Tags))

/* =========================================================
 * EDITOR ACTIONS
 * ========================================================= */
function startNewPost() {
  form.value = createEmptyForm()
  editorBaselineJson.value = snapshotFormState(form.value)
  autoSlugEnabled.value = true
  showAdvancedSeo.value = false
  tagInput.value = ''
  activeTab.value = 'editor'
  scrollAdminTop()
}

function backToPostList() {
  if (
    hasUnsavedEditorChanges.value &&
    !window.confirm('Bài viết đang có thay đổi chưa lưu. Bạn có chắc muốn quay lại danh sách?')
  ) {
    return
  }
  activeTab.value = 'list'
  scrollAdminTop()
}

function editPost(post) {
  const norm = normalizeBlogPost(post)
  form.value = {
    ID: norm.ID,
    Title: norm.Title,
    Slug: norm.Slug,
    Category_ID: norm.Category_ID,
    Category_Name: norm.Category_Name,
    Category_Slug: norm.Category_Slug,
    Tags: norm.Tags,
    Excerpt: norm.Excerpt,
    Content_HTML: norm.Content_HTML,
    Featured_Image: norm.Featured_Image,
    Featured_Alt: norm.Featured_Alt,
    Status: norm.Status,
    Author: norm.Author,
    Author_Role: norm.Author_Role,
    Author_Bio: norm.Author_Bio,
    Author_Avatar: norm.Author_Avatar,
    FAQ_Items: norm.FAQ_Items.map((x) => ({ ...x })),
    References: norm.References,
    Focus_Keyword: norm.Focus_Keyword,
    SEO_Title: norm.SEO_Title,
    SEO_Description: norm.SEO_Description,
    Canonical_URL: norm.Canonical_URL,
    Robots: norm.Robots,
    TOC_Enabled: norm.TOC_Enabled,
    TOC_Max_Level: norm.TOC_Max_Level,
    TOC_Default_Open: norm.TOC_Default_Open,
    TOC_Title: norm.TOC_Title,
    TOC_Count_Label: norm.TOC_Count_Label,
    TOC_Show_Count: norm.TOC_Show_Count,
    TOC_Custom_Labels: { ...norm.TOC_Custom_Labels },
    TOC_Hidden_Ids: [...norm.TOC_Hidden_Ids],
    Sidebar_Featured_Mode: norm.Sidebar_Featured_Mode,
    Sidebar_Featured_Title: norm.Sidebar_Featured_Title,
    Sidebar_Featured_Ids: [...norm.Sidebar_Featured_Ids],
    Sidebar_Override: normalizePostSidebarOverride(norm),
    Pinned: norm.Pinned,
    Sort_order: norm.Sort_order,
    Created_at: norm.Created_at,
    Updated_at: norm.Updated_at,
    Published_at: norm.Published_at,
  }
  editorBaselineJson.value = snapshotFormState(form.value)
  // Keep existing slug locked so editing a published post doesn't accidentally break its Google URL
  autoSlugEnabled.value = !norm.ID
  showAdvancedSeo.value = Boolean(norm.Canonical_URL || norm.Robots.includes('noindex'))
  tagInput.value = ''
  activeTab.value = 'editor'
  scrollAdminTop()
}

function duplicatePost(post) {
  const norm = normalizeBlogPost(post)
  form.value = {
    ...createEmptyForm(),
    ...norm,
    TOC_Custom_Labels: { ...norm.TOC_Custom_Labels },
    TOC_Hidden_Ids: [...norm.TOC_Hidden_Ids],
    Sidebar_Featured_Ids: [...norm.Sidebar_Featured_Ids],
    Sidebar_Override: normalizePostSidebarOverride(norm),
    ID: '',
    Title: `${norm.Title} (Bản sao)`,
    Slug: slugifyVi(`${norm.Slug || norm.Title}-copy`),
    Status: 'draft',
    Pinned: false,
    Sort_order: 0,
    Created_at: 0,
    Updated_at: 0,
    Published_at: 0,
  }
  editorBaselineJson.value = ''
  autoSlugEnabled.value = true
  tagInput.value = ''
  activeTab.value = 'editor'
  scrollAdminTop()
  showToast('Đã tạo bản sao ở chế độ Bản nháp — chỉnh sửa rồi bấm lưu nhé!')
}

function onTitleInput() {
  if (autoSlugEnabled.value) {
    form.value.Slug = slugifyVi(form.value.Title)
  }
}

function onSlugManualInput() {
  autoSlugEnabled.value = false
}

function regenerateSlugFromTitle() {
  form.value.Slug = slugifyVi(form.value.Title)
}

function onSelectCategory(catId) {
  form.value.Category_ID = catId
  const found = categories.value.find((c) => c.ID === catId)
  form.value.Category_Name = found ? found.Name : ''
  form.value.Category_Slug = found ? found.Slug : ''
}

function fillSeoTitleFromPost() {
  const base = form.value.Title.trim()
  if (!base) return
  const suffix = ` | ${brand.value.siteName}`
  form.value.SEO_Title = base.length + suffix.length <= 60 ? `${base}${suffix}` : base.slice(0, 60)
}

function fillSeoDescFromContent() {
  const auto = form.value.Excerpt.trim() || buildAutoExcerpt(form.value.Content_HTML, 155)
  if (auto) form.value.SEO_Description = auto
}

function addTagFromInput() {
  const raw = tagInput.value.trim()
  if (!raw) return
  const merged = parseTags([...tagChips.value, ...parseTags(raw)])
  form.value.Tags = merged.join(', ')
  tagInput.value = ''
}

function removeTag(tag) {
  const next = tagChips.value.filter((t) => t !== tag)
  form.value.Tags = next.join(', ')
}

function addFaqItem() {
  if (!Array.isArray(form.value.FAQ_Items)) {
    form.value.FAQ_Items = []
  }
  form.value.FAQ_Items.push({ q: '', a: '' })
}

function removeFaqItem(idx) {
  if (!Array.isArray(form.value.FAQ_Items)) return
  form.value.FAQ_Items.splice(idx, 1)
}

function triggerFeaturedPick() {
  featuredInputRef.value?.click?.()
}

async function onSelectFeaturedFile(e) {
  const file = e.target?.files?.[0]
  if (e.target) e.target.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) {
    showToast('Vui lòng chọn file hình ảnh hợp lệ', 'error')
    return
  }
  featuredUploading.value = true
  try {
    const url = await uploadImageToCloudinary(file, {
      folder: 'sakitchen/blog',
      maxWidth: 1200,
      maxHeight: 1200,
      targetKB: 180,
      slugHint: form.value.Slug || form.value.Title || '',
    })
    form.value.Featured_Image = url
    if (!form.value.Featured_Alt.trim() && form.value.Title.trim()) {
      form.value.Featured_Alt = form.value.Title.trim()
    }
    showToast('Tải ảnh đại diện thành công!')
  } catch (err) {
    showToast(err?.message || 'Upload ảnh đại diện thất bại', 'error')
  } finally {
    featuredUploading.value = false
  }
}

function onTagKeyup(e) {
  if (e.key === ',' && tagInput.value.includes(',')) {
    addTagFromInput()
  }
}

async function savePost(targetStatus = null) {
  const title = form.value.Title.trim()
  if (!title) {
    showToast('Vui lòng nhập Tiêu đề bài viết trước khi lưu!', 'error')
    return
  }

  // Auto-commit any pending tag typed in the tag input box before saving
  if (tagInput.value.trim()) {
    addTagFromInput()
  }

  saving.value = true
  try {
    const nextStatus = targetStatus || form.value.Status || 'draft'
    const payload = {
      ...form.value,
      Title: title,
      Slug: slugifyVi(form.value.Slug || title),
      Status: nextStatus,
    }
    const res = await dispatchAction({
      action: 'upsertBlogPost',
      data: payload,
    })
    if (!res?.success) {
      throw new Error(res?.message || 'Lưu bài viết thất bại')
    }
    const saved = normalizeBlogPost(res.data || payload)
    form.value = {
      ...form.value,
      ...saved,
    }
    editorBaselineJson.value = snapshotFormState(form.value)
    autoSlugEnabled.value = false

    // Refresh sorted list so Sort_order & Pinned stay 100% consistent
    await loadBlogCmsData()

    showToast(
      nextStatus === 'published'
        ? `Đã xuất bản bài viết tại /blog/${saved.Slug}!`
        : 'Đã lưu bài viết thành công!',
    )
  } catch (err) {
    console.error('savePost error:', err)
    showToast(err?.message || 'Lưu bài viết thất bại', 'error', 4200)
  } finally {
    saving.value = false
  }
}

async function confirmDeletePost(post) {
  const ok = window.confirm(`Xóa vĩnh viễn bài viết "${post.Title}"? Thao tác này không thể hoàn tác.`)
  if (!ok) return
  try {
    const res = await dispatchAction({ action: 'deleteBlogPost', ID: post.ID })
    if (!res?.success) throw new Error(res?.message || 'Xóa bài viết thất bại')
    posts.value = posts.value.filter((p) => p.ID !== post.ID)
    showToast('Đã xóa bài viết!')
  } catch (err) {
    showToast(err?.message || 'Xóa bài viết thất bại', 'error')
  }
}

/* =========================================================
 * CATEGORY MANAGEMENT (QUICK INLINE + FULL TAB)
 * ========================================================= */
async function handleQuickAddCategory() {
  const name = quickCatName.value.trim()
  if (!name) return
  quickCatSaving.value = true
  try {
    const res = await dispatchAction({
      action: 'upsertBlogCategory',
      data: { Name: name, Slug: slugifyVi(name) },
    })
    if (!res?.success) throw new Error(res?.message || 'Không tạo được chuyên mục')
    const created = normalizeBlogCategory(res.data)
    categories.value.push(created)
    categories.value.sort((a, b) => a.Order - b.Order || a.Name.localeCompare(b.Name))
    onSelectCategory(created.ID)
    quickCatName.value = ''
    showToast(`Đã tạo chuyên mục "${created.Name}" (/${created.Slug})`)
  } catch (err) {
    showToast(err?.message || 'Lỗi tạo chuyên mục', 'error')
  } finally {
    quickCatSaving.value = false
  }
}

function resetCatForm() {
  catForm.value = { ID: '', Name: '', Slug: '', Description: '', Order: categories.value.length }
  catAutoSlug.value = true
}

function editCategory(cat) {
  catForm.value = {
    ID: cat.ID,
    Name: cat.Name,
    Slug: cat.Slug,
    Description: cat.Description,
    Order: cat.Order,
  }
  catAutoSlug.value = false
}

function onCatNameInput() {
  if (catAutoSlug.value) {
    catForm.value.Slug = slugifyVi(catForm.value.Name)
  }
}

async function saveCategoryForm() {
  const name = catForm.value.Name.trim()
  if (!name) {
    showToast('Vui lòng nhập tên chuyên mục', 'error')
    return
  }
  catSaving.value = true
  try {
    const res = await dispatchAction({
      action: 'upsertBlogCategory',
      data: {
        ...catForm.value,
        Name: name,
        Slug: slugifyVi(catForm.value.Slug || name),
      },
    })
    if (!res?.success) throw new Error(res?.message || 'Lưu chuyên mục thất bại')
    await loadBlogCmsData()
    resetCatForm()
    showToast('Đã lưu chuyên mục thành công!')
  } catch (err) {
    showToast(err?.message || 'Lưu chuyên mục thất bại', 'error')
  } finally {
    catSaving.value = false
  }
}

async function confirmDeleteCategory(cat) {
  const count = getCategoryPostCount(cat)
  const msg = count
    ? `Xóa chuyên mục "${cat.Name}"? ${count} bài viết thuộc chuyên mục này sẽ chuyển sang Chưa phân loại.`
    : `Xóa chuyên mục "${cat.Name}"?`
  if (!window.confirm(msg)) return
  try {
    const res = await dispatchAction({ action: 'deleteBlogCategory', ID: cat.ID })
    if (!res?.success) throw new Error(res?.message || 'Xóa chuyên mục thất bại')
    await loadBlogCmsData()
    if (catForm.value.ID === cat.ID) resetCatForm()
    showToast('Đã xóa chuyên mục!')
  } catch (err) {
    showToast(err?.message || 'Xóa chuyên mục thất bại', 'error')
  }
}

/* =========================================================
 * DISPLAY FORMATTERS
 * ========================================================= */
function formatDate(ts) {
  if (!ts) return '—'
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return '—'
  const p = (v) => String(v).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function scoreGradeClass(score) {
  const num = Number(score || 0)
  if (num >= 80) return 'is-good'
  if (num >= 50) return 'is-warn'
  return 'is-bad'
}

function statusMeta(status) {
  if (status === 'published') return { label: 'Đã xuất bản', cls: 'is-pub' }
  if (status === 'hidden') return { label: 'Đang ẩn', cls: 'is-hidden' }
  return { label: 'Bản nháp', cls: 'is-draft' }
}

function getPreviewUrl(post) {
  if (!post?.Slug) return '/blog'
  return post.Status === 'published'
    ? `/blog/${encodeURIComponent(post.Slug)}`
    : `/blog/${encodeURIComponent(post.Slug)}?preview=1`
}
</script>

<template>
  <div class="blog-cms-shell">
  <div class="blog-cms-page">
    <!-- TOAST -->
    <Transition name="toast-pop">
      <div v-if="toast.message" class="cms-toast" :class="`is-${toast.type}`">
        <i :class="toast.type === 'error' ? 'ri-error-warning-fill' : 'ri-checkbox-circle-fill'"></i>
        <span>{{ toast.message }}</span>
      </div>
    </Transition>

    <!-- =========================================================
         TOP HEADER (LIST / CATEGORIES MODE)
         ========================================================= -->
    <template v-if="activeTab !== 'editor'">
      <div class="cms-header">
        <div class="cms-header-left">
          <h1><i class="ri-article-line"></i> Quản lý Bài viết SEO (Blog)</h1>
          <p class="cms-subtitle">
            Soạn bài chuẩn SEO giống WordPress (Yoast/Rank Math), tự động sinh Mục lục (Auto TOC) &amp; Chuyên mục, tự cập nhật Sitemap.
          </p>
        </div>
        <div class="cms-header-actions">
          <a href="/blog" target="_blank" rel="noopener" class="cms-btn ghost">
            <i class="ri-external-link-line"></i>
            <span>Xem trang Blog</span>
          </a>
          <button type="button" class="cms-btn primary" @click="startNewPost">
            <i class="ri-add-line"></i>
            <span>Viết bài mới</span>
          </button>
        </div>
      </div>

      <!-- MAIN TABS -->
      <div class="cms-tabs">
        <button
          type="button"
          class="cms-tab"
          :class="{ active: activeTab === 'list' }"
          @click="activeTab = 'list'"
        >
          <i class="ri-file-list-3-line"></i>
          <span>Tất cả bài viết</span>
          <span class="tab-count">{{ posts.length }}</span>
        </button>
        <button
          type="button"
          class="cms-tab"
          :class="{ active: activeTab === 'categories' }"
          @click="activeTab = 'categories'"
        >
          <i class="ri-folder-3-line"></i>
          <span>Chuyên mục bài viết</span>
          <span class="tab-count">{{ categories.length }}</span>
        </button>
        <button
          type="button"
          class="cms-tab"
          :class="{ active: activeTab === 'sidebar' }"
          @click="activeTab = 'sidebar'"
        >
          <i class="ri-layout-right-2-line"></i>
          <span>Cấu hình Sidebar</span>
          <span class="tab-count">{{ sidebarForm.enabled ? 'Bật' : 'Tắt' }}</span>
        </button>
      </div>

      <!-- ==================== TAB 1: POSTS LIST ==================== -->
      <div v-if="activeTab === 'list'" class="cms-card">
        <div class="list-toolbar">
          <div class="status-pills">
            <button
              type="button"
              class="sp-btn"
              :class="{ active: statusFilter === 'all' }"
              @click="statusFilter = 'all'"
            >
              Tất cả ({{ statusCounts.all }})
            </button>
            <button
              type="button"
              class="sp-btn"
              :class="{ active: statusFilter === 'published' }"
              @click="statusFilter = 'published'"
            >
              Đã xuất bản ({{ statusCounts.published }})
            </button>
            <button
              type="button"
              class="sp-btn"
              :class="{ active: statusFilter === 'draft' }"
              @click="statusFilter = 'draft'"
            >
              Bản nháp ({{ statusCounts.draft }})
            </button>
            <button
              type="button"
              class="sp-btn"
              :class="{ active: statusFilter === 'hidden' }"
              @click="statusFilter = 'hidden'"
            >
              Đang ẩn ({{ statusCounts.hidden }})
            </button>
          </div>

          <div class="list-filters">
            <select v-model="categoryFilter" class="cms-select">
              <option value="">Tất cả chuyên mục</option>
              <option v-for="cat in categories" :key="cat.ID" :value="cat.ID">
                {{ cat.Name }} ({{ getCategoryPostCount(cat) }})
              </option>
            </select>
            <div class="search-box">
              <i class="ri-search-line"></i>
              <input
                v-model="searchQuery"
                type="text"
                placeholder="Tìm tiêu đề, từ khóa, slug..."
              />
            </div>
          </div>
        </div>

        <div v-if="loading" class="cms-empty">
          <i class="ri-loader-4-line spin"></i>
          <p>Đang tải danh sách bài viết...</p>
        </div>

        <div v-else-if="!filteredPosts.length" class="cms-empty">
          <i class="ri-quill-pen-line"></i>
          <h3>Chưa có bài viết nào</h3>
          <p>Bấm "Viết bài mới" để bắt đầu tạo bài viết chuẩn SEO lên Google cho SA KITCHEN!</p>
          <button type="button" class="cms-btn primary" @click="startNewPost">
            <i class="ri-add-line"></i> Viết bài đầu tiên
          </button>
        </div>

        <div v-else class="posts-table-wrap">
          <table class="posts-table">
            <thead>
              <tr>
                <th class="th-pos">Vị trí</th>
                <th>Bài viết</th>
                <th>Chuyên mục</th>
                <th>Trạng thái</th>
                <th>Điểm SEO</th>
                <th>Cập nhật</th>
                <th class="th-actions">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="post in filteredPosts"
                :key="post.ID"
                :class="{
                  'is-pinned-row': post.Pinned,
                  'is-dragging-row': blogDragId === post.ID,
                  'is-drag-over-row': blogDragOverId === post.ID && blogDragId !== post.ID,
                }"
                :draggable="canReorderBlog"
                @dragstart="onBlogDragStart($event, post)"
                @dragover="onBlogDragOver($event, post)"
                @drop="onBlogDrop($event, post)"
                @dragend="onBlogDragEnd"
              >
                <td class="pos-cell">
                  <div
                    class="blog-pos-box"
                    :title="
                      canReorderBlog
                        ? 'Kéo thả hoặc chọn vị trí / mũi tên để sắp xếp thứ tự bài viết'
                        : 'Chọn Tất cả trạng thái, Tất cả chuyên mục & xóa tìm kiếm để đổi vị trí'
                    "
                  >
                    <i class="ri-draggable blog-drag-ico"></i>
                    <select
                      class="blog-pos-select"
                      :value="getBlogGlobalPos(post)"
                      :disabled="!canReorderBlog || getAllowedBlogPositions(post).length <= 1"
                      @change="jumpBlogPostToPosition(post, Number($event.target.value))"
                    >
                      <option
                        v-for="pos in getAllowedBlogPositions(post)"
                        :key="'bpos-' + post.ID + '-' + pos"
                        :value="pos"
                      >
                        #{{ pos }}
                      </option>
                    </select>
                    <div class="blog-move-btns">
                      <button
                        type="button"
                        class="blog-move-btn"
                        title="Đưa lên 1 bậc"
                        :disabled="!canMoveBlogPost(post, -1)"
                        @click="moveBlogPostByDelta(post, -1)"
                      >
                        <i class="ri-arrow-up-s-line"></i>
                      </button>
                      <button
                        type="button"
                        class="blog-move-btn"
                        title="Đưa xuống 1 bậc"
                        :disabled="!canMoveBlogPost(post, 1)"
                        @click="moveBlogPostByDelta(post, 1)"
                      >
                        <i class="ri-arrow-down-s-line"></i>
                      </button>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="post-cell">
                    <div class="post-thumb">
                      <img
                        v-if="post.Featured_Image"
                        :src="post.Featured_Image"
                        :alt="post.Featured_Alt || post.Title"
                      />
                      <div v-else class="post-thumb-placeholder">
                        <i class="ri-image-line"></i>
                      </div>
                    </div>
                    <div class="post-info">
                      <button type="button" class="post-title-link" @click="editPost(post)">
                        {{ post.Title }}
                      </button>
                      <div class="post-meta-sub">
                        <span v-if="post.Pinned" class="pin-mini-badge">
                          <i class="ri-pushpin-2-fill"></i> Đã ghim đầu
                        </span>
                        <span class="post-slug">/blog/{{ post.Slug }}</span>
                        <span v-if="post.TOC_Enabled" class="toc-mini-badge" title="Mục lục tự động đang bật">
                          <i class="ri-list-ordered"></i> Auto TOC
                        </span>
                        <span v-if="post.Focus_Keyword" class="kw-mini-badge">
                          <i class="ri-key-2-line"></i> {{ post.Focus_Keyword }}
                        </span>
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  <span v-if="post.Category_Name" class="cat-badge">{{ post.Category_Name }}</span>
                  <span v-else class="muted-text">Chưa phân loại</span>
                </td>
                <td>
                  <span class="status-badge" :class="statusMeta(post.Status).cls">
                    {{ statusMeta(post.Status).label }}
                  </span>
                </td>
                <td>
                  <span class="seo-pill" :class="scoreGradeClass(post.SEO_Score)">
                    <span class="seo-dot"></span>
                    {{ post.SEO_Score || 0 }}/100
                  </span>
                </td>
                <td class="date-cell">
                  {{ formatDate(post.Updated_at || post.Published_at || post.Created_at) }}
                </td>
                <td>
                  <div class="row-actions">
                    <button
                      type="button"
                      class="act-btn pin-btn"
                      :class="{ active: post.Pinned }"
                      :disabled="pinningPostId === post.ID"
                      :title="post.Pinned ? 'Bỏ ghim đầu trang' : 'Ghim bài viết lên đầu trang Blog'"
                      @click="quickToggleBlogPin(post)"
                    >
                      <i class="ri-pushpin-2-fill"></i>
                    </button>
                    <button type="button" class="act-btn" title="Chỉnh sửa" @click="editPost(post)">
                      <i class="ri-edit-line"></i>
                    </button>
                    <a
                      :href="getPreviewUrl(post)"
                      target="_blank"
                      rel="noopener"
                      class="act-btn"
                      :title="post.Status === 'published' ? 'Xem bài trên web' : 'Xem trước bản nháp'"
                    >
                      <i class="ri-eye-line"></i>
                    </a>
                    <button type="button" class="act-btn" title="Nhân bản" @click="duplicatePost(post)">
                      <i class="ri-file-copy-line"></i>
                    </button>
                    <button
                      type="button"
                      class="act-btn danger"
                      title="Xóa bài viết"
                      @click="confirmDeletePost(post)"
                    >
                      <i class="ri-delete-bin-line"></i>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- ==================== TAB 2: CATEGORIES MANAGER ==================== -->
      <div v-else-if="activeTab === 'categories'" class="cat-manager-grid">
        <div class="cms-card cat-form-card">
          <h3>
            <i :class="catForm.ID ? 'ri-edit-box-line' : 'ri-folder-add-line'"></i>
            {{ catForm.ID ? 'Chỉnh sửa chuyên mục' : 'Thêm chuyên mục mới' }}
          </h3>
          <p class="field-hint">
            Đường dẫn URL (Slug) được tạo tự động không dấu giống WordPress.
          </p>

          <div class="field-group">
            <label>Tên chuyên mục <span class="req">*</span></label>
            <input
              v-model="catForm.Name"
              type="text"
              class="cms-input"
              placeholder="Ví dụ: Cẩm nang ẩm thực Manila"
              @input="onCatNameInput"
            />
          </div>

          <div class="field-group">
            <label>Đường dẫn (Slug tự động)</label>
            <div class="slug-input-wrap">
              <span class="slug-prefix">/blog?cat=</span>
              <input
                v-model="catForm.Slug"
                type="text"
                class="cms-input"
                placeholder="cam-nang-am-thuc-manila"
                @input="catAutoSlug = false"
              />
            </div>
          </div>

          <div class="field-group">
            <label>Mô tả chuyên mục (tuỳ chọn)</label>
            <textarea
              v-model="catForm.Description"
              rows="3"
              class="cms-textarea"
              placeholder="Mô tả ngắn hiển thị khi khách lọc theo chuyên mục này..."
            ></textarea>
          </div>

          <div class="field-group">
            <label>Thứ tự hiển thị</label>
            <input v-model.number="catForm.Order" type="number" min="0" class="cms-input" />
          </div>

          <div class="cat-form-actions">
            <button
              type="button"
              class="cms-btn primary"
              :disabled="catSaving"
              @click="saveCategoryForm"
            >
              <i :class="catSaving ? 'ri-loader-4-line spin' : 'ri-save-line'"></i>
              <span>{{ catForm.ID ? 'Cập nhật chuyên mục' : 'Thêm chuyên mục' }}</span>
            </button>
            <button v-if="catForm.ID" type="button" class="cms-btn ghost" @click="resetCatForm">
              Hủy sửa
            </button>
          </div>
        </div>

        <div class="cms-card cat-list-card">
          <h3><i class="ri-folders-line"></i> Danh sách chuyên mục ({{ categories.length }})</h3>
          <div v-if="!categories.length" class="cms-empty compact">
            <p>Chưa có chuyên mục nào. Tạo chuyên mục bên trái để phân loại bài viết SEO!</p>
          </div>
          <div v-else class="posts-table-wrap">
            <table class="posts-table">
              <thead>
                <tr>
                  <th>Tên chuyên mục</th>
                  <th>Slug</th>
                  <th>Số bài</th>
                  <th class="th-actions">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cat in categories" :key="cat.ID">
                  <td>
                    <div class="cat-name-strong">{{ cat.Name }}</div>
                    <div v-if="cat.Description" class="cat-desc-sub">{{ cat.Description }}</div>
                  </td>
                  <td><code class="slug-code">{{ cat.Slug }}</code></td>
                  <td>
                    <span class="count-pill">{{ getCategoryPostCount(cat) }} bài</span>
                  </td>
                  <td>
                    <div class="row-actions">
                      <button type="button" class="act-btn" title="Sửa" @click="editCategory(cat)">
                        <i class="ri-edit-line"></i>
                      </button>
                      <button
                        type="button"
                        class="act-btn danger"
                        title="Xóa"
                        @click="confirmDeleteCategory(cat)"
                      >
                        <i class="ri-delete-bin-line"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 3: SIDEBAR CONFIG MANAGER ==================== -->
      <div v-else-if="activeTab === 'sidebar'" class="sidebar-cfg-grid">
        <div class="cms-card sidebar-cfg-main">
          <div class="box-head">
            <div class="box-head-title">
              <i class="ri-layout-right-2-line"></i>
              <div>
                <h3>Cấu hình cột phải (Sidebar) trang đọc bài viết</h3>
                <p>Áp dụng chung cho mọi bài viết trên <code>/blog/:slug</code> (mỗi bài vẫn có thể tùy chỉnh riêng khi soạn bài).</p>
              </div>
            </div>
            <label class="toggle-switch">
              <input v-model="sidebarForm.enabled" type="checkbox" />
              <span class="ts-slider"></span>
              <span class="ts-text">{{ sidebarForm.enabled ? 'Đang bật' : 'Đang tắt' }}</span>
            </label>
          </div>

          <div v-if="sidebarForm.enabled" class="sb-cfg-sections">
            <!-- SECTION 1: FEATURED POSTS -->
            <div class="sb-cfg-block">
              <div class="sb-cfg-block-head">
                <div class="sb-cfg-block-title">
                  <span class="sb-cfg-step">1</span>
                  <div>
                    <h4>Khối Bài viết nổi bật</h4>
                    <p>Đổi tên tiêu đề tự do, chọn tự động lấy bài Ghim hoặc tự chọn đích danh từng bài.</p>
                  </div>
                </div>
                <label class="toggle-switch">
                  <input v-model="sidebarForm.showFeatured" type="checkbox" />
                  <span class="ts-slider"></span>
                  <span class="ts-text">{{ sidebarForm.showFeatured ? 'Hiện' : 'Ẩn' }}</span>
                </label>
              </div>

              <div v-if="sidebarForm.showFeatured" class="sb-cfg-block-body">
                <div class="toc-controls-grid">
                  <div class="field-group">
                    <label>Tiêu đề hiển thị (Header)</label>
                    <input
                      v-model="sidebarForm.featuredTitle"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_FEATURED_TITLE"
                    />
                  </div>
                  <div class="field-group">
                    <label>Nguồn bài viết hiển thị</label>
                    <select v-model="sidebarForm.featuredMode" class="cms-select full">
                      <option value="auto">Tự động lấy bài đã Ghim (bù bài mới nhất)</option>
                      <option value="manual">Tự chọn danh sách bài viết thủ công</option>
                    </select>
                  </div>
                </div>

                <div v-if="sidebarForm.featuredMode === 'auto'" class="field-group" style="max-width: 240px;">
                  <label>Số bài viết tối đa</label>
                  <select v-model.number="sidebarForm.featuredMaxCount" class="cms-select full">
                    <option :value="3">3 bài viết</option>
                    <option :value="4">4 bài viết</option>
                    <option :value="5">5 bài viết (Khuyên dùng)</option>
                    <option :value="6">6 bài viết</option>
                    <option :value="8">8 bài viết</option>
                  </select>
                </div>

                <div v-else class="sb-picker-box">
                  <div class="sb-picker-head">
                    <strong>Danh sách đã chọn ({{ globalSelectedFeaturedPosts.length }} bài)</strong>
                    <span class="sb-picker-hint">Bài đã xóa/ẩn sẽ tự bỏ qua; nếu chưa chọn bài nào sẽ tự lấy bài ghim.</span>
                  </div>

                  <div v-if="globalSelectedFeaturedPosts.length" class="sb-picked-list">
                    <div
                      v-for="(p, idx) in globalSelectedFeaturedPosts"
                      :key="'gf-' + p.ID"
                      class="sb-picked-row"
                    >
                      <span class="sb-picked-num">{{ idx + 1 }}</span>
                      <div class="sb-opt-thumb">
                        <img
                          v-if="p.Featured_Image"
                          :src="toOptimizedImageUrl(p.Featured_Image, { width: 140, crop: 'limit' })"
                          :alt="p.Title"
                          loading="lazy"
                          decoding="async"
                        />
                        <i v-else class="ri-article-line"></i>
                      </div>
                      <div class="sb-picked-info">
                        <span class="sb-picked-title">{{ p.Title }}</span>
                        <span v-if="p.Status !== 'published'" class="sb-status-warn">({{ statusMeta(p.Status).label }})</span>
                      </div>
                      <div class="sb-picked-actions">
                        <button
                          type="button"
                          class="tlp-mini-btn"
                          title="Đưa lên"
                          :disabled="idx === 0"
                          @click="moveGlobalFeaturedPost(idx, -1)"
                        >
                          <i class="ri-arrow-up-s-line"></i>
                        </button>
                        <button
                          type="button"
                          class="tlp-mini-btn"
                          title="Đưa xuống"
                          :disabled="idx === globalSelectedFeaturedPosts.length - 1"
                          @click="moveGlobalFeaturedPost(idx, 1)"
                        >
                          <i class="ri-arrow-down-s-line"></i>
                        </button>
                        <button
                          type="button"
                          class="tlp-mini-btn is-danger"
                          title="Gỡ khỏi danh sách"
                          @click="removeGlobalFeaturedPost(p.ID)"
                        >
                          <i class="ri-close-line"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                  <p v-else class="sb-picked-empty">Chưa chọn bài nào. Chọn bài viết đã xuất bản ở danh sách bên dưới:</p>

                  <div class="sb-candidate-search">
                    <i class="ri-search-line"></i>
                    <input
                      v-model="globalSidebarPostSearch"
                      type="text"
                      placeholder="Tìm bài viết đã xuất bản để thêm vào Bài viết nổi bật..."
                    />
                  </div>
                  <div v-if="globalPickerCandidates.length" class="sb-candidate-list">
                    <button
                      v-for="cand in globalPickerCandidates"
                      :key="'gc-' + cand.ID"
                      type="button"
                      class="sb-candidate-btn"
                      @click="addGlobalFeaturedPost(cand.ID)"
                    >
                      <i class="ri-add-circle-line"></i>
                      <div class="sb-opt-thumb">
                        <img
                          v-if="cand.Featured_Image"
                          :src="toOptimizedImageUrl(cand.Featured_Image, { width: 140, crop: 'limit' })"
                          :alt="cand.Title"
                          loading="lazy"
                          decoding="async"
                        />
                        <i v-else class="ri-article-line"></i>
                      </div>
                      <div class="sb-opt-meta">
                        <span class="sb-cand-title">{{ cand.Title }}</span>
                        <small v-if="cand.Category_Name">{{ cand.Category_Name }}</small>
                      </div>
                      <span v-if="cand.Pinned" class="pin-mini-badge"><i class="ri-pushpin-2-fill"></i> Ghim</span>
                    </button>
                  </div>
                  <p v-else class="sb-picked-empty">Không còn bài viết đã xuất bản nào khớp tìm kiếm.</p>
                </div>
              </div>
            </div>

            <!-- SECTION 2: MENU CATEGORIES + ORDER CTA -->
            <div class="sb-cfg-block">
              <div class="sb-cfg-block-head">
                <div class="sb-cfg-block-title">
                  <span class="sb-cfg-step">2</span>
                  <div>
                    <h4>Khối Thực đơn nổi bật &amp; Nút Đặt món 24/24</h4>
                    <p>Tự động lấy danh mục món chính từ Thực đơn (Money Pages) kèm nút Đặt món chuyển đổi cao.</p>
                  </div>
                </div>
                <label class="toggle-switch">
                  <input v-model="sidebarForm.showMenu" type="checkbox" />
                  <span class="ts-slider"></span>
                  <span class="ts-text">{{ sidebarForm.showMenu ? 'Hiện' : 'Ẩn' }}</span>
                </label>
              </div>

              <div v-if="sidebarForm.showMenu" class="sb-cfg-block-body">
                <div class="toc-controls-grid">
                  <div class="field-group">
                    <label>Tiêu đề hộp thực đơn</label>
                    <input
                      v-model="sidebarForm.menuTitle"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_MENU_TITLE"
                    />
                  </div>
                  <div class="field-group">
                    <label>Số danh mục món hiển thị</label>
                    <select v-model.number="sidebarForm.menuMaxCount" class="cms-select full">
                      <option :value="4">4 danh mục</option>
                      <option :value="5">5 danh mục</option>
                      <option :value="6">6 danh mục (Khuyên dùng)</option>
                      <option :value="8">8 danh mục</option>
                      <option :value="10">10 danh mục</option>
                    </select>
                  </div>
                  <div class="field-group">
                    <label>Chữ trên nút CTA</label>
                    <input
                      v-model="sidebarForm.menuCtaText"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_MENU_CTA_TEXT"
                    />
                  </div>
                  <div class="field-group">
                    <label>Dòng nhấn phụ dưới nút CTA</label>
                    <input
                      v-model="sidebarForm.menuCtaSub"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_MENU_CTA_SUB"
                    />
                  </div>
                </div>
              </div>
            </div>

            <!-- SECTION 3: BLOG CATEGORIES (SILO) -->
            <div class="sb-cfg-block">
              <div class="sb-cfg-block-head">
                <div class="sb-cfg-block-title">
                  <span class="sb-cfg-step">3</span>
                  <div>
                    <h4>Khối Chuyên mục Blog (SEO SILO)</h4>
                    <p>Hiển thị danh sách chuyên mục Blog để tăng liên kết nội bộ về các trang <code>/blog/danh-muc/...</code>.</p>
                  </div>
                </div>
                <label class="toggle-switch">
                  <input v-model="sidebarForm.showCategories" type="checkbox" />
                  <span class="ts-slider"></span>
                  <span class="ts-text">{{ sidebarForm.showCategories ? 'Hiện' : 'Ẩn' }}</span>
                </label>
              </div>
              <div v-if="sidebarForm.showCategories" class="sb-cfg-block-body">
                <div class="field-group" style="max-width: 360px;">
                  <label>Tiêu đề hộp chuyên mục</label>
                  <input
                    v-model="sidebarForm.categoriesTitle"
                    type="text"
                    class="cms-input"
                    :placeholder="DEFAULT_SIDEBAR_CATEGORIES_TITLE"
                  />
                </div>

                <div class="sb-cat-editor-box">
                  <div class="sb-cat-editor-head">
                    <span>
                      Chọn, đổi tên &amp; sắp xếp chuyên mục hiển thị ({{ globalVisibleCategoryCount }}/{{ globalCategoryEditorRows.length }})
                    </span>
                    <button
                      v-if="hasGlobalCategoryCustomizations"
                      type="button"
                      class="mini-link-btn"
                      @click="resetGlobalSidebarCategories"
                    >
                      Đặt lại mặc định
                    </button>
                  </div>
                  <div v-if="globalCategoryEditorRows.length" class="sb-cat-editor-list">
                    <div
                      v-for="(cat, idx) in globalCategoryEditorRows"
                      :key="'gcat-ed-' + cat.Slug"
                      class="sb-cat-editor-row"
                      :class="{ 'is-off': !cat.visible }"
                    >
                      <button
                        type="button"
                        class="tlp-eye-btn"
                        :class="{ 'is-off': !cat.visible }"
                        :title="cat.visible ? 'Ẩn chuyên mục này trên Sidebar' : 'Hiện chuyên mục này trên Sidebar'"
                        @click="toggleGlobalSidebarCategory(cat.Slug)"
                      >
                        <i :class="cat.visible ? 'ri-eye-line' : 'ri-eye-off-line'"></i>
                      </button>
                      <input
                        type="text"
                        class="sb-cat-name-input"
                        :value="cat.customLabel"
                        :placeholder="cat.originalName"
                        :disabled="!cat.visible"
                        title="Đổi tên hiển thị riêng trên Sidebar (để trống = dùng tên gốc)"
                        @input="setGlobalSidebarCategoryLabel(cat.Slug, $event.target.value)"
                      />
                      <span class="sb-cat-count-chip">{{ cat.count }} bài</span>
                      <div class="sb-picked-actions">
                        <button
                          type="button"
                          class="tlp-mini-btn"
                          title="Đưa lên"
                          :disabled="!cat.visible || idx === 0"
                          @click="moveGlobalSidebarCategory(cat.Slug, -1)"
                        >
                          <i class="ri-arrow-up-s-line"></i>
                        </button>
                        <button
                          type="button"
                          class="tlp-mini-btn"
                          title="Đưa xuống"
                          :disabled="!cat.visible || idx >= globalVisibleCategoryCount - 1"
                          @click="moveGlobalSidebarCategory(cat.Slug, 1)"
                        >
                          <i class="ri-arrow-down-s-line"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                  <p v-else class="sb-picked-empty" style="margin: 0;">Chưa có chuyên mục Blog nào.</p>
                </div>
              </div>
            </div>

            <!-- SECTION 4: STICKY MINI TOC -->
            <div class="sb-cfg-block">
              <div class="sb-cfg-block-head">
                <div class="sb-cfg-block-title">
                  <span class="sb-cfg-step">4</span>
                  <div>
                    <h4>Mục lục mini bám cuộn (Sticky Mini TOC)</h4>
                    <p>Trượt theo khi khách cuộn đọc bài dài trên PC, tự sáng phần đang đọc (ScrollSpy).</p>
                  </div>
                </div>
                <label class="toggle-switch">
                  <input v-model="sidebarForm.showMiniToc" type="checkbox" />
                  <span class="ts-slider"></span>
                  <span class="ts-text">{{ sidebarForm.showMiniToc ? 'Hiện' : 'Ẩn' }}</span>
                </label>
              </div>
              <div v-if="sidebarForm.showMiniToc" class="sb-cfg-block-body">
                <div class="field-group" style="max-width: 360px;">
                  <label>Tiêu đề mục lục mini</label>
                  <input
                    v-model="sidebarForm.miniTocTitle"
                    type="text"
                    class="cms-input"
                    :placeholder="DEFAULT_SIDEBAR_MINI_TOC_TITLE"
                  />
                </div>
              </div>
            </div>

            <!-- SECTION 5: STICKY CONVERSION CTA CARD -->
            <div class="sb-cfg-block">
              <div class="sb-cfg-block-head">
                <div class="sb-cfg-block-title">
                  <span class="sb-cfg-step">5</span>
                  <div>
                    <h4>Thẻ CTA chuyển đổi bám cuộn (dưới Mục lục mini)</h4>
                    <p>Trượt mượt theo khách xuống tận cuối bài để tăng tỉ lệ đặt món / liên hệ, không để trống cột phải.</p>
                  </div>
                </div>
                <label class="toggle-switch">
                  <input v-model="sidebarForm.showStickyCta" type="checkbox" />
                  <span class="ts-slider"></span>
                  <span class="ts-text">{{ sidebarForm.showStickyCta ? 'Hiện' : 'Ẩn' }}</span>
                </label>
              </div>
              <div v-if="sidebarForm.showStickyCta" class="sb-cfg-block-body">
                <div class="toc-controls-grid">
                  <div class="field-group">
                    <label>Tiêu đề thẻ CTA</label>
                    <input
                      v-model="sidebarForm.stickyCtaTitle"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_STICKY_CTA_TITLE"
                    />
                  </div>
                  <div class="field-group">
                    <label>Mô tả ngắn / Ưu đãi</label>
                    <input
                      v-model="sidebarForm.stickyCtaDesc"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_STICKY_CTA_DESC"
                    />
                  </div>
                  <div class="field-group">
                    <label>Chữ trên nút CTA chính</label>
                    <input
                      v-model="sidebarForm.stickyCtaBtnText"
                      type="text"
                      class="cms-input"
                      :placeholder="DEFAULT_SIDEBAR_STICKY_CTA_BTN_TEXT"
                    />
                  </div>
                  <div class="field-group">
                    <label>Link nút CTA chính (trống = /vi)</label>
                    <input
                      v-model="sidebarForm.stickyCtaBtnUrl"
                      type="text"
                      class="cms-input"
                      placeholder="/vi hoặc https://t.me/..."
                    />
                  </div>
                  <div class="field-group">
                    <label>Chữ nút phụ (tùy chọn, trống = ẩn)</label>
                    <input
                      v-model="sidebarForm.stickyCtaSecondaryText"
                      type="text"
                      class="cms-input"
                      placeholder="Liên hệ bếp chính chủ"
                    />
                  </div>
                  <div class="field-group">
                    <label>Link nút phụ</label>
                    <input
                      v-model="sidebarForm.stickyCtaSecondaryUrl"
                      type="text"
                      class="cms-input"
                      placeholder="/lien-he hoặc https://..."
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="sb-cfg-footer">
            <button
              type="button"
              class="cms-btn primary"
              :disabled="sidebarSaving"
              @click="saveSidebarConfig"
            >
              <i :class="sidebarSaving ? 'ri-loader-4-line spin' : 'ri-save-3-line'"></i>
              <span>Lưu cấu hình Sidebar</span>
            </button>
            <button type="button" class="cms-btn ghost" @click="resetSidebarConfigDefaults">
              <i class="ri-restart-line"></i>
              <span>Khôi phục mặc định</span>
            </button>
          </div>
        </div>

        <!-- LIVE SIDEBAR PREVIEW -->
        <aside class="sb-preview-col">
          <div class="sb-preview-shell">
            <div class="sb-preview-caption">
              <i class="ri-eye-line"></i> Xem trước Sidebar trên PC
            </div>
            <div v-if="!sidebarForm.enabled" class="sb-preview-off">
              Sidebar phải đang tắt — trang bài viết hiển thị 1 cột rộng giữa màn hình.
            </div>
            <template v-else>
              <div v-if="sidebarForm.showFeatured" class="sb-pv-card">
                <div class="sb-pv-heading">
                  {{ sidebarForm.featuredTitle.trim() || DEFAULT_SIDEBAR_FEATURED_TITLE }}
                </div>
                <ul v-if="globalSidebarPreview.items.length" class="sb-pv-featured-list">
                  <li v-for="(item, idx) in globalSidebarPreview.items" :key="'pv-f-' + item.ID">
                    <div class="sb-pv-thumb">
                      <img
                        v-if="item.Featured_Image"
                        :src="toOptimizedImageUrl(item.Featured_Image, { width: 120, crop: 'limit' })"
                        :alt="item.Title"
                        loading="lazy"
                        decoding="async"
                      />
                      <span v-else class="sb-pv-idx">{{ String(idx + 1).padStart(2, '0') }}</span>
                    </div>
                    <span class="sb-pv-feat-title">{{ item.Title }}</span>
                  </li>
                </ul>
                <p v-else class="sb-pv-empty">Chưa có bài viết đã xuất bản.</p>
                <p v-if="globalSidebarPreview.usedFallback" class="sb-pv-note">
                  * Chưa chọn bài thủ công nên tạm hiển thị tự động theo bài ghim.
                </p>
              </div>

              <div v-if="sidebarForm.showMenu" class="sb-pv-card">
                <div class="sb-pv-heading">
                  {{ sidebarForm.menuTitle.trim() || DEFAULT_SIDEBAR_MENU_TITLE }}
                </div>
                <div v-if="globalPreviewMenuCats.length" class="sb-pv-menu-rows">
                  <div v-for="mc in globalPreviewMenuCats" :key="'gpv-m-' + mc.viKey" class="sb-pv-menu-row">
                    <div class="sb-pv-menu-left">
                      <img
                        v-if="mc.thumb"
                        :src="toOptimizedImageUrl(mc.thumb, { width: 90, crop: 'limit' })"
                        :alt="mc.label"
                        class="sb-pv-mini-thumb"
                        loading="lazy"
                        decoding="async"
                      />
                      <span>{{ mc.label }}</span>
                    </div>
                    <em>{{ mc.count }} món</em>
                  </div>
                </div>
                <div v-else class="sb-pv-menu-rows">
                  <span>Cơm văn phòng</span>
                  <span>Lẩu Việt · Hải sản</span>
                  <span>Đi chợ hộ tươi sống</span>
                </div>
                <div class="sb-pv-cta">
                  {{ sidebarForm.menuCtaText.trim() || DEFAULT_SIDEBAR_MENU_CTA_TEXT }} →
                </div>
                <div class="sb-pv-cta-sub">
                  {{ sidebarForm.menuCtaSub.trim() || DEFAULT_SIDEBAR_MENU_CTA_SUB }}
                </div>
              </div>

              <div v-if="sidebarForm.showCategories" class="sb-pv-card">
                <div class="sb-pv-heading">
                  {{ sidebarForm.categoriesTitle.trim() || DEFAULT_SIDEBAR_CATEGORIES_TITLE }}
                </div>
                <div class="sb-pv-cats">
                  <span v-for="cat in globalPreviewBlogCats" :key="'pv-c-' + cat.Slug">
                    {{ cat.Name }} ({{ cat.count }})
                  </span>
                  <span v-if="!globalPreviewBlogCats.length">Chưa có chuyên mục có bài</span>
                </div>
              </div>

              <div v-if="sidebarForm.showMiniToc" class="sb-pv-card is-sticky-tag">
                <div class="sb-pv-heading">
                  {{ sidebarForm.miniTocTitle.trim() || DEFAULT_SIDEBAR_MINI_TOC_TITLE }}
                </div>
                <div class="sb-pv-toc-lines">
                  <span class="active">1. Mở đầu &amp; Tổng quan</span>
                  <span>2. Chi tiết &amp; Bảng giá</span>
                  <span>3. Câu hỏi thường gặp</span>
                </div>
              </div>

              <div v-if="sidebarForm.showStickyCta" class="sb-pv-card is-sticky-cta-pv">
                <div class="sb-pv-scta-title">
                  {{ sidebarForm.stickyCtaTitle.trim() || DEFAULT_SIDEBAR_STICKY_CTA_TITLE }}
                </div>
                <div v-if="sidebarForm.stickyCtaDesc" class="sb-pv-scta-desc">
                  {{ sidebarForm.stickyCtaDesc }}
                </div>
                <div class="sb-pv-cta">
                  {{ sidebarForm.stickyCtaBtnText.trim() || DEFAULT_SIDEBAR_STICKY_CTA_BTN_TEXT }} →
                </div>
                <div v-if="sidebarForm.stickyCtaSecondaryText" class="sb-pv-cta-sec">
                  {{ sidebarForm.stickyCtaSecondaryText }}
                </div>
              </div>
            </template>
          </div>
        </aside>
      </div>
    </template>

    <!-- =========================================================
         WORDPRESS-STYLE 2-COLUMN POST EDITOR
         ========================================================= -->
    <template v-else>
      <div class="editor-topbar">
        <div class="etb-left">
          <button type="button" class="cms-btn ghost" @click="backToPostList">
            <i class="ri-arrow-left-line"></i>
            <span>Danh sách bài</span>
          </button>
          <span class="seo-pill big" :class="scoreGradeClass(liveSeo.score)">
            <span class="seo-dot"></span>
            SEO: {{ liveSeo.score }}/100
          </span>
          <span v-if="hasUnsavedEditorChanges" class="unsaved-dot-badge">
            Chưa lưu thay đổi
          </span>
        </div>

        <div class="etb-right">
          <a
            v-if="form.ID && form.Slug"
            :href="getPreviewUrl(form)"
            target="_blank"
            rel="noopener"
            class="cms-btn ghost"
          >
            <i class="ri-eye-line"></i>
            <span>{{ form.Status === 'published' ? 'Xem bài viết' : 'Xem trước' }}</span>
          </a>
          <button
            type="button"
            class="cms-btn ghost"
            :disabled="saving"
            @click="savePost('draft')"
          >
            <i class="ri-draft-line"></i>
            <span>Lưu nháp</span>
          </button>
          <button
            type="button"
            class="cms-btn primary"
            :disabled="saving"
            @click="savePost('published')"
          >
            <i :class="saving ? 'ri-loader-4-line spin' : 'ri-send-plane-fill'"></i>
            <span>{{ form.Status === 'published' && form.ID ? 'Cập nhật bài' : 'Xuất bản ngay' }}</span>
          </button>
        </div>
      </div>

      <div class="wp-editor-grid">
        <!-- ==================== LEFT MAIN COLUMN ==================== -->
        <div class="wp-main-col">
          <!-- TITLE & PERMALINK -->
          <div class="cms-card title-card">
            <input
              v-model="form.Title"
              type="text"
              class="wp-title-input"
              placeholder="Nhập tiêu đề bài viết (Thẻ H1 chuẩn SEO)..."
              @input="onTitleInput"
            />
            <div class="permalink-row">
              <span class="pm-label"><i class="ri-link-m"></i> Đường dẫn tĩnh:</span>
              <span class="pm-base">https://sakitchen.shop/blog/</span>
              <input
                v-model="form.Slug"
                type="text"
                class="pm-slug-input"
                placeholder="tu-dong-tao-tu-tieu-de"
                @input="onSlugManualInput"
              />
              <button
                type="button"
                class="pm-auto-btn"
                :class="{ active: autoSlugEnabled }"
                :title="autoSlugEnabled ? 'Đang tự động cập nhật slug theo tiêu đề' : 'Bấm để tạo lại slug theo tiêu đề'"
                @click="regenerateSlugFromTitle"
              >
                <i class="ri-magic-line"></i> Tạo tự động
              </button>
            </div>
          </div>

          <!-- TIPTAP RICH TEXT EDITOR -->
          <div class="cms-card editor-card">
            <BlogTipTapEditor
              v-model="form.Content_HTML"
              @toast="(t) => showToast(t.message, t.type)"
            />
            <div class="editor-stats-bar">
              <span><i class="ri-file-word-line"></i> <strong>{{ liveSeo.wordCount }}</strong> từ</span>
              <span><i class="ri-time-line"></i> ~<strong>{{ liveSeo.readingMinutes }}</strong> phút đọc</span>
              <span><i class="ri-h-2"></i> <strong>{{ liveSeo.h2Count }}</strong> H2, <strong>{{ liveSeo.h3Count }}</strong> H3</span>
              <span><i class="ri-image-line"></i> <strong>{{ liveSeo.imageCount }}</strong> ảnh</span>
              <span><i class="ri-links-line"></i> <strong>{{ liveSeo.internalLinkCount }}</strong> link nội bộ</span>
            </div>
          </div>

          <!-- AUTO TABLE OF CONTENTS (EASY TOC PLUGIN STYLE) -->
          <div class="cms-card toc-box-card">
            <div class="box-head">
              <div class="box-head-title">
                <i class="ri-list-ordered-2"></i>
                <div>
                  <h3>Mục lục tự động (Auto Table of Contents)</h3>
                  <p>Giống plugin Easy Table of Contents bên WordPress — tự quét thẻ H2/H3/H4 để tạo mục lục đánh số &amp; nhảy nhanh.</p>
                </div>
              </div>
              <label class="toggle-switch">
                <input v-model="form.TOC_Enabled" type="checkbox" />
                <span class="ts-slider"></span>
                <span class="ts-text">{{ form.TOC_Enabled ? 'Đang bật' : 'Đang tắt' }}</span>
              </label>
            </div>

            <div v-if="form.TOC_Enabled" class="toc-settings-body">
              <div class="toc-controls-grid">
                <div class="field-group">
                  <label>Tiêu đề hộp mục lục</label>
                  <input
                    v-model="form.TOC_Title"
                    type="text"
                    class="cms-input"
                    placeholder="Mục lục bài viết"
                  />
                  <div class="toc-suggest-row">
                    <span class="toc-suggest-lbl">Gợi ý:</span>
                    <button
                      v-for="sug in tocTitleSuggestions"
                      :key="sug.label"
                      type="button"
                      class="toc-suggest-chip"
                      :class="{ active: String(form.TOC_Title || '').trim() === sug.value }"
                      @click="form.TOC_Title = sug.value"
                    >
                      {{ sug.label }}
                    </button>
                  </div>
                </div>
                <div class="field-group">
                  <div class="label-row">
                    <label>Nhãn đếm mục (cạnh tiêu đề)</label>
                    <label class="toc-inline-check">
                      <input v-model="form.TOC_Show_Count" type="checkbox" />
                      <span>Hiện số mục</span>
                    </label>
                  </div>
                  <input
                    v-model="form.TOC_Count_Label"
                    type="text"
                    class="cms-input"
                    :disabled="!form.TOC_Show_Count"
                    placeholder="mục (VD: phần, món, sections...)"
                  />
                </div>
                <div class="field-group">
                  <label>Cấp tiêu đề quét tự động</label>
                  <select v-model.number="form.TOC_Max_Level" class="cms-select full">
                    <option :value="2">Chỉ lấy thẻ H2</option>
                    <option :value="3">Lấy H2 + H3 (Khuyên dùng)</option>
                    <option :value="4">Lấy đầy đủ H2 + H3 + H4</option>
                  </select>
                </div>
                <div class="field-group">
                  <label>Trạng thái hiển thị ban đầu</label>
                  <select v-model="form.TOC_Default_Open" class="cms-select full">
                    <option :value="true">Mở sẵn mục lục</option>
                    <option :value="false">Thu gọn (bấm mới mở)</option>
                  </select>
                </div>
              </div>

              <!-- LIVE GENERATED TOC PREVIEW + INLINE RENAME -->
              <div class="toc-live-preview">
                <div class="tlp-header">
                  <div class="tlp-header-left">
                    <i class="ri-list-ordered-2"></i>
                    <strong>{{ liveTocPreviewTitle }}</strong>
                    <span v-if="liveTocCountText" class="tlp-count-badge">{{ liveTocCountText }}</span>
                  </div>
                  <button
                    v-if="hasTocCustomizations"
                    type="button"
                    class="tlp-reset-all-btn"
                    @click="resetAllTocCustomizations"
                  >
                    <i class="ri-restart-line"></i> Đặt lại mặc định
                  </button>
                </div>
                <div v-if="!liveAllTocItems.length" class="tlp-empty">
                  Chưa phát hiện thẻ <strong>H2 / H3</strong> nào trong bài viết. Chọn tiêu đề mục rồi bấm nút <strong>H2</strong> hoặc <strong>H3</strong> trên thanh công cụ — mục lục sẽ tự động sinh tại đây!
                </div>
                <template v-else>
                  <p class="tlp-tip">
                    Nhập trực tiếp vào từng dòng để đổi tên hiển thị riêng trong Mục lục (giữ nguyên H2/H3 trong bài), bấm <i class="ri-edit-line"></i> để sửa từ chữ gốc hoặc bấm <i class="ri-eye-line"></i> để ẩn mục.
                  </p>
                  <ol class="tlp-list">
                    <li
                      v-for="item in liveAllTocItems"
                      :key="item.id"
                      :class="[
                        `lvl-${item.level}`,
                        {
                          'is-hidden-item': item.hidden,
                          'is-renamed-item': Boolean(item.customText) && !item.hidden,
                        },
                      ]"
                    >
                      <span class="tlp-num" :class="{ 'is-hidden-tag': item.hidden }">
                        {{ item.hidden ? 'Ẩn' : `${item.number}.` }}
                      </span>
                      <div class="tlp-rename-wrap">
                        <input
                          :ref="(el) => setTocInputRef(item.id, el)"
                          type="text"
                          class="tlp-rename-input"
                          :value="getCustomTocLabel(item.id)"
                          :placeholder="item.originalText"
                          :disabled="item.hidden"
                          :title="`Tiêu đề gốc trong bài: ${item.originalText}`"
                          @input="setCustomTocLabel(item.id, $event.target.value)"
                        />
                        <button
                          v-if="!item.hidden && !getCustomTocLabel(item.id)"
                          type="button"
                          class="tlp-mini-btn"
                          title="Chép tiêu đề gốc vào ô để chỉnh sửa nhanh"
                          @click="copyOriginalToTocInput(item)"
                        >
                          <i class="ri-edit-line"></i>
                        </button>
                        <button
                          v-else-if="!item.hidden && getCustomTocLabel(item.id)"
                          type="button"
                          class="tlp-mini-btn is-reset"
                          title="Khôi phục theo tiêu đề gốc trong bài"
                          @click="clearCustomTocLabel(item.id)"
                        >
                          <i class="ri-restart-line"></i>
                        </button>
                      </div>
                      <code class="tlp-anchor">#{{ item.id }}</code>
                      <button
                        type="button"
                        class="tlp-eye-btn"
                        :class="{ 'is-off': item.hidden }"
                        :title="item.hidden ? 'Hiện lại mục này trong Mục lục' : 'Ẩn mục này khỏi Mục lục'"
                        @click="toggleTocItemHidden(item.id)"
                      >
                        <i :class="item.hidden ? 'ri-eye-off-line' : 'ri-eye-line'"></i>
                      </button>
                    </li>
                  </ol>
                </template>
              </div>
            </div>
          </div>

          <!-- PER-POST 4-BLOCK RIGHT SIDEBAR + LIVE VISUAL PREVIEW -->
          <div class="cms-card sb-post-box-card">
            <div class="box-head sb-post-box-head">
              <div class="box-head-title">
                <i class="ri-layout-right-2-line"></i>
                <div>
                  <div class="sb-post-title-line">
                    <h3>Sidebar phải của bài viết này</h3>
                    <span
                      class="sb-ov-badge"
                      :class="{ 'is-custom': effectivePostSidebar.overriddenCount > 0 }"
                    >
                      {{
                        effectivePostSidebar.overriddenCount > 0
                          ? `Tùy chỉnh ${effectivePostSidebar.overriddenCount} mục`
                          : 'Đang theo cấu hình chung'
                      }}
                    </span>
                  </div>
                  <p>
                    Mặc định kế thừa cấu hình chung của Blog. Bấm <strong>Tùy chỉnh</strong> hoặc <strong>Ẩn</strong> từng khối riêng và xem trước ngay bên phải.
                  </p>
                </div>
              </div>
              <div class="sb-post-master-ctrl">
                <select
                  class="cms-select"
                  :value="postSidebarOv.layout"
                  aria-label="Chế độ hiển thị Sidebar bài này"
                  @change="setPostSidebarLayout($event.target.value)"
                >
                  <option value="global">
                    Theo chung ({{ sidebarForm.enabled ? 'Đang bật' : 'Đang tắt' }})
                  </option>
                  <option value="show">Luôn hiện Sidebar bài này</option>
                  <option value="hide">Ẩn toàn bộ Sidebar bài này</option>
                </select>
                <button
                  v-if="effectivePostSidebar.overriddenCount > 0"
                  type="button"
                  class="cms-btn ghost sm"
                  title="Đưa tất cả 4 khối về Theo cấu hình chung"
                  @click="resetPostSidebarToGlobal"
                >
                  <i class="ri-restart-line"></i> Theo chung
                </button>
              </div>
            </div>

            <div class="sb-post-split">
              <!-- LEFT: 4 COMPACT INDEPENDENT BLOCK ROWS -->
              <div class="sb-post-rows">
                <div v-if="postSidebarOv.layout === 'hide'" class="sb-post-notice">
                  <strong>Đã ẩn toàn bộ Sidebar phải cho riêng bài này.</strong>
                  <span>Bài viết sẽ hiển thị 1 cột rộng giữa màn hình để tập trung vào nội dung.</span>
                </div>

                <template v-else>
                  <div v-if="!effectivePostSidebar.enabled" class="sb-post-notice is-warn">
                    <strong>Cấu hình chung của Blog đang tắt Sidebar.</strong>
                    <span>Chọn <em>"Luôn hiện Sidebar bài này"</em> ở góc trên phải nếu muốn bật riêng cho bài này.</span>
                  </div>

                  <!-- BLOCK 1: FEATURED POSTS -->
                  <div class="sb-block-row" :class="`is-${postSidebarOv.featured.mode}`">
                    <div class="sb-block-row-head">
                      <div class="sb-block-row-meta">
                        <strong>1. Bài viết nổi bật</strong>
                        <span>{{ postFeaturedRowSummary }}</span>
                      </div>
                      <div class="sb-seg-ctrl" role="group" aria-label="Chế độ Bài viết nổi bật">
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.featured.mode === 'global' }"
                          @click="setPostSidebarBlockMode('featured', 'global')"
                        >
                          Theo chung
                        </button>
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.featured.mode === 'custom' }"
                          @click="setPostSidebarBlockMode('featured', 'custom')"
                        >
                          Tùy chỉnh
                        </button>
                        <button
                          type="button"
                          :class="{
                            active: postSidebarOv.featured.mode === 'hidden',
                            'is-hide': postSidebarOv.featured.mode === 'hidden',
                          }"
                          @click="setPostSidebarBlockMode('featured', 'hidden')"
                        >
                          Ẩn
                        </button>
                      </div>
                    </div>

                    <div v-if="postSidebarOv.featured.mode === 'custom'" class="sb-block-row-body">
                      <div class="sb-cfg-grid-2">
                        <div class="field-group">
                          <label>Tiêu đề khối riêng (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.featured.title"
                            :placeholder="sidebarForm.featuredTitle || DEFAULT_SIDEBAR_FEATURED_TITLE"
                            @input="updatePostSidebarBlock('featured', { title: $event.target.value })"
                          />
                        </div>
                        <div class="field-group">
                          <label>Nguồn lấy bài</label>
                          <select
                            class="cms-select full"
                            :value="postSidebarOv.featured.source"
                            @change="updatePostSidebarBlock('featured', { source: $event.target.value })"
                          >
                            <option value="auto">Tự động bài ghim (bù bài mới nhất)</option>
                            <option value="manual">Tự chọn danh sách bài riêng</option>
                          </select>
                        </div>
                      </div>

                      <div
                        v-if="postSidebarOv.featured.source === 'auto'"
                        class="field-group"
                        style="max-width: 240px; margin-bottom: 0;"
                      >
                        <label>Số bài viết tối đa</label>
                        <select
                          class="cms-select full"
                          :value="postSidebarOv.featured.maxCount"
                          @change="
                            updatePostSidebarBlock('featured', {
                              maxCount: Number($event.target.value) || 0,
                            })
                          "
                        >
                          <option :value="0">Theo chung ({{ sidebarForm.featuredMaxCount }} bài)</option>
                          <option :value="3">3 bài viết</option>
                          <option :value="4">4 bài viết</option>
                          <option :value="5">5 bài viết</option>
                          <option :value="6">6 bài viết</option>
                          <option :value="8">8 bài viết</option>
                        </select>
                      </div>

                      <div v-else class="sb-picker-box compact">
                        <div class="sb-picker-head">
                          <strong>Bài đã chọn riêng ({{ postSelectedFeaturedPosts.length }} bài)</strong>
                        </div>
                        <div v-if="postSelectedFeaturedPosts.length" class="sb-picked-list">
                          <div
                            v-for="(p, idx) in postSelectedFeaturedPosts"
                            :key="'pf-' + p.ID"
                            class="sb-picked-row"
                          >
                            <span class="sb-picked-num">{{ idx + 1 }}</span>
                            <div class="sb-opt-thumb">
                              <img
                                v-if="p.Featured_Image"
                                :src="toOptimizedImageUrl(p.Featured_Image, { width: 140, crop: 'limit' })"
                                :alt="p.Title"
                                loading="lazy"
                                decoding="async"
                              />
                              <i v-else class="ri-article-line"></i>
                            </div>
                            <div class="sb-opt-meta">
                              <span class="sb-picked-title">{{ p.Title }}</span>
                              <small v-if="p.Category_Name">{{ p.Category_Name }}</small>
                            </div>
                            <div class="sb-picked-actions">
                              <button
                                type="button"
                                class="tlp-mini-btn"
                                title="Đưa lên"
                                :disabled="idx === 0"
                                @click="movePostFeaturedPost(idx, -1)"
                              >
                                <i class="ri-arrow-up-s-line"></i>
                              </button>
                              <button
                                type="button"
                                class="tlp-mini-btn"
                                title="Đưa xuống"
                                :disabled="idx === postSelectedFeaturedPosts.length - 1"
                                @click="movePostFeaturedPost(idx, 1)"
                              >
                                <i class="ri-arrow-down-s-line"></i>
                              </button>
                              <button
                                type="button"
                                class="tlp-mini-btn is-danger"
                                title="Gỡ"
                                @click="removePostFeaturedPost(p.ID)"
                              >
                                <i class="ri-close-line"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                        <p v-else class="sb-picked-empty">
                          Chưa chọn bài nào (nếu để trống sẽ tự lấy bài ghim).
                        </p>

                        <div class="sb-candidate-search">
                          <i class="ri-search-line"></i>
                          <input
                            v-model="postSidebarSearch"
                            type="text"
                            placeholder="Tìm bài viết đã xuất bản để thêm..."
                          />
                        </div>
                        <div v-if="postPickerCandidates.length" class="sb-candidate-list">
                          <button
                            v-for="cand in postPickerCandidates"
                            :key="'pc-' + cand.ID"
                            type="button"
                            class="sb-candidate-btn"
                            @click="addPostFeaturedPost(cand.ID)"
                          >
                            <i class="ri-add-circle-line"></i>
                            <div class="sb-opt-thumb">
                              <img
                                v-if="cand.Featured_Image"
                                :src="toOptimizedImageUrl(cand.Featured_Image, { width: 140, crop: 'limit' })"
                                :alt="cand.Title"
                                loading="lazy"
                                decoding="async"
                              />
                              <i v-else class="ri-article-line"></i>
                            </div>
                            <div class="sb-opt-meta">
                              <span class="sb-cand-title">{{ cand.Title }}</span>
                              <small v-if="cand.Category_Name">{{ cand.Category_Name }}</small>
                            </div>
                            <span v-if="cand.Pinned" class="sb-cand-pin">Ghim</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- BLOCK 2: MENU CATEGORIES + ORDER CTA -->
                  <div class="sb-block-row" :class="`is-${postSidebarOv.menu.mode}`">
                    <div class="sb-block-row-head">
                      <div class="sb-block-row-meta">
                        <strong>2. Thực đơn nổi bật + Nút Đặt món 24/24</strong>
                        <span>{{ postMenuRowSummary }}</span>
                      </div>
                      <div class="sb-seg-ctrl" role="group" aria-label="Chế độ Thực đơn nổi bật">
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.menu.mode === 'global' }"
                          @click="setPostSidebarBlockMode('menu', 'global')"
                        >
                          Theo chung
                        </button>
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.menu.mode === 'custom' }"
                          @click="setPostSidebarBlockMode('menu', 'custom')"
                        >
                          Tùy chỉnh
                        </button>
                        <button
                          type="button"
                          :class="{
                            active: postSidebarOv.menu.mode === 'hidden',
                            'is-hide': postSidebarOv.menu.mode === 'hidden',
                          }"
                          @click="setPostSidebarBlockMode('menu', 'hidden')"
                        >
                          Ẩn
                        </button>
                      </div>
                    </div>

                    <div v-if="postSidebarOv.menu.mode === 'custom'" class="sb-block-row-body">
                      <div class="sb-cfg-grid-2">
                        <div class="field-group">
                          <label>Tiêu đề khối riêng (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.menu.title"
                            :placeholder="sidebarForm.menuTitle || DEFAULT_SIDEBAR_MENU_TITLE"
                            @input="updatePostSidebarBlock('menu', { title: $event.target.value })"
                          />
                        </div>
                        <div class="field-group">
                          <label>Nguồn danh mục món</label>
                          <select
                            class="cms-select full"
                            :value="postSidebarOv.menu.source"
                            @change="updatePostSidebarBlock('menu', { source: $event.target.value })"
                          >
                            <option value="auto">Tự động nhóm món nổi bật</option>
                            <option value="manual">Tự chọn nhóm món hợp chủ đề bài này</option>
                          </select>
                        </div>
                        <div class="field-group">
                          <label>Chữ trên nút Đặt món (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.menu.ctaText"
                            :placeholder="sidebarForm.menuCtaText || DEFAULT_SIDEBAR_MENU_CTA_TEXT"
                            @input="updatePostSidebarBlock('menu', { ctaText: $event.target.value })"
                          />
                        </div>
                        <div class="field-group">
                          <label>Dòng nhấn phụ CTA (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.menu.ctaSub"
                            :placeholder="sidebarForm.menuCtaSub || DEFAULT_SIDEBAR_MENU_CTA_SUB"
                            @input="updatePostSidebarBlock('menu', { ctaSub: $event.target.value })"
                          />
                        </div>
                      </div>

                      <div
                        v-if="postSidebarOv.menu.source === 'auto'"
                        class="field-group"
                        style="max-width: 240px; margin-bottom: 0;"
                      >
                        <label>Số nhóm món hiển thị</label>
                        <select
                          class="cms-select full"
                          :value="postSidebarOv.menu.maxCount"
                          @change="
                            updatePostSidebarBlock('menu', {
                              maxCount: Number($event.target.value) || 0,
                            })
                          "
                        >
                          <option :value="0">Theo chung ({{ sidebarForm.menuMaxCount }} nhóm)</option>
                          <option :value="4">4 nhóm món</option>
                          <option :value="6">6 nhóm món</option>
                          <option :value="8">8 nhóm món</option>
                          <option :value="10">10 nhóm món</option>
                        </select>
                      </div>

                      <div v-else class="sb-picker-box compact">
                        <div class="sb-picker-head">
                          <strong>Nhóm món đã chọn ({{ postSelectedMenuCats.length }} nhóm)</strong>
                        </div>
                        <div v-if="postSelectedMenuCats.length" class="sb-picked-list">
                          <div
                            v-for="(mc, idx) in postSelectedMenuCats"
                            :key="'pm-' + mc.viKey"
                            class="sb-picked-row"
                          >
                            <span class="sb-picked-num">{{ idx + 1 }}</span>
                            <div class="sb-opt-thumb">
                              <img
                                v-if="mc.thumb"
                                :src="toOptimizedImageUrl(mc.thumb, { width: 140, crop: 'limit' })"
                                :alt="mc.label"
                                loading="lazy"
                                decoding="async"
                              />
                              <i v-else class="ri-restaurant-2-line"></i>
                            </div>
                            <div class="sb-opt-meta">
                              <span class="sb-picked-title">{{ mc.label }}</span>
                              <small>{{ mc.count }} món đang bán</small>
                            </div>
                            <div class="sb-picked-actions">
                              <button
                                type="button"
                                class="tlp-mini-btn"
                                title="Đưa lên"
                                :disabled="idx === 0"
                                @click="movePostMenuCat(idx, -1)"
                              >
                                <i class="ri-arrow-up-s-line"></i>
                              </button>
                              <button
                                type="button"
                                class="tlp-mini-btn"
                                title="Đưa xuống"
                                :disabled="idx === postSelectedMenuCats.length - 1"
                                @click="movePostMenuCat(idx, 1)"
                              >
                                <i class="ri-arrow-down-s-line"></i>
                              </button>
                              <button
                                type="button"
                                class="tlp-mini-btn is-danger"
                                title="Gỡ"
                                @click="removePostMenuCat(mc.viKey)"
                              >
                                <i class="ri-close-line"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                        <p v-else class="sb-picked-empty">
                          Chưa chọn nhóm món nào (để trống sẽ tự lấy nhóm món nổi bật).
                        </p>

                        <div class="sb-candidate-search">
                          <i class="ri-search-line"></i>
                          <input
                            v-model="postMenuSearch"
                            type="text"
                            placeholder="Tìm nhóm món ăn trong thực đơn..."
                          />
                        </div>
                        <div v-if="postMenuCandidates.length" class="sb-candidate-list">
                          <button
                            v-for="cand in postMenuCandidates"
                            :key="'pmc-' + cand.viKey"
                            type="button"
                            class="sb-candidate-btn"
                            @click="addPostMenuCat(cand.viKey)"
                          >
                            <i class="ri-add-circle-line"></i>
                            <div class="sb-opt-thumb">
                              <img
                                v-if="cand.thumb"
                                :src="toOptimizedImageUrl(cand.thumb, { width: 140, crop: 'limit' })"
                                :alt="cand.label"
                                loading="lazy"
                                decoding="async"
                              />
                              <i v-else class="ri-restaurant-2-line"></i>
                            </div>
                            <div class="sb-opt-meta">
                              <span class="sb-cand-title">{{ cand.label }}</span>
                              <small>{{ cand.count }} món đang bán</small>
                            </div>
                            <span class="sb-cand-pin">{{ cand.count }} món</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- BLOCK 3: BLOG SILO CATEGORIES -->
                  <div class="sb-block-row" :class="`is-${postSidebarOv.categories.mode}`">
                    <div class="sb-block-row-head">
                      <div class="sb-block-row-meta">
                        <strong>3. Chuyên mục Blog (SILO)</strong>
                        <span>{{ postCategoriesRowSummary }}</span>
                      </div>
                      <div class="sb-seg-ctrl" role="group" aria-label="Chế độ Chuyên mục Blog">
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.categories.mode === 'global' }"
                          @click="setPostSidebarBlockMode('categories', 'global')"
                        >
                          Theo chung
                        </button>
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.categories.mode === 'custom' }"
                          @click="setPostSidebarBlockMode('categories', 'custom')"
                        >
                          Tùy chỉnh
                        </button>
                        <button
                          type="button"
                          :class="{
                            active: postSidebarOv.categories.mode === 'hidden',
                            'is-hide': postSidebarOv.categories.mode === 'hidden',
                          }"
                          @click="setPostSidebarBlockMode('categories', 'hidden')"
                        >
                          Ẩn
                        </button>
                      </div>
                    </div>

                    <div v-if="postSidebarOv.categories.mode === 'custom'" class="sb-block-row-body">
                      <div class="field-group">
                        <label>Tiêu đề hộp chuyên mục riêng (trống = lấy chung)</label>
                        <input
                          type="text"
                          class="cms-input"
                          :value="postSidebarOv.categories.title"
                          :placeholder="sidebarForm.categoriesTitle || DEFAULT_SIDEBAR_CATEGORIES_TITLE"
                          @input="updatePostSidebarBlock('categories', { title: $event.target.value })"
                        />
                      </div>

                      <div class="sb-cat-editor-box">
                        <div class="sb-cat-editor-head">
                          <span>
                            Chọn, đổi tên &amp; sắp xếp chuyên mục ({{ postVisibleCategoryCount }}/{{ postCategoryEditorRows.length }} đang hiện)
                          </span>
                          <button
                            v-if="hasPostCategoryCustomizations"
                            type="button"
                            class="mini-link-btn"
                            @click="resetPostSidebarCategories"
                          >
                            Mặc định tất cả
                          </button>
                        </div>
                        <div v-if="postCategoryEditorRows.length" class="sb-cat-editor-list">
                          <div
                            v-for="(cat, idx) in postCategoryEditorRows"
                            :key="'pcat-ed-' + cat.Slug"
                            class="sb-cat-editor-row"
                            :class="{ 'is-off': !cat.visible }"
                          >
                            <button
                              type="button"
                              class="tlp-eye-btn"
                              :class="{ 'is-off': !cat.visible }"
                              :title="cat.visible ? 'Ẩn chuyên mục này ở bài này' : 'Hiện chuyên mục này ở bài này'"
                              @click="togglePostSidebarCategory(cat.Slug)"
                            >
                              <i :class="cat.visible ? 'ri-eye-line' : 'ri-eye-off-line'"></i>
                            </button>
                            <input
                              type="text"
                              class="sb-cat-name-input"
                              :value="cat.customLabel"
                              :placeholder="cat.originalName"
                              :disabled="!cat.visible"
                              title="Đổi tên hiển thị riêng trên Sidebar bài này (để trống = dùng tên gốc)"
                              @input="setPostSidebarCategoryLabel(cat.Slug, $event.target.value)"
                            />
                            <span v-if="form.Category_Slug === cat.Slug" class="sb-cand-pin">Bài này</span>
                            <span class="sb-cat-count-chip">{{ cat.count }} bài</span>
                            <div class="sb-picked-actions">
                              <button
                                type="button"
                                class="tlp-mini-btn"
                                title="Đưa lên"
                                :disabled="!cat.visible || idx === 0"
                                @click="movePostSidebarCategory(cat.Slug, -1)"
                              >
                                <i class="ri-arrow-up-s-line"></i>
                              </button>
                              <button
                                type="button"
                                class="tlp-mini-btn"
                                title="Đưa xuống"
                                :disabled="!cat.visible || idx >= postVisibleCategoryCount - 1"
                                @click="movePostSidebarCategory(cat.Slug, 1)"
                              >
                                <i class="ri-arrow-down-s-line"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                        <p v-else class="sb-picked-empty" style="margin: 0;">Chưa có chuyên mục Blog nào.</p>
                        <p
                          v-if="
                            postSidebarOv.categories.source === 'manual' &&
                            !postSidebarOv.categories.categorySlugs.length
                          "
                          class="sb-pv-note"
                        >
                          * Chưa bật chuyên mục nào — tạm hiển thị tự động tất cả chuyên mục có bài (hoặc bấm nút <strong>Ẩn</strong> ở trên để tắt hẳn khối).
                        </p>
                      </div>
                    </div>
                  </div>

                  <!-- BLOCK 4: STICKY MINI TOC -->
                  <div class="sb-block-row" :class="`is-${postSidebarOv.miniToc.mode}`">
                    <div class="sb-block-row-head">
                      <div class="sb-block-row-meta">
                        <strong>4. Mục lục mini bám cuộn (ScrollSpy)</strong>
                        <span>{{ postMiniTocRowSummary }}</span>
                      </div>
                      <div class="sb-seg-ctrl" role="group" aria-label="Chế độ Mục lục mini">
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.miniToc.mode === 'global' }"
                          @click="setPostSidebarBlockMode('miniToc', 'global')"
                        >
                          Theo chung
                        </button>
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.miniToc.mode === 'custom' }"
                          @click="setPostSidebarBlockMode('miniToc', 'custom')"
                        >
                          Tùy chỉnh
                        </button>
                        <button
                          type="button"
                          :class="{
                            active: postSidebarOv.miniToc.mode === 'hidden',
                            'is-hide': postSidebarOv.miniToc.mode === 'hidden',
                          }"
                          @click="setPostSidebarBlockMode('miniToc', 'hidden')"
                        >
                          Ẩn
                        </button>
                      </div>
                    </div>

                    <div v-if="postSidebarOv.miniToc.mode === 'custom'" class="sb-block-row-body">
                      <div class="field-group" style="margin-bottom: 0;">
                        <label>Tiêu đề mục lục mini riêng (trống = lấy chung)</label>
                        <input
                          type="text"
                          class="cms-input"
                          :value="postSidebarOv.miniToc.title"
                          :placeholder="sidebarForm.miniTocTitle || DEFAULT_SIDEBAR_MINI_TOC_TITLE"
                          @input="updatePostSidebarBlock('miniToc', { title: $event.target.value })"
                        />
                      </div>
                      <p v-if="!form.TOC_Enabled" class="sb-pv-note">
                        * Lưu ý: Hộp Mục lục bài viết phía trên đang tắt nên Mục lục mini sẽ không hiện.
                      </p>
                    </div>
                  </div>

                  <!-- BLOCK 5: STICKY CONVERSION CTA CARD -->
                  <div class="sb-block-row" :class="`is-${postSidebarOv.stickyCta.mode}`">
                    <div class="sb-block-row-head">
                      <div class="sb-block-row-meta">
                        <strong>5. Thẻ CTA chuyển đổi bám cuộn</strong>
                        <span>{{ postStickyCtaRowSummary }}</span>
                      </div>
                      <div class="sb-seg-ctrl" role="group" aria-label="Chế độ Thẻ CTA bám cuộn">
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.stickyCta.mode === 'global' }"
                          @click="setPostSidebarBlockMode('stickyCta', 'global')"
                        >
                          Theo chung
                        </button>
                        <button
                          type="button"
                          :class="{ active: postSidebarOv.stickyCta.mode === 'custom' }"
                          @click="setPostSidebarBlockMode('stickyCta', 'custom')"
                        >
                          Tùy chỉnh
                        </button>
                        <button
                          type="button"
                          :class="{
                            active: postSidebarOv.stickyCta.mode === 'hidden',
                            'is-hide': postSidebarOv.stickyCta.mode === 'hidden',
                          }"
                          @click="setPostSidebarBlockMode('stickyCta', 'hidden')"
                        >
                          Ẩn
                        </button>
                      </div>
                    </div>

                    <div v-if="postSidebarOv.stickyCta.mode === 'custom'" class="sb-block-row-body">
                      <div class="sb-cfg-grid-2">
                        <div class="field-group">
                          <label>Tiêu đề thẻ CTA riêng (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.stickyCta.title"
                            :placeholder="sidebarForm.stickyCtaTitle || DEFAULT_SIDEBAR_STICKY_CTA_TITLE"
                            @input="updatePostSidebarBlock('stickyCta', { title: $event.target.value })"
                          />
                        </div>
                        <div class="field-group">
                          <label>Mô tả ngắn / Ưu đãi riêng (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.stickyCta.desc"
                            :placeholder="sidebarForm.stickyCtaDesc || DEFAULT_SIDEBAR_STICKY_CTA_DESC"
                            @input="updatePostSidebarBlock('stickyCta', { desc: $event.target.value })"
                          />
                        </div>
                        <div class="field-group">
                          <label>Chữ nút CTA chính (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.stickyCta.btnText"
                            :placeholder="sidebarForm.stickyCtaBtnText || DEFAULT_SIDEBAR_STICKY_CTA_BTN_TEXT"
                            @input="updatePostSidebarBlock('stickyCta', { btnText: $event.target.value })"
                          />
                        </div>
                        <div class="field-group">
                          <label>Link nút CTA chính (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.stickyCta.btnUrl"
                            :placeholder="sidebarForm.stickyCtaBtnUrl || '/vi'"
                            @input="updatePostSidebarBlock('stickyCta', { btnUrl: $event.target.value })"
                          />
                        </div>
                        <div class="field-group" style="margin-bottom: 0;">
                          <label>Chữ nút phụ riêng (trống = lấy chung)</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.stickyCta.secondaryText"
                            :placeholder="sidebarForm.stickyCtaSecondaryText || 'VD: Liên hệ bếp'"
                            @input="updatePostSidebarBlock('stickyCta', { secondaryText: $event.target.value })"
                          />
                        </div>
                        <div class="field-group" style="margin-bottom: 0;">
                          <label>Link nút phụ riêng</label>
                          <input
                            type="text"
                            class="cms-input"
                            :value="postSidebarOv.stickyCta.secondaryUrl"
                            :placeholder="sidebarForm.stickyCtaSecondaryUrl || '/lien-he'"
                            @input="updatePostSidebarBlock('stickyCta', { secondaryUrl: $event.target.value })"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
              </div>

              <!-- RIGHT: LIVE VISUAL PREVIEW OF THIS POST'S SIDEBAR -->
              <aside class="sb-post-preview" aria-label="Xem trước Sidebar của bài này">
                <div class="sb-preview-shell is-post-pv">
                  <div class="sb-preview-caption-row">
                    <span class="sb-preview-caption">
                      <i class="ri-eye-line"></i> Xem trước bài này
                    </span>
                    <span class="sb-pv-live-pill" :class="{ 'is-off': !postPreviewHasAnyWidget }">
                      {{ postPreviewHasAnyWidget ? 'Live' : 'Đang ẩn' }}
                    </span>
                  </div>

                  <div v-if="!effectivePostSidebar.enabled" class="sb-preview-off">
                    Sidebar phải đang tắt cho bài này — nội dung bài sẽ căn giữa 1 cột rộng rãi.
                  </div>

                  <div v-else-if="!postPreviewHasAnyWidget" class="sb-preview-off">
                    Tất cả 4 khối đang ẩn hoặc chưa có dữ liệu — cột phải sẽ tự ẩn trên trang đọc.
                  </div>

                  <div v-else class="sb-pv-cards-grid">
                    <!-- 1. Preview Featured -->
                    <div v-if="effectivePostSidebar.featured.visible" class="sb-pv-card">
                      <div class="sb-pv-heading">{{ effectivePostSidebar.featured.title }}</div>
                      <ul class="sb-pv-featured-list">
                        <li
                          v-for="(item, idx) in effectivePostSidebar.featured.items"
                          :key="'ppv-f-' + (item.ID || item.Slug)"
                        >
                          <div class="sb-pv-thumb">
                            <img
                              v-if="item.Featured_Image"
                              :src="toOptimizedImageUrl(item.Featured_Image, { width: 120, crop: 'limit' })"
                              :alt="item.Title"
                              loading="lazy"
                              decoding="async"
                            />
                            <span v-else class="sb-pv-idx">{{ String(idx + 1).padStart(2, '0') }}</span>
                          </div>
                          <span class="sb-pv-feat-title">{{ item.Title }}</span>
                        </li>
                      </ul>
                      <p v-if="effectivePostSidebar.featured.usedFallback" class="sb-pv-note">
                        * Chưa chọn bài thủ công nên tạm bù bài ghim.
                      </p>
                    </div>

                    <!-- 2. Preview Menu + CTA -->
                    <div v-if="effectivePostSidebar.menu.visible" class="sb-pv-card">
                      <div class="sb-pv-heading">{{ effectivePostSidebar.menu.title }}</div>
                      <div v-if="postPreviewMenuCats.length" class="sb-pv-menu-rows">
                        <div
                          v-for="mc in postPreviewMenuCats"
                          :key="'ppv-m-' + mc.viKey"
                          class="sb-pv-menu-row"
                        >
                          <div class="sb-pv-menu-left">
                            <img
                              v-if="mc.thumb"
                              :src="toOptimizedImageUrl(mc.thumb, { width: 90, crop: 'limit' })"
                              :alt="mc.label"
                              class="sb-pv-mini-thumb"
                              loading="lazy"
                              decoding="async"
                            />
                            <span>{{ mc.label }}</span>
                          </div>
                          <em>{{ mc.count }} món</em>
                        </div>
                      </div>
                      <div class="sb-pv-cta">{{ effectivePostSidebar.menu.ctaText }} →</div>
                      <div v-if="effectivePostSidebar.menu.ctaSub" class="sb-pv-cta-sub">
                        {{ effectivePostSidebar.menu.ctaSub }}
                      </div>
                    </div>

                    <!-- 3. Preview Blog Categories -->
                    <div
                      v-if="effectivePostSidebar.categories.visible && postPreviewBlogCats.length"
                      class="sb-pv-card"
                    >
                      <div class="sb-pv-heading">{{ effectivePostSidebar.categories.title }}</div>
                      <div class="sb-pv-cats">
                        <span
                          v-for="cat in postPreviewBlogCats"
                          :key="'ppv-c-' + cat.Slug"
                          :class="{ active: form.Category_Slug === cat.Slug }"
                        >
                          {{ cat.Name }} ({{ cat.count }})
                        </span>
                      </div>
                    </div>

                    <!-- 4. Preview Mini TOC -->
                    <div v-if="postPreviewShowMiniToc" class="sb-pv-card is-sticky-tag">
                      <div class="sb-pv-mtoc-head">
                        <div class="sb-pv-heading is-inline">{{ effectivePostSidebar.miniToc.title }}</div>
                        <span class="sb-pv-pct">24%</span>
                      </div>
                      <div class="sb-pv-progress"><i style="width: 24%;"></i></div>
                      <div class="sb-pv-toc-lines">
                        <span
                          v-for="(item, idx) in liveTocItems.slice(0, 6)"
                          :key="'ppv-t-' + item.id"
                          :class="[`lvl-${item.level}`, { active: idx === 0 }]"
                        >
                          {{ item.number }}. {{ item.text }}
                        </span>
                      </div>
                      <p v-if="liveTocItems.length > 6" class="sb-pv-note">
                        + {{ liveTocItems.length - 6 }} mục lục nữa (cuộn gọn trong hộp)
                      </p>
                    </div>

                    <!-- 5. Preview Sticky CTA Card -->
                    <div v-if="effectivePostSidebar.stickyCta.visible" class="sb-pv-card is-sticky-cta-pv">
                      <div class="sb-pv-scta-title">{{ effectivePostSidebar.stickyCta.title }}</div>
                      <div v-if="effectivePostSidebar.stickyCta.desc" class="sb-pv-scta-desc">
                        {{ effectivePostSidebar.stickyCta.desc }}
                      </div>
                      <div class="sb-pv-cta">{{ effectivePostSidebar.stickyCta.btnText }} →</div>
                      <div v-if="effectivePostSidebar.stickyCta.secondaryText" class="sb-pv-cta-sec">
                        {{ effectivePostSidebar.stickyCta.secondaryText }}
                      </div>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </div>

          <!-- YOAST / RANK MATH SEO BOX -->
          <div class="cms-card seo-box-card">
            <div class="box-head">
              <div class="box-head-title">
                <i class="ri-line-chart-line"></i>
                <div>
                  <h3>Tối ưu SEO On-Page (Yoast / Rank Math)</h3>
                  <p>Cấu hình thẻ Title, Meta Description, Focus Keyword &amp; xem trước hiển thị trên Google.</p>
                </div>
              </div>
              <div class="seo-score-badge" :class="scoreGradeClass(liveSeo.score)">
                <strong>{{ liveSeo.score }}</strong><span>/100</span>
              </div>
            </div>

            <!-- FOCUS KEYWORD -->
            <div class="field-group">
              <label>Từ khóa chính (Focus Keyword)</label>
              <input
                v-model="form.Focus_Keyword"
                type="text"
                class="cms-input"
                placeholder="Ví dụ: đồ ăn việt tại manila, lẩu bò manila..."
              />
            </div>

            <!-- GOOGLE SERP LIVE PREVIEW -->
            <div class="serp-preview-wrap">
              <div class="serp-bar">
                <span class="serp-bar-label"><i class="ri-google-fill"></i> Xem trước trên Google Search</span>
                <div class="serp-toggle">
                  <button
                    type="button"
                    :class="{ active: serpPreviewMode === 'desktop' }"
                    @click="serpPreviewMode = 'desktop'"
                  >
                    <i class="ri-computer-line"></i> PC
                  </button>
                  <button
                    type="button"
                    :class="{ active: serpPreviewMode === 'mobile' }"
                    @click="serpPreviewMode = 'mobile'"
                  >
                    <i class="ri-smartphone-line"></i> Điện thoại
                  </button>
                </div>
              </div>

              <div class="serp-card" :class="`is-${serpPreviewMode}`">
                <div class="serp-site-row">
                  <div class="serp-fav">
                    <img
                      v-if="brand.faviconUrl || brand.logoUrl"
                      :src="brand.faviconUrl || brand.logoUrl"
                      alt=""
                    />
                    <i v-else class="ri-global-line"></i>
                  </div>
                  <div class="serp-site-meta">
                    <div class="serp-site-name">{{ brand.siteName }}</div>
                    <div class="serp-url">https://sakitchen.shop{{ livePermalinkPath }}</div>
                  </div>
                </div>
                <div class="serp-title">{{ liveEffectiveSeoTitle }}</div>
                <div class="serp-desc">{{ liveEffectiveSeoDesc }}</div>
              </div>
            </div>

            <!-- SEO TITLE & DESCRIPTION INPUTS -->
            <div class="field-group">
              <div class="label-row">
                <label>Tiêu đề SEO (SEO Title)</label>
                <div class="label-right">
                  <button type="button" class="mini-link-btn" @click="fillSeoTitleFromPost">
                    Lấy từ tiêu đề bài
                  </button>
                  <span class="char-counter" :class="`is-${seoTitleMeter.state}`">
                    {{ seoTitleMeter.len }}/60 ký tự
                  </span>
                </div>
              </div>
              <input
                v-model="form.SEO_Title"
                type="text"
                class="cms-input"
                placeholder="Để trống sẽ tự lấy tiêu đề bài viết (khuyên dùng 30–60 ký tự)"
              />
              <div class="meter-track">
                <div
                  class="meter-fill"
                  :class="`is-${seoTitleMeter.state}`"
                  :style="{ width: seoTitleMeter.pct + '%' }"
                ></div>
              </div>
            </div>

            <div class="field-group">
              <div class="label-row">
                <label>Thẻ mô tả SEO (Meta Description)</label>
                <div class="label-right">
                  <button type="button" class="mini-link-btn" @click="fillSeoDescFromContent">
                    Tự trích từ nội dung
                  </button>
                  <span class="char-counter" :class="`is-${seoDescMeter.state}`">
                    {{ seoDescMeter.len }}/160 ký tự
                  </span>
                </div>
              </div>
              <textarea
                v-model="form.SEO_Description"
                rows="3"
                class="cms-textarea"
                placeholder="Viết đoạn mô tả hấp dẫn chứa từ khóa chính (khuyên dùng 110–160 ký tự)..."
              ></textarea>
              <div class="meter-track">
                <div
                  class="meter-fill"
                  :class="`is-${seoDescMeter.state}`"
                  :style="{ width: seoDescMeter.pct + '%' }"
                ></div>
              </div>
            </div>

            <!-- ADVANCED SEO COLLAPSIBLE -->
            <button
              type="button"
              class="adv-seo-toggle"
              @click="showAdvancedSeo = !showAdvancedSeo"
            >
              <i :class="showAdvancedSeo ? 'ri-arrow-down-s-line' : 'ri-arrow-right-s-line'"></i>
              <span>Cài đặt SEO nâng cao (Canonical URL, Robots Index)</span>
            </button>

            <div v-if="showAdvancedSeo" class="adv-seo-grid">
              <div class="field-group">
                <label>Canonical URL (tuỳ chọn)</label>
                <input
                  v-model="form.Canonical_URL"
                  type="text"
                  class="cms-input"
                  :placeholder="`Mặc định: https://sakitchen.shop${livePermalinkPath}`"
                />
              </div>
              <div class="field-group">
                <label>Chỉ mục Google (Meta Robots)</label>
                <select v-model="form.Robots" class="cms-select full">
                  <option value="index, follow">index, follow (Cho phép Google lập chỉ mục)</option>
                  <option value="noindex, nofollow">noindex, nofollow (Chặn Google lập chỉ mục)</option>
                </select>
              </div>
            </div>

            <!-- E-E-A-T FAQ SCHEMA & CITATIONS -->
            <div class="eeat-faq-block">
              <div class="label-row">
                <label>Câu hỏi thường gặp (FAQ Schema JSON-LD)</label>
                <button type="button" class="mini-link-btn" @click="addFaqItem">
                  + Thêm câu hỏi FAQ
                </button>
              </div>
              <div v-if="form.FAQ_Items && form.FAQ_Items.length" class="faq-editor-list">
                <div v-for="(faq, fIdx) in form.FAQ_Items" :key="'faq-' + fIdx" class="faq-editor-row">
                  <div class="faq-row-head">
                    <strong>Câu hỏi {{ fIdx + 1 }}</strong>
                    <button type="button" class="faq-del-btn" @click="removeFaqItem(fIdx)">
                      <i class="ri-delete-bin-line"></i> Xóa
                    </button>
                  </div>
                  <input
                    v-model="faq.q"
                    type="text"
                    class="cms-input"
                    placeholder="VD: SA KITCHEN có giao đồ ăn 24/24 ở Makati không?"
                  />
                  <textarea
                    v-model="faq.a"
                    rows="2"
                    class="cms-textarea"
                    placeholder="Câu trả lời ngắn gọn, súc tích..."
                  ></textarea>
                </div>
              </div>
              <p v-else class="eeat-hint">
                Thêm 2–4 câu hỏi thường gặp giúp Google hiển thị Rich Snippet FAQ &amp; tăng độ uy tín bài viết.
              </p>

              <div class="field-group" style="margin-top: 12px;">
                <label>Nguồn tham khảo / Trích dẫn uy tín (E-E-A-T — mỗi nguồn 1 dòng)</label>
                <textarea
                  v-model="form.References"
                  rows="2"
                  class="cms-textarea"
                  placeholder="Tên nguồn | https://domain-uy-tin.com/bai-tham-khao&#10;CheckLuaDao.online | https://www.checkluadao.online/"
                ></textarea>
              </div>
            </div>

            <!-- 12-POINT REALTIME SEO CHECKLIST -->
            <div class="seo-checklist">
              <div class="sc-title">Phân tích SEO chi tiết ({{ liveSeo.checks.filter(c => c.status === 'good').length }}/{{ liveSeo.checks.length }} tiêu chí đạt chuẩn)</div>
              <div
                v-for="chk in liveSeo.checks"
                :key="chk.id"
                class="sc-item"
                :class="`is-${chk.status}`"
              >
                <span class="sc-dot"></span>
                <div class="sc-content">
                  <div class="sc-label">{{ chk.label }}</div>
                  <div class="sc-detail">{{ chk.detail }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- ==================== RIGHT SIDEBAR (WORDPRESS META BOXES) ==================== -->
        <aside class="wp-side-col">
          <!-- PUBLISH BOX -->
          <div class="cms-card side-card">
            <h4 class="side-title"><i class="ri-rocket-2-line"></i> Đăng bài</h4>
            <div class="field-group">
              <label>Trạng thái hiển thị</label>
              <select v-model="form.Status" class="cms-select full">
                <option value="published">Đã xuất bản (Công khai)</option>
                <option value="draft">Bản nháp (Chưa hiện)</option>
                <option value="hidden">Đang ẩn (Tạm gỡ)</option>
              </select>
            </div>
            <div class="field-group">
              <label>Tác giả hiển thị (E-E-A-T)</label>
              <input v-model="form.Author" type="text" class="cms-input" placeholder="VD: Bếp trưởng SA KITCHEN" />
            </div>
            <div class="field-group">
              <label>Chức danh / Chuyên môn tác giả</label>
              <input v-model="form.Author_Role" type="text" class="cms-input" placeholder="VD: Bếp trưởng &amp; Kiểm duyệt ẩm thực" />
            </div>
            <div class="field-group">
              <label>Tiểu sử ngắn tác giả (Author Bio)</label>
              <textarea
                v-model="form.Author_Bio"
                rows="2"
                class="cms-textarea"
                placeholder="VD: Hơn 8 năm kinh nghiệm bếp Việt tại Manila, trực tiếp kiểm duyệt công thức &amp; chất lượng món ăn SA KITCHEN."
              ></textarea>
            </div>
            <div class="side-pin-row" @click="form.Pinned = !form.Pinned">
              <div class="spr-left">
                <i class="ri-pushpin-2-fill"></i>
                <div>
                  <strong>Ghim lên đầu trang Blog</strong>
                  <span>Hiển thị nổi bật trên cùng</span>
                </div>
              </div>
              <label class="toggle-switch" @click.stop>
                <input v-model="form.Pinned" type="checkbox" />
                <span class="ts-slider"></span>
              </label>
            </div>
            <div v-if="form.Published_at || form.Updated_at" class="side-meta-dates">
              <div v-if="form.Published_at">
                <span>Xuất bản:</span> <strong>{{ formatDate(form.Published_at) }}</strong>
              </div>
              <div v-if="form.Updated_at">
                <span>Cập nhật:</span> <strong>{{ formatDate(form.Updated_at) }}</strong>
              </div>
            </div>
            <div class="side-publish-btns">
              <button
                type="button"
                class="cms-btn primary full"
                :disabled="saving"
                @click="savePost(form.Status)"
              >
                <i :class="saving ? 'ri-loader-4-line spin' : 'ri-save-3-line'"></i>
                <span>{{ form.ID ? 'Lưu thay đổi' : 'Lưu bài viết' }}</span>
              </button>
            </div>
          </div>

          <!-- CATEGORIES BOX -->
          <div class="cms-card side-card">
            <h4 class="side-title"><i class="ri-folder-3-line"></i> Chuyên mục</h4>
            <div class="cat-radio-list">
              <label class="cat-radio-item">
                <input
                  type="radio"
                  name="post-category"
                  :checked="!form.Category_ID"
                  @change="onSelectCategory('')"
                />
                <span>Chưa phân loại</span>
              </label>
              <label
                v-for="cat in categories"
                :key="cat.ID"
                class="cat-radio-item"
              >
                <input
                  type="radio"
                  name="post-category"
                  :checked="form.Category_ID === cat.ID"
                  @change="onSelectCategory(cat.ID)"
                />
                <span>{{ cat.Name }}</span>
                <small>/{{ cat.Slug }}</small>
              </label>
            </div>

            <div class="quick-cat-box">
              <input
                v-model="quickCatName"
                type="text"
                class="cms-input"
                placeholder="+ Thêm chuyên mục mới..."
                @keyup.enter="handleQuickAddCategory"
              />
              <button
                type="button"
                class="cms-btn ghost small"
                :disabled="quickCatSaving || !quickCatName.trim()"
                @click="handleQuickAddCategory"
              >
                {{ quickCatSaving ? '...' : 'Thêm' }}
              </button>
            </div>
          </div>

          <!-- FEATURED IMAGE BOX -->
          <div class="cms-card side-card">
            <h4 class="side-title"><i class="ri-image-2-line"></i> Ảnh đại diện (1200×630)</h4>
            <input
              ref="featuredInputRef"
              type="file"
              accept="image/*"
              class="hidden-file"
              @change="onSelectFeaturedFile"
            />
            <div v-if="form.Featured_Image" class="featured-preview-box">
              <img :src="form.Featured_Image" :alt="form.Featured_Alt || form.Title" />
              <div class="fp-actions">
                <button
                  type="button"
                  class="cms-btn ghost small"
                  :disabled="featuredUploading"
                  @click="triggerFeaturedPick"
                >
                  Đổi ảnh
                </button>
                <button
                  type="button"
                  class="cms-btn danger-ghost small"
                  @click="form.Featured_Image = ''"
                >
                  Gỡ ảnh
                </button>
              </div>
            </div>
            <button
              v-else
              type="button"
              class="featured-upload-drop"
              :disabled="featuredUploading"
              @click="triggerFeaturedPick"
            >
              <i :class="featuredUploading ? 'ri-loader-4-line spin' : 'ri-upload-cloud-2-line'"></i>
              <span>{{ featuredUploading ? 'Đang tải ảnh lên Cloudinary...' : 'Chọn ảnh đại diện bài viết' }}</span>
              <small>Khuyên dùng tỷ lệ ngang 16:9 (1200×630px)</small>
            </button>

            <div class="field-group" style="margin-top: 10px;">
              <label>Thẻ Alt ảnh đại diện (SEO)</label>
              <input
                v-model="form.Featured_Alt"
                type="text"
                class="cms-input"
                placeholder="Mô tả nội dung ảnh đại diện..."
              />
            </div>
          </div>

          <!-- TAGS BOX -->
          <div class="cms-card side-card">
            <h4 class="side-title"><i class="ri-price-tag-3-line"></i> Thẻ (Tags)</h4>
            <div class="quick-cat-box">
              <input
                v-model="tagInput"
                type="text"
                class="cms-input"
                placeholder="Nhập tag rồi Enter hoặc dấu phẩy..."
                @keydown.enter.prevent="addTagFromInput"
                @keyup="onTagKeyup"
              />
              <button type="button" class="cms-btn ghost small" @click="addTagFromInput">Thêm</button>
            </div>
            <div v-if="tagChips.length" class="tag-chips-wrap">
              <span v-for="t in tagChips" :key="t" class="tag-chip">
                #{{ t }}
                <button type="button" @click="removeTag(t)" aria-label="Remove tag">
                  <i class="ri-close-line"></i>
                </button>
              </span>
            </div>
          </div>

          <!-- EXCERPT BOX -->
          <div class="cms-card side-card">
            <h4 class="side-title"><i class="ri-text"></i> Tóm tắt ngắn (Excerpt)</h4>
            <textarea
              v-model="form.Excerpt"
              rows="3"
              class="cms-textarea"
              placeholder="Đoạn sapo ngắn hiển thị trên thẻ bài viết ở trang /blog (để trống sẽ tự trích từ nội dung)..."
            ></textarea>
          </div>
        </aside>
      </div>
    </template>
  </div>
  </div>
</template>

<style scoped>
.blog-cms-shell {
  min-height: 100%;
  background: #f1f5f9;
  color: #0f172a;
}

.blog-cms-page {
  padding: 20px 24px 56px;
  max-width: 1440px;
  margin: 0 auto;
  color: #0f172a;
}

.unsaved-dot-badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 999px;
  background: #fef3c7;
  border: 1px solid #fde68a;
  color: #b45309;
  font-size: 12px;
  font-weight: 700;
}

.hidden-file {
  display: none;
}

/* TOAST */
.cms-toast {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 9999;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 11px 16px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 600;
  color: #ffffff;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.22);
}
.cms-toast.is-success {
  background: #059669;
}
.cms-toast.is-error {
  background: #dc2626;
}
.toast-pop-enter-active,
.toast-pop-leave-active {
  transition: all 0.22s ease;
}
.toast-pop-enter-from,
.toast-pop-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* HEADER */
.cms-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 18px;
}
.cms-header h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 8px;
  color: #0f172a;
}
.cms-header h1 i {
  color: #059669;
}
.cms-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #64748b;
}
.cms-header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* BUTTONS */
.cms-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 15px;
  border-radius: 9px;
  font-size: 13.5px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.15s ease;
}
.cms-btn.primary {
  background: #059669;
  color: #ffffff;
}
.cms-btn.primary:hover:not(:disabled) {
  background: #047857;
}
.cms-btn.ghost {
  background: #ffffff;
  border-color: #cbd5e1;
  color: #334155;
}
.cms-btn.ghost:hover:not(:disabled) {
  background: #f8fafc;
  border-color: #94a3b8;
}
.cms-btn.danger-ghost {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}
.cms-btn.small {
  padding: 7px 11px;
  font-size: 12.5px;
}
.cms-btn.full {
  width: 100%;
}
.cms-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* TABS */
.cms-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}
.cms-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 15px;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #475569;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}
.cms-tab.active {
  background: #059669;
  border-color: #059669;
  color: #ffffff;
}
.tab-count {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.08);
  font-size: 12px;
}
.cms-tab.active .tab-count {
  background: rgba(255, 255, 255, 0.22);
}

/* CARD */
.cms-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 18px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
}

/* LIST TOOLBAR */
.list-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}
.status-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sp-btn {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  color: #475569;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.sp-btn.active {
  background: #0f172a;
  border-color: #0f172a;
  color: #ffffff;
}
.list-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.search-box {
  position: relative;
  display: flex;
  align-items: center;
}
.search-box i {
  position: absolute;
  left: 10px;
  color: #94a3b8;
}
.search-box input {
  padding: 8px 12px 8px 32px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13.5px;
  min-width: 220px;
}

/* TABLE */
.posts-table-wrap {
  overflow-x: auto;
}
.posts-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}
.posts-table th {
  text-align: left;
  padding: 10px 12px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  color: #475569;
  font-weight: 700;
  font-size: 12.5px;
  white-space: nowrap;
}
.posts-table td {
  padding: 12px;
  border-bottom: 1px solid #f1f5f9;
  vertical-align: middle;
}
.th-actions {
  text-align: right !important;
}
.th-pos {
  width: 118px;
}
.pos-cell {
  white-space: nowrap;
}
.posts-table tr.is-pinned-row {
  background: #fffbeb;
}
.posts-table tr.is-dragging-row {
  opacity: 0.45;
}
.posts-table tr.is-drag-over-row td {
  box-shadow: inset 0 2px 0 #059669;
}
.blog-pos-box {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 6px 3px 4px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}
.blog-drag-ico {
  font-size: 14px;
  color: #94a3b8;
  cursor: grab;
}
.blog-pos-select {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  border-radius: 6px;
  padding: 2px 5px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  outline: none;
}
.blog-pos-select:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.blog-move-btns {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.blog-move-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s ease;
}
.blog-move-btn:hover:not(:disabled) {
  background: #059669;
  border-color: #059669;
  color: #ffffff;
}
.blog-move-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.pin-mini-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 999px;
  background: #fef3c7;
  border: 1px solid #fcd34d;
  color: #b45309;
  font-weight: 800;
  font-size: 11px;
}
.act-btn.pin-btn.active {
  background: #fef3c7;
  border-color: #f59e0b;
  color: #d97706;
}
.act-btn.pin-btn:hover:not(:disabled) {
  border-color: #f59e0b;
  color: #d97706;
}
.side-pin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  cursor: pointer;
}
.spr-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.spr-left > i {
  font-size: 17px;
  color: #f59e0b;
}
.spr-left div {
  display: flex;
  flex-direction: column;
}
.spr-left strong {
  font-size: 13px;
  color: #0f172a;
}
.spr-left span {
  font-size: 11.5px;
  color: #64748b;
}

.post-cell {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 260px;
}
.post-thumb {
  width: 68px;
  height: 44px;
  border-radius: 8px;
  overflow: hidden;
  flex-shrink: 0;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
}
.post-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.post-thumb-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-size: 18px;
}
.post-title-link {
  border: none;
  background: none;
  padding: 0;
  text-align: left;
  font-size: 14px;
  font-weight: 700;
  color: #0f172a;
  cursor: pointer;
}
.post-title-link:hover {
  color: #059669;
  text-decoration: underline;
}
.post-meta-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  font-size: 12px;
}
.post-slug {
  color: #64748b;
  font-family: ui-monospace, monospace;
}
.toc-mini-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 5px;
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
  font-size: 11px;
}
.kw-mini-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 5px;
  background: #f1f5f9;
  color: #475569;
  font-size: 11px;
}

.cat-badge {
  display: inline-block;
  padding: 3px 9px;
  border-radius: 999px;
  background: #ecfdf5;
  color: #047857;
  font-size: 12px;
  font-weight: 700;
}
.muted-text {
  color: #94a3b8;
  font-size: 12.5px;
}

.status-badge {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.status-badge.is-pub {
  background: #dcfce7;
  color: #15803d;
}
.status-badge.is-draft {
  background: #fef3c7;
  color: #b45309;
}
.status-badge.is-hidden {
  background: #f1f5f9;
  color: #64748b;
}

.seo-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
  white-space: nowrap;
}
.seo-pill.big {
  padding: 6px 12px;
  font-size: 13px;
}
.seo-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.seo-pill.is-good {
  background: #dcfce7;
  color: #15803d;
}
.seo-pill.is-good .seo-dot {
  background: #16a34a;
}
.seo-pill.is-warn {
  background: #fef3c7;
  color: #b45309;
}
.seo-pill.is-warn .seo-dot {
  background: #d97706;
}
.seo-pill.is-bad {
  background: #fee2e2;
  color: #b91c1c;
}
.seo-pill.is-bad .seo-dot {
  background: #dc2626;
}

.date-cell {
  color: #64748b;
  font-size: 12.5px;
  white-space: nowrap;
}

.row-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 5px;
}
.act-btn {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #334155;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  cursor: pointer;
}
.act-btn:hover {
  background: #f1f5f9;
  color: #059669;
}
.act-btn.danger:hover {
  background: #fef2f2;
  border-color: #fecaca;
  color: #dc2626;
}

.cms-empty {
  text-align: center;
  padding: 46px 16px;
  color: #64748b;
}
.cms-empty.compact {
  padding: 24px 12px;
}
.cms-empty i {
  font-size: 36px;
  color: #94a3b8;
}
.cms-empty h3 {
  margin: 10px 0 6px;
  color: #0f172a;
}

/* CATEGORY MANAGER */
.cat-manager-grid {
  display: grid;
  grid-template-columns: 380px 1fr;
  gap: 18px;
  align-items: start;
}
.cat-form-card h3,
.cat-list-card h3 {
  margin: 0 0 8px;
  font-size: 16px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 7px;
}
.field-hint {
  margin: 0 0 14px;
  font-size: 12.5px;
  color: #64748b;
}
.field-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 12px;
}
.field-group label {
  font-size: 12.5px;
  font-weight: 700;
  color: #334155;
}
.req {
  color: #dc2626;
}
.cms-input,
.cms-textarea,
.cms-select {
  padding: 9px 11px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13.5px;
  background: #ffffff;
  color: #0f172a;
  box-sizing: border-box;
}
.cms-select.full {
  width: 100%;
}
.cms-input:focus,
.cms-textarea:focus,
.cms-select:focus {
  outline: none;
  border-color: #059669;
  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.13);
}
.slug-input-wrap {
  display: flex;
  align-items: center;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
  background: #f8fafc;
}
.slug-prefix {
  padding: 0 8px;
  font-size: 12px;
  color: #64748b;
  font-family: ui-monospace, monospace;
  white-space: nowrap;
}
.slug-input-wrap .cms-input {
  border: none;
  border-radius: 0;
  width: 100%;
}
.cat-form-actions {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}
.cat-name-strong {
  font-weight: 700;
  color: #0f172a;
}
.cat-desc-sub {
  font-size: 12px;
  color: #64748b;
  margin-top: 2px;
}
.slug-code {
  padding: 2px 7px;
  border-radius: 6px;
  background: #f1f5f9;
  font-size: 12px;
  color: #334155;
}
.count-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
  font-weight: 700;
}

/* =========================================================
   WORDPRESS 2-COLUMN EDITOR
   ========================================================= */
.editor-topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  margin-bottom: 16px;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(8px);
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
}
.etb-left,
.etb-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.wp-editor-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 330px;
  gap: 18px;
  align-items: start;
}
.wp-main-col,
.wp-side-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  max-width: 100%;
}

/* TITLE & PERMALINK */
.wp-title-input {
  width: 100%;
  border: none;
  outline: none;
  font-size: 22px;
  font-weight: 800;
  color: #0f172a;
  padding: 4px 0 10px;
  border-bottom: 1px solid #e2e8f0;
  box-sizing: border-box;
}
.permalink-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  font-size: 12.5px;
  color: #475569;
}
.pm-label {
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.pm-base {
  color: #64748b;
  font-family: ui-monospace, monospace;
}
.pm-slug-input {
  flex: 1;
  min-width: 180px;
  padding: 5px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-family: ui-monospace, monospace;
  font-size: 12.5px;
  color: #047857;
  font-weight: 600;
}
.pm-auto-btn {
  padding: 5px 9px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.pm-auto-btn.active {
  background: #ecfdf5;
  border-color: #a7f3d0;
  color: #047857;
}

.editor-card {
  padding: 0;
  overflow: visible;
}
.editor-stats-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding: 9px 16px;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
  border-radius: 0 0 14px 14px;
  font-size: 12.5px;
  color: #475569;
}
.editor-stats-bar span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/* BOX HEADERS (TOC + SEO) */
.box-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid #e2e8f0;
}
.box-head-title {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.box-head-title > i {
  font-size: 22px;
  color: #059669;
  margin-top: 2px;
}
.box-head-title h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}
.box-head-title p {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #64748b;
}

/* TOGGLE SWITCH */
.toggle-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}
.toggle-switch input {
  display: none;
}
.ts-slider {
  width: 42px;
  height: 24px;
  background: #cbd5e1;
  border-radius: 999px;
  position: relative;
  transition: background 0.18s;
}
.ts-slider::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 0.18s;
}
.toggle-switch input:checked + .ts-slider {
  background: #059669;
}
.toggle-switch input:checked + .ts-slider::after {
  transform: translateX(18px);
}
.ts-text {
  font-size: 12.5px;
  font-weight: 700;
  color: #334155;
}

/* TOC SETTINGS + PREVIEW */
.toc-controls-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.toc-inline-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px !important;
  font-weight: 600 !important;
  color: #475569 !important;
  cursor: pointer;
  user-select: none;
}
.toc-inline-check input {
  accent-color: #059669;
  cursor: pointer;
}
.toc-suggest-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 6px;
}
.toc-suggest-lbl {
  font-size: 11.5px;
  font-weight: 700;
  color: #64748b;
}
.toc-suggest-chip {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.14s ease;
}
.toc-suggest-chip:hover {
  border-color: #059669;
  background: #ecfdf5;
  color: #047857;
}
.toc-suggest-chip.active {
  background: #059669;
  border-color: #059669;
  color: #ffffff;
}
.toc-live-preview {
  margin-top: 8px;
  border: 1px solid #d1fae5;
  border-left: 4px solid #059669;
  background: #f0fdf4;
  border-radius: 10px;
  padding: 12px 14px;
}
.tlp-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  font-weight: 800;
  color: #065f46;
  margin-bottom: 8px;
}
.tlp-header-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tlp-header-left i {
  font-size: 17px;
  color: #059669;
}
.tlp-count-badge {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(5, 150, 105, 0.14);
  color: #047857;
}
.tlp-reset-all-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid #a7f3d0;
  background: #ffffff;
  color: #047857;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.tlp-reset-all-btn:hover {
  background: #ecfdf5;
}
.tlp-tip {
  margin: 0 0 10px;
  font-size: 12px;
  color: #475569;
  line-height: 1.45;
}
.tlp-empty {
  font-size: 13px;
  color: #475569;
  line-height: 1.5;
}
.tlp-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tlp-list li {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: #0f172a;
}
.tlp-list li.lvl-2 {
  font-weight: 700;
}
.tlp-list li.lvl-3 {
  padding-left: 18px;
}
.tlp-list li.lvl-4 {
  padding-left: 36px;
  font-size: 12.5px;
  color: #475569;
}
.tlp-list li.is-hidden-item {
  opacity: 0.58;
}
.tlp-num {
  color: #059669;
  font-weight: 800;
  min-width: 26px;
  flex-shrink: 0;
}
.tlp-num.is-hidden-tag {
  font-size: 11px;
  color: #64748b;
  background: #e2e8f0;
  padding: 2px 5px;
  border-radius: 5px;
  text-align: center;
}
.tlp-rename-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}
.tlp-rename-input {
  flex: 1;
  min-width: 0;
  padding: 6px 9px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.85);
  color: #0f172a;
  font-size: 13px;
  font-weight: inherit;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}
.tlp-rename-input::placeholder {
  color: #334155;
  opacity: 0.92;
}
.tlp-rename-input:focus {
  outline: none;
  background: #ffffff;
  border-color: #059669;
  box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.14);
}
.tlp-rename-input:disabled {
  background: #f1f5f9;
  text-decoration: line-through;
  color: #64748b;
  cursor: not-allowed;
}
.tlp-list li.is-renamed-item .tlp-rename-input {
  background: #ffffff;
  border-color: #34d399;
  color: #065f46;
}
.tlp-mini-btn,
.tlp-eye-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #475569;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
}
.tlp-mini-btn:hover,
.tlp-eye-btn:hover {
  border-color: #059669;
  color: #059669;
  background: #ecfdf5;
}
.tlp-mini-btn.is-reset {
  border-color: #a7f3d0;
  color: #047857;
}
.tlp-eye-btn.is-off {
  background: #f1f5f9;
  color: #94a3b8;
}
.tlp-anchor {
  font-size: 11px;
  color: #64748b;
  background: rgba(255, 255, 255, 0.75);
  padding: 2px 6px;
  border-radius: 4px;
  max-width: 165px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}

/* SEO SCORE & SERP */
.seo-score-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 2px;
  padding: 6px 14px;
  border-radius: 12px;
  font-weight: 800;
}
.seo-score-badge strong {
  font-size: 20px;
}
.seo-score-badge span {
  font-size: 12px;
  opacity: 0.8;
}
.seo-score-badge.is-good {
  background: #dcfce7;
  color: #15803d;
}
.seo-score-badge.is-warn {
  background: #fef3c7;
  color: #b45309;
}
.seo-score-badge.is-bad {
  background: #fee2e2;
  color: #b91c1c;
}

.serp-preview-wrap {
  margin: 12px 0 16px;
  padding: 14px;
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}
.serp-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.serp-bar-label {
  font-size: 12.5px;
  font-weight: 700;
  color: #475569;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.serp-toggle {
  display: inline-flex;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
}
.serp-toggle button {
  padding: 4px 10px;
  border: none;
  background: #ffffff;
  font-size: 12px;
  font-weight: 600;
  color: #475569;
  cursor: pointer;
}
.serp-toggle button.active {
  background: #0f172a;
  color: #ffffff;
}
.serp-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px 16px;
  font-family: Arial, sans-serif;
}
.serp-card.is-mobile {
  max-width: 380px;
}
.serp-site-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}
.serp-fav {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.serp-fav img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.serp-site-name {
  font-size: 13px;
  color: #202124;
  font-weight: 600;
}
.serp-url {
  font-size: 12px;
  color: #4d5156;
  word-break: break-all;
}
.serp-title {
  font-size: 19px;
  line-height: 1.3;
  color: #1a0dab;
  margin-bottom: 4px;
  font-weight: 400;
}
.serp-card.is-mobile .serp-title {
  font-size: 17px;
}
.serp-desc {
  font-size: 13.5px;
  line-height: 1.5;
  color: #4d5156;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.label-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.mini-link-btn {
  border: none;
  background: none;
  color: #059669;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
}
.mini-link-btn:hover {
  text-decoration: underline;
}
.char-counter {
  font-size: 12px;
  font-weight: 700;
}
.char-counter.is-good {
  color: #16a34a;
}
.char-counter.is-warn {
  color: #d97706;
}
.char-counter.is-bad {
  color: #dc2626;
}
.meter-track {
  height: 5px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
  margin-top: 3px;
}
.meter-fill {
  height: 100%;
  transition: width 0.18s ease;
}
.meter-fill.is-good {
  background: #16a34a;
}
.meter-fill.is-warn {
  background: #f59e0b;
}
.meter-fill.is-bad {
  background: #ef4444;
}

/* Advanced SEO collapsible */
.eeat-faq-block {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px dashed #cbd5e1;
  background: #f8fafc;
}
.eeat-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: #64748b;
}
.faq-editor-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 8px;
}
.faq-editor-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
}
.faq-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: #334155;
}
.faq-del-btn {
  border: none;
  background: transparent;
  color: #dc2626;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.adv-seo-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: none;
  padding: 6px 0;
  font-size: 13px;
  font-weight: 700;
  color: #475569;
  cursor: pointer;
}
.adv-seo-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  padding: 12px;
  background: #f8fafc;
  border-radius: 10px;
  margin-bottom: 14px;
}

/* SEO CHECKLIST */
.seo-checklist {
  margin-top: 14px;
  border-top: 1px solid #e2e8f0;
  padding-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sc-title {
  font-size: 13.5px;
  font-weight: 800;
  color: #0f172a;
  margin-bottom: 4px;
}
.sc-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #f8fafc;
}
.sc-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-top: 5px;
  flex-shrink: 0;
}
.sc-item.is-good .sc-dot {
  background: #16a34a;
}
.sc-item.is-warn .sc-dot {
  background: #f59e0b;
}
.sc-item.is-bad .sc-dot {
  background: #ef4444;
}
.sc-label {
  font-size: 13px;
  font-weight: 700;
  color: #0f172a;
}
.sc-detail {
  font-size: 12px;
  color: #64748b;
  margin-top: 2px;
}

/* RIGHT SIDEBAR */
.side-card {
  padding: 15px 16px;
}
.side-title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 800;
  color: #0f172a;
  display: flex;
  align-items: center;
  gap: 6px;
  padding-bottom: 8px;
  border-bottom: 1px solid #f1f5f9;
}
.side-title i {
  color: #059669;
}
.side-meta-dates {
  font-size: 12px;
  color: #64748b;
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
  padding: 8px 10px;
  background: #f8fafc;
  border-radius: 8px;
}
.cat-radio-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 190px;
  overflow-y: auto;
  margin-bottom: 10px;
}
.cat-radio-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #1e293b;
  cursor: pointer;
}
.cat-radio-item small {
  margin-left: auto;
  color: #94a3b8;
  font-family: ui-monospace, monospace;
  font-size: 11px;
}
.quick-cat-box {
  display: flex;
  gap: 6px;
}
.quick-cat-box .cms-input {
  flex: 1;
  min-width: 0;
}

.featured-upload-drop {
  width: 100%;
  padding: 22px 12px;
  border: 1.5px dashed #10b981;
  border-radius: 10px;
  background: #ecfdf5;
  color: #047857;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  font-weight: 700;
  font-size: 13px;
}
.featured-upload-drop i {
  font-size: 24px;
}
.featured-upload-drop small {
  font-weight: 500;
  color: #64748b;
}
.featured-preview-box img {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 9px;
  border: 1px solid #e2e8f0;
  display: block;
}
.fp-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.tag-chips-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #334155;
  font-size: 12px;
  font-weight: 600;
}
.tag-chip button {
  border: none;
  background: none;
  padding: 0;
  color: #64748b;
  cursor: pointer;
  display: inline-flex;
}

.spin {
  animation: spinAnim 0.8s linear infinite;
}
@keyframes spinAnim {
  to {
    transform: rotate(360deg);
  }
}

/* SIDEBAR CONFIG TAB & PICKER */
.sidebar-cfg-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 18px;
  align-items: start;
}
.sb-cfg-sections {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sb-cfg-block {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #f8fafc;
  padding: 14px 16px;
}
.sb-cfg-block-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.sb-cfg-block-title {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.sb-cfg-step {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: #059669;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}
.sb-cfg-block-title h4 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 800;
  color: #0f172a;
}
.sb-cfg-block-title p {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: #64748b;
}
.sb-cfg-block-body {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed #cbd5e1;
}
.sb-cfg-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #e2e8f0;
}
.sb-global-summary {
  font-size: 12px;
  line-height: 1.45;
  color: #475569;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 8px 10px;
}
.sb-picker-box {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px;
}
.sb-picker-box.compact {
  padding: 10px;
}
.sb-picker-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
  font-size: 12.5px;
}
.sb-picker-hint {
  font-size: 11.5px;
  color: #64748b;
}
.sb-picked-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}
.sb-picked-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border-radius: 8px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  font-size: 12.5px;
}
.sb-picked-num {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #059669;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.sb-picked-info {
  flex: 1;
  min-width: 0;
}
.sb-picked-title {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  color: #0f172a;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sb-status-warn {
  font-size: 11px;
  color: #b45309;
  font-weight: 700;
}
.sb-picked-actions {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.tlp-mini-btn.is-danger:hover {
  border-color: #fecaca;
  background: #fef2f2;
  color: #dc2626;
}
.sb-picked-empty {
  margin: 0 0 8px;
  font-size: 12px;
  color: #64748b;
}
.sb-candidate-search {
  display: flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 6px 9px;
  background: #f8fafc;
  margin-bottom: 8px;
}
.sb-candidate-search i {
  color: #64748b;
  font-size: 14px;
}
.sb-candidate-search input {
  border: none;
  outline: none;
  background: transparent;
  width: 100%;
  font-size: 12.5px;
  color: #0f172a;
}
.sb-candidate-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 210px;
  overflow-y: auto;
  padding-right: 4px;
}
@supports not selector(::-webkit-scrollbar) {
  .sb-candidate-list {
    scrollbar-width: thin;
    scrollbar-color: rgba(100, 116, 139, 0.35) transparent;
  }
}
.sb-candidate-list::-webkit-scrollbar {
  width: 4px;
}
.sb-candidate-list::-webkit-scrollbar-track {
  background: transparent;
}
.sb-candidate-list::-webkit-scrollbar-thumb {
  background: rgba(100, 116, 139, 0.3);
  border-radius: 999px;
}
.sb-candidate-list::-webkit-scrollbar-button {
  display: none;
}
.sb-candidate-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  text-align: left;
  padding: 6px 8px;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  background: #ffffff;
  color: #334155;
  font-size: 12.5px;
  cursor: pointer;
}
.sb-candidate-btn:hover {
  border-color: #34d399;
  background: #ecfdf5;
  color: #065f46;
}
.sb-candidate-btn > i {
  color: #059669;
  font-size: 15px;
  flex-shrink: 0;
}
.sb-cand-title {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* LIVE SIDEBAR PREVIEW COLUMN */
.sb-preview-shell {
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sb-preview-caption {
  font-size: 12.5px;
  font-weight: 800;
  color: #475569;
  display: flex;
  align-items: center;
  gap: 5px;
}
.sb-preview-off {
  padding: 18px;
  border-radius: 12px;
  border: 1px dashed #cbd5e1;
  background: #ffffff;
  font-size: 13px;
  color: #64748b;
  text-align: center;
}
.sb-pv-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 14px 16px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
}
.sb-pv-card.is-sticky-tag {
  border-left: 3px solid #059669;
}
.sb-pv-heading {
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #0f172a;
  padding-bottom: 8px;
  margin-bottom: 10px;
  position: relative;
}
.sb-pv-heading::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 30px;
  height: 2.5px;
  border-radius: 999px;
  background: #059669;
}
.sb-pv-featured-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sb-pv-featured-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: #047857;
  line-height: 1.4;
}
.sb-pv-idx {
  font-size: 11px;
  font-weight: 800;
  color: #059669;
  background: #ecfdf5;
  padding: 1px 6px;
  border-radius: 5px;
  flex-shrink: 0;
}
.sb-pv-empty,
.sb-pv-note {
  margin: 6px 0 0;
  font-size: 11.5px;
  color: #64748b;
}
.sb-pv-menu-rows {
  display: flex;
  flex-direction: column;
  margin-bottom: 10px;
}
.sb-pv-menu-rows span {
  padding: 6px 0;
  border-bottom: 1px solid #f1f5f9;
  font-size: 12.5px;
  color: #334155;
  font-weight: 600;
}
.sb-pv-cta {
  text-align: center;
  padding: 9px 12px;
  border-radius: 999px;
  background: #059669;
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 800;
}
.sb-pv-cta-sub {
  margin-top: 6px;
  text-align: center;
  font-size: 11.5px;
  color: #64748b;
}
.sb-pv-cats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sb-pv-cats span {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 9px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #334155;
}
.sb-pv-toc-lines {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  color: #64748b;
}
.sb-pv-toc-lines span.active {
  color: #059669;
  font-weight: 700;
  padding-left: 8px;
  border-left: 2px solid #059669;
}
.sb-pv-toc-lines span.lvl-3 {
  padding-left: 12px;
  font-size: 11.5px;
}
.sb-pv-toc-lines span.lvl-4 {
  padding-left: 20px;
  font-size: 11px;
}
.sb-pv-menu-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 0;
  border-bottom: 1px solid #f1f5f9;
  font-size: 12px;
  color: #334155;
  font-weight: 600;
}
.sb-pv-menu-row:last-child {
  border-bottom: none;
}
.sb-pv-menu-row em {
  font-style: normal;
  font-size: 11px;
  color: #64748b;
  font-weight: 600;
}
.sb-pv-cats span.active {
  background: #dcfce7;
  color: #047857;
  font-weight: 700;
}
.sb-pv-mtoc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.sb-pv-heading.is-inline {
  margin-bottom: 0;
  padding-bottom: 0;
  border-bottom: none;
}
.sb-pv-pct {
  font-size: 10.5px;
  font-weight: 800;
  color: #047857;
  background: #ecfdf5;
  padding: 1px 7px;
  border-radius: 999px;
}
.sb-pv-progress {
  height: 3px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
  margin-bottom: 8px;
}
.sb-pv-progress i {
  display: block;
  height: 100%;
  background: #059669;
}

/* PER-POST 4-BLOCK SIDEBAR CARD + LIVE PREVIEW */
.sb-post-box-card {
  container-type: inline-size;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.sb-post-box-head {
  flex-wrap: wrap;
  gap: 12px;
}
.sb-post-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.sb-ov-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  color: #475569;
}
.sb-ov-badge.is-custom {
  background: #ecfdf5;
  border-color: #6ee7b7;
  color: #047857;
}
.sb-post-master-ctrl {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.sb-post-master-ctrl .cms-select {
  min-width: 215px;
  font-size: 13px;
}
.sb-post-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  min-width: 0;
}
.sb-opt-thumb {
  width: 48px;
  height: 34px;
  border-radius: 6px;
  overflow: hidden;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: #64748b;
  font-size: 15px;
}
.sb-opt-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.sb-opt-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.sb-opt-meta small {
  font-size: 11px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-pv-thumb {
  width: 44px;
  height: 32px;
  border-radius: 6px;
  overflow: hidden;
  background: #ecfdf5;
  border: 1px solid #d1fae5;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.sb-pv-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.sb-pv-feat-title {
  flex: 1;
  min-width: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sb-pv-menu-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}
.sb-pv-menu-left span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-pv-mini-thumb {
  width: 28px;
  height: 22px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid #e2e8f0;
}
.sb-pv-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  align-items: start;
  min-width: 0;
}
.sb-post-rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.sb-post-notice {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  font-size: 13px;
  color: #0f172a;
}
.sb-post-notice.is-warn {
  background: #fffbeb;
  border-color: #fcd34d;
  color: #92400e;
}
.sb-post-notice span {
  font-size: 12px;
  color: #64748b;
}
.sb-block-row {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 11px 13px;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  transition: border-color 0.16s ease, opacity 0.16s ease;
}
.sb-block-row.is-custom {
  border-color: #10b981;
  box-shadow: 0 1px 4px rgba(16, 185, 129, 0.08);
}
.sb-block-row.is-hidden {
  background: #f8fafc;
  opacity: 0.82;
}
.sb-block-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.sb-block-row-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.sb-block-row-meta strong {
  font-size: 13.5px;
  color: #0f172a;
}
.sb-block-row-meta span {
  font-size: 12px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sb-seg-ctrl {
  display: inline-flex;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
  background: #f8fafc;
  flex-shrink: 0;
}
.sb-seg-ctrl button {
  border: none;
  background: transparent;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 700;
  color: #475569;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.sb-seg-ctrl button + button {
  border-left: 1px solid #e2e8f0;
}
.sb-seg-ctrl button:hover {
  color: #0f172a;
}
.sb-seg-ctrl button.active {
  background: #059669;
  color: #ffffff;
}
.sb-seg-ctrl button.active.is-hide {
  background: #dc2626;
  color: #ffffff;
}
.sb-block-row-body {
  margin-top: 11px;
  padding-top: 11px;
  border-top: 1px dashed #cbd5e1;
}
.sb-picked-sub {
  font-style: normal;
  font-size: 11px;
  color: #64748b;
  font-weight: 500;
}
/* Interactive Blog Categories checklist editor */
.sb-cat-editor-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 10px 12px;
}
.sb-cat-editor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #334155;
}
.sb-cat-editor-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sb-cat-editor-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  transition: opacity 0.15s ease, border-color 0.15s ease;
}
.sb-cat-editor-row.is-off {
  opacity: 0.56;
  background: transparent;
  border-style: dashed;
}
.sb-cat-name-input {
  flex: 1;
  min-width: 0;
  padding: 5px 9px;
  font-size: 12.5px;
  font-weight: 600;
  color: #0f172a;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
}
.sb-cat-name-input:focus {
  outline: none;
  border-color: #10b981;
  background: #ffffff;
}
.sb-cat-name-input:disabled {
  background: transparent;
  border-color: transparent;
  cursor: not-allowed;
}
.sb-cat-count-chip {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #64748b;
  flex-shrink: 0;
}
.sb-post-preview {
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
.sb-preview-shell.is-post-pv {
  position: static;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.sb-pv-card {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}
.sb-pv-card.is-sticky-cta-pv {
  background: linear-gradient(155deg, #ecfdf5 0%, #ffffff 100%);
  border-color: #a7f3d0;
}
.sb-pv-scta-title {
  font-size: 13px;
  font-weight: 800;
  color: #064e3b;
  margin-bottom: 4px;
}
.sb-pv-scta-desc {
  font-size: 11.5px;
  line-height: 1.4;
  color: #475569;
  margin-bottom: 9px;
}
.sb-pv-cta-sec {
  margin-top: 6px;
  text-align: center;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid #6ee7b7;
  background: #ffffff;
  color: #047857;
  font-size: 11.5px;
  font-weight: 700;
}
.sb-pv-toc-lines span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@container (min-width: 900px) {
  .sb-post-split {
    grid-template-columns: minmax(0, 1fr) 275px;
  }
  .sb-preview-shell.is-post-pv {
    position: sticky;
    top: 16px;
  }
  .sb-pv-cards-grid {
    grid-template-columns: 1fr;
  }
}
.sb-preview-caption-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.sb-preview-caption-row .sb-preview-caption {
  margin-bottom: 0;
}
.sb-pv-live-pill {
  font-size: 10.5px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  background: #dcfce7;
  color: #047857;
}
.sb-pv-live-pill.is-off {
  background: #fee2e2;
  color: #b91c1c;
}

/* RESPONSIVE */
@media (max-width: 1080px) {
  .wp-editor-grid {
    grid-template-columns: 1fr;
  }
  .cat-manager-grid {
    grid-template-columns: 1fr;
  }
  .sidebar-cfg-grid,
  .sb-post-split {
    grid-template-columns: 1fr;
  }
  .sb-preview-shell.is-post-pv {
    position: static;
  }
  .toc-controls-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 768px) {
  .blog-cms-page {
    padding: 14px 12px calc(96px + env(safe-area-inset-bottom));
  }
}
@media (max-width: 640px) {
  .adv-seo-grid {
    grid-template-columns: 1fr;
  }
  .wp-title-input {
    font-size: 18px;
  }
  .tlp-anchor {
    display: none;
  }
}
</style>
