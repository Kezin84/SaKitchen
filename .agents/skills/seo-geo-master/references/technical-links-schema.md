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
- **Tốc độ tải trang:** Đo bằng `https://pagespeed.web.dev/`; tối ưu 3 yếu tố: Hosting/Edge, Source code (nén JS/CSS, lazy-load ảnh WebP), và Cache.

---

## 2. Đo lường GA4, Google Search Console & SEOquake (Buổi 02)

- **Google Analytics 4 (GA4):** Gắn đúng **1 mã `gtag.js`** duy nhất trong `<head>`, theo dõi 9 chỉ số: `Sessions`, `Users`, `Bounce rate`, `Thời gian tương tác TB`, `Thời lượng phiên TB`, `Organic Search`, `Direct`, `Referral`, `Paid Search`.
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
  - **Trang chủ / Thương hiệu:** `Organization` / `LocalBusiness` (hoặc `Restaurant`) + `WebSite` (logo tối thiểu `112 × 112 px`).
  - **Trang Danh mục / Bài viết / Sản phẩm:** `BreadcrumbList`.
  - **Bài Blog:** `BlogPosting` / `Article` (đủ `headline`, `image`, `author`, `publisher`, `datePublished`, `dateModified`, `citation`) + `FAQPage` (khi có mục FAQ hiển thị thật trên trang).
  - **Trang Sản phẩm / Dịch vụ:** `Product` / `Service` (tên, ảnh, giá, tiền tệ, tình trạng còn hàng).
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
