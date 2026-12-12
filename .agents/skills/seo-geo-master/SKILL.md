---
name: seo-geo-master
description: >-
  All-in-one SEO, E-E-A-T, AEO (Answer Engine Optimization / AI Overview), GEO
  (Generative Engine Optimization), and SEO Blog System Architecture kit distilled
  from the 10-session SEO curriculum plus real-world Edge SSR & AI Search engineering.
  Use this skill whenever the user asks to:
  (1) add an SEO/GEO/AEO blog system to an existing frontend landing page (Vue, React,
  Next, Astro, Vite, Cloudflare Worker, Vercel, Static SSG), including SSR/pre-render,
  Auto-TOC, 3-node JSON-LD Schema, Speakable, dynamic Sitemap XML, robots.txt, and
  /llms.txt + /llms-full.txt;
  (2) research keywords, build Pillar-Cluster content plans, or write 100/100 SEO,
  E-E-A-T & AEO articles; or (3) audit live production Technical SEO, GEO, AEO
  (Canonical, Soft 404, HTMLRewriter JSON-LD escaping, FAQ-SSR parity, LCP/Splash,
  GA4/GSC, Screaming Frog), Off-page backlinks, Entity NAP, and SEO roadmaps.
---

# SEO, GEO & AEO Master Skill (All-in-One Drop-in Kit)

Bộ quy trình + bản thiết kế kỹ thuật trọn gói giúp AI triển khai và kiểm định thực chiến cho bất kỳ website nào (kể cả website mới chỉ có **Frontend Landing Page**):
- **Chế độ A — Dựng hệ thống Blog chuẩn SEO, GEO & AEO** (giao diện, kiến trúc lưu trữ, Auto-TOC, Schema JSON-LD + Speakable, SSR/Pre-render, Sitemap Index, `robots.txt`, `/llms.txt` & `/llms-full.txt`).
- **Chế độ B — Nghiên cứu từ khóa, Lập Plan Content, Viết bài chuẩn SEO/E-E-A-T/AEO & Kiểm duyệt 100/100 điểm**.
- **Chế độ C — Audit thực chiến Live Production (Technical SEO, GEO, AEO, Core Web Vitals), Off-page Backlink, Entity NAP & Lộ trình KPI**.

---

## Bản đồ Tài liệu Tham chiếu (Progressive Disclosure)

Chỉ đọc đúng file cần cho bước đang làm:

| Mục tiêu | File cần đọc |
|---|---|
| Dựng phân hệ Blog cho Landing Page (chọn kiến trúc SSG vs SPA+CMS, giao diện 3 trang, CTA) | [references/blog-system-blueprint.md](./references/blog-system-blueprint.md) |
| Viết code lõi `slugify`, `sanitizeHtml`, Auto-TOC, JSON-LD, Sitemap XML, `/llms.txt`, Edge SSR | [references/ssr-geo-starter.md](./references/ssr-geo-starter.md) |
| Cấu trúc JSON chuẩn 29 trường cho 1 bài Blog & Chuyên mục | [resources/blog-post-template.json](./resources/blog-post-template.json) |
| Nghiên cứu từ khóa, AIDA, 4 Search Intents, Pillar–Cluster, URL Evergreen, Title ≤ 60 | [references/keyword-and-content-plan.md](./references/keyword-and-content-plan.md) |
| Chuẩn viết bài On-page, E-E-A-T, Google AI Overview & GEO | [references/onpage-eeat-geo.md](./references/onpage-eeat-geo.md) |
| Technical SEO, GA4/GSC, Silo 4 tầng, 8 Anchor Text, Canonical, Schema, Screaming Frog | [references/technical-links-schema.md](./references/technical-links-schema.md) |
| Off-page Backlink, chống phạt Penguin, Entity NAP, PBN & Kế hoạch SEO 6 bảng | [references/offpage-entity-roadmap.md](./references/offpage-entity-roadmap.md) |
| Chấm điểm tự động 12 tiêu chí (100/100) cho bài viết JSON / Firebase | [scripts/audit-seo-post.mjs](./scripts/audit-seo-post.mjs) |
| Audit tự động toàn bộ Live Production (SEO + GEO + AEO) từ 1 URL | [scripts/audit-live-site.mjs](./scripts/audit-live-site.mjs) |

