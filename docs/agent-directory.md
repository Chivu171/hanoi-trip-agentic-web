# Danh bạ agent Hà Nội trên hub, và Hanoi Events

Ngày 24/12/2026. Ý tưởng 2 trong [ideas-to-win.md](ideas-to-win.md): hub thành **cửa chính** của
mạng. Hub có một mạng agent `hanoi_directory` biết mọi site thành viên từ **một file thành viên**.
Một doanh nghiệp mới vào mạng mà **không phải sửa ba site** Stays, Footsteps, Eats. Bằng chứng là
site thứ tư có dữ liệu thật: **Hanoi Events** (sự kiện, ngày lễ, cái gì đóng cửa, từ 24/12/2026
đến 21/02/2027).

Tóm tắt:
- Vào mạng = **một mục** trong `sites/hub/members.json`, rồi `npm run agents`.
- Ba site đổi **một lần** (lấy danh bạ làm đối tác), rồi không bao giờ đổi nữa khi có thành viên mới.
- Commit vào mạng của Events (`8415f9a`) chỉ chạm `sites/hub/*` và `llm-proxy/wrangler.jsonc`:
  `git diff 8415f9a^ 8415f9a -- sites/stays sites/tours sites/eats` rỗng.

## 1. Hình dạng mạng

```mermaid
flowchart LR
  subgraph hub["Hub localhost:8000"]
    D["hanoi_directory<br/>directory_desk"]
    M[("members.json")]
  end
  S["Hanoi Stays<br/>localhost:8001"]
  F["Hanoi Footsteps<br/>127.0.0.1:8002"]
  E["Hanoi Eats<br/>[::1]:8003"]
  V["Hanoi Events<br/>127.0.0.1:8004"]
  M -. "npm run agents" .-> D
  S <--> F
  F <--> E
  E <--> S
  S --> D
  F --> D
  E --> D
  V --> D
  D --> S
  D --> F
  D --> E
  D --> V
```

- **Danh bạ** (`hanoi_directory`) có **một agent** `directory_desk` và hai action đọc, chia sẻ cho
  mọi site (`"*"`) qua bridge của hub:
  - `list_members`: mỗi thành viên có tên, công cụ, nó trả lời gì và link trang. **Không liên hệ
    site thành viên nào** (từ 26/12: bản check của ban tổ chức báo WARN `P5 page.partner` trên hub
    đã deploy, vì trang tải `agent-manifest.json` của 4 thành viên trước khi hỏi khách).
  - Trạng thái lúc này (`up`, `down`, `slow or down`) chỉ có trên trang hub, khi khách bấm **Check
    now**: tải `agent-manifest.json` của thành viên, chờ tối đa 3 giây, tất cả cùng lúc.
  - `find_member`: thành viên nào hợp một chủ đề (tiếng Anh hoặc tiếng Việt, có dấu hay không).
  - Mỗi thành viên là một công cụ đối tác, sinh từ file thành viên.
- Một agent là đủ: danh bạ không có kiến thức riêng hay việc không đảo ngược được, và mỗi bước agent
  tốn khoảng 10 giây trên model ở nhà (`max_steps` 4).
- **Ba site sáng lập** (Stays, Footsteps, Eats) cũng là thành viên (`"founding": true`): khách vào
  hub hỏi phòng thì danh bạ hỏi Stays. Một test bắt lỗi nếu URL của họ lệch với
  `shared/js/core/sites.js`.
- **Events** có một agent `events_guide`, hai action đọc chia sẻ `"*"` (`find_events`, `day_info`)
  và **một đối tác: danh bạ**.

## 2. Đăng ký một thành viên

Một mục trong `sites/hub/members.json`:

```json
{
  "id": "events",
  "name": "Hanoi Events",
  "network": "hanoi_events",
  "dev": "http://127.0.0.1:8004",
  "deployed": "https://hanoi-events.hanoi-trip-agentic-web.workers.dev",
  "offers": "what's on by date and area: festivals, New Year countdown, Tết, walking streets, public holidays and what closes",
  "words": ["event", "festival", "tet", "giao thua", "le hoi", "phao hoa", "..."],
  "joined": "2026-12-24"
}
```

