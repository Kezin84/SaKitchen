<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { getOneSheet } from '@/config/api'
import { resolveBrandAssets, buildSeoJsonLdGraph } from '@/utils/brandAssets.js'
import { normalizeThemeConfig, buildStorefrontThemeVars } from '@/utils/storefrontTheme.js'
import { DEFAULT_INDEX_ROBOTS } from '@/utils/catalogSeo.js'
import SiteFooter from '@/components/SiteFooter.vue'

const SA_THEME_MODE_KEY = 'SA_THEME_MODE'
const route = useRoute()

const brand = ref(resolveBrandAssets(null, 'SA KITCHEN'))
const shopContacts = ref([])
const openTimeText = ref('Mở cửa 24/24 tất cả các ngày trong tuần')
const themeConfig = ref(normalizeThemeConfig(null))
const themeMode = ref('light')

const isContactPage = computed(() => route.path.replace(/\/+$/, '') === '/lien-he')
const themeVars = computed(() => buildStorefrontThemeVars(themeConfig.value, themeMode.value))

const officialChannels = computed(() => {
  const defaults = [
    {
      url: 'https://t.me/sakitchen7777',
      title: 'Telegram Đặt Món Chính Chủ',
      subtitle: '@sakitchen7777',
    },
    {
      url: 'https://t.me/sakitchenmanila',
      title: 'Telegram Channel SA KITCHEN',
      subtitle: '@sakitchenmanila',
    },
    {
      url: 'https://www.facebook.com/sakitchen7777/',
      title: 'Fanpage Facebook Chính Chủ',
      subtitle: 'facebook.com/sakitchen7777',
    },
    {
      url: 'https://www.tiktok.com/@sakitchen7777',
      title: 'TikTok SA KITCHEN',
      subtitle: '@sakitchen7777',
    },
  ]
  const norm = (raw) =>
    String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/(www\.)?/, '')
      .replace(/\/+$/, '')

  const seen = new Set()
  const merged = []
  for (const c of defaults) {
    const key = norm(c.url)
    seen.add(key)
    merged.push(c)
  }
  for (const c of shopContacts.value) {
    const url = String(c?.Direct_link || '').trim()
    const key = norm(url)
    if (!url || !key || seen.has(key)) continue
    seen.add(key)
    merged.push({
      url,
      title: c.PLATFORM_name || c.Title || 'Kênh liên hệ',
      subtitle: c.Subtitle || url,
    })
  }
  return merged
})

const faqs = computed(() => {
  const name = brand.value.siteName
  if (isContactPage.value) {
    return [
      {
        q: `Làm sao đặt món nhanh nhất tại ${name}?`,
        a: `Bạn có thể đặt trực tiếp trên menu online tại sakitchen.shop (hỗ trợ 5 ngôn ngữ và đặt đơn nhóm tách bill) hoặc nhắn trực tiếp Telegram chính chủ @sakitchen7777 để được xác nhận ngay 24/24.`,
      },
      {
        q: `${name} giao đồ ăn ở những khu vực nào tại Manila?`,
        a: `${name} giao nhanh 24/24 tại Pasay, Makati, Malate, BGC, Parañaque và toàn khu vực Metro Manila. Miễn phí giao hàng (freeship) khu vực Pasay & Makati cho đơn từ 2.700P.`,
      },
      {
        q: `Làm thế nào kiểm tra kênh liên hệ & STK chính chủ của ${name}?`,
        a: `Bạn có thể kiểm tra trực tiếp danh thiếp xác minh chính chủ của ${name} trên CheckLuaDao.online và chỉ giao dịch qua các kênh niêm yết công khai tại trang Liên hệ này.`,
      },
    ]
  }
  return [
    {
      q: `${brand.value.siteName} phục vụ những món ăn và dịch vụ nào?`,
      a: `${name} phục vụ hơn 320+ món Việt chuẩn vị quê nhà: cơm văn phòng (từ 280P), bún, phở, cháo đêm, bánh cuốn, lẩu Việt, hải sản, món nhậu, đồ tần thuốc bắc và dịch vụ đi chợ hộ 24/24 (chốt đơn trước 23:00 mỗi đêm).`,
    },
    {
      q: `Website ${name} hỗ trợ những ngôn ngữ nào?`,
      a: `Thực đơn trực tuyến hỗ trợ đầy đủ 5 ngôn ngữ: Tiếng Việt (/vi), English (/en), 中文 (/zh-CN), Filipino (/fil) và 한국어 (/ko), giúp khách Việt và bạn bè quốc tế dễ dàng đặt món.`,
    },
    {
      q: `${name} có hỗ trợ đặt đơn nhóm cho văn phòng không?`,
      a: `Có. Tính năng Đặt đơn nhóm (Group Order) trên sakitchen.shop cho phép mỗi thành viên tự chọn món bằng điện thoại riêng và tự động tách bill từng người cực tiện lợi.`,
    },
  ]
})

