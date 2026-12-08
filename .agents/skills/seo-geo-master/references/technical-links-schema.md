# Technical SEO, Cấu trúc Link (SILO), Canonical, Schema & Audit (Buổi 01, 02, 07, 08)

Tài liệu tham chiếu chắt lọc từ **Buổi 1, 2, 7 và 8** trong giáo trình SEO.

---

## 1. Nền tảng Google & Technical SEO Cơ bản (Buổi 01)

- **4 thành trì SEO:** Technical SEO · Onpage SEO · Offpage SEO · Entity.
- **4 bước Google vận hành:** Crawl → Index (kiểm tra nhanh bằng `site:domain/url`) → Chạy thuật toán → Xuất SERP.
- **7 thành tố Google đọc nhận diện SEO trên trang:** `Title & Meta Description`, `URL`, `Headings (H1–H3)`, `ALT hình ảnh`, `Internal & External Link`, `Favicon`, `Sitename`.
- **3 hạng mục Technical bắt buộc:**
  1. **SSL (`https://`):** Ép chuyển hướng 301 từ `http://` và `www.` về 1 domain chuẩn duy nhất.
  2. **Robots.txt (`/robots.txt`):** Chặn trang admin, trang tìm kiếm nội bộ (`/?s=*`, `/search/*`), các file hệ thống, đồng thời khai báo dòng `Sitemap: https://domain/sitemap_index.xml`.
  3. **Sitemap XML (`/sitemap.xml` / `/sitemap_index.xml`):** Tự động cập nhật `lastmod` khi thêm/sửa bài; website quy mô lớn nên tách Sitemap Index (`page`, `category`, `product`, `post`).
