# Bộ Code Mẫu Lõi: Blog SEO Utils, JSON-LD, Sitemap, Robots, `/llms.txt` & Edge SSR

Tài liệu cung cấp các hàm & mẫu cấu hình **trung lập, không phụ thuộc framework** để gắn nhanh vào bất kỳ dự án Frontend Landing Page nào (Vue, React, Vite, Cloudflare Worker, Node SSG).

---

## 1. Bộ Helper Blog SEO không phụ thuộc trình duyệt (`blogSeo.js`)

Chạy được cả trên Frontend (browser) lẫn Build Script / Cloudflare Worker:

```js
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

export function sanitizeBlogHtml(html = '') {
  return String(html || '')
    .replace(/<(script|style|iframe|object|embed|form|textarea|select|button)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|input|meta|link|base)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"')
    .trim()
}

export function extractTocAndInjectHeadingIds(html = '', { maxLevel = 3 } = {}) {
  const used = new Map()
  const tocItems = []
  let c2 = 0, c3 = 0, c4 = 0

  const htmlWithIds = String(html || '').replace(
    /<h([2-4])(\b[^>]*)>([\s\S]*?)<\/h\1>/gi,
    (full, lvlStr, attrs, inner) => {
      const level = Number(lvlStr)
      const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      if (!text) return full

      const base = slugifyVi(text) || `muc-${tocItems.length + 1}`
      const n = (used.get(base) || 0) + 1
      used.set(base, n)
      const id = n === 1 ? base : `${base}-${n}`

      if (level <= maxLevel) {
        let number = ''
        if (level === 2) { c2 += 1; c3 = 0; c4 = 0; number = `${c2}` }
        else if (level === 3) { c3 += 1; c4 = 0; number = `${Math.max(1, c2)}.${c3}` }
        else { c4 += 1; number = `${Math.max(1, c2)}.${Math.max(1, c3)}.${c4}` }
        tocItems.push({ id, level, text, number })
      }

      const cleanAttrs = attrs.replace(/\s+id\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      return `<h${level}${cleanAttrs} id="${id}">${inner}</h${level}>`
    },
  )

  return { htmlWithIds, tocItems }
}
```

---

## 2. Bộ sinh Schema JSON-LD 3-Node (`BlogPosting` + `BreadcrumbList` + `FAQPage`)

Gắn trong `<head>` của mỗi trang `/blog/:slug` (và trang chủ dùng thêm `Organization` / `LocalBusiness` + `WebSite`):

```js
export function buildBlogJsonLd(post, siteConfig) {
  const origin = siteConfig.origin.replace(/\/+$/, '')
  const canonical = post.Canonical_URL || `${origin}/blog/${post.Slug}`
  const publishedIso = new Date(post.Published_at || post.Created_at || Date.now()).toISOString()
  const modifiedIso = new Date(post.Updated_at || post.Published_at || Date.now()).toISOString()

  const articleNode = {
    '@type': 'BlogPosting',
    '@id': `${canonical}#article`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    headline: post.SEO_Title || post.Title,
    description: post.SEO_Description || post.Excerpt,
    image: post.Featured_Image ? [post.Featured_Image] : [siteConfig.defaultShareImage],
    datePublished: publishedIso,
    dateModified: modifiedIso,
    inLanguage: siteConfig.lang || 'vi-VN',
    author: {
      '@type': 'Person',
      name: post.Author || siteConfig.brandName,
      ...(post.Author_Role ? { jobTitle: post.Author_Role } : {}),
      ...(post.Author_Bio ? { description: post.Author_Bio } : {}),
    },
    publisher: {
      '@type': 'Organization',
      name: siteConfig.brandName,
      url: origin,
      logo: { '@type': 'ImageObject', url: siteConfig.logoUrl },
    },
    ...(post.Focus_Keyword ? { keywords: post.Tags || post.Focus_Keyword } : {}),
  }

  const refs = String(post.References || '')
    .split(/\r?\n/)
    .map((line) => line.split('|')[1]?.trim() || (line.startsWith('http') ? line.trim() : ''))
    .filter((u) => /^https?:\/\//i.test(u))
  if (refs.length) articleNode.citation = refs

  const breadcrumbItems = [
    { '@type': 'ListItem', position: 1, name: siteConfig.brandName, item: origin },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
  ]
  if (post.Category_Slug && post.Category_Name) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: post.Category_Name,
      item: `${origin}/blog/danh-muc/${post.Category_Slug}`,
    })
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name: post.Title,
    item: canonical,
  })

  const graph = [
    articleNode,
    { '@type': 'BreadcrumbList', '@id': `${canonical}#breadcrumb`, itemListElement: breadcrumbItems },
  ]

  if (Array.isArray(post.FAQ_Items) && post.FAQ_Items.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonical}#faq`,
      mainEntity: post.FAQ_Items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    })
  }

  return { '@context': 'https://schema.org', '@graph': graph }
}
```

---

## 3. Mẫu `robots.txt` Chuẩn SEO + AI Search (GEO)

```txt
User-agent: *
Allow: /
Disallow: /admin
Disallow: /login
Disallow: /api/

