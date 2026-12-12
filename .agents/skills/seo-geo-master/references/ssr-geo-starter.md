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

// Tự bọc <table> trong container cuộn ngang để không vỡ layout Mobile-First
export function wrapResponsiveTables(html = '') {
  return String(html || '').replace(
    /<table\b([\s\S]*?)<\/table>/gi,
    (tableHtml) => `<div class="blog-table-scroll">${tableHtml}</div>`,
  )
}
```

### Helper Client-Side Head SEO cho SPA (`headSeo.ts` — gọi khi chuyển trang)
Mỗi trang Vue/React nên dùng chung 1 hàm `applyPageSeo({ title, description, canonical, robots, ogType, ogImage, jsonLd })` cập nhật đồng bộ `<title>`, `<meta name="description">`, `og:*`, `twitter:*`, `<link rel="canonical">` và `<script id="app-seo-jsonld" type="application/ld+json">` thay vì lặp `document.querySelector` rời rạc trong từng component.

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
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['.art-h1', '.art-prose > p:first-of-type'],
    },
    author: {
      '@type': 'Person',
      name: post.Author || siteConfig.brandName,
      url: `${origin}/gioi-thieu`,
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

> [!WARNING]
> **Bẫy `robots.txt` cực hay gặp:** Theo chuẩn RFC 9309, khi một bot khớp block riêng (VD `User-agent: OAI-SearchBot`), bot đó sẽ **BỎ QUA hoàn toàn** block `User-agent: *`! Vì vậy **BẮT BUỘC lặp lại đầy đủ** các dòng `Disallow` vùng admin và tham số query (`/*?order=*`, `/blog?q=*`, `/blog?cat=*`...) trong **từng block AI Bot** thay vì chỉ viết ở `User-agent: *`.

```txt
User-agent: OAI-SearchBot
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: ChatGPT-User
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: GPTBot
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: PerplexityBot
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: Perplexity-User
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: ClaudeBot
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: Claude-SearchBot
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: anthropic-ai
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: Google-Extended
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: Applebot-Extended
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: Meta-ExternalAgent
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: Amazonbot
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /login
Disallow: /api/
Disallow: /*?order=*
Disallow: /*&order=*
Disallow: /blog?q=*
Disallow: /blog?cat=*

Sitemap: https://{{DOMAIN}}/sitemap_index.xml
```

---

## 4. Mẫu Sitemap Index & Post Sitemap XML

- **`/sitemap.xml` và `/sitemap_index.xml`** trả về `<sitemapindex>` liệt kê:
  - `https://{{DOMAIN}}/page-sitemap.xml` (Landing Page, `/gioi-thieu`, `/lien-he`, `/blog`)
  - `https://{{DOMAIN}}/category-sitemap.xml` (`/blog/danh-muc/:slug`)
  - `https://{{DOMAIN}}/post-sitemap.xml` (`/blog/:slug`, kèm `<lastmod>` và `<image:image>`)
- Header chuẩn: `Content-Type: application/xml; charset=utf-8` và chỉ đưa các bài có `Status === "published"` và `Robots` không chứa `noindex`.
- **Sitemap XSL (`/sitemap.xsl`):** Thêm dòng `<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>` để mở sitemap trên trình duyệt hiển thị thành bảng sạch đẹp (giống Yoast/Rank Math) mà không ảnh hưởng Googlebot đọc XML.
- **Chặn sớm Scanner / Exploit Probes (`isBlockedProbePath`):** Ở đầu Worker (trước khi fetch Firebase/Supabase), chặn ngay các đường dẫn dò lỗi phổ biến (`.env`, `.php`, `.git`, `.bak`, `wp-admin`, `wp-login`, `xmlrpc`, `phpmyadmin`, `*.sql`, `*.zip`) bằng `404 text/plain` + `X-Robots-Tag: noindex, nofollow` để tiết kiệm quota DB và tránh Soft 404.

### 4.1. Dynamic `/robots.txt` & Chống rò rỉ Domain Staging (`*.workers.dev`, `*.pages.dev`, `*.vercel.app`)
- Nên sinh `/robots.txt` **động từ Worker** theo `origin` chính thức (`Sitemap: ${origin}/sitemap_index.xml`) để không bao giờ dính cứng URL staging `*.workers.dev`.
- **Bắt buộc bảo vệ Staging Host:** Khi website đã gắn Custom Domain, thêm kiểm tra ở đầu Worker: nếu `url.hostname` là `*.workers.dev`, `*.pages.dev`, hoặc `*.vercel.app` → trả HTTP Header **`X-Robots-Tag: noindex, nofollow`** (hoặc `301` redirect sang Custom Domain) để Google không bao giờ index trùng 2 bản.

---

## 5. Mẫu `/llms.txt` & Thẻ Khám phá trong `index.html`

Thêm dòng sau trong `<head>` của `index.html` (**bắt buộc dùng URL tuyệt đối `https://...`** và luôn kèm `og:site_name` + `og:image:width`/`height`):
```html
<link rel="alternate" type="text/plain" href="https://{{DOMAIN}}/llms.txt" title="LLMs.txt" />
<meta property="og:site_name" content="{{BRAND_NAME}}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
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

## 6. Mẫu Edge SSR (`HTMLRewriter` trên Cloudflare Worker) & 4 Bẫy Production Phải Tránh

Khi chạy Hướng 2 (SPA + Edge Worker), thay vì bọc nội dung trong `<noscript>`, bơm thẳng HTML ngữ nghĩa sạch vào `<div id="app">`:

```js
const ssrHtml = `<div class="seo-ssr-shell"><article><h1>${escapeHtml(post.Title)}</h1>${articleBodyHtml}</article></div>`
// QUAN TRỌNG: Escape '<' thành '\u003c' và BẮT BUỘC truyền { html: true } khi ghi vào <script type="application/ld+json">
// Nếu bỏ { html: true }, HTMLRewriter sẽ escape '&' thành '&amp;' làm hỏng URL ảnh & text trong JSON-LD!
const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c')

return new HTMLRewriter()
  .on('title', { element(el) { el.setInnerContent(post.SEO_Title || post.Title) } })
  .on('meta[name="description"]', { element(el) { el.setAttribute('content', post.SEO_Description || post.Excerpt) } })
  .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', canonicalUrl) } })
  .on('meta[property="og:type"]', {
    element(el) {
      el.setAttribute('content', 'article')
      el.after(
        `\n  <meta property="article:published_time" content="${publishedIso}" />` +
        `\n  <meta property="article:modified_time" content="${modifiedIso}" />`,
        { html: true },
      )
    },
  })
  .on('script#seo-jsonld', {
    element(el) {
      el.setInnerContent(safeJsonLd, { html: true })
    },
  })
  .on('div#app', { element(el) { el.setInnerContent(ssrHtml, { html: true }) } })
  .transform(assetResponse)
```

### 6 Bẫy kỹ thuật Cloudflare Workers Static Assets (`wrangler.jsonc`) bắt buộc tránh
1. **Bẫy `/llms.txt` đóng băng & `/llms-full.txt` trả về HTML:**
   - Nếu repo có file tĩnh `public/llms.txt` và `wrangler.jsonc` bật `"not_found_handling": "single-page-application"` nhưng **thiếu `"/llms.txt"` và `"/llms-full.txt"` trong `run_worker_first`**, Cloudflare Assets sẽ tự phục vụ `public/llms.txt` cũ và biến `/llms-full.txt` thành `index.html` (`text/html`) trước khi Worker kịp chạy!
   - **Cách làm đúng:** Đặt `"not_found_handling": "none"`, liệt kê rõ `"/llms.txt"`, `"/llms-full.txt"`, `"/robots.txt"`, `"/admin"`, `"/admin/*"`, `"/login"` trong `run_worker_first`, và trong Worker chủ động gọi `env.ASSETS.fetch(new Request(new URL('/index.html', url.origin)))` cho các route HTML hợp lệ.
2. **Bẫy Soft 404 (cả Top-level lẫn Dynamic Category / Feed ID) & `/admin` bị `index, follow`:**
   - Mọi route `/admin*`, `/login` phải được Worker gắn `<meta name="robots" content="noindex, nofollow">` **kèm** HTTP Header `X-Robots-Tag: noindex, nofollow`.
   - Mọi route động (`/blog/:slug`, `/blog/danh-muc/:cat`, `/bang-tin/:id`, `/san-pham/:slug`) khi **không khớp dữ liệu thật trong DB** phải trả **HTTP `404` + `noindex, nofollow`** — **TUYỆT ĐỐI không tạo object giả từ param URL** (VD `{ Name: catSlug }`) dẫn tới trang rỗng `200 OK`!
   - Mọi URL lạ cấp 1 (VD `/duong-dan-sai`) phải trả **HTTP `404` thật** + `noindex, nofollow` + `X-Robots-Tag: noindex, nofollow`; file tĩnh thiếu (`.json`, `.png`, `.xml`) phải trả `404 text/plain`.
3. **Bẫy `HEAD` request thiếu Security Headers:**
   - Nhiều tool kiểm tra (curl, Uptime, SEO crawler) gửi `HEAD`. Nên xử lý cả `GET` và `HEAD`, rồi ở lớp ngoài cùng strip body (`new Response(null, { status, headers })`) khi `request.method === 'HEAD'` để vẫn giữ đủ `Strict-Transport-Security`, `CSP`, `X-Robots-Tag`.
4. **Bẫy `FAQPage` lệch SSR HTML:**
   - Với mọi trang có gắn Schema `FAQPage` (kể cả `/gioi-thieu`, `/lien-he`, `/phi-dich-vu`, `/nganh-hang`, `/bao-hanh`), phần `ssrHtml` bơm vào `<div id="app">` **bắt buộc render đầy đủ danh sách câu hỏi & câu trả lời đó** để tuân thủ chính sách Structured Data của Google và phục vụ AI Crawler không chạy JS.
5. **Bẫy Staging Domain (`*.workers.dev` / `*.pages.dev`) bị index song song:**
   - Tự động gắn `X-Robots-Tag: noindex, nofollow` (hoặc `301` về Custom Domain) khi request đi vào subdomain staging trong khi site đã chạy Custom Domain.
6. **Bẫy không test được Worker ở Node local:**
   - Khi viết hàm `rewriteHtmlPage`, có thể thêm nhánh fallback `typeof HTMLRewriter === 'undefined'` (hoặc viết script test Node giả lập `HTMLRewriter`) để kiểm thử tự động toàn bộ route trước khi `wrangler deploy`.

- Khi bot Google / ChatGPT / Perplexity gọi `/blog/:slug` → nhận ngay đầy đủ thẻ `<title>`, `<meta>`, `canonical`, `article:published_time`, `JSON-LD` sạch (0 `&amp;`), và toàn bộ bài viết + TOC + FAQ + Author Bio + nguồn trích dẫn dạng HTML thật.
- Khi người dùng thật mở trình duyệt → SPA mount vào `#app` thay thế `.seo-ssr-shell` tức thì mà không bị giật giao diện.
