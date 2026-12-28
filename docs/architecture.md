# Kiến trúc: mạng agent cho 5 site Hà Nội

**Bản tiếng Anh, đầy đủ và mới nhất (cho giám khảo và người mới):**
[architecture-en.md](architecture-en.md). Tài liệu này là bản thiết kế gốc, giữ làm chi tiết.

**Soát lại 28/12/2026 với code ở `787c271`** (nhánh `sleepytoken/rerun-fast-model`): mục 2, 3, 4, 5,
6, 7, 8, 9, 10, 11, 12 và 13 sửa cho khớp code; bỏ những gì code không làm (Otari, qwen, Cloudflare
Pages, phần mở rộng `tour_code`, kịch bản demo cũ).

Chốt ngày 15/12/2026 (giai đoạn 1). Dựa trên MVP Profile 0.3
(`docs/worldwide_agentic_web_mvp_spec.md` trong repo cuộc thi) và
`skills/agentify-website/references/*`. Nguồn dữ liệu: xem [data-sources.md](data-sources.md).

**Soát lại 19/12** với repo cuộc thi mới nhất (`cognizant-ai-labs/agentic-web` commit `b33d11b`,
18/12): kiến trúc không đổi. Phần skill chỉ khác bản đọc hôm 15/12 (`be495ff`) ở 4 commit runtime;
xem [mục 7.1](#71-phiên-bản-skill-và-runtime).

**Danh bạ agent trên hub và site thứ tư Hanoi Events (24/12):** mục 11 và
[agent-directory.md](agent-directory.md).

**Agent Hanoi Eats đã chạy (19/12):** sơ đồ, từng lớp code, kết quả chạy thật ở
[eats-agent.md](eats-agent.md). **Agent Hanoi Stays (20/12)**, 2 agent và gọi sang Eats:
[stays-agent.md](stays-agent.md).

## 1. Ý tưởng chính

- Mỗi site là một "doanh nghiệp" có **một mạng agent**: một đội nhân viên AI, mô tả trong một
  file public (`.hocon` mình viết → build ra `<tên>.network.json`).
- Agent làm việc bằng **site actions** (`website_*`): hàm JS sẵn có của site, có schema. Code
  `services/` hiện tại chính là phần lõi của các action này.
- **Không có server chạy agent.** Trình duyệt của khách tải mạng agent về và chạy.
- **Mượn agent site khác** = tải mạng agent của site đó về, chạy ngay trong trình duyệt khách,
  bằng LLM của site đang mở. Site được mượn không nhận key, không đổi được model.
- Trước mỗi lần liên hệ domain mới, **khách** bấm đồng ý trên thẻ hỏi. Site được mượn cho phép
  ai dùng gì thì đã khai sẵn trong file `bridge/bridge-actions.js` của nó.

## 2. Ba site, ba mạng

| Site | Mạng | Agent tiếp khách (front) | Agent chuyên trách | Vì sao tách |
|---|---|---|---|---|
| Hanoi Stays | `hanoi_stays` | `stays_desk`: tìm phòng, báo giá, khu vực, hỏi site khác | `stays_bookings`: gửi yêu cầu đặt, huỷ | Việc không hoàn tác được nằm ở agent riêng |
| Hanoi Footsteps | `hanoi_footsteps` | `footsteps_guide`: điểm tham quan, tour, thời tiết | `footsteps_bookings`: đặt tour, huỷ | Như trên |
| Hanoi Eats | `hanoi_eats` | `eats_guide`: tìm quán, giờ mở cửa, lịch trình ăn uống | (không có) | Không còn đặt bàn; một agent là đủ và rẻ hơn |

Stays và Footsteps còn một agent con làm bảng chuyến đi: `stays_board`, `footsteps_board` (một tool
`website_trip_board`, `max_steps` 4; mục 13). Hai site sau này: Hanoi Events (`hanoi_events`, một agent
`events_guide`) và danh bạ trên hub (`hanoi_directory`, một agent `directory_desk`), xem mục 11.
`max_steps`: Stays, Footsteps, Eats 8; Events 6; hub 4.

Checklist chấm cần một mạng ≥ 2 agent: Stays và Footsteps đều đạt.

Lý do tách theo `network_design.md`: chỉ agent chuyên trách mới đặt hoặc huỷ được, nên agent
nói chuyện với khách không làm nhầm. Đổi lại, mỗi lần đặt chậm hơn khoảng 10 giây (ví dụ
guesthouse đo được 21 s → 35 s). Agent chuyên trách không thấy đoạn chat: agent front phải hỏi
đủ thông tin rồi chuyển một lần.

### Hanoi Eats: quán thật, không đặt bàn

Dữ liệu quán là quán **thật** từ OpenStreetMap và Wikivoyage. Giả vờ đặt bàn ở quán thật là gây
hiểu nhầm, nên bỏ đặt bàn và thay bằng **"Lưu vào lịch trình"**: lưu trong trình duyệt của
khách (localStorage), xoá được. Đây vẫn là thao tác ghi thật trên chính site mình.

## 3. Site actions

`effect`: `read` = chỉ đọc · `write` = thay đổi, hoàn tác được · `irreversible` = không hoàn tác.
"Chia sẻ" = khai trong `bridge/bridge-actions.js` để agent của site khác dùng được.

### Hanoi Stays (`StayService`)

Làm 20/12, chi tiết ở [stays-agent.md](stays-agent.md).

| Action | Effect | Dựa trên | Agent | Chia sẻ |
|---|---|---|---|---|
| `search_stays` | read | `search(criteria)`, `roomOptions` | desk | ✅ `"*"` (chỉ dữ liệu trang đã công khai) |
| `get_homestay` | read | `listings.byId`, `roomOptions` | desk | ✅ `"*"` |
| `quote_stay` | read | `quote(stay)` | desk | ✅ `"*"` |
| `get_my_requests` | read | `ledger.all()` (không mã, không tên) | desk | ❌ của riêng khách |
| `request_booking` | irreversible | `request(stay, contact)`; tên, email khách gõ trong hộp xác nhận | bookings | ❌ |
| `cancel_booking` | irreversible | `cancel(code, lastName)`, tìm đơn theo tên homestay | bookings | ❌ |
| `trip_board` | read | `staysBoard` (`js/agent/stays-board.js`): kiểm các dòng, trả bảng (mục 13) | board | ❌ chỉ ở trang |

Đổi so với bản đầu: `look_up_booking (code, lastName)` thay bằng `get_my_requests`, vì đơn nằm
trong trình duyệt của khách, không cần bắt khách nhớ mã. `get_listing` đổi tên thành `get_homestay`.

### Hanoi Footsteps (`PlaceService`, `TourService`)

| Action | Effect | Dựa trên | Agent | Chia sẻ |
|---|---|---|---|---|
| `search_places` | read | `PlaceService` qua `FootstepsPage` | guide | ✅ `"*"` |
| `get_place` | read | `PlaceService` qua `FootstepsPage` | guide | ✅ `"*"` |
| `search_tours` | read | `TourService.departures` | guide | ✅ `"*"` |
| `get_tour` (gộp `quote_tour`) | read | `TourService.quote` | guide | ✅ `"*"` |
| `get_weather` | read | Open-Meteo: thời tiết + mặt trời mọc/lặn + chất lượng không khí (CAMS) | guide | ✅ `"*"` |
| `get_my_tour_requests` | read | sổ yêu cầu trong trình duyệt | guide | ❌ |
| `request_tour_booking` | irreversible | `request(request, contact)` | bookings | ❌ |
| `cancel_tour_booking` | irreversible | `cancel` (theo tên tour + ngày) | bookings | ❌ |
| `trip_board` | read | `footstepsBoard` (`js/agent/footsteps-board.js`), mục 13 | board | ❌ chỉ ở trang |

Đổi so với bản đầu (22/12, xem [footsteps-agent.md](footsteps-agent.md)): `quote_tour` gộp vào
`get_tour`, `look_up_tour_booking (code, lastName)` thay bằng `get_my_tour_requests` như Stays,
và không khí + mặt trời nằm chung trong `get_weather` (bớt tool cho model 4B, giữ dưới ngân sách
16.000 ký tự mỗi lần gọi).

`get_weather` là **tool dữ liệu thật** mà checklist yêu cầu: thời tiết từng ngày ở Hà Nội,
lấy trực tiếp lúc khách hỏi.

### Hanoi Eats (`EatsService`)

| Action | Effect | Dựa trên | Chia sẻ |
|---|---|---|---|
| `search_eateries` | read | `search(filters)`; trả tối đa 8 quán | ✅ `"*"` |
| `get_eatery` | read | `eatery(id)` | ✅ `"*"` (lịch trình luôn rỗng) |
| `get_plan` | read | hôm nay + lịch trình đã lưu | ❌ |
| `save_to_plan` | irreversible | `savePlace`: thêm quán + ngày/giờ dự định | ❌ |
| `remove_from_plan` | irreversible | `removePlace`: bỏ một mục | ❌ |
| `plan_food_day` | read | `FoodDay.plan`: lịch ăn cả ngày, mỗi bữa một quán mở đúng giờ, gần quán trước | ✅ `"*"` |
| `save_day_to_plan` | irreversible | lưu nhiều quán một ngày, một hộp xác nhận | ❌ |
| `export_plan` | read | tải lịch trình dạng `.ics` | ❌ |
| `trip_board` | read | `eatsBoard` (`js/agent/eats-board.js`), mục 13 | ❌ chỉ ở trang |

Thêm từ 24/12 (mục 12): `search_eateries` có `noOutdoor`, `search_places` có `indoorOnly`, `save_to_plan`
có `replaces`.

Lưu/xoá để `irreversible` chứ không phải `write` (chốt 18/12): runtime chỉ hỏi xác nhận với
`irreversible`, mà mình muốn khách thấy hộp xác nhận trước khi lịch trình đổi. Chi tiết:
[eats-agent.md mục 3](eats-agent.md#3-action).

Dữ liệu quán là dữ liệu thật, nên tool đọc của Eats cũng đạt yêu cầu "dữ liệu thật".

### Quy tắc chung cho action

- Mô tả từng action ghi rõ khi nào gọi, cần hỏi khách gì trước, đọc gì trước (không viết vào
  instructions).
- Action ghi: **runtime** hiện điểm đến và tham số để khách xác nhận; model không tự xác nhận được.
- Kết quả chỉ có 3 loại: thành công (`result.ok`), khách huỷ, hoặc **không rõ** (timeout giữa lúc
  ghi). "Không rõ" thì không bao giờ tự thử lại.
- Tên, email, số điện thoại của khách **không đi qua agent**: khách điền thẳng vào form của site.

## 4. Liên kết giữa các site

```
            ┌──────────────┐
            │ Hanoi Stays  │  homestay, phòng trống
            └──▲────────▲──┘
               │        │
               ▼        ▼
 ┌───────────────┐   ┌────────────┐
 │Hanoi Footsteps│◄─►│ Hanoi Eats │
 └───────────────┘   └────────────┘
  điểm, tour, thời tiết   quán ăn, giờ mở
   (full mesh từ 23/12: mỗi site hỏi 2 site kia, chỉ đọc;
    mỗi mũi tên: thẻ hỏi khách → tải mạng → chạy local)
```

- **Cả 6 hướng (full mesh, 23/12):** Stays ↔ Footsteps, Stays ↔ Eats, Footsteps ↔ Eats. Eats và Footsteps gọi
  Stays khi khách hỏi chỗ ở.
- Mỗi site có `links.json` liệt kê **mạng của chính site đó** (theo template của skill). Đối tác
  khai ở `tools` (URL mạng), `link_labels` (tên trên thẻ) của `.hocon` và `allowed_peers` trong
  `agent-manifest.json`, với `peer_policy.mode = "closed"`: chỉ gọi những domain đã khai.
  (Sửa 22/12: bản đầu ghi `links.json` là "tên gọi → URL đối tác".) Đã chạy: Stays → Eats (20/12),
  Footsteps → Eats và Stays → Footsteps (22/12), 3 hướng còn lại Footsteps → Stays, Eats → Stays,
  Eats → Footsteps (23/12, full mesh; sơ đồ mermaid, host name mỗi site, chặn vòng gọi, đối tác tắt
  và kết quả chạy thật ở [cross-site.md](cross-site.md)).
- Giới hạn của runtime cho mỗi tin nhắn: 4 lần gọi đối tác, 1 lần mỗi mạng, 24 lần gọi agent,
  90 giây, lồng tối đa 5 tầng. Mình không đổi các giới hạn này.
- Đối tác chỉ nhận được **nội dung yêu cầu** (tối đa khoảng 140 ký tự hiện trên thẻ), không nhận
  lịch sử chat, không nhận sly_data.

### Dữ liệu riêng (sly_data)

| Trường | Đi đâu | Lý do |
|---|---|---|
| `stay_code` | Chỉ trong mạng `hanoi_stays`: `request_booking` ghi, `allow.to_upstream` hiện cho khách ở ô "Private to you", không có `to_downstream` | Mã đặt phòng của khách. Model không đọc được (đã làm 20/12) |
| `tour_code` | Chỉ trong mạng `hanoi_footsteps`: `request_tour_booking` ghi, `allow.to_upstream` của `footsteps_guide`, không có `to_downstream` | Mã đặt tour của khách. (Phần mở rộng đặt tour từ chat Stays chưa làm, nên `tour_code` không sang Stays) |
| (mọi trường khác) | Không đi đâu | Mặc định là chặn |

Không `.hocon` nào có `to_downstream` hay `from_downstream` (soát 28/12). Video không mở DevTools
([kịch bản](submission/video-script.md), "Not in the main cut"); giám khảo tự kiểm theo bước 7 của
[hướng dẫn giám khảo](submission/judges-guide.md).

## 5. LLM

Viết lại 28/12 theo `llm-proxy/wrangler.jsonc` và `llm-proxy/worker.js`.

| | Cách làm |
|---|---|
| **Model mặc định** (site trả tiền) | Cloudflare Worker `hanoi-trip-llm-proxy` làm proxy, giữ key trong secret `PROVIDER_KEY`. Manifest của cả 5 site: `llm_router.base_url` = `https://hanoi-trip-llm-proxy.hanoi-trip-agentic-web.workers.dev/v1`, `publisher_funded: true` |
| Model | Proxy ép `MODEL` = `nvidia/nemotron-3-ultra-550b-a55b:free` (OpenRouter, miễn phí); mọi `.hocon` ghi cùng `model_name`. Khi nhà cung cấp trả 404, 408, 429 hay 5xx thì thử lần lượt `FALLBACK_MODELS`: `nvidia/nemotron-3.5-super-vl:free`, rồi `nvidia/nemotron-3.5-lightning:free` |
| Proxy sửa yêu cầu | `shape()`: đặt model, bỏ `models`, `route`, `provider`, `reasoning` của bên gọi, đặt `reasoning_effort` = `none`, trần `max_tokens` 1024 |
| Giới hạn của proxy | 20 lần gọi mỗi 60 giây cho mỗi IP (`ratelimits`); chỉ nhận `Origin` của 5 site (`ALLOWED_ORIGINS`, do `scripts/directory.mjs` ghi); body tối đa 256 KB; chỉ POST tới `/v1/chat/completions` |
| **BYOK** (khách tự nhập key ở ⚙) | `llm_router.byok_router` = `https://openrouter.ai/api/v1`, **khác** URL proxy. Key của khách chỉ đi tới router này. Bảng ⚙ là của runtime (copy nguyên) và có nút "Connect with Otari"; cấu hình của mình không dùng Otari |
| Site đối tác | Dùng LLM của site đang mở; không bao giờ nhận key |

Key **không bao giờ** nằm trong repo. Worker đọc key từ Cloudflare secret.

**Lúc dev (từ 19/12):** `config.local.json` (gitignore) chỉ `npm run serve` sang model ở máy nhà
(Gemma 4 E4B qua LM Studio, `publisher_funded: true`); `LOCAL_LLM=off` thì chạy như bản deploy. File
trên ổ đĩa vẫn ghi proxy, không chứa địa chỉ máy nhà. Mọi số đo chạy thật là trên Gemma 4 E4B; model
của bản deploy chưa đo trên bộ 233 câu. Xem [eats-agent.md mục 5](eats-agent.md#5-model-dev-và-khi-deploy)
và cách chọn model ở [deploy.md](deploy.md) mục 2b.

Theo luật Devpost: giám khảo phải dùng được site **miễn phí, không cần key** đến hết kỳ chấm **19/01/2027 08:00 giờ VN**, nên proxy và các model free phải chạy đến hết kỳ chấm.

## 6. Hosting

**Chốt 23/12/2026: tất cả lên Cloudflare**, mỗi site là một Worker chỉ phục vụ file tĩnh của nó
(Workers static assets). Bản 16/12 định để Hub + Stays trên GitHub Pages; sáng 23/12 định dùng
Cloudflare Pages, nhưng wrangler 4.177 đã gộp Pages vào Workers (xem sự cố ở [deploy.md](deploy.md)).
Sơ đồ deploy, lý do chọn Cloudflare thay vì GitHub Pages, Vercel, Fly.io, và đường đi của dữ liệu:
[deploy-architecture.md](deploy-architecture.md).

| Phần | Địa chỉ | Cấu hình |
|---|---|---|
| Hub (danh bạ) | https://hanoi-trip.hanoi-trip-agentic-web.workers.dev | `deploy/hub.jsonc` (phục vụ `sites/hub`) + `sites/hub/_headers` |
| Hanoi Stays | https://hanoi-stays.hanoi-trip-agentic-web.workers.dev | `deploy/stays.jsonc` + `sites/stays/_headers` |
| Hanoi Footsteps | https://hanoi-footsteps.hanoi-trip-agentic-web.workers.dev | `deploy/tours.jsonc` + `sites/tours/_headers` |
| Hanoi Eats | https://hanoi-eats.hanoi-trip-agentic-web.workers.dev | `deploy/eats.jsonc` + `sites/eats/_headers` |
| Hanoi Events | https://hanoi-events.hanoi-trip-agentic-web.workers.dev | `deploy/events.jsonc` + `sites/events/_headers` |
| Proxy LLM | https://hanoi-trip-llm-proxy.hanoi-trip-agentic-web.workers.dev (Worker `hanoi-trip-llm-proxy`) | `llm-proxy/wrangler.jsonc`, deploy 23/12 |

**Đang chạy gì (soát 28/12/2026, so file đang phục vụ với commit):** cả 5 site và proxy đều chạy; proxy
nhận đúng 5 origin. Code đang phục vụ là nhánh `UI-dev` (`6164a1a`): dải báo của lịch trình biết lo đã
lên, còn bảng chuyến đi, form Stays và bản sửa Check now của hub (giai đoạn 6–7) **chưa deploy**. Việc
deploy của chủ repo: [submission.md](submission.md).

Deploy: `./scripts/deploy.sh` (hoặc `./scripts/deploy.sh stays eats`). Repo luôn ở chế độ dev
(đối tác ở máy này); script đổi sang URL https trong `shared/js/core/sites.js`, build lại, deploy,
rồi đổi về. `./scripts/deploy.sh proxy` deploy proxy; `--dry-run` chỉ liệt kê. Script từ chối
đẩy file git bỏ qua (như `config.local.json`).

Lý do:

- **Đặt được header cho từng site** bằng `_headers`. Cả 3 site giờ gọi nhau, site nào cũng cho site
  khác đọc file mạng, nên site nào cũng cần cùng một bộ header. GitHub Pages không đặt được header
  riêng.
- **Mỗi site một origin riêng** (host name riêng), là thứ runtime dùng để nhận ra site và hỏi đồng
  ý trước khi gọi. Cả 5 site và proxy chung đuôi `hanoi-trip-agentic-web.workers.dev`; muốn domain hoàn toàn khác
  nhau thì gắn domain riêng sau. Ba site trên GitHub Pages của cùng một tài khoản thì chung origin
  `<user>.github.io`, không đạt.
- **Một tài khoản, một công cụ** (`wrangler`) cho cả 5 trang và Worker proxy. Miễn phí, không tự ngủ,
  chạy được tới hết kỳ chấm 19/01/2027. Chỉ tốn tiền gọi model qua proxy.
- **Backend chỉ có proxy LLM.** Trang là file tĩnh, agent chạy trong trình duyệt khách, đặt phòng,
  đặt tour và lịch trình lưu trong trình duyệt khách, thời tiết gọi thẳng Open-Meteo. Proxy giữ key
  của site trong secret của Worker, nên key không bao giờ nằm trong trang.

Header bắt buộc (theo `bundle_and_hosting.md`, mục "Static hosting"): CORS `*` cho
`agent-manifest.json`, `*.network.json`, `links.json`, `agent-mcp.json`, `.well-known/*`; không
gửi `X-Frame-Options` hay `frame-ancestors` cho `bridge/`; `runtime/sandbox-worker.js` có CSP như
`scripts/serve.mjs`.

## 7. File trên mỗi site

```
sites/<site>/
  agents/<tên>.hocon           ← mình viết
  agent-manifest.json          ← mình viết (brand, llm_router, actions, peers)
  links.json                   ← mình viết (mạng của chính site)
  site-actions.js              ← đăng ký website_*, gọi vào js/agent/
  site.js                      ← gắn khung chat, chữ hộp xác nhận
  js/agent/                    ← lớp dịch cho agent + định nghĩa action
  bridge/bridge-actions.js     ← các action đọc chia sẻ cho site khác
  <tên>.network.json           ← build sinh
  agent-mcp.json, .well-known/ ← build sinh
  bridge/action-bridge.html    ← build sinh, không sửa
  bridge/agent-manifest.json   ← build sinh
  runtime/                     ← copy từ skill (`npm run runtime`), không sửa
  _headers                     ← mình viết (Workers static assets: CORS, CSP)
```

Build: `npm run agents` (gọi `<skill>/scripts/build_network.mjs` cho mọi `sites/*/agents/*.hocon`;
thêm `-- --check` để chỉ kiểm tra). Kiểm tra đối tác:
`node <skill>/scripts/check_partner.mjs <URL mạng> --origin <origin của site>`.

### 7.1. Phiên bản skill và runtime

- Repo cuộc thi clone ở `~/Documents/GitHub/agentic-web` (ngoài repo này). `<skill>` ở trên là
  `~/Documents/GitHub/agentic-web/skills/agentify-website`.
- Đang dùng commit **`b33d11b`** (18/12/2026). `runtime/` của từng site copy từ đúng commit này.
  Trước khi nộp (03–05/01) `git pull` một lần; runtime có sửa thì copy lại và chạy lại test, không
  sửa tay `runtime/`.
- Khác bản 15/12 (`be495ff`), chỉ ở runtime:
  - **Mỗi lần gọi model bị dừng ở mốc 90 giây của tin nhắn** (`DeadlineClock`), kể cả trong mạng
    đối tác. Thời gian khách mở hộp xác nhận hoặc thẻ hỏi đồng ý không bị tính. Hết giờ thì khách
    đọc câu "did not finish within the 90 seconds" chứ không phải câu trả lời rỗng.
  - **Agent gọi tool ở mọi bước cho tới hết `max_steps` thì báo lỗi**, không trả câu rỗng như trước.
  - File public của agent (`agent-manifest.json`, `*.network.json`, `links.json`) tải không kèm
    cookie; MCP không đi theo redirect. Không ảnh hưởng gì tới mình (site tĩnh, không dùng MCP).
- Hệ quả cho thiết kế, nhất là khi chạy model nhỏ (Gemma qua LM Studio khoảng 5 s một lượt gọi tool):
  - Action đọc trả gọn (ví dụ `search_eateries` tối đa 8 quán, chỉ các trường agent cần), để một
    câu hỏi xong trong 2–3 lượt gọi tool.
  - Lời dặn agent: gọi tool ít nhất có thể rồi trả lời; không gọi lại cùng một tool với cùng tham số.
  - Đặt `max_steps` vừa đủ (khoảng 6–8), không để model lặp gọi tool tới lúc lỗi.
  - Câu demo có gọi đối tác (Stays → Eats) phải đo thời gian thật; quá 60 s thì đổi model nhanh hơn.
- `EVERY_SITE` trong `templates/bridge/bridge-actions.js` chính là `["*"]`. Các action đọc đánh
  dấu ✅ `"*"` ở mục 3 là dữ liệu trang đã công khai, nên dùng `EVERY_SITE`. Action ghi không bao
  giờ chia sẻ cho mọi site; của mình đều không chia sẻ.

## 8. Lỗi phải báo rõ (checklist mục 6)

| Trường hợp | Cách tạo để quay demo | Kỳ vọng |
|---|---|---|
| Mạng sai | Link tới một network file hỏng (ví dụ front agent không tồn tại) | Báo lỗi trước khi gọi model |
| Gọi vòng | Hai mạng thử gọi qua lại nhau | Runtime dừng, báo lỗi |
| Vượt giới hạn | Yêu cầu bắt gọi > 4 đối tác trong một tin nhắn | Lần thứ 5 bị từ chối, có thông báo |
| Domain bị chặn | Link tới domain không có trong `allowed_peers` | Từ chối, báo rõ domain |
| Khách từ chối | Bấm "Không" trên thẻ hỏi | Agent nói không liên hệ được và trả lời phần còn lại |

Soát 28/12: repo **không** có mạng hỏng riêng để demo. Các ca này do runtime báo (chữ báo lỗi ở
`runtime/runner.js` và `runtime/remote.js` của mỗi site); phía mình, unit test giữ đúng cấu hình
(`tests/cross-site.test.mjs`, `tests/partners.test.mjs`, `tests/directory.test.mjs`), và ngày 23/12 đã thử
bằng tay mạng sai tên và đối tác tắt ([schedule.md](schedule.md)). Video không có các ca lỗi.

## 9. Kịch bản demo

Viết lại 28/12 theo [kịch bản video](submission/video-script.md) và
[hướng dẫn giám khảo](submission/judges-guide.md). Mỗi câu dưới đây đạt 3/3 lần chấm tay ngày 25/12 và
lại trong lượt chạy lại 26–27/12 (Gemma 4 E4B ở máy nhà).

1. **Hub:** bấm **Check now**: trang hub kiểm thành viên nào đang chạy (trước đó không liên hệ site nào).
2. **Hanoi Footsteps:** *Which tours have seats on Saturday for 2 people?* → `search_tours` trên tour
   của chính site.
3. **Hanoi Stays:** *Dinner near Lakeview Tube House tonight?* → thẻ hỏi cho Hanoi Eats → **Allow** →
   `eats_guide` chạy trong trình duyệt khách, trả quán gần homestay; panel "Agents working for you".
4. **Hanoi Eats:** *Is the Temple of Literature open on Friday?* → thẻ cho Hanoi Footsteps → giờ mở cửa
   thứ Sáu.
5. **Hanoi Stays:** *Book the Fig Tree Room at Old Well Courtyard for 2 people, check-in tomorrow, 2
   nights* → `stays_bookings` → `request_booking` → hộp của trang, khách gõ tên và email ở đó → "My
   requests" hiện pending rồi confirmed; mã đặt chỉ ở "Private to you".
6. **Hanoi Eats:** dải báo của lịch trình biết lo (mưa, có số và nguồn), dừng ở nút **Ask for options**
   (câu trả lời của agent sau đó chỉ đạt 1/3 ngày 25/12).

Không có trong bản chính: bảng chuyến đi CRUSE (mục 13, chưa ổn định), DevTools, chuỗi hai bước qua
danh bạ (chỉ đạt vài lần ngày 25/12).

## 10. Còn để ngỏ

Cập nhật 28/12/2026.

- [x] Phần mở rộng: chọn CRUSE (bảng chuyến đi, form Stays; giai đoạn 6, mục 13). Chạy thật 26/12 trên
  Gemma 4 E4B: bảng 7/20, có nút 1/20; form Stays 2/8. Chi tiết: [cruse-trip-board.md](cruse-trip-board.md).
- [ ] Đặt tour xuyên site (từ chat Stays qua `bridge/` của Footsteps): chưa làm, để sau 11/01.
- [x] Đọc trang luật trên Devpost (16/12, tóm tắt ở [challenge-overview.md](challenge-overview.md)).
- [x] Chạy example `guesthouse_agentified` (15/12, Gemma 4 E4B qua LM Studio): chạy được cả site action lẫn mượn agent đối tác. Model nhỏ tính sai ngày tương đối, nên action đọc của mình phải trả kèm ngày hôm nay và nhận ngày dạng `YYYY-MM-DD`, không để model tự cộng ngày.
- [x] Chọn model: bản deploy dùng `nvidia/nemotron-3-ultra-550b-a55b:free` và hai model dự phòng (mục 5);
  chạy thật đo trên Gemma 4 E4B ở máy nhà.
- [ ] Gộp các nhánh `sleepytoken/stage-6`, `stage-6-finish`, `submission`, `rerun-fast-model` (chưa gộp
  vào `UI-dev`) rồi deploy ([submission.md](submission.md)).
- [ ] Viết lại lịch sử git (cache wrangler cũ có thông tin tài khoản): lệnh đã viết sẵn ở
  [submission.md](submission.md), chưa chạy.
- [ ] Nạp tiền OpenRouter và đặt trần chi tiêu (tài liệu vẫn ghi là còn mở, [schedule.md](schedule.md)).
- [ ] Thử các câu mẫu trên model của bản deploy.

## 11. Danh bạ agent trên hub (24/12)

Chi tiết, sơ đồ và các bước quay video: [agent-directory.md](agent-directory.md).

- **Hub là một site** (`sites/hub/`, cùng layout với các site khác; `:8000` không còn phục vụ gốc
  repo). Nó có mạng `hanoi_directory`, một agent `directory_desk`, hai action đọc chia sẻ `"*"`:
  `list_members` và `find_member`. Cả hai chỉ đọc `members.json`, không liên hệ site thành viên nào
  (sửa 28/12: bản 24/12 ghi `list_members` kiểm trạng thái sống, chờ 3 giây; từ `f9d20cd` chỉ nút
  **Check now** của trang hub mới kiểm, `STATUS_TIMEOUT_MS` 3 giây).
- **Một file thành viên** `sites/hub/members.json`. `npm run agents` chạy `scripts/directory.mjs`
  trước: nó sinh công cụ đối tác, nhãn thẻ ("<name> · via Hanoi Trip Directory") và dòng lời dặn
  cho mỗi thành viên, `allowed_peers` của hub và `ALLOWED_ORIGINS` của proxy. `scripts/partners.mjs`
  không ghi `ALLOWED_ORIGINS` nữa.
- **Ba site lấy danh bạ làm đối tác thứ ba, một lần**: công cụ, nhãn, `allowed_peers` và luật
  "Anything else in Hà Nội (events, holidays, other businesses): hanoi_directory." Chúng không đổi
  nữa khi có thành viên mới.
- **Hanoi Events** (`sites/events`, `http://127.0.0.1:8004`): một agent `events_guide`, hai action đọc
  `find_events` và `day_info`, một đối tác là danh bạ. URL của nó không nằm trong
  `shared/js/core/sites.js`.
- Mọi mạng vẫn `closed`, không `link_slots`. Chuỗi Stays → danh bạ → Events có hai thẻ; giới hạn
  runtime 4 lần gọi đối tác, 1 mỗi mạng, 90 giây mỗi tin nhắn.

| Site | Mạng | Dev | Deploy |
|---|---|---|---|
| Hub (danh bạ) | `hanoi_directory` | `http://localhost:8000` | `https://hanoi-trip.hanoi-trip-agentic-web.workers.dev` |
| Hanoi Events | `hanoi_events` | `http://127.0.0.1:8004` | `https://hanoi-events.hanoi-trip-agentic-web.workers.dev` (đã deploy; chạy trên bản deploy khi chạy conformance đêm 25–26/12) |

## 12. Lịch trình biết lo (24/12)

Trên `UI-dev`, đã deploy.

Chi tiết, ngưỡng, sơ đồ và các bước quay video: [living-itinerary.md](living-itinerary.md).

- **Hai nửa**, vì runtime chỉ chạy agent khi khách gửi tin: **code của trang** (không LLM) xem các mục
  đã lưu trong 48 giờ tới khi trang mở, mỗi 30 phút và mỗi khi kho của site đổi; **agent** chỉ chạy khi
  khách gửi tin nhắn mà nút "Ask for options" đặt sẵn. Trang không bao giờ tự lưu, đổi hay huỷ.
- **Code chung** (`shared/js`): `core/plan-risk.js` (các kiểm tra, thuần), `core/risk-text.js` (chữ
  trên dải báo, tin nhắn tiếng Anh/Việt), `core/plan-watch.js` (nhịp kiểm), `core/holiday-source.js`
  (ngày lễ), `ui/risk-banner.js` (dải báo); `WeatherService.hourly`, `AirQualityService.hours`.
  Mỗi site chỉ có `js/living/*-items.js` biến kho của nó thành mục.
- **Ngày lễ** đến từ thành viên danh bạ có `"shares": ["day_info"]` trong `sites/hub/members.json`
  (hôm nay là Hanoi Events), gọi `day_info` trong iframe ẩn qua `ActionBridgeClient` của runtime.
  Ba site vẫn không nhắc tên thành viên nào (luật vào mạng ở mục 11). `members.json` có CORS (dev và
  `_headers` của hub).
- **Dữ liệu**: `setting` (`indoor`/`outdoor`) gõ tay có nguồn cho 15 điểm, trong dữ liệu mẫu cho 8
  tour; quán ăn chỉ `outdoor` khi thẻ OSM rõ (4 quán).
- **Action**: `search_eateries` thêm `noOutdoor`; `search_places indoorOnly` đọc `setting`; cả hai vẫn
  là action đọc chia sẻ qua bridge. `save_to_plan` thêm `replaces` (một hộp xác nhận "Replace X with
  Y?", cả hai hoặc không gì). Mỗi agent thêm một dòng lời dặn, trả bằng cách gọt chính site đó.
- **Dự báo giả chỉ cho dev**: `LIVING_FORECAST=evening-rain npm run serve` chèn
  `scripts/dev/forecast-stub.js` (ngoài `sites/`, không deploy).

## 13. Bảng chuyến đi CRUSE và khung chat gọn (giai đoạn 6, 24/12)

Nhánh `sleepytoken/stage-6` → `sleepytoken/stage-6-finish` → `sleepytoken/rerun-fast-model`, **chưa gộp, chưa
deploy**. Đêm 26/12 hai bản sửa (`8478d5f`, `cfc3999`) cho agent gọi lại `render_cruse` thay vì khối
`cruse-ui`: bảng 7/20, có nút 1/20 (Gemma 4 E4B, [cruse-trip-board.md mục 11c](cruse-trip-board.md)).

Chi tiết, schema, sơ đồ và các bước quay video: [cruse-trip-board.md](cruse-trip-board.md).

- **Code của trang dựng bảng, model chỉ chuyển.** Action đọc `trip_board` (chỉ ở trang, không có
  trong `bridge/`) trên Eats, Stays, Footsteps nhận các dòng `{day, time, place, site, why, people?,
  until?}`, kiểm từng dòng rồi trả một `presentation` (một `report` có bảng Markdown, và một `action`
  cho mỗi dòng của site có hộp xác nhận). Model gọi `render_cruse` với presentation đó. Vì model không
  được biết ref của action, nút do code gắn: ref lấy từ `register()` trong `site-actions.js`.
- **Agent con làm bảng** trên Stays và Footsteps (`stays_board`, `footsteps_board`): một website tool
  (`trip_board`), lời dặn sáu dòng; nó gọi `render_cruse`, và runtime giữ widget của agent con khi agent
  chính trả lời bằng chữ. Lý do: model 4B gọi `trip_board` nhưng hay bỏ bước chuyển (chạy thật 24/12).
  Kết quả của `trip_board` chính là một presentation, nên đưa nguyên kết quả cũng hiện được.
- **Nút mở hộp xác nhận của chính trang** (`engine.onActionConfirm` = `AssistantMount.review`): Eats
  `save_to_plan` / `save_day_to_plan`, Stays `request_booking`, Footsteps `request_tour_booking`.
  Điểm tham quan và dòng đối tác không có nút.
- **Dòng đối tác** chỉ được nhận khi địa điểm có trong câu trả lời đối tác đã gửi qua thẻ đồng ý
  trong chat này: `shared/js/core/partner-ledger.js` nghe `agent_result` trên bus trace của engine
  (chỉ trong bộ nhớ, xoá khi New chat). Ô Site là liên kết `?open=<tên>&date=…` sang trang đối tác,
  trang đó mở đúng chi tiết của nó (`shared/js/ui/deep-link.js`).
- **Riêng tư**: dòng có email, số điện thoại, tên khách tự giới thiệu hay mã `HS-`/`HF-` bị loại, và
  không hiện lại dữ liệu đó. Trang ghi một dòng nếu model sửa bảng khi chuyển (kiểm tra bản chuyển).
- **Eats**: `plan_food_day` của trang trả sẵn `board` cho ngày ăn (model 4B hay tự viết bảng
  Markdown thay vì gọi tool). **Stays**: `search_stays` của trang trả `askForm` (một form ngày đến,
  số đêm, số khách) khi khách chưa nói ngày hoặc số khách. Cả hai không bao giờ qua bridge.
- **Sau cú bấm**: `shared/js/ui/receipt-line.js` thay bong bóng biên nhận JSON của runtime bằng một
  dòng chữ của trang ("Saved to your plan: …"). Runtime không sửa.
- **Khung chat** (chỉ CSS và code trình bày): dòng "website actions connected" tách khỏi tin nhắn,
  trả lời có bảng dùng cả bề ngang, widget chỉ có nút gọn một dòng; trên điện thoại header hai dòng,
  khung agent hai cột, bảng xếp từng dòng (`shared/js/ui/chat-tables.js` gắn nhãn cột). Ảnh trước/sau:
  `tests/live/shots.mjs`.
- **Ngân sách**: mỗi site trả phần thêm bằng cách gọt chữ của chính nó; Eats một lượt gọi 15.936/16.000
  ký tự, lời dặn `eats_guide` 4.987, `stays_desk` 4.977, `footsteps_guide` 4.978 (giới hạn 5.000).