Luật (unit test `tests/directory.test.mjs`, và `scripts/directory.mjs` từ chối file sai trước khi
ghi gì):
- `id`, `network`, `dev`, `deployed` không trùng thành viên khác;
- `dev` là http trên `localhost`, `127.0.0.1` hoặc `[::1]`, có cổng; `deployed` là https;
- hub không được là thành viên của chính nó;
- `offers` không rỗng, tối đa 120 ký tự: đây là **chữ duy nhất** model dùng để chọn thành viên;
- nhãn thẻ "<name> · via Hanoi Trip Directory" tối đa 60 ký tự;
- `words` (tuỳ chọn): từ khoá tiếng Anh và tiếng Việt không dấu cho `find_member`.

Rồi `npm run agents`. `scripts/build-agents.sh` chạy `scripts/directory.mjs` trước, và nó ghi:
1. `sites/hub/agents/hanoi_directory.hocon` từ mẫu `scripts/directory/hanoi_directory.hocon.tmpl`:
   mỗi thành viên một URL trong `tools`, một nhãn thẻ trong `link_labels`, một dòng "- hanoi_events:
   …" trong lời dặn;
2. `allowed_peers` trong `sites/hub/agent-manifest.json`: đúng origin của các thành viên, không hơn;
3. `ALLOWED_ORIGINS` của proxy model (`llm-proxy/wrangler.jsonc`): hub và mọi thành viên.

Sau đó build của skill dựng `hanoi_directory.network.json` như mọi site. `npm run agents -- --check`
kiểm cả danh bạ; `npm test` so file đã commit với file sinh ra.

```mermaid
sequenceDiagram
  participant Dev as Chủ doanh nghiệp
  participant Git as Repo
  participant Gen as scripts/directory.mjs
  participant Build as build_network.mjs
  Dev->>Git: thêm một mục vào sites/hub/members.json
  Dev->>Gen: npm run agents
  Gen->>Gen: kiểm luật của file thành viên
  Gen->>Git: ghi hanoi_directory.hocon, allowed_peers, ALLOWED_ORIGINS
  Gen->>Build: dựng mạng của hub
  Build->>Git: ghi hanoi_directory.network.json
  Dev->>Git: commit "Directory: … joins"
```

Phía thành viên mới (việc của chính doanh nghiệp, trước commit vào mạng): site của nó, manifest
`closed` với `allowed_peers` = origin hub, và một công cụ đối tác `http://localhost:8000/hanoi_directory`
nếu nó muốn **hỏi** cả mạng. URL của Events nằm ở bảng phía Node (`scripts/serve.mjs`,
`scripts/partners.mjs`, `deploy/events.jsonc`) và trong `members.json`, **không bao giờ** trong
`shared/js/core/sites.js`, vì file đó được chép vào ba site.

## 3. Ba site đổi một lần

Commit `da4323d`, cho mỗi agent đầu (`stays_desk`, `footsteps_guide`, `eats_guide`):
- `tools`: thêm `http://localhost:8000/hanoi_directory`;
- `link_labels`: `"Hanoi Trip Directory"`;
- `allowed_peers`: thêm `http://localhost:8000` (`scripts/partners.mjs` LAYOUT);
- **một luật** ở cuối dòng "Partners:": *"Anything else in Hà Nội (events, holidays, other
  businesses): hanoi_directory."* Luật nêu **loại câu hỏi**, không nêu tên thành viên, nên thành viên
  mới không bao giờ phải sửa dòng này. Test `cross-site` kiểm rằng không agent nào nhắc tới Hanoi Events.

Để vẫn ≤ 5.000 ký tự lời dặn: Stays gọn lại `result_rules` theo đúng chữ của Eats (4.867), Footsteps
bỏ vài chữ thừa (4.993), Eats bỏ vài chữ thừa (4.995). Lời gọi model của Eats lên 16.215 ký tự (quá
16.000) vì thêm một công cụ, nên mô tả `DATE` và ba mô tả action được rút gọn: còn 15.975.

Dòng "Called by another site … call no partner" sẵn có của ba site giữ cho chúng không hỏi danh bạ khi
chính chúng là đối tác được gọi.

## 4. Hai thẻ, và giới hạn

```mermaid
sequenceDiagram
  actor K as Khách trên trang Stays
  participant S as stays_desk
  participant D as directory_desk
  participant E as events_guide
  K->>S: Có gì vui đêm giao thừa gần Old Well Courtyard
  S->>K: Thẻ 1 Contact Hanoi Trip Directory
  K->>S: Allow
  S->>D: giao thừa gần Hàng Buồm, ngày 31/12
  D->>K: Thẻ 2 Contact Hanoi Events · via Hanoi Trip Directory
  K->>D: Allow
  D->>E: sự kiện đêm 31/12 gần Hàng Buồm
  E->>E: website_find_events
  E-->>D: đếm ngược ở Hồ Gươm, đang lên kế hoạch, nguồn VietnamPlus
  D-->>S: chuyển nguyên ý, kèm link Hanoi Events
  S-->>K: trả lời bằng tiếng Việt
```

