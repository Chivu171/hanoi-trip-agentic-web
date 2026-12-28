# Làm gì để thắng: ý tưởng cho Open Agentic Web Challenge (Track 1)

Viết đêm 23–24/12/2026 (agent chạy đêm, chủ repo đang ngủ). Dựa trên nhánh `sleepytoken/live-run-2`
(`cbb2af4`) và repo cuộc thi ở `b33d11b` (18/12, không `git pull`).
**Trạng thái (cập nhật 28/12/2026):** đã làm **ý tưởng 2** (B, hub làm cửa trước, cùng phần lõi của J:
agent danh bạ và Hanoi Events, [agent-directory.md](agent-directory.md); đã gộp vào `UI-dev`, đã deploy),
**ý tưởng 4** (N, gợi ý theo chất lượng không khí, và một phần G, "tối nay ở Hà Nội": lịch trình biết lo,
[living-itinerary.md](living-itinerary.md); đã gộp, đã deploy) và **C** (bảng chuyến đi CRUSE,
[cruse-trip-board.md](cruse-trip-board.md); nhánh `sleepytoken/stage-6`, `stage-6-finish`,
`rerun-fast-model`, đã gộp, đã deploy 28/12). Cũng đã làm: A (chạy conformance, 25–26/12, nhánh
`sleepytoken/submission`) và F (model dự phòng ở proxy, `6164a1a`, trong `UI-dev`, đã deploy). "Ý tưởng 2"
và "4" là số trong tên thư mục việc của chủ repo. Các ý còn lại vẫn là đề xuất. Bản đầu (23–24/12):
"đề xuất, chưa chốt"; không có dòng code nào đổi trong đêm viết.

Cách đọc: mục 0 là bản 5 dòng. Mục 1 là giám khảo thấy gì và điểm yếu. Mục 2 là 14 ý tưởng (bảng
trước, chi tiết sau). Mục 3 là shortlist và lịch từng ngày. Mục 4 là kịch bản video và bản nháp mô tả
Devpost (tiếng Anh, vì bài nộp phải bằng tiếng Anh). Số nào cũng có nguồn ở cuối.

## 0. Tóm tắt

1. **Vòng 1 ở máy: đạt.** Chạy `conformance/check_site.mjs` (bản kịch bản, không gọi model thật) trên
   cả 3 site ở máy đêm 23/12: Stays, Footsteps, Eats đều **PASS**. Nhưng **URL hub thì FAIL**
   (`S1 site.url`: không có `agent-manifest.json`), nên ô "Site URL" trên Devpost phải là URL Stays.
2. **3 rủi ro lớn nhất:** (a) OpenRouter chưa nạp tiền: model `:free` chỉ **50 lượt/ngày**, một câu
   chat tốn nhiều lượt, vài giám khảo là hết; (b) 233 câu chạy thật đo trên **Gemma 4 E4B ở nhà**, không
   phải model giám khảo dùng (Nemotron 3 Ultra qua proxy); (c) hub là trang người ta mở đầu tiên mà
   vẫn ghi "15 places to eat", "table requests", "first draft".
3. **Tiêu chí yếu nhất:** Design, rồi Quality of the Idea. Technological Implementation đang mạnh
   (full mesh 6 chiều, `sly_data`, hộp xác nhận, 185 test, 233 câu chạy thật), và nó quyết định khi hoà điểm.
4. **Shortlist 5 việc, xếp hạng:** ① A+F bảo hiểm vòng 1 + model dự phòng · ② C bảng chuyến đi CRUSE ·
   ③ E đo độ tin cậy trên đúng model deploy · ④ D "biên nhận" sau mỗi lần mượn · ⑤ B+N hub làm cửa
   trước + gợi ý theo chất lượng không khí.
5. **Lịch:** dùng 6 ngày trống 24–29/12 (giai đoạn 4 và 5 xong sớm), giữ nguyên 30/12 chỉnh giao
   diện, 31/12–02/01 CRUSE, 03–05/01 nộp; không đụng 06–11/01 (NAACL).

## 1. Giám khảo thấy gì

### 1.1. Ba "người xem", theo thứ tự

**(1) Script vòng 1 (đạt/trượt).** Ban tổ chức chạy `check_site.mjs --batch` trên file CSV của
Devpost: script lấy **URL http(s) đầu tiên** trong cột "Site URL" mà không phải link code hay video
(`conformance/judging.md`). Với URL đó nó:
- đọc `agent-manifest.json`, `links.json`, file mạng; kiểm tra CORS, mạng ≥ 1 agent, front_man, tool
  có dữ liệu thật, không có key trong file;
