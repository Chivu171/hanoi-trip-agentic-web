# Nguồn dữ liệu và data pipeline

Chốt ngày 15/12/2026 (giai đoạn 1). Kiến trúc agent: xem [architecture.md](architecture.md).

## 1. Chia hai loại dữ liệu

| Loại | Site | Lấy từ đâu |
|---|---|---|
| **Dữ liệu doanh nghiệp mẫu**: homestay, phòng, giá, tour, lịch khởi hành | Stays, Footsteps | Tự soạn, ghi rõ "sample". Có đặt chỗ (giả lập) nên không dùng doanh nghiệp thật |
| **Dữ liệu thật**: quán ăn, điểm tham quan, thời tiết, ảnh | Eats, Footsteps | Nguồn mở, có giấy phép, ghi nguồn trên trang |

## 2. Các nguồn

| Nguồn | Dùng cho | Giấy phép | Cách lấy | Ghi chú |
|---|---|---|---|---|
| **OpenStreetMap** (Overpass API) | Quán ăn: tên, toạ độ, loại món, giờ, địa chỉ, điện thoại | ODbL 1.0 | Lúc build, qua pipeline | Nguồn chính của Eats |
| **Wikivoyage** (en, trang "Hanoi", mục Eat/Drink) | Mô tả quán, khoảng giá | CC BY-SA 4.0 | Lúc build, qua API MediaWiki | Ít quán nhưng viết cho khách du lịch |
| **Open-Meteo** | Thời tiết theo ngày | CC BY 4.0, không cần key | **Gọi trực tiếp lúc khách hỏi** (`get_weather`) | Không qua pipeline |
| **Wikimedia Commons** | Ảnh điểm tham quan, ảnh món | CC0 / CC BY / CC BY-SA / PD | `scripts/fetch-photos.mjs` (đã có) | Ghi tác giả từng ảnh |
| Wikidata / OSM | Toạ độ, giờ mở cửa điểm tham quan của Footsteps | CC0 / ODbL | Pipeline (nếu còn thời gian) | 15 điểm hiện có là nhập tay |

### Không dùng

| Nguồn | Lý do |
|---|---|
| Google Maps Places API | Phải gắn thẻ thanh toán. Điều khoản (bản 2024) cấm hiển thị dữ liệu Places trên bản đồ không phải Google (site dùng Leaflet + OSM) và hạn chế lưu dữ liệu |
| Tripadvisor Content API | Phải gắn thẻ, bắt hiển thị logo và điểm đánh giá của họ, không được lưu |
| Foursquare Open Source Places | Muốn tải phải chia sẻ thông tin liên hệ; chưa rõ độ phủ ở Việt Nam. Để dành nếu cần thêm |
| Foody.vn, ShopeeFood, Google Maps, Michelin Guide, Tripadvisor (cào trang) | Vi phạm điều khoản sử dụng; chỉ mở xem để tham khảo |

## 3. Dữ liệu gốc trông như thế nào (đo ngày 15/12)

**OpenStreetMap**, khung nội thành `(20.98, 105.78) – (21.08, 105.88)`:

- 3.165 địa điểm: 1.469 restaurant, 1.170 cafe, 302 fast_food, 176 bar, 48 pub.
- Số địa điểm có từng loại thông tin: tên 2.498, loại món 1.290, địa chỉ 1.595, giờ mở cửa 527,
  tên tiếng Anh 741, điện thoại 448.
- Giờ mở cửa theo cú pháp OSM: `Mo-Su 07:00-23:00`, `24/7`, `Mo-Sa 07:00-19:00, Su 07:00-17:00`…
- Một quán có thể có 2 bản ghi (dạng điểm và dạng khối nhà).

```json
{ "type": "node", "id": 2175084765,
  "tags": { "name": "Nhà Hàng Highway 4", "amenity": "restaurant", "cuisine": "vietnamese",
            "addr:street": "Ngõ 575 Kim Mã", "opening_hours": "Mo-Su 08:00-23:00" } }
```

**Wikivoyage**, mục Eat của trang Hanoi:

- 37 quán. Có toạ độ 31, có giờ 21, có giá 18.
- Phần lớn sửa lần cuối năm 2021–2022, nên có quán có thể đã đóng.
- Giá viết bằng chữ: `"Mains from 195K to 490K dong (Aug 2021)"`.
- 10/37 quán trùng tên với OSM.

```
{{eat | name=Bun Cha Ta Hanoi | address=21 Nguyễn Hữu Huân | lat=21.034340 | long=105.854423
| hours= | price= | lastedit=2022-08-01 | content=Highly recommended if you are looking for ... }}
```

**Open-Meteo**:

```json
{"daily": {"time": ["2026-12-15"], "weather_code": [53], "temperature_2m_max": [18.5],
           "precipitation_probability_max": [93]}}
```

`weather_code` là mã WMO (53 = mưa phùn vừa), cần đổi sang chữ.

## 4. Pipeline cho Hanoi Eats

```
Lấy về → Lưu bản gốc → Đọc → Chuẩn hoá → Lọc → Ghép trùng → Kiểm tra → Ghi nguồn → Xuất file
```

| Bước | Làm gì |
|---|---|
| 1. Lấy về | Overpass (`out center` để có toạ độ cả khối nhà) và API MediaWiki. Chờ giữa các lần gọi; server bận (429/502/504) thì gọi lại sau, chờ lâu dần. Có máy chủ dự phòng cho Overpass. User-Agent chung, không chứa thông tin cá nhân |
| 2. Lưu bản gốc | `data/raw/<nguồn>-<ngày>.json` / `.wikitext`. Dưới 7 ngày thì dùng lại; `--fresh` để lấy mới |
| 3. Đọc | OSM: đọc `tags`. Wikivoyage: tách từng template `{{eat …}}` / `{{drink …}}` thành trường |
| 4. Chuẩn hoá | **Giờ**: chuỗi OSM → `{mon: [["07:00","19:00"]], …}`; cú pháp khó (ngày lễ, "sunrise"…) → `null` và giữ chuỗi gốc, **không đoán**. **Giá**: `"195K to 490K dong"` → 195000–490000 → `priceLevel` 1–4. **Loại món**: bảng quy đổi `cuisine` của OSM sang nhóm của site, không khớp → `other`. **Khu vực**: theo toạ độ, dùng `landmarks.js` có sẵn. **Chữ**: Unicode NFC, bỏ khoảng trắng thừa |
| 5. Lọc | Giữ **mọi quán có tên và toạ độ** (khách hay tìm quán local ở bất cứ đâu). Bỏ địa điểm đã ghi đóng cửa (`disused:*`, `was:*`) |
| 6. Ghép trùng | Coi là một quán khi **tên giống nhau sau khi bỏ dấu VÀ cách nhau dưới 100 m**. Gộp trường: OSM cho giờ, điện thoại; Wikivoyage cho mô tả, giá. Gộp luôn bản ghi trùng trong OSM (điểm + khối nhà) |
| 7. Kiểm tra | JSON Schema (`schema/eatery.schema.json`). Bản ghi lỗi bị loại, in lý do và số lượng |
| 8. Ghi nguồn | Mỗi quán có `sources[]`: tên nguồn, mã bản ghi (`node/2175084765`), giấy phép, `lastedit` nếu có; cả file có `fetchedAt` |
| 9. Xuất file | `sites/eats/data/eateries.json`, giữ dạng `{source, items}` như hiện tại |

Ví dụ ghép trùng: Wikivoyage có "Bánh Mì 25 · 25 Hàng Cá" (mô tả + giá), OSM có "Bánh Mì 25 ·
Hàng Cá" (giờ `Mo-Sa 07:00-19:00, Su 07:00-17:00`) → một quán đủ cả hai. "Little Hanoi" khớp
tên 3 quán OSM nhưng chỉ quán ở Hàng Bè cách dưới 100 m, nên chỉ ghép quán đó.

### Một quán sau khi xử lý