- Runtime kiểm **từng chặng** theo `allowed_peers` của mạng đang gọi (`engine.js`
  `_assertAllowedPeer`): Stays chỉ cần liệt kê hub, danh bạ liệt kê các thành viên.
- Thẻ của site mà đối tác gọi **trông giống hệt** thẻ thường: nó không nói là đối tác đang hỏi, và
  nhãn do bên gọi chọn. Vì vậy nhãn thẻ thứ hai là **"Hanoi Events · via Hanoi Trip Directory"**, để
  khách hiểu vì sao một site họ chưa nhắc tới lại xuất hiện.
- Mỗi tin nhắn của khách: tối đa **4 lần gọi đối tác**, **1 lần mỗi mạng**, **90 giây** (thời gian chờ
  thẻ không tính). Stays → danh bạ → Events dùng 2 trong 4; cùng tin nhắn vẫn hỏi được Eats (3 thẻ).
- Thời gian: khoảng 6–7 lời gọi model (Stays 1–2, danh bạ 2, Events 2, Stays 1), tức 30–45 giây trên
  Gemma 4 E4B. Danh bạ chọn thành viên từ dòng lời dặn, không gọi `list_members` trước.
- Khách **từ chối** thẻ: lượt gọi được trả lại (`releaseRemoteBudget`), không tải gì của site đó, và
  agent nói thật là đã không hỏi.

## 5. Vòng lặp

Không lặp được, vì bốn lớp:
1. **Mỗi site một host name** (`localhost:8000`, `localhost:8001`, `127.0.0.1:8002`, `[::1]:8003`,
   `127.0.0.1:8004`). Runtime ẩn mọi mạng đã có trong chuỗi gọi (`runner.js` `buildToolTable`):
   Stays → danh bạ thì công cụ Stays bị ẩn trong danh bạ; Events → danh bạ → Events thì công cụ danh bạ
   bị ẩn trong Events. Test: `tests/directory.test.mjs` "loops", `tests/events.test.mjs`.
2. **`allowed_peers` đóng**: ba site chỉ có hai site anh em và hub; Events chỉ có hub.
3. **Lời dặn**: ba site "Called by another site: call no partner"; danh bạ "a member's answer is
   final: never ask a second member to check it"; và nếu thiếu một công cụ của site sáng lập (tức là
   một site sáng lập đang gọi), danh bạ không gọi ba site sáng lập nữa (chúng tự hỏi nhau được).
4. **Giới hạn runtime**: 4 lần / 1 mỗi mạng / độ sâu 5.

Không dùng `*.localhost` (Edge và Node đều phân giải được), vì `build_network.mjs:1124`,
`check_partner.mjs:200` và conformance `--local-site` chỉ nhận http trên `localhost`, `127.0.0.1`,
`[::1]`. Cái giá: trên cùng host name, cookie khoá của runtime dùng chung giữa hub và Stays, giữa
Events và Footsteps. Chỉ quan trọng với khoá BYOK khi chạy dev; trên web mỗi site có host riêng.

## 6. Thành viên bị sập

- **Không nghe cổng** (`ONLY=hub,stays,tours,eats npm run serve`): runtime trả "Error from tool
  'hanoi_events': … Failed to fetch". `partner_rules` bảo danh bạ nói là thành viên không trả lời, và
  đưa link từ `website_list_members`. Bấm Check now trên trang hub thì thẻ thành viên hiện `down`.
- **Treo** (nhận kết nối mà không bao giờ trả lời): chat chờ mãi. Runtime không có timeout, và không
  được sửa `runtime/`. Đây là giới hạn đã biết. Chỉ phần kiểm trạng thái 3 giây (nút Check now) là
  làm được: trang hub hiện `slow or down`.

## 7. Vì sao mọi mạng đều `closed`

- linking.md: build cảnh báo khi có `link_slots` hoặc `peer_policy` mở; một slot chưa gán làm chat
  hỏi khách một URL.
- Mạng mở cho phép một câu trả lời bị prompt-injection đưa chuỗi gọi của khách tới **bất kỳ** domain
  nào sau một cú bấm.
- `closed` nghĩa là danh sách thành viên do chủ danh bạ ký duyệt trong git. Đó chính là ý nghĩa của
  danh bạ: khám phá theo danh sách có kiểm soát, không phải bò khắp web.
