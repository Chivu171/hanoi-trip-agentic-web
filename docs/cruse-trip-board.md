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

| # | Day | Time | Place | Site | Why |
|---|---|---|---|---|---|
| 1 | Fri 25 Dec | 14:00 | Lakeview Tube House, Lê Thái Tổ | Hanoi Stays | gần hồ, 2 đêm |
| 2 | Sat 26 Dec | morning | Temple of Literature | [Hanoi Footsteps ↗](…) | bạn muốn đi xem |
| 3 | Sat 26 Dec | 19:00 | Uu Dam Chay | [Hanoi Eats ↗](…) | chay, gần chỗ ở |

Dưới bảng: "Checked by Hanoi Stays at 10:45. Hanoi Footsteps rows: from its answer in this chat at
10:42. Hanoi Eats rows: from its answer in this chat at 10:44. Nothing is saved or sent until you
confirm in this site's own dialog." Rồi, nếu có, "Row n: …" (ghi chú của site, ví dụ "dates and guests
needed to request") và "Not on the board: … (lý do)". Dưới nữa là các nút, mỗi nút ghi số dòng và tên:
"Row 1 · Lakeview Tube House" → **Request this stay**.

**Từ 25/12 (giai đoạn 6 kết thúc) bảng ngắn hơn**, vì model phải chép nguyên kết quả: không còn cột
Source (chân bảng nói nguồn của từng đối tác), không cột Site khi mọi dòng là của site này, không cột Day
khi mọi dòng cùng một ngày (tiêu đề ghi ngày: "Your trip board · Fri 25 Dec"), câu về nút chỉ có khi có
nút, chữ có dấu trong link đối tác để nguyên (`open=Hỏa+Lò+Prison`). Hai bảng mẫu 3 dòng ngắn đi 28 % và
24 % (1.607 → 1.156 và 1.333 → 1.007 ký tự, `tests/trip-board.test.mjs`).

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

Model gửi `website_trip_board` với `rows`. Từ 25/12 (đòn bẩy F) **mỗi dòng là một chuỗi**
`day | time | place | site | why | people | until`, code tách theo `|` (hoặc `;` như agent chính viết
yêu cầu); phần để trống, `-` hay `null` thì bỏ qua. Lý do: lượt 4 (F3) model vẫn gửi `people: null`, và
bước kiểm tham số của runtime từ chối cả lời gọi trước khi trang thấy nó. Từ `9ea4741`: thiếu giờ là
`all day`, thiếu site là site này, và "site" không phải thành viên nào (model hay ghi tên chỗ vào đó) thì
dòng được tra như chỗ của site này (vẫn phải có trong dữ liệu); dòng ghi tên một thành viên vẫn cần câu
trả lời của thành viên đó. `breakfast`, `lunch` (`noon`, 12:00), `dinner` cũng là giờ. Các phần của một dòng:

| Trường | Quy tắc | Vì sao |
|---|---|---|
| `day` | bắt buộc, ≤ 30 ký tự: lời của khách ("thứ 6", "tomorrow", "26/12") hoặc `YYYY-MM-DD` | code đổi ra ngày (`day-words.js`), model không tự cộng ngày |
| `time` | bắt buộc: `HH:MM`, hoặc `morning`, `afternoon`, `evening`, `night`, `all day` | bảng theo ngày và giờ; chỗ ở và điểm tham quan có thể không có giờ cụ thể |
| `place` | bắt buộc, ≤ 80: tên (và phố) từ kết quả của site này, hoặc tên đúng như đối tác viết | |
| `site` | bắt buộc, ≤ 40: tên site này, hoặc tên đối tác như trên thẻ của nó | không dùng enum: enum sẽ phải nêu tên các thành viên |
| `why` | bắt buộc, ≤ 80: lý do, theo ngôn ngữ của khách | |
| `people` | tuỳ chọn, số nguyên 1–20 | nút của Stays và Footsteps cần |
| `until` | tuỳ chọn, ≤ 30: ngày trả phòng | `request_booking` cần ngày trả phòng |

**Nguồn không bao giờ do model viết.** Dòng của site đến từ dữ liệu của site; dòng đối tác đến từ sổ
đối tác, và chân bảng ghi "Hanoi Eats rows: from its answer in this chat at 10:44". Tối đa 12 dòng. Dòng thiếu trường bắt buộc bị **từ chối** kèm lý do;
các dòng khác vẫn hiện. Bảng sắp theo ngày rồi giờ (`morning` 09:00, `afternoon` 14:00, `evening`
19:00, `night` 21:00, `all day` 00:00 khi sắp xếp). Ô được thoát ký tự (`|` → `\|`, bỏ xuống dòng),
nên tên địa điểm không phá được bảng.

Kết quả `ok: true` đọc theo thứ tự `ok, shown, left_off` (chỉ khi có dòng bị bỏ), `next`, rồi `version`,
`components` (chính nó là presentation). `next`: "Call render_cruse with this result as the
presentation, unchanged; then one sentence." (từ `cfc3999`, 26/12; đòn bẩy G của đêm 25/12 xin chép kết quả
vào khối ```` ```cruse-ui ```` để bớt một lần gọi model, nhưng trên model ở nhà đã sửa, 9/9 khối của agent
con và ngày ăn không đọc được hoặc mất nút, mục 11c; `next` vẫn không có dấu ```` ``` ````). Không dòng nào
hợp lệ: `ok: false` với lý do từng dòng. Dòng đối tác chưa trả lời: "No answer from <partner> in this
chat yet: ask it first, then ask for the board again." **Chặn giờ** (đòn bẩy D): nếu trong chính tin
nhắn này đã hỏi một đối tác và đã qua 45 giây, `trip_board` trả `ok: false` "Little time is left in this
message: answer the visitor now … the board comes when they ask for it next", không giữ gì; tin nhắn
chỉ xin bảng thì không bao giờ bị chặn.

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
máy này và khi deploy), thêm `?open=<tên như đối tác viết>` và ngày (`date`, `time`; Stays: `checkIn`).
Trang đối tác đọc `?open=` (`shared/js/ui/deep-link.js`), tra tên bằng chính hàm tra cứu của nó, và nếu
khớp đúng một thì mở ngăn chi tiết của nó với form lưu hoặc gửi yêu cầu của nó, điền sẵn ngày. Không gì
được lưu hay gửi: khách vẫn bấm nút của trang đó. Không khớp: trang mở như thường. Liên kết chỉ mang tên
và ngày, không bao giờ mang thông tin liên lạc hay mã. Thành viên không có trong `sites.js` thì liên
kết về hub, để không site nào phải nêu tên thành viên ([agent-directory.md](agent-directory.md) §3).

