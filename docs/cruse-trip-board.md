# Bảng chuyến đi CRUSE: một bảng trong chat, nút mở hộp xác nhận của chính trang

Ngày 24/12/2026. Giai đoạn 6 của [schedule.md](schedule.md), kéo lên sớm từ 30/12–02/01. Ý tưởng C
trong [ideas-to-win.md](ideas-to-win.md) ("khung hình đẹp nhất cho video", 65–85 s của kịch bản).

Tóm tắt:
- Khi khách hỏi **một kế hoạch qua nhiều site hoặc nhiều ngày** ("put it all in one plan", "lên lịch
  thứ 7"), agent của **Hanoi Eats**, **Hanoi Stays** hoặc **Hanoi Footsteps** hiện **một bảng** trong
  chat qua `render_cruse`: theo ngày và giờ, có địa điểm, site, lý do và nguồn.
- **Code của trang dựng bảng**, model chỉ chuyển nguyên bảng sang `render_cruse`. Model nhỏ (4B)
  không biết ref của action, nên không tự viết được nút đúng; code thì biết.
- Mỗi dòng **của chính site** có một nút. Nút mở **hộp xác nhận sẵn có của trang** (lưu vào lịch trên
  Eats, gửi yêu cầu đặt phòng trên Stays, gửi yêu cầu tour trên Footsteps). Không gì được lưu hay gửi
  nếu khách chưa xác nhận trong hộp đó.
- Dòng **của site đối tác** chỉ được lấy từ **câu trả lời đối tác đã gửi về qua thẻ đồng ý** trong
  chat này. Dòng đó không có nút (trang không chạy được lệnh ghi của site khác), chỉ có liên kết sang
  trang của đối tác.
- Bảng không bao giờ chứa `sly_data`, mã đặt chỗ hay thông tin liên lạc của khách.
- Stays có thêm **một form CRUSE**: hỏi ngày đến, số đêm và số khách trong một lần, thay cho ba câu hỏi.

## 1. Bảng hiện gì

Một ví dụ trên Stays, sau bốn tin nhắn (phòng → Footsteps → Eats → "Put it all in one plan"):

| # | Day | Time | Place | Site | Why | Source |
|---|---|---|---|---|---|---|
| 1 | Fri 25 Dec | 14:00 | Lakeview Tube House, Lê Thái Tổ | Hanoi Stays | gần hồ, 2 đêm | Hanoi Stays data |
| 2 | Sat 26 Dec | morning | Temple of Literature | [Hanoi Footsteps ↗](…) | bạn muốn đi xem | Hanoi Footsteps's answer, 10:42 |
| 3 | Sat 26 Dec | 19:00 | Uu Dam Chay | [Hanoi Eats ↗](…) | chay, gần chỗ ở | Hanoi Eats's answer, 10:44 |

Dưới bảng: "Checked by Hanoi Stays at 10:45. Partner rows come only from their answers in this chat.
The buttons open this site's own dialog: nothing is saved or sent until you confirm." Rồi, nếu có,
"Not on the board: … (lý do)". Dưới nữa là các nút, mỗi nút ghi số dòng: "Row 1 · Fri 25 Dec 14:00 ·
Lakeview Tube House" → **Request this stay**.

```mermaid
flowchart TB
  V["Khách: Put it all in one plan"] --> A["Agent của site"]
  A --> T["website_trip_board (code của trang)"]
  T --> C1{"Dòng của site này?"}
  C1 -- "có" --> L["Tra trong dữ liệu của site<br/>đúng một kết quả"]
  C1 -- "đối tác" --> P["Tra trong sổ câu trả lời đối tác<br/>(chỉ những site khách đã cho phép)"]
  L --> PR["Kiểm tra riêng tư"]
  P --> PR
  PR --> B["presentation: report + nút"]
  B --> A
  A --> R["render_cruse, chuyển nguyên bảng"]
  R --> W["Bảng trong chat"]
  W --> K["Khách bấm nút"]
  K --> D["Hộp xác nhận của trang"]
```

Khung của bảng (tiêu đề, tên cột, nút, chân bảng, "Fri 25 Dec") là **chữ của trang, tiếng Anh**, như
mọi kết quả tool khác. Cột **Why** do model viết nên theo **ngôn ngữ của khách**. Câu agent nói quanh
bảng cũng theo ngôn ngữ của khách.

## 2. Runtime cho phép gì (sự thật mọi quyết định dựa vào)

Đọc từ `sites/*/runtime/cruse.js`, `cruse-render.js`, `actions.js`, `engine.js`, `ui.js` (chỉ đọc,
không sửa):

1. CRUSE đã bật ở mọi site (`"cruse": {"version": 1}`), nên mọi agent có `render_cruse`.
2. Ô của component **table** chỉ là giá trị đơn (chữ, số), không chứa được liên kết hay nút. Bảng
   Markdown trong component **report** thì chứa được liên kết `[chữ](https://…)`.
3. **Nút là một component riêng** `{kind: "action", action: "<ref>", arguments}`. Ref có dạng
   `<base>/<network>#<action>`; `register()` trả về ref đó cho `site-actions.js`.
4. `render_cruse` kiểm tra hình dạng (`normalizePresentation`) rồi kiểm tra từng nút
   (`validatePresentation`): ref phải có trong danh mục của mạng này, đối số phải hợp schema.
5. Bấm nút chạy `engine.onActionConfirm`, tức `AssistantMount.review` của trang: **hộp xác nhận
   của trang** mở ra. Khách từ chối thì không chạy gì. Model không tham gia cú bấm.
6. **Model không được cho biết ref.** Ở trang chính, action chỉ có dạng tool `website_*`, danh mục
   có ref không được gửi cho model.
7. Lệnh ghi của đối tác không có trong danh mục của trang này, nên không làm nút cho nó được.
8. Một site action không tự đưa widget vào chat được: chỉ `render_cruse` (hoặc khối `cruse-ui`).
9. Câu trả lời của đối tác đi qua bus trace của trang (`agent_result`), nên code trang nghe được.
10. Lịch sử chat chỉ giữ chữ, không giữ câu trả lời thô của đối tác.

Ba chỗ runtime **không làm được**, và cách gần nhất:

| Không làm được | Làm gì thay |
|---|---|
| Nút trong ô bảng | Bảng là report; các nút xếp ngay dưới bảng, mỗi nút ghi số dòng của nó |
| Ghi sang site đối tác từ trang này | Dòng đối tác có liên kết sang trang đối tác, không có nút |
| Action tự hiện widget | Code dựng xong `presentation`, model chuyển nguyên sang `render_cruse`; trang kiểm tra bản chuyển (mục 6) |

## 3. Một dòng (schema)

Model gửi `website_trip_board` với `rows`, mỗi dòng:

| Trường | Quy tắc | Vì sao |
|---|---|---|
| `day` | bắt buộc, ≤ 30 ký tự: lời của khách ("thứ 6", "tomorrow", "26/12") hoặc `YYYY-MM-DD` | code đổi ra ngày (`day-words.js`), model không tự cộng ngày |
| `time` | bắt buộc: `HH:MM`, hoặc `morning`, `afternoon`, `evening`, `night`, `all day` | bảng theo ngày và giờ; chỗ ở và điểm tham quan có thể không có giờ cụ thể |
| `place` | bắt buộc, ≤ 80: tên (và phố) từ kết quả của site này, hoặc tên đúng như đối tác viết | |
| `site` | bắt buộc, ≤ 40: tên site này, hoặc tên đối tác như trên thẻ của nó | không dùng enum: enum sẽ phải nêu tên các thành viên |
| `why` | bắt buộc, ≤ 80: lý do, theo ngôn ngữ của khách | |
| `people` | tuỳ chọn, số nguyên 1–20 | nút của Stays và Footsteps cần |
| `until` | tuỳ chọn, ≤ 30: ngày trả phòng | `request_booking` cần ngày trả phòng |

**`source` không bao giờ do model viết.** Code điền từ dữ liệu ("Hanoi Stays data") hoặc từ sổ đối tác
("Hanoi Eats's answer, 10:44"). Tối đa 12 dòng. Dòng thiếu trường bắt buộc bị **từ chối** kèm lý do;
các dòng khác vẫn hiện. Bảng sắp theo ngày rồi giờ (`morning` 09:00, `afternoon` 14:00, `evening`
19:00, `night` 21:00, `all day` 00:00 khi sắp xếp). Ô được thoát ký tự (`|` → `\|`, bỏ xuống dòng),
nên tên địa điểm không phá được bảng.

Kết quả `ok: true` có `presentation` (chuyển nguyên sang `render_cruse`), `shown` (số dòng), `left_off`
(dòng bị bỏ và lý do). Không dòng nào hợp lệ: `ok: false` với lý do từng dòng.

## 4. Dòng nào mở hộp nào

Code điền đối số từ dòng và dữ liệu của site, không lấy JSON của model:

| Site | Dòng là | Action (ref từ `register`) | Đối số | Hộp mở ra |
|---|---|---|---|---|
| Eats | quán ăn của site này | `save_to_plan` | `{place: <id>, date, time?}` | "Save this place to your plan?" |
| Eats | ≥ 2 dòng Eats cùng một ngày | `save_day_to_plan` (thêm nút "Save all n to my plan") | `{date, places: [{place, time?}]}` | hộp lưu cả ngày của Eats |
| Stays | homestay, có `people` và `until` | `request_booking` | `{homestay, checkIn, checkOut, guests}` | "Send this booking request to the host?" (tên và email gõ trong hộp) |
| Stays | homestay thiếu `people` hoặc `until` | không có nút | | dòng vẫn hiện; `left_off` ghi "dates and guests needed to request" |
| Footsteps | một tour, có `people` | `request_tour_booking` | `{tour, date, people}` | "Send this tour request to the operator?" |
| Footsteps | điểm tham quan | không có nút (điểm tham quan không đặt) | | |
| mọi site | dòng của đối tác | không có nút | | ô Site là liên kết sang trang đối tác |

Tên địa điểm phải khớp **đúng một** mục qua chính hàm tra cứu mà action của site dùng. Không khớp hoặc
khớp nhiều: dòng bị từ chối kèm các lựa chọn, như luật "có lựa chọn thì hỏi khách" của mọi agent.

Nút Stays đi thẳng tới hộp của trang, không qua `stays_bookings`. Việc tách `stays_bookings` ở
[architecture.md](architecture.md) §2 là để **model** không đặt nhầm. Ở đây **khách** bấm nút, và hộp
hỏi tên, email của khách, nên mục đích của việc tách vẫn giữ. Mã đặt chỗ từ cú bấm hiện ở "My requests"
trên trang, không hiện ở "Private to you" (runtime bỏ `sly_data` của biên nhận cú bấm).

Liên kết của dòng đối tác lấy từ `siteUrl` trong `shared/js/core/sites.js` (đúng địa chỉ cả khi chạy
máy này và khi deploy). Thành viên không có trong `sites.js` (Hanoi Events) thì liên kết về hub, để
không site nào phải nêu tên thành viên ([agent-directory.md](agent-directory.md) §3).

## 5. Sổ câu trả lời đối tác và kiểm tra nguồn

```mermaid
sequenceDiagram
  participant K as Khách
  participant S as Agent Hanoi Stays
  participant L as Sổ đối tác (code trang)
  participant F as Agent Hanoi Footsteps
  participant E as Agent Hanoi Eats
  K->>S: A room near Hoàn Kiếm Lake for 2, two nights from Friday
  S-->>K: các phòng còn trống
  K->>S: What can we see on Saturday near it?
  S->>K: thẻ đồng ý cho Hanoi Footsteps
  K->>S: Allow
  S->>F: hỏi điểm tham quan
  F-->>S: câu trả lời
  F-->>L: agent_result trên bus trace
  K->>S: Vegetarian dinner near there at 19:00?
  S->>K: thẻ đồng ý cho Hanoi Eats
  K->>S: Allow
  S->>E: hỏi quán chay
  E-->>S: câu trả lời
  E-->>L: agent_result trên bus trace
  K->>S: Put it all in one plan
  S->>L: website_trip_board với các dòng
  L-->>S: presentation đã kiểm tra
  S-->>K: render_cruse, bảng và nút
  K->>S: bấm Request this stay
  S->>K: hộp xác nhận của Hanoi Stays
```

- **Sổ đối tác** (`shared/js/core/partner-ledger.js`) nghe `agent_result` trên bus trace của engine
  và giữ `{network, name, origin, text, at}` cho mỗi câu trả lời từ **mạng khác** mạng của trang. Tên
  lấy từ `brand` trong sự kiện `remote_fetch`. Mạng đối tác chỉ chạy **sau khi** khách cho phép thẻ
  của nó, nên có mục trong sổ nghĩa là khách đã cho site đó trả lời. Sổ chỉ ở trong bộ nhớ, không lưu,
  không gửi đi, và được xoá khi khách bấm **New chat**.
- Một dòng đối tác chỉ được nhận khi (1) `site` khớp tên hoặc mạng của một mục trong sổ (so sau khi
  bỏ dấu, chữ thường) và (2) `place` đã bỏ dấu (ít nhất 3 chữ) nằm trong câu trả lời đó, đúng ranh giới
  từ. Bảng hiện **đúng chính tả của đối tác** ("Hỏa Lò Prison" dù model viết "hoa lo"). Ô Source ghi
  "<Đối tác>'s answer, HH:MM".
- Dòng ghi `site` là site này nhưng địa điểm chỉ có trong câu trả lời đối tác: bị từ chối. Địa điểm của
  đối tác không được giả làm dữ liệu của site này.
- **Cột Why không kiểm tra được** với nguồn nào: đó là lý do của chính agent, giới hạn 80 ký tự, và
  vẫn qua kiểm tra riêng tư.
- Kế hoạch đi qua **nhiều tin nhắn**: mỗi tin nhắn có 90 giây, và câu ba phần cần hai đối tác đã quá
  giờ trong các lần chạy trước (FE10, SE10 ở [cross-site.md](cross-site.md)). Tin nhắn dựng bảng
  không gọi đối tác nào, chỉ đọc sổ. Một tin nhắn làm hết vẫn được khi kịp giờ.

## 6. Kiểm tra bản chuyển

Model có thể sửa bảng khi chuyển sang `render_cruse`. Runtime vẫn kiểm tra hình dạng, ref và đối số
của từng nút, và mỗi nút mở hộp của trang, nơi hiện đúng địa điểm và chi tiết thật. Nên một bản chuyển
bị sửa **không lưu hay gửi được gì** khách không thấy. Chỉ chữ trong bảng có thể lệch (thêm dòng, đổi
tên). Trang giữ các bảng nó đã dựng trong chat này; khi `presentation_proposal` của agent chính mang
component `trip-board` có Markdown khác mọi bảng đã dựng, trang thêm một dòng dưới đó: "This board was
changed after <site> checked it. Ask again for a checked board." Trang không sửa hay ẩn widget của
runtime.

## 7. Riêng tư

- Code từ chối dòng có: email, số điện thoại (mẫu trong `shared/js/core/card-privacy.js`), tên khách
  đã tự giới thiệu trong chat này (`CardPrivacy.introductions` trên tin nhắn của khách), hoặc mã đặt chỗ
  (`HS-XXXX`, `HF-XXXX`). Dòng bị từ chối được nêu trong "Not on the board" **không kèm** dữ liệu gây ra
  việc từ chối ("a row held contact details").
- `sly_data` không bao giờ tới model (runtime gỡ ra), và kiểm tra trên còn chặn cả mã khách tự gõ.
- `website_trip_board` là action **chỉ ở trang**, không có trong `bridge/`, nên site khác không gọi được.
- Liên kết sang đối tác chỉ mang tên địa điểm, ngày, giờ, số người. Không bao giờ mang thông tin liên
  lạc hay mã.

## 8. Form CRUSE trên Stays

Khi khách hỏi phòng mà chưa nói ngày đến hoặc số khách, kết quả `search_stays` của **trang** (không
phải bản qua bridge) có thêm `askForm`: một `presentation` với một form, id `stay-details`, tiêu đề
"Your stay", các trường `checkIn` (ngày), `nights` (1–14), `guests` (1–8), nút "Show free rooms". Chỉ
điền sẵn những giá trị khách đã nói (luật của skill: chỉ dùng default cho giá trị đã biết). Câu dặn
Stays: "askForm in a result: show it with render_cruse unchanged, and say what you assumed." Form gửi về
như tin nhắn tiếp theo của khách kèm các giá trị, và agent tìm lại với chúng. Đối tác gọi
`search_stays` qua bridge không bao giờ nhận `askForm`: đối tác không được hiện form của site khác.

## 9. Giới hạn (nói thẳng)

- Nút không nằm trong ô bảng được (mục 2); chúng nằm ngay dưới bảng, ghi số dòng.
- Dòng đối tác không có nút ghi; chỉ có liên kết sang trang đối tác.
- Model phải tự gọi `website_trip_board` rồi `render_cruse`. Model không gọi thì khách nhận câu trả lời
  Markdown như trước: không sai, chỉ không có bảng.
- Cột Why không kiểm tra được.
- Sau cú bấm, runtime hiện biên nhận dạng JSON thô; mã đặt chỗ xem ở "My requests" trên trang.
- Câu một tin nhắn cần hai đối tác có thể quá 90 giây.

## 10. Kiểm thử

- Unit (`tests/trip-board.test.mjs` và một khối mỗi site): bảng hợp lệ qua `normalizePresentation` và
  `validatePresentation` của chính runtime; dòng thiếu trường bị từ chối; dòng đối tác giữ nguồn; dòng
  đối tác không có trong sổ bị từ chối; không có thông tin liên lạc; ánh xạ dòng → hộp của từng site;
  cú bấm: từ chối hộp thì không lưu, xác nhận thì lưu; sổ đối tác; kiểm tra bản chuyển; `askForm`;
  ngân sách ký tự.
- Live: `tests/live/cases-cruse.json`, chạy với model ở nhà; kết quả ghi ở mục 11.

## 11. Kết quả

(Điền sau lần chạy live.)

## 12. Kịch bản video (65–85 s)

Trên **Stays** (`http://localhost:8001/`):

1. "A room near Hoàn Kiếm Lake for 2, two nights from Friday" → các phòng.
2. "What can we see on Saturday near it?" → thẻ → Allow → Footsteps trả lời.
3. "Vegetarian dinner near there at 19:00?" → thẻ → Allow → Eats trả lời.
4. "Put it all in one plan" → bảng: dòng chỗ ở có nút "Request this stay", một dòng tham quan và một
   dòng ăn tối liên kết sang site của chúng.
5. Bấm nút → hộp của Stays → gõ tên → gửi → biên nhận; yêu cầu hiện ở "My requests".

Lời dẫn: "One trip board. Nothing is booked until I confirm it myself."
