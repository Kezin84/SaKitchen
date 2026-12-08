# Bản Thiết kế Hệ thống Blog chuẩn SEO & GEO cho Frontend Landing Page

Tài liệu này hướng dẫn dựng hoàn chỉnh phân hệ **Blog chuẩn SEO + E-E-A-T + GEO** lên một website vốn chỉ có **Frontend Landing Page** (Vue, React, Vite, Astro, Next.js hoặc HTML tĩnh).

---

## 1. Chọn Kiến trúc Lưu trữ & Render phù hợp

Đừng ép mọi Landing Page dùng chung 1 kiến trúc — chọn theo nhu cầu vận hành thực tế của chủ web:

| Tiêu chí | Hướng 1: Static / Pre-render (JSON hoặc Markdown) | Hướng 2: Dynamic CMS + Edge SSR (Realtime) |
|---|---|---|
| **Phù hợp với** | Landing page gọn nhẹ, đăng bài qua Git/AI, không cần nhân viên vào admin hằng ngày | Web cần trang `/admin/bai-viet` để chủ shop/CTV tự đăng, sửa, kéo thả bài realtime |
| **Lưu dữ liệu** | Thư mục `content/blog/*.json` hoặc `*.md` ngay trong repo | Database realtime (Firebase RTDB / Firestore / Supabase) |
| **Cách bot & AI đọc** | Build-time **SSG / Pre-render** sinh file HTML tĩnh cho từng `/blog/:slug` (hoặc dùng Astro / Next.js SSG / Vite prerender plugin) | **Cloudflare Worker / Vercel Edge Middleware** dùng `HTMLRewriter` bơm `<title>`, `<meta>`, `JSON-LD` và HTML thật vào `<div id="app">` |
| **Sitemap & `/llms.txt`** | Script Node chạy ở bước `postbuild` tự sinh `dist/sitemap.xml`, `dist/post-sitemap.xml`, `dist/llms.txt` | Edge Worker tự đọc DB + cache 60–300 giây, trả XML & Markdown động 100% |
| **Chi phí hạ tầng** | 0đ (Cloudflare Pages / Vercel / Netlify free tier) | 0đ – rất thấp (Cloudflare Workers + Firebase/Supabase free tier) |

### Cảnh báo lỗi chết người của SPA Landing Page
Nếu web là SPA (Vite + Vue/React) mà **chỉ thêm Vue Router / React Router cho `/blog/:slug` mà KHÔNG có Pre-render hoặc Edge SSR**:
- Khi Googlebot hoặc AI Crawler (`ChatGPT-User`, `PerplexityBot`, `ClaudeBot`) tải `/blog/bai-viet-a`, server chỉ trả về `<div id="app"></div>` rỗng cùng `<title>` của trang chủ!
- Hệ quả: Google index cực chậm, share link Facebook/Zalo/Telegram bị sai ảnh/tiêu đề, và **AI Search hoàn toàn không đọc được nội dung bài viết**.
- **Kết luận:** Bắt buộc triển khai **Pre-render (Hướng 1)** hoặc **Edge SSR (Hướng 2)** ngay khi dựng phân hệ Blog.

---

## 2. Cấu trúc URL & Silo 3 Trang Bắt buộc

Giữ URL ngắn gọn, không dấu, không gắn năm, cách trang chủ tối đa **3 lần click**:

1. **Trang danh sách Blog — `/blog`**
   - Hiển thị tiêu đề `<h1>` (VD: `Blog & Cẩm nang {{NICHE}} — {{BRAND}}`), đoạn mô tả ngắn, thanh chọn chuyên mục (Category Pills), ô tìm kiếm nhanh, lưới card bài viết (ưu tiên bài ghim `Pinned` + `Sort_order`).
   - Meta: `<link rel="canonical" href="https://{{DOMAIN}}/blog" />` + Schema `CollectionPage` + `BreadcrumbList`.
2. **Trang chuyên mục Silo — `/blog/danh-muc/:categorySlug`**
   - Hiển thị Breadcrumb (`Trang chủ / Blog / {{Category_Name}}`), `<h1>{{Category_Name}}</h1>`, đoạn mô tả chuyên mục SEO (`Category.Description`), và danh sách bài viết thuộc đúng chuyên mục đó.
   - Meta: Canonical riêng cho từng chuyên mục + Schema `CollectionPage` + `BreadcrumbList`.