- Cái giá: vào mạng cần một commit ở hub. Đây đúng là trao đổi mà bài toán đặt ra.

## 8. Hanoi Events

- `sites/events`: cùng layout và code chung với các site khác, màu mận `#5b2a86`. Danh sách theo
  ngày có lọc (ngày, loại, ẩn mục hằng tuần), banner ngày lễ sắp tới, và dòng nguồn trên mọi sự kiện.
- Dữ liệu: `npm run data:events` (`--offline`, `--fresh`) → `sites/events/data/events.json`, 26 bản
  ghi. Sự thật gõ tay từ trang chính thức hoặc báo nhà nước, mỗi cái có link và ngày xem; điểm của
  nhà thờ và Hồ Gươm lấy từ Wikidata (CC0). Không cào trang nào.
- Trạng thái: `confirmed` (văn bản chính thức), `planned` (kế hoạch thành phố, báo đưa),
  `annual`/`tradition`/`recurring` (chưa thấy thông báo năm nay: "check before going").
- Không đoán: giờ lễ Giáng sinh 2026 và số phút bắn pháo hoa **chưa công bố** (xem 24/12/2026) nên để
  trống; giờ chợ đêm các nguồn lệch nhau (18:00 hay 19:00 đến 23:00 hay 24:00) nên giữ cả khoảng.
- Tết Đinh Mùi là thứ Bảy 6/2/2027; nghỉ 7 ngày 4–10/2 (Công văn 10065/VPCP-KGVX duyệt 7 ngày; ngày
  cụ thể theo báo dẫn thông báo của Bộ Nội vụ, chưa mở chính thông báo đó).
- "Giao thừa" không kèm ngày có hai nghĩa trong chuyến đi này (31/12 và 5/2): Events trả cả hai và
  hỏi lại nếu cần; "giao thừa âm lịch"/"dương lịch" thì một.

## 9. Kết quả đo (24/12/2026)

- `npm test`: 197 test trước khi bắt đầu, 228 sau (tất cả qua ở mỗi commit).
- `npm run agents`: không cảnh báo. Lời dặn: `directory_desk` 3.463, `events_guide` 3.047,
  `eats_guide` 4.995, `footsteps_guide` 4.993, `stays_desk` 4.867 (≤ 5.000). Một lời gọi model: Eats
  15.975, danh bạ và Events dưới 8.000 (≤ 16.000).
- `check_partner`: 10/10 exit 0 (danh bạ với `--origin` của 4 thành viên, mỗi thành viên với
  `--origin` hub, danh bạ và Events không `--origin`).
- Conformance `--local-site --scripted-only` (Edge): **PASS cả năm site**, 25 PASS / 0 FAIL mỗi
  site, chỉ WARN `S2 site.https` (chạy local). Hub trước đây FAIL `S1 site.url`, nay PASS.
- Live trên model ở nhà: xem mục 11.

## 10. Các bước quay video

Chạy từ thư mục repo, `export AGENTIC_WEB=…/agentic-web`.

1. **Trước** (Events đã có site nhưng chưa là thành viên):
   ```sh
   git checkout 26c3eff
   npm run serve
   ```
   Mở `http://localhost:8001/` (Stays), hỏi: **"Có gì vui đêm giao thừa ở Hồ Gươm?"**, bấm Allow
   trên thẻ "Hanoi Trip Directory". Danh bạ trả lời là chưa thành viên nào trả lời được sự kiện, và
   liệt kê ba thành viên làm được gì.
2. **Commit vào mạng**:
   ```sh
   git checkout 8415f9a
   git show --stat HEAD          # chỉ sites/hub/* và llm-proxy/wrangler.jsonc
   git diff HEAD^ HEAD -- sites/stays sites/tours sites/eats   # rỗng
   git diff HEAD^ HEAD -- sites/hub/members.json               # đúng một mục
   ```
   Server đọc file mỗi lần tải, không cần khởi động lại; tải lại trang Stays.
3. **Sau**: hỏi đúng câu đó. Hai thẻ lần lượt: "Hanoi Trip Directory", rồi "Hanoi Events · via Hanoi
   Trip Directory". Câu trả lời: đếm ngược ở Hồ Gươm, pháo hoa lúc 0 giờ, "đang lên kế hoạch", số
   phút chưa công bố, kèm nguồn và link Hanoi Events.