---

## CHẾ ĐỘ A: Khởi động 5 phút — Thêm hệ thống Blog SEO & GEO cho Landing Page mới

Khi người dùng mang skill này sang một dự án **mới chỉ có Frontend Landing Page**, thực hiện đúng 5 bước sau:

### Bước A1: Khảo sát nhanh dự án (2 phút)
Đọc `package.json`, router, file deploy (`wrangler.toml`, `vercel.json`, `netlify.toml`, `vite.config.*`) và nội dung Landing Page để xác định:
- **Stack hiện tại:** Vue / React / Astro / Next.js / HTML thuần.
- **Nền tảng deploy:** Cloudflare Workers/Pages, Vercel, Netlify, GitHub Pages hay VPS.
- **Thông tin Entity cốt lõi:** Tên thương hiệu (`{{BRAND}}`), domain (`{{DOMAIN}}`), ngành nghề/dịch vụ, khu vực hoạt động, kênh liên hệ chính thức (NAP).

### Bước A2: Chốt kiến trúc Blog với người dùng (trước khi code)
Đề xuất 1 trong 2 kiến trúc trong [references/blog-system-blueprint.md](./references/blog-system-blueprint.md):
- **Hướng 1 — Static / Pre-render (Khuyên dùng cho Landing Page gọn nhẹ):** Bài viết lưu bằng JSON/Markdown trong repo + script build sinh sẵn HTML tĩnh (`SSG/Pre-render`), `sitemap.xml`, `post-sitemap.xml`, `/llms.txt`. Không cần DB/server, tải tức thì, Google & AI đọc 100% HTML thật.
- **Hướng 2 — Dynamic CMS + Edge SSR (Khi khách muốn tự đăng/sửa bài realtime trên web):** Frontend SPA + Database (Firebase / Supabase) + Admin `/admin/bai-viet` + **Edge SSR Worker** (`HTMLRewriter` bơm `<title>`, `<meta>`, `canonical`, `JSON-LD` và HTML thật vào `<div id="app">`).

### Bước A3: Triển khai 3 trang Blog cốt lõi + kết nối Landing Page
Dựng đủ 3 route chuẩn Silo theo [references/blog-system-blueprint.md](./references/blog-system-blueprint.md):
1. `/blog` — Danh sách bài viết, bộ lọc chuyên mục, tìm kiếm, `CollectionPage` Schema.
2. `/blog/danh-muc/:categorySlug` — Trang Silo chuyên mục, mô tả chuyên mục SEO, `BreadcrumbList`.
3. `/blog/:slug` — Chi tiết bài viết bố cục **2 cột trên PC** (Trái: Breadcrumb → `<h1>` → Meta tác giả/ngày cập nhật/phút đọc → Cover 16:9 `fetchpriority="high"` → **Auto-TOC tùy biến được tiêu đề, nhãn đếm & từng dòng** → Nội dung đã sanitize + bảng cuộn ngang responsive → **CTA chuyển đổi** → **FAQ Accordion** → **Nguồn tham khảo** → **Author E-E-A-T Box** → **Bài liên quan cùng Silo**; Phải: **Sticky Right Sidebar** gồm *Bài viết nổi bật* tự động bài ghim/tự chọn + đổi header chung & riêng từng bài, *Danh mục Dịch vụ/Sản phẩm Money Pages + CTA*, *Chuyên mục SILO*, và *Sticky Mini TOC ScrollSpy* thanh cuộn mảnh).
- Gắn link `/blog` ở Header và dùng chung 1 **`SiteFooter`** đầy đủ Entity NAP & Silo links trên **mọi trang công khai** (Trang chủ, Blog, Bảng tin, Giới thiệu, Liên hệ — không để trang con bị cụt footer), đảm bảo mọi bài viết cách trang chủ **≤ 3 lần click**.