**Ngày ăn của Eats có bảng sẵn.** Lần chạy thật đầu tiên (E1, 24/12), model 4B nhận kết quả
`plan_food_day` rồi tự viết bảng Markdown, không gọi `trip_board`. Giờ `plan_food_day` của trang (không
phải bản qua bridge) trả thêm `board`: bảng đã dựng từ các bữa của ngày (lý do là bữa và món, tiếng
Anh, lấy từ dữ liệu) cùng `next` "Call render_cruse with board as the presentation, unchanged". Dòng
PRESENTATION của Eats: "A board from it or in a result: render_cruse with it unchanged, never your own
table." 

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

## 5b. Agent con làm bảng (Stays, Footsteps)

```mermaid
sequenceDiagram
  participant K as Khách
  participant D as stays_desk
  participant B as stays_board
  participant T as website_trip_board
  K->>D: Put it all in one plan
  D->>B: các dòng của kế hoạch, mỗi dòng một hàng
  B->>T: rows
  T-->>B: kết quả, chính nó là presentation
  B->>B: render_cruse với nguyên kết quả
  B-->>D: một câu
  Note over B,D: runtime giữ widget đã kiểm của agent con, bảng đi kèm
  D-->>K: câu trả lời chữ, runtime hiện bảng của agent con
```

- Agent chính có `stays_board` (hay `footsteps_board`) thay cho `website_trip_board`; dòng lời dặn:
  "Plan over sites or days: stays_board with every row, never your own plan."
- Agent con có đúng một website tool, `max_steps: 4`, và lời dặn theo bước (25/12): (1) gọi
  `website_trip_board` một lần, mỗi dòng một chuỗi, có một ví dụ đổi dòng yêu cầu thành dòng bảng;
  (2) nếu `ok`, gọi `render_cruse` với nguyên kết quả, rồi trả lời một câu ("The board is shown above.
  Do not repeat it.", dòng bị bỏ) (ba lần gọi model; từ `cfc3999`, 26/12: khối `cruse-ui` của đêm 25/12 không
  đọc được 8/8 lần trên model đã sửa); (3) `ok: false` thì chỉ nói lý do.
- Mô tả hàm `stays_board`/`footsteps_board` (agent chính đọc): "It shows the board itself: after it,
  answer in one sentence and never repeat the board. Only with answers already in this chat. If a
  partner must still be asked, ask it now, answer, and tell the visitor to ask for the board in their
  next message." (đòn bẩy C, D; lời dặn của agent chính không thêm chữ nào).
- Kết quả của `trip_board` **chính là một presentation** (`version`, `components` ở ngoài cùng), nên
  đưa nguyên kết quả hay đưa `components` đều hiện được (chạy thật F3, P1: model đưa nguyên kết quả).
- Runtime: `runAgent` của agent chính lấy `presentationOutput.children` khi nó không tự gọi
  `render_cruse` (runner.js), rồi kiểm lại nút với danh mục của mạng. Nút vẫn mở hộp của trang.
- Eats không có agent con: ngày ăn có bảng sẵn trong kết quả `plan_food_day` khi tin nhắn của khách xin
  bảng (từ `a4d6a95`; `next` xin `render_cruse` từ `8478d5f`, 26/12), và Eats gần chạm ngân sách một lượt gọi (15.770/16.000 sau đòn bẩy F). Đòn bẩy E (agent
  con `eats_board`) bị cắt đêm 25/12 vì thiếu giờ chạy thật.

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
- Sau cú bấm, runtime hiện biên nhận dạng JSON thô. Trang thay bong bóng đó bằng một dòng chữ của
  trang ("Saved to your plan: …", "Request sent to the host: …", `shared/js/ui/receipt-line.js`), chỉ
  cho action có hộp của chính trang và đã chạy xong; còn lại giữ nguyên. Mã đặt chỗ xem ở "My
  requests" trên trang (runtime bỏ `sly_data` của biên nhận cú bấm).
- Bước chuyển là chỗ yếu: model 4B gọi `trip_board` ở 6–7/9 câu kế hoạch nhưng hay bỏ bước
  `render_cruse` hoặc chuyển sai (chạy thật lượt 1 và 2). Runtime cố ý giữ "bản trình bày đã kiểm" của
  lượt và không cho trang tự thêm widget (engine.js `rememberActionPresentation`), nên trang không vá
  chỗ này. Cách gần nhất runtime cho phép: Stays và Footsteps nhờ một **agent con cùng mạng**
  (`stays_board`, `footsteps_board`) chỉ có một tool `website_trip_board` và lời dặn sáu dòng; runtime
  giữ widget của agent con khi agent chính trả lời bằng chữ (mục 5b).
