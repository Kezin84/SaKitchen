<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { getOneSheet } from '@/config/api'
import { resolveBrandAssets } from '@/utils/brandAssets.js'
import { normalizeBannerLink } from '@/utils/bannerLink.js'
import { getPartnerCardStyle } from '@/utils/partnerColor.js'
import {
  isProductPubliclyVisible,
  buildCatalogCategories,
  buildCategoryPathBySlugs,
  normalizeCatalogLang,
} from '@/utils/catalogSeo.js'

const props = defineProps({
  brand: {
    type: Object,
    default: null,
  },
  maxWidth: {
    type: String,
    default: '1160px',
  },
  currentSection: {
    type: String,
    default: '', // 'blog' | 'feed' | 'about' | 'contact' | ''
  },
})

const { t, locale } = useI18n()

const currentFooterYear = new Date().getFullYear()

const localBrand = ref(resolveBrandAssets(null, 'SA KITCHEN'))
const shopTime = ref('')
const partners = ref([])
const shopContacts = ref([])
const catalogItems = ref([])
const displayConfigRow = ref(null)

const resolvedBrand = computed(() => {
  if (props.brand && (props.brand.logoUrl || props.brand.shopAddress || props.brand.siteName)) {
    return {
      ...localBrand.value,
      ...props.brand,
      logoUrl: props.brand.logoUrl || localBrand.value.logoUrl,
      shopAddress: props.brand.shopAddress || localBrand.value.shopAddress,
      mapUrl: props.brand.mapUrl || localBrand.value.mapUrl,
    }
  }
  return localBrand.value
})

const activeLang = computed(() => normalizeCatalogLang(locale.value || 'vi'))
const menuHomePath = computed(() => `/${activeLang.value}`)

const checkScamLinks = computed(() => [
  {
    key: 'verify',
    url: 'https://www.checkluadao.online/',
    title: t('contact.checkScamVerify'),
    headerLabel: t('contact.checkScamVerifyHeader'),
    icon: 'ri-shield-check-fill',
  },
  {
    key: 'shops',
    url: 'https://www.checkluadao.online/shops',
    title: t('contact.checkScamShops'),
    headerLabel: t('contact.checkScamShopsHeader'),
    icon: 'ri-store-2-fill',
  },
  {
    key: 'alerts',
    url: 'https://www.checkluadao.online/alerts',
    title: t('contact.checkScamAlerts'),
    headerLabel: t('contact.checkScamAlertsHeader'),
    icon: 'ri-alarm-warning-fill',
  },
])

const activePartnerList = computed(() =>
  (partners.value || [])
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => {
      if (!p) return false
      const v = p.Active
      if (v === false || v === 0 || v === '0' || String(v).toLowerCase() === 'false') {
        return false
      }
      return Boolean(String(p.Name || '').trim() && normalizeBannerLink(p.Direct_link))
    })
    .sort((a, b) => {
      const oa = Number.isFinite(Number(a.p.Sort_order)) ? Number(a.p.Sort_order) : 9999 + a.idx
      const ob = Number.isFinite(Number(b.p.Sort_order)) ? Number(b.p.Sort_order) : 9999 + b.idx
      if (oa !== ob) return oa - ob
      return a.idx - b.idx
    })
    .map(({ p }) => ({
      ...p,
      normalizedUrl: normalizeBannerLink(p.Direct_link),
    })),
)

const footerQuickCategories = computed(() => {
  if (!catalogItems.value.length) return []
  return buildCatalogCategories(catalogItems.value, displayConfigRow.value, activeLang.value)
    .filter((c) => !c.isSale && c.count > 0)
    .slice(0, 4)
    .map((c) => ({
      viKey: c.viKey,
      label: c.label,
      path: buildCategoryPathBySlugs(activeLang.value, c.slug, ''),
    }))
})

function isContactMessageAllowed(c) {
  if (!c) return false
  const v = c.Allow_message
  return v === true || v === 1 || v === '1' || String(v).toLowerCase() === 'true'
}