function initThemeMode() {
  try {
    const saved = localStorage.getItem(SA_THEME_MODE_KEY)
    if (saved === 'dark' || saved === 'light') {
      themeMode.value = saved
      return
    }
  } catch {}
  themeMode.value = themeConfig.value.defaultColorScheme || 'light'
}

function toggleThemeMode() {
  themeMode.value = themeMode.value === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem(SA_THEME_MODE_KEY, themeMode.value)
  } catch {}
}

function applySeoMeta() {
  if (typeof document === 'undefined') return
  const origin = window.location.origin
  const name = brand.value.siteName
  const isContact = isContactPage.value
  const canonical = `${origin}${isContact ? '/lien-he' : '/gioi-thieu'}`
  const title = isContact
    ? `Liên Hệ ${name} Chính Chủ 24/24 Tại Manila`
    : `Giới Thiệu ${name} - Bếp Ẩm Thực Việt 24/24 Manila`
  const desc = isContact
    ? `Thông tin liên hệ chính chủ ${name} tại Manila, Pasay, Makati: đặt món 24/24, địa chỉ, Telegram @sakitchen7777, Facebook và xác minh uy tín.`
    : `Tìm hiểu về ${name} (SA Bếp) — hệ thống bếp ẩm thực Việt Nam trực tuyến 24/24 tại Metro Manila với 320+ món Việt, menu 5 ngôn ngữ & đi chợ hộ.`

  document.documentElement.lang = 'vi'
  document.title = title

  const setMeta = (selector, attr, val) => {
    const el = document.querySelector(selector)
    if (el && val) el.setAttribute(attr, val)
  }
  setMeta('meta[name="description"]', 'content', desc)
  setMeta('meta[name="robots"]', 'content', DEFAULT_INDEX_ROBOTS)
  setMeta('link[rel="canonical"]', 'href', canonical)
  setMeta('meta[property="og:type"]', 'content', 'website')
  setMeta('meta[property="og:url"]', 'content', canonical)
  setMeta('meta[property="og:title"]', 'content', title)
  setMeta('meta[property="og:description"]', 'content', desc)

  const baseGraph = buildSeoJsonLdGraph(brand.value, origin)
  const extraNodes = [
    {
      '@type': isContact ? 'ContactPage' : 'AboutPage',
      '@id': `${canonical}#webpage`,
      url: canonical,
      name: title,
      description: desc,
      inLanguage: 'vi',
      isPartOf: { '@id': `${origin}/#website` },
      about: { '@id': `${origin}/#restaurant` },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonical}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${origin}/vi` },
        {
          '@type': 'ListItem',
          position: 2,
          name: isContact ? 'Liên hệ' : 'Giới thiệu',
          item: canonical,
        },
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': `${canonical}#faq`,
      mainEntity: faqs.value.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ]

  const jsonLdEl = document.getElementById('sa-seo-jsonld')
  if (jsonLdEl) {
    jsonLdEl.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [...(baseGraph['@graph'] || []), ...extraNodes],
    })
  }
}