### Bước A4: Lắp hạ tầng kỹ thuật SEO + GEO + AEO bắt buộc
Dùng các mẫu trong [references/ssr-geo-starter.md](./references/ssr-geo-starter.md) để đảm bảo:
1. **HTML thật cho Bot & AI** (không để crawler nhận `<div id="app"></div>` rỗng hoặc giấu nội dung trong `<noscript>`). Mọi `FAQPage` trong JSON-LD (kể cả `/gioi-thieu`, `/lien-he`) phải hiển thị thật trong SSR HTML.
2. **JSON-LD chuẩn không bị escape lỗi:** Khi bơm JSON-LD bằng Cloudflare `HTMLRewriter`, **bắt buộc** dùng `{ html: true }` kèm `.replace(/</g, '\\u003c')` để không làm hỏng `&` thành `&amp;` trong URL/thuộc tính. Gắn 3-node JSON-LD cho bài blog (`BlogPosting` + `SpeakableSpecification` + `BreadcrumbList` + `FAQPage`) và `Organization`/`LocalBusiness`/`Restaurant` (kèm `OrderAction` nếu bán hàng/đặt món) cho Landing Page.
3. **Sitemap Index / `post-sitemap.xml`** tự cập nhật `lastmod` + `<image:image>` + `hreflang` (nếu đa ngôn ngữ), khuyến nghị gắn thêm `/sitemap.xsl` để hiển thị dạng bảng sạch trên trình duyệt.
4. **`robots.txt`** mở cho bot tìm kiếm & AI Search (`OAI-SearchBot`, `ChatGPT-User`, `GPTBot`, `PerplexityBot`, `Perplexity-User`, `ClaudeBot`, `Claude-SearchBot`, `Google-Extended`, `Applebot-Extended`, `Meta-ExternalAgent`, `Amazonbot`) và **lặp lại đủ rule `Disallow` vùng quản trị & tham số query** (`/*?order=*`, `/blog?q=*`, `/blog?cat=*`) trong TỪNG block AI bot.
5. **`/llms.txt` & `/llms-full.txt` động** kèm `<link rel="alternate" type="text/plain" href="https://{{DOMAIN}}/llms.txt" title="LLMs.txt" />` trong `<head>`. Trên Cloudflare Workers Assets, bắt buộc thêm `"/llms.txt"`, `"/llms-full.txt"`, `"/admin*"`, `"/login"` vào `run_worker_first` và dùng `"not_found_handling": "none"` để chống SPA fallback nuốt mất `/llms-full.txt` và chống Soft 404.
6. **Chống Soft 404, Chặn Probe Rác & Bảo vệ LCP:** Chặn sớm scanner probes (`.env`, `.php`, `.git`, `wp-admin`, `*.bak`) trả `404 text/plain` trước khi gọi DB; URL lạ trả đúng `HTTP 404` + `X-Robots-Tag: noindex, nofollow`; trang `/admin`, `/login` trả `noindex, nofollow`; màn hình Splash/Loader tự bỏ qua với Googlebot/Lighthouse/AI crawler.

### Bước A5: Kiểm chứng kỹ thuật (Code + Live Production)
Chạy `type-check` / `build` sạch, sau đó chạy công cụ kiểm chứng live tự động:
```bash
node .agents/skills/seo-geo-master/scripts/audit-live-site.mjs https://{{DOMAIN}}
```
Công cụ sẽ tự kiểm tra `http://`/`www.` 301 redirect, `HEAD` security headers, chặn index staging (`workers.dev`/`pages.dev`), `robots.txt` AI bots, `/llms.txt` & `/llms-full.txt` (`text/markdown`), Sitemap Index, Soft 404 (cả top-level, blog slug, blog category), `/admin` & `/login` (`noindex`), độ dài Title/Description Money Pages, JSON-LD sạch (0 `&amp;`), `og:site_name`, Favicon và `FAQPage` khớp SSR HTML.