- **Tốc độ tải trang & Core Web Vitals (LCP / INP / CLS):**
  - Đo bằng `https://pagespeed.web.dev/`; tối ưu 3 yếu tố: Hosting/Edge, Source code (tách chunk JS/CSS nhẹ, lazy-load ảnh WebP, **tuyệt đối không dùng CSS `@import` tải font ngoài** và nạp các bộ icon CSS ngoài như FontAwesome/RemixIcon theo kiểu non-render-blocking `media="print" onload="this.media='all'"`), và Cache.
  - **Favicon & OG Image tự host:** Favicon (`48×48` + `192×192` + `apple-touch-icon 180×180`) và `og:image` mặc định (`1200×630`) phải host ngay trên domain chính hoặc CDN bền vững (Cloudinary/R2) — **tuyệt đối không hotlink host ảnh miễn phí** (`i.ibb.co`, `imgur`, `postimg`) dễ chết link gây mất Favicon trên Google SERP.
  - **Bot-Safe Splash / Loading Overlay (Bảo vệ LCP):** Nếu giao diện có màn hình Splash Intro / `#app-loader` phủ toàn màn hình cho người dùng thật, **bắt buộc tự tắt/gỡ bỏ ngay** khi phát hiện crawler/công cụ đo (`Googlebot`, `Chrome-Lighthouse`, `PageSpeed`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`, `navigator.webdriver`) để LCP đo đúng nội dung thật thay vì bị overlay che khuất.

---

## 2. Đo lường GA4, Google Search Console & SEOquake (Buổi 02)

- **Google Analytics 4 (GA4) chuẩn cho SPA (chống đếm đôi `page_view`):**
  - Gắn đúng **1 mã `gtag.js`** duy nhất trong `<head>` với `{ send_page_view: false }`, sau đó bắn `gtag('event', 'page_view', ...)` tập trung duy nhất ở `router.afterEach` (tự bỏ qua các route `meta.noindex` như `/admin`, `/login`). Nếu có dùng GTM song song thì **bắt buộc kiểm tra không tạo trùng tag GA4** trong GTM.
  - Theo dõi 9 chỉ số cốt lõi: `Sessions`, `Users`, `Bounce rate`, `Thời gian tương tác TB`, `Thời lượng phiên TB`, `Organic Search`, `Direct`, `Referral`, `Paid Search`.
- **Google Search Console (GSC):**
  - Theo dõi 4 chỉ số cốt lõi trong báo cáo Hiệu suất: **Hiển thị (Impressions)**, **Lượt nhấp (Clicks)**, **`CTR = (Clicks / Impressions) × 100%`**, và **Vị trí trung bình**.
  - Kiểm tra thường xuyên: tab **Lập chỉ mục > Trang** (phát hiện lỗi 404, bị loại trừ, trùng canonical), **Sơ đồ trang web**, và **Core Web Vitals / HTTPS**.
- **SEOquake Quick Audit URL:** Kiểm tra `PAGE INFO`, `DIAGNOSIS` (`Passed / Error / Warning`), `INTERNAL / EXTERNAL`, `DENSITY`:
  - Title `< 60 ký tự`, Meta Description `< 160 ký tự`, Friendly URL ngắn gọn, có thẻ `Canonical` hợp lệ, duy nhất **1 thẻ `<h1>`**, có `<html lang="vi">` + `charset="UTF-8"`.

---

## 3. Cấu trúc Link SILO, Anchor Text & Canonical (Buổi 07)

### A. Thẻ Canonical (`rel="canonical"`)
- Dùng để xử lý nội dung trùng lặp (bản in, tham số query `?ref=`, trang gần giống) hoặc từ khóa lên sai URL mong muốn → dồn **Link Power** về duy nhất 1 URL gốc.
- Mỗi trang chuẩn index nên có tự tham chiếu canonical (`self-referencing canonical`) tới chính URL sạch của nó.
- Theo dõi trên GSC mục `"Trang thay thế có thẻ chính tắc thích hợp"`.

### B. 3 Thuật toán Google cần lưu ý
- **Google Pirate:** Phạt web vi phạm bản quyền / sao chép nội dung.
- **Google Pigeon:** Ưu tiên kết quả **Local SEO** theo vị trí địa lý người tìm kiếm.
- **Google RankBrain:** AI đánh giá mức độ khớp **Search Intent** (yếu tố xếp hạng quan trọng hàng đầu).

### C. Cấu trúc Internal Link & Deep Silo (4 tầng)
- **2 loại Internal Link:**
  - *Structural links:* Liên kết phân cấp qua Menu, Breadcrumb, Danh mục.
  - *Contextual links:* Liên kết chèn trong đoạn văn ngữ cảnh bài viết.
- **Mô hình Deep Silo 4 tầng (Authority Website):**
  - Tầng 1: `Home Page` → Tầng 2: `Silo / Category Pages` → Tầng 3: `Pillar / Hub Pages` → Tầng 4: `Cluster Posts`.
  - Nguyên tắc gom sức mạnh chủ đề: Danh mục trỏ xuống các bài con; các bài con trong cùng 1 Silo liên kết chéo ngữ cảnh với nhau và trỏ ngược về bài Pillar / Danh mục cha.

### D. 8 Loại Anchor Text (đa dạng hóa tự nhiên)
1. **Branded Anchors** *(Tên thương hiệu — VD: Thương Hiệu A)*
2. **Brand + Keyword** *(VD: Dịch vụ tư vấn Thương Hiệu A)*
3. **Exact Match** *(Từ khóa chính xác — dùng có chừng mực, không lạm dụng)*
4. **Partial Match** *(Chứa từ khóa mở rộng/biến thể)*
5. **Related Keywords** *(Cụm đồng nghĩa / ngữ cảnh liên quan)*
6. **Naked URL** *(VD: `https://example.com`)*
7. **Generic Anchors** *(Xem thêm, tại đây, chi tiết bảng giá…)*
8. **Image Anchor** *(Link bọc hình ảnh — dùng `alt` làm anchor)*

### E. Dofollow vs Nofollow cho External Link
- **Dofollow:** Truyền sức mạnh/uy tín cho trang đích (dùng cho nguồn chính thống cực uy tín hoặc liên kết nội bộ).
- **Nofollow (`rel="nofollow"`):** Không truyền sức mạnh thứ hạng nhưng vẫn mang lại traffic & trải nghiệm tốt; dùng cho link thương mại/tài trợ hoặc link ngoài không muốn truyền PageRank (`rel="nofollow noopener noreferrer"` khi mở tab mới `target="_blank"`).

---

## 4. Schema Markup (JSON-LD) & Audit bằng Screaming Frog (Buổi 08)

### A. Schema Markup chuẩn JSON-LD
- Nhúng qua `<script type="application/ld+json">` trong `<head>` để Google hiểu thực thể và kích hoạt **Rich Snippets** (Breadcrumbs, FAQ, Product/Price, Rating, Sitelinks) nhằm tăng CTR.
- **Quy tắc chống xung đột:** Chỉ xuất Schema từ **1 nguồn/plugin duy nhất** trên mỗi trang — không trùng lặp 2 khối `Article` hoặc `Organization` mâu thuẫn nhau.
- **Bộ Schema cốt lõi cần có theo loại trang:**
  - **Trang chủ / Thương hiệu:** `Organization` / `LocalBusiness` (hoặc `Restaurant` kèm `currenciesAccepted`, `paymentAccepted`, `openingHoursSpecification`, `areaServed`, `sameAs`, `potentialAction: OrderAction`; với web chuyên viên/personal brand gắn thêm `Person` kèm `worksFor` & `jobTitle`) + `WebSite` (logo tối thiểu `112 × 112 px`). **Không** khai báo `WebSite.potentialAction (SearchAction)` trỏ vào URL tìm kiếm đang bị `Disallow` trong `robots.txt`.
  - **Trang Bảng giá / Dịch vụ SaaS:** `WebPage` + `OfferCatalog` (`Offer` kèm `priceSpecification` ghi rõ chu kỳ tháng/năm & `itemOffered: SoftwareApplication/Service`) + `BreadcrumbList` + `FAQPage`.
  - **Trang Danh mục / Bài viết / Sản phẩm / Bảng tin:** `BreadcrumbList`; trang chi tiết bảng tin/feedback (`/bang-tin/:postId`) dùng `SocialMediaPosting` riêng.
  - **Bài Blog:** `BlogPosting` / `Article` (đủ `headline`, `image`, `author` có `url`/`jobTitle`/`description`, `publisher`, `datePublished`, `dateModified`, `citation`, `speakable`) + `FAQPage` (khi có mục FAQ hiển thị thật trên trang) + OpenGraph `og:site_name`, `article:published_time`, `article:modified_time`, `og:image:width`, `og:image:height`.
  - **Trang Sản phẩm / Dịch vụ:** `Product` / `Service` (tên, ảnh gốc CDN, giá, tiền tệ ISO như `PHP`/`VND`, tình trạng còn hàng).
- **Quy tắc chống lỗi kỹ thuật JSON-LD:**
  - Parse thử mọi khối `<script type="application/ld+json">` trên trang live — đảm bảo **0 ký tự bị HTML-escape (`&amp;`, `&lt;`, `&quot;`)** bên trong JSON-LD (lỗi rất hay gặp khi dùng Cloudflare `HTMLRewriter.setInnerContent()` quên `{ html: true }`).
  - `LocalBusiness.name` / `Restaurant.name` phải là **tên thương hiệu chuẩn** (VD: `SA KITCHEN`), không ghép nhồi chuỗi `SEO_Title` dài hay viết sai chính tả từ CMS.
- **Công cụ kiểm tra bắt buộc sau triển khai:**
  - Google Rich Results Test: `https://search.google.com/test/rich-results`
  - Schema Markup Validator: `https://validator.schema.org/`

### B. Checklist Technical Audit bằng Screaming Frog
Khi crawl website (bản miễn phí hỗ trợ tối đa 500 URL), kiểm tra và xử lý lần lượt các nhóm lỗi ưu tiên:
1. **Response Codes:** Xử lý toàn bộ link nội bộ trả về `4xx` (404), `5xx`, và chuỗi redirect vòng lặp (`3xx` chains).
2. **Security & Indexability:** Đảm bảo 100% URL chính dùng `HTTPS` và ở trạng thái `Indexable` (không vô tình chặn `noindex` hoặc `robots.txt`).
3. **Titles & Meta Descriptions:** Không thiếu, không trùng lặp; Title nằm trong `30–60 ký tự`, Meta Description `70–160 ký tự`.
4. **Headings:** Không thiếu `H1`, không có nhiều hơn 1 `H1` trên cùng 1 trang, không trùng `H1` hàng loạt.
5. **Canonicals & Hreflang:** Mọi trang có Canonical hợp lệ trỏ về URL `200 OK`; website đa ngôn ngữ kiểm tra cặp `hreflang` đối xứng 2 chiều.
6. **Content & Images:** Phát hiện trang nội dung mỏng (`thin content`), nội dung trùng lặp (`Duplicate Details`), ảnh quá nặng (`> 100 KB`) hoặc thiếu `alt`.
7. **Competitor Gap:** Kết hợp SEMrush **Keyword Gap** & **Backlink Gap** để tìm khoảng trống từ khóa và nguồn liên kết đối thủ đang có mà mình chưa có.

### C. Checklist 12 Điểm Audit Thực chiến Live Production (SEO + GEO + AEO)
Chạy nhanh tự động bằng `node .agents/skills/seo-geo-master/scripts/audit-live-site.mjs https://{{DOMAIN}}` (không chỉ đọc source code):
1. **Redirect & Security Headers:** `http://` & `www.` trả `301` về `https://domain/`; cả `GET` và `HEAD` đều trả đủ `Strict-Transport-Security`, `X-Content-Type-Options`, `Content-Security-Policy`.
2. **Staging Subdomain Protection:** Đảm bảo không rò rỉ `*.workers.dev` / `*.pages.dev` / `*.vercel.app` trong `robots.txt`, `sitemap`, `canonical`, `llms.txt` và chặn index host staging.
3. **Soft 404 (Top-level + Dynamic Routes) & Private Routes:** URL lạ (`/khong-ton-tai-test-404`), `/blog/khong-ton-tai-404`, `/blog/danh-muc/khong-ton-tai-404` đều phải trả **`HTTP 404`** + `noindex, nofollow`; file tĩnh lạ (`/missing.json`) trả `404 text/plain`; `/admin` & `/login` trả `X-Robots-Tag: noindex, nofollow` + `<meta name="robots" content="noindex, nofollow">`.
4. **GEO Endpoints (`/llms.txt` & `/llms-full.txt`):** Test với `Accept: */*`, `text/markdown`, `text/html` → cả 2 đều phải trả `200 OK` + `Content-Type: text/markdown` bản động mới nhất (không rơi về file tĩnh cũ hay SPA `index.html`).
5. **`robots.txt` AI Bots:** Mọi block bot riêng (`OAI-SearchBot`, `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`...) đều lặp đủ rule `Disallow` admin + query params.
6. **JSON-LD Cleanliness:** Parse JSON-LD trên Home, Money Pages, Category, Product, Blog, About, Contact — **0 lỗi JSON**, **0 chuỗi `&amp;`**, **0 `SearchAction` trỏ vào URL bị `Disallow`**, **0 link bên thứ 3/demo rác trong `sameAs`**.
7. **SSR-Schema Parity:** Nội dung `<div id="app">` trả về cho bot không chạy JS phải chứa `<h1>` duy nhất, nội dung chữ thật, và **mọi `FAQPage` trong JSON-LD đều xuất hiện trong SSR HTML**.
8. **Live Metadata, `og:site_name` & Độ dài Money Pages:** Soi `<title>`, `<meta name="description">`, `<h1>` trên trang live — không sai chính tả thương hiệu/địa danh, không ALL CAPS spam, Title ≤ 60 & Description 110–160 cho **cả Money Pages lẫn Blog**, có `og:site_name` và `<link rel="alternate" href="https://.../llms.txt">` tuyệt đối.
9. **Audit 100% bài Blog đã xuất bản (kể cả bài đời đầu):** Quét toàn bộ bài đang `published` trên DB bằng `audit-seo-post.mjs` để đảm bảo 100% đạt `100/100`, đủ `FAQ_Items` (không bị nhét cứng trong body mà quên schema hay lặp 2 lần), `References`, `Author_Role`/`Author_Bio`, `0` đoạn `> 110 từ`, `0` link nội bộ 404.
10. **Entity & Data Consistency:** Đồng bộ số lượng sản phẩm/dịch vụ, giờ mở cửa, chính sách chốt đơn giữa Trang chủ, `/gioi-thieu`, `/lien-he`, `/llms.txt`, và Blog; không lặp thẻ mạng xã hội & không gắn `nofollow` trên kênh `sameAs` chính chủ.
11. **Favicon & Asset Integrity:** Favicon tự host (không hotlink `i.ibb.co`/host free), icon CSS bên ngoài non-render-blocking, tỷ lệ ảnh gốc CDN vs ảnh hotlink search engine, tỷ lệ trang sản phẩm có mô tả thật (tránh Thin Content).
12. **Trust & Core Web Vitals:** Loại bỏ toast/social proof ảo, xác nhận Splash/Loader tự bỏ qua cho bot/Lighthouse, và xác nhận GA4 không đếm đôi `page_view`.
