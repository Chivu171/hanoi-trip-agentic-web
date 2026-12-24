# Data pipeline Hanoi Footsteps

Viết ngày 21/12/2026. Pipeline lấy **sự kiện** (giờ mở cửa, giá vé, toạ độ, website) cho 15 điểm
tham quan thật của trang Hanoi Footsteps, từ nguồn mở và từ trang chính thức của từng điểm, rồi ghi
ra `sites/tours/data/places.json` cho trang và agent của trang đọc. Mỗi sự kiện ghi rõ nó lấy từ
nguồn nào.

Pipeline quán ăn của Eats (lớn hơn nhiều, 2.321 quán): [data-pipeline-eats.md](data-pipeline-eats.md).
Vì sao chọn các nguồn này: [data-sources.md](data-sources.md).

**Kết quả lần chạy 21/12:** 15 điểm, **8 điểm xác minh đủ** (giờ, vé, toạ độ đều có nguồn).
Dữ liệu viết tay trước đó sai 2 chỗ: Hoàng thành không đóng thứ 2, và vé là 100.000 ₫ chứ không
phải 70.000 ₫.

## Mục lục

1. [Chạy thế nào](#1-chạy-thế-nào)
2. [Tổng quan](#2-tổng-quan)
3. [Đầu vào: seed](#3-đầu-vào-seed)
4. [Các nguồn](#4-các-nguồn)
5. [Thứ tự ưu tiên](#5-thứ-tự-ưu-tiên)
6. [Đầu ra](#6-đầu-ra)
7. [Kết quả từng điểm](#7-kết-quả-từng-điểm)
8. [Test](#8-test)
9. [Giới hạn và việc tiếp theo](#9-giới-hạn-và-việc-tiếp-theo)

## 1. Chạy thế nào

```shell
npm run data:sights              # dùng bản gốc dưới 7 ngày trong data/raw/, thiếu thì tải
npm run data:sights -- --fresh   # tải lại hết
npm run data:sights -- --offline # không gọi mạng
```

Chạy xong in báo cáo: bao nhiêu sự kiện lấy từ nguồn nào, và điểm nào chưa xác minh, thiếu gì.

```text
written     15 sights → sites/tours/data/places.json (2026-12-21)
hours       public place 3 · hand-written 4 · official 3 · OpenStreetMap 4 · Wikivoyage 1
ticket      public place 3 · hand-written 6 · official 3 · Wikivoyage 3
location    Wikidata 14 · hand-written 1
verified    8/15; not yet: ngoc-son-temple (hours, ticket), one-pillar-pagoda (hours), …
```

## 2. Tổng quan

```mermaid
flowchart LR
  SEED["seed.json<br/>15 điểm: mã Wikidata, tên,<br/>mô tả, mẹo (chữ của mình),<br/>giờ + vé từ trang chính thức"]
  WD["Wikidata<br/>toạ độ, website"]
  OSM["OpenStreetMap<br/>opening_hours"]
  WV["Wikivoyage Hanoi<br/>mục See, Do: giờ, giá"]
  RAW[("data/raw/<br/>bản gốc theo ngày")]
  BUILD["sights.mjs<br/>buildSight: mỗi sự kiện<br/>lấy từ nguồn đầu tiên có nó"]
  CHECK["problems:<br/>trong Hà Nội? giờ đúng dạng?<br/>vé là số nguyên?"]
  OUT["sites/tours/data/places.json<br/>+ checked, sources, verified"]

  WD --> RAW
  OSM --> RAW
  WV --> RAW
  RAW --> BUILD
  SEED --> BUILD
  BUILD --> CHECK --> OUT
```

Code:

| File | Việc |
|---|---|
| [scripts/data/sights.mjs](../scripts/data/sights.mjs) | Chạy pipeline; `buildSight` (ghép, không gọi mạng), `ticketFrom`, `problems` |
| [scripts/data/sights/seed.json](../scripts/data/sights/seed.json) | 15 điểm và các sự kiện đọc từ trang chính thức |
| [scripts/data/sources/wikidata.mjs](../scripts/data/sources/wikidata.mjs) | Một lần gọi `wbgetentities` cho cả 15 mã |
| [scripts/data/sources/osm-sights.mjs](../scripts/data/sources/osm-sights.mjs) | Overpass: phần tử có thẻ `wikidata=` trong khung Hà Nội |
| [scripts/data/sources/wikivoyage-sights.mjs](../scripts/data/sources/wikivoyage-sights.mjs) | Mục See và Do của bài Hanoi; ghép theo `wikidata=`, không có thì theo tên seed đưa |
| [scripts/data/lib/raw.mjs](../scripts/data/lib/raw.mjs) | Lưu và dùng lại bản gốc (dùng chung với pipeline Eats) |

Phần đọc Wikivoyage, giờ mở cửa (`steps/opening-hours.mjs`), Overpass và gọi mạng lịch sự
(`lib/http.mjs`: một yêu cầu một lúc, User-Agent chung, chờ rồi thử lại khi máy chủ bận) dùng lại
của pipeline Eats.

## 3. Đầu vào: seed

[scripts/data/sights/seed.json](../scripts/data/sights/seed.json) có 15 điểm. Mỗi điểm:

| Trường | Nghĩa |
|---|---|
| `wikidata` | Mã Wikidata, ví dụ Văn Miếu là `Q1202019`. Chợ đêm phố cổ không có mã |
| `name`, `nameVi`, `category`, `address`, `minutes`, `summary`, `tips` | Chữ của mình, giữ nguyên |
| `wikivoyage` | Tên mục trên Wikivoyage, khi mục đó không ghi mã Wikidata |
| `openSpace` | Hồ, cầu, phố: ai cũng vào được, cả ngày, miễn phí |
| `official` | Giờ và vé đọc trên trang chính thức: `url`, `pageDate` (ngày ghi trên trang), `checkedAt` (ngày mình đọc) |
| `skip` | Bỏ một nguồn mình thấy sai, kèm lý do |
| `handWritten` | Giờ, vé, toạ độ viết tay trước đây. Chỉ dùng khi không nguồn nào có, và khi đó điểm bị đánh dấu chưa xác minh |
| `setting`, `settingNote`, `settingSource` | (24/12) `indoor` hoặc `outdoor`: nơi **phần lớn** chuyến thăm diễn ra, gõ tay; ghi chú khi có ngoại lệ; trang đã đối chiếu (Wikipedia, Wikidata hoặc Wikivoyage). Dùng cho `search_places indoorOnly` và [lịch trình biết lo](living-itinerary.md) |

Từ trang chính thức **chỉ lấy sự kiện** (giờ, giá), không chép câu chữ: câu chữ có bản quyền, sự
kiện thì không.

| Điểm | Trang | Đọc được |
|---|---|---|
| Văn Miếu | vanmieu.gov.vn | 8:00–17:00 mọi ngày; 70.000 ₫, học sinh sinh viên 35.000 ₫, dưới 16 tuổi miễn phí |
| Hoàng thành Thăng Long | hoangthanhthanglong.vn (trang giá vé, đăng 02/01/2025) | 8:00–17:00 mọi ngày; 100.000 ₫ từ 01/01/2025 |
| Nhà tù Hỏa Lò | hoalo.vn (thông báo 31/12/2023) | 8:00–17:00 mọi ngày, cả lễ Tết; 50.000 ₫ từ 01/01/2024 |
| Lăng Bác | bqllang.gov.vn | Không phản hồi (3 lần) |
| Bảo tàng Dân tộc học | vme.org.vn | Chặn truy cập tự động (403) |
| Múa rối Thăng Long | thanglongwaterpuppet.org | Không kết nối được |
| Sở Du lịch Hà Nội | hanoitourism.vn | Tên miền không phân giải được |

## 4. Các nguồn

| Nguồn | Lấy gì | Giấy phép |
|---|---|---|
| Trang chính thức | Giờ, giá vé | Chỉ lấy sự kiện, ghi link và ngày đọc |
| Wikidata | Toạ độ, website, tên Anh/Việt | CC0 |
| OpenStreetMap | `opening_hours`, website, toạ độ | ODbL 1.0 |
| Wikivoyage (bài Hanoi, mục See, Do) | Giờ, giá | CC BY-SA 4.0 |

Bản gốc của mỗi nguồn được lưu ở `data/raw/<nguồn>-YYYY-MM-DD.json` (không commit): chạy lại không
cần mạng, và khi nguồn đổi thì có bản để so.

## 5. Thứ tự ưu tiên

Mỗi sự kiện lấy từ **nguồn đầu tiên có nó**:

| Sự kiện | Thứ tự |
|---|---|
| Giờ mở cửa | trang chính thức → OSM → mở cả ngày nếu là nơi công cộng → Wikivoyage → viết tay |
| Giá vé | trang chính thức → miễn phí nếu là nơi công cộng → Wikivoyage → viết tay |
| Toạ độ | Wikidata → OSM → viết tay |
| Website | trang chính thức → Wikidata → OSM |

Ba luật nhỏ, đều có test:

- **Nơi công cộng đứng trước Wikivoyage.** Mục "Hoàn Kiếm Lake" trên Wikivoyage ghi "Park is free;
  30,000 dong admission to the temple": 30.000 ₫ là vé đền Ngọc Sơn, không phải vé hồ.
- **Giá ở Wikivoyage bỏ qua phụ phí.** "Camera passes are an extra 20,000 dong" không phải giá vé
  múa rối. "40,000 dong for foreigners, extra 50,000 dong for photography" là 40.000 ₫.
- **Seed được bỏ một nguồn sai.** OSM ghi đền Ngọc Sơn chỉ mở T2–T6, tức đóng cửa cuối tuần, mà
  không nguồn nào khác nói vậy (cuối tuần là lúc đông khách nhất). Seed có
  `skip.osm-hours` kèm lý do, và điểm này hiện là chưa xác minh.

## 6. Đầu ra

`sites/tours/data/places.json` giữ các trường cũ (trang Footsteps không phải đổi gì) và thêm:

| Trường | Ví dụ |
|---|---|
| `hoursText`, `ticketText` | `"Mo-Su 08:00-17:00"`, `"100,000 ₫ (from 1 Jan 2025); 50,000 ₫ for students and 60+; free under 16"` |
| `checked` | `{ "hours": "official", "ticket": "official", "location": "Wikidata" }` |
| `sources` | `[{ "name": "Official website", "url": "…", "license": "facts", "fields": ["hours", "ticket"] }, …]` |
| `verified` | `true` khi không còn gì viết tay |
| `checkedAt` | Ngày đọc trang chính thức |
| `website`, `wikidata` | Link chính thức, mã Wikidata |
| `setting`, `settingNote` | `"indoor"` / `"outdoor"`, và ghi chú; nguồn có `fields: ["setting"]`. 5 trong nhà (Hỏa Lò, chợ Đồng Xuân, Nhà thờ Lớn, Bảo tàng Dân tộc học, Múa rối nước), 10 ngoài trời. Tour mẫu có `setting` ngay trong `tours.json` (6 ngoài trời, 2 trong nhà) |

Giờ từ nguồn có dạng `{ "mon": [["08:00", "17:00"]], …, "sun": [] }`; giờ viết tay giữ dạng cũ
`{ "default": …, "byWeekday": … }`. `OpeningHours` của trang đọc được cả hai.

Trên trang:

- Trang chi tiết hiện "Source · Hours and ticket: the place's own website, read Mon, 21 Dec 2026",
  có link, và dòng giá đầy đủ (học sinh, trẻ em).
- Điểm chưa xác minh hiện "Part of this is still our own note, not yet checked against a source.
  Confirm at the gate."
- Chân trang ghi nguồn Wikidata, © OpenStreetMap contributors (ODbL) và Wikivoyage (CC BY-SA).

## 7. Kết quả từng điểm

Lần chạy 21/12. Trong ngoặc là nguồn.

| # | Điểm | Giờ | Vé | Toạ độ | Đủ |
|---|---|---|---|---|---|
| 1 | Hồ Hoàn Kiếm | mở cả ngày (nơi công cộng) | miễn phí (nơi công cộng) | Wikidata | ✅ |
| 2 | Đền Ngọc Sơn | — (**tự viết**) | 50.000 ₫ (**tự viết**) | Wikidata | ⬜ |
| 3 | Văn Miếu – Quốc Tử Giám | Mo-Su 08:00-17:00 (trang chính thức) | 70.000 ₫ (trang chính thức) | Wikidata | ✅ |
| 4 | Di tích Nhà tù Hỏa Lò | Mo-Su 08:00-17:00 (trang chính thức) | 50.000 ₫ (trang chính thức) | Wikidata | ✅ |
| 5 | Lăng Chủ tịch Hồ Chí Minh | Tu-Th 07:30-10:30; Sa,Su 07:30-11:00 (OSM) | miễn phí (Wikivoyage) | Wikidata | ✅ |
| 6 | Chùa Một Cột | — (**tự viết**) | miễn phí (Wikivoyage) | Wikidata | ⬜ |
| 7 | Hoàng thành Thăng Long | Mo-Su 08:00-17:00 (trang chính thức) | 100.000 ₫ (trang chính thức) | Wikidata | ✅ |
| 8 | Cầu Long Biên | mở cả ngày (nơi công cộng) | miễn phí (nơi công cộng) | Wikidata | ✅ |
| 9 | Chợ Đồng Xuân | Mo-Su 06:00-19:00 (OSM) | miễn phí (**tự viết**) | Wikidata | ⬜ |
| 10 | Nhà thờ Lớn Hà Nội | Mon-Sat 08:00-11:00, 14:00-17:00; Sun 07:00-10:30, 15:00-21:00 (Wikivoyage) | miễn phí (**tự viết**) | Wikidata | ⬜ |
| 11 | Chùa Trấn Quốc | Mo-Su 07:30-11:30, 13:30-17:30 (OSM) | miễn phí (**tự viết**) | Wikidata | ⬜ |
| 12 | Bảo tàng Dân tộc học Việt Nam | Tu-Su 08:30-17:30 (OSM) | 40.000 ₫ (Wikivoyage) | Wikidata | ✅ |
| 13 | Nhà hát Múa rối Thăng Long | — (**tự viết**) | 150.000 ₫ (**tự viết**) | Wikidata | ⬜ |
| 14 | Chợ đêm phố cổ | — (**tự viết**) | miễn phí (**tự viết**) | **tự viết** | ⬜ |
| 15 | Phố đường tàu | mở cả ngày (nơi công cộng) | miễn phí (nơi công cộng) | Wikidata | ✅ |

## 8. Test

[tests/data-sights.test.mjs](../tests/data-sights.test.mjs): 7 test, chạy offline với dữ liệu mẫu
viết sẵn trong file.

- Đọc Wikidata, OSM, Wikivoyage về dạng chung; mã Wikidata thiếu thì bỏ.
- `ticketFrom`: "Free", "70.000 đ", bỏ phụ phí.
- Thứ tự ưu tiên: trang chính thức thắng, rồi OSM, rồi Wikivoyage.
- Nơi công cộng: mở cả ngày, miễn phí, kể cả khi mục Wikivoyage nói giá của chỗ khác.
- `skip` trong seed.
- Không ghi file khi toạ độ ngoài Hà Nội, giờ sai dạng, vé không phải số nguyên.
- `places.json` đã build: điểm nào nói lấy từ nguồn thì phải có link nguồn đó; Hoàng thành
  100.000 ₫, Văn Miếu 70.000 ₫, Hỏa Lò 50.000 ₫.

## 9. Giới hạn và việc tiếp theo

- **7 điểm chưa xác minh đủ:** đền Ngọc Sơn (giờ, vé), chùa Một Cột (giờ), Múa rối Thăng Long
  (giờ diễn, vé), chợ đêm phố cổ (giờ, vé, toạ độ), chợ Đồng Xuân, Nhà thờ Lớn, chùa Trấn Quốc
  (vào cửa tự do nhưng chưa có nguồn ghi).
- **Giờ Lăng Bác** lấy từ OSM, chưa có lịch đóng cửa bảo trì hằng năm vì trang chính thức không
  phản hồi.
- **Wikivoyage có thể cũ:** bài ghi Văn Miếu 30.000 ₫, trang chính thức ghi 70.000 ₫. Vì vậy trang
  chính thức luôn đứng đầu.
- **Việc tiếp theo:**
  - đọc lại các trang chính thức chưa vào được (hoặc nhờ người mở bằng trình duyệt rồi nhập tay
    vào `official` trong seed, kèm link và ngày);
  - khi làm agent Footsteps: tool `get_air_quality` (Open-Meteo, không cần key) và giờ mặt trời
    mọc/lặn.
