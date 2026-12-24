# Data pipeline Hanoi Eats

Viết ngày 16/12/2026. Pipeline lấy quán ăn, quán cà phê, quán bar **thật** ở Hà Nội từ
OpenStreetMap và Wikivoyage. Nó làm sạch, gộp các bản ghi trùng, đưa về một dạng chung, kiểm tra
rồi ghi ra một file JSON cho trang Hanoi Eats và agent của trang đọc.

Vì sao chọn hai nguồn này và không dùng nguồn khác: xem [data-sources.md](data-sources.md).
Code nằm trong [scripts/data/](../scripts/data/), test trong
[tests/data-steps.test.mjs](../tests/data-steps.test.mjs) và
[tests/data-sources.test.mjs](../tests/data-sources.test.mjs).

**Kết quả lần chạy 16/12:** 3.445 bản ghi gốc → bỏ 709 → gộp 57 → **2.679 quán**, 0 lỗi schema.

**Lần chạy 17/12 (tải lại, thêm ngày sửa và tên đường):** 3.446 bản ghi gốc → bỏ 709 → gộp →
bỏ thêm 359 quán chưa xác nhận → **2.321 quán**, 0 lỗi schema. 1.544 quán có địa chỉ, 690 quán
có "gần phố …", 87 quán không có gì.

## Mục lục