async function loadData() {
  try {
    const [logoRes, contactRes, timeRes, displayRes] = await Promise.all([
      getOneSheet('logo'),
      getOneSheet('shop_contact').catch(() => ({ data: [] })),
      getOneSheet('time').catch(() => ({ data: [] })),
      getOneSheet('display_config').catch(() => ({ data: [] })),
    ])
    brand.value = resolveBrandAssets(logoRes?.data?.[0] || null, 'SA KITCHEN')
    shopContacts.value = (contactRes?.data || []).filter((c) => String(c?.Direct_link || '').trim())
    const timeRow = timeRes?.data?.[0]
    if (timeRow?.Open_time || timeRow?.Time) {
      openTimeText.value = String(timeRow.Open_time || timeRow.Time).trim()
    }
    const displayRow =
      (displayRes?.data || []).find((r) => r.ID === 'DEFAULT' || r.ID === 'main') ||
      displayRes?.data?.[0] ||
      null
    themeConfig.value = normalizeThemeConfig(displayRow?.Theme_config || displayRow?.themeConfig)
    initThemeMode()
  } catch (err) {
    console.error('BrandInfoPage loadData error:', err)
  } finally {
    applySeoMeta()
  }
}

onMounted(loadData)
watch(() => route.path, applySeoMeta)
</script>

