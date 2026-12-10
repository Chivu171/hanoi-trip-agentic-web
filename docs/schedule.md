# Lịch làm bài: Hanoi Trip Agentic Web

**Deadline: Thứ Hai 11/01/2027, 23:00 giờ VN (16:00 UTC).** Trùng ngày deadline NAACL, nên **mục tiêu nộp là Thứ Ba 05/01**, để 6 ngày cuối cho NAACL.
Còn 32 ngày tính từ hôm nay (Thứ Năm 10/12/2026).

Thứ tự đã chốt: **giao diện → brainstorm kiến trúc + dữ liệu → data pipeline → nối agent vào giao diện**.

| # | Thời gian | Giai đoạn | Việc chính | Xong khi |
|---|---|---|---|---|
| 0 | T5 10/12 – T6 11/12 | **Giao diện** | 3 site tĩnh + trang hub; chỉnh cho đẹp, xem trên điện thoại | Bấm qua lại 3 site được, form chạy, nhìn "bắt mắt" |
| 1 | T7 12/12 – T2 14/12 | **Brainstorm kiến trúc + dữ liệu** | Chạy `examples/guesthouse_agentified` ở máy với key; đọc MVP spec + `skills/agentify-website/references/*`; chốt agent, action, link, sly_data, model, hosting; chốt nguồn dữ liệu (xem mục *Dữ liệu*) | Có `docs/architecture.md` + `docs/data-sources.md` |
| 2 | T3 15/12 – T5 17/12 | **Data pipeline** | Script lấy dữ liệu từ nguồn uy tín → kiểm tra → chuẩn hoá → ghi JSON kèm nguồn; các site đọc JSON thay cho dữ liệu viết tay | `npm run data` sinh ra `sites/*/data/*.json` đúng schema, có nguồn + ngày lấy |
| 3 | T6 18/12 – T2 21/12 | **Gắn agent cho homestay** | `.hocon` (≥ 2 agent) → `build_network.mjs`; `site-actions.js` bọc StayService; gắn runtime vào ô "Ask us" | Chat ở homestay check phòng và đặt phòng được (có xác nhận) |
| 4 | T3 22/12 – T6 25/12 | **Tours + mượn chéo** | Network `hanoi_tours`; `links.json`; hỏi đồng ý → tải mạng tours từ origin khác → chạy local | Câu demo chạy hết từ đầu đến cuối ở máy |
| 5 | T7 26/12 – T3 29/12 | **Deploy + kiểm tra** | Đưa lên 2 origin HTTPS; chạy `check_partner`; key không lộ (DevTools); sly_data không lọt; các ca lỗi | Đủ checklist mục 6 của spec |
| 6 | T4 30/12 – T7 02/01 | **Phần mở rộng** | CRUSE *hoặc* đặt tour qua `bridge/`; agent cho Hanoi Eats nếu còn thời gian | Có 1 phần mở rộng chạy ổn |
| 7 | CN 03/01 – T3 05/01 | **Nộp bài** | Mô tả, ảnh chụp, video < 2 phút tự nói, nộp Devpost | **Đã nộp** |
| — | T4 06/01 – T2 11/01 | Dự phòng | Dành cho NAACL; chỉ sửa lỗi nhỏ nếu cần | |

Thêm data pipeline làm các giai đoạn 3–7 mỗi giai đoạn ngắn đi khoảng 1 ngày. Nếu trễ, cắt trước: agent cho Hanoi Eats, rồi phần mở rộng.

## Dữ liệu

Checklist chấm (spec mục 6) đòi **≥ 1 tool có dữ liệu thật**, nên dữ liệu thật cũng là điểm.

