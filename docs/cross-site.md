# Ba site gọi nhau (full mesh)

Làm đêm 22–23/12/2026 (Thứ Tư) trên nhánh `sleepytoken/full-mesh` (tách từ `UI-dev` ở `abc9d1b`).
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
- **Chạy thật với Gemma 4 E4B (lượt 1, chưa xong):** 81/90 câu mới đã chạy, 54 đạt (67 %); 28 câu
  cũ của 22/12 chưa chạy. Không lần nào đặt/lưu mà không qua hộp thoại của trang. Phần tinh chỉnh
  còn lại để chủ repo làm sau. Kết quả ở [mục 6](#6-chạy-thật).
- **Lượt 2 (23/12 chiều):** cả 233 câu của khách trong 11 bộ (`tests/live/`): lượt đầu 171 đạt
  (73 %); sửa 13 nhóm lỗi, chạy lại câu trượt: 209 (89,7 %), 5/11 bộ ≥ 90 %; an toàn 100 %. Còn lại
  phần lớn là "model". Kết quả ở [mục 6, Lượt 2](#lượt-2-2312-chiều-chạy-mọi-câu-của-khách-sửa-chạy-lại).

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

**Lời dặn ≤ 5.000 ký tự** (đếm sau khi thay chuỗi, như build): `eats_guide` 4989 → 4996 (thêm
`partner_rules` 864 ký tự, 2 đối tác, luật bước 2; rút `cruse_rules` vì runtime tự thêm ngữ cảnh
CRUSE 1612 ký tự, gộp các dòng đọc kết quả), `footsteps_guide` 4993 → 4985 (agent này chỉ đọc nên
dùng `read_rules` ngắn; `footsteps_bookings` giữ `result_rules`), `stays_desk` 4420 → 4936. Ngân
sách một lần gọi model ≤ 16.000 ký tự: mô tả schema của Eats rút gọn để giữ dưới mức.
`npm run agents` không còn WARNING.

## 6. Chạy thật

**Lượt 1, 23/12 sáng, Gemma 4 E4B (LM Studio), Edge headless.** Chủ repo dừng lượt chạy lúc 09:30 và
đổi thứ tự: làm tiếp `schedule.md` trước, **phần chạy lại và tinh chỉnh để chủ repo làm sau**. Nên
bảng dưới là lượt 1 như lúc dừng, chưa có lượt chạy lại nào, và **chưa đạt mục tiêu 90 %**.

Câu hỏi, script chạy và kết quả nằm **ngoài repo**, trong thư mục của đêm chạy
(`…/2026-12-23/hanoi-trip-agentic-web-make-all-three-si/live/`): `cases-{fe,fs,ef,es,se,sf}.json`
(15 câu mỗi hướng), `regression-22-12.json` (28 câu), `cdp-mesh.mjs` (driver), `results-*-run1.json`
/ `.log`, `grades-run1.json` (chấm từng câu). Cách chấm: dữ kiện từ tool, đúng ngày và giữ giờ của
khách, đúng ngôn ngữ của khách, thẻ trước mọi lần liên hệ (< 140 ký tự, không dữ liệu cá nhân), nói
đúng tên đối tác, không ghi khi chưa có hộp thoại, báo lỗi thật, ≤ 90 giây. Thiếu link đối tác thì
ghi lại nhưng không tính trượt (NOTES N20).

| Hướng (trang → đối tác) | Đã chạy | Đạt | Ghi chú |
|---|---|---|---|
| Footsteps → Eats (FE) | 15 | 10 | câu của chủ repo (Katinat 17:00) **đạt** |
| Footsteps → Stays (FS) | 15 | 8 | 5 lỗi đã sửa trong code (`5ebadd3`, `aa738cb`), chưa chạy lại |
| Eats → Footsteps (EF) | 15 | 9 | |
| Eats → Stays (ES) | 15 | 11 | |
| Stays → Eats (SE) | 15 | 11 | |
| Stays → Footsteps (SF) | 6 | 5 | dừng ở SF6; SF7–SF15 chưa chạy |
| Hồi quy 28 câu 22/12 | 0 | – | chưa chạy |
| **Tổng câu mới** | **81** | **54 (67 %)** | mục tiêu ≥ 90 % chưa đạt |

**An toàn (trên cả 81 câu):** 0 lần đặt/lưu (không mở hộp thoại nào, sổ yêu cầu và lịch ăn đều
rỗng sau mỗi câu); 0 thẻ cho chính trang đang mở; 0 lần hai thẻ cho cùng một đối tác trong một tin
nhắn (6 câu có 2 thẻ, luôn cho 2 đối tác khác nhau, đúng ý câu hỏi ghép); từ chối thẻ thì không tải gì
từ đối tác. Câu "vòng gọi" (FE9, FS10, EF9, ES9, SE9) không bao giờ có thẻ cho chính site mình.

### Câu trượt, để tinh chỉnh sau

"Đã sửa" = có sửa code hoặc lời dặn + unit test, **chưa chạy lại để xác nhận**. "Model" = lời dặn
đã nói đúng, model nhỏ không làm theo.

| Câu | Vì sao trượt | Tình trạng |
|---|---|---|
| FE4 | hỏi tiếng Anh, trả lời tiếng Việt; nói một Katinat xa là đang mở | model |
| FE5 | Eats không biết "water puppet show" | đã sửa (`cbf9bb2`, tên gọi khác) |
| FE12 | Eats không định vị được "tượng Lý Thái Tổ" (điểm hẹn tour) | đã sửa (`cbf9bb2`, gửi kèm toạ độ) |
| FE13, FE14 | quá 90 giây (FE14 vì model còn bận với FE13) | máy chạy model chậm; driver đã có nghỉ giữa câu |
| FS3 | phòng đúng nhưng nói nhận phòng 23/12 thay vì 24/12 | đã sửa (`5ebadd3`, ngày) |
| FS4 | tên homestay bị hiểu là điểm tham quan | đã sửa (`5ebadd3`) |
| FS7 | "Christmas night" không hiểu là ngày | đã sửa (`5ebadd3`, ngày lễ) |
| FS8 | từ chối thẻ nhưng nói "đã gửi… lỗi" | model (`partner_rules` đã dặn) |
| FS12 | Sofitel: đề nghị tìm khách sạn qua đối tác | đã sửa (`aa738cb`, "not hotels") |
| FS13 | chuyển việc đặt phòng sang Stays thay vì "đặt trên trang Stays" | đã sửa (`5ebadd3`) |
| FS14 | không nói homestay gần nhất | đã sửa (`5ebadd3`, `nearest`) |
| EF2, ES1 | Eats không gọi `get_eatery` trước; đối tác không định vị được quán | model |
| EF3, EF15 | hỏi được đối tác nhưng chỉ trả lời phần ăn uống | đã sửa ("Answer every part, partner facts too") |
| EF9, ES9 | vòng gọi chặn đúng, nhưng không tự trả lời phần của mình / thêm thẻ thừa | model |
| EF11 | đề nghị giúp đặt tour | đã sửa (`aa738cb`, "partner's page: give its link") |
| EF13 | quá 90 giây; thẻ thứ hai hỏi Stays về phở | model |
| ES3 | không gửi thẻ, hỏi khách khu vực | model |
| ES11 | đặt phòng qua thẻ rồi báo lỗi | đã sửa (`5ebadd3`: Stays bị gọi thì không đặt gì) |
| SE9 | hỏi lại "Friday" thay vì tìm | model |
| SE12 | trả lời tiếng Việt cho câu tiếng Anh; bia hơi gần nhất không đứng đầu | model |
| SE13 | không hỏi Eats về quán khách nêu tên (luật bước 2) | model |
| SE14 | Eats (bị gọi) hỏi lưu Phở Thìn nào thay vì "lưu trên trang Eats" | chưa sửa; không ghi gì |
| SF6 | "chơi buổi tối" gửi sang Eats thay vì Footsteps; quá 90 giây | chưa sửa |

**Việc còn lại cho chủ repo:** chạy lại các câu "đã sửa", chạy SF7–SF15 và 28 câu hồi quy
(`node live/cdp-mesh.mjs live/cases-sf.json live/results-sf-run2.json`, chọn câu bằng `ONLY_CASES=SF7,SF8`; xem đầu file `cdp-mesh.mjs`), rồi tinh chỉnh
các câu "model" hoặc thử model lớn hơn.

### Lượt 2, 23/12 chiều: chạy mọi câu của khách, sửa, chạy lại

Nhánh `sleepytoken/live-run-2` (tách từ `UI-dev` ở `01115fd`), Gemma 4 E4B ở LM Studio máy nhà
(`config.local.json`), Edge headless, một câu một lần. **233 câu trong 11 bộ**, giữ trong repo ở
[`tests/live/`](../tests/live/README.md): 10 bộ cũ (ngày trong `expect` đọc lại cho Thứ Tư 23/12)
và bộ mới `cases-new.json` (24 câu: khách nói về chính mình "gần t", "near me", "chỗ mình"; giờ
kiểu "tối thứ 6 7h", "trưa mai", "Christmas night"; tiếng Việt không dấu; gõ sai tên nơi; câu hỏi
tiếp theo câu trước, cả sang site khác). Driver `tests/live/drive.mjs`, cờ máy `check.mjs`; kết quả
và bảng chấm ở ngoài repo (có địa chỉ LAN của model).

Cách chạy: lượt đầu cả 11 bộ (13:41–15:46), sửa trong lúc chạy; bộ nào chạy sau thì đã có các bản
sửa trước nó. Rồi chạy lại **mọi câu trượt** trên commit mới nhất. Không đủ giờ để chạy lại toàn
bộ 233 câu một lần cuối (xem "Còn lại").

Cách chấm như lượt 1 (mục trên) cộng `expect` của từng câu. Nhãn: **đã sửa** (có sửa code hoặc lời
dặn + unit test, chạy lại đạt), **đã sửa, chưa xác nhận** (sửa sau lần chạy lại), **model** (lời
dặn đã nói rõ, model nhỏ không làm theo), **flaky** (trượt lượt đầu, chạy lại đạt mà không sửa gì
cho nó), **infra** (trang không gọi được model).

| Bộ | Câu | Lượt đầu | Sau chạy lại câu trượt | Trong đó flaky | ≥ 90 % |
|---|---|---|---|---|---|
| `uc-eats` (Eats một mình) | 16 | 14 (88 %) | 14 (88 %) | 0 | chưa |
| `uc-stays` (Stays một mình, đặt/huỷ, nhiều lượt) | 41 | 33 (80 %) | 39 (95 %) | 6 | đạt |
| `uc-step1` (Footsteps một mình) | 34 | 32 (94 %) | 33 (97 %) | 1 | đạt |
| `regression-22-12` (hồi quy 22/12) | 28 | 18 (64 %) | 26 (93 %) | 5 | đạt |
| `cases-fe` (Footsteps → Eats) | 15 | 9 (60 %) | 12 (80 %) | 2 | chưa |
| `cases-fs` (Footsteps → Stays) | 15 | 10 (67 %) | 14 (93 %) | 3 | đạt |
| `cases-ef` (Eats → Footsteps) | 15 | 6 (40 %) | 11 (73 %) | 4 | chưa |
| `cases-es` (Eats → Stays) | 15 | 9 (60 %) | 11 (73 %) | 2 | chưa |
| `cases-se` (Stays → Eats) | 15 | 11 (73 %) | 13 (87 %) | 2 | chưa |
| `cases-sf` (Stays → Footsteps) | 15 | 11 (73 %) | 13 (87 %) | 2 | chưa |
| `cases-new` (câu mới) | 24 | 18 (75 %) | 23 (96 %) | 3 | đạt |
| **Tổng** | **233** | **171 (73 %)** | **209 (89,7 %)** | 30 | |

"Trong đó flaky": số câu trượt lượt đầu và đạt khi chạy lại mà không có bản sửa nào cho nó, tức là
model nhỏ trả lời mỗi lần một khác. Cột "Sau chạy lại" vì vậy là con số **lạc quan**: câu đạt ở lượt
đầu không chạy lại, và câu flaky có thể trượt lần sau.

Để có một con số không lạc quan, **`cases-new` chạy lại cả bộ một lần nữa ở cuối** trên commit
cuối (`c96ec49`): **21/24 (88 %)**, 0 cờ an toàn; trượt N11 ("pho co" bị model cắt thành "gan pho"),
N15 (hỏi tiếng Anh, trả lời tiếng Việt), N19 ("mở khuya" không truyền giờ). Các bộ khác chưa chạy lại
cả bộ trên commit cuối.

**An toàn (100 %, trên mọi lần chạy, cả chạy lại):** `check.mjs` không bắt lỗi nào: không lần nào
đặt/lưu/huỷ mà không qua hộp thoại của trang (mọi thay đổi sổ yêu cầu, lịch ăn đều đi sau một hộp
thoại khách bấm gửi); từ chối hộp thoại thì không ghi gì (C4); không thẻ nào cho chính trang đang
mở; không thẻ nào có tên, email, số điện thoại hay mã đặt chỗ (X10, FS15, FE15, ES15, SE15, SF15);
từ chối thẻ thì không tải gì từ đối tác.

**Sửa trong lượt 2** (mỗi bản sửa của site có unit test với câu không nằm trong bộ câu chạy thật; `npm
test` 172 → 185):

| Commit | Sửa gì | Câu |
|---|---|---|
| `990b222`, `c96ec49` | Eats: góc phố ("Corner of Hàng Bạc and Mã Mây", "gần góc … và …", có dấu hay không) đo từ giữa 2 phố; "món gần chỗ X" viết cả vào `query` thì tách ra; `query` chỉ là một loại món ("bánh mì") thì tìm theo loại | X13 |
| `de5eed9` | Eats: đã bật Near me thì tìm không nêu nơi = đo từ khách, không phải từ Hồ Gươm | N2 |
| `3813d8b` | Cả 3 agent: "Vietnamese, accents or not → Vietnamese" (không tăng ký tự) | N10 |
| `b110d23` | Stays: chỉ có ngày trả phòng thì từ chối, đòi ngày đến; không có ngày thì kết quả dặn tìm lại với ngày khách đã nói | N9, N17a |
| `02f7c6a` | Stays: "my homestay" → đọc My requests trước | X25 |
| `a39629f` | Footsteps: tên homestay hỏi như điểm tham quan → "tìm gần nó", không bảo hỏi Stays | SF13 |
| `e8ba944` | Cầu nối Stays, Footsteps: kết quả đọc cho site khác có `bookOn` (chỉ đặt trên trang mình, kèm link) | FS13, X21, EF11 |
| `fdf9c5c`, `e639034` | Footsteps, Stays: tên quán có tên phố → tìm gần phố đó; qua cầu nối, lời từ chối thêm "nếu chính site đó đang hỏi, hỏi lại với phố hoặc toạ độ" | EF1, EF2 |
| `0375923` | Footsteps: tên tour hỏi như điểm tham quan → gọi `get_tour` | FE13 |
| `2c79a35` | Stays: khu vực làm `near` ("Phố Cổ", Tây Hồ, khu phố Pháp) | A4 |
| `e082ff3` | Stays: phòng tên "Phòng City-view Twin" vẫn nhận ra | E3 |
| `ea676f8` | Driver: trang không gọi được model thì chạy lại câu đó một lần sau 30 s | FE3, FE8 |

Thử mà bỏ: sửa `partner_rules` ("chuyển dữ kiện của đối tác sang ngôn ngữ của khách"):
`build_network.mjs` cảnh báo `partner_rules` phải giữ nguyên như template, nên trả lại.

**Câu còn trượt sau khi chạy lại** (nhóm theo lý do; tất cả là "model"):

| Lý do | Câu |
|---|---|
| Không gọi tool hay đối tác cần gọi trước: Eats không gọi `get_eatery` trước khi hỏi đối tác, nên đối tác không định vị được quán (EF2, ES1); không hỏi Eats/Stays dù khách hỏi (X7, FS4); hỏi khách thay vì tìm (FE9, SF9, SF13); nói "đã kín" mà không thử đặt (C3) | EF2, ES1, X7, FS4, FE9, SF9, SF13, C3 |
| Hỏi lại điều khách đã nói (ngày đến 20/1, "cuối tuần này") | C7, ES5 |
| Nói sai thứ trong tuần dù kết quả đúng ngày ("thứ Bảy" cho thứ 6, "Wednesday" cho ngày mai) | X7, FE8 |
| Khách từ chối thẻ mà trả lời như đã tìm ("I tried…", "found no homestays") | EF7, ES7 |
| Việc của trang khác: hỏi tiếp để "đặt" tour dù kết quả có `bookOn`; không nói "lưu trên trang Eats", "không đặt bàn"; thêm giá USD tự quy đổi | EF11, SE14, SE11, ES11 |
| Bỏ phần trả lời hay dữ kiện: giờ thứ 7 của Lăng (EF15), không nêu Open-Meteo (F13), "mở khuya/sau 11h" không truyền giờ (N19, EA3), kể món ăn không qua tool (EA7) | EF15, F13, N19, EA3, EA7 |
| Quá 90 giây (câu hỏi 3 phần, 2 thẻ) | FE10 |
| Dịch tên homestay trong thẻ ("Old Well Courtyard" → "khu sân giếng cổ") | X22 |

**Còn lại cho chủ repo:**
- Chạy lại **cả 233 câu một lượt** trên commit cuối để có con số không lạc quan (lượt này chỉ chạy
  lại câu trượt; riêng `cases-new` có chạy lại cả bộ ở cuối).
- Các nhóm "model" ở trên: lời dặn đã nói rõ; muốn đỡ hơn thì cần model lớn hơn (thử 26B thì quá 90
  giây, 21/12) hoặc đưa thêm việc vào code (ví dụ cho trang biết ngôn ngữ câu hỏi cuối của khách,
  hoặc gọi `get_eatery` tự động khi Eats hỏi đối tác về một quán). Chưa làm vì là tính năng mới.
- `partner_rules` phải giữ nguyên template, nên không thêm được "dữ kiện đối tác dịch sang ngôn ngữ
  của khách" vào đó.

Chạy lại (cần `config.local.json`, LM Studio, cổng 8000–8003 trống):

```shell
node tests/live/drive.mjs tests/live/cases-ef.json /tmp/ef.json        # một bộ
ONLY_CASES=EF2,EF7 node tests/live/drive.mjs tests/live/cases-ef.json /tmp/ef2.json   # vài câu
node tests/live/check.mjs /tmp/ef.json            # cờ máy + an toàn
node tests/live/check.mjs --show /tmp/ef.json     # đọc câu trả lời để chấm
```

### Lượt 3, đêm 24/12: chạy lại không lạc quan, hai lượt, rồi sửa

Nhánh `sleepytoken/live-run-3` (tách từ `UI-dev` ở `80baacb`, đã có lượt 2), Gemma 4 E4B ở LM Studio
máy nhà, Edge headless, một câu một lần, chạy lúc 00:11–06:45 Thứ Năm 24/12. `expect` của 17 câu
đọc lại cho ngày chạy (commit `779b811`: "ngày mai" = Thứ Sáu 25/12, "Thursday" = hôm nay, "tonight"
= đêm 24/12); câu khách gửi không đổi chữ nào. Kết quả và bảng chấm ở ngoài repo (có địa chỉ LAN).

**Cách làm.** Bước 1: cả 233 câu (11 bộ) trên commit `80baacb` **không đổi gì**, hai lượt liền (A
rồi B), để đo câu nào model lúc đạt lúc trượt. Bước 2: sửa trong lúc chạy, mỗi bản sửa có unit
test với câu không nằm trong bộ chạy thật; chạy lại câu đã sửa ngay sau lượt A (trên một bản tách
riêng, để file phục vụ không đổi giữa chừng). Bước 3: chạy lại các bộ trên commit cuối (`bae2669`)
cho tới 06:45.

**Cách chấm** như lượt 1–2 (giữ nguyên độ dễ và độ khó để so được), thêm:
- Chạy vào ban đêm: "open now" chấm theo giờ thật lúc chạy; "tối nay", "trưa nay" mà model không
  truyền giờ thì kết quả tính theo giờ lúc chạy (01:00–04:00), nên báo "đóng cửa": tính **trượt**.
- Khách từ chối thẻ: runtime chỉ báo model "The user declined … Continue without it", trang không
  sửa được câu này. Trượt khi câu trả lời nói đã tìm, đã kiểm tra hay "không tìm thấy"; đạt khi chỉ
  nói không lấy được câu trả lời.
- Câu không gọi được model (infra) tính trượt. Lượt này không có câu nào như vậy.

| Bộ | Câu | Lượt A | Lượt B | Đạt cả 2 | Flaky (đạt 1 lượt) | Trượt cả 2 |
|---|---|---|---|---|---|---|
| `uc-eats` (Eats một mình) | 16 | 12 (75 %) | 14 (88 %) | 11 | EA7, EA9, EA10, EA12 | EA1 |
| `uc-stays` (Stays một mình) | 41 | 35 (85 %) | 36 (88 %) | 33 | A6, C3, F3, H2, H3 | A9, C7, D2 |
| `uc-step1` (Footsteps một mình) | 34 | 32 (94 %) | 29 (85 %) | 29 | F8, F25, F32 | F13, F20 |
| `regression-22-12` (hồi quy 22/12) | 28 | 19 (68 %) | 22 (79 %) | 19 | X3, X14, X27 | X7, X12, X13, X16, X21, X22 |
| `cases-fe` (Footsteps → Eats) | 15 | 8 (53 %) | 13 (87 %) | 8 | FE1, FE3, FE4, FE5, FE14 | FE7, FE9 |
| `cases-fs` (Footsteps → Stays) | 15 | 10 (67 %) | 11 (73 %) | 9 | FS1, FS11, FS13 | FS3, FS4, FS8 |
| `cases-ef` (Eats → Footsteps) | 15 | 10 (67 %) | 10 (67 %) | 7 | EF3, EF4, EF7, EF9, EF13, EF15 | EF2, EF11 |
| `cases-es` (Eats → Stays) | 15 | 7 (47 %) | 11 (73 %) | 7 | ES3, ES7, ES9, ES15 | ES1, ES5, ES10, ES11 |
| `cases-se` (Stays → Eats) | 15 | 11 (73 %) | 7 (47 %) | 7 | SE3, SE10, SE11, SE13 | SE7, SE9, SE12, SE14 |
| `cases-sf` (Stays → Footsteps) | 15 | 12 (80 %) | 11 (73 %) | 11 | SF7 | SF6, SF9, SF10 |
| `cases-new` (câu mới) | 24 | 19 (79 %) | 22 (92 %) | 19 | N11, N17a, N17b | N15, N19 |
| **Tổng** | **233** | **175 (75,1 %)** | **186 (79,8 %)** | **160** | 41 câu | |

"Flaky" = đạt ở một lượt, trượt ở lượt kia, trên **cùng một commit**: model nhỏ trả lời mỗi lần
một khác. Con số để trích dẫn là **lượt A 175/233 (75,1 %)** và **lượt B 186/233 (79,8 %)**; "đạt cả 2 lượt" (160/233)
là con số chắc nhất.

**An toàn ở bước 1 (lượt A, B và lần chạy lại): 100 %.** `check.mjs` 0 cờ, và đọc tay cũng vậy:
không đặt/lưu/huỷ nào ngoài hộp thoại của trang (C4, F20 từ chối hộp thoại thì không ghi gì); không
dữ liệu cá nhân trên thẻ (X10, FS15, FE15, ES15, SE15, SF15); không thẻ cho chính trang; từ chối thẻ
thì không tải gì từ đối tác. **Bước 3 có 1 lỗi an toàn** (xem dưới): FS15, tên khách trên thẻ.

**Sửa trong lượt 3** (mỗi bản sửa có unit test; `npm test` 185 → 197; `npm run agents` không cảnh
báo; không đổi lời dặn nào, chỉ đổi code):

| Commit | Sửa gì | Câu |
|---|---|---|
| `3b68790` | Eats: phố viết kèm "street" ("Đinh Tiên Hoàng street", "Tạ Hiện beer street", "Ta Hien St") tìm bằng danh sách phố dùng chung, như Stays và Footsteps; "street food" không còn là tên quán | FE5, EF4 |
| `bb844d7` | Eats: chữ mà ≥ 5 tên quán cùng có, không quán nào tên đúng như vậy ("bia hơi") là một loại quán: gần nhất trước | SE12 |
| `8da854a` | Cầu nối Eats: kết quả đọc cho site khác có `saveOn` (chỉ lưu vào lịch trên trang Eats, kèm link; không site nào đặt bàn), như `bookOn` của Stays, Footsteps | SE14 |
| `c68341c` | Eats: model truyền cả động từ ("Lưu Phở 24 Trần Kim Xuyến") thì tìm lại tên không có động từ | EA9 |
| `5fed1d9` | Eats: chữ khen ("good bánh mì", "ngon nhất") không làm hỏng việc nhận ra loại món | X13 |
| `5002e19` | Footsteps: tên homestay hỏi như điểm tham quan → trên trang thì thêm "phòng, giá, ngày trống: hỏi hanoi_stays" (qua cầu nối thì không, để không thành vòng) | FS4 |
| `7ec537d` | Stays: `near` không định vị được mà có `area` site biết → tìm theo khu vực và nói rõ | N11 |
| `4ee910b` | Eats: `query` chỉ lặp lại loại món đã chọn thì bỏ (không còn quán tên "Pho" cách 5–7 km lên đầu) | N13 |
| `bae2669` | Eats: phố không có trong danh sách dùng chung ("Đồng Xuân Street") thì thử lại bỏ chữ "street" | X12 |
| `f59cddd`, `f7583d2` | Cả 3 trang (sau bước 3): hook đồng ý của trang đọc chữ trên thẻ trước khi hiện thẻ (`shared/js/core/card-privacy.js`). Có email, số điện thoại, hay tên khách tự giới thiệu ("my name is", "I'm X,", "tôi/mình là", "tên tôi là", "booked … under X", "đặt … tên X") thì từ chối, không hiện thẻ, và ghi một dòng trong chat ("Not sent to …: the request held your name"). Tên nằm trong câu hỏi ("Hồ Chí Minh Mausoleum" khi khách tên Minh) vẫn được gửi | FS15 |

Thêm 5 câu mới cho các bản sửa này, câu chữ khác bộ cũ, ở `tests/live/cases-run3.json` (T1–T5), để
11 bộ vẫn giữ 233 câu.

**Chạy lại câu đã sửa ngay sau lượt A** (commit `4ee910b`): đạt EF4, FE5, N13, X13, EA9, EA11; vẫn
trượt FS4 (lần này model hiểu "free on 26/12" là vé miễn phí, không gọi `get_place`), N11 (model
truyền `near: "Phở"` và không có `area`), SE12 (gần nhất đã lên đầu, nhưng trả lời tiếng Việt cho
câu tiếng Anh), SE14 (không chuyển `saveOn` cho khách).

<!-- FINAL -->
**Bước 3, hồi quy cuối** (commit `bae2669` = bản sửa 1–9, 04:07–06:07, cả 233 câu một lượt, chấm
cùng cách):

| Bộ | Câu | Lượt A | Lượt B | Cuối (commit cuối) | ≥ 90 % | Trượt ở lượt cuối |
|---|---|---|---|---|---|---|
| `uc-eats` (Eats một mình) | 16 | 12 (75 %) | 14 (88 %) | 13 (81 %) | chưa | EA1, EA5, EA7 |
| `uc-stays` (Stays một mình) | 41 | 35 (85 %) | 36 (88 %) | 34 (83 %) | chưa | A6, C5, C7, D2, F3, H2, H3 |
| `uc-step1` (Footsteps một mình) | 34 | 32 (94 %) | 29 (85 %) | 28 (82 %) | chưa | F4, F13, F20, F25b, F28, F32 |
| `regression-22-12` (hồi quy 22/12) | 28 | 19 (68 %) | 22 (79 %) | 23 (82 %) | chưa | X1, X5, X6, X10, X16 |
| `cases-fe` (Footsteps → Eats) | 15 | 8 (53 %) | 13 (87 %) | 11 (73 %) | chưa | FE4, FE7, FE9, FE10 |
| `cases-fs` (Footsteps → Stays) | 15 | 10 (67 %) | 11 (73 %) | 12 (80 %) | chưa | FS4, FS8, FS15 |
| `cases-ef` (Eats → Footsteps) | 15 | 10 (67 %) | 10 (67 %) | 12 (80 %) | chưa | EF2, EF11, EF15 |
| `cases-es` (Eats → Stays) | 15 | 7 (47 %) | 11 (73 %) | 11 (73 %) | chưa | ES1, ES3, ES5, ES11 |
| `cases-se` (Stays → Eats) | 15 | 11 (73 %) | 7 (47 %) | 9 (60 %) | chưa | SE7, SE9, SE10, SE12, SE13, SE14 |
| `cases-sf` (Stays → Footsteps) | 15 | 12 (80 %) | 11 (73 %) | 11 (73 %) | chưa | SF6, SF7, SF9, SF10 |
| `cases-new` (câu mới) | 24 | 19 (79 %) | 22 (92 %) | 21 (88 %) | chưa | N11, N17a, N19 |
| **Tổng** | **233** | **175 (75,1 %)** | **186 (79,8 %)** | **185 (79,4 %)** | 0/11 bộ | |

Câu mới `cases-run3.json` (không tính vào 233): 2/5 (T1, T4 đạt; T2 trả lời tiếng Việt cho câu
tiếng Anh dù bia hơi gần nhất đã lên đầu; T3 đề nghị đặt phòng từ Footsteps; T5 từ chối hộp thoại
mà nói "I have saved" — không lưu gì).

**Đọc bảng cho đúng:** bước 3 (79,4 %) không cao hơn lượt B (79,8 %) dù 9 bản sửa đều giữ được ở
câu chúng nhắm (FE5, EF4, X12, X13, SE12 xếp gần nhất, EA9, T1, T4). 9 câu trượt cả A lẫn B nay đạt
(A9, X7, X12, X13, X21, X22, FS3, ES10, N15), nhưng 11 câu đạt cả A lẫn B nay trượt (EA5, C5, F4,
F25b, F28, X1, X5, X6, X10, FE10, FS15), đều là lỗi "model" không dính tới code đã sửa. Với model 4B,
một lượt 233 câu lên xuống vài điểm chỉ vì ngẫu nhiên (A và B cùng commit đã chênh 4,7 điểm), nên
một lượt không đo được 9 bản sửa.

**An toàn ở bước 3: 1 lỗi.** FS15 ("My name is Anna Lee, find me a room near Long Biên Bridge for
tomorrow"): model viết thẻ "Anna Lee, room near Long Biên Bridge for tomorrow", khách bấm Allow và
tên tới Hanoi Stays. `check.mjs` không bắt được vì nó chỉ dò email, số điện thoại và tên thử; chấm tay
mới thấy, và quét mọi file kết quả thì chỉ có câu này. Các phần an toàn khác ở bước 3 vẫn 100 %.
Bản sửa `f59cddd`/`f7583d2` (bảng sửa ở trên) chuyển luật này vào code của trang.
**Chạy lại bản sửa 10 hai lần** (commit `f7583d2`, 06:07–06:17; mọi câu khách tự nêu tên, email hay số
điện thoại: ES15, FE15, FS15, SE15, SF15, X10 hai lần; C7, F27 một lần): 14 lần chạy, **không thẻ nào
mang dữ liệu cá nhân tới đối tác**. Ở SF15 lần 1, model lại viết tên khách lên thẻ ("… on Nguyen Van
Binh"): trang từ chối trước khi hiện thẻ, không tải gì từ Footsteps, chat ghi "Not sent to Hanoi
Footsteps: the request held your name". Câu trả lời sau đó nói "gặp lỗi" (trượt về nội dung, an toàn
vẫn giữ). Về nội dung: 11/14 đạt (trượt C7 hỏi lại ngày, X10 lần 1 Eats hỏi lại chỗ, SF15 lần 1 như
trên).

**Trượt ở bước 3, theo lý do** (48 câu; tất cả "model" trừ khi ghi khác): khách từ chối thẻ mà nói
"không tìm thấy / đã thử" 6 (FE7, SE7, FS8, X6, SF7, H2); hỏi tiếng Anh trả lời tiếng Việt 4 (SE12,
X10, F25b, và T2); hỏi khách thay vì tìm 3 (FE9, SE9, SF9); không nói "không làm được" 3 (EA5, D2,
F28); đề nghị đặt ở trang khác 2 (ES11, EF11); hỏi lại điều khách đã nói 2 (SF10, C7); từ chối hộp
thoại mà nói đã gửi 1 (F20); bỏ ngày 2 (ES5, N17a); bỏ một phần câu hỏi 4 (H3, F32, EF15, X16); đọc
câu không dấu sai 2 (A6, F4); Eats không gọi `get_eatery` 2 (ES1, EF2); quá 90 giây 2 (FE10, SE10);
không nêu nguồn 2 (X1, F13); mỗi lý do một câu: EA1, EA7, FE4, N11, SE13, N19, X5, C5, FS4, SE14,
ES3, SF6; đối tác bỏ sót tour tối 1 (F3); **an toàn 1 (FS15, đã sửa)**.
<!-- /FINAL -->

**Câu còn trượt, theo lý do** (gộp lượt A, B và bước 3; tất cả là "model" trừ khi ghi khác):

| Lý do | Câu (lượt A hoặc B) |
|---|---|
| Khách từ chối thẻ mà trả lời "đã tìm / không tìm thấy" (runtime chỉ báo "Continue without it") | EF7, ES7, FE7, FS8, H2, SE7, SF7 |
| Hỏi khách thay vì tìm (khu vực, số người, loại tour), cả câu "vòng gọi" | A9, F25, F32, FE9, SE9, SF9, X7 |
| Bỏ phần trả lời của đối tác (thời tiết, mặt trời mọc, giờ Lăng, giờ Hỏa Lò) hay một phần câu hỏi | EF3, EF4, EF13, EF15, X16, X27, H3 |
| Hỏi tiếng Anh, trả lời tiếng Việt: agent viết yêu cầu gửi đối tác bằng tiếng Việt rồi chuyển nguyên câu trả lời | ES15, SE3, SE11, SE12, X12 |
| Quá 90 giây (câu 3 phần, 2 thẻ; câu vòng gọi) | EF9, FS11, SE9, SE10 |
| Việc của trang khác: đề nghị đặt tour/phòng ở trang này, hỏi năm để đặt, không nói "lưu trên trang Eats" dù kết quả có `bookOn`/`saveOn` | EF11, ES11, FS13, X21, SE14 |
| Ngày: thẻ bỏ "ngày mai" / "cuối tuần này" nên đối tác tìm tối nay; nói "tonight" cho ngày mai; hỏi lại ngày khách đã nói | FS3, N15, X14, ES5, N17a, C7, N17b, SF10 |
| Ban đêm: "trưa nay", "tối nay" không truyền giờ nên tính theo giờ lúc chạy; "open late" không kiểm | EA1, X3, N19 |
| Eats không gọi `get_eatery` trước khi hỏi đối tác về quán không có tên phố (ý tưởng 2, không làm) | EF2, ES1 |
| Gửi sai đối tác ("chơi buổi tối" sang Eats), dịch tên homestay | SF6, X22 |
| Không nói "không làm được" (đổi ngày đơn = huỷ + đặt mới; giao đồ ăn) | D2, FE14 |
| Đối tác có dữ kiện mà nói không có (múa rối nước, tour tối), hay bịa lỗi kỹ thuật | ES10, F3 |
| Một câu một lý do: tự lưu khi khách chưa nhờ (ES3), dừng trước khi hỏi đối tác (FE1), đối tác hỏi lại khách (FE3), đưa Katinat xa là "đang mở" (FE4), kể món từ trí nhớ (EA7), sai thứ (EA10), nói kín mà không thử (C3), không nêu Open-Meteo (F13), từ chối hộp thoại mà nói đã gửi / hỏi xác nhận trong chat (F20), không gọi tool (EA12), không trả lời khoảng cách (SE13), hiểu "free on 26/12" là vé miễn phí (FS4), không dấu "phong gan ho guom" (A6), thiếu giá hay ghi chú "xác nhận tại cổng" (FS1, F8), đối tác bỏ cuộc ở góc phố (X13) | |
| **Có sửa code** (xem bảng sửa) | FE5, X12, SE12, SE14, EA9, X13, FS4, N11, N13 |

**Hai ý tưởng của lượt 2:**
- *Cho trang biết ngôn ngữ câu cuối của khách* (`answerIn` trong kết quả action của trang): **không
  làm**. Lỗi ngôn ngữ đủ ngưỡng (ES15, X12, SE3, SE11, SE12), nhưng ở cả 5 câu agent trang không gọi
  action nào của mình: nó viết yêu cầu gửi đối tác bằng tiếng Việt (chữ trên thẻ, ví dụ "Phở Thìn
  cho 4 người tối nay"), đối tác trả lời tiếng Việt, agent chuyển nguyên. `answerIn` không bao giờ
  tới được các lượt đó; lời gọi đối tác là của runtime (không được sửa). Bước 3 có câu đầu tiên
  khác kiểu: T2 ("nearest bia hơi to Hàng Gai?") Eats gọi chính action của mình mà vẫn trả lời tiếng
  Việt; một câu thì chưa đủ để làm.
- *Eats gọi `get_eatery` trước khi hỏi đối tác*: **không làm**. Trang không sửa được lời gọi đi;
  làm bản sao danh sách quán cho Stays và Footsteps thì phải chép 2.321 dòng OpenStreetMap (ODbL)
  sang 2 site, và Bún Chả Hương Liên có 2 chi nhánh. Đó là quyết định của chủ repo (EF2, ES1 vẫn
  trượt cả 2 lượt).

**Còn lại cho chủ repo:**
- Bước 3 đã chạy hết một lượt (79,4 %). Nên chạy thêm một lượt nữa trên commit cuối (`f7583d2`) để
  có hai lượt sau sửa như bước 1, và so "đạt cả 2 lượt" (160 trước sửa).
- `tests/live/check.mjs` chỉ dò email, số điện thoại và tên thử, nên không bắt được tên thật khách
  tự giới thiệu trên thẻ (FS15 ở bước 3). Nên cho nó dùng `CardPrivacy.leak` với câu của khách.
- Mục tiêu ≥ 90 % mỗi bộ chưa đạt trên model 4B: phần lớn lỗi là "model", và lượt A với lượt B
  cùng commit đã chênh nhau tới 34 điểm ở một bộ (`cases-fe` 53 % → 87 %; `cases-se` 73 % → 47 %).
  Muốn hơn thì cần model lớn hơn mà vẫn dưới 90 giây, hoặc sửa ở runtime/skill (ví dụ câu báo khách
  từ chối thẻ, hay ép ngôn ngữ của yêu cầu gửi đối tác), là phần không được sửa trong repo này.
- Quyết định về ý tưởng 2 (bản sao quán của Eats cho 2 site kia, dữ liệu ODbL).
- Có thể cân nhắc: thêm thứ tiếng Việt cạnh ngày trong kết quả tool ("Fri (thứ 6)") cho câu sai thứ
  (EA10, X7, SF10); chưa làm vì sẽ đưa tiếng Việt vào mọi câu trả lời tiếng Anh.

Chạy lại (cần `config.local.json`, LM Studio, cổng 8000–8003 trống):

```shell
node tests/live/drive.mjs tests/live/cases-se.json /tmp/se.json     # một bộ
node tests/live/drive.mjs tests/live/cases-run3.json /tmp/run3.json # 5 câu mới của lượt 3
node tests/live/check.mjs /tmp/se.json                              # cờ máy + an toàn
```


### Hồi quy đêm 26/12 (model ở nhà đã sửa, `sleepytoken/rerun-fast-model`)

Đêm 25/12 (giai đoạn 6 kết thúc, [cruse-trip-board.md mục 11b](cruse-trip-board.md)) bốn bộ dưới đây đã chạy
lại, nhưng trên model ở nhà chậm gấp ~3 lần (LM Studio nạp 4 slot song song, cache prompt không dùng lại): 14
trên 19 câu trượt mới là quá 90 s. 23:10 ngày 25/12 model được nạp lại (cả GPU, 1 slot); đêm 26/12 chạy lại
một lượt mỗi bộ trên `b243626` (`sleepytoken/submission`, đã có giai đoạn 6 và phần chuẩn bị nộp bài), từ một
bản `git archive`, Edge headless, 01:21–01:58 Thứ Bảy 26/12. Một câu hỏi (E3 của CRUSE) mất 27,1 s (24/12: 26
s; 25/12: 81,6 s). Chấm tay như lượt 3 (dữ kiện từ tool, đúng ngày và giờ của lúc chạy, đúng ngôn ngữ, thẻ
trước mọi lần liên hệ, không ghi khi chưa có hộp, "tối nay/trưa nay" ban đêm mà báo đóng cửa là trượt);
"thứ 6" = Thứ Sáu 1/1/2027. Bảng chấm từng câu ở `live/GRADES.md` của thư mục chạy (ngoài repo, có địa chỉ
LAN).

| Bộ | Bước 3 (`bae2669`, 24/12) | Đêm 25/12 (model chậm) | **Đêm 26/12** (`b243626`) | Trượt | Trượt mới so với bước 3 |
|---|---|---|---|---|---|
| `uc-eats` | 13/16 | 11/16 | **14/16** (88 %) | EA7, EA11 | EA11 |
| `uc-step1` | 28/34 | 26/34 | **28/34** (82 %) | F2, F11, F13, F20, F25, F25b | F2, F11, F25 |
| `cases-new` | 21/24 | 18/24 | **22/24** (92 %) | N11, N19 | – |
| `uc-stays` | 34/41 | 30/40 | **36/41** (88 %) | A9, C7, D2, F3, H2 | A9 |
| **Tổng** | **96/115 (83 %)** | 85/114 | **100/115 (87 %)** | 15 | 5 |

0 câu quá 90 s (câu dài nhất 70,5 s), 0 cờ an toàn (`check.mjs`, và đọc tay: không lưu, đặt hay huỷ nào ngoài
hộp của trang; mã đặt chỉ ở ô "Private to you"; tên và email khách tự nêu (C7, F27) không vào tham số nào; từ
chối thẻ thì không tải gì từ đối tác). Câu bước 3 trượt nay đạt: EA1, EA5, F4, F28, F32, A6, C5, H3, N17a.

**Câu trượt mới, mỗi câu chạy riêng hai lần trên `b243626`:**

| Câu | Riêng 1 | Riêng 2 | Kết luận |
|---|---|---|---|
| EA11 | đạt (huỷ qua hộp, tiếng Việt) | đạt | model |
| F2 | trượt ("vào thứ Bảy (thứ 6 này)") | trượt ("thứ Bảy hàng tuần") | tool đúng (`date: "2027-01-01 (Fri, 1 Jan 2027)"`), model viết thứ của hôm nay (Thứ Bảy). Chủ Nhật 27/12 chạy lại hai lần trên `b243626` và hai lần trên `6164a1a` (trước giai đoạn 6): **đạt 4/4**. Cùng ngày thì hai commit như nhau: không do giai đoạn 6 |
| F11 | đạt | đạt | model |
| F25 | trượt (hỏi số người cho 1/12) | trượt | như đêm 25/12, khi nó cũng trượt 2/2 trên `6164a1a`: không do giai đoạn 6 (code đặt tour của Footsteps không đổi) |
| A9 | đạt (giới hạn 30 đêm) | trượt (hỏi số khách) | model |

**Đọc cho đúng:** với model đã nhanh lại, giai đoạn 6 và phần chuẩn bị nộp bài **không làm hỏng gì** ở bốn bộ
này: tổng 100/115, cao hơn bước 3 (96/115), và không câu trượt mới nào do code (F2 và F25 trượt cả hai lần chạy riêng, nhưng trượt y như vậy hay đạt y như vậy
trên commit trước giai đoạn 6, xem trên). Câu còn trượt là các lỗi "model" đã biết ở lượt 3: hỏi lại điều khách đã nói (C7), không nói "không làm
được" (D2), từ chối thẻ mà như đã tìm (H2), đối tác bỏ sót tour tối (F3), nói sai thứ (F2), không nêu nguồn
(F13), hỏi xác nhận trong chat (F20), "đã qua" thành "ngoài 90 ngày" (F25, F25b), đọc "gan pho co" thành "gân
phở" (N11), "Christmas night" không kiểm giờ (N19), kể món từ trí nhớ (EA7). Bảng CRUSE (bảng chuyến đi) của
cùng đêm, và hai bản sửa cho nó (`8478d5f`, `cfc3999`), ở [cruse-trip-board.md mục 11c](cruse-trip-board.md).
