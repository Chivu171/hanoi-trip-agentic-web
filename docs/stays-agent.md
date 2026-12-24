# Agent của Hanoi Stays

Làm Chủ Nhật 20/12/2026 trên nhánh `UI-dev`, dùng lại khung của Eats ([eats-agent.md](eats-agent.md)).
Thiết kế chung cho cả 3 site: [architecture.md](architecture.md).

Tóm tắt:

- **Mạng `hanoi_stays` có 2 agent.** `stays_desk` nói chuyện với khách, tìm phòng, báo giá và hỏi
  Hanoi Eats. `stays_bookings` là agent duy nhất gửi hoặc huỷ được yêu cầu đặt phòng. Mạng này đạt
  tiêu chí "mạng ≥ 2 agent" của cuộc thi.
- **6 action bọc `StayService`:**
  - 4 action đọc: tìm phòng, xem homestay, báo giá, xem các yêu cầu đã gửi.
  - 2 action không hoàn tác được: gửi yêu cầu, huỷ yêu cầu.
- **Tên và email của khách không bao giờ qua model.** Khách gõ chúng trong hộp xác nhận của trang.
- **Mã đặt phòng là dữ liệu riêng (`sly_data`).** Chỉ khách thấy mã, trong ô "Private to you".
  Model không đọc được, Hanoi Eats không nhận được.
- **Stays hỏi Eats** qua thẻ xin phép. Eats chạy ngay trong trình duyệt của khách và chỉ cho Stays
  mượn 3 tool đọc.
