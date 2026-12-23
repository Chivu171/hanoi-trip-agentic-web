# Ba site gọi nhau (full mesh)

Làm đêm 22–23/12/2026 (Thứ Tư) trên nhánh `sleepytoken/full-mesh` (tách từ `UI-dev` ở `a7f3abc`).
Trước đó có 3 hướng: Stays → Eats, Stays → Footsteps, Footsteps → Eats
([stays-agent.md](stays-agent.md), [footsteps-agent.md](footsteps-agent.md) mục 6). Đêm nay thêm 3
hướng còn lại và sửa một lỗi chủ repo thấy trên Footsteps.

Tóm tắt:

- **6 hướng gọi.** Mỗi site hỏi được 2 site kia, chỉ để **đọc**: phòng trống và giá (Stays), điểm
  tham quan, tour, thời tiết (Footsteps), quán ăn và giờ mở (Eats). Không site nào ghi hộ site khác.
- **Mọi lần gọi đều qua thẻ xin phép** của runtime. `sly_data` (mã đặt phòng, mã tour) không bao
  giờ sang site khác: không agent nào có `to_downstream` hay `from_downstream`.
- **Mỗi site một host name** khi chạy ở máy: Stays `localhost:8001`, Footsteps `127.0.0.1:8002`,
  Eats `[::1]:8003`. Nhờ vậy runtime chặn được vòng A → B → A.
- **Luật "tên của site khác"** (bước 2) ở cả 3 site: khách nhắc một quán, homestay, điểm tham
  quan hay tour mà site khác biết → hỏi site đó (sau thẻ), không đoán; giữ nguyên giờ của khách.
