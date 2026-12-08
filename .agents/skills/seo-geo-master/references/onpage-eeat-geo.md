# Chuẩn Nội dung On-page, E-E-A-T, AEO (AI Overview) & GEO (Buổi 04 & Buổi 05 + GEO/AEO)

Tài liệu tham chiếu chắt lọc từ **Buổi 4 (Cấu trúc nội dung chuẩn SEO – AI Overview)**, **Buổi 5 (Đăng bài chuẩn SEO – E-E-A-T)** và tiêu chuẩn **AEO (Answer Engine Optimization)** + **GEO (Generative Engine Optimization)** cho Google AI Overview, Voice Search, ChatGPT, Perplexity, Claude, Gemini.

---

## 1. Checklist On-page Bắt buộc cho Mọi Bài Viết

1. **Mở bài (Sapo — 100 từ đầu):**
   - Xuất hiện `Focus Keyword` tự nhiên trong 80–100 từ đầu tiên, có thể nhấn mạnh bằng `<strong>`.
   - Đưa ngay **Câu trả lời trực diện (Direct Answer / Key Takeaway)** trong 2–3 câu đầu để tăng tối đa cơ hội lọt **Google AI Overview** và được AI Search trích dẫn nguyên văn.
2. **Hệ thống Heading phân cấp chặt chẽ:**
   - **Đúng 1 thẻ `<h1>`** trên toàn trang (tiêu đề chính của bài). Không bao giờ đặt thêm `<h1>` trong thân nội dung HTML.
   - Phân chia mạch lạc `<h2>` → `<h3>` → `<h4>`; không nhảy cấp (VD: `<h2>` thẳng xuống `<h4>`).
   - Tối thiểu **3–5 thẻ `<h2>`**; ít nhất **1 thẻ `<h2>` chứa chính xác `Focus Keyword`**, các `<h2>`/`<h3>` còn lại lồng từ khóa phụ tự nhiên.
3. **Độ dài & Khả năng đọc lướt (Mobile-First Readability):**
   - Tối thiểu **≥ 800 từ** cho bài chuẩn SEO (Pillar khuyến nghị **1.800–2.500+ từ**, Cluster **1.200–1.800 từ**).
   - Mỗi đoạn `<p>` ngắn gọn **3–4 dòng (khoảng 35–85 từ, không vượt quá 110 từ)** để không gây ngộp chữ trên điện thoại.
   - Kết hợp đa định dạng: **Bảng so sánh / Bảng giá (`<table>`)**, **Checklist (`<ul>` / `<ol>`)**, **Khung lưu ý quan trọng (`<blockquote>`)**, và **Mục lục tự động (Table of Contents — TOC)**.
4. **Mật độ từ khóa tự nhiên:**
   - Dao động lý tưởng **0.8% – 2.2%** (không để quá **3.0%** nhằm tránh tín hiệu nhồi nhét từ khóa).
5. **Tối ưu Hình ảnh:**
   - Định dạng nhẹ (WebP hoặc JPEG tối ưu dung lượng, mục tiêu `< 100 KB` cho ảnh minh họa chuẩn Screaming Frog).
   - Tên file không dấu nối bằng `-`.
   - **100% ảnh (kể cả Featured Image)** có thẻ `alt` mô tả đúng ngữ cảnh, chèn từ khóa tự nhiên, không nhồi danh sách từ khóa vào `alt`.

---

## 2. Khung Chuẩn E-E-A-T Thực Chất (Đặc biệt bắt buộc cho YMYL)

Google đánh giá độ tin cậy nội dung qua 4 trụ cột **E-E-A-T**:

