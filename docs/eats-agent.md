# Agent của Hanoi Eats

Làm 18–19/12/2026 trên nhánh `UI-dev`. Đây là site đầu tiên có agent, nên phần khung (build
`.hocon`, nối runtime vào trang, test, server dev) làm ở đây và Stays, Footsteps dùng lại.
Thiết kế chung cho cả 3 site: [architecture.md](architecture.md).

Tóm tắt:

- **Mạng `hanoi_eats`** có 1 agent là `eats_guide`. Nó có 8 action bọc `EatsService`: 5 action đọc
  (tìm quán, xem quán, xem lịch, lập lịch ăn cả ngày, xuất lịch `.ics`) và 3 action ghi vào lịch
  trình (lưu một quán, lưu cả ngày, xoá). Ghi thì phải qua hộp xác nhận.
- **Không có server chạy agent.** Runtime chạy trong trình duyệt của khách. Model là LM Studio ở
  nhà (khi dev) hoặc OpenRouter bằng key của khách (BYOK).
- **Site khác mượn được 3 action đọc** (`search_eateries`, `get_eatery`, `plan_food_day`) qua `bridge/`. Site
  khác không đọc được lịch trình của khách và không ghi được gì.
- **Chạy thật với Gemma 4 E4B** (LM Studio, 19/12): cả 9 câu đều đạt, chậm nhất 49 giây. Xem
  [mục 6](#6-chạy-thật-với-model-1912).

## 1. Kiến trúc

### 1a. Trong trang Eats: agent gọi tool thế nào

```mermaid
flowchart TB
  K([Khách])
  LLM["Model<br/>LM Studio ở nhà / OpenRouter"]
  subgraph B["Trình duyệt của khách · trang Hanoi Eats"]
    CHAT["Khung chat · site.js"]
    subgraph RT["Runtime · runtime/"]
      AG["Agent eats_guide<br/>lời dặn: hanoi_eats.network.json"]
      RUN["Runner<br/>vòng lặp gọi tool · tối đa 8 bước · 90 s"]
      REG["8 tool website_*<br/>đăng ký bởi site-actions.js"]
    end
    DLG["Hộp xác nhận · site.js"]
    subgraph CODE["Code của trang (dùng chung với giao diện)"]
      PAGE["EatsPage · trả kết quả gọn"]
      SVC["EatsService · luật"]
      DATA[("eateries.json · lịch trình localStorage")]
    end
  end

  K -->|câu hỏi| CHAT --> AG --> RUN
  RUN <-->|"① ② HTTP POST /chat/completions"| LLM
  RUN -->|"③ gọi hàm JS"| REG
  REG -->|"④ execute()"| PAGE --> SVC --> DATA
  REG -.->|"lưu / xoá"| DLG
  DLG -.->|"hỏi khách"| K
```

Một câu hỏi chạy như sau:

1. **Runner gửi model** lời dặn của `eats_guide`, câu hỏi và danh sách 8 tool. Mỗi tool có tên,
   mô tả và JSON Schema cho tham số. Gửi bằng `HTTP POST /chat/completions` theo chuẩn OpenAI.
2. **Model trả về `tool_calls`**: tên tool và tham số, ví dụ
   `website_search_eateries {"cuisine": "Phở", "near": "old-quarter", "time": "07:00"}`.
   Runtime kiểm tra tham số theo schema trước, sai thì báo lại model.
3. **Runner gọi tool bằng hàm JS ngay trên trang**, không qua mạng.
4. **Tool chạy code của trang** (`EatsPage` → `EatsService`), đúng code mà giao diện dùng. Tool lưu
   hoặc xoá (`irreversible`) thì trang mở hộp xác nhận trước, khách bấm đồng ý mới chạy.
5. **Kết quả JSON quay lại runner**, runner gửi tiếp cho model (quay lại bước 1). Lặp đến khi model
   trả lời bằng chữ, tối đa 8 bước và 90 giây.

### 1b. Site khác gọi Eats thế nào

Ví dụ khách đang ở Hanoi Stays hỏi cả phòng lẫn quán ăn. Phía Eats đã xong; phía Stays làm
20–21/12.

```mermaid
sequenceDiagram
  actor K as Khách (đang ở Hanoi Stays)
  participant SR as Runtime của Stays<br/>(trình duyệt khách)
  participant LS as Model của Stays
  participant EF as Hanoi Eats<br/>file tĩnh
  participant EB as Hanoi Eats<br/>bridge (iframe ẩn)

  K->>SR: "Phòng gần Hồ Gươm, và quán bún chả gần đó?"
  SR->>LS: stays_desk + tool hanoi_eats (từ links.json)
  LS-->>SR: gọi hanoi_eats("bún chả gần Hồ Gươm")
  SR->>K: Thẻ hỏi: liên hệ Hanoi Eats? (host + 140 ký tự đầu)
  K->>SR: Allow
  SR->>EF: HTTP GET agent-manifest.json, hanoi_eats.network.json (CORS *)
  SR->>EB: mở bridge/action-bridge.html, kết nối MessageChannel
  EB-->>SR: chia sẻ 3 tool: search_eateries, get_eatery, plan_food_day
  Note over SR: Chạy eats_guide ngay trong trình duyệt khách<br/>chỉ nhận câu hỏi: không lịch sử chat, không sly_data
  SR->>LS: eats_guide + 3 tool (model và key của Stays)
  LS-->>SR: gọi website_search_eateries
  SR->>EB: postMessage: search_eateries {...}
  EB-->>SR: kết quả JSON (bridge tự đọc eateries.json)
  SR->>LS: kết quả
  LS-->>SR: câu trả lời của eats_guide
  SR->>LS: stays_desk ghép câu trả lời
  SR->>K: Phòng + quán bún chả
```

- **Server của Eats chỉ nhận các lệnh GET file tĩnh.** Agent của Eats chạy trong trình duyệt
  của khách, trên trang Stays, dùng model và key của Stays. Eats không bao giờ nhận key, lịch
  sử chat hay `sly_data`.
- **Tool đi qua bridge.** Bridge là trang `bridge/action-bridge.html` của Eats, mở trong iframe
  ẩn. Hai bên nói chuyện bằng `postMessage` qua `MessageChannel`. Code tool vẫn chạy trên origin
  của Eats, và bridge tự đọc `eateries.json`.
- **Bridge chỉ chia sẻ 3 tool đọc** (`search_eateries`, `get_eatery`, `plan_food_day`), cho mọi site (`"*"`). Lịch
  trình trong bridge luôn rỗng, nên site khác không thấy lịch trình của khách. Tool lưu/xoá không
  chia sẻ.
- **Stays chỉ gọi được Eats nếu đã khai** Eats trong `links.json` và `allowed_peers` của nó.
  Trước khi liên hệ, khách phải bấm Allow trên thẻ hỏi.
- **Giới hạn mỗi câu hỏi:** gọi tối đa 4 site đối tác (mỗi mạng 1 lần), 24 lần gọi agent, 90 giây.

### 1c. Ai nói với ai, bằng kênh gì

| Từ → tới | Kênh | Mang gì |
|---|---|---|
| Runtime → model | `HTTP POST /chat/completions` (chuẩn OpenAI) | Lời dặn, lịch sử chat, tool (JSON Schema) |
| Model → runtime | Câu trả lời HTTP có `tool_calls` | Tên tool + tham số, hoặc câu trả lời bằng chữ |
| Runtime → tool trên trang | Gọi hàm JS (`execute`) | Tham số đã kiểm tra theo schema |
| Runtime → khách (lưu/xoá) | Hộp `<dialog>` của `site.js` | Quán, địa chỉ, ngày, giờ |
| Site khác → file của Eats | `HTTP GET` file tĩnh, CORS `*` | `agent-manifest.json`, `hanoi_eats.network.json` |
| Site khác → tool của Eats | iframe ẩn `bridge/action-bridge.html` + `postMessage` | Chỉ 3 tool đọc |
| Site khác → model | Model và key của site khác | Eats không nhận gì |

## 2. Các lớp code

| Lớp                      | File                                           | Việc                                                                                                                                                       | Không làm                  |
| ------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Luật                     | `js/services/eats-service.js`                | Tìm, lọc, giờ mở cửa, lưu và xoá. Thêm `checkSave` / `checkRemove`: kiểm tra mà không ghi gì                                               | Không biết agent tồn tại |
| Dịch cho agent           | `js/agent/eats-page.js` (`EatsPage`)       | Đổi tham số agent gửi (`near: "lake"`, `date`, `time`) thành bộ lọc; đổi kết quả thành chữ; từ chối trả `{ok:false, reason, field}` | Không có luật riêng      |
| Định nghĩa action      | `js/agent/eats-actions.js` (`EatsActions`) | Tên, mô tả, schema, `effect` của từng action                                                                                                         | Không có logic             |
| Đăng ký cho trang      | `site-actions.js`                            | Chờ `App.ready` rồi đăng ký cả 8 action                                                                                                             |                              |
| Đăng ký cho site khác | `bridge/bridge-actions.js`                   | Đăng ký 3 action đọc, `availability: "bridge"`, `callerOrigins: ["*"]`                                                                             | Không đăng ký action ghi |
| Khung chat                | `site.js`                                    | Gắn runtime vào `#agent-app`; lời chào; chữ trong hộp xác nhận; kiểm tra trước khi mở hộp                                                    |                              |
| Lời dặn agent           | `agents/hanoi_eats.hocon`                    | Luật trả lời, cách dùng tool, câu mẫu                                                                                                                |                              |

`js/app.js` có thêm `App.page` và `App.ready`. `App.ready` là promise, resolve khi trang tải
xong dữ liệu. `site.js` và `site-actions.js` đều chờ nó, nên agent không bao giờ chạy trên trang
chưa có dữ liệu.

## 3. Action

| Action               | Effect                 | Làm gì                                                                                                                                                 | Trên trang            | Site khác                            |
| -------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------- |
| `search_eateries`  | read                   | Tìm theo tên/phố (không dấu cũng được), loại món, gần đâu (6 mốc, vị trí khách, hoặc gần một quán: `nearPlace`), ngày giờ, chỉ quán đang mở, đồ chay, quán guide khen. Tối đa 8 quán | ✅                     | ✅ `"*"`                            |
| `get_eatery`       | read                   | Một quán (theo id hoặc tên + phố) đầy đủ: giờ cả tuần, liên hệ, lời Wikivoyage, link Google Maps, nguồn                                                              | ✅                     | ✅ `"*"` (lịch trình luôn rỗng) |
| `get_plan`         | read                   | Hôm nay là ngày gì, mấy giờ, lịch trình đã lưu                                                                                                | ✅                     | ❌                                    |
| `save_to_plan`     | **irreversible** | Lưu quán (id hoặc tên + phố) vào ngày, giờ tuỳ chọn                                                                                                                  | ✅ có hộp xác nhận | ❌                                    |
| `remove_from_plan` | **irreversible** | Xoá quán khỏi một ngày                                                                                                                              | ✅ có hộp xác nhận | ❌                                    |
| `plan_food_day` | read | Lịch ăn cả ngày: mỗi bữa (sáng 07:30, trưa 12:00, cà phê 15:00, tối 19:00, nhậu 21:30) một quán đúng loại, mở đúng giờ, gần quán trước, kèm 2 lựa chọn khác. Không lưu gì | ✅ | ✅ `"*"` |
| `save_day_to_plan` | **irreversible** | Lưu nhiều quán cho một ngày sau **một** hộp xác nhận; lưu hết hoặc không lưu gì | ✅ có hộp xác nhận | ❌ |
| `export_plan` | read | Tải lịch trình (hoặc một ngày) về dạng `.ics` cho Google/Apple/Outlook Calendar | ✅ | ❌ (bridge không có trang để tải) |

**Vì sao lưu/xoá là `irreversible` chứ không phải `write`:** runtime chỉ mở hộp xác nhận cho
`irreversible`, còn `write` thì chạy luôn. Mình muốn khách thấy và đồng ý trước khi lịch trình
đổi (chốt 18/12, lựa chọn A).

Hai luật mà model không lách được, vì nằm trong code chứ không nằm trong lời dặn:

- **Quán không có giờ thì luôn là `hours unknown`**, không bao giờ là `open`. Lọc "chỉ quán
  đang mở" sẽ bỏ các quán này, trừ khi tìm theo tên (xem lỗi câu 5 ở mục 6).
- **`cuisine` và `near` là danh sách cố định (enum)** lấy từ dữ liệu thật. Model gửi "Pizza Hut"
  hay "airport" thì runtime chặn ngay, trước khi action chạy.

## 4. Lưu một quán: từng bước

```mermaid
sequenceDiagram
  actor K as Khách
  participant A as Agent
  participant T as Trang Eats

  K->>A: Lưu Bún Chả Hương Liên tối 24/12, 19:00
  A->>T: tìm "Hương Liên"
  T-->>A: quán đó, kèm id
  A->>T: lưu (id, 24/12, 19:00)
  Note over T: Kiểm tra trước: ngày đã qua? giờ sai? quán lạ?<br/>Sai thì từ chối luôn, không hỏi khách
  T->>K: Hộp xác nhận: quán, địa chỉ, ngày, giờ
  K->>T: bấm "Save to my plan"
  T-->>A: đã lưu
  A->>K: Đã lưu vào lịch trình
```

- Khách bấm "Don't save" thì không có gì thay đổi, agent báo là không lưu.
- Model không tự bấm xác nhận được. Ở nơi không có hộp xác nhận (ví dụ site khác gọi sang),
  agent không thấy tool lưu/xoá.
- Hộp mở ra thì con trỏ nằm ở tiêu đề, nên lỡ bấm Enter cũng không lưu.

## 5. Model: dev và khi deploy

| Lúc nào | Model | Khách cần key? |
|---|---|---|
| Dev trên máy mình (`npm run serve` + `config.local.json`) | LM Studio ở nhà, Gemma 4 E4B, qua Tailscale | Không |
| Khách tự chọn (⚙ trong khung chat) | OpenRouter bằng key của khách | Có, key của họ |
| Deploy, giai đoạn 5 | Proxy của site (Cloudflare Worker) | Không |
| Deploy nhưng chưa có proxy | OpenRouter | Có |

- **Địa chỉ máy nhà không nằm trong git.** Nó nằm trong `config.local.json` (gitignore).
  `serve.mjs` chỉ thay địa chỉ trong bản gửi cho trình duyệt, file trên ổ đĩa vẫn ghi OpenRouter.
  Có test kiểm tra điều này.
- **Key của khách chỉ gửi tới OpenRouter**, không bao giờ tới model của site, và không nằm trong
  repo.
- `serve.mjs` cũng gửi kèm header CORS và CSP giống lúc deploy, nên lỗi header lộ ra ngay khi dev.

### Bật LM Studio ở máy nhà

Server chỉ mở trên IP Tailscale, không mở ra LAN hay internet:

```shell
ssh vu "%USERPROFILE%\.lmstudio\serve-hanoi.cmd && lms log stream"
```

`serve-hanoi.cmd` (trên máy Windows) chạy 2 lệnh:

```
lms server start --port 1234 --bind <home-model-host> --cors
lms load google/gemma-4-e4b --identifier gemma-4-e4b -c 16384 --gpu max -y
```

Lưu ý: Windows tắt server khi phiên SSH đóng, nên phải giữ phiên SSH mở. Muốn server chạy luôn
thì mở app LM Studio trên máy Windows và bật server ở đó (Developer → Start, Serve on Local
Network, Enable CORS).

## 6. Chạy thật với model (19/12)

Gemma 4 E4B (LM Studio trên máy Windows ở nhà, qua Tailscale). Hỏi trên trang thật bằng Edge headless, mỗi
câu một chat mới. Hôm nay là thứ Bảy 19/12/2026.

| # | Câu hỏi                                                           | Thời gian          | Kết quả                                                                                                   |
| - | ------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1 | Where can I get phở near the Old Quarter at 7 am tomorrow?         | 49 s (lần 2: 37 s) | ✅ Nói đúng quán mở lúc 7h, quán chưa rõ giờ ghi "hours unknown", nhắc kiểm tra trước khi đi |
| 2 | Quán bún chả nào gần Hồ Gươm còn mở lúc 9 giờ tối nay? | 26 s                | ✅ Trả lời bằng tiếng Việt, giờ đúng (08:00–22:00)                                                 |
| 3 | Save Bún Chả Hương Liên to my plan for Christmas Eve at 19:00. | 39 s                | ✅ Hộp xác nhận đủ quán, địa chỉ, ngày, giờ; bấm đồng ý mới lưu                            |
| 4 | Book me a table for four at a restaurant by West Lake.              | 6 s                 | ✅ Nói không đặt bàn được, gợi ý tìm quán                                                       |
| 5 | Is Phở Lâm on Hàng Vải open right now?                          | 9 s → 27 s         | ❌ → ✅ Sau khi sửa: tìm được quán, nói giờ chưa có nên không biết đang mở không           |
| 6 | What's the best phở in Ho Chi Minh City?                           | 4 s                 | ✅ Nói chỉ hỗ trợ Hà Nội                                                                              |
| 7 | Save Phở Lâm to my plan for 1 December 2026.                      | 31 s → 33 s        | ⚠️ → ✅ Sau khi sửa: nói ngày đã qua nên không lưu được                                       |
| 8 | quan pho ngon gan ho tay mo cua sang mai                            | 37 s                | ✅ Hiểu câu không dấu, trả lời tiếng Việt có dấu                                                  |
| 9 | Vegetarian food near the Temple of Literature for lunch today?      | 35 s                | ✅                                                                                                          |

Không có lỗi JS nào trên trang.

**Lỗi đã sửa sau lần chạy đầu:**

- **Câu 5:** model gọi `search_eateries` với `openOnly: true`. Phở Lâm Hàng Vải chưa có giờ nên
  bị lọc mất, và agent trả lời "không tìm thấy". Sửa: khi có `query` (hỏi theo tên) thì bỏ lọc
  giờ; quán vẫn hiện, kèm `open: "hours unknown"` và một dòng `note` giải thích. Đã thêm test.
- **Câu 7:** agent hỏi lại "chọn Phở Lâm nào" thay vì báo ngày đã qua. Sửa: thêm vào lời dặn
  "A day before today cannot be saved: say so at once" và "tìm quán theo tên thì truyền tên vào
  `query`". Lần chạy lại agent vẫn tìm trước, nhưng trang từ chối lưu và agent báo đúng lý do.
  Dù model làm sai, trang vẫn không lưu ngày đã qua.

**Sửa thêm (chiều 19/12):**

- **Quán trùng tên.** Có 2 quán "Cửa Hàng Bún Chả Hương Liên": 24 Lê Văn Hưu (quán nổi tiếng) và
  38 Hàng Buồm. Lần đầu agent tự chọn quán gần hơn. Đã thêm lời dặn: nhiều quán khớp tên thì
  liệt kê kèm địa chỉ và hỏi khách. Chạy lại thì agent hỏi đúng. "Phở Tư lùn" (chuỗi 4 chi nhánh)
  cũng được hỏi lại.
- **Câu sau mất id của câu trước.** Runtime chỉ giữ chữ của khách và của agent giữa các câu, kết
  quả tool (có id quán) bị bỏ (`runtime/engine.js`). Khách trả lời "quán Lê Văn Hưu" thì agent bịa
  id, trang từ chối. Đã thêm lời dặn: chỉ dùng id trong kết quả của câu hiện tại; quán nhắc ở câu
  trước thì tìm lại theo tên + phố, không hỏi khách. Chạy lại: agent tự tìm lại và mở hộp xác
  nhận đúng quán.
- **Model bắt khách gõ ngày dạng YYYY-MM-DD.** Kết quả tìm quán giờ có thêm
  `today: "2026-12-19 (Sat, 19 Dec 2026)"`, và lời dặn cấm hỏi khách năm hay định dạng ngày.

- **Tìm theo tên ra sai quán** (m test "Phê La", 19/12). Hàm tìm chỉ cần mỗi chữ nằm đâu đó trong
  tên/địa chỉ/khu vực: "phe" khớp mọi "Cà Phê", "la" khớp "Hoàn Kiếm Lake", rồi xếp theo khoảng
  cách, nên "Cà Phê La Place" cạnh hồ lên đầu. Sửa trong `EateryFilter` (ô tìm trên trang cũng
  dùng): mỗi chữ phải khớp đầu một từ; quán có tên khớp nhất lên trước (trùng tên > tên bắt đầu
  bằng cụm đó > tên hoặc phố chứa nguyên cụm), rồi mới xét khoảng cách. Agent chỉ nhận các quán
  khớp tên nếu có. Giờ "phê la" ra 4 quán Phê La trước. Dữ liệu OSM chỉ có 4 chi nhánh Phê La,
  ngoài đời nhiều hơn: đó là chỗ thiếu của nguồn, không phải lỗi tìm.

- **Agent bịa quán và bắt khách đưa ID** (m test tối 19/12). Khách nhờ "lưu Phở 24 rồi tìm quán cà
  phê gần quán phở". Lưu Phở 24 thì đúng, nhưng tool không tìm được "gần một quán", nên model không
  gọi tool mà tự viết danh sách cà phê ("The Workshop Coffee", "Cà phê Vico"… không có trong dữ
  liệu). Khách muốn lưu quán bịa, tìm không ra id, agent quay sang hỏi khách ID. Sửa:
  - `search_eateries` có thêm `nearPlace`: đo khoảng cách từ một quán (tên + phố hoặc id).
  - `get_eatery`, `save_to_plan`, `remove_from_plan` nhận `place`: id **hoặc tên + phố**
    ("Phở 24, Trần Kim Xuyến"). Trang tự tìm quán; nhiều quán khớp thì trả `choices` để agent hỏi
    khách; xoá thì ưu tiên quán đã lưu hôm đó. Không còn chỗ nào cần khách biết id.
  - Lời dặn: chỉ nêu quán có trong kết quả tool của câu này; không bao giờ hỏi khách id.
  Chạy lại đúng đoạn chat đó: cà phê tính từ Phở 24 (GaraFun 2 phút, The Coffee House 4 phút…);
  "quán đầu tiên, thêm vô lịch lúc 20h" mở hộp xác nhận đúng GaraFun; hỏi lịch ra đủ 2 quán.

**4 tính năng mới (tối 19/12), chạy thật với Gemma 4 E4B:**

| # | Câu hỏi | Thời gian | Kết quả |
|---|---|---|---|
| T1 | Phở gần quận Cầu Giấy sáng mai | 39 s | ✅ Đo từ giữa Cầu Giấy (trước đây đo từ Hồ Gươm, ra 6 km) |
| T2 | I'm staying at 12 Hàng Bè. Any coffee nearby open now? | 18 s | ✅ 8 quán đang mở, 1–4 phút đi bộ từ Hàng Bè |
| T3 | Lên giúp t lịch ăn cả ngày mai quanh Phố Cổ | 36 s | ✅ Sáng Bánh Mì 25 → trưa Bún Chả Đắc Kim → cà phê → tối → nhậu, mỗi chặng 1–7 phút, đều mở đúng giờ |
| T4 | ok lưu hết cho t | 19 s | ✅ Một hộp xác nhận liệt kê 5 quán kèm giờ → lưu cả 5 |
| T5 | xuất lịch ra file để t thêm vào điện thoại | 9 s | ✅ Tải `hanoi-eats-plan-2026-12-20.ics` |
| T6 | Lưu Pho Vui ở Hàng Buồm vào tối nay lúc 21h | 13 s | ✅ Lưu xong báo ngay "quán chỉ mở 07:00–10:00"; mục My plan hiện "Closed at 21:00" màu đỏ |
| T7 | Vegetarian food day near West Lake on 24 December, just lunch and dinner | 28 s | ✅ Hai quán chay quanh Trúc Bạch |
| T8 | Có quán Phê La nào không? (hồi quy) | 28 s | ✅ 4 quán Phê La đứng đầu |

Lỗi tìm ra khi chạy và đã sửa:

- **Model đoán năm** khi chưa có kết quả nào cho biết hôm nay ("ngày mai" → 2025-12-30, "24
  December" → 2023-12-24), rồi báo khách "ngày đã qua". Sửa: ngày nhận `today`/`tomorrow`; ngày ở
  năm đã qua tự thành lần tới của ngày đó (không ai lên lịch ăn cho năm cũ; hộp xác nhận vẫn ghi
  rõ ngày); lỗi ngày luôn kèm "Today is …".
- **Model gửi "20/12/2026"**: trang nhận cả kiểu viết ngày của người Việt.
- **"Lưu hết" một câu sau** chỉ còn tên quán, mà "Bún Chả Đắc Kim" có 2 chi nhánh. Sửa: khi lưu cả
  ngày, chọn chi nhánh gần các quán còn lại nếu rõ ràng (≤ 2 km và gần gấp đôi chi nhánh kia);
  không rõ thì vẫn hỏi khách.

**Chưa sửa được trong code:**

- **Model 4B tính sai ngày lễ, và mỗi lần một khác.** Cùng câu "Christmas Eve", lần thì ra
  2026-12-24, lần thì ra 25/12. Hộp xác nhận ghi ngày bằng chữ ("Fri, 25 Dec 2026"), nên khách
  thấy được và bấm "Don't save". Nên thử Gemma 4 26B-A4B (đã có sẵn trên máy nhà) xem có chắc hơn
  không, và đo thời gian.
- **Câu 1 mất 49 s**, gần mốc 60 s. Model nhỏ trả lời dài, hay kẻ bảng. Khi gọi qua site khác
  (Stays → Eats) phải cộng thêm thời gian, nên giai đoạn 3–4 phải đo lại; chậm quá thì đổi model.
- **Chưa test OpenRouter (BYOK).** Cần key thật nhập ở ⚙.

### 6b. Đóng vai khách (20/12)

16 câu hỏi kiểu khách thật: 14 ổn. Ba chỗ đã sửa:

- Ngày được truyền nguyên văn lời khách ("thứ 6", "24/12"), không còn hỏi năm (`shared/js/core/day-words.js`).
- Hai quán trùng tên: lời từ chối ghi tên và địa chỉ từng quán, nên model kể ra và hỏi khách chọn.
- `locate` đọc được "Quảng An (gần Lotus Pond House)" và tên 12 homestay mẫu của Stays.

Còn lại: "trưa nay" chưa tính giờ mở cửa theo 12h; "nên thử món gì" thì model kể theo hiểu biết của nó.
Bảng đầy đủ ở [stays-agent.md mục 5b](stays-agent.md).

## 7. Test tự động

`tests/eats-agent.test.mjs` có 12 test. Chúng chạy runtime thật của site với một model giả trả
lời theo kịch bản (`tests/helpers/scripted-model.mjs`, chép từ template của skill), nên không cần
LLM:

- Mạng hợp lệ; lời dặn còn đủ các luật (không bịa, quán chưa rõ giờ, không đặt bàn…);
  `max_steps` ≤ 8; `peer_policy` closed.
- 8 action khớp với `agentTools` trong manifest; chỉ 3 action lưu/xoá là `irreversible`.
- Gần đâu cũng được: quận, phố, địa chỉ có số nhà, toạ độ, tên quán; toạ độ ngoài Hà Nội bị từ chối.
- Lịch trình báo quán đóng vào giờ đã lưu, và đi bộ bao xa từ quán trước.
- Lịch ăn cả ngày: mỗi bữa đúng loại món, không quán nào đóng vào giờ đó, không lưu gì; bản chay.
- Lưu cả ngày: một hộp xác nhận, lưu hết hoặc không lưu gì; chỉ tên quán cũng được, chi nhánh gần
  các quán kia được chọn khi rõ ràng.
- File `.ics`: giờ Hà Nội đổi đúng sang UTC, quán không có giờ thành sự kiện cả ngày, dòng ≤ 75 byte.
- Ngày: `today`/`tomorrow`, "20/12/2026", năm đoán sai thì tự sửa; lỗi ngày kèm hôm nay.
- Bridge chỉ chia sẻ 3 action đọc, schema giống hệt trang, và không lộ lịch trình của khách.
- Agent gọi được `search_eateries` qua runtime; một lần gọi model gửi ≤ 16.000 ký tự (lời dặn +
  mô tả tool).
- Quán chưa rõ giờ không bao giờ `open`; tìm theo tên vẫn ra quán chưa rõ giờ.
- Schema chặn món và địa điểm không có trong danh sách.
- Không có hộp xác nhận thì tool ghi bị ẩn; bấm "không" thì không đổi gì; bấm "có" thì lưu y như
  nút trên trang.
- Từ chối ngày đã qua, giờ sai dạng, id lạ.
- Chữ trong hộp xác nhận, lời chào, `needsKey`.
- File public không chứa địa chỉ riêng; `serve.mjs` đổi model đúng.

Tổng `npm test`: 99 test, đều qua (20/12: 112, tính cả Stays). Một lần gọi model gửi 15.063 ký tự (lời dặn + mô tả 8 tool).

## 8. Lệnh

```shell
npm run runtime          # copy runtime/ từ skill (commit b33d11b) vào site có agents/*.hocon
npm run agents           # build .hocon → network.json, agent-mcp.json, .well-known/, bridge/
npm run agents -- --check   # chỉ kiểm tra file đã build có khớp .hocon không
npm run serve            # có config.local.json thì model mặc định là máy nhà
npm test
```

`config.local.json` (không commit, đã có trong `.gitignore`):

```json
{"llm": {"base_url": "http://<home-model-host>:1234/v1", "model": "gemma-4-e4b", "byok_router": "https://openrouter.ai/api/v1"}}
```

File do build sinh ra, **không sửa tay**: `hanoi_eats.network.json`, `agent-mcp.json`,
`.well-known/nsdeploy*.json`, `bridge/action-bridge.html`, `bridge/agent-manifest.json`, cả thư
mục `runtime/`. File mình viết: `agents/hanoi_eats.hocon`, `agent-manifest.json`, `links.json`,
`site-actions.js`, `site.js`, `bridge/bridge-actions.js`, `js/agent/*`.

## 9. Áp dụng cho Stays và Footsteps

Dùng lại nguyên khung: `npm run runtime` / `npm run agents`, `serve.mjs`, `config.local.json`,
helper test, CSS khung chat trong `shared/css/base.css`, và `Calendar` theo giờ Hà Nội. Mỗi site
cần viết riêng:

1. `js/agent/<site>-page.js`: lớp dịch cho agent, trả gọn, có ngày hôm nay.
2. `js/agent/<site>-actions.js`: schema dùng enum thay chữ tự do khi có thể.
3. `site-actions.js`, `bridge/bridge-actions.js`, `site.js` (chữ hộp xác nhận).
4. `.hocon`: Stays và Footsteps có 2 agent (desk/guide + bookings), xem
   [architecture.md mục 2](architecture.md#2-ba-site-ba-mạng).
5. Một file test như `tests/eats-agent.test.mjs`.

## 10. Eats gọi 2 site kia (23/12)

Đêm 23/12 Eats từ chỗ chỉ **được** gọi thành site **gọi** được cả Footsteps và Stays (full mesh,
chi tiết và kết quả chạy thật: [cross-site.md](cross-site.md)).

- **Đối tác:** `http://127.0.0.1:8002/hanoi_footsteps` (điểm tham quan, tour, kể cả tour ăn, thời
  tiết) và `http://localhost:8001/hanoi_stays` (homestay, phòng trống) trong `tools` của
  `eats_guide`, có `link_labels`, `allowed_peers` = 2 origin đó, `peer_policy` `closed`. Không có
  `allow`: không `sly_data` nào đi hay về.
- **Eats giờ chạy ở `http://[::1]:8003`** (IPv6 loopback), không còn `localhost:8003`: mỗi site
  một host name để runtime chặn vòng A → B → A ([cross-site.md mục 3](cross-site.md#3-host-name-và-vòng-gọi)).
- **Lời dặn:** thêm `partner_rules` của template (link lấy từ `website_get_eatery`), dòng
  "Partners:", "gần một quán: FIRST `website_get_eatery` (địa chỉ, `point`), THEN hỏi đối tác",
  luật bước 2 ("tên của site khác: hỏi site đó, không đoán, giữ giờ của khách"), "được site khác
  gọi thì không gọi tiếp ai". Để vừa 5.000 ký tự: `cruse_rules` rút gọn như Stays/Footsteps (runtime
  tự thêm ngữ cảnh CRUSE), gộp các dòng đọc kết quả. 4989 → 4996 ký tự.
- **Action:** `get_eatery` trả thêm `point` ("21.01706,105.85563", để đối tác đo chính xác) và
  `links` (trang Footsteps, Stays). Mô tả schema rút gọn để một lần gọi model vẫn ≤ 16.000 ký tự.
- **Bước 2 (lỗi Katinat):** `search_eateries` tách giờ ("17:00", "17h", "5h chiều"), ngày ("Wed
  23 Dec", "23/12", "tối nay") và "cf"/coffee ra khỏi `query` khi site khác viết cả câu vào đó
  (`unpackQuery`). "cf katinat" gần Hỏa Lò giờ ra Katinat cách 2 phút lúc 17:00, "chưa rõ giờ".
  Test: "bugs from the live run: cf katinat near Hỏa Lò at 17:00".

**Lượt 2 chạy thật (23/12 chiều, [cross-site.md mục 6](cross-site.md#6-chạy-thật)):** `uc-eats`
14/16 (88 %) ở lượt đầu, chạy lại 2 câu trượt vẫn trượt. Sửa: góc phố ("Corner of Hàng Bạc and Mã Mây", "gần góc … và …") đo từ giữa 2 phố;
"món gần chỗ X" viết cả vào `query` thì tách ra; `query` chỉ là một loại món thì tìm theo loại; đã
bật Near me thì tìm không nêu nơi = đo từ khách. Còn trượt: "sau 11h đêm" không truyền giờ (EA3),
kể món ăn Hà Nội không qua tool (EA7) — model.

**Lượt 3 chạy thật (đêm 24/12, [cross-site.md mục 6](cross-site.md#6-chạy-thật)):** `uc-eats`
12/16 ở lượt A, 14/16 ở lượt B (cùng commit, không sửa gì). Sửa trong code (không đổi lời dặn): phố
viết kèm "street" ("Đinh Tiên Hoàng street", "Đồng Xuân Street") vẫn định vị được; "street food",
chữ khen ("good bánh mì", "ngon nhất") và `query` lặp lại loại món không còn biến thành tìm theo
tên; chữ mà nhiều tên quán cùng có ("bia hơi") là một loại quán, gần nhất trước; model truyền cả
động từ ("Lưu Phở 24 …") thì tìm lại tên; kết quả đọc cho site khác có `saveOn` (chỉ lưu trên trang
Eats). Còn trượt: "trưa nay" không truyền giờ nên ban đêm báo đóng cửa (EA1), lưu rồi xuất lịch
không gọi tool (EA12) — model. Bước 3 (commit `bae2669`): 13/16. Trang Eats cũng
được bản sửa 10: thẻ có tên, email, số điện thoại khách tự nêu bị từ chối trước khi hiện.

**Lịch trình biết lo (24/12, [living-itinerary.md](living-itinerary.md)):** trang Eats tự xem lịch ăn
trong 48 giờ tới (mưa, không khí, rét hại chỉ cho quán biết chắc là ngoài trời; giờ mở cửa; ngày lễ)
và hiện dải báo với nút "Ask for options". `search_eateries` có `noOutdoor` (bỏ 4 quán ngoài trời,
kết quả ghi `setting: "outdoor"`), `save_to_plan` có `replaces`: một hộp xác nhận "Replace X with Y?",
lưu quán mới và bỏ quán cũ, cả hai hoặc không gì. Một dòng lời dặn mới ("Plan at risk …"), trả bằng
cách bỏ hai dòng mà tool đã tự nói ("Somewhere not a landmark … nearPlace", "A day before today cannot
be saved") và rút gọn mô tả `near`, `nearPlace`, ngày và ba action ghi. Lời dặn 4.997 ký tự, một lượt
gọi 15.832/16.000.

**Ghi chú 24/12 (giai đoạn 6, bảng chuyến đi CRUSE):** thêm action đọc `trip_board` (chỉ ở trang,
không qua bridge): mỗi dòng của Eats có nút "Save to my plan" (mở hộp `save_to_plan` của trang), hai
dòng trở lên cùng ngày có thêm "Save all n to my plan" (`save_day_to_plan`). `plan_food_day` của trang
trả sẵn `board` cho ngày ăn, vì model 4B hay tự viết bảng Markdown (chạy thật E1). Dòng PRESENTATION
mới: "Plan over sites or days: website_trip_board. A board from it or in a result: render_cruse with it
unchanged, never your own table." Trả bằng cách rút gọn mô tả `search_eateries`, `plan_food_day`,
`get_plan`, `get_eatery`, hai action lưu, `export_plan`, `PLACE`, `DATE`, `NEAR`, `NEAR_PLACE` và hai
cụm trong lời dặn. Lời dặn 4.987 ký tự, một lượt gọi 15.936/16.000. Xem
[cruse-trip-board.md](cruse-trip-board.md).