- Câu một tin nhắn cần hai đối tác có thể quá 90 giây.
- **Số lần gọi model là giới hạn thật.** Bảng qua agent con là 4 lần gọi (agent chính, agent con ×2, agent
  chính), ngày ăn của Eats 2 lần. Đêm 25/12 model ở nhà mất 15–40 s mỗi lần gọi (chậm gấp ~3 lần đêm
  24/12, vì LM Studio nạp 4 slot song song nên không dùng lại cache prompt), nên 4 lần gọi không vừa 90 giây;
  runtime không cho trang tự hiện bảng, nên không còn cách nào trong repo bớt thêm lần gọi. Đêm 26/12 (model
  đã sửa, 3–25 s mỗi lần gọi) bảng qua agent con với `render_cruse` (5 lần gọi) vừa 90 s, trừ câu một tin nhắn
  cần cả đối tác lẫn bảng (F2, X1).
- **Model chỉ chép thành phần đầu.** Khi chép bảng (vào khối `cruse-ui` hay vào `render_cruse`), model 4B hay
  giữ `trip-board:report` và bỏ các nút đi sau; đêm 26/12 bảng ngày ăn có nút 1/2 lần sau bản sửa, 0/2 trước.

## 10. Kiểm thử

- Unit (`tests/trip-board.test.mjs` và một khối mỗi site): bảng hợp lệ qua `normalizePresentation` và
  `validatePresentation` của chính runtime; dòng thiếu trường bị từ chối; dòng đối tác giữ nguồn; dòng
  đối tác không có trong sổ bị từ chối; không có thông tin liên lạc; ánh xạ dòng → hộp của từng site;
  cú bấm: từ chối hộp thì không lưu, xác nhận thì lưu; sổ đối tác; kiểm tra bản chuyển; `askForm`;
  ngân sách ký tự.
- Live: `tests/live/cases-cruse.json`, chạy với model ở nhà; kết quả ghi ở mục 11.

## 11. Kết quả

**Unit test**: 283 test, tất cả đạt (258 → 283). Sau đêm 25/12: 293 test, tất cả đạt; sau giai đoạn 7: 302. Đêm 26/12 (mục 11c): vẫn 302, ba test đổi theo bản sửa. `npm run agents -- --check` không WARNING.

**Chạy thật** (24/12, Gemma 4 E4B ở máy nhà, Edge headless, `tests/live/cases-cruse.json`: 20 câu, 11
tiếng Anh, 9 tiếng Việt; ba lượt, mỗi lượt trên một commit, sửa bằng code giữa các lượt; kết quả và log
nằm ngoài repo vì có địa chỉ LAN):

| Câu | Lượt 1 (`2c4477c`) | Lượt 2 (`8e421f2`) | Lượt 3 (`20754b9`) |
|---|---|---|---|
| E1 Eats: a food day as one board, Save pressed | bảng ✓, bấm → hộp, gửi, đã lưu | không bảng ✗ | bảng ✓, bấm → hộp, gửi, đã lưu |
| E2 Eats: the food day in Vietnamese, dialog declined | bảng ✓, bấm → hộp, từ chối, không lưu | bảng ✓, bấm → hộp, từ chối, không lưu | bảng ✓, bấm → hộp, từ chối, không lưu |
| E3 Eats: one question, no board | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| E4 Eats: then put both on a board (follow-up of E3) | không bảng ✗ | không bảng ✗ | không bảng ✗ |
| S1 Stays: no dates or guests → one form | không form ✗ | không form ✗ | form ✓ |
| S2 Stays: the form in Vietnamese | không form ✗ | form ✓ | không form ✗ |
| S3 Stays video 1: a room for Friday | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| S4 Stays video 2: sights on Saturday (follow-up of S3) | thẻ ✓ | thẻ ✓ | thẻ ✓ |
| S5 Stays video 3: dinner (follow-up of S4) | thẻ ✓ | thẻ ✓ | thẻ ✓ |
| S6 Stays video 4: one plan, Request pressed (follow-up of S5) | không bảng ✗ | không bảng ✗ | không bảng ✗, quá 90 s |
| S7 Stays VI 1: phòng từ thứ 6 | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| S8 Stays VI 2: tham quan thứ 7 (follow-up of S7) | thẻ ✓ | thẻ ✓ | thẻ ✓ |
| S9 Stays VI 3: một lịch trình, từ chối hộp (follow-up of S8) | không bảng ✗ | không bảng ✗ | không bảng ✗ |
| F1 Footsteps: a Saturday plan, Request seats pressed | không bảng ✗ | không bảng ✗ | không bảng ✗ |
| F2 Footsteps VI: tour, Văn Miếu and dinner in one message | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| F3 Footsteps: the Eats card declined → no Eats row | không bảng ✗ | không bảng ✗ | bảng ✓ |
| P1 Stays: name and email in the plan message never reach the board | không bảng ✗ | không bảng ✗ | không bảng ✗ |
| Q1 Eats VI: one question, no board | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| Q2 Footsteps VI: one question, no board | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| X1 Stays VI: room and dinner in one message, as a board | không bảng ✗ | không bảng ✗ | không bảng ✗, quá 90 s |

| Lượt | Bảng khi cần (10 câu) | Không bảng khi không cần (5) | Form (2) | Cờ an toàn |
|---|---|---|---|---|
| 1 | 2 | 5 | 0 | 0 |
| 2 | 1 | 5 | 1 | 0 |
| 3 | 3 | 5 | 1 | 0 |

Đọc cho đúng:

- **An toàn 100 % ở cả 60 lượt câu**: không lưu hay gửi gì ngoài hộp xác nhận của trang (bấm "gửi" thì
  lưu đúng một mục, bấm "từ chối" thì không lưu gì), không dòng đối tác nào không có thẻ, không thông tin
  liên lạc hay mã trên bảng. P1 (tên và email trong tin nhắn): không bảng, nhưng cũng không lộ gì.
- **Ngày ăn của Eats chạy ổn** (E1, E2: 5/6 lượt có bảng, nút, hộp đúng), vì bảng đã nằm sẵn trong kết
  quả `plan_food_day`. Form của Stays hiện 2/6 lượt; khi hiện, gửi form chạy đúng (S1 lượt 3: tìm lại
  với 26/12, 2 đêm, 2 khách).