function scrollToPageTop() {
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

onMounted(async () => {
  const data = await loadSharedFooterData()
  if (!data) return
  localBrand.value = data.brand
  shopTime.value = data.shopTime
  partners.value = data.partners
  shopContacts.value = data.shopContacts
  catalogItems.value = data.catalogItems
  displayConfigRow.value = data.displayConfigRow
})
</script>

<script>
// Module-level 5-minute cache so navigating Blog <-> NewsFeed <-> About never re-fetches footer sheets
const FOOTER_CACHE_TTL_MS = 5 * 60 * 1000
let cachedFooterPayload = null
let cachedFooterAt = 0
let inflightFooterPromise = null

async function loadSharedFooterData() {
  const now = Date.now()
  if (cachedFooterPayload && now - cachedFooterAt < FOOTER_CACHE_TTL_MS) {
    return cachedFooterPayload
  }
  if (inflightFooterPromise) return inflightFooterPromise

  inflightFooterPromise = (async () => {
    try {
      const [logoRes, timeRes, partnerRes, contactRes, dishRes, displayRes] = await Promise.all([
        getOneSheet('logo').catch(() => ({ data: [] })),
        getOneSheet('time').catch(() => ({ data: [] })),
        getOneSheet('partners').catch(() => ({ data: [] })),
        getOneSheet('shop_contact').catch(() => ({ data: [] })),
        getOneSheet('hang_hoa').catch(() => ({ data: [] })),
        getOneSheet('display_config').catch(() => ({ data: [] })),
      ])

      const brand = resolveBrandAssets(logoRes?.data?.[0] || null, 'SA KITCHEN')
      const timeRow = timeRes?.data?.[0] || null
      const shopTime = String(
        timeRow?.thoi_gian_hoat_dong_shop || timeRow?.Open_time || timeRow?.Time || '',
      ).trim()
      const partners = Array.isArray(partnerRes?.data) ? partnerRes.data : []
      const shopContacts = Array.isArray(contactRes?.data) ? contactRes.data : []
      const catalogItems = (Array.isArray(dishRes?.data) ? dishRes.data : []).filter((m) =>
        isProductPubliclyVisible(m),
      )
      const displayRows = Array.isArray(displayRes?.data) ? displayRes.data : []
      const displayConfigRow =
        displayRows.find((r) => r.ID === 'main' || r.ID === 'DEFAULT') || displayRows[0] || null

      cachedFooterPayload = {
        brand,
        shopTime,
        partners,
        shopContacts,
        catalogItems,
        displayConfigRow,
      }
      cachedFooterAt = Date.now()
      return cachedFooterPayload
    } catch {
      return cachedFooterPayload
    } finally {
      inflightFooterPromise = null
    }
  })()

  return inflightFooterPromise
}
</script>

<template>
  <div class="site-footer-wrap" :style="{ maxWidth }">
    <footer class="pc-web-footer" aria-label="Site footer">
      <div class="pwf-grid">
        <!-- COL 1: BRAND, OPEN TIME, LOCATION & ECOSYSTEM -->
        <div class="pwf-col pwf-brand-col">
          <div class="pwf-brand-head">
            <img
              v-if="resolvedBrand.logoUrl"
              :src="resolvedBrand.logoUrl"
              :alt="resolvedBrand.siteName"
              loading="lazy"
              decoding="async"
              class="pwf-logo"
            />
            <div class="pwf-brand-meta">
              <strong class="pwf-brand-name">{{ resolvedBrand.siteName }}</strong>
              <div v-if="shopTime" class="pwf-open-pill">
                <span class="dot-online"></span>
                <span>{{ shopTime }}</span>
              </div>
            </div>
          </div>

          <div v-if="resolvedBrand.shopAddress" class="pwf-location-box">
            <i class="ri-map-pin-2-fill pwf-loc-ico"></i>
            <div class="pwf-loc-body">
              <span class="pwf-loc-label">{{ $t('footer.locationLabel') }}:</span>
              <span class="pwf-loc-text">{{ resolvedBrand.shopAddress }}</span>
              <a
                v-if="resolvedBrand.mapUrl"
                :href="resolvedBrand.mapUrl"
                target="_blank"
                rel="nofollow noopener noreferrer"
                class="pwf-map-link"
              >
                <span>{{ $t('footer.viewMap') }}</span>
                <i class="ri-arrow-right-up-line"></i>
              </a>
            </div>
          </div>

          <div v-if="activePartnerList.length" class="pwf-partner-box">
            <strong class="pwf-partner-heading">
              <i class="ri-links-fill"></i>
              <span>{{ $t('contact.ecosystem') }}</span>
            </strong>
            <div class="pwf-partner-list">
              <a
                v-for="(p, pIdx) in activePartnerList"
                :key="'sf-pt-' + (p.ID || pIdx)"
                :href="p.normalizedUrl"
                target="_blank"
                rel="nofollow noopener noreferrer"
                class="pwf-partner-card"
                :style="getPartnerCardStyle(p.Bg_color, pIdx)"
                :title="p.Subtitle ? `${p.Name} — ${p.Subtitle}` : p.Name"
              >
                <span class="pwf-pt-avatar">
                  <img v-if="p.URL_img" :src="p.URL_img" :alt="p.Name" loading="lazy" />
                  <i v-else class="ri-store-3-fill"></i>
                </span>
                <span class="pwf-pt-info">
                  <span class="pwf-pt-name-row">
                    <span class="pwf-pt-name">{{ p.Name }}</span>
                    <span v-if="p.Badge" class="pwf-pt-badge">{{ p.Badge }}</span>
                  </span>
                  <span v-if="p.Subtitle" class="pwf-pt-sub">{{ p.Subtitle }}</span>
                </span>
                <i class="ri-arrow-right-up-line pwf-pt-ext"></i>
              </a>
            </div>
          </div>
        </div>

        <!-- COL 2: EXPLORE QUICK LINKS & SAFETY LINKS -->
        <div class="pwf-col pwf-links-col">
          <strong class="pwf-col-title">{{ $t('footer.exploreTitle') }}</strong>
          <ul class="pwf-nav-list">
            <li>
              <RouterLink :to="menuHomePath" class="pwf-nav-link">
                <i class="ri-restaurant-2-line"></i>
                <span>{{ $t('menu.allCategories') }}</span>
              </RouterLink>
            </li>
            <li v-for="cat in footerQuickCategories" :key="'sf-cat-' + cat.viKey">
              <RouterLink :to="cat.path" class="pwf-nav-link">
                <i class="ri-arrow-right-s-line"></i>
                <span>{{ cat.label }}</span>
              </RouterLink>
            </li>
            <li>
              <RouterLink
                to="/bang-tin"
                class="pwf-nav-link"
                :class="{ 'is-highlight': currentSection === 'feed' || !currentSection }"
              >
                <i class="ri-newspaper-line"></i>
                <span>{{ $t('footer.feedLink') }}</span>
              </RouterLink>
            </li>
            <li>
              <RouterLink
                to="/blog"
                class="pwf-nav-link"
                :class="{ 'is-highlight': currentSection === 'blog' || !currentSection }"
              >
                <i class="ri-article-line"></i>
                <span>{{ $t('footer.blogLink') }}</span>
              </RouterLink>
            </li>
            <li>
              <RouterLink to="/welcome" class="pwf-nav-link">
                <i class="ri-sparkling-2-line"></i>
                <span>{{ $t('footer.welcomeLink') }}</span>
              </RouterLink>
            </li>
            <li>
              <RouterLink
                to="/gioi-thieu"
                class="pwf-nav-link"
                :class="{ 'is-highlight': currentSection === 'about' }"
              >
                <i class="ri-store-3-line"></i>
                <span>Giới thiệu {{ resolvedBrand.siteName }}</span>
              </RouterLink>
            </li>
            <li>
              <RouterLink
                to="/lien-he"
                class="pwf-nav-link"
                :class="{ 'is-highlight': currentSection === 'contact' }"
              >
                <i class="ri-customer-service-2-line"></i>
                <span>Liên hệ chính chủ</span>
              </RouterLink>
            </li>
          </ul>

          <div class="pwf-safety-block">
            <span class="pwf-safety-title">{{ $t('footer.safetyTitle') }}</span>
            <div class="pwf-safety-links">
              <a
                v-for="item in checkScamLinks"
                :key="'sf-scam-' + item.key"
                :href="item.url"
                target="_blank"
                rel="noopener noreferrer"
                class="pwf-safety-link"
              >
                <i :class="item.icon"></i>
                <span>{{ item.headerLabel || item.title }}</span>
              </a>
            </div>
          </div>
        </div>

        <!-- COL 3: OFFICIAL CONTACTS -->
        <div class="pwf-col pwf-contact-col">
          <strong class="pwf-col-title">{{ $t('contact.officialChannels') }}</strong>
          <div v-if="shopContacts.length" class="pwf-contact-list">
            <component
              :is="c.Direct_link ? 'a' : 'div'"
              v-for="(c, cIdx) in shopContacts"
              :key="'sf-ct-' + (c.ID || cIdx)"
              :href="c.Direct_link || undefined"
              :target="c.Direct_link ? '_blank' : undefined"
              :rel="c.Direct_link ? 'noopener noreferrer' : undefined"
              class="pwf-contact-item"
              :class="{ 'is-clickable': Boolean(c.Direct_link) }"
            >
              <img v-if="c.URL_img" :src="c.URL_img" alt="" loading="lazy" class="pwf-contact-avatar" />
              <div v-else class="pwf-contact-avatar is-fallback">
                <i class="ri-customer-service-2-fill"></i>
              </div>
              <div class="pwf-contact-info">
                <div class="pwf-contact-top">
                  <strong class="pwf-contact-name">{{ c.PLATFORM_name }}</strong>
                  <span v-if="isContactMessageAllowed(c)" class="pwf-msg-pill">
                    {{ $t('contact.allowMessageBadge') }}
                  </span>
                </div>
                <span v-if="c.INFO" class="pwf-contact-sub">{{ c.INFO }}</span>
              </div>
              <i v-if="c.Direct_link" class="ri-external-link-line pwf-contact-ext"></i>
            </component>
          </div>
          <p v-else class="pwf-contact-empty">
            {{ $t('footer.rights') }}
          </p>
        </div>
      </div>

      <div class="pwf-bottom">
        <div class="pwf-copyright">
          © {{ currentFooterYear }} <strong>{{ resolvedBrand.siteName }}</strong> · sakitchen.shop — {{ $t('footer.rights') }}
        </div>
        <button type="button" class="pwf-top-btn" @click="scrollToPageTop">
          <span>{{ $t('footer.backToTop') }}</span>
          <i class="ri-arrow-up-line"></i>
        </button>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.site-footer-wrap {
  width: 100%;
  margin: auto auto 0;
  padding: 0 20px 28px;
  box-sizing: border-box;
}

.pc-web-footer {
  margin: 12px 0 0;
  padding: 26px 28px 18px;
  border-radius: var(--sa-radius-panel, 16px);
  background: var(--sa-surface, #ffffff);
  border: 1px solid var(--sa-border, #e5e7eb);
  box-shadow: 0 4px 20px rgba(15, 23, 42, 0.04);
}

.pwf-grid {
  display: grid;
  grid-template-columns: 1.35fr 1fr 1.05fr;
  gap: 28px;
  align-items: start;
}

.pwf-col {
  min-width: 0;
}

.pwf-brand-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.pwf-logo {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--sa-border, #e5e7eb);
  background: #ffffff;
  flex-shrink: 0;
}

.pwf-brand-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.pwf-brand-name {
  font-size: 16.5px;
  font-weight: 800;
  color: var(--sa-heading, var(--sa-text, #0f172a));
  line-height: 1.2;
}

.pwf-open-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: fit-content;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--sa-surface-soft, var(--sa-accent-soft, rgba(5, 150, 105, 0.12)));
  color: var(--sa-accent, #059669);
  font-size: 11.5px;
  font-weight: 700;
}

.dot-online {
  display: inline-block;
  width: 7px;
  height: 7px;
  background: #10b981;
  border-radius: 50%;
  flex-shrink: 0;
}

.pwf-location-box {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 11px;
  background: var(--sa-surface-2, #f8fafc);
  border: 1px solid var(--sa-border, #e5e7eb);
  font-size: 12.5px;
  line-height: 1.45;
}

.pwf-loc-ico {
  color: var(--sa-accent, #059669);
  font-size: 16px;
  margin-top: 1px;
  flex-shrink: 0;
}

.pwf-loc-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  color: var(--sa-text, #334155);
}

.pwf-loc-label {
  font-weight: 700;
  color: var(--sa-heading, var(--sa-text, #0f172a));
}

.pwf-map-link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 4px;
  color: var(--sa-accent, #059669);
  font-weight: 700;
  text-decoration: none;
}

.pwf-map-link:hover {
  text-decoration: underline;
}

/* ECOSYSTEM / PARTNER CARDS */
.pwf-partner-box {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--sa-border, #e5e7eb);
}

.pwf-partner-heading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 9px;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--sa-heading, var(--sa-text, #0f172a));
}

.pwf-partner-heading i {
  color: var(--sa-accent, #059669);
  font-size: 14px;
}

.pwf-partner-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 8px;
}

.pwf-partner-card {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 10px;
  border-radius: 11px;
  border: 1px solid var(--pt-border, rgba(255, 255, 255, 0.24));
  color: var(--pt-fg, #ffffff);
  text-decoration: none;
  min-width: 0;
  transition: transform 0.16s ease, filter 0.16s ease;
}

.pwf-partner-card:hover {
  transform: translateY(-2px);
  filter: brightness(1.07);
}

.pwf-pt-avatar {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.96);
  color: var(--pt-ico, #059669);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pwf-pt-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pwf-pt-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.pwf-pt-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

.pwf-pt-name {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--pt-fg, #ffffff);
  white-space: normal;
  word-break: break-word;
}

.pwf-pt-badge {
  padding: 1px 5px;
  border-radius: 999px;
  background: #fde047;
  color: #78350f;
  font-size: 8.5px;
  font-weight: 900;
  flex-shrink: 0;
}

.pwf-pt-sub {
  font-size: 10.5px;
  color: var(--pt-sub, rgba(255, 255, 255, 0.86));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pwf-pt-ext {
  font-size: 14px;
  color: var(--pt-sub, rgba(255, 255, 255, 0.9));
  flex-shrink: 0;
}

/* COL 2: EXPLORE LINKS & SAFETY */
.pwf-col-title {
  display: block;
  margin-bottom: 11px;
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.45px;
  color: var(--sa-heading, var(--sa-text, #0f172a));
}

.pwf-nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pwf-nav-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 3px 0;
  color: var(--sa-text, #334155);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: color 0.15s ease, transform 0.15s ease;
}

.pwf-nav-link i {
  font-size: 15px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
  transition: color 0.15s ease;
}

.pwf-nav-link.is-highlight,
.pwf-nav-link.is-highlight i {
  color: var(--sa-accent, #059669);
  font-weight: 700;
}

.pwf-nav-link:hover {
  color: var(--sa-accent, #059669);
  transform: translateX(2px);
}

.pwf-nav-link:hover i {
  color: var(--sa-accent, #059669);
}

.pwf-safety-block {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--sa-border, #e5e7eb);
}

.pwf-safety-title {
  display: block;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
  margin-bottom: 7px;
}

.pwf-safety-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}

.pwf-safety-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
  text-decoration: none;
  transition: color 0.15s ease;
}

.pwf-safety-link i {
  font-size: 13.5px;
}

.pwf-safety-link:hover {
  color: var(--sa-accent, #059669);
  text-decoration: underline;
}

/* COL 3: CONTACTS */
.pwf-contact-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pwf-contact-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 11px;
  background: var(--sa-surface-2, #f8fafc);
  border: 1px solid var(--sa-border, #e5e7eb);
  text-decoration: none;
  color: inherit;
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.pwf-contact-item.is-clickable:hover {
  border-color: var(--sa-accent, #059669);
  transform: translateY(-1px);
}

.pwf-contact-avatar {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
}

.pwf-contact-avatar.is-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--sa-surface-soft, var(--sa-accent-soft, rgba(5, 150, 105, 0.12)));
  color: var(--sa-accent, #059669);
  font-size: 16px;
}

.pwf-contact-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.pwf-contact-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.pwf-contact-name {
  font-size: 12.8px;
  font-weight: 700;
  color: var(--sa-heading, var(--sa-text, #0f172a));
}

.pwf-msg-pill {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--sa-accent, #059669);
  color: var(--sa-on-accent, #ffffff);
  font-size: 10px;
  font-weight: 700;
}

.pwf-contact-sub {
  font-size: 11.8px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pwf-contact-ext {
  font-size: 14px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
  flex-shrink: 0;
}

.pwf-contact-empty {
  margin: 0;
  font-size: 12.5px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
}

/* BOTTOM BAR */
.pwf-bottom {
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--sa-border, #e5e7eb);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  color: var(--sa-muted, var(--sa-text-muted, #64748b));
}

.pwf-copyright strong {
  color: var(--sa-heading, var(--sa-text, #0f172a));
  font-weight: 700;
}

.pwf-top-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--sa-border, #e5e7eb);
  background: var(--sa-surface-2, #f8fafc);
  color: var(--sa-heading, var(--sa-text, #0f172a));
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease;
}

.pwf-top-btn:hover {
  border-color: var(--sa-accent, #059669);
  color: var(--sa-accent, #059669);
}

@media (max-width: 1024px) {
  .pwf-grid {
    grid-template-columns: 1fr 1fr;
    gap: 22px;
  }
  .pwf-brand-col {
    grid-column: 1 / -1;
  }
}

@media (max-width: 720px) {
  .site-footer-wrap {
    padding: 0 12px 24px;
  }
  .pc-web-footer {
    padding: 20px 16px 16px;
  }
  .pwf-grid {
    grid-template-columns: 1fr;
    gap: 20px;
  }
}
</style>