---

## CHẾ ĐỘ B: Quy trình 6 bước Nghiên cứu Từ khóa, Viết bài & Kiểm duyệt 100/100

### Bước B1: Chống ăn thịt từ khóa (Anti-Cannibalization)
- Kiểm tra toàn bộ URL/bài đã có trên website trước khi chọn từ khóa chính.
- Mỗi URL giữ **1 `Focus_Keyword` duy nhất** + **4–6 từ khóa phụ / Semantic / Long-tail** cùng Search Intent. Đọc [references/keyword-and-content-plan.md](./references/keyword-and-content-plan.md).

### Bước B2: Chốt khung Metadata chuẩn trước khi viết
- **`SEO_Title`:** **30–60 ký tự**, chứa chính xác `Focus_Keyword`.
- **`SEO_Description`:** **110–160 ký tự**, chứa `Focus_Keyword`, có lợi ích/CTA tăng CTR.
- **`Slug` (Evergreen):** Viết thường không dấu nối bằng `-`, chứa slug của `Focus_Keyword`, **tuyệt đối KHÔNG gắn năm** (`-2025`, `-2026`).
- **`Canonical_URL`:** Trỏ đúng URL sạch chính thức (`https://{{DOMAIN}}/blog/{{Slug}}`).

### Bước B3: Viết nội dung chuẩn On-page + E-E-A-T + AI Overview
Tuân thủ [references/onpage-eeat-geo.md](./references/onpage-eeat-geo.md):
- **Độ dài:** Tối thiểu **≥ 800 từ** (khuyến nghị Cluster **1.200–1.800 từ**, Pillar **1.800–2.500+ từ**).
- **80–100 từ đầu:** Đưa câu trả lời trực diện (tối ưu AI Overview/ChatGPT) kèm `<strong>Focus_Keyword</strong>`.
- **Heading:** Không đặt `<h1>` trong `Content_HTML` (template trang tự render `Title` làm `<h1>`); dùng 4–6 thẻ `<h2>` (ít nhất 1 `<h2>` chứa `Focus_Keyword`) và `<h3>` phân cấp sạch.
- **Độ dễ đọc:** Mọi đoạn `<p>` ngắn **3–4 dòng (≤ 85–100 từ, tuyệt đối không > 110 từ)**; có tối thiểu 1 bảng `<table>`, danh sách checklist `<ul>`/`<ol>`, hộp lưu ý `<blockquote>`.
- **Mật độ từ khóa:** Giữ tự nhiên **0.8% – 2.2%** (không > 3.0%).
- **Đủ 3/3 tín hiệu E-E-A-T:** `Author` + `Author_Role` + `Author_Bio` · `References` + Outbound Links nguồn chính thống (`target="_blank" rel="noopener noreferrer"`) · `FAQ_Items` (4–6 câu hỏi thật).
- **Hình ảnh:** Ảnh tối ưu dung lượng (WebP/JPEG nhẹ), **100% có `alt` mô tả tự nhiên**.

### Bước B4: Đi Internal Link chuẩn SILO
- Chèn **3–6 Internal Links** có ngữ cảnh nối **Pillar ↔ Cluster ↔ Trang dịch vụ/Landing Page**, đa dạng hóa **8 loại Anchor Text** trong [references/technical-links-schema.md](./references/technical-links-schema.md), đảm bảo 0 link 404.

### Bước B5: Chấm điểm tự động đạt 100/100 trước khi xuất bản
```bash
node .agents/skills/seo-geo-master/scripts/audit-seo-post.mjs <duong-dan-file.json>
```
*(Nếu cài global, gọi trực tiếp đường dẫn `~/.gemini/config/skills/seo-geo-master/scripts/audit-seo-post.mjs`.)*

**Quy tắc dừng:** Không xuất bản khi điểm `< 100/100`, còn đoạn `> 110 từ`, còn `<h1>` trong thân bài, thiếu `alt`, viết FAQ trong thân bài mà quên đổ `FAQ_Items` (hoặc lặp FAQ 2 lần), thiếu 3/3 tín hiệu E-E-A-T (`Author_Role/Bio`, `References`, `FAQ_Items`), hoặc có link nội bộ sai route.