```json
{
  "id": "osm-node-2175084765",
  "name": "Nhà Hàng Highway 4",
  "nameEn": null,
  "kind": "restaurant",
  "cuisine": "vietnamese",
  "area": "Ba Đình",
  "address": "575 Kim Mã",
  "location": { "lat": 21.03, "lng": 105.81 },
  "hours": { "mon": [["08:00", "23:00"]], "...": "..." },
  "hoursText": "Mo-Su 08:00-23:00",
  "priceLevel": null,
  "summary": null,
  "phone": "+84 243 771 6372",
  "website": null,
  "vegetarian": null,
  "sources": [
    { "name": "OpenStreetMap", "ref": "node/2175084765", "license": "ODbL-1.0" }
  ]
}
```

Trường nào không có thì để `null`; giao diện hiện "chưa có thông tin", agent nói là không biết.
**Không bịa** mô tả, giá hay giờ.

### Thay đổi kéo theo ở giao diện Eats

- **Bản đồ** khoảng 2.500 ghim: gom nhóm bằng Leaflet.markercluster (MIT), zoom gần mới tách.
- **Danh sách**: 30 quán đầu theo bộ lọc / khoảng cách + nút "Xem thêm".
- **Trang chi tiết**: bỏ thực đơn và đặt bàn; thêm "Lưu vào lịch trình", giờ mở cửa, nguồn dữ
  liệu, link "Xem trên OpenStreetMap". Ảnh món giữ làm minh hoạ theo loại món.
- **Ghi nguồn** ở chân trang: "© OpenStreetMap contributors, ODbL" và "Wikivoyage, CC BY-SA 4.0".
- **Agent**: `search_eateries` trả tối đa 10 quán, không đổ cả file vào LLM.

### Giấy phép kéo theo

- `eateries.json` là dữ liệu dẫn xuất từ OSM nên phát hành theo **ODbL 1.0**; ghi trong
  `source.license` và README.
- Mô tả lấy từ Wikivoyage giữ **CC BY-SA 4.0**, kèm link về trang gốc.

## 5. Tự động hoá

```
scripts/data/
  run.mjs                ← npm run data [--fresh] [--only=osm,wikivoyage]
  sources/
    osm.mjs              ← fetch() + parse(raw)
    wikivoyage.mjs       ← fetch() + parse(raw)
  steps/
    opening-hours.mjs
    price.mjs
    cuisine.mjs
    area.mjs
    merge.mjs
    validate.mjs
  schema/eatery.schema.json
data/raw/                ← bản gốc (không commit nếu quá lớn; ghi trong .gitignore)
```

- **Mỗi nguồn một module** với 2 hàm `fetch()` và `parse(raw)` → dạng chung. Thêm nguồn mới
  (ví dụ Foursquare) chỉ thêm một file.
- **Mỗi bước một module**, là hàm thuần (vào → ra, không gọi mạng), nên test dễ.
- **Test** (`tests/data-*.test.mjs`): dữ liệu mẫu cố định cho từng bước, ví dụ chuỗi giờ OSM →
  giờ từng ngày; ghép trùng "Little Hanoi" chỉ ghép đúng quán Hàng Bè.
- **Báo cáo** mỗi lần chạy:
  ```
  OSM 3.165 → giữ 2.498 · Wikivoyage 37 → giữ 31 · ghép trùng 10
  loại 46: thiếu toạ độ (31), giờ không đọc được (15)
  so với lần trước: +12 quán mới, −3 quán biến mất, 27 quán đổi giờ
  ```
- **Chạy định kỳ**: GitHub Action mỗi tuần chạy `npm run data`; nếu dữ liệu đổi thì **mở Pull
  Request** kèm báo cáo, mình xem rồi duyệt. Không tự đẩy lên `main`.

## 6. Kế hoạch

| Ngày | Việc |
|---|---|
| T5 17/12 | Pipeline Eats (OSM + Wikivoyage), test, báo cáo; giao diện Eats: gom nhóm bản đồ, "Xem thêm", chi tiết mới, "Lưu vào lịch trình" |
| Giai đoạn 3 | `get_weather` (Open-Meteo) trong site actions của Footsteps |
| Nếu còn thời gian | GitHub Action hằng tuần; toạ độ và giờ điểm tham quan từ Wikidata/OSM; ngày lễ Việt Nam |