- **Chạy thật với Gemma 4 E4B:** 6 × 15 câu mới + 28 câu cũ của 22/12. Kết quả ở [mục 6](#6-chạy-thật).

## 1. Sơ đồ

```mermaid
flowchart LR
  subgraph S["Hanoi Stays · localhost:8001"]
    SD["stays_desk"]
  end
  subgraph F["Hanoi Footsteps · 127.0.0.1:8002"]
    FG["footsteps_guide"]
  end
  subgraph E["Hanoi Eats · [::1]:8003"]
    EG["eats_guide"]
  end
  SD -- "quán ăn gần homestay" --> EG
  SD -- "điểm tham quan, tour, thời tiết" --> FG
  FG -- "quán ăn gần điểm, gần điểm hẹn tour" --> EG
  FG -- "homestay, phòng trống gần điểm (mới)" --> SD
  EG -- "homestay gần quán (mới)" --> SD
  EG -- "điểm tham quan, tour, thời tiết gần quán (mới)" --> FG
```

Mỗi mũi tên là một lần gọi **sau khi khách bấm Allow** trên thẻ. Site được hỏi chạy mạng agent của
mình **trong trình duyệt của khách**, bằng model của site đang mở, và chỉ dùng các action đọc mà
`bridge/bridge-actions.js` của nó chia sẻ:

| Site được hỏi | Action đọc chia sẻ (`"*"`) | Không chia sẻ |
|---|---|---|
| Hanoi Stays | `search_stays` (mới: `near`, ngày nhận phòng không bắt buộc), `get_homestay`, `quote_stay` | yêu cầu của khách, gửi/huỷ đặt phòng |
| Hanoi Footsteps | `search_places`, `get_place`, `search_tours`, `get_tour`, `get_weather` | yêu cầu tour của khách, gửi/huỷ |
| Hanoi Eats | `search_eateries`, `get_eatery` (mới: `point`, `links`), `plan_food_day` | lịch ăn của khách, lưu/xoá |

Bảng "Agents working for you" trên trang vẽ từ các tool đối tác của agent đầu tiên, nên **mỗi site
hiện cả 2 đối tác** (kiểm tra live: panel của Eats ghi "Hanoi Footsteps · 127.0.0.1:8002" và
"Hanoi Stays · localhost:8001").

## 2. Một lần gọi, ví dụ lỗi của chủ repo

```mermaid
sequenceDiagram
  autonumber
  actor K as Khách (trang Footsteps, 127.0.0.1:8002)
  participant G as footsteps_guide
  participant C as Thẻ xin phép
  participant E as Mạng hanoi_eats (tải từ [::1]:8003)
  K->>G: "15h đi nhà tù hoả lò sau đó 17h đi cf katinat"
  G->>G: website_get_place → Hỏa Lò 08:00–17:00, phố Hỏa Lò
  G->>C: hanoi_eats "Katinat coffee 17:00 hôm nay gần Nhà tù Hỏa Lò"
  C->>K: Contact Hanoi Eats on your behalf? [Allow] [Decline]
  K->>C: Allow
  C->>E: tải manifest, network, bridge (chỉ sau Allow)
  E->>E: search_eateries: "cf" → Coffee, 17:00 tách khỏi query → Katinat cách 2 phút, chưa rõ giờ
  E-->>G: chữ (không sly_data)
  G->>K: Hỏa Lò lúc 15:00, Katinat lúc 17:00 (giữ giờ của khách), "nên kiểm tra giờ mở"
```

Trước khi sửa, Footsteps tự trả lời: bịa đường đi "qua Quán Sứ" và đổi 17:00 thành 16:30.

## 3. Host name và vòng gọi

Runtime nhận ra một mạng bằng **folder + tên mạng** (`RemoteRegistry.keyOf`). Chuỗi gọi của một tin
nhắn bắt đầu bằng mạng của trang khách đang mở; tool đối tác nào đã có trong chuỗi thì bị ẩn
(`buildToolTable`, `remoteIsInChain`).

- **Trước (22/12):** trang mở ở `localhost`, đối tác gọi bằng `127.0.0.1`. Với 2 hướng thì không
  sao. Với full mesh, Eats được Footsteps (`localhost:8002`) gọi sẽ thấy tool
  `http://127.0.0.1:8002/hanoi_footsteps`: khác key, nên không bị ẩn, và khách có thể thấy thẻ xin
  liên hệ… chính trang mình đang mở.
- **Giờ:** mỗi site **một** host name cho cả trang lẫn đối tác (`shared/js/core/sites.js`, `dev`):
  Stays `localhost:8001`, Footsteps `127.0.0.1:8002`, Eats `[::1]:8003` (đúng công thức "Two linked
  sites" của linking.md: site thứ 3 dùng IPv6 loopback). `scripts/serve.mjs` nghe cả `127.0.0.1` và
  `::1`; `siteUrl()` trả đúng địa chỉ này nên link giữa các site cũng theo.
- **Mở site đúng địa chỉ:** http://localhost:8001, http://127.0.0.1:8002, http://[::1]:8003.

Chặn vòng gọi có 4 lớp, không sửa `runtime/`:

1. **Host name khớp** (trên): A → B thì trong B không còn tool A. Test: `tests/cross-site.test.mjs`
   "a loop A → B → A hides A's tool inside B".
2. **`allowed_peers` chỉ có 2 site anh em**, `peer_policy` `closed`.
3. **Lời dặn:** "Called by another site (không có tool đọc yêu cầu của khách): call no partner" ở cả
   3 agent. Site được hỏi trả lời bằng tool của mình, không gọi tiếp site thứ ba.
4. **"A partner tool missing: that site answers that part; give its link."** Khi khách nhờ "hỏi
   Eats để Eats hỏi lại Footsteps", phần của Footsteps do Footsteps tự trả lời.

Giới hạn của runtime vẫn là lưới cuối: 4 lần gọi đối tác / tin nhắn, **1 lần / mạng đối tác**, 24
lần gọi agent, 90 giây, sâu tối đa 5. Vượt giới hạn thì tool trả `Skipped …`, `partner_rules` bảo
agent nói thật là không hỏi được.

## 4. Đối tác không chạy

`ONLY=hub,stays,tours npm run serve` tắt hẳn Eats (một tiến trình phục vụ cả 4 cổng nên trước đây
không tắt riêng được). Khi khách Allow, runtime tải manifest của Eats thất bại → tool trả
`Error from tool 'hanoi_eats': … Failed to fetch`. `partner_rules` (giữ nguyên từ template) bảo agent
nói đối tác không trả lời và đưa link trang đối tác (link lấy từ kết quả đọc của chính site).

**Chưa xử lý:** đối tác **nhận kết nối nhưng không trả lời** thì runtime không có timeout, chat chờ
tới khi khách tải lại trang (linking.md ghi rõ). Cần runtime mới.

## 5. Code

| Việc | File |
|---|---|
| Host name mỗi site, `siteUrl()` | `shared/js/core/sites.js` |
| Server nghe `127.0.0.1` + `::1`, `ONLY=` | `scripts/serve.mjs` |
| Phố của các quán Eats → toạ độ (302 phố có ≥ 2 quán), sinh từ `eateries.json` | `scripts/data/streets.mjs` → `shared/js/core/street-points.js` (`npm run data:streets`, có test giữ khớp) |
| Footsteps đo khoảng cách từ phố của quán, từ `lat,lng` nằm trong câu, tách "tên, phố" | `sites/tours/js/agent/footsteps-page.js` (`locate`) |
| Stays: `near` (gần nhất trước, đi bộ bao xa), ngày nhận phòng mặc định là tối nay 1 đêm (kết quả nói rõ) | `sites/stays/js/agent/stays-page.js`, `stays-actions.js` |
| Eats: `get_eatery` trả `point` và link 2 site kia; tách giờ, ngày, "cf" ra khỏi `query` | `sites/eats/js/agent/eats-page.js` (`unpackQuery`) |
| Đọc không thấy tên → nói site nào biết tên đó | `shared/js/core/partner-hint.js` |
| Lời dặn | 3 file `sites/*/agents/*.hocon` |

**Lời dặn ≤ 5.000 ký tự** (đếm sau khi thay chuỗi, như build): `eats_guide` 4989 → 4985 (thêm
`partner_rules` 864 ký tự, 2 đối tác, luật bước 2; rút `cruse_rules` vì runtime tự thêm ngữ cảnh
CRUSE 1612 ký tự, gộp các dòng đọc kết quả), `footsteps_guide` 4993 → 4960 (agent này chỉ đọc nên
dùng `read_rules` ngắn; `footsteps_bookings` giữ `result_rules`), `stays_desk` 4420 → 4854. Ngân
sách một lần gọi model ≤ 16.000 ký tự: mô tả schema của Eats rút gọn để giữ dưới mức.
`npm run agents` không còn WARNING.

## 6. Chạy thật

(Điền sau khi chấm, xem bên dưới.)