| Yếu tố | Cách thể hiện cụ thể trong bài viết |
|---|---|
| **Experience** *(Trải nghiệm thực tế)* | Đưa tình huống thực tế tại địa bàn, bảng giá thật, giờ hoạt động thật, sai lầm thực tế người dùng hay gặp, quy trình từng bước đã kiểm chứng. Tránh văn phong lý thuyết chung chung. |
| **Expertise** *(Chuyên môn)* | Phân tích sâu, có bảng so sánh rõ ưu/nhược điểm khách quan, thuật ngữ chuyên ngành chính xác, giải thích rõ cơ chế & điều kiện áp dụng. |
| **Authoritativeness** *(Thẩm quyền)* | Gắn rõ **Tên tác giả (`Author`)**, **Chức danh (`Author_Role`)**, **Tiểu sử kinh nghiệm (`Author_Bio`)**, liên kết chặt chẽ trong cụm Topical Authority (Pillar–Cluster) và trang Hồ sơ thương hiệu (`/gioi-thieu`, `/lien-he`). |
| **Trustworthiness** *(Độ tin cậy)* | Trích dẫn nguồn chính thống (`References` + Outbound Links mở tab mới `rel="noopener noreferrer"` tới cơ quan nhà nước, cổng chính thức, tài liệu gốc), công khai chính sách minh bạch, ghi ngày cập nhật (`dateModified`), tuyệt đối không phóng đại hay bịa số liệu. **Cấm dark pattern giả mạo** (VD: toast bắn đơn hàng ảo/SĐT giả trên Landing Page) và **không hotlink ảnh từ công cụ tìm kiếm** (Bing/Google thumbnails) cho danh mục sản phẩm — dùng ảnh gốc host trên CDN riêng (Cloudinary/R2) để bảo vệ bản quyền & tín hiệu Experience. |

---

## 3. Tối ưu AEO (Google AI Overview / Answer Engine) & GEO (ChatGPT, Perplexity, Claude)

Để không chỉ lên Top Google truyền thống (**SEO**) mà còn được chọn làm **câu trả lời trực tiếp (AEO)** và **nguồn trích dẫn ưu tiên (GEO)**, cần đảm bảo đồng bộ cả **Nội dung**, **Schema** và **Kỹ thuật**:

### A. Tầng Nội dung & AEO (Answer & Citation-Ready Content)
- **Định nghĩa & Trả lời thẳng (40–60 từ):** Dưới mỗi tiêu đề câu hỏi (`H2`/`H3`) và ngay Sapo mở bài, viết 1 đoạn trả lời trực tiếp, súc tích, có số liệu/địa danh cụ thể trước khi giải thích sâu; gắn kèm `SpeakableSpecification` trong `BlogPosting` JSON-LD trỏ tới `H1` và đoạn mở bài đầu tiên.
- **Dữ liệu có cấu trúc dễ trích xuất:** Dùng bảng (`<table>`) cho giá cả, khu vực, so sánh phương án; dùng danh sách đánh số (`<ol>`) cho quy trình từng bước.
- **Mục FAQ cuối bài chuẩn Schema & Không trùng lặp (4–6 câu hỏi thật):**
  - Câu hỏi ngắn gọn đúng cách người dùng hỏi AI, câu trả lời rõ ràng 2–4 câu, lưu trong trường cấu trúc `FAQ_Items` để template tự render FAQ Accordion **và** xuất Schema JSON-LD `FAQPage` đồng bộ 100%.
  - **Không** viết FAQ dạng text cứng trong `Content_HTML` mà bỏ trống `FAQ_Items` (mất Schema `FAQPage`), và cũng **không** để trùng cả 2 nơi (hiển thị 2 khối FAQ giống nhau trên cùng 1 trang).
  - Mọi trang Entity có `FAQPage` JSON-LD (như `/gioi-thieu`, `/lien-he`) **bắt buộc** hiển thị đủ Q&A tương ứng ngay trong SSR HTML.
- **Thực thể & Số liệu đồng nhất tuyệt đối (Entity Consistency & `sameAs` Hygiene):**
  - Nhắc nhất quán Tên thương hiệu (đặc biệt **kiểm tra chính tả Title/H1 trong DB/CMS live** — tránh viết sai địa danh/thương hiệu hoặc ALL CAPS), số lượng sản phẩm/dịch vụ (không để trang chủ/blog ghi `260+` trong khi `/llms.txt` ghi `320+`), khu vực hoạt động, giờ mở cửa, chính sách chốt đơn và kênh liên hệ chính thức trên toàn website.
  - **Vệ sinh mảng `sameAs` (Entity Hygiene):** Chỉ đưa các hồ sơ MXH chính chủ, trang xác minh uy tín, Google Business Profile và **nhóm cộng đồng chính chủ thuộc sở hữu thương hiệu** vào `sameAs`. Tuyệt đối không gộp mù link demo, link đối tác hay link bên thứ 3 vào `sameAs` (nên có cờ `includeInSameAs` trong Admin để chủ web chọn lọc từng nhóm cộng đồng!).
  - Không gắn `rel="nofollow"` lên chính các link mạng xã hội / hồ sơ xác minh `sameAs` của thương hiệu trên trang `/gioi-thieu`, `/lien-he` (và lọc trùng link từ CMS với link mặc định).
  - Tránh Thin Content trên trang sản phẩm/danh mục: không chỉ lặp 1 câu template cho hàng trăm trang sản phẩm — bổ sung mô tả thật (`Mo_ta`) cho các sản phẩm chủ lực.
  - **Kiểm soát Title/Meta toàn bộ Money Pages:** Không chỉ kiểm tra Blog — mọi trang chủ, bảng giá, ngành hàng, bảo hành, liên hệ đều phải giữ `<title>` ≤ 60 ký tự và `<meta name="description">` 110–160 ký tự.