<template>
  <div
    class="entity-page"
    :class="themeMode === 'dark' ? 'theme-dark' : 'theme-light'"
    :style="themeVars"
  >
    <header class="ep-header">
      <div class="ep-header-inner">
        <RouterLink to="/vi" class="ep-brand">
          <img v-if="brand.logoUrl" :src="brand.logoUrl" :alt="brand.siteName" class="ep-logo" />
          <div>
            <strong>{{ brand.siteName }}</strong>
            <span>Ẩm thực Việt 24/24 tại Manila</span>
          </div>
        </RouterLink>

        <nav class="ep-nav" aria-label="Điều hướng chính">
          <RouterLink to="/vi" class="ep-nav-link">Thực đơn</RouterLink>
          <RouterLink to="/bang-tin" class="ep-nav-link">Bảng tin</RouterLink>
          <RouterLink to="/blog" class="ep-nav-link">Blog</RouterLink>
          <RouterLink to="/gioi-thieu" class="ep-nav-link" :class="{ active: !isContactPage }">Giới thiệu</RouterLink>
          <RouterLink to="/lien-he" class="ep-nav-link" :class="{ active: isContactPage }">Liên hệ</RouterLink>
        </nav>

        <div class="ep-actions">
          <button
            type="button"
            class="ep-icon-btn"
            :aria-label="themeMode === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'"
            @click="toggleThemeMode"
          >
            <i :class="themeMode === 'dark' ? 'ri-sun-fill' : 'ri-moon-clear-line'"></i>
          </button>
          <RouterLink to="/vi" class="ep-order-btn">
            <i class="ri-restaurant-2-line"></i>
            <span>Đặt món 24/24</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <main class="ep-main">
      <nav class="ep-breadcrumb" aria-label="Breadcrumb">
        <RouterLink to="/vi">Trang chủ</RouterLink>
        <i class="ri-arrow-right-s-line"></i>
        <span>{{ isContactPage ? 'Liên hệ' : 'Giới thiệu' }}</span>
      </nav>

      <!-- HERO -->
      <section class="ep-hero-card">
        <span class="ep-pill">
          <i :class="isContactPage ? 'ri-customer-service-2-fill' : 'ri-store-3-fill'"></i>
          <span>{{ isContactPage ? 'Kênh liên hệ chính chủ 24/24' : 'Hồ sơ thương hiệu chính thức' }}</span>
        </span>
        <h1 class="ep-h1">
          {{
            isContactPage
              ? `Liên Hệ ${brand.siteName} Chính Chủ 24/24 Tại Manila, Philippines`
              : `Giới Thiệu ${brand.siteName} — Bếp Ẩm Thực Việt 24/24 Tại Manila`
          }}
        </h1>
        <p class="ep-lead">
          {{
            isContactPage
              ? `${brand.siteName} phục vụ đặt món Việt chuẩn vị 24/24 tại Metro Manila. Vui lòng sử dụng đúng các thông tin NAP & kênh liên hệ chính thức dưới đây để đảm bảo an toàn giao dịch.`
              : `${brand.siteName} (SA Bếp) là hệ thống bếp ẩm thực Việt Nam trực tuyến mở cửa 24/24 tại Metro Manila, Philippines — mang hương vị cơm nhà, món nhậu và dịch vụ đi chợ hộ đến cộng đồng người Việt & bạn bè quốc tế.`
          }}
        </p>
      </section>

      <!-- NAP ENTITY CARD (ALWAYS VISIBLE ON BOTH ABOUT & CONTACT) -->
      <section class="ep-card" aria-label="Thông tin định danh NAP">
        <h2 class="ep-h2"><i class="ri-map-pin-user-fill"></i> Thông tin định danh chính thức (NAP)</h2>
        <div class="ep-nap-grid">
          <div class="ep-nap-item">
            <span class="nap-label">Tên thương hiệu (Name)</span>
            <strong class="nap-val">{{ brand.siteName }} (SA Bếp)</strong>
          </div>
          <div class="ep-nap-item">
            <span class="nap-label">Khu vực phục vụ (Address)</span>
            <strong class="nap-val">{{ brand.shopAddress || 'Manila · Pasay · Makati, Philippines' }}</strong>
            <a
              v-if="brand.mapUrl"
              :href="brand.mapUrl"
              target="_blank"
              rel="nofollow noopener noreferrer"
              class="nap-link"
            >
              Xem trên Google Maps →
            </a>
          </div>
          <div class="ep-nap-item">
            <span class="nap-label">Giờ hoạt động</span>
            <strong class="nap-val">{{ openTimeText }}</strong>
          </div>
          <div v-if="brand.shopPhone" class="ep-nap-item">
            <span class="nap-label">Hotline (Phone)</span>
            <a :href="`tel:${brand.shopPhone}`" class="nap-val nap-link">{{ brand.shopPhone }}</a>
          </div>
          <div v-if="brand.shopEmail" class="ep-nap-item">
            <span class="nap-label">Email chính thức</span>
            <a :href="`mailto:${brand.shopEmail}`" class="nap-val nap-link">{{ brand.shopEmail }}</a>
          </div>
          <div class="ep-nap-item">
            <span class="nap-label">Xác minh uy tín chính chủ</span>
            <a
              href="https://www.checkluadao.online/shops/-P6YqC6_2dnzVXOk1UkM"
              target="_blank"
              rel="noopener noreferrer"
              class="nap-link"
            >
              Danh thiếp xác minh trên CheckLuaDao.online →
            </a>
          </div>
        </div>
      </section>

      <!-- ABOUT CONTENT -->
      <section v-if="!isContactPage" class="ep-card">
        <h2 class="ep-h2"><i class="ri-restaurant-2-fill"></i> Dịch vụ &amp; Thực đơn 320+ món chuẩn vị Việt</h2>
        <div class="ep-features-grid">
          <div class="ep-feat">
            <h3>Cơm văn phòng &amp; Bún cháo 24/24</h3>
            <p>Phục vụ liên tục ngày đêm từ 280P: cơm sườn, cơm ba chỉ cháy cạnh, bún bò, cháo đêm, bánh cuốn nóng hổi.</p>
          </div>
          <div class="ep-feat">
            <h3>Lẩu, Hải sản &amp; Tiệc nhậu tại nhà</h3>
            <p>Đặt tiệc lẩu Việt, gà ngon, vịt, hải sản tươi sống và đồ tần thuốc bắc giao tận nơi tại Pasay, Makati, BGC, Malate.</p>
          </div>
          <div class="ep-feat">
            <h3>Menu 5 ngôn ngữ &amp; Đặt đơn nhóm</h3>
            <p>Hỗ trợ Tiếng Việt, English, 中文, Filipino và 한국어; đặt đơn nhóm tự động tách bill theo từng thành viên.</p>
          </div>
          <div class="ep-feat">
            <h3>Đi chợ hộ &amp; Tạp hóa Việt Nam</h3>
            <p>Cung cấp gia vị, thực phẩm Việt và dịch vụ đi chợ hộ giao nhanh tận phòng; freeship Pasay &amp; Makati cho đơn từ 2.700P.</p>
          </div>
        </div>

        <div class="ep-lang-strip">
          <span>Thực đơn trực tuyến 5 ngôn ngữ:</span>
          <RouterLink to="/vi">Tiếng Việt</RouterLink>
          <RouterLink to="/en">English</RouterLink>
          <RouterLink to="/zh-CN">中文</RouterLink>
          <RouterLink to="/fil">Filipino</RouterLink>
          <RouterLink to="/ko">한국어</RouterLink>
        </div>
      </section>

      <!-- OFFICIAL SOCIAL / CONTACT CHANNELS -->
      <section class="ep-card">
        <h2 class="ep-h2"><i class="ri-links-fill"></i> Hệ thống kênh chính chủ {{ brand.siteName }}</h2>
        <div class="ep-channels-grid">
          <a
            v-for="ch in officialChannels"
            :key="ch.url"
            :href="ch.url"
            target="_blank"
            rel="noopener noreferrer"
            class="ep-channel-card"
          >
            <strong>{{ ch.title }}</strong>
            <span>{{ ch.subtitle }}</span>
          </a>
        </div>
      </section>

      <!-- FAQ -->
      <section class="ep-card">
        <h2 class="ep-h2"><i class="ri-questionnaire-line"></i> Câu hỏi thường gặp</h2>
        <div class="ep-faq-list">
          <details v-for="(item, idx) in faqs" :key="idx" class="ep-faq-item" :open="idx === 0">
            <summary>{{ item.q }}</summary>
            <p>{{ item.a }}</p>
          </details>
        </div>
      </section>

      <!-- CTA -->
      <section class="ep-cta-card">
        <div>
          <h2>Sẵn sàng đặt món Việt nóng hổi 24/24?</h2>
          <p>Khám phá hơn 320+ món ngon công khai giá Peso tại Manila, Pasay &amp; Makati.</p>
        </div>
        <div class="ep-cta-btns">
          <RouterLink to="/vi" class="ep-order-btn">Xem Thực Đơn Ngay</RouterLink>
          <RouterLink :to="isContactPage ? '/gioi-thieu' : '/lien-he'" class="ep-outline-btn">
            {{ isContactPage ? 'Về SA KITCHEN' : 'Thông tin Liên hệ' }}
          </RouterLink>
        </div>
      </section>
    </main>

    <!-- SHARED 3-COLUMN SITE FOOTER -->
    <SiteFooter
      :brand="brand"
      max-width="960px"
      :current-section="isContactPage ? 'contact' : 'about'"
    />
  </div>