# Explicit allow for AI Search & Citation Crawlers (GEO)
User-agent: OAI-SearchBot
Allow: /
User-agent: ChatGPT-User
Allow: /
User-agent: GPTBot
Allow: /
User-agent: PerplexityBot
Allow: /
User-agent: Perplexity-User
Allow: /
User-agent: ClaudeBot
Allow: /
User-agent: Claude-SearchBot
Allow: /
User-agent: Google-Extended
Allow: /
User-agent: Applebot-Extended
Allow: /

Sitemap: https://{{DOMAIN}}/sitemap_index.xml
```

---

## 4. Mẫu Sitemap Index & Post Sitemap XML

- **`/sitemap.xml` và `/sitemap_index.xml`** trả về `<sitemapindex>` liệt kê:
  - `https://{{DOMAIN}}/page-sitemap.xml` (Landing Page, `/gioi-thieu`, `/lien-he`, `/blog`)
  - `https://{{DOMAIN}}/category-sitemap.xml` (`/blog/danh-muc/:slug`)
  - `https://{{DOMAIN}}/post-sitemap.xml` (`/blog/:slug`, kèm `<lastmod>` và `<image:image>`)
- Header chuẩn: `Content-Type: application/xml; charset=utf-8` và chỉ đưa các bài có `Status === "published"` và `Robots` không chứa `noindex`.

---

## 5. Mẫu `/llms.txt` & Thẻ Khám phá trong `index.html`

Thêm dòng sau trong `<head>` của `index.html`:
```html
<link rel="alternate" type="text/plain" href="https://{{DOMAIN}}/llms.txt" title="LLMs.txt" />
```

Nội dung chuẩn của `/llms.txt` (`Content-Type: text/markdown; charset=utf-8`):
```markdown
# {{BRAND_NAME}}

> {{ONE_PARAGRAPH_ENTITY_SUMMARY_WITH_SERVICES_LOCATION_HOURS}}

## Thông tin chính thức (Official Entity Profile)
- **Thương hiệu:** {{BRAND_NAME}}
- **Website:** https://{{DOMAIN}}
- **Địa chỉ / Khu vực phục vụ:** {{SERVICE_AREA}}
- **Liên hệ chính thức:** {{OFFICIAL_CONTACTS}}

## Trang cốt lõi (Core Pages)
- [Trang chủ](https://{{DOMAIN}}/): {{HOME_SUMMARY}}
- [Blog & Cẩm nang](https://{{DOMAIN}}/blog): {{BLOG_SUMMARY}}

## Bài viết Blog đã xuất bản (Published Articles)
- [{{POST_TITLE}}](https://{{DOMAIN}}/blog/{{POST_SLUG}}): {{POST_EXCERPT}}

## Tài nguyên kỹ thuật
- [Full Knowledge Base (llms-full.txt)](https://{{DOMAIN}}/llms-full.txt)
- [Sitemap Index](https://{{DOMAIN}}/sitemap_index.xml)
```

---

## 6. Mẫu Edge SSR (`HTMLRewriter` trên Cloudflare Worker) cho SPA Landing Page

Khi chạy Hướng 2 (SPA + Edge Worker), thay vì bọc nội dung trong `<noscript>`, bơm thẳng HTML ngữ nghĩa sạch vào `<div id="app">`:

```js
const ssrHtml = `<div class="seo-ssr-shell"><article><h1>${escapeHtml(post.Title)}</h1>${articleBodyHtml}</article></div>`

return new HTMLRewriter()
  .on('title', { element(el) { el.setInnerContent(post.SEO_Title || post.Title) } })
  .on('meta[name="description"]', { element(el) { el.setAttribute('content', post.SEO_Description || post.Excerpt) } })
  .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', canonicalUrl) } })
  .on('head', {
    element(el) {
      el.append(`<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`, { html: true })
    },
  })
  .on('div#app', { element(el) { el.setInnerContent(ssrHtml, { html: true }) } })
  .transform(assetResponse)
```

- Khi bot Google / ChatGPT / Perplexity gọi `/blog/:slug` → nhận ngay đầy đủ thẻ `<title>`, `<meta>`, `canonical`, `JSON-LD`, và toàn bộ bài viết + TOC + FAQ + Author Bio + nguồn trích dẫn dạng HTML thật.
- Khi người dùng thật mở trình duyệt → SPA mount vào `#app` thay thế `.seo-ssr-shell` tức thì mà không bị giật giao diện.