### B. Tầng Kỹ thuật GEO & AI Agent Readiness
1. **HTML thật cho Crawler (không chỉ CSR hoặc `<noscript>`):**
   - Nhiều AI Crawler (`ChatGPT-User`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`) **không chạy JavaScript** và nhiều parser **bỏ qua thẻ `<noscript>`**.
   - Giải pháp cho web SPA (Vue/React): Dùng SSR hoặc Edge Worker inject nội dung HTML ngữ nghĩa thật vào `<div id="app">` (kèm JSON-LD sạch không lỗi `&amp;`) để cả Googlebot lẫn AI bot đọc trọn vẹn; khi SPA mount xong sẽ tự thay thế mượt không chớp giao diện (zero FOUC).
2. **`/llms.txt` và `/llms-full.txt` động (kiểm chứng trực tiếp `Content-Type: text/markdown`):**
   - Cung cấp bản tóm tắt Markdown động (`/llms.txt`) mô tả định danh thương hiệu, khu vực phục vụ, giờ mở cửa, danh mục + khoảng giá live, danh sách bài viết Blog đã xuất bản; kèm `/llms-full.txt` chứa toàn bộ bảng giá thực tế và FAQ song ngữ.
   - Gắn thẻ khám phá trong `<head>`: `<link rel="alternate" type="text/plain" href="https://domain/llms.txt" title="LLMs.txt" />`.
   - **Bắt buộc test live** cả `/llms.txt` và `/llms-full.txt` với `Accept: text/html`, `Accept: text/markdown`, `Accept: */*` để đảm bảo không bị Cloudflare Static Assets / SPA fallback trả nhầm `index.html` hay file tĩnh cũ!
3. **Cấu hình `robots.txt` cho AI Search Bots (chặn sạch tham số rác trong từng block):**
   - Chủ động `Allow: /` cho các bot AI Search muốn được trích dẫn (`OAI-SearchBot`, `ChatGPT-User`, `GPTBot`, `PerplexityBot`, `Perplexity-User`, `ClaudeBot`, `Claude-SearchBot`, `anthropic-ai`, `Google-Extended`, `Applebot-Extended`, `Meta-ExternalAgent`, `Amazonbot`).
   - Lặp lại đủ `Disallow` vùng quản trị (`/admin`, `/login`, `/api/`) **và** tham số rác (`/*?order=*`, `/blog?q=*`, `/blog?cat=*`) trong **từng block riêng** vì bot khớp block riêng sẽ bỏ qua `User-agent: *`.
   - Trỏ rõ `Sitemap: https://domain/sitemap_index.xml`.
4. **Actionable Schema cho AI Agent (AEO nâng cao):**
   - Với website F&B / bán lẻ: bổ sung `currenciesAccepted`, `paymentAccepted`, `areaServed`, `openingHoursSpecification`, `menu` và `potentialAction: OrderAction` trong `Restaurant` / `LocalBusiness`.
   - Với website SaaS / dịch vụ thuê bao: trang Bảng giá dùng `OfferCatalog` → `Offer` có đủ `priceSpecification` (`unitText: 'MONTH'`/`'YEAR'`, rõ là phí định kỳ chứ không phải mua đứt) + `itemOffered` (`SoftwareApplication` / `Service`) + `url` dùng thử.
   - Với trang chi tiết Bảng tin / Feedback (`/bang-tin/:postId`): dùng `SocialMediaPosting` riêng cho từng bài, không dùng chung `CollectionPage` của trang danh sách `/bang-tin`.