3. **Trang chi tiết bài viết — `/blog/:slug`**
   - Bố cục chuẩn chuyển đổi + E-E-A-T (từ trên xuống dưới):
     1. **Breadcrumb điều hướng:** `Trang chủ › Blog › Chuyên mục › Tiêu đề ngắn`
     2. **Header bài viết:** Badge chuyên mục · **`<h1>{{Title}}</h1>`** · Hàng metadata gọn (`Tác giả`, `Ngày cập nhật`, `~X phút đọc`)
     3. **Ảnh đại diện (Featured Image):** Tỷ lệ `16:9` (khuyến nghị `1200×630` hoặc `1200×675`), `loading="eager"`, `fetchpriority="high"`, có đầy đủ `alt="{{Featured_Alt}}"`
     4. **Khung Mục lục tự động (Auto-TOC):** Đóng/mở được, đánh số phân cấp `1.`, `1.1.`, bấm cuộn mượt (`scroll-margin-top` tránh bị che bởi header cố định)
     5. **Thân bài (`Content_HTML`):**
        - Đã qua bộ lọc `sanitizeBlogHtml` (chống XSS) + `extractTocAndInjectHeadingIds`
        - Bọc bảng `<table>` trong container `overflow-x: auto` để **không bị tràn màn hình điện thoại**
        - Kiểu dáng rõ ràng cho `<h2>`, `<h3>`, `<blockquote>`, `<ul>/<ol>`, `<figure>/<figcaption>`, và `<a class="blog-link">`
     6. **Hộp CTA Chuyển đổi (Conversion Bridge):** Thiết kế gọn gàng cuối bài (và tùy chọn giữa bài) kéo người đọc quay về **Landing Page / Form đăng ký / Bảng giá / Kênh liên hệ chính** của thương hiệu
     7. **Mục Câu hỏi thường gặp (FAQ Accordion):** Hiển thị đúng mảng `FAQ_Items` khớp 100% với Schema JSON-LD `FAQPage` (Google cấm nhét FAQ vào JSON-LD mà ẩn trên giao diện!)
     8. **Khung Nguồn tham khảo (`References`):** Danh sách link trích dẫn uy tín mở tab mới `rel="noopener noreferrer"`
     9. **Hộp Tác giả (Author E-E-A-T Card):** Avatar/initials, `Author`, `Author_Role`, `Author_Bio`
     10. **Bài viết liên quan cùng chuyên mục (Related Posts — 3–6 bài):** Tự động lấy bài cùng `Category_Slug` (bổ sung bài mới nhất nếu ít hơn 3) để tăng Time-on-site và giữ chặt mạch Silo.

---

## 3. Kết nối mượt với Landing Page có sẵn

Để phần Blog trông như một phần liền mạch của thương hiệu chứ không bị "lạc quẻ":
- **Dùng chung Design Tokens** của Landing Page (màu chủ đạo, font chữ, bo góc, dark/light mode, header & footer).
- **Menu điều hướng Landing Page:** Thêm 1 mục `Blog` (hoặc `Cẩm nang / Kiến thức`) trên Header và Footer; có thể thêm section *"Bài viết nổi bật mới nhất"* (3 card) gần cuối Landing Page trỏ sang `/blog/:slug` để truyền sức mạnh trực tiếp từ Trang chủ (Home Page) sang cụm Blog!
- **Zero-FOUC khi dùng Edge SSR (Hướng 2):**
  - Edge Worker bơm SSR shell (`<div class="seo-ssr-shell">...</div>`) vào trong `<div id="app">`.
  - Khi JS chạy (`app.mount('#app')`), framework tự thay nội dung bên trong `#app`.
  - **Không** ẩn SSR shell bằng `display: none` hay `visibility: hidden` (tránh tín hiệu cloaking); định dạng typography sạch để dù chưa kịp tải JS vẫn đọc bình thường.

---

## 4. Blueprint Mở rộng cho Web Dịch vụ / B2B / SaaS / Personal Brand (Commercial & Trust Hub)