</template>

<style scoped>
.entity-page {
  min-height: 100vh;
  background: var(--sa-bg, #f6f8fa);
  color: var(--sa-text, #1f2937);
  display: flex;
  flex-direction: column;
}
.entity-page.theme-light {
  --sa-bg: #f6f8fa;
  --sa-surface: #ffffff;
  --sa-surface-2: #f8fafc;
  --sa-heading: #0f172a;
  --sa-text: #1f2937;
  --sa-muted: #64748b;
  --sa-border: #e2e8f0;
  --sa-accent: var(--sa-primary, #059669);
}
.entity-page.theme-dark {
  --sa-bg: #0b1120;
  --sa-surface: #111827;
  --sa-surface-2: #1e293b;
  --sa-heading: #f8fafc;
  --sa-text: #e2e8f0;
  --sa-muted: #94a3b8;
  --sa-border: #263244;
  --sa-accent: var(--sa-primary, #10b981);
}

.ep-header {
  position: sticky;
  top: 0;
  z-index: 40;
  background: var(--sa-surface);
  border-bottom: 1px solid var(--sa-border);
}
.ep-header-inner {
  max-width: 1060px;
  margin: 0 auto;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.ep-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: var(--sa-heading);
}
.ep-logo {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  object-fit: cover;
}
.ep-brand strong {
  display: block;
  font-size: 15px;
  font-weight: 800;
}
.ep-brand span {
  display: block;
  font-size: 11.5px;
  color: var(--sa-muted);
}
.ep-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ep-nav-link {
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: var(--sa-text);
  text-decoration: none;
}
.ep-nav-link.active,
.ep-nav-link:hover {
  background: rgba(5, 150, 105, 0.12);
  color: var(--sa-accent);
}
.ep-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ep-icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 1px solid var(--sa-border);
  background: var(--sa-surface-2);
  color: var(--sa-heading);
  cursor: pointer;
}
.ep-order-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--sa-accent);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}
.ep-outline-btn {
  display: inline-flex;
  align-items: center;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--sa-border);
  color: var(--sa-heading);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}