**Chia 2 loại:**
- **Dữ liệu của "doanh nghiệp"** (phòng, giá phòng, tour, thực đơn, bàn): 3 site là doanh nghiệp hư cấu, nên phần này vẫn tự soạn. Chỉ cần hợp lý: giá VND đúng mặt bằng phố cổ, giờ giấc thực tế.
- **Dữ liệu bối cảnh có thật**, lấy từ nguồn uy tín, đây là việc của pipeline: toạ độ và giờ mở cửa các điểm tham quan (Văn Miếu, Hồ Gươm, cầu Long Biên…), giá vé, thời tiết theo ngày, ngày lễ Việt Nam (ví dụ Tết Dương lịch 01/01 rơi đúng tuần demo), khoảng cách đi bộ giữa các điểm.

**Nguồn ứng viên** (giai đoạn 1 phải kiểm tra lại giấy phép, giới hạn gọi và CORS):

| Dữ liệu | Nguồn | Cách dùng |
|---|---|---|
| Điểm tham quan, toạ độ, giờ mở cửa | OpenStreetMap (Overpass API), Wikidata | Lấy lúc build, lưu JSON. Ghi công theo ODbL / CC0 |
| Mô tả ngắn điểm tham quan | Wikipedia (CC BY-SA) | Lấy lúc build, ghi nguồn + link |
| Giá vé, giờ chính thức | Trang chính thức của di tích / Sở Du lịch Hà Nội | Nhập tay có kiểm chứng, ghi link + ngày xem |
| Thời tiết theo ngày | Open-Meteo | Gọi trực tiếp từ trình duyệt làm tool "dữ liệu thật" (không cần key) |
| Ngày lễ | API ngày lễ công khai hoặc nhập tay từ lịch chính thức | Lấy lúc build |

**Pipeline** (`scripts/data/`, Node ≥ 22, không cần server):
1. **Fetch**: mỗi nguồn một module; cache bản gốc vào `data/raw/` để chạy lại không phải gọi API.
2. **Validate**: kiểm tra schema (JSON Schema), bỏ bản ghi thiếu trường, báo lỗi rõ ràng.
3. **Normalize**: tiếng Việt có dấu chuẩn, toạ độ, giờ dạng `HH:MM`, giá VND số nguyên.
4. **Provenance**: mỗi bản ghi có `source`, `url`, `license`, `fetched_at`. Agent trả lời được câu "thông tin này lấy ở đâu".
5. **Output**: `sites/<site>/data/*.json`, publish tĩnh cùng site. Các file `*-data.js` đọc từ đây.

**Không làm:** cào review, ảnh hay dữ liệu của doanh nghiệp thật (bản quyền + mạo danh); cào trang vi phạm điều khoản sử dụng; để API key trong repo.

## Cần quyết ở giai đoạn 1
- [ ] Dữ liệu thật nào đáng làm nhất cho demo (đề xuất: thời tiết + điểm tham quan) và tool nào của agent dùng nó.
- [ ] **Hosting 2 origin.** GitHub Pages của một tài khoản chỉ có một origin (`<user>.github.io`), dù tách repo. Cần origin thứ 2: Cloudflare Pages / Netlify, hoặc một org GitHub khác.
- [ ] Model mặc định (cần proxy giữ key, ví dụ Cloudflare Worker có giới hạn lượt) hay chỉ BYOK.
- [ ] Phần mở rộng: CRUSE hay cross-site booking qua `bridge/`.
- [ ] Hanoi Eats có agent riêng không, hay chỉ làm 2 site cho MVP.
- [ ] Đọc trang luật trên Devpost.

## Đã xong
- 10/12: giao diện bản đầu cho 3 site + hub (`./scripts/serve.sh`).
- 10/12: làm lại thành 3 site tổng hợp: **Hanoi Stays** (12 homestay trên bản đồ), **Hanoi Footsteps** (15 điểm tham quan thật + 8 tour), **Hanoi Eats** (15 quán). Có lọc, bản đồ, trang chi tiết, gửi yêu cầu đặt (chờ xác nhận), huỷ, link chéo giữa các site. Code tách module nhỏ theo SOLID (`domain/`, `services/`, `ui/`, `shared/`). 30 test (`npm test`).