Ngoài 3 trang Blog, với website **chuyên viên tư vấn, agency, B2B hoặc phần mềm SaaS**, bổ sung bộ **5 trang Money & Trust Pages** để phủ trọn Commercial Intent & E-E-A-T:

| Route mẫu | Vai trò SEO / AEO / E-E-A-T | Schema JSON-LD chuẩn |
|---|---|---|
| `/` | Trang chủ định danh thương hiệu cá nhân / tổ chức | `WebSite` + `Person` (nếu chuyên viên/chuyên gia) + `LocalBusiness` / `Organization` |
| `/phi-dich-vu` *(301 từ `/bang-gia` nếu có)* | Money Page bảng giá & gói dịch vụ | `WebPage` + `OfferCatalog` (`Offer` kèm `priceSpecification` chu kỳ tháng/năm & `itemOffered: SoftwareApplication/Service`) + `BreadcrumbList` + `FAQPage` |
| `/nganh-hang` *(hoặc `/giai-phap`)* | Hub giải pháp theo từng lĩnh vực/nhóm khách hàng | `WebPage` + `ItemList` + `BreadcrumbList` + `FAQPage` |
| `/bao-hanh` *(hoặc `/chinh-sach`)* | Tín hiệu **Trustworthiness** (bảo hành, hỗ trợ, cam kết) | `WebPage` + `BreadcrumbList` + `FAQPage` |
| `/bang-tin` & `/bang-tin/:postId` | Tín hiệu **Experience** (ảnh bàn giao, lắp đặt, feedback thật) + `feed-sitemap.xml` | `CollectionPage` cho `/bang-tin`; **`SocialMediaPosting`** riêng cho từng `/bang-tin/:postId` |
| `/gioi-thieu` & `/lien-he` | Trang Entity NAP, bản đồ, kênh MXH & **Nhóm cộng đồng chính chủ** | `AboutPage` / `ContactPage` + `Person`/`LocalBusiness` + `BreadcrumbList` + `FAQPage` |

> [!IMPORTANT]
> **Kiểm soát Title Money Pages:** Không chỉ kiểm độ dài Title 30–60 ký tự cho Blog — mọi trang Money/Trust Page (`/`, `/phi-dich-vu`, `/nganh-hang`, `/bao-hanh`, `/lien-he`) đều phải giữ **`<title>` ≤ 60 ký tự** và **`meta description` 110–160 ký tự**, tránh bị Google cắt đuôi trên SERP.

---

## 5. Trang Admin CMS tùy chọn (`/admin/bai-viet`, `/admin/lien-he` — nếu chọn Hướng 2)

Nếu dự án cần CMS quản trị ngay trên web:
1. **Admin Blog (`/admin/bai-viet`):** 3 tab gọn:
   - **Danh sách bài viết:** Lọc theo `Tất cả / Đã đăng / Nháp / Ẩn`, lọc chuyên mục, tìm kiếm, ghim bài, huy hiệu điểm SEO (`100/100`).
   - **Quản lý chuyên mục:** CRUD chuyên mục (`ID`, `Name`, `Slug`, `Description`, `Order`).
   - **Trình soạn thảo chuẩn SEO:** Rich-text editor (TipTap/Quill/Markdown) + cột phải hiển thị **Live SEO Score 100 điểm** + **Google SERP Preview** + ô nhập `FAQ_Items`, `References`, `Author_Role`, `Author_Bio`, `Canonical_URL`, `Robots`.
2. **Admin Liên hệ, Entity NAP & Cộng đồng (`/admin/lien-he`):**
   - Cho phép tùy chỉnh realtime thông tin NAP, SEO Title/Description trang chủ & Money Pages, danh sách **Kênh MXH + QR**, và mục riêng **Custom Nhóm Cộng đồng** (thêm/sửa/xóa, sắp xếp thứ tự, bật/tắt hiển thị, upload ảnh cover, và **cờ `includeInSameAs`** để chủ web chỉ đưa các nhóm cộng đồng chính chủ vào Schema `sameAs`, tách bạch hoàn toàn khỏi link đối tác/demo bên thứ 3).