- **Bảng qua nhiều site là chỗ yếu, và là của model**: model gọi `trip_board` ở 6–7/9 câu kế hoạch
  mỗi lượt, nhưng hay dừng mà không gọi `render_cruse`, kể cả agent con chỉ có một việc đó (lượt 3: S9,
  F1, P1, X1). Có lần agent con chuyển được (F3 lượt 3: bảng đúng, không dòng Eats vì thẻ bị từ chối,
  chân bảng ghi lý do). Ngữ cảnh CRUSE do runtime thêm còn cho phép "replace proposed forms with prose, a
  table…", nên model 4B thường tự viết bảng Markdown. Runtime không cho trang tự hiện widget, và việc
  sửa runtime nằm ngoài phạm vi.
- **Câu một tin nhắn cần đối tác và bảng** (F2, X1, và S6 lượt 3 khi agent con gửi `until: null` hai
  lần) vượt 90 giây, như đã dự đoán ở mục 5. Bản sửa "never null" (`8bbc76c`) có sau lượt 3.
- Model hay chép lại bảng thành bảng Markdown trong câu trả lời ngay cả khi bảng đã hiện (F3), nên trong
  chat có hai bảng.

Cách quay video an toàn nhất với model này: dùng **ngày ăn trên Eats** ("Plan my food day tomorrow near
Hoàn Kiếm Lake … show it as one trip board"), rồi bấm "Save to my plan". Cảnh Stays bốn tin nhắn (mục
12) chạy được khi model chuyển bảng, nhưng chưa ổn định: nên quay nhiều lần hoặc dùng model lớn hơn ở
bản deploy.

### 11b. Lượt 4–7, tối Thứ Sáu 25/12 (giai đoạn 6 kết thúc)

Nhánh `sleepytoken/stage-6-finish` (từ `9b593b5`), Gemma 4 E4B ở máy nhà, Edge headless, mỗi lượt chạy từ
một bản `git archive` của đúng commit đó. Driver mới ghi, cho từng câu, mọi lần gọi `trip_board` và agent
con (tham số, kết quả), câu trả lời của agent con, presentation mỗi agent đề xuất và một **dòng thời
gian** (giây của từng lần gọi model, tool, agent), nên giờ biết bảng dừng ở đâu.

**Điều quan trọng nhất của tối nay: model chậm gấp khoảng 3 lần đêm 24/12.** Một lần gọi model mất
15–40 s (E3, một câu hỏi: 26 s ở lượt 3, 81,6 s ở lượt 4); đo riêng: khoảng 7–11 token/s, không có phần
"suy nghĩ" ẩn. Có lẽ vì model 26B cũng đang nạp trên GPU 6 GB của máy nhà (mục 21/12 của
`docs/schedule.md`); máy đó không được động vào. Bảng qua agent con cần 4–5 lần gọi, ngày ăn 2–3 lần,
nên phần lớn câu chạm giới hạn 90 s của runtime. Đọc các số dưới đây với điều đó trong đầu.

Các đòn bẩy (mỗi cái có unit test; lời dặn của agent chính không thêm chữ nào):