### Bước B6: Hậu kiểm sau đăng
Xác nhận bài mới đã hiện trên `/blog`, `/post-sitemap.xml`, `/llms.txt`, `/llms-full.txt` và ưu tiên **Request Indexing** trong Google Search Console cho các bài Pillar chính.

---

## CHẾ ĐỘ C: Audit Thực chiến Live Production (SEO + GEO + AEO)

Khi người dùng hỏi *"web tao chuẩn SEO / GEO / AEO chưa?"*, **KHÔNG chỉ đọc code tĩnh** — phải kiểm tra **cả source code lẫn response thực tế trên domain live** theo 4 lớp:
1. **Lớp Crawl & Index (Technical SEO):** Test `http://`, `www.`, `HEAD`, `/robots.txt`, Sitemap Index + số URL/hreflang/ảnh, `/admin` & `/login` (`noindex`), và 1 URL lạ (`/test-404`) để phát hiện **Soft 404**.
2. **Lớp GEO (AI Retrieval):** Test `GET /llms.txt` và `GET /llms-full.txt` với nhiều `Accept` header (`*/*`, `text/markdown`, `text/html`) — xác nhận trả `200 text/markdown` bản động (không rơi về file tĩnh cũ hay SPA HTML!), xác nhận block `robots.txt` của từng AI bot có đủ rule chặn query, và kiểm tra SSR HTML trong `<div id="app">`.
3. **Lớp AEO & Schema:** Parse `<script type="application/ld+json">` trên từng loại trang (Home, Category, Product, Blog, About, Contact) — bắt lỗi escape `&amp;`, lỗi mâu thuẫn `SearchAction` với `robots.txt`, kiểm tra **SSR-Schema Parity** (mọi `FAQPage` phải hiện chữ thật trong SSR HTML), và kiểm tra `SpeakableSpecification` + `OrderAction`.
4. **Lớp Nội dung, E-E-A-T & CWV:** Quét toàn bộ bài blog trên DB bằng `audit-seo-post.mjs` (bắt bài đời đầu thiếu `FAQ_Items`/`References`/`Author_Bio`), kiểm độ dài Title ≤ 60 & Desc 110–160 cho **cả Money Pages**, phát hiện mâu thuẫn số liệu Entity giữa các trang (VD: `260+` vs `320+`), phát hiện `sameAs` lẫn link bên thứ 3/demo (Entity Pollution), phát hiện Favicon/ảnh sản phẩm hotlink host miễn phí/search engine, phát hiện lỗi chính tả trong Title live, fake social proof, và Splash/Loader/CSS `@import` chặn LCP.

Chạy nhanh 2 lệnh audit tự động trước khi báo cáo cho người dùng:
```bash
node .agents/skills/seo-geo-master/scripts/audit-live-site.mjs https://{{DOMAIN}}
node .agents/skills/seo-geo-master/scripts/audit-seo-post.mjs <duong-dan-hoac-url-blog_posts.json>
```

Chi tiết checklist thực chiến xem tại [references/technical-links-schema.md](./references/technical-links-schema.md) và [references/onpage-eeat-geo.md](./references/onpage-eeat-geo.md).

---

## Nguyên tắc White Hat bắt buộc
- Không bịa số liệu Search Volume nếu không có dữ liệu trực tiếp từ Keyword Planner / Ahrefs / SEMrush; ưu tiên xác thực bằng Google Suggest, SERP thực tế và GSC.
- Với chủ đề **YMYL** (pháp lý, y tế, tài chính, cảnh báo lừa đảo, lao động): luôn trích dẫn nguồn cơ quan chính thống, văn phong khách quan, không khẳng định sai quy định.
- Tránh tuyệt đối kỹ thuật Black Hat (copy/xào bài, spam link, Traffic User ảo, PBN lộ footprint).