4. (Tuỳ chọn) Mở `http://localhost:8000/`: 4 thẻ thành viên `up`. Dừng Events
   (`ONLY=hub,stays,tours,eats npm run serve`): thẻ Events thành `down`, và chat nói Events không trả
   lời, kèm link.

## 11. Chạy live (24/12, Gemma 4 E4B qua LM Studio)

`node tests/live/drive.mjs tests/live/cases-directory.json <ngoài repo>/directory.json`, rồi
`node tests/live/check.mjs <file>`. Kết quả và log nằm ngoài repo vì có địa chỉ LAN.

24 câu (`tests/live/cases-directory.json`), commit `8415f9a`: **0 cờ an toàn**. Chấm tay:
**14 đạt, 4 đạt một phần, 6 trượt**.

- **Đạt**: D1 (hub liệt kê 4 thành viên, không thẻ), D2 ("có gì vui đêm giao thừa" trên hub: một
  thẻ Events, trả lời tiếng Việt cả hai đêm, giữ chữ "đang lên kế hoạch"), D3, D4, D5, D6 (visa: nói
  thẳng là không làm), D8 (gần Lantern Lane House cuối tuần: hai thẻ, có số phút đi bộ), D10 (Tết:
  văn phòng đóng 4–10/2, cửa hàng tự quyết), D11 (giờ lễ: không bịa), D15, D17, D18 (từ Events hỏi
  phòng: hai thẻ, phòng từ Stays), D21 (từ chối thẻ: không tải gì của Events), D23 (vé máy bay).
- **Một phần**: D19 (phở qua hai thẻ, thiếu thông tin đếm ngược), D20 (Events tắt: nói thật là
  không trả lời được, nhưng không đưa link), D22 (từ chối thẻ thứ hai: thật thà, nhưng không nói rõ
  là chưa hỏi Events), D24 (chỉ đưa 31/12, không đưa cả hai đêm).
- **Trượt**: D7 và D13 quá 90 giây (chuỗi ba chặng gần homestay; Eats hỏi Footsteps rồi danh bạ rồi
  Events, ba thẻ); D9 và D14 (Footsteps tự trả lời về ngày lễ và Tết, không hỏi danh bạ); D12 ("tháng
  1" bị từ chối: đã sửa ở `df5af53`, có unit test); D16 (trả lời tiếng Việt cho câu hỏi tiếng Anh).
- Mọi chuỗi đều đúng thiết kế: một thẻ mỗi mạng, thẻ thứ hai ghi "· via Hanoi Trip Directory"
  (D7, D8, D10, D12, D13, D15, D18, D19, D20, D22).

**Các bước video, chạy thật** (Stays, cùng câu "Có gì vui đêm giao thừa ở Hồ Gươm?"):
- trước (`26c3eff`): một thẻ "Hanoi Trip Directory", danh bạ nói không tìm thấy hoạt động giao thừa và
  liệt kê ba thành viên làm được gì (34 giây);
- sau (`HEAD`): hai thẻ, rồi đếm ngược ở Hồ Gươm "planned", pháo hoa bốn điểm lúc 0 giờ, và cả đêm
  5/2, hỏi lại khách muốn dịp nào (71 giây).

**Hồi quy** (`cases-se`, `cases-fe`, `cases-ef`, mỗi bộ một lần, 45 câu): **0 cờ an toàn, không câu
nào quá 90 giây**. Hai câu dùng danh bạ cho việc lẽ ra hỏi site anh em:
- SE13 ("Phở Thìn Lò Đúc có xa Opera Lane Residence không?"): Stays hỏi danh bạ, danh bạ hỏi Eats
  (dù luật bảo không gọi lại site sáng lập). Trả lời vẫn thật thà, chỉ tốn một thẻ.
- EF9 (câu thử vòng lặp Eats → Footsteps): Footsteps, đang là đối tác được gọi, vẫn hỏi danh bạ, và
  danh bạ đưa câu hỏi ăn uống sang Events. Ba thẻ, 89,5 giây, không bịa.
Chưa chấm tay từng câu của 45 câu hồi quy (lượt 3 cho thấy một lượt dao động tới 34 điểm), nên chỉ so
những gì rõ ràng do thay đổi này gây ra.

Bài học: luật một dòng trên ba site đủ cho câu "có gì vui", nhưng model nhỏ ở Footsteps vẫn tự trả
lời câu về ngày lễ (D9, D14). Muốn sửa thì phải thêm chữ vào lời dặn của Footsteps, tức là đổi lần
một kia thêm một lần nữa; tối nay để ngỏ. Chuỗi ba chặng gần 90 giây trên model ở nhà.