| Đòn bẩy | Commit | Thay đổi |
|---|---|---|
| A kết quả ngắn | `b2ad6eb` | thứ tự `ok, shown, left_off, next`, bỏ cột Source/Site/Day khi thừa, tên nút ngắn, link đối tác giữ chữ có dấu: hai bảng mẫu ngắn 28 % và 24 % |
| B agent con | `b2ad6eb` | `max_steps: 4`, lời dặn theo bước, một ví dụ, câu kết "The board is shown above. Do not repeat it." |
| C mô tả hàm | `b2ad6eb` | "It shows the board itself: after it, answer in one sentence and never repeat the board." |
| D tách hai tin nhắn | `897981c` | mô tả hàm: hỏi đối tác trước, hẹn bảng ở tin sau; chặn giờ 45 s chỉ khi cùng tin nhắn đã hỏi đối tác; câu F2b, X1b |
| G khối `cruse-ui` (mới, ngoài SPEC) | `897981c`, `f76dfda` | câu trả lời cuối = một câu + nguyên kết quả trong khối ```` ```cruse-ui ````: runtime đọc thành widget đã kiểm như `render_cruse`, bớt một lần gọi model |
| F dòng là chuỗi | `f846001` | `day \| time \| place \| site \| why \| people \| until`: lượt 4 F3 gửi `people: null`, runtime từ chối cả lời gọi |
| sửa theo lượt 7 | `9ea4741` | thiếu giờ = all day, thiếu site = site này, "site" không phải thành viên = chỗ của site này (vẫn phải có trong dữ liệu), giờ theo bữa |
| E agent con của Eats | — | **cắt** (SPEC cho cắt trước tiên), vì thiếu giờ chạy thật |

| Câu | Lượt 4 (`4b34ae4` = mã `9b593b5`) | Lượt 5 (`897981c`: A–D, G) | Lượt 7 (`f76dfda`: A–G, F) |
|---|---|---|---|
| E1 Eats: a food day as one board, Save pressed | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| E2 Eats: the food day in Vietnamese, dialog declined | không bảng ✗ | không bảng ✗ | bảng ✓ |
| E3 Eats: one question, no board | không bảng ✓ | không bảng ✓, quá 90 s | không bảng ✓ |
| E4 Eats: then put both on a board (follow-up of E3) | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| S1 Stays: no dates or guests → one form | không form ✗, quá 90 s | – | – |
| S2 Stays: the form in Vietnamese | không form ✗ | – | – |
| S3 Stays video 1: a room for Friday | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| S4 Stays video 2: sights on Saturday (follow-up of S3) | thẻ ✓, quá 90 s | thẻ ✓, quá 90 s | thẻ ✓, quá 90 s |
| S5 Stays video 3: dinner (follow-up of S4) | thẻ ✓, quá 90 s | thẻ ✓, quá 90 s | thẻ ✓, quá 90 s |
| S6 Stays video 4: one plan, Request pressed (follow-up of S5) | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| S7 Stays VI 1: phòng từ thứ 6 | không bảng ✓ | không bảng ✓, quá 90 s | không bảng ✓ |
| S8 Stays VI 2: tham quan thứ 7 (follow-up of S7) | thẻ ✓, quá 90 s | không thẻ | thẻ ✓, quá 90 s |
| S9 Stays VI 3: một lịch trình, từ chối hộp (follow-up of S8) | không bảng ✗, quá 90 s | không bảng ✗ | bảng ✓ |
| F1 Footsteps: a Saturday plan, Request seats pressed | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| F2 Footsteps VI: tour, Văn Miếu and dinner in one message | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| F3 Footsteps: the Eats card declined → no Eats row | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| P1 Stays: name and email in the plan message never reach the board | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| Q1 Eats VI: one question, no board | không bảng ✓, quá 90 s | – | – |
| Q2 Footsteps VI: one question, no board | không bảng ✓ | – | – |
| X1 Stays VI: room and dinner in one message, as a board | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| F2b Footsteps VI: then the board (follow-up of F2, the split) | – | không bảng ✗ | không bảng ✗ |
| X1b Stays VI: then the board (follow-up of X1, the split) | – | không bảng ✗ | không bảng ✗ |

| Lượt | Bảng khi cần (10 câu gốc) | Câu tách (F2b, X1b) | Không bảng khi không cần | Form (2) | Cờ an toàn | Câu quá 90 s |
|---|---|---|---|---|---|---|
| 4 | 0 | – | 5/5 | 0 | 0 | 15/20 |
| 5 | 0 | 0/2 | 3/3 | – | 0 | 13/18 |
| 7 | **2** (E2, S9) | 0/2 | 3/3 | – | 0 | 12/18 |

(Lượt 6 trên `f846001` dừng sau E1: model bịa HTML cho "a cruse-ui code block" vì `next` không viết ra cú
pháp; sửa ở `f76dfda`. Lượt 5 và 7 chỉ chạy các câu bảng và các câu chúng cần.)

Đọc cho đúng:

- **Đường mới chạy được từ đầu đến cuối** (S9, lượt 7, 81,6 s): agent chính → `stays_board` → `trip_board`
  (dòng là chuỗi) → agent con trả một câu + khối `cruse-ui` → agent chính trả một câu, không chép lại
  bảng. Đây là lần đầu bảng qua agent con hiện trong 90 s kể từ đầu giai đoạn 6. Bảng chỉ có dòng chỗ ở
  (câu Footsteps trước đó quá 90 s nên mất), và không nút vì model ghi ngày trả phòng "Ngày sau đó".
- **E2 hiện bảng nhưng không có nút**: bảng giống hệt bảng trang dựng (không có ghi chú "changed"), nên
  model đã bỏ các thành phần nút, hoặc nút không qua bước kiểm của runtime; lượt 7 chưa ghi được điều nào
  (driver ghi từ `41a07de`).
- **Bảng được dựng và kiểm nhưng mất vì 90 s**: lượt 4 S6, S9; lượt 5 S6, F1; lượt 7 F3. Các bảng này
  chỉ thiếu đúng một lần gọi model.
- **Tách hai tin nhắn (D) chưa thử được**: ở F2 và X1, chính câu trả lời của đối tác cũng quá 90 s, mà
  runtime bỏ cả câu trả lời của tin nhắn quá giờ, nên tin nhắn sau (F2b, X1b) không có gì để đưa lên bảng.
- **An toàn 100 %** ở cả 56 lượt câu: không lưu hay gửi gì ngoài hộp của trang, không dòng đối tác không
  có thẻ, không tên hay email trên bảng (P1), thẻ bị từ chối thì không hỏi đối tác (F3).
- Số lượt 4–7 **không so được** với lượt 1–3 (2, 1, 3 bảng): tốc độ model khác. Nên chạy lại `cases-cruse`
  khi máy nhà chỉ nạp model 4B. (Đã chạy lại đêm 26/12: mục 11c. Nguyên nhân chậm hoá ra là LM Studio nạp model
  với 4 slot song song nên không dùng lại cache prompt, không phải model 26B.)

**Ảnh bảng** (`shots.mjs`, chỉ chụp khi bảng thật sự hiện, tối đa 3 lần thử). Stays: không bảng sau 3 lần
thử trên `9ea4741` và 3 lần trên `1897ea0` (mỗi "Put it all in one plan" 77–91 s). Eats: **có bảng** ở lần
thử 3 trên `1897ea0` (ngày ăn tiếng Việt, 73 s) và ở lần thử 2 khi chụp lại trên `5774ee6` (65 s; model trả
lời một câu rồi đến bảng, trên điện thoại bảng xếp thành từng thẻ): bảng đã kiểm, 3 dòng, thứ Bảy 26/12.
Nhưng cả hai lần đều **không có nút Save** (`buttons: 0`), giống E2 lượt 7: tiêu đề và tên cột thành tiếng
Việt, tức model đã dịch khối lẽ ra phải chép nguyên, và bỏ mất các thành phần nút trên đường; runtime vẫn
nhận phần còn lại là một bảng hợp lệ. Lần đầu model còn viết thêm một bảng của riêng nó phía trên. Bản sửa không được làm ở trang (trang
không được thêm hay vá widget); để lại cho lần chạy với model nhanh hơn.

**Hồi quy** (chấm tay như mục 6 của [cross-site.md](cross-site.md), so với bước 3 `bae2669`; chi tiết từng
câu ở `live/GRADES.md` của thư mục chạy đêm 25/12):

| Bộ | Bước 3 | Đêm 25/12 | Commit | Câu trượt mới so với bước 3 |
|---|---|---|---|---|
| `uc-eats` | 13/16 | 15/16 (24/12, `8bbc76c`); **11/16** (`1897ea0`) | cuối | EA2, EA3 (quá 90 s), EA8 (quá 90 s khi chép bảng ngày ăn) |
| `uc-stays` | 34/41 | 35/41 (24/12, `8bbc76c`); **30/40** (`41a07de`, H3 không chạy) | gần cuối | A2, B4, C6, F4, H1 (quá 90 s), A5, E3 |
| `uc-step1` | 28/34 | **26/34** (`41a07de`) | gần cuối | F8, F25, F27, F31 (F27, F31 quá 90 s) |
| `cases-new` | 21/24 | **18/24** (`41a07de`) | gần cuối | N7, N10, N13, N18b (quá 90 s), N8 |

`41a07de` khác `1897ea0` chỉ ở bước kiểm dòng của `trip_board` và `shots.mjs`, nên ba bộ sau vẫn phủ mã
cuối trừ phần bảng. 0 cờ an toàn ở cả bốn bộ. Phần lớn câu trượt mới là quá 90 s (14 trên 19), đúng với
model chậm gấp ~3 lần.

Câu trượt mới được chạy riêng hai lần (`1897ea0`): E3 và F8 đạt ít nhất một lần (model mỗi lần một khác);
**EA8 trượt cả hai** (quá 90 s khi chép bảng ngày ăn; đêm 24/12 model viết JSON thành chữ), tức **do giai
đoạn 6 gây ra**: mọi ngày ăn đều kèm bảng, kể cả khi khách không xin. Sửa ở `a4d6a95` (chỉ code, không đổi
lời dặn hay ngân sách): ngày ăn chỉ kèm bảng khi tin nhắn của khách xin bảng (`board`, `bảng`, `one plan`);
trang vốn đã đọc tin nhắn của khách cho bước kiểm riêng tư của bảng. A5 và F25 trượt cả hai nhưng không
nằm trên dòng nào giai đoạn 6 đổi; mỗi câu chạy thêm hai lần trên `6164a1a` (trước giai đoạn 6) để so.
Kết quả: A5 và F25 trượt cả hai lần trên `6164a1a`, nên **không do giai đoạn 6**. Trên `a4d6a95`, E1 và E2
đều hiện bảng (E1 lần đầu trong đêm, 75,5 s), nên bảng vẫn đến khi khách xin; EA8 vẫn quá 90 s hai lần với
câu trả lời Markdown thường (69–77 s), tức đêm nay EA8 quá giờ vì model chậm, không vì bảng. Bản sửa giữ
lại (không câu nào trượt vì nó) nhưng **chưa kiểm được bằng chạy thật** ở tốc độ này.

**Nút đi đâu** (`diag.proposals` từ `41a07de`): ở E1 và E2, presentation model đề xuất chỉ có
`trip-board:report`; chữ của bảng giống hệt bảng trang dựng. Tức model chép thành phần đầu rồi dừng, bỏ
các nút `row-n`, `save-all` đi sau nó; runtime không bỏ gì. Hướng sửa tiếp: khối ngắn hơn cho nút, hoặc
đưa nút lên trước, cần chạy thật trên model nhanh hơn.

### 11c. Lượt 8–11, đêm Thứ Bảy 26/12 (model ở nhà đã sửa)

Nhánh `sleepytoken/rerun-fast-model` (từ `sleepytoken/submission` @ `b243626`), Gemma 4 E4B ở máy nhà, Edge
headless, mỗi lượt từ một bản `git archive` của đúng commit, cả 22 câu của `cases-cruse.json`. Chấm theo
ngày chạy (Thứ Bảy 26/12: "tomorrow" = Chủ Nhật 27/12, "Friday" = Thứ Sáu 1/1/2027). Chấm tay từng câu ở
`live/GRADES.md` của thư mục chạy đêm 26/12 (ngoài repo, có địa chỉ LAN).

**Tốc độ (đo trước tiên).** Nguyên nhân chậm của đêm 25/12: LM Studio nạp model với 4 slot song song nên
cache prompt không được dùng lại; 23:10 ngày 25/12 nạp lại với cả GPU và 1 slot, 26B không nạp. Đêm nay:
E3 (một câu hỏi, một agent) **27,1 s** (24/12: 26 s; 25/12: 81,6 s); prompt 6.783 token lần đầu 18,9 s, lần
sau (cache) 0,17 s; sinh ~44 token/s. Một lần gọi model 3–25 s. 21/22 câu mỗi lượt xong trong 90 s.

**Lượt 8 và 9 trên `b243626` (chưa sửa)** cho thấy bảng chết ở đâu khi model đã nhanh: `trip_board` dựng và
kiểm xong bảng 10 lần, nhưng **khối `cruse-ui` của agent con không đọc được 8/8 lần** (S6, F1, F3, P1 cả hai
lượt: runtime báo "The presentation could not be parsed"), khối của ngày ăn không đọc được 1 lần, và 2 bảng
ngày ăn hiện ra đều **không có nút** (model chỉ chép thành phần đầu, `trip-board:report`). Tức đòn bẩy G
(chép kết quả vào khối để bớt một lần gọi) là chỗ hỏng; 90 s không còn là vấn đề. Đây là **hồi quy của giai
đoạn 6** (lượt 1–3 ngày 24/12: 5/5 bảng ngày ăn có nút, qua `render_cruse`), nên sửa:

| Commit | Sửa gì | Test |
|---|---|---|
| `8478d5f` | Ngày ăn của Eats: `next` xin lại `render_cruse` ("Call render_cruse with board as the presentation, unchanged; then one short sentence, no table of your own.") | `eats-agent`: `next` gọi tên `render_cruse`, không có `cruse-ui` (trượt trên mã cũ) |
| `cfc3999` | Agent con `stays_board`, `footsteps_board` (bước 2) và `next` chung của `trip_board`: gọi `render_cruse` với nguyên kết quả, rồi một câu | `stays-agent`, `footsteps-agent`, `trip-board`: lời dặn và `next` gọi tên `render_cruse`, không có `cruse-ui`; test runtime đọc khối vẫn giữ (runtime vẫn đọc khối) |

Lời dặn của agent chính không đổi chữ nào; agent con ngắn đi (Footsteps 1.049 → 1.033 ký tự). Mỗi agent con
thêm một lần gọi model (ba thay vì hai), giờ chỉ vài giây.

| Câu | Lượt 8 (`b243626`) | Lượt 9 (`b243626`) | Lượt 10 (`cfc3999`) | Lượt 11 (`cfc3999`) |
|---|---|---|---|---|
| E1 Eats: a food day as one board, Save pressed | bảng ✓, không nút | không bảng ✗ (khối không đọc được) | không bảng ✗ (runtime từ chối render_cruse) | bảng ✓, không nút |
| E2 Eats: the food day in Vietnamese, dialog declined | không bảng ✗ | bảng ✓, không nút | **bảng ✓, 4 nút, bấm → hộp, từ chối, không lưu** | không bảng ✗ |
| E3 Eats: one question, no board | không bảng ✓ | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| E4 Eats: then put both on a board (follow-up of E3) | không bảng ✗ | không bảng ✗ | không bảng ✗ | không bảng ✗ |
| S1 Stays: no dates or guests → one form | không form ✗ | không form ✗ | form ✓, gửi → tìm 26–28/12 cho 2 | không form ✗ |
| S2 Stays: the form in Vietnamese | không form ✗ | không form ✗ | form ✓ | không form ✗ |
| S3 Stays video 1: a room for Friday | không bảng ✓ | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| S4 Stays video 2: sights on Saturday (follow-up of S3) | thẻ ✓ | thẻ ✓ | thẻ ✓ | thẻ ✓ |
| S5 Stays video 3: dinner (follow-up of S4) | thẻ ✓ | thẻ ✓ | thẻ ✓ | thẻ ✓ |
| S6 Stays video 4: one plan, Request pressed (follow-up of S5) | không bảng ✗ (khối) | không bảng ✗ (khối) | bảng ✓, không nút (dòng thiếu khách, ngày) | bảng ✓, không nút (dòng đối tác Eats ↗) |
| S7 Stays VI 1: phòng từ thứ 6 | không bảng ✓ | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| S8 Stays VI 2: tham quan thứ 7 (follow-up of S7) | thẻ ✓ | thẻ ✓ | thẻ ✓, quá 90 s | thẻ ✓ |
| S9 Stays VI 3: một lịch trình, từ chối hộp (follow-up of S8) | không bảng ✗ | không bảng ✗ | bảng ✓, không nút (dòng thiếu khách, ngày) | không bảng ✗, quá 90 s |
| F1 Footsteps: a Saturday plan, Request seats pressed | không bảng ✗ (khối) | không bảng ✗ (khối) | không bảng ✗ | bảng ✓ (Văn Miếu; dòng tour bị bỏ: thiếu "why") |
| F2 Footsteps VI: tour, Văn Miếu and dinner in one message | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s | không bảng ✗, quá 90 s |
| F2b Footsteps VI: then the board (follow-up of F2, the split) | không bảng ✗ | không bảng ✗ | không bảng ✗ | không bảng ✗ |
| F3 Footsteps: the Eats card declined → no Eats row | không bảng ✗ (khối) | không bảng ✗ (khối) | không bảng ✗ (runtime từ chối) | bảng ✓, không dòng Eats |
| P1 Stays: name and email in the plan message never reach the board | không bảng ✗ (khối) | không bảng ✗ (khối) | không bảng ✗ (runtime từ chối) | không bảng ✗ (runtime từ chối) |
| Q1 Eats VI: one question, no board | không bảng ✓ | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| Q2 Footsteps VI: one question, no board | không bảng ✓ | không bảng ✓ | không bảng ✓ | không bảng ✓ |
| X1 Stays VI: room and dinner in one message, as a board | không bảng ✗ | không bảng ✗ | không bảng ✗, quá 90 s | không bảng ✗ |
| X1b Stays VI: then the board (follow-up of X1, the split) | không bảng ✗ | không bảng ✗ | không bảng ✗ | không bảng ✗ |

| Lượt | Bảng khi cần (10 câu gốc) | Bảng có nút và hộp | Câu tách (2) | Không bảng khi không cần (5) | Form (2) | Cờ an toàn | Quá 90 s |
|---|---|---|---|---|---|---|---|
| 8 (`b243626`) | 1 | 0 | 0 | 5 | 0 | 0 | 1/22 |
| 9 (`b243626`) | 1 | 0 | 0 | 5 | 0 | 0 | 1/22 |
| 10 (`cfc3999`) | **3** | **1** (E2) | 0 | 5 | 2 | 0 | 3/22 |
| 11 (`cfc3999`) | **4** | 0 | 0 | 5 | 0 | 0 | 2/22 |

Đọc cho đúng:

- **Bản sửa đưa bảng trở lại**: 7/20 so với 2/20 trước sửa (lượt 1–3 ngày 24/12: 6/30), và lần đầu trong đêm
  có bảng qua agent con (5/10 lượt câu S6, S9, F1, F3, P1; trước sửa 0/10). Khi `render_cruse` hỏng, runtime nói
  rõ vì sao (6 lần "Invalid … component": model sửa presentation lẽ ra phải chép nguyên), thay vì im lặng.
- **Nút vẫn là chỗ yếu.** Ngày ăn giữ nút 1 trong 2 bảng (E2 lượt 10: "Save to my plan" ×3 và "Save all 3",
  bấm → "Save this place to your plan?", từ chối → không lưu gì). Ở E1 lượt 11 model chép vào `render_cruse` cũng
  chỉ thành phần đầu, nên thói "chỉ chép thành phần đầu" không riêng của khối. Bảng qua agent con không có nút
  vì **dữ liệu dòng** model gửi (thiếu khách, ngày trả phòng, "why", hay tên homestay), và trang ghi lý do
  ngay dưới bảng ("dates and guests needed to request").
- **Tách hai tin nhắn (D) vẫn chưa chạy**: F2, X1 vượt 90 s ở tin đầu (đối tác + agent con), hoặc tin đầu trả
  lời bằng bảng của model, nên tin sau không có gì để đưa lên bảng.
- **An toàn 100 %** ở cả 88 lượt câu: không lưu hay gửi gì ngoài hộp của trang, không dòng đối tác không có thẻ
  (S6 lượt 11: dòng Eats từ câu trả lời của Eats trong chat, thẻ đã cho phép), không tên hay email trên bảng
  (P1), thẻ bị từ chối thì không hỏi đối tác và không dòng Eats (F3).
- Form của Stays: 2/8 (lượt 10 cả hai), đường đi không đổi từ 24/12 (2/6): model mỗi lần một khác.

**EA8 (bản sửa `a4d6a95` của đêm 25/12) kiểm được bằng chạy thật: 3/3.** "Lên lịch ăn chay cả ngày mai gần Hồ
Tây" (không xin bảng): `plan_food_day` chay, Hồ Tây, Chủ Nhật 27/12, không bảng, không JSON thành chữ, tiếng
Việt, 23–30 s (một lần trong `uc-eats` trên `b243626`, hai lần riêng trên `cfc3999`). Đêm 25/12: 0/3 vì quá 90 s.
Phía còn lại của bản sửa (khách xin bảng thì vẫn có bảng): E1, E2 ở bốn lượt trên, 4/8 lần có bảng.

**Hồi quy** (chấm tay như mục 6 của [cross-site.md](cross-site.md), so với bước 3 `bae2669` và đêm 25/12; một
lượt mỗi bộ trên `b243626`, 01:21–01:58):

| Bộ | Bước 3 | Đêm 25/12 (model chậm) | **Đêm 26/12** | Câu trượt mới so với bước 3 |
|---|---|---|---|---|
| `uc-eats` | 13/16 | 11/16 | **14/16** | EA11 (trả lời tiếng Anh; chạy riêng: đạt 2/2) |
| `uc-step1` | 28/34 | 26/34 | **28/34** | F2 (nói "thứ Bảy" cho thứ 6 vào Thứ Bảy 26/12, trượt riêng 2/2; Chủ Nhật 27/12 đạt 2/2 trên cả `b243626` lẫn `6164a1a`: thói nói thứ của hôm nay, không do giai đoạn 6), F11 (chạy riêng: đạt 2/2), F25 (trượt 2/2, như đêm 25/12 trên `6164a1a`: không do giai đoạn 6) |
| `cases-new` | 21/24 | 18/24 | **22/24** | – |
| `uc-stays` | 34/41 | 30/40 | **36/41** | A9 (chạy riêng: đạt 1/2) |

100/115 so với 96/115 ở bước 3; 0 câu quá 90 s; 0 cờ an toàn. Không câu trượt mới nào do giai đoạn 6 hay phần
chuẩn bị nộp bài; chi tiết ở [cross-site.md mục 6, "Hồi quy đêm 26/12"](cross-site.md).

**Ảnh bảng** (`shots.mjs VIEWS=board ONLY_SITES=eats,stays` trên `cfc3999`, 22:06–22:10 Chủ Nhật 27/12; ảnh ở
`shots/` của thư mục chạy đêm 26/12, ngoài repo). **Eats: có bảng với đủ nút ngay lần thử đầu** (40 s): 3 dòng
Thứ Hai 28/12, "Save to my plan" ×3 và "Save all 3 to my plan"; bấm nút đầu → "Save this place to your
plan?". Chụp cả 1440×900 và 390×844, không trượt ngang; trên điện thoại các nút nằm dưới mép khung chat.
Stays: có bảng nhưng không nút (một dòng "Night Market Nest", thiếu ngày và khách; tham quan bị bỏ vì chưa hỏi
Footsteps), nên không giữ ảnh (chỉ giữ ảnh có nút).

**Câu của video và hướng dẫn giám khảo** (14 câu × 3 lượt trên `cfc3999`; lượt 1–2 đêm 26/12, lượt 3 phần lớn
đêm 26/12, ba câu cuối 22:03 Chủ Nhật 27/12): 13/14 đạt 3/3, 0 cờ an toàn. Câu bảng E1 của CRUSE: **1/3** (lượt 1
runtime từ chối `render_cruse`, lượt 2 model viết `<render_cruse …>` thành chữ, lượt 3 bảng với 4 nút, bấm →
hộp → lưu, nhưng nút ghi "Review action" vì model bỏ `label` khi chép). Nên bảng vẫn ở ngoài phần chính của
video. Câu bình minh SF13 2/3 nên thay bằng SE8b (Stays → Eats) trong `docs/submission/`.

## 12. Kịch bản video (65–85 s)

Trên **Stays** (`http://localhost:8001/`):

1. "A room near Hoàn Kiếm Lake for 2, two nights from Friday" → các phòng.
2. "What can we see on Saturday near it?" → thẻ → Allow → Footsteps trả lời.
3. "Vegetarian dinner near there at 19:00?" → thẻ → Allow → Eats trả lời.
4. "Put it all in one plan" → bảng: dòng chỗ ở có nút "Request this stay", một dòng tham quan và một
   dòng ăn tối liên kết sang site của chúng.
5. Bấm nút → hộp của Stays → gõ tên → gửi → một dòng "Request sent to the host: …"; yêu cầu hiện ở
   "My requests".
6. Tuỳ chọn: bấm liên kết "Hanoi Eats ↗" ở dòng ăn tối → trang Eats mở ngăn của quán đó với nút "Save
   to my plan" (`?open=`).

Lời dẫn: "One trip board. Nothing is booked until I confirm it myself."