.ep-main {
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 20px 16px 32px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.ep-breadcrumb {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--sa-muted);
}
.ep-breadcrumb a {
  color: var(--sa-accent);
  text-decoration: none;
  font-weight: 600;
}

.ep-hero-card,
.ep-card,
.ep-cta-card {
  background: var(--sa-surface);
  border: 1px solid var(--sa-border);
  border-radius: 16px;
  padding: 22px;
}
.ep-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(5, 150, 105, 0.12);
  color: var(--sa-accent);
  font-size: 12px;
  font-weight: 700;
}
.ep-h1 {
  margin: 12px 0 8px;
  font-size: clamp(22px, 3.2vw, 30px);
  line-height: 1.3;
  color: var(--sa-heading);
}
.ep-lead {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: var(--sa-muted);
}
.ep-h2 {
  margin: 0 0 14px;
  font-size: 18px;
  font-weight: 800;
  color: var(--sa-heading);
  display: flex;
  align-items: center;
  gap: 8px;
}
.ep-h2 i {
  color: var(--sa-accent);
}

.ep-nap-grid,
.ep-features-grid,
.ep-channels-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.ep-nap-item,
.ep-feat,
.ep-channel-card {
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--sa-border);
  background: var(--sa-surface-2);
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-decoration: none;
  color: inherit;
}
.ep-channel-card:hover {
  border-color: var(--sa-accent);
}
.nap-label {
  font-size: 12px;
  color: var(--sa-muted);
}
.nap-val {
  font-size: 14.5px;
  color: var(--sa-heading);
}
.nap-link {
  font-size: 13px;
  font-weight: 700;
  color: var(--sa-accent);
  text-decoration: none;
}
.ep-feat h3 {
  margin: 0;
  font-size: 15px;
  color: var(--sa-heading);
}
.ep-feat p {
  margin: 4px 0 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--sa-muted);
}
.ep-channel-card strong {
  font-size: 14px;
  color: var(--sa-heading);
}
.ep-channel-card span {
  font-size: 12.5px;
  color: var(--sa-accent);
  word-break: break-all;
}

.ep-lang-strip {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--sa-border);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 13px;
  color: var(--sa-muted);
}
.ep-lang-strip a {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--sa-border);
  color: var(--sa-accent);
  font-weight: 700;
  text-decoration: none;
}

.ep-faq-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ep-faq-item {
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--sa-border);
  background: var(--sa-surface-2);
}
.ep-faq-item summary {
  cursor: pointer;
  font-weight: 700;
  font-size: 14.5px;
  color: var(--sa-heading);
}
.ep-faq-item p {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--sa-text);
}

.ep-cta-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.ep-cta-card h2 {
  margin: 0 0 4px;
  font-size: 18px;
  color: var(--sa-heading);
}
.ep-cta-card p {
  margin: 0;
  font-size: 13.5px;
  color: var(--sa-muted);
}
.ep-cta-btns {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
</style>