1. [Chạy thế nào](#1-chạy-thế-nào)
2. [Tổng quan](#2-tổng-quan)
3. [Nguyên tắc: không mất, không nhầm](#3-nguyên-tắc-không-mất-không-nhầm)
4. [Bước 1–2: Lấy về và lưu bản gốc](#4-bước-12-lấy-về-và-lưu-bản-gốc)
5. [Bước 3: Đọc về dạng chung](#5-bước-3-đọc-về-dạng-chung)
6. [Bước 4: Lọc](#6-bước-4-lọc)
7. [Bước 5: Gộp trùng](#7-bước-5-gộp-trùng)
8. [Bước 6: Chuẩn hoá](#8-bước-6-chuẩn-hoá)
9. [Bước 7–8: Kiểm tra và ghi file](#9-bước-78-kiểm-tra-và-ghi-file)
10. [Báo cáo mỗi lần chạy](#10-báo-cáo-mỗi-lần-chạy)
11. [Ví dụ đi hết pipeline: Tầm Vị](#11-ví-dụ-đi-hết-pipeline-tầm-vị)
12. [Test](#12-test)
13. [Giới hạn đã biết và việc tiếp theo](#13-giới-hạn-đã-biết-và-việc-tiếp-theo)

---

## 1. Chạy thế nào

Cần Node ≥ 22, không cài thêm thư viện nào.

```bash
npm run data                                       # dùng bản gốc dưới 7 ngày, thiếu thì tải mới
npm run data -- --fresh                            # tải lại tất cả
npm run data -- --offline                          # không gọi mạng, chỉ dùng bản gốc đã có
npm run data -- --only=osm                         # chỉ chạy một nguồn (ở đây: bỏ Wikivoyage)
npm run data -- --out=data/build/eateries.json     # ghi ra chỗ khác (mặc định: sites/eats/data/eateries.json)
npm test                                           # chạy toàn bộ test, gồm test của pipeline
```

Từ 17/12 giao diện Eats đọc dạng dữ liệu mới, nên `npm run data` ghi thẳng vào
`sites/eats/data/eateries.json` (file này có trên git). Muốn thử mà chưa đụng vào trang thì thêm
`--out=data/build/eateries.json`.

**Xem kết quả trên bản đồ:** chạy `npm run serve` rồi mở
http://localhost:8000/scripts/data/preview.html. Trang này chấm 2.679 quán, lọc theo nhóm món,
khu vực và loại quán. Bấm vào một quán để xem dữ liệu đã chuẩn hoá và các nguồn của nó. Trang chỉ
đọc file trong `data/build/`, không sửa gì.

## 2. Tổng quan

```mermaid
flowchart TD
  subgraph SRC["Nguồn trên mạng"]
    OSM["OpenStreetMap<br/>qua Overpass API"]
    WV["Wikivoyage<br/>trang Hanoi, mục Eat + Drink"]
    DIS["OpenStreetMap<br/>ranh giới 14 quận cũ"]
  end

  OSM --> RAW
  WV --> RAW
  DIS --> RAW
  RAW[("data/raw/<br/>bản gốc theo ngày<br/>dùng lại trong 7 ngày")]

  RAW --> PARSE["3. Đọc về dạng chung<br/>OSM 3.394 + Wikivoyage 51<br/>= 3.445 bản ghi"]
  PARSE --> FILTER["4. Lọc<br/>bỏ 709: 693 không tên,<br/>15 không toạ độ, 1 đã đóng<br/>còn 2.736"]
  FILTER --> MERGE["5. Gộp trùng<br/>18 bài Wikivoyage ghép vào OSM<br/>39 điểm OSM vẽ trùng<br/>còn 2.679"]
  MERGE --> NORM["6. Chuẩn hoá<br/>loại quán, nhóm món, khu vực,<br/>giờ mở cửa, mức giá"]
  RAW -. ranh giới quận .-> NORM
  NORM --> VALID["7. Kiểm tra schema<br/>0 lỗi"]
  VALID --> OUT["8. Ghi eateries.json<br/>kèm nguồn và giấy phép"]
  OUT --> REPORT["Báo cáo<br/>so với lần chạy trước"]
```

Mỗi nguồn là một module có hai hàm: `fetch()` (gọi mạng) và `parse(raw)` (đọc bản gốc). Mỗi
bước là một **hàm thuần**: nhận dữ liệu, trả dữ liệu, không gọi mạng, không đọc ghi file. Chỉ
[run.mjs](../scripts/data/run.mjs) đụng tới mạng và ổ đĩa. Nhờ vậy mỗi bước test riêng được bằng
dữ liệu cố định.

```
scripts/data/
  run.mjs                  điều phối: đọc tham số, lấy bản gốc, chạy các bước, ghi file, in báo cáo
  lib/
    http.mjs               gọi HTTP: User-Agent chung, chờ rồi gọi lại khi server bận
    text.mjs               clean (làm sạch chữ), fold (bỏ dấu), slug, wordsPattern (tìm nguyên từ)
    geo.mjs                metres (khoảng cách), insideLines (điểm có nằm trong ranh giới)
  sources/
    overpass.mjs           gọi Overpass, thử lần lượt 3 server
    osm.mjs                quán ăn từ OSM
    osm-districts.mjs      ranh giới quận cũ từ OSM
    wikivoyage.mjs         mục Eat + Drink của trang Hanoi
  steps/
    filter.mjs             lọc
    merge.mjs              gộp trùng
    normalize.mjs          chuẩn hoá (gọi các file dưới)
    opening-hours.mjs      giờ mở cửa
    price.mjs              mức giá
    cuisine.mjs            nhóm món
    area.mjs               khu vực
    validate.mjs           kiểm tra JSON Schema
  schema/eatery.schema.json
  preview.html             trang xem thử kết quả trên bản đồ
data/raw/                  bản gốc (không đưa lên git)
data/build/                kết quả chạy thử (không đưa lên git)
```

### Dữ liệu thay đổi qua từng bước

| Sau bước | Một phần tử trông như thế nào | Số lượng |
|---|---|---|
| Lấy về | Nguyên văn từ nguồn: JSON của Overpass, wikitext của Wikivoyage | 3.394 + 51 |
| Đọc | **Bản ghi nguồn**: một dạng chung cho mọi nguồn (`source`, `name`, `location`, `hoursText`…) | 3.445 |
| Lọc | Vẫn là bản ghi nguồn, đã bỏ bản ghi hỏng | 2.736 |
| Gộp | **Bản ghi đã gộp**: một quán, thêm `provenance[]` (danh sách nguồn) và `mergedFrom` | 2.679 |
| Chuẩn hoá | **Quán**: đúng 20 trường của schema; giờ, giá, nhóm món, khu vực đã được tính | 2.679 |
| Kiểm tra, ghi | Như trên, kèm khối `source` chung cho cả file | 2.679 |

## 3. Nguyên tắc: không mất, không nhầm

Mọi luật bên dưới đều theo mấy nguyên tắc này.

**Không mất dữ liệu**

- **Lưu bản gốc trước khi xử lý.** Code xử lý sai thì sửa rồi chạy lại từ bản gốc (`--offline`),
  không phải tải lại.
- **Không nhận dữ liệu tải dở.** Overpass có lúc trả kết quả bị cắt hoặc trang báo lỗi HTML. Chỉ
  nhận JSON đầy đủ, không thì gọi lại hoặc đổi server.
- **Lọc ít nhất có thể.** Chỉ bỏ quán không tên, không toạ độ hoặc đã đóng cửa, và đếm lý do. Quán
  thiếu thông tin vẫn giữ.
- **Không đọc được thì giữ chữ gốc.** Giờ hoặc giá không đọc được thì để `null`, nhưng giữ nguyên
  câu gốc trong `hoursText` / `priceText`.
- **Gộp là hợp thông tin, không xoá.** Quán còn lại lấy trường tốt nhất của từng nguồn, và giữ link
  tới mọi bản ghi đã gộp.
- **Không chắc thì không gộp.** Thừa một ghim trùng còn sửa được; gộp nhầm thì một quán thật biến
  mất khỏi bản đồ.

**Không nhầm lẫn**

- **Không bịa.** Nguồn không có thì để `null`. Giao diện hiện "chưa có thông tin", agent nói là
  không biết.
- **Mọi giá trị đều ghi nguồn.** Mỗi quán có `sources[]` với link và giấy phép. Cả file có
  `sample: false` để phân biệt với dữ liệu mẫu.
- **Gộp phải đủ bằng chứng.** Tên khớp, ở gần nhau, và không có trường nào mâu thuẫn.
- **Ưu tiên nguồn có cấu trúc.** Thông tin hay thay đổi (địa chỉ, giờ, điện thoại) lấy từ OSM.
  Wikivoyage là chữ tự do và có khi đã cũ nhiều năm, chỉ dùng để bổ sung.
- **Kiểm tra lại.** Schema cho từng quán, báo cáo so với lần trước, test dựng từ ca thật.

## 4. Bước 1–2: Lấy về và lưu bản gốc

### Lấy bản gốc nào

```mermaid
flowchart TD
  START["Cần dữ liệu của một nguồn"] --> HAS{"Có bản gốc trong data/raw/?"}
  HAS -- có --> FRESH{"Có --offline,<br/>hoặc bản gốc dưới 7 ngày<br/>và không có --fresh?"}
  FRESH -- đúng --> USE["Dùng bản gốc"]
  FRESH -- sai --> FETCH
  HAS -- không --> OFF{"Có --offline?"}
  OFF -- có --> FAIL["Dừng, báo lỗi"]
  OFF -- không --> FETCH["Tải mới"]
  FETCH --> OK{"Tải được?"}
  OK -- được --> SAVE["Lưu data/raw/nguồn-ngày.json<br/>rồi dùng"]
  OK -- lỗi --> OLD{"Có bản gốc cũ?"}
  OLD -- có --> USEOLD["Dùng bản cũ, ghi vào log"]
  OLD -- không --> FAIL
```

Ranh giới quận là **không bắt buộc**: nếu không lấy được thì pipeline vẫn chạy, chỉ có `district`
để `null` và log có cảnh báo.

### Gọi mạng lịch sự

[lib/http.mjs](../scripts/data/lib/http.mjs):

- Mỗi lần chỉ gọi **một** request.
- User-Agent chung `HanoiTripDataPipeline/0.1 (static travel demo; one request at a time)`.
  Không chứa tên, email hay thông tin cá nhân nào.
- Server bận (HTTP 429, 500, 502, 503, 504), lỗi mạng, hoặc trả 200 nhưng nội dung không dùng
  được: chờ **5 s, 15 s, 45 s** rồi gọi lại. Lỗi 4xx khác thì dừng ngay, vì gọi lại cũng vô ích.
- Mỗi request tối đa 180 s.

### Overpass (OpenStreetMap)

[sources/overpass.mjs](../scripts/data/sources/overpass.mjs) thử lần lượt 3 server:
`overpass-api.de` → `overpass.kumi.systems` → `overpass.private.coffee`.

Chỉ nhận kết quả **đầy đủ**:

- Phải là JSON. Hai server dự phòng có lúc trả 200 kèm một trang báo lỗi HTML.
- Không có `remark` chứa "error", "timed out" hay "out of memory". Khi hết thời gian hoặc hết bộ
  nhớ, Overpass vẫn trả 200, thêm `remark` và cắt cụt danh sách. Nhận kết quả đó là mất quán mà
  không hay biết.

Câu truy vấn quán ăn, trong khung nội thành `(20.98, 105.78) – (21.08, 105.88)`:

```
[out:json][timeout:120];
nwr["amenity"~"^(restaurant|cafe|fast_food|bar|pub|food_court|ice_cream)$"](20.98,105.78,21.08,105.88);
out center tags;
```

- `nwr` lấy cả điểm (node), khối nhà (way) và quan hệ (relation). Lần này có 3.154 node, 239 way,
  1 relation.
- `out center` cho khối nhà một toạ độ ở giữa, để mọi quán đều có một điểm trên bản đồ.

Câu truy vấn ranh giới quận:

```
[out:json][timeout:120];
rel["boundary"="historic"]["name"~"^(Quận|Huyện) "](20.98,105.78,21.08,105.88);
out geom;
```

Từ 01/07/2025 Việt Nam bỏ cấp quận. Trên OSM, quận cũ giờ là `boundary=historic`, còn
`admin_level=6` là các phường mới. Khách du lịch, sách hướng dẫn và Wikivoyage vẫn nói "Hoàn Kiếm",
"Tây Hồ", nên dùng quận cũ. Lấy được 14 quận.

### Wikivoyage

[sources/wikivoyage.mjs](../scripts/data/sources/wikivoyage.mjs) gọi API MediaWiki:

1. `action=parse&page=Hanoi&prop=sections|revid`: lấy danh sách mục và **số phiên bản** (`revid`)
   của trang.
2. Với mục cấp 2 tên "Eat" và "Drink": `prop=wikitext&section=<số mục>`.

Bản gốc lưu dạng `{ page, revid, sections: { Eat, Drink } }`. Nhờ có `revid`, link nguồn trỏ đúng
phiên bản đã dùng (`…/index.php?title=Hanoi&oldid=5451557`), không phải trang đã bị sửa sau này.

## 5. Bước 3: Đọc về dạng chung

Mọi nguồn được đọc về **cùng một dạng bản ghi**, để các bước sau không cần biết dữ liệu đến từ đâu.

| Trường | OpenStreetMap | Wikivoyage |
|---|---|---|
| `source` | `"osm"` | `"wikivoyage"` |
| `id` | `osm-node-11218013237` | `wv-tam-vi` (slug của tên) |
| `name` | tag `name`, không có thì `name:vi` | tham số `name` |
| `nameEn` | tag `name:en` | `null` |
| `kind` | tag `amenity` (restaurant, cafe…) | `eat` hoặc `drink` theo template |
| `cuisineTags` | tag `cuisine`, tách theo `;`, chữ thường | `[]` |
| `location` | `lat`/`lon`, khối nhà thì `center` | `lat`/`long` |
| `address` | `addr:housenumber` + `addr:street`, không có thì `addr:full` | `address` |
| `houseNumber` | `addr:housenumber` | số ở đầu địa chỉ ("4B Yên Thế St" → `4B`) |
| `street`, `brand`, `branch` | `addr:street`, `brand`, `branch` | không có |
| `hoursText` | `opening_hours` (cú pháp OSM) | `hours` (tiếng Anh) |
| `priceText` | `null` | `price` |
| `summary` | `null` | `content` |
| `phone`, `website` | `phone`/`contact:phone`, `website`/`contact:website` | `phone`, `url` |
| `vegetarian` | `diet:vegetarian`: only→`only`, yes→`yes`, limited→`some`, no→`no` | `null` |
| `closed` | có tag `disused:` / `was:` / `abandoned:` / `demolished:` / `removed:`, hoặc giờ là `closed`/`off` | `false` |
| `headings` | không có | đường mục phía trên quán, vd `["Eat", "Mid-range", "Outside the city center"]` |
| `tagCount` | số tag | số tham số có giá trị |
| `provenance` | `{ name: "OpenStreetMap", ref: "node/…", url, license: "ODbL-1.0" }` | `{ name: "Wikivoyage", ref, url có oldid, license: "CC-BY-SA-4.0", lastedit }` |

Chữ nào cũng đi qua `clean()`: chuẩn Unicode NFC (để "ệ" gõ hai kiểu thành một), gộp khoảng
trắng, bỏ khoảng trắng đầu cuối, chuỗi rỗng thành `null`.

**Hai chỗ cần chú ý khi đọc OSM:**

- **Số nhà không lặp lại.** Nếu tên đường đã chứa số nhà thì không ghép thêm. Ví dụ
  `addr:housenumber=575`, `addr:street=Ngõ 575 Kim Mã` cho ra `Ngõ 575 Kim Mã`, không phải
  `575 Ngõ 575 Kim Mã`.
- **Không có tên thì vẫn đọc**, để bước lọc đếm và báo lý do bỏ.

**Đọc wikitext của Wikivoyage** (không dùng regex đơn giản, vì template lồng nhau):

1. `templates()` tìm từng `{{eat …}}` / `{{drink …}}` bằng cách đếm độ sâu `{{ }}`, nên không bị
   cắt giữa chừng khi trong đó có template con.
2. `fields()` tách tham số theo dấu `|` **ở cấp ngoài cùng**. Dấu `|` nằm trong `[[link|chữ]]` hay
   `{{…|…}}` không bị tách nhầm.
3. `plain()` bỏ markup: link giữ chữ hiển thị, bỏ template con, `<ref>`, thẻ HTML, `''nghiêng''`,
   `&nbsp;`.
4. `headingAt()` ghi lại mục chứa quán (Budget / Mid-range / Splurge), dùng làm mức giá dự phòng.

## 6. Bước 4: Lọc

[steps/filter.mjs](../scripts/data/steps/filter.mjs). **Giữ mọi quán có tên và toạ độ, chưa bị
đánh dấu đóng cửa.** Không lọc theo độ nổi tiếng hay độ đầy đủ, vì khách hay tìm cả quán bình dân
ở bất cứ đâu.

| Lý do bỏ | Số lượng | Ghi chú |
|---|---|---|
| OSM: không có tên | 693 | Thường là điểm vẽ vội (một quán cà phê không biết tên) |
| Wikivoyage: không có toạ độ | 15 | Không đặt được lên bản đồ |
| OSM: đã đóng cửa | 1 | |

Bản ghi bị bỏ được đếm theo `"<nguồn>: <lý do>"` và in trong báo cáo.

**Sau bước gộp trùng (thêm 17/12), bỏ quán chưa xác nhận** (`confirmed()` trong cùng file): quán
chỉ có trên OSM, **chỉ có tên và loại quán** (không địa chỉ, giờ, điện thoại, web, loại món,
`check_date`), không có bài Wikivoyage, **và lần sửa cuối trước 01/01/2023**. Lần chạy 17/12 bỏ
359 quán. Lý do: nhiều điểm kiểu này đến từ các đợt nhập hàng loạt (ví dụ
`source=grab_hanoi_2018_t3`, Grab nhập tháng 3/2018) và quán đã đóng, nhưng không ai xoá. Ngày sửa
chỉ dùng cho điểm "trơn" vì một đợt dọn tag hàng loạt (khoảng 400 quán trong tháng 6/2022) đổi ngày
sửa mà không ai ra xem quán. Quán nào có thêm bất kỳ chi tiết nào, hoặc được sửa từ 2023, thì giữ.
Đổi mốc ở `CONFIRMED_SINCE`. Để lấy ngày sửa, câu Overpass dùng `out center meta`; tên người sửa
(`user`, `uid`, `changeset`) bị bỏ trước khi lưu bản gốc.

## 7. Bước 5: Gộp trùng

[steps/merge.mjs](../scripts/data/steps/merge.mjs). Có hai kiểu trùng:

- **Một quán được hai nguồn cùng viết:** bài Wikivoyage và điểm OSM của cùng một quán.
- **Một quán bị vẽ hai lần trên OSM:** một người vẽ điểm, người khác vẽ khối nhà; hoặc hai người
  cùng thêm một quán.

Kết quả lần này: 18 bài Wikivoyage được ghép vào điểm OSM, 39 điểm OSM vẽ trùng được gộp lại.
47 quán gộp từ 2 bản ghi, 5 quán gộp từ 3 bản ghi.

### 7.1. Khoá tên

So tên bằng **khoá tên**, không so nguyên văn:

1. Bỏ dấu, `đ` → `d`, chữ thường.
2. Thay ký tự không phải chữ, số hay `&` bằng khoảng trắng.
3. Bỏ **từ chung**: nha, hang, quan, an, restaurant, cafe, coffee, ca, phe, the, and, &, shop, cua.
   Nếu bỏ xong không còn gì thì giữ nguyên các từ.

| Tên | Khoá tên |
|---|---|
| Nhà hàng Tầm Vị | `tam vi` |
| Tầm Vị | `tam vi` |
| Nhà Hàng Little Hanoi | `little hanoi` |
| The Coffee House | `house` |
| Bún Chả | `bun cha` |

Ngoài ra còn một nhóm **từ chỉ món** (pho, bun, cha, banh, mi, com, xoi, lau, nuong, chay, bia,
che, kem…). Các từ này vẫn nằm trong khoá, nhưng không được tính là **chữ riêng**, tức chữ cho biết
đây là quán nào. "Bún Chả" là tên món, không phải tên quán.

### 7.2. Tìm cặp ứng viên

So mọi cặp sẽ là 3.7 triệu phép so. Thay vào đó, bản đồ được chia lưới ô khoảng 110 m
(0,001 độ). Mỗi bản ghi chỉ so với bản ghi trong ô của nó và 8 ô xung quanh, nên không bỏ sót
cặp nào cách nhau dưới 100 m.

### 7.3. Hai bản ghi có phải một quán không

Đây là hàm `samePlace(a, b)`. Các điều kiện được xét theo thứ tự, gặp điều kiện nào sai thì dừng
và **không gộp**.

```mermaid
flowchart TD
  P["Cặp ứng viên a, b"] --> L{"Cả hai có toạ độ<br/>và khoá tên?"}
  L -- không --> NO["Không gộp"]
  L -- có --> K{"Cả hai từ OSM<br/>và khác loại quán?"}
  K -- có --> NO
  K -- không --> C{"Có mâu thuẫn?<br/>xem 7.4"}
  C -- có --> NO
  C -- không --> N{"Tên khớp?<br/>xem 7.5"}
  N -- không --> NO
  N -- có --> D["Chọn ngưỡng khoảng cách<br/>xem 7.6"]
  D --> DIST{"Cách nhau dưới ngưỡng?"}
  DIST -- không --> NO
  DIST -- có --> YES["Một quán"]
```

**Khác loại quán (chỉ giữa hai điểm OSM):** người vẽ đã cố ý tách thành hai điểm. Ví dụ "Nhà hàng
Thủy Tạ" (restaurant) và "Kem Thủy Tạ" (ice_cream) cùng một địa chỉ; nhà hàng Lan Chín và quán bia
Lan Chín. Với Wikivoyage thì không xét, vì Wikivoyage chỉ có "eat" và "drink".

### 7.4. Mâu thuẫn

Hai bản ghi của **cùng một quán** bổ sung cho nhau: một bên có địa chỉ, bên kia có giờ. Chúng không
ghi hai giá trị khác nhau cho cùng một thông tin. Hai **chi nhánh** thì có. Vì vậy, nếu cả hai bên
đều ghi một thông tin mà giá trị khác nhau, đó là hai quán.

| Thông tin | So giữa | Cách so | Ví dụ |
|---|---|---|---|
| Số nhà | Mọi nguồn | Chỉ so **phần số** đầu tiên, vì các nguồn hay ghi khác nhau phần chữ | `4` và `4B` là cùng (Tầm Vị). `6B` và `2D` là khác (hai quán Chả Cá Thăng Long). `17` và `16` là khác (Miến lươn Tân Tân) |
| Tên đường | Hai điểm OSM | Bỏ dấu, bỏ "Phố"/"Đường"/"Ngõ"/"Ngách" ở đầu | "Phố Hoàng Cầu" = "Hoàng Cầu" |
| Số điện thoại | Hai điểm OSM | 9 chữ số cuối | "+84 97 766 88 95" = "0977668895" |
| Tên chi nhánh (tag `branch`) | Hai điểm OSM | Bỏ dấu | |

Tên đường, điện thoại và chi nhánh **chỉ so giữa hai điểm OSM**. Ở Wikivoyage đó là chữ tự do
("Yên Thế St, Ba Đình") và có khi cũ từ 2021–2022, nên dễ khác OSM dù cùng một quán.

### 7.5. Tên khớp

```mermaid
flowchart TD
  S["Khoá tên ka, kb<br/>short = khoá ngắn hơn, long = khoá dài hơn"] --> EQ{"ka = kb?"}
  EQ -- có --> OK["Tên khớp"]
  EQ -- không --> TY{"short dài từ 10 ký tự,<br/>chữ số giống hệt nhau,<br/>và chỉ khác 1 ký tự?"}
  TY -- có --> OK
  TY -- không --> CT{"long chứa nguyên<br/>các từ của short?"}
  CT -- không --> NO["Tên không khớp"]
  CT -- có --> DW{"short còn ít nhất 2 chữ riêng,<br/>hoặc hai bên cùng số nhà?"}
  DW -- không --> NO
  DW -- có --> EX{"Phần dư ra của long<br/>có chữ số?"}
  EX -- có --> NO
  EX -- không --> OK
```

| Luật | Lý do | Ví dụ khớp | Ví dụ không khớp |
|---|---|---|---|
| Khoá bằng nhau | Trường hợp thường gặp nhất | "Nhà hàng Tầm Vị" và "Tầm Vị" | |
| Bỏ qua 1 lỗi chính tả ở tên dài (từ 10 ký tự) | Người nhập gõ sai | "Phở 10 Lý Quố Sư" và "Pho 10 Ly Quoc Su" | |
| ... nhưng chữ số phải giống hệt | Số trong tên thường là địa chỉ | | "74 Train Street" và "76 Train Street": 4 quán cà phê khác nhau ở phố đường tàu |
| "Tên này chứa tên kia" chỉ tính khi tên ngắn còn ít nhất 2 chữ riêng | Một chữ chung chung khớp với quá nhiều quán | "Little Hanoi" và "Little Hanoi Restaurant" | "The Coffee House" (`house`) và "Gogi House". "King Cafe" và "King Pirates" |
| ... hoặc hai bên cùng số nhà | Cùng số nhà là bằng chứng mạnh | "Quán Ăn Ngon" và "Quán Ăn Ngon - Phan Bội Châu", cùng số 18. "Bun Cha Ta Hanoi" và "Bún Chả Ta", cùng số 21 | |
| Phần dư ra có chữ số thì là chi nhánh | Chuỗi đánh số chi nhánh | | "Hoa Sen" và "Hoa Sen 2". "TẾT BAR" và "TẾT BAR 2" |

### 7.6. Ngưỡng khoảng cách

| Trường hợp | Ngưỡng | Lý do |
|---|---|---|
| Mặc định | **100 m** | Toạ độ Wikivoyage hay lệch vài chục mét so với OSM (Tầm Vị lệch khoảng 78 m) |
| Tên chỉ gồm tên món ("Bún Chả", "Phở") | **30 m** | Quán vỉa hè cùng tên món đứng gần nhau là chuyện thường |
| Quán chuỗi, và hai bên **không** cùng số nhà | **30 m** | Một quán vẽ trùng thường lệch vài mét đến khoảng 20 m. Chuỗi có thể có hai chi nhánh thật cách nhau 30–50 m |
| Quán chuỗi, hai bên **cùng** số nhà | **100 m** | Cùng số nhà là bằng chứng mạnh nhất của một quán |

**Quán chuỗi** là quán có tag `brand` trên OSM, hoặc khoá tên xuất hiện ở ít nhất 3 điểm OSM. Lần
này có 108 khoá như vậy (kfc, highlands, pizza hut, cong, starbucks, phuc long…).

Kết quả thật:

| Cặp | Cách nhau | Kết quả |
|---|---|---|
| Pizza Hut | 33 m | 2 chi nhánh |
| The Coffee House | 49 m | 2 chi nhánh |
| Highlands Coffee | 22 m | Gộp: vẽ trùng |
| Starbucks | 17 m | Gộp |
| Cộng Cà Phê | 7 m | Gộp |
| Cà Phê Vân, cùng số 104D | 67 m | Gộp: "van" có ở 3 nơi nên bị coi là chuỗi, nhưng cùng số nhà nên ngưỡng về lại 100 m |

### 7.7. Gom nhóm

Một quán có thể bị trùng hơn 2 lần, nên các cặp được gom thành nhóm bằng **union-find**:

1. Sắp các cặp "một quán" theo khoảng cách, **gần nhất trước**.
2. Lần lượt nối hai nhóm của mỗi cặp.
3. Luật riêng cho Wikivoyage: **hai bài Wikivoyage chỉ được chung nhóm khi cả hai có số nhà và số
   nhà giống nhau.** Như vậy hai bài chỉ giống tên một điểm OSM không bị dồn vào cùng một quán.
   Vì xét cặp gần trước, điểm OSM nhận bài gần nó nhất.

```mermaid
flowchart LR
  subgraph G1["Một quán: Little Hanoi, 16 Hàng Bè"]
    W1["Wikivoyage<br/>Little Hanoi<br/>16 Hàng Bè"]
    W2["Wikivoyage<br/>Little Hanoi<br/>16 Hàng Bè, mục khác"]
    O1["OSM<br/>Little Hanoi"]
    W1 --- O1
    W2 --- O1
  end
  subgraph G2["Nếu hai bài khác số nhà"]
    W3["Wikivoyage, số 12"] --- O2["OSM"]
    W4["Wikivoyage, số 40"] -. không nối .- O2
  end
```

Wikivoyage có viết Little Hanoi hai lần, dưới hai mục khác nhau, đều ghi 16 Hàng Bè và cách nhau
13 m. Đó là một quán, nên gộp thành một.

### 7.8. Hợp thông tin của một nhóm

Hàm `combine()`. Bản ghi **dẫn** là bản ghi OSM có nhiều tag nhất. `id`, `name`, `kind`, `location`
lấy theo bản ghi dẫn. Các trường còn lại lấy giá trị đầu tiên không rỗng theo thứ tự ưu tiên sau:

| Trường | Ưu tiên | Lý do |
|---|---|---|
| `address`, `hoursText`, `phone`, `website`, `vegetarian` | OSM trước, rồi Wikivoyage | OSM có cấu trúc và được sửa thường xuyên hơn |
| `priceText`, `summary` | Wikivoyage trước, rồi OSM | OSM gần như không có giá và mô tả |
| `nameEn` | `name:en` của OSM; không có thì tên Wikivoyage nếu khác tên OSM | Tên Wikivoyage là tên người viết cho khách nước ngoài |
| `cuisineTags` | Gộp tất cả, bỏ trùng | |
| `headings` | Của bài Wikivoyage | Dùng cho mức giá dự phòng |
| `provenance` | **Tất cả** bản ghi trong nhóm | Không mất nguồn nào |

Thêm `hoursSource`: nguồn đã cho giờ mở cửa. Bước chuẩn hoá cần biết để đọc đúng cú pháp.

## 8. Bước 6: Chuẩn hoá

[steps/normalize.mjs](../scripts/data/steps/normalize.mjs) biến mỗi bản ghi đã gộp thành một quán
đúng 20 trường của schema.

### 8.1. Loại quán (`kind`)

| Từ nguồn | Thành |
|---|---|
| OSM `restaurant`, `cafe`, `fast_food`, `bar`, `pub`, `food_court`, `ice_cream` | Restaurant, Café, Fast food, Bar, Pub, Food court, Ice cream |
| Wikivoyage `eat` | Restaurant |
| Wikivoyage `drink` | Café nếu tên có coffee / cafe / café / cà phê / ca phe / tea; còn lại là Bar |

Kết quả: Restaurant 1.250, Café 992, Fast food 237, Bar 120, Pub 41, Ice cream 28, Food court 11.

### 8.2. Nhóm món (`cuisine`)

Nhóm món chính là các chip lọc trên trang Eats.

```mermaid
flowchart TD
  A["Tên quán, tên tiếng Anh,<br/>tag cuisine của OSM, loại quán"] --> B["Tìm các nhóm khớp:<br/>1. từ trong tên, đúng nguyên từ<br/>2. tag cuisine<br/>3. diet:vegetarian=only → Vegetarian"]
  B --> C{"Có nhóm nào?"}
  C -- có --> D["Chọn nhóm cụ thể nhất<br/>theo thứ tự ưu tiên"]
  C -- không --> E{"Loại quán"}
  E -- "cafe" --> F["Coffee"]
  E -- "ice_cream" --> G["Desserts"]
  E -- "bar, pub, drink" --> H["Bars"]
  E -- "còn lại" --> I["Other"]
```

**Thứ tự ưu tiên**, cụ thể nhất trước: Phở, Bún chả, Bánh mì, Sticky rice, Hotpot, Seafood,
Grill & BBQ, Vegetarian, Noodles, Home cooking, Japanese, Korean, Chinese, Asian, Western,
Desserts, Tea & juice, Coffee, Beer & snacks, Bars, Vietnamese, Other.

Ví dụ: quán tên "Phở Thìn" có tag `cuisine=vietnamese` khớp cả Phở và Vietnamese → chọn **Phở**.
"Bún Chả Hương Liên" khớp cả Bún chả (cụm "bún chả") và Noodles (chữ "bún") → chọn **Bún chả**.

**Tìm theo nguyên từ, có phân biệt dấu:** "Phố Huế" không bị xếp vào Phở, vì "phố" khác "phở".
`\b` của JavaScript chỉ hiểu chữ ASCII, nên `wordsPattern()` tự kiểm tra ranh giới chữ Unicode.
Mỗi nhóm có cả từ có dấu, không dấu và tiếng Anh ("bánh mì", "banh mi", "bánh mỳ").

Kết quả: Coffee 899, Other 483, Western 183, Vietnamese 146, Bars 117, Phở 108…

Có 483 quán "Other": 411 Restaurant, 68 Fast food, 4 Food court. Đó là quán không có tag `cuisine`
và tên không chứa từ chỉ món nào. Pipeline **không đoán**.

### 8.3. Khu vực (`area`) và quận (`district`)

```mermaid
flowchart TD
  P["Toạ độ quán"] --> D["district = quận cũ chứa điểm đó<br/>kiểm tra điểm trong đa giác"]
  P --> L{"Nằm trong bán kính<br/>của một địa danh?"}
  L -- "có, một hoặc nhiều" --> N["area = địa danh gần nhất"]
  L -- không --> Q["area = district"]
```

| Địa danh (trong [landmarks.js](../sites/eats/js/domain/landmarks.js)) | Tên khu vực | Bán kính |
|---|---|---|
| old-quarter | Old Quarter | 700 m |
| lake | Hoàn Kiếm Lake | 450 m |
| french-quarter | French Quarter | 600 m |
| temple-of-literature | Temple of Literature | 500 m |
| mausoleum | Ba Đình | 700 m |
| west-lake | West Lake | 1.200 m |

`area` là tên khách du lịch hiểu ("Old Quarter"), dùng cho chip lọc. `district` là quận hành chính
cũ, luôn có nếu lấy được ranh giới.

**Kiểm tra điểm trong đa giác:** ranh giới quận trên OSM là nhiều đoạn đường viền rời, không theo
thứ tự. `insideLines()` kẻ một tia từ điểm sang phía đông và đếm số lần cắt các đoạn: lẻ là ở
trong, chẵn là ở ngoài. Cách này không cần nối các đoạn thành vòng kín.

Kết quả: mọi quán đều có `area` và `district`.

### 8.4. Giờ mở cửa (`hours`)

[steps/opening-hours.mjs](../scripts/data/steps/opening-hours.mjs). Đọc chữ thành giờ của từng ngày:

```json
{ "mon": [["11:00","14:30"], ["17:00","21:30"]], "tue": [...], ..., "sun": [] }
```

- `[]` là ngày đó đóng cửa.
- Giờ đóng nhỏ hơn giờ mở (`["18:00","02:00"]`) là **mở qua nửa đêm**.
- Nửa đêm làm giờ đóng được ghi là `"24:00"`.
- **Không đọc được thì `hours: null`**, và câu gốc vẫn nằm trong `hoursText`.

```mermaid
flowchart TD
  T["hoursText"] --> S{"Giờ lấy từ đâu?<br/>hoursSource"}
  S -- Wikivoyage --> E["fromEnglish: tiếng Anh → cú pháp OSM"] --> PA["parseOpeningHours<br/>chế độ cộng dồn"]
  S -- OSM --> PO["parseOpeningHours"]
  PO --> R{"Đọc được?"}
  R -- được --> OUT["hours"]
  R -- không --> E2["Thử fromEnglish<br/>có người vẽ OSM viết tiếng Anh"] --> PO2["parseOpeningHours"] --> OUT2["hours hoặc null"]
  PA --> OUT2
```

**Cú pháp OSM đọc được:**

| Chữ gốc | Kết quả |
|---|---|
| `24/7` | Mọi ngày `00:00–24:00` |
| `Mo-Su 07:00-23:00` | Mọi ngày 07:00–23:00 |
| `Mo-Sa 07:00-19:00; Su off` | T2–T7 07:00–19:00, CN đóng |
| `Mo-Su 11:00-14:30, 17:00-21:30` | Hai ca mỗi ngày |
| `Su-Fr 07:00-20:00, Sa 07:00-18:00` | Dấu phẩy đứng sau giờ và trước ngày là sang luật mới |
| `Fr-Tu 10:00-22:00` | Vòng qua cuối tuần: T6, T7, CN, T2, T3 |
| `Mo-Su 18:00-02:00` | Mở qua nửa đêm |
| `Mo-Su 06:00-00:00` | Đóng lúc `24:00` |
| Luật chỉ có `PH` (ngày lễ) | Bỏ qua luật đó; ngày lễ chưa được mô hình hoá |

Trong cú pháp OSM, luật sau **thay** luật trước cho những ngày nó nhắc tới.

**Tiếng Anh của Wikivoyage** (`fromEnglish`) được đổi sang cú pháp OSM trước:

| Chữ gốc | Sau khi đổi |
|---|---|
| `Daily 11:00-14:00, 17:00-21:00` | `Mo-Su 11:00-14:00, 17:00-21:00` |
| `Lunch: Fri Sat 11:30–14:30; dinner: Tue-Sat 18:00–23:00` | `Fr,Sa 11:30-14:30; Tu-Sa 18:00-23:00` |
| `Monday-Sunday, 07:00-22:00` | `Mo-Su 07:00-22:00` |

Với Wikivoyage, luật sau **cộng thêm** vào ngày đó thay vì thay thế. Ví dụ "trưa T6, T7 + tối
T3–T7" thì T6 có cả ca trưa lẫn ca tối. Riêng `off` / `closed` thì vẫn xoá cả ngày.

**9 chuỗi không đọc được, giữ nguyên chữ gốc:** `-23:00`, `17:00+`, `24/7 08:30-22:30`,
`We 00:31:18:31`, `From 9 A.M to 11 P.M everyday`, `Su-Sa 오후 3:00-오전 1:00`, câu tiếng Việt
"Giờ mở cửa: 07:00 - 23:00…". Đoán những chuỗi này dễ sai (`24/7 08:30-22:30` là 24/7 hay
08:30–22:30?), nên để `null`.

Kết quả: 526 quán đọc được giờ, 9 quán có chữ gốc nhưng không đọc được, 2.144 quán nguồn không
có giờ.

### 8.5. Mức giá (`priceLevel`)

[steps/price.mjs](../scripts/data/steps/price.mjs). Lấy **số tiền nhỏ nhất** trong `priceText`
(số tiền tối thiểu khách sẽ trả) rồi xếp mức:

| Giá thấp nhất | Mức | Trang hiện |
|---|---|---|
| dưới 100.000 đ | 1 | đ |
| dưới 300.000 đ | 2 | đđ |
| dưới 700.000 đ | 3 | đđđ |
| từ 700.000 đ | 4 | đđđđ |

**Cách tìm số tiền**, theo thứ tự (phần nào đã đọc thì không đọc lại):

| Dạng | Ví dụ | Đọc được |
|---|---|---|
| Khoảng có `k` ở số sau | `180-200k`, `195K to 490K` | 180.000 và 200.000; 195.000 và 490.000 |
| Khoảng có `,000` ở số sau | `40-60,000 dong` | 40.000 và 60.000 |
| Một số có `k` | `from 150k` | 150.000 |
| Số thường từ 1.000 trở lên | `80,000 dong` | 80.000 |
| **Không** tính | `(Aug 2021)`, `10-course` | Năm 19xx/20xx và số nhỏ không phải tiền |

**Không có giá thì dùng mục Wikivoyage:** Budget → 1, Mid-range → 2, Splurge → 3. Đó là cách
chính người viết Wikivoyage xếp hạng quán. Không có cả hai thì `null`.

Ví dụ thật: `200-300k dong per person` → 200.000 → mức 2. `Mains from 195K to 490K dong (Aug 2021)`
→ 195.000 (năm 2021 bị bỏ qua) → mức 2.

Kết quả: 32 quán có mức giá.

### 8.6. Địa chỉ (`address`, `nearStreet`)

[steps/address.mjs](../scripts/data/steps/address.mjs), thêm 17/12. Người vẽ OSM viết địa chỉ đủ
kiểu: `9 Hang Voi St. (2nd Floor)`, `12 Hàng Gà, Hoàn Kiếm, Hà Nội, Việt Nam`, `54 P. Lieu Giai`,
số điện thoại gõ nhầm vào ô số nhà. `tidyAddress()` đưa về một dạng, **chỉ bỏ chữ hoặc trả lại cách
viết của một con phố có thật gần quán**, không tự thêm gì:

| Việc | Ví dụ |
|---|---|
| Bỏ thành phố, nước, mã bưu chính và quận ở cuối (quận đã hiện bên cạnh) | `12 Hàng Gà, Hoàn Kiếm, Hà Nội, Việt Nam` → `12 Hàng Gà` |
| Bỏ "St." / "Street"; "Lane 5" → "Ngõ 5"; "P." → "Phố"; "Đ." → "Đường" | `20 Trang Tien Street` → `20 Tràng Tiền` |
| Bỏ số điện thoại lẫn vào | `+84824381983 Phố Hoàng Đạo Thúy` → `Phố Hoàng Đạo Thúy` |
| Viết hoa "ngõ/ngách/phố/đường/số" | `số 1, ngõ 32 Chùa Láng` → `Số 1, Ngõ 32 Chùa Láng` |
| Trả dấu cho tên phố gõ không dấu / chữ thường, theo các phố OSM trong 150 m quanh quán | `Giai Phong` → `Giải Phóng`, `5 trần kim xuyến` → `5 Trần Kim Xuyến` |

Chữ đã có dấu thì giữ nguyên. Tên trùng với một phố khác cũng không bị khớp nhầm: "Đường Thanh
Niên" không thành "Đường Thành" (có phố tên "Phố Đường Thành"). Tên phố lấy từ nguồn thứ tư,
[sources/osm-streets.mjs](../scripts/data/sources/osm-streets.mjs): các đường có tên trong 60 m
quanh quán (Overpass `around`), chỉ giữ tên, loại đường và hình.

Quán không có địa chỉ được `nearStreet`: tên phố hoặc ngõ gần nhất trong 40 m (đường nội khu, lối đi
bộ tính xa thêm 15 m để ưu tiên phố chính). Trang ghi "Near Phố Chùa Láng", chi tiết ghi "No house
number listed. On or just off …", và "Open in Google Maps" tìm theo tên quán + phố + quận thay vì
chỉ thả ghim vào toạ độ.

### 8.7. Ngoài trời (`setting`, 24/12)

Cho [lịch trình biết lo](living-itinerary.md): quán ngoài trời thì mưa mới là rủi ro. Chỉ ghi
`"setting": "outdoor"` khi thẻ OSM nói **rõ** ([sources/osm.mjs](../scripts/data/sources/osm.mjs)
`settingOf`), còn lại **bỏ trống** (không biết). **Không bao giờ** ghi `"indoor"`.

| Thẻ OSM | `setting` |
|---|---|
| `street_vendor=yes` | `outdoor` |
| `indoor_seating=no` và `outdoor_seating` = `yes` / `sidewalk` / `terrace` / `veranda` | `outdoor` (chỉ có chỗ ngồi ngoài) |
| `outdoor_seating=yes` một mình | không biết: quán có cả ghế trong nhà |
| `indoor_seating=no, outdoor_seating=no` (vd Mixue) | không biết: quầy mang đi, không phải chỗ ngồi ngoài |
| tên có "vỉa hè" | không biết: "Chay Vỉa Hè" (Tây Hồ) được gắn `indoor_seating=yes, outdoor_seating=no` |

Trong bản gốc 17/12 (3.395 phần tử): `outdoor_seating=yes` 157, `no` 74, `sidewalk|terrace|veranda`
4; `indoor_seating=yes` 43, `no` 2; `street_vendor=yes` 3. Kết quả: **4 quán** (Bánh Mỳ Patê ở phố
cổ, Bún cá rô đồng Hải Dương ở Cầu Giấy, Bún chả que tre ở Tây Hồ: bán rong; Tuhu Bread ở Thanh
Xuân: chỉ ghế ngoài). Ít, và nói thẳng: cờ này trung thực, không rộng. Quán không rõ thì trang
không báo mưa và `search_eateries noOutdoor` vẫn giữ nó.

Dựng lại 24/12 bằng `npm run data -- --offline --out=data/build/eateries.json` từ các bản gốc
17/12 (cần cả `osm-streets-2026-12-17.json`): trước khi thêm trường, file dựng lại **giống hệt**
file đã commit; sau khi thêm, chỉ khác đúng 4 trường `setting`.

### 8.8. Các trường còn lại

- `location`: làm tròn 6 chữ số thập phân (khoảng 10 cm), cho file nhỏ hơn.
- `sources`: lấy từ `provenance`. `lastedit` chỉ giữ khi có (Wikivoyage).
- Các trường chỉ dùng trong pipeline (`houseNumber`, `street`, `brand`, `tagCount`, `headings`,
  `closed`…) không ghi ra file.

## 9. Bước 7–8: Kiểm tra và ghi file

### Kiểm tra

[schema/eatery.schema.json](../scripts/data/schema/eatery.schema.json) +
[steps/validate.mjs](../scripts/data/steps/validate.mjs). Validator tự viết, chỉ hỗ trợ phần JSON
Schema mà file schema dùng, nên không cần thư viện.

- Đủ **20 trường**. Trường không có giá trị phải là `null`, không được thiếu.
- `id` dạng `osm-node-123` / `osm-way-123` / `osm-relation-123` / `wv-ten-quan`.
- `kind` thuộc 7 giá trị. `priceLevel` từ 1 đến 4 hoặc `null`.
- Toạ độ trong khung Hà Nội: vĩ độ 20,9–21,2, kinh độ 105,7–106,0.
- Giờ dạng `HH:MM` từ `00:00` đến `23:59`, hoặc `24:00`. Có đủ 7 ngày.
- `vegetarian` thuộc `only` / `yes` / `some` / `no` / `null`.
- `setting`, nếu có, chỉ là `outdoor` (trường tuỳ chọn, ngoài 20 trường bắt buộc).
- Mỗi nguồn có `name`, `ref`, `url` (https), `license` (ODbL-1.0 hoặc CC-BY-SA-4.0).

Quán sai schema **không được ghi**. Báo cáo in số lượng và lý do của 10 quán đầu tiên. Lần này 0
quán sai.

### Ghi file

```json
{"source":{
 "name": "OpenStreetMap and Wikivoyage",
 "sample": false,
 "license": "ODbL-1.0",
 "fetchedAt": "2026-12-16",
 "attribution": [
  { "name": "OpenStreetMap", "text": "© OpenStreetMap contributors", "license": "ODbL-1.0", "url": "https://www.openstreetmap.org/copyright", "fetchedAt": "2026-12-16" },
  { "name": "Wikivoyage", "text": "Wikivoyage contributors, Hanoi (Eat, Drink)", "license": "CC-BY-SA-4.0", "url": "https://en.wikivoyage.org/w/index.php?title=Hanoi&oldid=5451557", "fetchedAt": "2026-12-16" }
 ],
 "note": "Real places, built by scripts/data/run.mjs. Values a source does not give are null, never guessed. ..."
},
"items":[
{"id":"osm-node-100…", ...},
{"id":"osm-node-101…", ...}
]}
```

- `fetchedAt` của cả file là ngày **cũ nhất** trong các nguồn, để không làm dữ liệu trông mới hơn
  thực tế.
- Quán được sắp theo `id` và **mỗi quán một dòng**. Lần chạy sau dữ liệu đổi ở quán nào thì `git
  diff` chỉ hiện đúng dòng đó.
- Giấy phép: file là dữ liệu dẫn xuất từ OSM nên theo **ODbL 1.0**. Mô tả lấy từ Wikivoyage giữ
  **CC BY-SA 4.0**, kèm link về đúng phiên bản trang.

## 10. Báo cáo mỗi lần chạy

Lần chạy 16/12 (`--offline`):

```
── report ──────────────────────────────────────────
parsed      osm 3394 · wikivoyage 51
dropped     osm: no name 693 · osm: marked closed 1 · wikivoyage: no coordinates 15
merged      Wikivoyage listings joined to OSM places 18 · OSM doubles folded 39
invalid     0
written     2679 places → sites/eats/data/eateries.json
hours       read 526 · text kept but not read 9 · none 2144
price       32 with a level · summary 35
cuisine     Coffee 899 · Other 483 · Western 183 · Vietnamese 146 · Bars 117 · Phở 108 · …
area        Old Quarter 421 · Hai Bà Trưng 349 · Cầu Giấy 296 · Hoàn Kiếm 274 · …
vs before   +0 new · −0 gone · 0 changed hours
```

Dòng `vs before` so với file đang có ở chỗ ghi ra (nếu file đó không phải dữ liệu mẫu): bao nhiêu
quán mới, bao nhiêu quán biến mất, bao nhiêu quán đổi giờ. Số nhảy bất thường (ví dụ mất 500 quán)
là dấu hiệu nguồn có vấn đề, cần xem trước khi dùng.

**Độ phủ của 2.679 quán:**

| Trường | Số quán có | Tỉ lệ |
|---|---|---|
| Nhóm món khác "Other" | 2.196 | 82% |
| Địa chỉ | 1.544 | 58% |
| Giờ mở cửa | 526 | 20% |
| Điện thoại | 488 | 18% |
| Tên tiếng Anh | 328 | 12% |
| Website | 263 | 10% |
| Thông tin chay | 74 | 3% |
| Mô tả | 35 | 1% |
| Mức giá | 32 | 1% |

## 11. Ví dụ đi hết pipeline: Tầm Vị

**Bản gốc OSM** (node 11218013237):

```json
{ "type": "node", "id": 11218013237, "lat": 21.0287751, "lon": 105.8394545,
  "tags": { "name": "Nhà hàng Tầm Vị", "amenity": "restaurant", "cuisine": "vietnamese",
            "addr:housenumber": "4", "addr:street": "Phố Yên Thế",
            "opening_hours": "Mo-Su 11:00-14:30, 17:00-21:30", "contact:facebook": "nhahangtamvi" } }
```

**Bài Wikivoyage sau khi đọc** (rút gọn):

```json
{ "source": "wikivoyage", "name": "Tầm Vị", "kind": "eat",
  "location": { "lat": 21.02946, "lng": 105.8396 },
  "address": "4B Yên Thế St, Ba Đình", "houseNumber": "4B",
  "hoursText": "Daily 11:00-14:00, 17:00-21:00", "priceText": "200-300k dong per person",
  "summary": "Vietnamese restaurant in well-preserved heritage villa, …",
  "phone": "+84 966 323 131", "website": "https://www.facebook.com/nhahangtamvi/",
  "headings": ["Eat", "Mid-range", "Outside the city center"], "lastedit": "2025-03-06" }
```

**Từng bước:**

```mermaid
flowchart TD
  A["OSM: Nhà hàng Tầm Vị<br/>số 4, giờ, không có điện thoại"] --> F1["Lọc: có tên, có toạ độ → giữ"]
  B["Wikivoyage: Tầm Vị<br/>số 4B, giá, mô tả, điện thoại"] --> F2["Lọc: có tên, có toạ độ → giữ"]
  F1 --> M{"Gộp?"}
  F2 --> M
  M --> M1["Khoá tên: tam vi = tam vi ✓<br/>Số nhà: 4 và 4B → cùng là 4 ✓<br/>Không phải chuỗi, tên có 2 chữ riêng → ngưỡng 100 m<br/>Cách nhau khoảng 78 m ✓"]
  M1 --> C["Hợp thông tin<br/>OSM dẫn: tên, toạ độ, địa chỉ, giờ<br/>Wikivoyage: giá, mô tả, điện thoại, website"]
  C --> N["Chuẩn hoá<br/>Restaurant · Vietnamese<br/>cách Văn Miếu dưới 500 m → Temple of Literature<br/>quận Ba Đình<br/>giá thấp nhất 200.000 đ → mức 2"]
  N --> V["Schema ✓ → ghi file"]
```

1. **Lọc:** cả hai có tên và toạ độ, chưa đóng cửa, nên được giữ.
2. **Gộp:**
   - Khoá tên đều là `tam vi` ("Nhà hàng" là từ chung).
   - Không mâu thuẫn: số nhà `4` và `4B` có cùng phần số. Không so tên đường hay điện thoại vì
     một bên là Wikivoyage.
   - Không phải chuỗi, tên còn 2 chữ riêng, nên ngưỡng là 100 m. Hai điểm cách nhau khoảng 78 m.
   - → Một quán.
3. **Hợp thông tin:**
   - OSM dẫn, vì là nguồn OSM. `id`, `name`, toạ độ, địa chỉ, giờ lấy từ OSM.
   - OSM không có điện thoại và website, nên lấy từ Wikivoyage.
   - Giá và mô tả lấy từ Wikivoyage.
   - `nameEn` lấy tên Wikivoyage "Tầm Vị", vì OSM không có `name:en`.
4. **Chuẩn hoá:**
   - Loại quán: `restaurant` → Restaurant.
   - Nhóm món: tên không có từ chỉ món, tag `vietnamese` → Vietnamese.
   - Khu vực: điểm nằm trong bán kính 500 m của Văn Miếu → Temple of Literature. Quận: Ba Đình.
   - Giờ: lấy từ OSM `Mo-Su 11:00-14:30, 17:00-21:30` → hai ca mỗi ngày. Giờ của Wikivoyage
     (11:00–14:00, 17:00–21:00) bị bỏ qua vì OSM được ưu tiên.
   - Giá: `200-300k` → 200.000 → mức 2.
5. **Kết quả** (rút gọn):

```json
{ "id": "osm-node-11218013237", "name": "Nhà hàng Tầm Vị", "nameEn": "Tầm Vị",
  "kind": "Restaurant", "cuisine": "Vietnamese", "cuisineTags": ["vietnamese"],
  "area": "Temple of Literature", "district": "Ba Đình", "address": "4 Phố Yên Thế",
  "location": { "lat": 21.028775, "lng": 105.839455 },
  "hours": { "mon": [["11:00","14:30"],["17:00","21:30"]], "...": "giống nhau cả 7 ngày" },
  "hoursText": "Mo-Su 11:00-14:30, 17:00-21:30",
  "priceLevel": 2, "priceText": "200-300k dong per person",
  "summary": "Vietnamese restaurant in well-preserved heritage villa, …",
  "phone": "+84 966 323 131", "website": "https://www.facebook.com/nhahangtamvi/", "vegetarian": null,
  "sources": [
    { "name": "OpenStreetMap", "ref": "node/11218013237", "url": "https://www.openstreetmap.org/node/11218013237", "license": "ODbL-1.0" },
    { "name": "Wikivoyage", "ref": "Hanoi#Eat/Tầm Vị", "url": "https://en.wikivoyage.org/w/index.php?title=Hanoi&oldid=5451557", "license": "CC-BY-SA-4.0", "lastedit": "2025-03-06" } ] }
```

## 12. Test

`npm test` chạy toàn bộ test của repo (60 test, tất cả đều qua ngày 16/12). Phần của pipeline:

- [tests/data-steps.test.mjs](../tests/data-steps.test.mjs): các bước nhỏ, với dữ liệu cố định:
  - giờ: cú pháp OSM, tiếng Anh, qua nửa đêm, vòng qua cuối tuần, `24/7`, cộng dồn, `closed` xoá
    cả ngày, chuỗi lạ trả `null`;
  - giá: khoảng `k`, `40-60,000`, bỏ năm và số món, mục Budget / Mid-range;
  - nhóm món: "Phố" không thành "Phở", từ trong tên thắng tag chung;
  - khu vực, lọc, schema, bỏ dấu.
- [tests/data-sources.test.mjs](../tests/data-sources.test.mjs): đọc nguồn, gọi mạng, gộp và chuẩn hoá:
  - đọc Overpass JSON và wikitext mẫu: template lồng nhau, mục Budget / Mid-range, số nhà không lặp;
  - gọi lại khi server bận, không nhận trang lỗi HTML hay JSON có `remark` báo lỗi;
  - gộp: mỗi luật có một test dựng từ **ca thật**: Little Hanoi, Bánh Mì 25, Tầm Vị, Thủy Tạ,
    Train Street, The Coffee House, Hoa Sen 2, Chả Cá Thăng Long 6B/2D, Pizza Hut 33 m, Highlands
    22 m, Cà Phê Vân 104D;
  - mọi quán sau chuẩn hoá đều khớp schema, trường không biết giữ `null`.

Sửa luật gộp thì thêm test cho ca vừa gặp, rồi chạy lại pipeline và so dòng `merged` trong báo cáo.

## 13. Giới hạn đã biết và việc tiếp theo

**Giới hạn đã chấp nhận:**

- Hai chi nhánh của một chuỗi cách nhau dưới 30 m, cùng loại quán và đều không có địa chỉ thì vẫn
  bị gộp. Không có dữ liệu nào để phân biệt. Hiếm gặp, và nếu có thì chỉ mất một ghim nằm sát ghim
  còn lại.
- Tên phổ biến bị coi nhầm là chuỗi chỉ phải chịu ngưỡng 30 m, tức chặt hơn. Lỗi theo hướng an
  toàn: thừa ghim chứ không mất quán.
- Phở Cuốn Hương Mai số 25 và số 27 đang là hai quán. Có thể là một quán chiếm hai số nhà, nhưng
  không đủ bằng chứng để gộp.
- Ngày lễ (`PH`) chưa được mô hình hoá.
- Độ phủ thấp ở giờ (20%), giá (1%) và mô tả (1%). Đó là giới hạn của nguồn mở. Pipeline không bù
  bằng cách đoán.
- Bài Wikivoyage phần lớn sửa lần cuối 2021–2025, quán có thể đã đổi. `lastedit` được giữ để
  giao diện có thể nói rõ.

**Việc tiếp theo:**

- **17/12:** giao diện Eats cho dữ liệu thật: gom ghim, "Xem thêm", trang chi tiết không có đặt
  bàn, mức giá đ–đđđđ, xử lý giờ qua nửa đêm và trường `null`, ghi nguồn ODbL / CC BY-SA. Sau đó
  ghi thẳng vào `sites/eats/data/eateries.json`.
- Thêm file LICENSE: code MIT, dữ liệu ODbL.
- Nếu còn thời gian:
  - GitHub Action chạy hằng tuần, có thay đổi thì mở Pull Request kèm báo cáo, không tự đẩy lên `main`;
  - ~~pipeline tương tự cho điểm tham quan của Footsteps (Wikidata + OSM)~~: xong 21/12, xem [data-pipeline-footsteps.md](data-pipeline-footsteps.md);
  - ngày lễ Việt Nam.