- mở trang bằng Chrome headless, gõ vào khung chat 3 lượt ("dùng một tool", "làm nốt đi", "hỏi site
  đối tác"), trả lời model bằng kịch bản, gọi cả action `irreversible` với giá trị bịa;
- gửi **một request model thật** tới router của trang (site tự trả tiền → gửi nguyên tới proxy của mình);
- không bao giờ gọi site đối tác.

Kết quả ở máy đêm 23/12 (chi tiết ở ý tưởng A): 3 site PASS; hub FAIL `S1 site.url`. Phần duy nhất
chưa đo: request model thật, tức là proxy + quota OpenRouter. Đó đúng là chỗ yếu (điểm yếu 4).

**(2) Video ≤ 2 phút.** Giám khảo không phải xem quá 2 phút. Đây là chỗ Design và Idea được chấm
nhiều nhất, vì không ai bấm thử hết 3 site.

**(3) Khoảng 5 phút bấm thử.** Một người mở link trong mô tả, thường là hub. Phút 0–1: đọc hub, bấm
sang một site. Phút 1–3: gõ một câu mẫu, chờ trả lời (Nemotron qua proxy: 5–23 s một câu theo thử
23/12). Phút 3–5: thử mượn chéo (bấm "Allow" trên thẻ), có thể thử đặt phòng để thấy hộp xác nhận.
Nếu câu đầu lỗi hoặc chờ quá lâu, phần còn lại không còn quan trọng.

### 1.2. Bài khác trông thế nào

Danh bạ `docs/agentic_websites.md` của repo cuộc thi (`b33d11b`) có **191 dòng**: **100** dòng ghi
"callable by peers", **68** dòng có "consent card", **1** dòng nói tới CRUSE (SpecDrift Desk). Rất
nhiều bài là công cụ bảo mật và kiểm tra (ký manifest, tường lửa `sly_data`, chấm spec, crash test).
Mảng du lịch: Trip Relay (2 origin, vé máy bay → khách sạn sau thẻ đồng ý), bộ ba TripSteward +
CityGlide + MetroPass của một đội (khách sạn hư cấu "HarborView"), FlightRights, Hitokoto. Danh bạ
bản mới trên GitHub còn thêm TripMesh (có CRUSE) và WayWeave / LocalStay / LocalTours / VisaDesk của
một đội; nhóm này chỉ đọc qua bản tóm tắt, **chưa xác minh**.

**Bài "điển hình":** 1 site (hoặc 2 site ở 2 origin), thẻ xin phép, hộp xác nhận, "callable by
peers", doanh nghiệp hư cấu, một câu chuyện bảo mật. "Ba site du lịch mượn nhau" **không còn là điểm
riêng** của mình.

### 1.3. Vậy cái gì nổi bật

Những thứ ít bài có, và mình đã có sẵn:
1. **Thành phố thật, dữ liệu mở thật:** 2.321 quán (OSM + Wikivoyage, đã soát), 15 điểm tham quan
   (Wikidata/OSM/Wikivoyage), thời tiết + mặt trời + chất lượng không khí (Open-Meteo + CAMS) theo giờ Hà Nội.
2. **Full mesh 6 chiều**, mỗi chiều qua thẻ xin phép, không phải một chiều A → B.
3. **Độ tin cậy có đo:** 233 câu khách thật, an toàn 100 %, số trượt công bố (không bài nào trong
   danh bạ đưa số kiểu này).
4. **Tiếng Việt trước:** "gần t", "tối thứ 6 7h", không dấu, gõ sai tên nơi.
5. **CRUSE:** 1–3 bài trong ~190.

Kết luận: không bán "ba site du lịch". Bán **"một buổi tối thật ở Hà Nội, ba chủ site, một khung
chat, và số đo cho thấy nó chạy"**.

### 1.4. Điểm yếu, nói thẳng (8 điểm)

| # | Sự thật | Vì sao giám khảo để ý | Sửa / cách trình bày |
|---|---|---|---|
| 1 | **Hub cũ và không có agent.** Ghi "dozens of places", "15 places to eat … table requests", "Draft actions", "Agents and actions are a first draft; the network design comes next." Không có manifest → FAIL `site.url` nếu nộp hub | Là trang đầu tiên người ta mở; chữ "first draft" nói ngược với Design ("sản phẩm hoàn chỉnh") | Ý tưởng B. Ô "Site URL" để URL Stays trước; hub chỉ để trong mô tả |
| 2 | **Tỷ lệ chạy thật:** lượt đầu 171/233 (73 %), sau khi chạy lại câu trượt 209/233 (89,7 %). Số 89,7 % là **lạc quan**; Eats → Footsteps và Eats → Stays còn 73 %; chạy lại cả bộ `cases-new` được 88 % | Giám khảo gõ câu của họ, không phải câu của mình | Công bố cả 3 số và loại lỗi; chọn câu demo từ câu đạt 5/5 (ý tưởng E). Chạy lại đủ 233 câu trên commit cuối ngày 29/12 để có một số không lạc quan |
| 3 | **Đo sai model:** 233 câu chạy trên Gemma 4 E4B ở nhà; bản deploy dùng `nvidia/nemotron-3-ultra-550b-a55b:free`, mới thử khoảng 5 câu | Độ tin cậy trên model giám khảo dùng gần như chưa đo | Ý tưởng E: bộ 30 câu chạy trên proxy |
| 4 | **Quota model:** OpenRouter chưa nạp tiền → model `:free` 50 lượt/ngày (≥ $10 credit → 1.000/ngày, 20/phút). Một câu chat = nhiều lượt gọi | Có thể hết lượt trong ngày chấm, cả request thật của vòng 1 | Ý tưởng A (nạp $10 là quyết định của chủ repo, đã có trong [deploy.md](deploy.md) mục 2b) + F (model dự phòng, báo "đang bận" rõ ràng) |
| 5 | **Doanh nghiệp hư cấu:** 12 homestay và 8 tour là mẫu; 7/15 điểm tham quan chưa xác minh đủ | Potential Impact: "vấn đề thật cho người dùng thật" | Trình bày là **"doanh nghiệp mẫu trong một thành phố thật"**: phòng và tour là mẫu để đặt thử an toàn, còn mọi thứ xung quanh (quán, điểm tham quan, thời tiết, không khí) là thật và có nguồn. Gắn nhãn rõ (ý tưởng H) |
| 6 | **Hình dạng giống example:** Stays/Footsteps/Eats khớp bộ ba Marrow Point của ban tổ chức (guesthouse / harbor tours / pizza); ghi chú 08/12 nối 1–1 | Quality of the Idea: "sáng tạo" | Nói thẳng: "chọn đúng hình dạng của spec, để cho thấy nó chạy trên một thành phố thật, cả 6 chiều". Điểm riêng nằm ở dữ liệu và độ tin cậy, không ở hình dạng |
| 7 | **Giới hạn 90 giây** với câu 3 phần cần 2 đối tác (FE10, lượt 2) | Câu demo dài dễ hết giờ | Câu demo tách 2 tin nhắn; CRUSE gom kết quả lại (ý tưởng C) |
| 8 | **Việc dọn nhà:** checklist README cũ ("Deploy to GitHub Pages", ô chưa tick cho việc đã xong); cache wrangler (account ID, email) còn trong lịch sử git | Repo public là bắt buộc; README là thứ giám khảo đọc thứ hai | Giai đoạn 7 (04/01): sửa README, xoá cache khỏi lịch sử **trước** khi public |

Nguy hiểm nhất: **1, 3, 4**, vì chúng rơi vào phút đầu của giám khảo và vào vòng 1.

### 1.5. Tiêu chí nào đang yếu

- **Technological Implementation: mạnh.** Full mesh, `sly_data`, hộp xác nhận, `check_partner` 6/6,
  185 test, 233 câu chạy thật, vòng 1 PASS ở máy. Vẫn đáng đầu tư vì nó quyết định khi hoà điểm.
- **Design: yếu nhất.** Hub cũ, chỉ 1 ngày chỉnh giao diện, khung chat chưa có gì "đáng nhớ" trong video.
- **Potential Impact: trung bình.** Quán, điểm, thời tiết thật kéo lên; phòng và tour hư cấu kéo xuống.
- **Quality of the Idea: yếu thứ hai.** Hình dạng giống example; cần một điều khách du lịch cần mà
  bài khác không chép được.

→ 6 ngày trống chủ yếu dồn cho Design (hub, CRUSE, biên nhận) và một ý tưởng gắn với Hà Nội thật
(không khí mùa đông), cộng phần độ tin cậy cho Tech.

## 2. 14 ý tưởng

Sáu nhóm: **vòng 1 / độ tin cậy** (A, E, F) · **chính agentic web** (D, I, J, K) · **Design & khoảnh
khắc demo** (B, C) · **có ích cho khách ở Hà Nội** (G, L, N) · **trung thực dữ liệu** (H) ·
**câu chuyện** (M). Công sức tính bằng **ngày của chủ repo** (một đêm agent chạy + chủ repo duyệt ≈ 1
ngày), theo tốc độ đã thấy: Eats + khung 2 ngày, Stays 1 ngày, Footsteps 1 đêm, full mesh 1 đêm, chạy
thật lượt 2 một buổi chiều.

| # | Ý tưởng | Tiêu chí chính | Công sức | Kịp 05/01? |
|---|---|---|---|---|
| A | Bảo hiểm vòng 1 | Vòng 1 + Tech | 0,5–1 | ✅ |
| B | Hub làm cửa trước | Design, Idea | 1 | ✅ |
| C | Bảng chuyến đi CRUSE | Design, Tech | 3 (đã có lịch) | ✅ |
| D | Biên nhận sau mỗi lần mượn | Tech, Design | 1 | ✅ |
| E | Độ tin cậy trên đúng model deploy | Tech | 1,5–2 | ✅ |
| F | Model dự phòng ở proxy | Tech (vòng 1) | 0,5–1 | ✅ |
| G | "Tối nay ở Hà Nội" | Impact | 1 | ✅ |
| H | Nhãn nguồn dữ liệu | Impact, Idea | 0,5–1 | ✅ |
| I | Mượn mạng của đội khác | Idea, Tech | 1 + rủi ro ngoài | ⚠️ |
| J | Khám phá qua agent danh bạ | Idea | 2–3 | ❌ |
| K | "Dữ liệu Hà Nội" cho đội khác | Impact | 0,5 | ✅ |
| L | Song ngữ, tiếng Việt trước | Impact | 0,5 | ✅ |
| M | Video "One evening in Hà Nội" | Design, Idea | 1 (giai đoạn 7) | ✅ |
| N | Gợi ý theo chất lượng không khí | Impact, Idea | 0,5–1 | ✅ |

### A. Bảo hiểm vòng 1

- **Là gì:** (1) chạy `check_site.mjs` trên cả 3 site, ở máy (đã làm đêm 23/12) và trên bản deploy (có
  request model thật); (2) đặt URL Stays đầu tiên trong ô "Site URL"; (3) chủ repo quyết nạp $10
  OpenRouter và đặt trần chi tiêu; (4) theo dõi site + proxy sống tới 19/01 08:00 giờ VN; (5) nếu
  script không tìm thấy khung chat thì thêm `data-agent-check` (hiện **không cần**: script tìm thấy).
- **Tiêu chí:** cổng vòng 1 (trượt là hết) + Tech. Không ghi điểm, nhưng không có nó thì không gì khác được tính.
- **Giám khảo thấy gì:** không thấy gì, và đó là mục tiêu: không có chữ "FAIL" nào.
- **Công sức:** 0,5–1 ngày.
- **Rủi ro:** thấp. Request thật trên bản deploy tốn 1–4 lượt quota; chạy khi đã nạp tiền, hoặc chạy một lần với 50 lượt/ngày.
- **Cần gì:** Chrome hoặc Chromium (máy Mac chỉ có Edge, script nhận `--chrome <đường dẫn Edge>`), Node ≥ 22. Không tài khoản mới.
- **Kịp 05/01?** ✅ Làm 24/12, chạy lại 29/12 và 04/01.

**Kết quả đã đo (đêm 23/12, ở máy, `--local-site --scripted-only`, `LOCAL_LLM=off`, Edge
159, không `config.local.json`):**

| URL | Kết quả | Ghi chú |
|---|---|---|
| Stays `http://localhost:8001/` | **PASS** (25 PASS) | WARN `site.https` (http ở máy, bình thường); INFO `page.model` (bỏ request thật) |
| Footsteps `http://127.0.0.1:8002/` | **PASS** (25 PASS) | như trên |
| Eats `http://[::1]:8003/` | **PASS** (25 PASS) | như trên |
| Hub `http://localhost:8000/` (`--files-only`) | **FAIL `S1 site.url`** | không có `agent-manifest.json` |

Hai điều rút ra: (1) **`P5 page.partner` PASS** ở cả 3 site: trang hỏi trước khi gọi đối tác, script
bấm "Decline", trang không gửi gì. (2) **`P4 page.asks` chỉ là INFO**: script gọi action `irreversible`
với giá trị bịa ("Stage 1 check"), service từ chối trước khi tới hộp xác nhận, nên script "không thấy
gì". Không trượt, nhưng có nghĩa là **hộp xác nhận chỉ được chứng minh trong video**, nên video phải
quay nó.

### B. Hub làm cửa trước

- **Là gì:** viết lại chữ trên hub cho đúng hiện tại (2.321 quán thật, lưu vào lịch trình thay đặt bàn,
  bỏ "Draft actions" và "first draft"); 3 nút "Thử ngay" mở thẳng một site với câu hỏi đã điền sẵn
  (ví dụ Stays: "A room near Hoàn Kiếm Lake for 2 nights from Friday"); một dòng trạng thái nhỏ: 3
  manifest đọc được + model trả lời được.
- **Tiêu chí:** Design (trang đầu tiên phải trông như sản phẩm xong), Idea (câu hỏi mẫu kể luôn ý tưởng).
- **Giám khảo thấy gì:** trong 10 giây hiểu đây là gì, bấm một nút là thấy agent trả lời.
- **Công sức:** 1 ngày (chữ 0,5; nút + câu điền sẵn 0,5). Bản rút gọn: 30 phút sửa chữ.
- **Rủi ro:** thấp. Dòng trạng thái gọi model thì tốn quota; chỉ kiểm tra manifest, không gọi model, là đủ.
- **Cần gì:** không gì mới. Hub vẫn là trang tĩnh, không cần agent riêng.
- **Kịp 05/01?** ✅ 28/12.

### C. Bảng chuyến đi CRUSE

- **Là gì:** một bảng trong khung chat gom phòng (Stays), điểm tham quan + thời tiết (Footsteps) và bữa
  tối (Eats); mỗi dòng ghi site nào trả lời; nút "Lưu"/"Gửi yêu cầu" vẫn đi qua hộp xác nhận của trang.
  Runtime đã có `render_cruse` và luật gộp kết quả của mạng con (`runtime/cruse.js`).
- **Tiêu chí:** Design (khung hình đẹp nhất cho video), Tech (phần mở rộng được ghi điểm trong spec).
- **Giám khảo thấy gì:** sau 2 lần mượn, một bảng gọn thay cho 3 đoạn chữ dài; nhìn là thấy "3 site, 1 chuyến đi".
- **Công sức:** 3 ngày (đã có trong lịch 31/12–02/01).
- **Rủi ro:** trung bình. Model nhỏ có thể viết khối `cruse-ui` sai; runtime đã có `presentationIssues`
  để rơi về chữ. Bảng phải không bịa dữ liệu (luật CRUSE: "Never invent data to fill a chart").
- **Cần gì:** runtime CRUSE có sẵn; không API mới.
- **Kịp 05/01?** ✅ nếu giữ lịch; bản rút gọn là bảng chỉ đọc, không nút.

### D. Biên nhận sau mỗi lần mượn

- **Là gì:** panel "Agents working for you" đã có; thêm cho mỗi lần mượn: đã gửi gì (yêu cầu ≤ 140 ký
  tự, đúng chữ trên thẻ), nhận gì về (tóm tắt), và **không gửi gì**: key, mã đặt chỗ, lịch sử chat.
- **Tiêu chí:** Tech (cho thấy `sly_data` và key không lọt mà không cần mở DevTools), Design.
- **Giám khảo thấy gì:** trong một rừng 68 bài có "consent card", đây là bài cho xem **sau** khi đồng ý: cái gì thật sự đã đi qua.
- **Công sức:** 1 ngày.
- **Rủi ro:** thấp; chỉ đọc lại những gì runtime đã gửi. Không được ghi tên/email vào biên nhận.
- **Cần gì:** không gì mới.
- **Kịp 05/01?** ✅ 27/12.

### E. Độ tin cậy trên đúng model deploy

- **Là gì:** bộ 30 câu lấy từ `tests/live/` (đủ 6 chiều mượn, tiếng Việt, câu khó về ngày), chạy qua
  proxy với Nemotron 3 Ultra, mỗi câu vài lần; câu nào đạt 5/5 thì dùng làm câu demo. Chuyển 2–3 lỗi
  "model" hay gặp nhất sang code: ngôn ngữ của khách do trang truyền vào; Eats gọi `get_eatery`
  trước khi hỏi đối tác; tên thứ trong tuần tính bằng code.
- **Tiêu chí:** Tech; cũng bảo vệ Design (video không lỗi) và vòng 1.
- **Giám khảo thấy gì:** một con số đo trên đúng model của họ trong mô tả; câu mẫu không trượt khi họ gõ lại.
- **Công sức:** 1,5–2 ngày.
- **Rủi ro:** trung bình: 30 câu × vài lần × nhiều lượt gọi **không chạy được với 50 lượt/ngày**.
  Cách khác: chạy qua BYOK bằng key riêng của chủ repo, hoặc chia nhiều ngày.
- **Cần gì:** quota OpenRouter (phụ thuộc quyết định nạp $10), driver `tests/live/drive.mjs` có sẵn.
- **Kịp 05/01?** ✅ 25–26/12.

### F. Model dự phòng ở proxy

- **Là gì:** proxy gặp 429/5xx thì thử một model free thứ hai (từ danh sách 12 model đã thử 23/12);
  khung chat báo "đang bận, thử lại sau ít phút hoặc dùng key riêng ở ⚙" thay vì lỗi im lặng.
- **Tiêu chí:** Tech (spec: "lỗi phải báo là lỗi"), cổng vòng 1 (script đếm 402/408/429/5xx là "không trả lời").
- **Giám khảo thấy gì:** thường không thấy; nếu model nghẽn thì thấy một câu báo rõ, không phải trang treo.
- **Công sức:** 0,5–1 ngày (proxy đã có test bằng fake trong Node).
- **Rủi ro:** thấp. Model dự phòng có thể kém hơn ở ngày/giờ tiếng Việt; chỉ dùng khi model chính lỗi.
- **Cần gì:** deploy lại proxy (chủ repo làm, vì cần wrangler).
- **Kịp 05/01?** ✅ 25/12.

### G. "Tối nay ở Hà Nội"

- **Là gì:** một câu "Tối nay tôi rảnh, gần homestay có gì?" trả lời bằng dữ liệu thật: điểm còn mở,
  giờ mặt trời lặn, thời tiết, quán mở lúc 19:00 trong N phút đi bộ; lưu vào lịch trình và `.ics`.
  Phần lớn tool đã có (`get_weather`, `plan_food_day`, `export_plan`); việc chính là lời dặn và một câu mẫu.
- **Tiêu chí:** Impact (đúng câu khách thật hỏi).
- **Giám khảo thấy gì:** một câu hỏi đời thường, một câu trả lời có giờ, có phút đi bộ.
- **Công sức:** 1 ngày.
- **Rủi ro:** trung bình: câu nhiều phần dễ chạm giới hạn 90 giây (điểm yếu 7).
- **Cần gì:** dữ liệu có sẵn.
- **Kịp 05/01?** ✅ nhưng xếp sau shortlist.

### H. Nhãn nguồn dữ liệu

- **Là gì:** mỗi dữ kiện trên thẻ và trong chat có nhãn nguồn nhỏ (OSM, Wikivoyage, Wikidata,
  Open-Meteo/CAMS); homestay và tour hư cấu có nhãn "sample business" thấy rõ.
- **Tiêu chí:** Impact, Idea (biến điểm yếu 5 thành điểm trung thực).
- **Giám khảo thấy gì:** biết ngay cái gì thật, cái gì mẫu, không phải đọc README.
- **Công sức:** 0,5–1 ngày (mỗi bản ghi đã có `source`, `url`, `license`).
- **Rủi ro:** thấp.
- **Cần gì:** dữ liệu có sẵn.
- **Kịp 05/01?** ✅ nếu còn thời gian (gộp vào 30/12 được).

### I. Mượn mạng của đội khác

- **Là gì:** thêm một mạng bên ngoài vào `allowed_peers`, sau khi kiểm tra nó tĩnh, có CORS, cho phép
  bên ngoài gọi. Ứng viên: agent của chính worldwideagenticweb.org; một site liên quan tới lúc tới Nội
  Bài (FlightRights, Disruption Ledger). Hitokoto (sổ câu tiếng Nhật) không hợp với Hà Nội.
- **Tiêu chí:** Idea (chứng minh "open web" thật, không chỉ giữa 3 site của mình), Tech.
- **Giám khảo thấy gì:** thẻ xin phép cho một domain không phải của mình.
- **Công sức:** 1 ngày + rủi ro ngoài tầm tay.
- **Rủi ro:** cao: site đội khác có thể đổi hoặc chết trước 19/01; script vòng 1 không gọi đối tác nên
  không thấy, nhưng giám khảo thì thấy.
- **Cần gì:** site đối tác còn sống ngày 04/01; không key.
- **Kịp 05/01?** ⚠️ chỉ làm nếu shortlist xong sớm.

### J. Khám phá qua agent danh bạ

- **Là gì:** câu ngoài phạm vi (ví dụ visa) làm Stays hỏi một mạng danh bạ (Rayo, Agent Atlas) xem site
  nào trả lời được, rồi xin phép gọi site đó.
- **Tiêu chí:** Idea (phần "discovery" của agentic web).
- **Giám khảo thấy gì:** agent tự tìm đối tác mới, vẫn qua thẻ xin phép.
- **Công sức:** 2–3 ngày.
- **Rủi ro:** cao: phụ thuộc 2 site ngoài; mở rộng `allowed_peers` động đụng luật an toàn.
- **Cần gì:** một mạng danh bạ ổn định.
- **Kịp 05/01?** ❌ để sau 11/01.

### K. "Dữ liệu Hà Nội" cho đội khác

- **Là gì:** viết tài liệu cho 3 action đọc đã chia sẻ qua bridge (thời tiết + không khí, giờ mở cửa
  điểm tham quan, quán gần một điểm) như một công cụ công khai, kèm đoạn copy-paste cho đội khác;
  thêm 3 site vào `docs/agentic_websites.md` (PR do chủ repo mở).
- **Tiêu chí:** Impact (Devpost tính "công cụ chia sẻ cho cộng đồng").
- **Giám khảo thấy gì:** một mục "For other agents" trong mô tả + 3 dòng trong danh bạ.
- **Công sức:** 0,5 ngày.
- **Rủi ro:** thấp.
- **Cần gì:** không gì mới; PR là việc chủ repo làm.
- **Kịp 05/01?** ✅

### L. Song ngữ, tiếng Việt trước

- **Là gì:** agent đã trả lời theo ngôn ngữ của khách; thêm nút VI/EN cho chữ trên trang, và cho video
  một câu tiếng Việt không dấu ("phong gan ho guom 2 dem").
- **Tiêu chí:** Impact (khách Việt và khách nước ngoài cùng dùng).
- **Giám khảo thấy gì:** 3 giây trong video: câu không dấu, trả lời đúng.
- **Công sức:** 0,5 ngày (câu trong video gần như 0).
- **Rủi ro:** thấp; nút đổi chữ trang có thể vỡ bố cục, nên để sau 30/12 nếu không kịp.
- **Cần gì:** không gì mới.
- **Kịp 05/01?** ✅

### M. Video "One evening in Hà Nội"

- **Là gì:** một khách, một khung chat, ba site; đoạn chờ được cắt và ghi "sped up"; 10 giây DevTools;
  tiếng Anh, giọng mình. Kịch bản ở mục 4.
- **Tiêu chí:** Design, Idea (giám khảo chấm phần lớn từ 2 phút này).
- **Giám khảo thấy gì:** một câu chuyện, không phải danh sách tính năng.
- **Công sức:** 1 ngày (đã có chỗ ở giai đoạn 7).
- **Rủi ro:** trung bình: model trả lời khác lúc quay → dùng câu đạt 5/5 từ E; quay nhiều lần.
- **Cần gì:** tránh thương hiệu bên thứ ba trong khung hình (xem mục 4).
- **Kịp 05/01?** ✅ bắt buộc (03/01).

### N. Gợi ý theo chất lượng không khí

- **Là gì:** mùa PM2.5 tệ nhất ở Hà Nội là mùa đông (VnExpress, VietNamNet, IQAir), tức là đúng tháng
  chấm. `get_weather` đã trả US AQI kèm lời khuyên; khi AQI xấu, Footsteps gợi ý điểm trong nhà (bảo tàng,
  Hỏa Lò) và nói vì sao. Cần thêm một cờ trong nhà / ngoài trời nhập tay cho 15 điểm.
- **Tiêu chí:** Impact, Idea: điều khách ở Hà Nội tháng 1 thật sự cần, bài khác không chép được.
- **Giám khảo thấy gì:** "Air is unhealthy this afternoon (AQI 180), so here are two indoor sights."
- **Công sức:** 0,5–1 ngày.
- **Rủi ro:** thấp. Ngày quay video không khí có thể tốt → quay câu "nếu trời ô nhiễm thì sao?" hoặc nói thẳng hôm đó không khí tốt.
- **Cần gì:** Open-Meteo Air Quality (CAMS) đã dùng, không key; cờ trong nhà nhập tay.
- **Kịp 05/01?** ✅ 28/12.

## 3. Shortlist và kế hoạch

### 3.1. Cách xếp hạng

Trước hết: **nó có bớt rủi ro vòng 1 không?** Sau đó: (điểm thêm × mức thấy được trong 2 phút video)
÷ công sức, trừ đi rủi ro. Hoà thì ưu tiên cái giúp Technological Implementation (nó quyết định khi hoà điểm).

### 3.2. Shortlist (5 việc)

| Hạng | Việc | Công sức | Vì sao |
|---|---|---|---|
| 1 | **A + F: bảo hiểm vòng 1 + model dự phòng** | 1–1,5 | Không có thì không gì khác được tính; vòng 1 đã PASS ở máy, còn thiếu request thật và quota |
| 2 | **C: bảng chuyến đi CRUSE** | 3 (đã có lịch) | Phần mở rộng chủ repo đã chọn, hiếm trong danh bạ, khung hình đẹp nhất cho video |
| 3 | **E: độ tin cậy trên đúng model deploy** | 1,5–2 | Đổi "89,7 % trên model khác" thành số đo trên model giám khảo dùng; chọn câu demo không trượt |
| 4 | **D: biên nhận sau mỗi lần mượn** | 1 | Làm chính agentic web hiện ra; rẻ vì panel đã có |
| 5 | **B + N: hub làm cửa trước + gợi ý theo không khí** | 1,5 | Sửa ấn tượng đầu tiên, thêm một tính năng gắn với đúng tháng chấm |

Nếu còn thời gian: H, K, L, G (theo thứ tự). Thử nếu dư: I. Không trước 11/01: J.

### 3.3. Lịch từng ngày (gộp vào lịch cũ)

⭐ = phần bắt buộc (vòng 1, site + proxy sống và còn tiền tới 19/01, video, mô tả, ảnh, repo public có
LICENSE, xoá cache wrangler khỏi lịch sử).

| Ngày | Việc | Giai đoạn cũ |
|---|---|---|
| T5 24/12 | ⭐ A: conformance trên bản deploy (sau khi chủ repo quyết nạp tiền); xem lại kết quả ở máy | 5 (còn nạp tiền) |
| T6 25/12 | F: proxy dự phòng + câu báo "đang bận"; E: viết bộ 30 câu | trống |
| T7 26/12 | E: chạy trên model deploy, chuyển 2–3 lỗi sang code, chọn câu demo | trống |
| CN 27/12 | D: biên nhận | trống |
| T2 28/12 | B + N: viết lại hub, nút "Thử ngay", gợi ý theo không khí | trống |
| T3 29/12 | Dự phòng; chạy lại đủ 233 câu trên commit cuối (số không lạc quan); deploy; ⭐ `check_partner` + conformance trên bản deploy | trống (cũ: 5) |
| T4 30/12 | Chỉnh giao diện nhẹ như lịch (khung chat, chỗ xấu); thêm H nếu kịp | 6 |
| T5 31/12 – T7 02/01 | C: CRUSE (01/01 nghỉ lễ: làm nhẹ) | 6 |
| CN 03/01 | ⭐ M: tập và quay video; ⭐ ảnh chụp màn hình | 7 |
| T2 04/01 | ⭐ Mô tả Devpost (tiếng Anh); ⭐ conformance cuối trên bản deploy; ⭐ xoá cache wrangler khỏi lịch sử; sửa README | 7 |
| T3 05/01 | ⭐ Nộp | 7 |
| 06–11/01 | Không đụng (NAACL) | dự phòng |

### 3.4. Trễ thì cắt gì (theo thứ tự)

1. I
2. G, L, H, K
3. N
4. D rút về panel hiện có
5. B rút về 30 phút sửa chữ
6. E rút về "chỉ chọn câu demo"
7. C rút về một bảng chỉ đọc, không nút
8. C bỏ hẳn (luật cũ của chủ repo: "cắt trước: CRUSE")

**Không bao giờ cắt:** A, quyết định nạp tiền proxy, video, mô tả, xoá lịch sử cache, nộp bài.

## 4. Video và mô tả Devpost

### 4.1. Kịch bản video "One evening in Hà Nội" (~115 giây)

Luật (challenge-overview.md mục 4): < 2 phút, tự nói, không giọng AI, tiếng Anh, không thương hiệu
bên thứ ba, không nhạc có bản quyền. Đoạn chờ được cắt và ghi "sped up" trên màn hình.

| Giây | Cảnh | Lời (tiếng Anh) | Ý (tiếng Việt) |
|---|---|---|---|
| 0–10 | Bản đồ Hà Nội, 2.321 ghim; 3 site cạnh nhau | "Three websites, three owners, one chat. Everything around the bookings is real Hà Nội data." | Mở bằng dữ liệu thật và ý "3 chủ, 1 khung chat" |
| 10–35 | Stays: hỏi phòng gần hồ 2 đêm từ thứ Sáu | "The homestay's own agent answers from its own site, in my language." | Agent dùng dữ liệu của chính site |
| 35–65 | Thẻ xin phép → Footsteps (mặt trời lặn, không khí, điểm trong nhà nếu không khí xấu) → Eats (chay, mở lúc 19:00, 6 phút đi bộ) | "It asks before it talks to another site. Then it borrows that site's agent and runs it here, in my browser." | Thẻ xin phép, mượn chạy trong trình duyệt |
| 65–85 | Bảng chuyến đi CRUSE; bấm lưu → hộp xác nhận | "One trip board. Nothing is booked until I confirm it myself." | CRUSE + hộp xác nhận (vòng 1 không thấy hộp này, video phải cho thấy) |
| 85–105 | Biên nhận + DevTools: không key, không mã đặt chỗ ở site đối tác | "Here's exactly what was shared, and what wasn't: no key, no booking code." | Bằng chứng `sly_data` và key |
| 105–115 | Hub, 3 URL | "It works on any static site, and our Hà Nội data is open for other agents. Measured on 233 real visitor questions." | Kết bằng chia sẻ + số đo |

**Tránh trong khung hình:** nút "Open in Google Maps" (cuộn qua hoặc quay góc khác); tên chuỗi quán
và khách sạn (Katinat, Phê La, Sofitel có trong câu chạy thật); logo. Chọn câu demo có kết quả là quán
độc lập. Tên trình duyệt và hệ điều hành để ngoài khung nếu được.

### 4.2. Bản nháp mô tả Devpost (tiếng Anh)

Mỗi đoạn 2–4 câu; số trong ngoặc vuông điền sau khi làm E và chạy lại ngày 29/12.

**Inspiration.** A visitor in Hà Nội juggles three kinds of site: where to sleep, what to see, where to
eat. Each site knows its own part well and nothing about the others. We wanted each site to keep its
own agent and still serve the whole trip.
*(Ý: khách phải nhảy giữa 3 loại site; mỗi site chỉ biết phần mình.)*

**What it does.** Three sites on three origins, Hanoi Stays, Hanoi Footsteps and Hanoi Eats, each with
its own agent network. Any site can borrow the other two (six directions), always after the visitor
agrees on a card. Eats has 2,321 real places from OpenStreetMap and Wikivoyage; Footsteps has 15 real
sights and live weather, sunset and air quality; the homestays and tours are sample businesses so they
can be booked safely.
*(Ý: 3 site, full mesh, dữ liệu thật; phòng và tour là mẫu, nói rõ.)*

**How we built it.** Each network is written in HOCON and published as resolved JSON with a manifest.
The browser runs the agents; partners' agents are downloaded and run locally with the host site's
model, so partners never see the key. Booking codes stay in `sly_data`, every write goes through the
page's own confirmation dialog, and the default model runs through a small proxy so judges need no key
(BYOK works too).
*(Ý: theo đúng 3 nguyên tắc của spec.)*

**Measured, not claimed.** We ran [233] real visitor questions in English and Vietnamese across all six
directions: [first-pass and full re-run numbers], with 100 % safety (no write without the dialog, no
personal data on a consent card). On the deployed model: [number from the 30-question smoke suite].
*(Ý: công bố số đo, cả số chưa đẹp.)*

**Challenges.** Small and free models forget tools, mix languages and miscount weekdays, so we moved
rules from prompts into code. Three-part questions that need two partners hit the runtime's 90-second
budget. And we chose to say "hours unknown" rather than guess.
*(Ý: model nhỏ, giới hạn 90 giây, trung thực dữ liệu.)*

**What's next.** Real homestays at real addresses, a weekly data pipeline, and discovery of new partner
sites through a directory agent.
*(Ý: việc sau 11/01.)*

**Try it.** Start at Hanoi Stays: [Stays URL]. Overview of all three: [hub URL]. Sample questions:
[3 demo questions from E]. No key needed.
*(Ý: URL Stays trước, hub sau, câu mẫu.)*

**Data and licence.** MIT code. Places © OpenStreetMap contributors (ODbL 1.0); Wikivoyage text CC BY-SA
4.0; weather and air quality from Open-Meteo (CC BY 4.0); photos from Wikimedia Commons, credited per photo.
*(Ý: ghi nguồn theo [NOTICE.md](../NOTICE.md).)*

**Ô "Site URL":** URL Stays **đứng đầu** (script vòng 1 lấy URL http(s) đầu tiên); hub không bao giờ đứng đầu.

## Nguồn

Repo này (nhánh `sleepytoken/live-run-2`, `cbb2af4`):
- [challenge-overview.md](challenge-overview.md) mục 3–6: luật, tiêu chí, checklist spec, đối thủ.
- [schedule.md](schedule.md): lịch, các ghi chú 15/12–23/12, luật cắt.
- [architecture.md](architecture.md), [deploy-architecture.md](deploy-architecture.md): mạng, proxy, lý do Nemotron.
- [deploy.md](deploy.md) mục 2b: model deploy, chưa nạp tiền.
- [cross-site.md mục 6](cross-site.md#6-chạy-thật): 233 câu, 73 % / 89,7 % / 88 %, 13 nhóm sửa; bộ câu ở [`tests/live/`](../tests/live/README.md).
- [notes-2026-12-08.md](notes-2026-12-08.md): ánh xạ với example Marrow Point.
- `index.html` (hub), `README.md` mục Status.

Repo cuộc thi `cognizant-ai-labs/agentic-web` ở `b33d11b` (18/12/2026, bản clone ở máy):
- `conformance/README.md`, `conformance/how_it_works.md`, `conformance/judging.md`, `conformance/check_site.mjs`.
- `docs/agentic_websites.md` (191 dòng; đếm bằng `grep` đêm 23/12: 100 "callable by peers", 68 "consent card", 1 "CRUSE").
- `docs/worldwide_agentic_web_mvp_spec.md` mục 6–7; `skills/agentify-website/runtime/cruse.js`.

Kết quả conformance ở máy: chạy đêm 23/12/2026, báo cáo đầy đủ nằm ngoài repo (thư mục chạy đêm,
`.tmp-conformance/check-*.txt`).

Trang công khai (đọc 23/12/2026):
- OpenRouter, giới hạn lượt: https://openrouter.ai/docs/api/reference/limits , https://openrouter.ai/docs/faq
- Danh bạ bản mới: https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md (đọc được một phần)
- Không khí Hà Nội: https://e.vnexpress.net/news/news/environment/hanoi-s-air-quality-plummets-in-worst-pollution-wave-of-winter-4992561.html ,
  https://vietnamnet.vn/en/why-hanoi-s-air-pollution-worsens-in-the-final-months-of-the-year-2573696.html ,
  https://www.iqair.com/newsroom/hanoi-among-top-10-most-polluted-cities-in-the-world-1-16-2026
- Bối cảnh cuộc thi: https://www.cognizant.com/us/en/ai-lab/blog/open-agentic-web-challenge
- Devpost từ chối tải (403): danh sách giám khảo **chưa xác minh**; luật và tiêu chí lấy theo bản tóm tắt 15/12 của chủ repo.