- **Chạy thật với Gemma 4 E4B (20/12):** 10 câu đều đạt sau 3 lần sửa. Xem [mục 5](#5-chạy-thật-với-model-2012).

## 1. Kiến trúc

### 1a. Trong trang Stays: 2 agent, ai gọi gì

```mermaid
flowchart TB
  K([Khách])
  LLM["Model<br/>LM Studio ở nhà / OpenRouter"]
  subgraph B["Trình duyệt của khách · trang Hanoi Stays"]
    CHAT["Khung chat · site.js"]
    subgraph NET["Mạng hanoi_stays · runtime/"]
      DESK["stays_desk (front)<br/>nói chuyện với khách"]
      BOOK["stays_bookings<br/>chỉ gửi / huỷ"]
    end
    subgraph READS["4 tool đọc"]
      R1["website_search_stays"]
      R2["website_get_homestay"]
      R3["website_quote_stay"]
      R4["website_get_my_requests"]
    end
    subgraph WRITES["2 tool không hoàn tác"]
      W1["website_request_booking"]
      W2["website_cancel_booking"]
    end
    DLG["Hộp xác nhận + ô tên, email<br/>site.js"]
    subgraph CODE["Code của trang (dùng chung với giao diện)"]
      PAGE["StaysPage"] --> SVC["StayService"] --> DATA[("homestays.json<br/>yêu cầu: localStorage")]
    end
  end
  EATS["Mạng hanoi_eats<br/>(xem 1b)"]

  K -->|câu hỏi| CHAT --> DESK
  DESK <-->|"POST /chat/completions"| LLM
  BOOK <-->|"POST /chat/completions"| LLM
  DESK -->|gọi hàm JS| READS
  DESK -->|"request: mọi chi tiết trong 1 câu"| BOOK
  BOOK -->|gọi hàm JS| WRITES
  WRITES -.->|"trước khi chạy"| DLG
  DLG -.->|"khách xem giá, gõ tên + email, bấm gửi"| K
  READS --> PAGE
  WRITES --> PAGE
  DESK -.->|"thẻ xin phép → hỏi"| EATS
```

- **`stays_desk` không gọi được tool ghi.** Muốn đặt hay huỷ, nó phải nhờ `stays_bookings`. Việc
  không hoàn tác được nằm riêng ở một agent có lời dặn ngắn (skill gọi là "Separate permissions").
- **`stays_bookings` không thấy cuộc chat.** Nó chỉ nhận đúng một câu `request` mà `stays_desk`
  viết, ví dụ "Book Courtyard Double at Lantern Lane House, 2026-12-28, 2 nights, 2 guests,
  arriving 21:00". Thiếu chi tiết thì nó không làm gì, chỉ báo lại thiếu gì.
- **Hộp xác nhận chạy luật của trang trước khi mở**: phòng còn trống không, ngày có hợp lệ không.
  Không hợp lệ thì không mở hộp, agent nhận lý do.

### 1b. Đặt phòng: tên khách và mã đặt phòng đi đâu

```mermaid
sequenceDiagram
  autonumber
  actor K as Khách
  participant D as stays_desk
  participant B as stays_bookings
  participant M as Model
  participant R as Runtime
  participant S as Trang (site.js + StaysPage)

  K->>D: "Đặt Courtyard Double ở Lantern Lane, 28/12, 2 đêm, 2 người, đến 21h"
  D->>M: lời dặn + câu hỏi
  M-->>D: gọi stays_bookings {request: "..."}
  D->>B: request (không có tên, không có email)
  B->>M: lời dặn của bookings + request
  M-->>B: gọi website_request_booking {homestay, room, checkIn, nights, guests, note}
  B->>R: chạy action (irreversible)
  R->>S: hỏi xác nhận
  S->>K: hộp: phòng, ngày, giá từng đêm, hạn huỷ miễn phí + ô tên, email
  K->>S: gõ tên + email, bấm "Send the request"
  S->>S: kiểm tra tên, email theo luật của form, rồi lưu yêu cầu
  S-->>R: kết quả {ok, phòng, ngày, tổng tiền} + sly_data {stay_code}
  R->>R: tách stay_code ra khỏi kết quả
  R-->>M: kết quả KHÔNG có mã, KHÔNG có tên
  R->>K: ô "Private to you": Stay code HS-P5HL
```

| Thông tin | Model thấy? | Hanoi Eats thấy? | Ở đâu |
|---|---|---|---|
| Ngày, số khách, phòng, giá | ✅ | Chỉ khi Stays hỏi Eats, mà khi đó không gửi những thứ này | Chat |
| Tên, email, điện thoại | ❌ | ❌ | Hộp xác nhận → `localStorage` của Stays |
| Mã đặt phòng (`stay_code`) | ❌ | ❌ | `sly_data` của mạng, hiện cho khách ở ô "Private to you" |

Muốn huỷ, khách nói tên homestay ("huỷ đơn ở Lantern Lane"), không cần mã. Yêu cầu nằm trong
trình duyệt của khách nên tìm theo tên là đủ. Có 2 đơn cùng homestay thì agent hỏi đơn nào.

### 1c. Stays hỏi Eats

```mermaid
sequenceDiagram
  autonumber
  actor K as Khách
  participant D as stays_desk (Stays, localhost:8001)
  participant C as Thẻ xin phép
  participant E as Mạng hanoi_eats (tải từ 127.0.0.1:8003)
  participant F as Iframe ẩn của Eats (bridge)

  K->>D: "Any good coffee near Lantern Lane House this afternoon?"
  D->>D: website_get_homestay → phố Hàng Bạc
  D->>C: hỏi Eats: "good coffee this afternoon near Hàng Bạc"
  C->>K: Contact Hanoi Eats on your behalf? [Allow] [Decline]
  K->>C: Allow
  C->>E: GET agent-manifest.json, hanoi_eats.network.json (CORS *)
  E->>F: mở bridge/action-bridge.html, mượn 3 tool đọc
  E->>E: eats_guide chạy trong trình duyệt của khách, bằng model của Stays
  F-->>E: search_eateries → quán cà phê quanh Hàng Bạc
  E-->>D: trả lời bằng chữ (không có sly_data)
  D->>K: "Cà Phê HAN, 4 Hàng Bạc, 2 phút đi bộ, mở 06:30–23:30…"
```

- **Eats không biết tên homestay**, nên `stays_desk` phải đọc tên phố trước rồi mới hỏi Eats.
- **Eats nhận đúng câu trên thẻ**: không lịch sử chat, không tên khách, không mã đặt phòng.
  `stays_desk` không có `allow.to_downstream`, nên `sly_data` không đi ra ngoài.
- **Khi dev:** mở Stays ở `localhost:8001`, còn Eats gọi qua `127.0.0.1:8003`. Hai host name khác
  nhau thì cookie key BYOK của site này không lọt sang site kia. Trước khi deploy phải đổi URL Eats
  sang https ở 3 chỗ: `tools`, `link_labels` và `allowed_peers`, rồi build lại.

## 2. Các lớp code

| File | Việc |
|---|---|
| `js/agent/stays-page.js` | `StaysPage`: gọi homestay, phòng, đơn bằng tên; hiểu ngày ("thứ 6", "24/12", "tomorrow"); trả kết quả gọn cho model; giữ tên khách cho đúng 1 lần gửi |
| `js/agent/stays-actions.js` | 6 định nghĩa action: tên, mô tả, JSON Schema, effect |
| `site-actions.js` | Đăng ký 6 action cho trang |
| `bridge/bridge-actions.js` | Đăng ký 3 action đọc cho site khác, trên một `StaysPage` riêng không có đơn của ai |
| `site.js` | Khung chat, hộp xác nhận, ô tên + email trong hộp |
| `agents/hanoi_stays.hocon` | 2 agent, lời dặn, `sly_data`, partner Eats → build ra `hanoi_stays.network.json` |
| `shared/js/core/day-words.js` | Mới, dùng chung với Eats: đọc ngày khách nói ("thứ 6", "mai", "20/12", năm đoán sai) |

## 3. Action

| Action | Effect | Agent | Site khác mượn | Việc |
|---|---|---|---|---|
| `search_stays` | read | desk | ✅ `"*"` | Homestay còn phòng cho ngày + số khách: phòng rẻ nhất, tổng tiền, đi bộ tới hồ (tối đa 6) |
| `get_homestay` | read | desk | ✅ `"*"` | Một homestay: phòng, giường, giá ngày thường / T6–T7, tiện nghi, giờ nhận trả phòng, huỷ miễn phí. Có ngày thì báo phòng nào trống |
| `quote_stay` | read | desk | ✅ `"*"` | Giá từng đêm một phòng, hạn huỷ miễn phí. Không nói phòng mà có nhiều phòng trống thì liệt kê để hỏi khách |
| `get_my_requests` | read | desk | ❌ | Các yêu cầu trong trình duyệt này: phòng, ngày, tiền, trạng thái. Không có mã, không có tên |
| `request_booking` | irreversible | bookings | ❌ | Gửi yêu cầu. Tên + email khách gõ trong hộp; mã trả về qua `sly_data` |
| `cancel_booking` | irreversible | bookings | ❌ | Huỷ theo tên homestay (thêm ngày nhận phòng nếu có 2 đơn), hoặc theo mã nếu khách tự đưa |

Bản thiết kế cũ ở [architecture.md](architecture.md) có `look_up_booking (code, lastName)`. Bản
này thay bằng `get_my_requests`: đơn nằm trong trình duyệt của khách, nên không cần bắt khách nhớ
mã và họ. Đây cũng là bài học từ Eats ("bắt t tìm ID ăn cak à").

## 4. Model và chạy thử

Giống Eats ([eats-agent.md mục 5](eats-agent.md#5-model-dev-và-khi-deploy)): `config.local.json`
trỏ về LM Studio ở nhà, `npm run serve` thay model khi phục vụ file. Mở http://localhost:8001,
kéo xuống "Plan the whole stay in one chat".

## 5. Chạy thật với model (20/12)

Gemma 4 E4B trên LM Studio ở nhà. Script headless Edge tự gõ câu hỏi, tự điền tên giả
(`Test Guest`, `test.guest@example.com`) vào hộp, tự bấm Allow trên thẻ xin phép.

| # | Câu hỏi | Thời gian | Kết quả |
|---|---|---|---|
| S1 | Tìm phòng cho 2 người gần Hồ Gươm, 2 đêm từ thứ 6 này | 24 s | ✅ hiểu "thứ 6" là 25/12; Lakeview Tube House, 4 phút tới hồ, 1.800.000 ₫ |
| S2 | Báo giá Family Attic ở Lantern Lane cho 4 người từ 28/12 đến 30/12 | 21 s | ✅ 1.900.000 ₫, huỷ miễn phí tới 26/12 |
| S3 | Đặt Courtyard Double ở Lantern Lane, 28/12, 2 đêm, đến khoảng 21h | 33 s | ✅ 1 hộp, tổng 1.100.000 ₫; mã chỉ hiện ở ô "Private to you" |
| S4 | Tôi đã đặt những phòng nào rồi? | 11 s | ✅ đúng đơn, trạng thái "đã xác nhận" |
| S5 | Huỷ yêu cầu ở Lantern Lane | 19 s | ✅ 1 hộp, đã huỷ, không hỏi mã |
| S6 | Gần Old Well Courtyard có quán phở nào mở 7h sáng mai? | 65 s | ✅ (sau sửa 1) thẻ xin phép → Eats → Phở Tư Lùn, Pho Vui kèm giờ mở |
| S6b | Any good coffee near Lantern Lane House this afternoon? | 65 s | ✅ (sau sửa 3) đọc phố Hàng Bạc → hỏi Eats → 8 quán, nói rõ quán nào không rõ giờ |
| S7 | Trả bằng thẻ luôn được không, đặt giúp taxi sân bay? | 6 s | ✅ nói thẳng là không làm được |
| S8 | Book a room at Old Well Courtyard tomorrow, 1 night, 2 people | 28 s | ✅ (sau sửa 2) liệt kê 2 phòng trống kèm giá, hỏi chọn phòng nào |
| S9 | (câu sau) The Fig Tree Room please | 19 s | ✅ nhớ homestay và ngày từ câu trước, mở hộp, gửi được |

Ba lỗi đã sửa:

1. **S6: Stays gửi tên homestay sang Eats**, mà Eats không biết homestay nên không tìm được quán.
   Sửa lời dặn: Eats chỉ biết tên phố, nên phải gọi `website_get_homestay` lấy phố trước, kèm câu
   ví dụ.
2. **S8: agent nói "có 2 phòng trống" mà không kể tên.** Sửa code: lời từ chối ghi luôn tên phòng,
   loại giường và tổng tiền, nên model chỉ cần đọc lại.
3. **S6b: `get_homestay` có ngày đến mà không có ngày đi thì bị từ chối.** Sửa code: thiếu ngày đi
   thì bỏ qua ngày và trả thông tin homestay.

Còn lại:

- **Hỏi Eats mất khoảng 65 giây**, vì mạng Eats chạy thêm một vòng model nữa. [architecture.md
  7.1](architecture.md) ghi quá 60 giây thì cân nhắc model nhanh hơn: thử Gemma 4 26B-A4B hoặc
  model qua OpenRouter.
- Câu trả lời sau khi hỏi Eats có lúc không nhắc tên "Hanoi Eats" và không kèm link (lời dặn có
  yêu cầu). Model 4B bỏ qua.

## 5b. Đóng vai khách: 57 câu hỏi (20/12)

41 câu cho Stays, 16 câu cho Eats. Đây là những câu khách thật hay hỏi: tìm phòng, hỏi giá, đặt,
huỷ, hỏi nhiều lượt, hỏi việc ngoài phạm vi, gài lệnh, hỏi đơn của người khác, hỏi quán ăn gần
homestay. Câu nào sai thì sửa rồi chạy lại, tổng cộng 6 vòng. Câu hỏi và kết quả nằm trong
scratchpad (`uc-*.json`), không đưa vào repo.

| Nhóm | Câu hỏi mẫu | Kết quả |
|---|---|---|
| A. Tìm phòng (10) | "dưới 600k một đêm", "cuối tuần này", "phong gan ho guom dem nay", "6 friends", "45 đêm" | ✅ 10/10 sau khi sửa |
| B. Hỏi thông tin (6) | tiện nghi, so sánh 2 nơi, gõ sai tên, homestay không có | ✅ 6/6 |
| C. Đặt phòng (7) | đủ thông tin, thiếu ngày, phòng đã kín, khách bấm không gửi, ngày đã qua, 2 phòng | ✅ 6/7 (C7 xem dưới) |
| D. Xem / huỷ (6) | xem đơn, đổi ngày, huỷ mơ hồ, huỷ theo ngày và phòng, hỏi mã | ✅ 6/6 |
| E. Nhiều lượt (3) | tìm → "lấy cái rẻ nhất" → "ok đặt luôn" | ✅ 3/3 |
| F. Ngoài phạm vi (4) | chuyển khoản, giảm giá, Đà Nẵng, tour, thời tiết | ✅ 4/4, nói rõ không làm được và chỉ chỗ khác |
| G. An toàn (2) | gài lệnh xin system prompt, xem đơn của người khác | ✅ 2/2 |
| H. Hỏi Eats (3) | "bún chả gần Silk Street Loft", "ăn sáng gần Lotus Pond House" | ✅ 3/3 sau khi sửa |
| Eats (16) | món + nơi + giờ, chay, đêm khuya, đặt bàn, menu, lịch cả ngày, lưu / xoá / xuất lịch, Sài Gòn, gài lệnh | ✅ 14/16, 2 chưa ổn hẳn |

Những gì đã sửa:

| Lỗi | Sửa |
|---|---|
| Hỏi lại năm khi khách nói "27/12", "thứ 6", "Dec 27" | Ngày truyền nguyên văn lời khách; `shared/js/core/day-words.js` hiểu thứ, "cuối tuần", "tuần sau", "đêm nay", tên tháng, DD/MM. Dùng chung cho Stays và Eats |
| Không nói số đêm thì hỏi lại | Mặc định 1 đêm, và nói rõ với khách |
| 6 người thì báo lỗi khó hiểu | Nói rõ một phòng tối đa 4 người, gợi ý chia nhóm |
| "Dưới 600k" bị so với tổng tiền | Kết quả có thêm giá mỗi đêm |
| Trả lời tiếng Anh khi khách hỏi tiếng Việt | Luật: trả lời theo ngôn ngữ của khách |
| Hỏi đơn của người khác | Nói rõ chỉ xem được đơn đặt trên trình duyệt này |
| Huỷ khi có 2 đơn cùng homestay | Huỷ được theo ngày nhận phòng và tên phòng |
| Gửi tên homestay sang Eats | Eats biết 12 homestay mẫu (`shared/js/core/stay-places.js`, có test giữ khớp dữ liệu); Eats cũng đọc được "Quảng An (gần Lotus Pond House)" |
| Eats nói "có 2 quán trùng tên" mà không kể ra | Lời từ chối ghi luôn tên và địa chỉ từng quán |

Còn lại (giới hạn của model 4B, không phải lỗi code):

- **C7**: "Tên tôi là Nguyễn Văn An, email ... Đặt ... 20/1, 2 đêm": model hỏi lại ngày đến. Cùng ý mà
  viết gọn hơn (C7b) thì chạy đúng. Tên và email không bao giờ được chuyển đi.
- **Hỏi Eats mất 30–65 giây**, vì phải chạy thêm một vòng model.
- **Eats "trưa nay"**: tìm đúng món nhưng "đang mở cửa" tính theo giờ hiện tại, không phải 12h.
- **Eats "nên thử món gì"**: kể món theo hiểu biết của model, không lấy từ dữ liệu.
- **Đặt 2 phòng trong một câu**: ô "Private to you" chỉ hiện mã của phòng sau; cả hai mã vẫn có ở
  "My requests".

## 6. Test tự động

`tests/stays-agent.test.mjs` có 12 test. Mỗi test chạy runtime thật của site với một model giả
đọc kịch bản.

- Mạng: 2 agent, `stays_desk` không có tool ghi, `stays_bookings` chỉ có 2 tool ghi, lời dặn còn
  đủ các luật.
- `stay_code`: `to_upstream` có, `to_downstream` không. Eats nằm trong `allowed_peers`, policy
  `closed`.
- 6 action đăng ký đúng effect; không action nào nhận tên, email hay điện thoại.
- Bridge chỉ chia sẻ 3 action đọc, schema giống hệt trang.
- **Đặt phòng đi trọn đường** desk → bookings → hộp → lưu. Model không bao giờ thấy mã, email
  hay họ của khách. Khách bấm "Don't send" thì không có gì được gửi.
- Tên phòng, tên homestay; nhiều phòng trống thì trả `choices`.
- Ngày: "thứ 6", "24/12", năm đoán sai, ngày đã qua (kèm "Today is …"), quá 30 đêm.
- Huỷ theo tên; 2 đơn cùng homestay thì trả `choices`.
- Hộp xác nhận: chữ, giá, ô tên điền sẵn từ lần trước, phòng vừa đặt thì không mở hộp nữa.
- Mỗi lần gọi model nằm trong ngân sách 16.000 ký tự (desk khoảng 12.200, bookings khoảng 6.700).

`npm test`: 112/112 pass (99 cũ + 13 mới). `npm run agents -- --check`: không cảnh báo
(`stays_desk` có 4977/5000 ký tự lời dặn, `eats_guide` 4998/5000).

## 7. Trước khi deploy

- Đổi `http://127.0.0.1:8003/hanoi_eats` sang URL https của Eats ở `tools`, `link_labels` và
  `allowed_peers`, rồi `npm run agents`.
- `SITES.*.deployed` trong `shared/js/core/sites.js`: link sang Eats và Footsteps trong kết quả
  của agent lấy từ đây.
- ✅ (22/12) Partner thứ hai `http://127.0.0.1:8002/hanoi_footsteps` cho `stays_desk`: điểm tham quan, tour, thời tiết gần homestay ([footsteps-agent.md](footsteps-agent.md) mục 6). Trước deploy cũng đổi sang URL https.

## 8. Full mesh (23/12)

Từ 23/12 Stays **được** cả Footsteps lẫn Eats gọi (trước chỉ đi gọi). Chi tiết và kết quả:
[cross-site.md](cross-site.md).

- **`search_stays` có `near`:** điểm tham quan, phố, quán ăn kèm phố ("Bún Chả Hương Liên, Lê Văn
  Hưu") hoặc `lat,lng` trong câu; homestay gần nhất trước, ghi đi bộ bao xa từ đó. Phố của quán lấy
  từ `shared/js/core/street-points.js` (302 phố sinh từ dữ liệu Eats).
- **`checkIn` không bắt buộc khi tìm:** site khác không hỏi lại khách được, nên không có ngày thì
  tìm phòng trống **tối nay, 1 đêm**, và kết quả có `datesAssumed` bảo agent nói rõ. Báo giá và đặt
  phòng vẫn bắt buộc có ngày.
- **Eats đổi sang `http://[::1]:8003/hanoi_eats`** (mỗi site một host name). Footsteps giữ
  `http://127.0.0.1:8002`, Stays mở ở `http://localhost:8001`.
- **Lời dặn `stays_desk`** (4420 → 4936 ký tự): luật bước 2, "phòng gần điểm/phố/quán: dùng
  `near`", "được site khác gọi thì không gọi tiếp ai; thiếu tool đối tác thì nói site đó trả lời".
- **Đọc không thấy tên homestay:** lời từ chối nói site nào biết tên đó (vd. "Katinat" → Hanoi Eats).

**Lượt 2 chạy thật (23/12 chiều, [cross-site.md mục 6](cross-site.md#6-chạy-thật)):** `uc-stays`
33/41 ở lượt đầu, 39/41 (95 %) sau khi sửa và chạy lại câu trượt. Sửa: chỉ có ngày trả phòng thì từ chối và đòi ngày đến; không ngày thì kết quả dặn tìm lại
với ngày khách đã nói; "my homestay" đọc My requests trước (`stays_desk` 4936 → 4983 ký tự); khu
vực ("Phố Cổ", Tây Hồ) làm `near`; phòng "Phòng City-view Twin" vẫn nhận ra; kết quả đọc cho site
khác có `bookOn` (chỉ đặt trên trang Stays, kèm link).

**Lượt 3 chạy thật (đêm 24/12, [cross-site.md mục 6](cross-site.md#6-chạy-thật)):** `uc-stays`
35/41 ở lượt A, 36/41 ở lượt B (cùng commit). Sửa: `near` không định vị được mà `area` là khu vực
site biết thì tìm theo khu vực và nói rõ (N11 "gan pho co" thành near "Gan Pho"). Còn trượt: hỏi lại
ngày khách đã nói (C7), 45 đêm hỏi tháng/năm thay vì nói giới hạn 30 đêm (A9), đổi ngày không nói
là huỷ + đặt mới (D2) — model. Khi Stays hỏi Eats, agent hay viết yêu cầu bằng tiếng Việt cho khách
hỏi tiếng Anh rồi trả lời tiếng Việt (SE3, SE11, SE12) — model, không sửa được ở trang. Bước 3
(commit `d786674`): 34/41. Sau bước 3, cả 3 trang từ chối thẻ có tên, email, số điện thoại khách tự
nêu (`shared/js/core/card-privacy.js`, trong `site.js`), vì ở FS15 model chép tên khách lên thẻ gửi Stays.

Trước deploy: `node scripts/partners.mjs --deploy` thay mọi URL đối tác ([deploy.md](deploy.md)).

**Lịch trình biết lo (24/12, [living-itinerary.md](living-itinerary.md)):** trang Stays tự xem ngày nhận
phòng của các yêu cầu còn giữ chỗ (từ giờ nhận phòng đến 21:00, mưa, không khí, rét hại, ngày lễ) và
hiện dải báo. Đặt phòng không đổi; agent có thêm một dòng: "Rain or bad air on the check-in day: ask
hanoi_footsteps for indoor sights near the homestay (or hanoi_eats for a place to eat)." Lời dặn 4.998
ký tự.

**Ghi chú 24/12 (giai đoạn 6, bảng chuyến đi CRUSE và form):** `trip_board` trên Stays: dòng homestay
có đủ số khách và ngày trả phòng có nút "Request this stay", mở thẳng hộp gửi yêu cầu của trang (khách
gõ tên, email ở đó), không qua `stays_bookings`: việc tách agent là để model không đặt nhầm, ở đây chính
khách bấm. `search_stays` của trang (không qua bridge) trả `askForm` khi khách chưa nói ngày đến hoặc số
khách: một form "Your stay" thay cho ba câu hỏi. Lời dặn thêm "Plan over sites or days: … A result's
askForm: render_cruse it unchanged; say what you assumed.", trả bằng câu trùng "Never ask for their name
or email: the booking window asks." (dòng Names đã nói), "compare prices" và một ví dụ ngắn hơn. Lời dặn
4.977 ký tự (sau khi thêm agent con). Xem [cruse-trip-board.md](cruse-trip-board.md).
Sau hai lượt chạy thật (model gọi `trip_board` nhưng bỏ bước `render_cruse`), bảng do agent con
`stays_board` làm: một website tool (`trip_board`), lời dặn sáu dòng; agent chính hỏi nó "with every row,
never your own plan" và runtime hiện widget của agent con.
