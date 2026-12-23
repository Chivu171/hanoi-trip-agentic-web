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
| Footsteps → Stays (FS) | 15 | 8 | 5 lỗi đã sửa trong code (`c3a0879`, `2132f0e`), chưa chạy lại |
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
| FE5 | Eats không biết "water puppet show" | đã sửa (`601186d`, tên gọi khác) |
| FE12 | Eats không định vị được "tượng Lý Thái Tổ" (điểm hẹn tour) | đã sửa (`601186d`, gửi kèm toạ độ) |
| FE13, FE14 | quá 90 giây (FE14 vì model còn bận với FE13) | máy chạy model chậm; driver đã có nghỉ giữa câu |
| FS3 | phòng đúng nhưng nói nhận phòng 23/12 thay vì 24/12 | đã sửa (`c3a0879`, ngày) |
| FS4 | tên homestay bị hiểu là điểm tham quan | đã sửa (`c3a0879`) |
| FS7 | "Christmas night" không hiểu là ngày | đã sửa (`c3a0879`, ngày lễ) |
| FS8 | từ chối thẻ nhưng nói "đã gửi… lỗi" | model (`partner_rules` đã dặn) |
| FS12 | Sofitel: đề nghị tìm khách sạn qua đối tác | đã sửa (`2132f0e`, "not hotels") |
| FS13 | chuyển việc đặt phòng sang Stays thay vì "đặt trên trang Stays" | đã sửa (`c3a0879`) |
| FS14 | không nói homestay gần nhất | đã sửa (`c3a0879`, `nearest`) |
| EF2, ES1 | Eats không gọi `get_eatery` trước; đối tác không định vị được quán | model |
| EF3, EF15 | hỏi được đối tác nhưng chỉ trả lời phần ăn uống | đã sửa ("Answer every part, partner facts too") |
| EF9, ES9 | vòng gọi chặn đúng, nhưng không tự trả lời phần của mình / thêm thẻ thừa | model |
| EF11 | đề nghị giúp đặt tour | đã sửa (`2132f0e`, "partner's page: give its link") |
| EF13 | quá 90 giây; thẻ thứ hai hỏi Stays về phở | model |
| ES3 | không gửi thẻ, hỏi khách khu vực | model |
| ES11 | đặt phòng qua thẻ rồi báo lỗi | đã sửa (`c3a0879`: Stays bị gọi thì không đặt gì) |
| SE9 | hỏi lại "Friday" thay vì tìm | model |
| SE12 | trả lời tiếng Việt cho câu tiếng Anh; bia hơi gần nhất không đứng đầu | model |
| SE13 | không hỏi Eats về quán khách nêu tên (luật bước 2) | model |
| SE14 | Eats (bị gọi) hỏi lưu Phở Thìn nào thay vì "lưu trên trang Eats" | chưa sửa; không ghi gì |
| SF6 | "chơi buổi tối" gửi sang Eats thay vì Footsteps; quá 90 giây | chưa sửa |

**Việc còn lại cho chủ repo:** chạy lại các câu "đã sửa", chạy SF7–SF15 và 28 câu hồi quy
(`node live/cdp-mesh.mjs live/cases-sf.json live/results-sf-run2.json`, chọn câu bằng `ONLY_CASES=SF7,SF8`; xem đầu file `cdp-mesh.mjs`), rồi tinh chỉnh
các câu "model" hoặc thử model lớn hơn.

### Lượt 2, 23/12 chiều: chạy mọi câu của khách, sửa, chạy lại

Nhánh `sleepytoken/live-run-2` (tách từ `UI-dev` ở `f50238f`), Gemma 4 E4B ở LM Studio máy nhà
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
cuối (`38868da`): **21/24 (88 %)**, 0 cờ an toàn; trượt N11 ("pho co" bị model cắt thành "gan pho"),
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
| `6f46606`, `38868da` | Eats: góc phố ("Corner of Hàng Bạc and Mã Mây", "gần góc … và …", có dấu hay không) đo từ giữa 2 phố; "món gần chỗ X" viết cả vào `query` thì tách ra; `query` chỉ là một loại món ("bánh mì") thì tìm theo loại | X13 |
| `b6d6e43` | Eats: đã bật Near me thì tìm không nêu nơi = đo từ khách, không phải từ Hồ Gươm | N2 |
| `9138ece` | Cả 3 agent: "Vietnamese, accents or not → Vietnamese" (không tăng ký tự) | N10 |
| `c5ed996` | Stays: chỉ có ngày trả phòng thì từ chối, đòi ngày đến; không có ngày thì kết quả dặn tìm lại với ngày khách đã nói | N9, N17a |
| `c41cd6f` | Stays: "my homestay" → đọc My requests trước | X25 |
| `80ecd6c` | Footsteps: tên homestay hỏi như điểm tham quan → "tìm gần nó", không bảo hỏi Stays | SF13 |
| `61683b3` | Cầu nối Stays, Footsteps: kết quả đọc cho site khác có `bookOn` (chỉ đặt trên trang mình, kèm link) | FS13, X21, EF11 |
| `039b35a`, `1910dce` | Footsteps, Stays: tên quán có tên phố → tìm gần phố đó; qua cầu nối, lời từ chối thêm "nếu chính site đó đang hỏi, hỏi lại với phố hoặc toạ độ" | EF1, EF2 |
| `02bf623` | Footsteps: tên tour hỏi như điểm tham quan → gọi `get_tour` | FE13 |
| `4d31b0f` | Stays: khu vực làm `near` ("Phố Cổ", Tây Hồ, khu phố Pháp) | A4 |
| `662a6b7` | Stays: phòng tên "Phòng City-view Twin" vẫn nhận ra | E3 |
| `67cc021` | Driver: trang không gọi được model thì chạy lại câu đó một lần sau 30 s | FE3, FE8 |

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
