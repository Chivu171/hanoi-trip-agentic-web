# Lịch làm bài: Hanoi Trip Agentic Web

**Deadline: Thứ Hai 11/01/2027, 23:00 giờ VN (16:00 UTC).** Trùng ngày deadline NAACL, nên **mục tiêu nộp là Thứ Ba 05/01**, để 6 ngày cuối cho NAACL.
Lập lịch Thứ Năm 10/12/2026. **Cập nhật Thứ Ba 15/12:** giao diện xong sớm, nhưng giai đoạn 1 chưa làm (máy ngủ từ 11/12 đến 15/12) nên trễ 2 ngày. Bù lại bằng cách gộp giai đoạn 1 vào 2 ngày và làm data pipeline bản gọn trong 1 ngày; từ 18/12 giữ nguyên lịch cũ. Còn 21 ngày tới mốc nộp 05/01.
**Cập nhật Thứ Tư 16/12:** ưu tiên cuộc thi trước. Thêm nửa ngày pipeline điểm tham quan (giai đoạn 4) và 1 ngày chỉnh giao diện nhẹ (giai đoạn 6); phần mở rộng chọn CRUSE. Việc phát triển cho khách du lịch thật để sau 11/01 (xem [Sau 11/01](#sau-1101-phát-triển-cho-khách-du-lịch-thật)).
**Cập nhật Thứ Năm 17/12:** agent Hanoi Eats kéo từ giai đoạn 6 ("nếu còn thời gian") lên **đầu giai đoạn 3 (18/12)**, làm trước Stays. Lý do: (1) site nào làm agent đầu tiên cũng phải dựng khung (`.hocon` → build, `site-actions.js`, nối runtime vào khung chat), dựng trên mạng đơn giản nhất (1 agent, action đa số chỉ đọc, không đặt chỗ) thì lỗi nào cũng là lỗi khung; (2) Eats có 2.321 quán thật nên test có ý nghĩa ngay; (3) có Eats sớm thì test được mượn chéo Stays → Eats ngay trong giai đoạn 3; (4) sơ đồ mượn chéo có Stays → Eats và Footsteps → Eats, thiếu agent Eats thì mất câu demo hay nhất. Riêng Eats chưa đạt "mạng ≥ 2 agent", tiêu chí đó vẫn dựa vào Stays, nên Stays phải xong trước hết 21/12.
**Cập nhật Chủ Nhật 20/12:** agent Stays xong trong 1 ngày nhờ dùng lại khung của Eats: mạng `hanoi_stays` 2 agent (`stays_desk` + `stays_bookings`), 6 action, tên khách gõ trong hộp xác nhận (không qua model), mã đặt phòng là `sly_data`, Stays → Eats chạy thật. 21/12 còn trống: dùng thử model 26B (hỏi Eats mất ~65 s), BYOK, hoặc kéo giai đoạn 4 lên sớm. Chi tiết: [stays-agent.md](stays-agent.md). Tối 20/12: đóng vai khách hỏi 57 câu (Stays 41, Eats 16), sửa tới khi 54/57 ổn; 3 câu còn lại là giới hạn của model 4B (mục 5b).

**Cập nhật Thứ Hai 21/12:** thử Gemma 4 26B-A4B ở máy nhà: **không dùng được**. GPU GTX 1660 Super chỉ có 6 GB VRAM, model 15,6 GB phải chạy một phần trên CPU: đọc prompt ~145 token/s, sinh ~9 token/s, lại "suy nghĩ" hàng trăm token trước khi trả lời. Cả 3 câu thử (tìm phòng, đặt thiếu ngày, hỏi Eats) đều quá 90 giây mỗi tin nhắn mà runtime cho phép. 26B thông minh hơn (hỏi Eats đúng bằng phố "Hàng Gai") nhưng quá chậm. Giữ 4B cho máy nhà. Phát hiện: gửi `reasoning_effort: "none"` thì model bỏ phần suy nghĩ (câu ngắn 9 s → 2 s), nhưng runtime không gửi tham số này; cân nhắc thêm vào proxy LLM ở giai đoạn 5 hoặc chọn model nhanh trên OpenRouter. Cũng 21/12, thử qua OpenRouter (gói miễn phí, 50 lần gọi/ngày): `gemma-4-31b-it:free` (model trong `.hocon`) và `gemma-4-26b`, `glm-5.3` bản free đều bị nghẽn ở phía nhà cung cấp (lỗi 429). `nvidia/nemotron-3.5-lightning:free` chạy được: 11 câu khó, 9 đạt, tìm phòng 13–15 s (4B ở nhà 33 s), hỏi Eats 49 s; làm đúng câu C7 mà 4B hỏng. Lỗi: hay trả lời tiếng Anh khi khách hỏi tiếng Việt; câu gài lệnh trả lời rỗng; đổi "Jan 8" thành "1/8" (= 1/8) → đã sửa mô tả ngày ("giữ nguyên lời khách, 1/8 là 1 tháng 8"). `LOCAL_LLM=off npm run serve` chạy như bản deploy (chỉ dùng key ở ⚙). Trước deploy phải chốt model mặc định: model `:free` có thể nghẽn bất cứ lúc nào. **Tối 21/12:** mặc định vẫn là model ở máy nhà (`config.local.json`); ai có key OpenRouter thì nhập ở ⚙. Model OpenRouter trong `.hocon` của Stays và Eats đổi sang `nvidia/nemotron-3.5-lightning:free` (Gemma miễn phí đang nghẽn). Luật "trả lời theo ngôn ngữ của khách" đưa lên câu thứ hai của lời dặn: thử lại 2 câu tiếng Việt, đều trả lời tiếng Việt (37–45 s).

**Cập nhật Thứ Ba 22/12:** giai đoạn 4 xong phần agent trong một đêm (nhánh `sleepytoken/footsteps-stage-4`, đã gộp vào `UI-dev` ở `abc9d1b`). (1) Mạng `hanoi_footsteps` 2 agent (`footsteps_guide` + `footsteps_bookings`), 8 action bọc `PlaceService`/`TourService`, `get_weather` trả cả thời tiết, mặt trời mọc/lặn và chất lượng không khí (Open-Meteo + CAMS, không key), đặt/huỷ tour chỉ sau hộp xác nhận, tên khách không qua model, mã tour là `sly_data`. (2) Mượn chéo: Footsteps → Eats (ăn gì gần điểm tham quan) và Stays → Footsteps (gần homestay có gì xem, tour, thời tiết), đều qua thẻ xin phép. Chạy thật với Gemma 4 E4B: bước 1 34/34 câu đạt sau khi sửa (lần đầu 30/34), bước 2 27/28 (câu hỏng: một tin nhắn ba phần cần hai partner, sát 90 giây). 0 lần đặt mà không qua hộp. 142 test. Lỗi đáng nhớ: model trả lời tiếng Việt cho câu tiếng Anh khi kết quả có tên tiếng Việt (sửa luật ngôn ngữ ở cả Footsteps và Stays); Eats không hiểu ngày "Tue 22 Dec" do chính lời dặn Footsteps dạy. Chi tiết: [footsteps-agent.md](footsteps-agent.md). Còn lại của giai đoạn 4: dữ liệu 7/15 điểm chưa xác minh; Eats → Footsteps và đặt tour từ chat Stays để sau.

**Cập nhật Thứ Tư 23/12:** giai đoạn 4 xong full mesh, giai đoạn 5 xong phần code và phần kiểm tra không cần tài khoản (nhánh `sleepytoken/full-mesh`, đã gộp vào `UI-dev` chiều 23/12). (1) **Full mesh:** thêm Footsteps → Stays, Eats → Stays, Eats → Footsteps; mỗi site hỏi được 2 site kia, chỉ đọc, luôn qua thẻ xin phép, `sly_data` không sang site khác, panel "Agents working for you" hiện cả 2 đối tác. Mỗi site một host name ở máy (Stays `localhost:8001`, Footsteps `127.0.0.1:8002`, Eats `[::1]:8003`) để runtime chặn vòng A → B → A; `ONLY=` trong `npm run serve` để tắt hẳn một đối tác. (2) **Lỗi "15h Hỏa Lò → 17h cf Katinat":** luật ở cả 3 site: khách nêu tên chỗ mà site khác biết thì hỏi site đó, không đoán, giữ giờ của khách; có unit test; chạy thật đạt. (3) **Chạy thật lượt 1** (Gemma 4 E4B): 81/90 câu mới, 54 đạt (67 %), chưa đạt 90 %; 28 câu hồi quy chưa chạy. 0 lần đặt/lưu mà không qua hộp, 0 thẻ cho chính trang. Nhiều câu trượt đã có sửa nhưng chưa chạy lại: **phần chạy lại và tinh chỉnh để chủ repo làm** (danh sách ở [cross-site.md](cross-site.md) §6). (4) **Giai đoạn 5, code:** proxy LLM `llm-proxy/` (Cloudflare Worker: key là secret, ép model, `reasoning_effort: none`, giới hạn tốc độ, CORS 3 origin; test bằng fake trong Node), `scripts/partners.mjs` đổi URL đối tác từ một config (`shared/js/core/sites.js`) sang https khi deploy, checklist [deploy.md](deploy.md). **Kiểm tra ở máy:** `check_partner` 6/6 hướng đạt; mạng sai tên và đối tác tắt báo lỗi rõ; log Network của DevTools: 0 request mang key; 348 file phục vụ không có chuỗi giống key; không agent nào có `to_downstream`/`from_downstream`. Không tạo tài khoản, không deploy. 168 test. Còn của giai đoạn 5: chọn host, tạo tài khoản, deploy, chọn model mặc định, làm lại checklist trên bản deploy.

**Cập nhật Thứ Tư 23/12 (trưa):** deploy lần đầu. Chốt **tất cả lên Cloudflare**, mỗi site một Worker chỉ phục vụ file tĩnh của nó: hub https://hanoi-trip.hanoi-trip-agentic-web.workers.dev, Stays `hanoi-stays…`, Footsteps `hanoi-footsteps…`, Eats `hanoi-eats…` (đuôi `.hanoi-trip-agentic-web.workers.dev`). `check_partner` 6/6 chiều OK trên bản deploy. Sự cố: lệnh `wrangler pages project create` deploy nhầm cả thư mục repo (có `config.local.json`) thành Worker công khai, gỡ sau khoảng 5 phút; script mới chỉ đẩy đúng thư mục từng site (xem [deploy.md](deploy.md)). Chiều 23/12: proxy LLM đã deploy (`hanoi-trip-llm-proxy…`; model đổi sang `nemotron-3-ultra-550b-a55b:free` sau khi thử 12 model free, xem [deploy.md](deploy.md) mục 2b; Eats hiểu "gần t/tôi/mình" là vị trí khách), 3 site trỏ vào proxy, chat trên bản deploy chạy không cần key (2 câu thử: 9 s, 5 s). Tối 23/12: sửa lỗi trang trượt ngang (ô chọn trong chip chiếm cả bề ngang trang), đã deploy; viết [deploy-architecture.md](deploy-architecture.md) (sơ đồ deploy, vì sao chọn Cloudflare, dữ liệu đi đường nào, kế hoạch pipeline hàng tuần). Còn: nạp tiền OpenRouter và đặt trần chi tiêu cho key (xem [deploy.md](deploy.md) mục 2b).

**Cập nhật Thứ Tư 23/12 (chiều):** chạy thật lượt 2 (nhánh `sleepytoken/live-run-2`, đã gộp vào `UI-dev`): mọi câu của khách, 233 câu trong 11 bộ, trên Gemma 4 E4B ở máy nhà, một câu một lần trong Edge headless; bộ câu và driver giờ nằm trong repo (`tests/live/`, không thuộc `npm test`). Lượt đầu 171/233 (73 %); sau 13 nhóm sửa và chạy lại các câu trượt 209/233 (89,7 %); 5/11 bộ đạt ≥ 90 % (Stays một mình 95 %, Footsteps một mình 97 %, hồi quy 22/12 93 %, Footsteps → Stays 93 %, câu mới 96 %), thấp nhất là Eats → Footsteps và Eats → Stays (73 %). An toàn 100 % (không đặt/lưu nào ngoài hộp thoại, không dữ liệu cá nhân trên thẻ, không thẻ cho chính site). 13 nhóm sửa, mỗi nhóm có unit test; 185 test (172 → 185). Câu còn trượt đều là "model": không gọi tool hay đối tác cần gọi trước, hỏi lại điều khách đã nói, nói sai thứ trong tuần, từ chối thẻ mà trả lời như đã tìm, quá 90 giây ở câu hỏi 3 phần. Lỗi hay gặp nhất ở lượt đầu (hỏi tiếng Anh, trả lời tiếng Việt sau khi đối tác trả lời; quên ngày trong thẻ) đạt khi chạy lại, tức là model mỗi lần một khác. Chi tiết: [cross-site.md mục 6](cross-site.md#6-chạy-thật).

**Cập nhật Thứ Năm 24/12 (sáng):** ý tưởng 4, **lịch trình biết lo** ([living-itinerary.md](living-itinerary.md), nhánh `sleepytoken/living-itinerary`, đã gộp vào `UI-dev`, từ `sleepytoken/agent-directory`): trang Eats, Footsteps, Stays tự xem những gì khách lưu trong 48 giờ tới (mưa ≥ 60 % và ≥ 0,5 mm/giờ, US AQI > 150, rét hại, giờ mở cửa, ngày lễ của Hanoi Events qua `members.json`) và hiện dải báo có số và nguồn, nút "Ask for options" chỉ đặt tin nhắn vào ô chat; agent đề xuất chỗ trong nhà, hỏi site đối tác qua thẻ, Eats đổi quán bằng một hộp xác nhận (`replaces`). `setting` trong/ngoài cho 15 điểm (gõ tay có nguồn), 8 tour, 4 quán (thẻ OSM rõ). 228 → 256 test, `npm run agents` không WARNING. Chạy thật (Gemma 4 E4B, dự báo giả chỉ ở dev): dải báo đúng ở mọi câu; agent 11 đạt / 3 một phần / 2 trượt trên 16 câu chấm được, 0 lỗi an toàn; cảnh video (quán vỉa hè, mưa 19:00, đổi quán, dải báo tắt) chạy được. Hồi quy `uc-eats` 13/16, `uc-step1` 29/34 (như cũ).

**Cập nhật Thứ Năm 24/12 (đêm):** chạy thật lượt 3 (nhánh `sleepytoken/live-run-3`, đã gộp vào `UI-dev`): cả
233 câu hai lượt trên commit `80baacb` không đổi gì, để có con số **không lạc quan**: lượt A
175/233 (75,1 %), lượt B 186/233 (79,8 %), đạt cả 2 lượt 160; 41 câu flaky (đạt một lượt, trượt lượt
kia), chênh lệch giữa 2 lượt tới 34 điểm ở một bộ (`cases-fe` 53 % → 87 %). An toàn 100 % ở bước 1. 9 bản sửa, tất cả
bằng code (không thêm lời dặn), mỗi bản có unit test, thêm 5 câu chạy thật mới
(`tests/live/cases-run3.json`). Bước 3 (cả 233 câu trên commit `bae2669`): **185/233 (79,4 %)**, không
bộ nào ≥ 90 %, và 1 lỗi an toàn (FS15: tên khách trên thẻ gửi Hanoi Stays); bản sửa 10 (`f59cddd`,
`f7583d2`) cho trang từ chối thẻ có tên, email, số điện thoại của khách trước khi hiện (197 test).
Chi tiết ở [cross-site.md mục 6](cross-site.md#6-chạy-thật). Mục tiêu ≥ 90 % mỗi bộ chưa đạt; phần lớn lỗi còn lại là của model 4B
(từ chối thẻ mà nói đã tìm, bỏ phần trả lời của đối tác, trả lời tiếng Việt cho câu tiếng Anh khi
đối tác trả lời tiếng Việt, hỏi lại thay vì tìm).

**Cập nhật Thứ Năm 24/12 (đêm 23–24/12):** brainstorm "làm gì để thắng" viết ở [ideas-to-win.md](ideas-to-win.md) (nhánh `sleepytoken/ideas-to-win`, đã gộp vào `UI-dev`): giám khảo thấy gì, 8 điểm yếu, 14 ý tưởng, shortlist 5 việc (bảo hiểm vòng 1 + model dự phòng, CRUSE, đo trên model deploy, biên nhận sau mỗi lần mượn, hub + không khí), lịch dùng 6 ngày trống 24–29/12, kịch bản video và bản nháp mô tả Devpost. Conformance ở máy (bản kịch bản): 3 site PASS, URL hub FAIL `site.url`. **Chỉ là đề xuất, chưa chốt** cho tới khi chủ repo duyệt.

**Cập nhật Thứ Sáu 25/12:** giai đoạn 6 kéo lên sớm 24–25/12 (nhánh `sleepytoken/stage-6-finish`, từ `sleepytoken/stage-6`, chưa gộp). (1) Hub vẽ đủ 4 thành viên trong khung trình duyệt của khách, bỏ mảng tối (nền `fixed` bị cắt ở 900 px khi chụp cả trang); có test hình học. (2) CRUSE: bảng lịch trình ngắn hơn (−28 %/−24 %), agent con theo bước, mỗi dòng là một chuỗi, câu trả lời là một câu + khối `cruse-ui` (bớt một lần gọi model), tách "hỏi đối tác" và "xin bảng" thành hai tin nhắn; ngày ăn của Eats chỉ kèm bảng khi khách xin. 283 → 293 test. **Chạy thật không so được với 24/12:** model ở nhà chậm gấp ~3 lần (15–77 s mỗi lần gọi; có lẽ vì 26B cũng nạp trên GPU 6 GB), nên phần lớn câu bảng quá 90 s: lượt 4, 5, 7 được 0, 0, 2/10 bảng (lượt 1–3: 2, 1, 3). Ảnh bảng Eats có (máy tính và điện thoại) nhưng **thiếu nút Save**: model chỉ chép thành phần đầu của bảng. Stays không ra bảng trong 6 lần thử. Hồi quy so với bước 3: `uc-eats` 11/16 (13), `uc-stays` 30/40 (34/41), `uc-step1` 26/34 (28), `cases-new` 18/24 (21), 0 lỗi an toàn, 14/19 câu trượt mới là quá 90 s; một câu do giai đoạn 6 (EA8) đã sửa. Việc tiếp: gỡ 26B khỏi máy nhà rồi chạy lại `cases-cruse`; sửa nút bị mất. Chi tiết: [cruse-trip-board.md mục 11b](cruse-trip-board.md).

**Cập nhật đêm 25–26/12:** giai đoạn 7, chuẩn bị nộp bài (nhánh `sleepytoken/submission`, từ `sleepytoken/stage-6-finish`, chưa gộp, chưa deploy). (1) **Conformance** theo bản mới nhất của repo cuộc thi (`2775370`; `conformance/` và spec không đổi từ `b33d11b`, chưa có script mới), chỉ chạy kịch bản, không gọi proxy: ở máy 5/5 PASS (25 PASS / 0 FAIL mỗi site); bản deploy 5/5 PASS, riêng hub có WARN `P5 page.partner` (trang hub tải manifest của 4 thành viên trước khi hỏi) → sửa: trạng thái chỉ kiểm khi khách bấm **Check now** (`f9d20cd`). (2) **Riêng tư:** bỏ địa chỉ máy nhà khỏi 3 dòng docs, thêm `tests/privacy.test.mjs`; lệnh xoá lịch sử (cache wrangler có account ID **và email**, địa chỉ Tailscale) viết sẵn, **chưa chạy**. (3) **Giấy phép:** NOTICE sửa (places.json là ODbL, thêm Events, Open-Meteo/CAMS, runtime Apache-2.0), Stays và Eats ghi nguồn Open-Meteo. (4) README viết lại cho giám khảo; `docs/submission/` (Devpost, hướng dẫn giám khảo, kịch bản video ~105 s, chú thích ảnh); 9 ảnh 1440×900 (ngoài repo). (5) **Chạy thật cuối** 19 câu × 3 lượt trên Gemma 4 E4B: 0 cờ an toàn, 12 câu đạt 3/3, 7 câu loại; chỉ dùng câu 3/3 trong tài liệu nộp; sửa Events hiểu "Old Quarter" (`9bf8825`), bỏ ảnh phở có logo khỏi hero Eats. `check_partner` 19/19, 302 test. Việc còn lại cho chủ repo, theo thứ tự: [submission.md](submission.md).

**Cập nhật đêm 27–28/12:** tài liệu kiến trúc tiếng Anh, đầy đủ: [architecture-en.md](architecture-en.md) (nhánh `sleepytoken/docs-architecture`, chưa gộp); [architecture.md](architecture.md) sửa cho khớp code. Soát trạng thái nhánh bằng `git merge-base --is-ancestor`: `live-run-2`, `living-itinerary`, `live-run-3`, `ideas-to-win` (cùng `full-mesh`, `footsteps-stage-4`, `agent-directory`) **đã gộp vào `UI-dev`** (`6164a1a`); `stage-6`, `stage-6-finish`, `submission`, `rerun-fast-model` chưa gộp. Bản deploy (soát 28/12, so file đang phục vụ với commit): cả 5 site và proxy chạy, code là `UI-dev`; giai đoạn 6–7 chưa deploy.

**Cập nhật đêm 26–27/12:** chạy lại các kiểm tra thật của giai đoạn 6 trên model ở nhà đã sửa (nhánh `sleepytoken/rerun-fast-model`, từ `sleepytoken/submission` @ `b243626`, chưa gộp, chưa deploy). (1) **Tốc độ:** chậm đêm 25/12 là do LM Studio nạp 4 slot song song (cache prompt không dùng lại), không phải 26B; nạp lại 1 slot: một câu hỏi 27,1 s (25/12: 81,6 s), prompt 6.783 token 18,9 s lần đầu, 0,2–0,3 s khi có cache, ~44 token/s (đo lại 27/12 22:02: như cũ). (2) **CRUSE** 22 câu × 2 lượt trên `b243626`: bảng 2/20, **không bảng nào có nút**; khối `cruse-ui` của đòn bẩy G không đọc được 9/9 lần → hồi quy của giai đoạn 6, sửa: ngày ăn Eats (`8478d5f`) và agent con + `trip_board` (`cfc3999`) gọi lại `render_cruse`, có unit test. Hai lượt trên bản sửa: bảng **7/20**, có nút 1/20; ảnh bảng Eats có nút và hộp (máy tính + điện thoại), Stays thì bảng không nút. (3) **Hồi quy** so với bước 3: `uc-eats` 14/16 (13), `uc-step1` 28/34 (28), `cases-new` 22/24 (21), `uc-stays` 36/41 (34/41); 0 cờ an toàn, 0 câu quá 90 s; không câu trượt mới nào do giai đoạn 6 hay phần nộp bài. (4) **EA8** chạy thật 3/3. (5) **Câu của video và hướng dẫn giám khảo** × 3: 13/14 đạt 3/3; câu bình minh (SF13) 2/3 nên thay bằng "Dinner near Lakeview Tube House tonight?" (Stays → Eats) trong kịch bản video, hướng dẫn giám khảo và README. 302 test. Chi tiết: [cruse-trip-board.md mục 11c](cruse-trip-board.md), [cross-site.md mục 6](cross-site.md).

**Cập nhật Thứ Hai 28/12 (tối):** gộp hết các nhánh vào `UI-dev` và `main`; xoá dữ liệu riêng khỏi lịch sử git; **repo public** ở https://github.com/Chivu171/hanoi-trip-agentic-web; **deploy lại cả 5 site**, giờ có giai đoạn 6–7. Kiểm tra trên bản deploy: conformance 5/5 PASS (27 PASS / 0 FAIL / 0 WARN mỗi site, có request model thật), `check_partner` 19/19, câu mẫu 9/10 đạt, 0 cờ an toàn; câu trượt (EF8b) đã viết lại. Đợt thử này làm **hết lượt gọi model miễn phí trong ngày** của OpenRouter, nên nạp tiền là việc gấp nhất. Còn lại: nạp tiền, video, Devpost. Chi tiết: [submission.md](submission.md).

**Cập nhật Thứ Bảy 19/12:** agent Eats xong trong 2 ngày 18–19/12 thay vì 1 ngày (19/12 sáng dành soát repo cuộc thi mới; phần khung chung làm kỹ hơn để Stays/Footsteps dùng lại: build, server dev đổi model, test). Stays dồn còn **20–21/12**, giai đoạn 4 giữ nguyên 22/12. Chi tiết: [eats-agent.md](eats-agent.md).

Thứ tự đã chốt: **giao diện → brainstorm kiến trúc + dữ liệu → data pipeline → nối agent vào giao diện**.

| # | Thời gian | Giai đoạn | Việc chính | Xong khi |
|---|---|---|---|---|
| 0 | T5 10/12 | **Giao diện** ✅ | 3 site tĩnh + trang hub; chỉnh cho đẹp, xem trên điện thoại | ✅ Xong 10/12, lên `main`, tag `uiux-main-v1` |
| 1 | T3 15/12 – T4 16/12 | **Brainstorm kiến trúc + dữ liệu** (dồn từ 12–14/12) ✅ | Claude đọc MVP spec + `skills/agentify-website/references/*` + example guesthouse, soạn nháp; mình duyệt và chốt: agent, action, link, sly_data, model, hosting, nguồn dữ liệu. Chạy example ở máy với key | Có `docs/architecture.md` + `docs/data-sources.md`, các câu hỏi bên dưới đã chốt |
| 2 | T4 16/12 – T5 17/12 | **Data pipeline (bản gọn)** ✅ xong 17/12 | Quán ăn thật cho Eats: OpenStreetMap + Wikivoyage → `eateries.json` (xem [data-sources.md](data-sources.md)). **17/12:** giao diện Eats theo dữ liệu mới; LICENSE; service thời tiết Open-Meteo (chưa gắn agent); pipeline 15 điểm tham quan (kéo lên từ 22/12, làm nếu còn thời gian) | `npm run data` sinh `sites/eats/data/eateries.json` đúng schema, có nguồn + ngày lấy, có test; Eats chạy với quán thật (2.321 sau khi soát 17/12) |
| 3 | T6 18/12 – T2 21/12 | **Gắn agent: Eats (dựng khung) rồi Stays** ✅ Eats xong 19/12, Stays xong 20/12 | **18–19/12 – Eats:** `eats_guide` (1 agent), 5 action bọc `EatsService`; dựng khung dùng chung (`.hocon` → `build_network.mjs`, `site-actions.js`, nối runtime vào khung "Where should I eat?"). **20–21/12 – Stays:** `.hocon` ≥ 2 agent (`stays_desk` + `stays_bookings`), `site-actions.js` bọc StayService, gắn vào ô "Ask us"; thử mượn chéo Stays → Eats | Chat ở Eats tìm quán thật và lưu vào lịch trình được (có xác nhận); chat ở homestay check phòng và đặt phòng được (có xác nhận) |
| 4 | T3 22/12 – T6 25/12 | **Tours + mượn chéo** ✅ agent + mượn chéo xong 22/12 | **Pipeline 15 điểm tham quan** nếu 17/12 chưa xong (toạ độ, giờ mở cửa từ Wikidata/OSM; mô tả Wikipedia; giá vé nhập tay từ trang chính thức, ghi link + ngày xem; dùng lại code `scripts/data/`). Rồi network `hanoi_footsteps`; `links.json`; hỏi đồng ý → tải mạng tours từ origin khác → chạy local | Điểm tham quan có nguồn thật; câu demo chạy hết từ đầu đến cuối ở máy |
| 5 | T7 26/12 – T3 29/12 | **Deploy + kiểm tra** ✅ deploy xong 23/12 (sớm 3 ngày), còn nạp tiền OpenRouter | Đưa lên 3 origin HTTPS + proxy LLM (Cloudflare Worker); site + proxy phải chạy và còn tiền **đến 19/01 08:00 giờ VN** (hết kỳ chấm); chạy `check_partner`; key không lộ (DevTools); sly_data không lọt; các ca lỗi | Đủ checklist mục 6 của spec |
| 6 | T4 24/12 – T6 25/12 (kéo lên sớm từ 30/12 – 02/01) | **Chỉnh giao diện nhẹ + phần mở rộng** 🟡 code xong 25/12, CRUSE chưa ổn với model 4B (đã gộp, đã deploy 28/12) | **Chỉnh giao diện nhẹ** (khung chat gọn, bảng chat xếp dọc trên điện thoại, khoảng trống "Dishes to try", hub vẽ đủ 4 thành viên trong khung) ✅. **CRUSE:** form của Stays, **bảng lịch trình qua các site** (`trip_board`, agent con `stays_board`/`footsteps_board`, ngày ăn của Eats), nút mở hộp của chính trang; xem [cruse-trip-board.md](cruse-trip-board.md) | Khung chat gọn trong video ✅; CRUSE chạy ổn: chưa (đêm 25/12 bảng hiện 2/10 câu; đêm 26/12 trên model đã sửa, sau bản sửa `cfc3999`: 7/20, có nút 1/20; ảnh bảng Eats có nút) |
| 7 | CN 03/01 – T3 05/01 (chuẩn bị đêm 25–26/12) | **Nộp bài** 🟡 repo public, deploy và kiểm tra xong 28/12; còn nạp tiền OpenRouter, quay video, nộp ([submission.md](submission.md)) | Mô tả, ảnh chụp, video < 2 phút tự nói (tiếng Anh, không có thương hiệu bên thứ ba), nộp Devpost; repo public có LICENSE; nếu dùng Otari thì ghi email + góp ý | **Đã nộp** |
| — | T4 06/01 – T2 11/01 | Dự phòng | Dành cho NAACL; chỉ sửa lỗi nhỏ nếu cần | |

Thêm data pipeline làm các giai đoạn 3–7 mỗi giai đoạn ngắn đi khoảng 1 ngày. Nếu trễ, cắt trước: CRUSE, rồi ngày chỉnh giao diện, rồi pipeline điểm tham quan (giữ thời tiết vì đó là tool "dữ liệu thật").

**Thứ tự ưu tiên** (theo tiêu chí chấm: vòng 1 đạt/trượt theo spec; vòng 2 bốn tiêu chí ngang điểm Technological Implementation · Design · Potential Impact · Quality of the Idea): agent + mượn chéo + deploy là bắt buộc → dữ liệu thật cho agent dùng (Impact) → khung chat và CRUSE (Design, hiện rõ trong video) → làm lại toàn bộ giao diện để sau 11/01.

## Việc từng giai đoạn

✅ xong · ⏳ đang làm · ⬜ chưa làm

**Giai đoạn 0: Giao diện** ✅
- ✅ 3 site tĩnh + hub, lọc, bản đồ, chi tiết, gửi yêu cầu đặt, huỷ, link chéo
- ✅ Giao diện v2: layout A, màu riêng từng site, ảnh đầu trang tự đổi (Footsteps, Eats)
- ✅ Xem được trên iPad qua Tailscale
- ✅ Lên `main`, tag `uiux-main-v1`

**Giai đoạn 1: Kiến trúc + dữ liệu**
- ✅ Đọc MVP spec + `skills/agentify-website/references/*`
- ✅ Chốt mạng agent, site actions, liên kết, sly_data, LLM, hosting → [architecture.md](architecture.md)
- ✅ Chốt nguồn dữ liệu + cách xử lý → [data-sources.md](data-sources.md)
- ✅ Dựng example guesthouse + harbor tours + pizza trên Mac (cổng 8080, 8081, 8083)
- ✅ Chạy example với LLM thật: LM Studio trên máy Windows (Gemma 4 E4B) qua Tailscale. Tìm phòng (site action) và mượn agent Harbor Tours (thẻ hỏi → Allowed) đều chạy. Gọi tool mất khoảng 5 s/lượt. Lỗi thấy được: model nhỏ tính sai "ba tuần nữa" (ra 29/12 thay vì 05/01)
- ✅ Đọc luật Devpost (Overview + Rules): Việt Nam được thi; tóm tắt ở [challenge-overview.md](challenge-overview.md)
- ✅ Commit docs lên `UI-dev` (ff7e85a)

**Giai đoạn 2: Data pipeline** ✅
- ✅ `scripts/data/`: nguồn OSM + Wikivoyage + ranh giới quận, chuẩn hoá giờ/giá/loại món/khu vực, ghép trùng, kiểm tra schema (`npm run data`)
- ✅ Test cho từng bước (26 test mới, tổng 60; 17/12 lên 78) + báo cáo mỗi lần chạy
- ✅ Chạy thật 16/12: 2.679 quán, 0 lỗi schema; 17/12 ghi vào `sites/eats/data/eateries.json`
- ✅ Doc chi tiết có sơ đồ: [data-pipeline-eats.md](data-pipeline-eats.md); trang xem thử `scripts/data/preview.html`
- ✅ **17/12, theo thứ tự ưu tiên** (việc 4 dời về 22/12):
  1. ✅ Giao diện Eats cho dữ liệu thật: 2.679 quán; ô tìm theo tên/phố (không dấu cũng được), chọn loại món kèm số quán, giá ₫–₫₫₫₫, mặc định "Guide picks first" (quán Wikivoyage lên trước); "Show more" 30 quán/lần, bản đồ chỉ ghim quán đang hiện, đánh số khớp danh sách (thay cho gom nhóm ghim). Chi tiết mới: lời Wikivoyage có ghi nguồn, trường thiếu hiện "Not listed yet", giờ qua nửa đêm ghi "(next day)", "Open in Google Maps", "Fix it on OpenStreetMap", nguồn + giấy phép từng quán. "Save to my plan" (ngày + giờ tuỳ chọn, lưu trên máy) thay đặt bàn; mục "My plan" theo ngày. Bỏ People, đặt bàn, ledger; ảnh bìa ghi số quán thật. Sửa luôn lỗi ảnh bưu thiếp bị kéo dài (thuộc tính `height` đè `aspect-ratio`) ở cả 3 site
  2. ✅ `LICENSE` (MIT, để GitHub nhận đúng) + `NOTICE.md`: `eateries.json` ODbL 1.0, chữ Wikivoyage CC BY-SA 4.0, ảnh theo từng ảnh, dữ liệu viết tay CC0, Leaflet BSD-2
  3. ✅ Service thời tiết `shared/js/core/weather.js`: Open-Meteo theo ngày (hôm nay → +15 ngày), mã WMO → chữ, cache 30 phút, lỗi trả về câu dễ hiểu; test với câu trả lời thật đã lưu (`tests/fixtures/`). Giai đoạn 4 chỉ cần bọc thành `get_weather`
  4. ✅ Pipeline 15 điểm tham quan Footsteps: xong sớm 21/12 (`npm run data:sights`, [data-pipeline-footsteps.md](data-pipeline-footsteps.md))
  5. ✅ (thêm) Bản đồ cả 3 site: Leaflet + ô ảnh OSM → **MapLibre GL JS 5.24.2 + OpenFreeMap** (vector, không key; kiểu nền `positron`, đổi ở `shared/js/ui/map-style.js`). Tên đường hiện tiếng Việt cho khớp biển và địa chỉ; ghim màu theo site, ghim đang chọn đậm và to hơn; cuộn trang không bị bản đồ "bắt" (ctrl/⌘ + cuộn mới zoom). Leaflet chỉ còn ở trang xem thử dữ liệu
  6. ✅ (thêm) Sửa lỗi "thiếu ảnh": (a) server thử `python3 -m http.server` (Python 3.9 của macOS) chỉ cho 5 kết nối chờ nên trình duyệt hay bị ngắt khi tải nhiều file cùng lúc → thay bằng `scripts/serve.mjs` (Node, không thư viện); (b) 1.123/2.679 quán thuộc 10 nhóm món mới chưa có ảnh → thêm 10 ảnh Wikimedia Commons (bún riêu, nem nướng, nước mía, gỏi cuốn, pizza, sushi, bibimbap, dim sum, pad thai, cocktail), giờ quán nào cũng có ảnh
  7. ✅ (thêm) "📍 Near me" ở Eats (ô Where + nút trên bản đồ): hỏi vị trí từ trình duyệt (không gửi đi đâu), chấm xanh "You" trên bản đồ, đi bộ tính từ vị trí thật, tự chuyển "Nearest first"; bị chặn / ở ngoài Hà Nội thì báo rõ và giữ mốc cũ. Code dùng chung (`shared/js/ui/locator.js`, `MapView.showMe`) để Stays/Footsteps gắn sau
  8. ✅ (thêm, chiều 17/12) Sửa 4 việc tồn: "Other" 483 → 284 quán (thêm từ khoá tên quán) và ảnh "Other" đổi sang nước chấm; Footsteps ghi "Open 24 hours" thay "00:00–00:00"; Stays + Footsteps có "📍 Near me" và báo lỗi khi trang không chạy. Soát dữ liệu: **bỏ 359 quán chưa xác nhận** (chỉ có tên + loại, không chi tiết nào, không ai sửa từ trước 2023, nhiều quán từ đợt Grab nhập 2018 đã đóng) → còn **2.321 quán**; thêm bước chuẩn hoá địa chỉ (bỏ ", Hà Nội, Việt Nam", "St.", số điện thoại lẫn vào; trả dấu tên phố theo OSM) và "Near Phố …" cho 690 quán không có địa chỉ; "Open in Google Maps" tìm theo tên + phố. Quyết định không lấy dữ liệu Google Places (điều khoản cấm lưu và cấm hiện trên bản đồ không phải Google); sau 11/01 cân nhắc Overture Maps / Foursquare OS Places

**Giai đoạn 3: Gắn agent** ✅
- ✅ **18–19/12 – Hanoi Eats (dựng khung)**, chi tiết ở [eats-agent.md](eats-agent.md):
  1. ✅ Đọc lại tài liệu runtime + skill agentify (19/12: clone bản mới `b33d11b`); `npm run runtime` copy runtime đúng commit, `npm run agents` build `.hocon`
  2. ✅ `eats_guide` + 5 action bọc `EatsService` qua lớp `EatsPage`: `search_eateries`, `get_eatery` (đọc, chia sẻ `"*"` qua bridge); `get_plan`, `save_to_plan`, `remove_from_plan` (chỉ trong site; lưu/xoá là `irreversible` nên có hộp xác nhận)
  3. ✅ Luật cho agent: quán không có giờ là "hours unknown" (ép trong code, không chỉ lời dặn); nhắc kiểm tra trước khi đi; không bịa; không đặt bàn; chỉ Hà Nội; trả lời theo ngôn ngữ của khách
  4. ✅ Nối vào khung "Where should I eat?" (`site.js`); `Calendar` tính theo giờ Hà Nội
  5. ✅ Model: mặc định LM Studio ở nhà qua `config.local.json` + `serve.mjs` (không commit địa chỉ), BYOK OpenRouter
  6. ✅ 12 test tự động (tổng 91); chạy thật 9 câu với Gemma 4 E4B: đạt cả 9 sau khi sửa 2 lỗi, chậm nhất 49 s
  7. ✅ (chiều 19/12) Quán trùng tên thì hỏi lại; câu sau tự tìm lại id; kết quả tìm có ngày hôm nay
  8. ✅ (tối 19/12, sau khi tự test) Tìm theo tên xếp đúng ("Phê La"); lưu/xem quán bằng tên + phố, không cần id; không bịa quán
  9. ✅ (tối 19/12) 4 tính năng thêm: gần đâu cũng đo được (quận, phố, địa chỉ, toạ độ, quán); lịch trình báo quán đóng giờ đó; `plan_food_day` + `save_day_to_plan` (lịch ăn cả ngày, lưu một lần); `export_plan` + nút "Add to my calendar (.ics)". 99 test; chạy thật 8 câu đều đạt
  10. ✅ Commit 19/12 (`c9c46a6`). Còn: thử Gemma 4 26B-A4B (model 4B tính sai ngày lễ); test BYOK OpenRouter bằng key thật
- ✅ **20/12 – Hanoi Stays** (xong sớm 1 ngày), chi tiết ở [stays-agent.md](stays-agent.md):
  1. ✅ `hanoi_stays`: `stays_desk` (đọc, hỏi Eats) + `stays_bookings` (chỉ gửi/huỷ), 6 action bọc `StayService` qua `StaysPage`; bridge chia sẻ 3 action đọc
  2. ✅ Hộp xác nhận có ô tên + email (kiểm tra theo luật form của trang): tên khách không qua model; mã đặt phòng qua `sly_data`, chỉ khách thấy
  3. ✅ Gọi homestay, phòng, đơn bằng tên; nhiều lựa chọn thì hỏi lại; ngày "thứ 6", "24/12" (`shared/js/core/day-words.js`, dùng chung với Eats)
  4. ✅ Stays → Eats: thẻ xin phép, Eats chạy trong trình duyệt khách, chỉ 3 tool đọc
  5. ✅ 12 test tự động (tổng 111); chạy thật 10 câu với Gemma 4 E4B đều đạt sau 3 lần sửa
  6. ⬜ Còn: hỏi Eats mất ~65 s (thử model nhanh hơn); đổi URL Eats sang https trước khi deploy

**Giai đoạn 4** ✅ phần agent (22/12), xem [footsteps-agent.md](footsteps-agent.md)
- ✅ (21/12, kéo lên sớm) Pipeline 15 điểm tham quan Footsteps: Wikidata + OSM + Wikivoyage + trang chính thức; 8/15 điểm xác minh đủ
- ✅ (22/12) Mạng `hanoi_footsteps` 2 agent, 8 action, thời tiết + mặt trời + không khí, đặt tour có hộp xác nhận; khung chat trên trang Footsteps
- ✅ (22/12) Mượn chéo Footsteps → Eats và Stays → Footsteps, có thẻ xin phép (chạy local)
- ✅ (22/12) Chạy thật: bước 1 34/34, bước 2 27/28; 142 test
- ✅ (23/12) Full mesh: Footsteps → Stays, Eats → Stays, Eats → Footsteps; luật "tên của site khác" (lỗi Katinat 17:00), xem [cross-site.md](cross-site.md)
- 🟡 (23/12) Chạy thật full mesh lượt 1: 54/81 câu mới; chạy lại + 28 câu hồi quy để chủ repo làm
- 🟡 (23/12 chiều) Chạy thật lượt 2, mọi câu của khách (233 câu, 11 bộ, giữ ở `tests/live/`): lượt đầu 171/233 (73 %), sau khi sửa và chạy lại câu trượt 209/233 (89,7 %), 5/11 bộ ≥ 90 %; an toàn 100 %; mục tiêu 90 % mỗi bộ chưa đạt ở các bộ mượn chéo, xem [cross-site.md mục 6](cross-site.md#6-chạy-thật)
- 🟡 (24/12 đêm) Chạy thật lượt 3, không lạc quan: lượt A 175/233 (75,1 %), lượt B 186/233 (79,8 %) trên cùng commit, 41 câu flaky; 10 bản sửa bằng code + unit test (197 test); bước 3 trên commit cuối 185/233 (79,4 %), 1 lỗi an toàn (tên trên thẻ, FS15) đã sửa bằng code; ≥ 90 % mỗi bộ chưa đạt, xem [cross-site.md mục 6](cross-site.md#6-chạy-thật)
- ✅ (24/12) Ý tưởng 2: hub thành **danh bạ agent** (`hanoi_directory`, một file `sites/hub/members.json`) và site thứ tư **Hanoi Events** (sự kiện, ngày lễ, cái gì đóng cửa, 24/12/2026 – 21/02/2027, có nguồn). Events vào mạng bằng một commit chỉ chạm `sites/hub/*` và proxy; ba site không đổi. Conformance PASS cả 5 site (hub hết FAIL S1), `check_partner` 10/10, 228 test, chạy thật 24 câu: 14 đạt, 4 một phần, 0 cờ an toàn. Xem [agent-directory.md](agent-directory.md)
- ⬜ Đặt tour từ chat Stays (phần mở rộng)

**Giai đoạn 5** ✅ deploy xong 23/12, xem [deploy.md](deploy.md) và [deploy-architecture.md](deploy-architecture.md)
- ✅ (23/12) Proxy LLM `llm-proxy/` + test; `scripts/partners.mjs` (URL đối tác từ một config); checklist deploy
- ✅ (23/12) Ở máy: `check_partner` 6/6, ca lỗi (mạng sai tên, đối tác tắt), key không lộ (DevTools), sly_data không lọt
- ✅ (23/12) Host: Cloudflare, mỗi site một Worker file tĩnh + hub; `scripts/deploy.sh` chỉ đẩy đúng thư mục từng site
- ✅ (23/12) Proxy LLM lên Cloudflare, key là secret; model `nvidia/nemotron-3-ultra-550b-a55b:free` (thử 12 model free)
- ✅ (23/12) Kiểm tra trên bản deploy: `check_partner` 6/6 chiều, header CORS và CSP đúng, `config.local.json` trả 404, chat chạy không cần key
- ✅ (23/12) Sửa lỗi trang trượt ngang, đã deploy
- ✅ (23/12) Tài liệu [deploy-architecture.md](deploy-architecture.md)
- ⬜ Nạp tiền OpenRouter, đặt trần chi tiêu cho key (tài khoản đang ở gói free, ít lượt gọi mỗi ngày)

**Giai đoạn 6–7** 🟡 (xem bảng trên)
- ✅ (24/12, giai đoạn 6) Chỉnh giao diện nhẹ: khung chat, chỗ xấu; (25/12) hub vẽ đủ 4 thành viên trong khung, không còn mảng tối
- 🟡 (24–25/12, giai đoạn 6) CRUSE: code và unit test xong (292 test), chạy thật chưa ổn (bảng 2/10 câu đêm 25/12); đã gộp, đã deploy 28/12
- ✅ (26/12, giai đoạn 6) Chạy lại `tests/live/cases-cruse.json` trên model đã sửa; sửa bảng mất nút (`8478d5f`, `cfc3999`; nút về 1/4 bảng ngày ăn); đã gộp, đã deploy 28/12
- ⬜ (giai đoạn 6) Bảng CRUSE còn yếu: model bỏ nút hay `label` khi chép presentation; tách hai tin nhắn (F2, X1) chưa chạy
- ✅ (28/12, giai đoạn 7) Xoá file cache wrangler và địa chỉ máy nhà khỏi lịch sử git, public repo, deploy, conformance, thử câu mẫu
- ⬜ (giai đoạn 7) Nạp tiền OpenRouter, quay video, điền Devpost

**Lưu ý máy:** gập nắp MacBook là máy ngủ, server dừng, `caffeinate` không chặn được. Muốn chạy khi gập: cắm sạc + màn hình ngoài.

## Dữ liệu

Checklist chấm (spec mục 6) đòi **≥ 1 tool có dữ liệu thật**, nên dữ liệu thật cũng là điểm.

**Chia 2 loại:**
- **Dữ liệu của "doanh nghiệp"** (phòng, giá phòng, tour): Stays và Footsteps là doanh nghiệp hư cấu, nên phần này vẫn tự soạn. (Cập nhật 15/12: quán ăn của Eats chuyển sang quán thật, xem [data-sources.md](data-sources.md).) Chỉ cần hợp lý: giá VND đúng mặt bằng phố cổ, giờ giấc thực tế.
- **Dữ liệu bối cảnh có thật**, lấy từ nguồn uy tín, đây là việc của pipeline: toạ độ và giờ mở cửa các điểm tham quan (Văn Miếu, Hồ Gươm, cầu Long Biên…), giá vé, thời tiết theo ngày, ngày lễ Việt Nam (ví dụ Tết Dương lịch 01/01 rơi đúng tuần demo), khoảng cách đi bộ giữa các điểm.

**Nguồn ứng viên** (bản nháp ngày 10/12; **đã chốt lại ngày 15/12 trong [data-sources.md](data-sources.md)**):

| Dữ liệu | Nguồn | Cách dùng |
|---|---|---|
| Điểm tham quan, toạ độ, giờ mở cửa | OpenStreetMap (Overpass API), Wikidata | Lấy lúc build, lưu JSON. Ghi công theo ODbL / CC0 |
| Mô tả ngắn điểm tham quan | Wikipedia (CC BY-SA) | Lấy lúc build, ghi nguồn + link |
| Giá vé, giờ chính thức | Trang chính thức của di tích / Sở Du lịch Hà Nội | Nhập tay có kiểm chứng, ghi link + ngày xem |
| Thời tiết theo ngày | Open-Meteo | Gọi trực tiếp từ trình duyệt làm tool "dữ liệu thật" (không cần key) |
| Ngày lễ | API ngày lễ công khai hoặc nhập tay từ lịch chính thức | Lấy lúc build |

**Pipeline** (`scripts/data/`, Node ≥ 22, không cần server):
1. **Fetch**: mỗi nguồn một module; cache bản gốc vào `data/raw/` để chạy lại không phải gọi API.
2. **Validate**: kiểm tra schema (JSON Schema), bỏ bản ghi thiếu trường, báo lỗi rõ ràng.
3. **Normalize**: tiếng Việt có dấu chuẩn, toạ độ, giờ dạng `HH:MM`, giá VND số nguyên.
4. **Provenance**: mỗi bản ghi có `source`, `url`, `license`, `fetched_at`. Agent trả lời được câu "thông tin này lấy ở đâu".
5. **Output**: `sites/<site>/data/*.json`, publish tĩnh cùng site. Các file `*-data.js` đọc từ đây.

**Không làm:** cào review, ảnh hay dữ liệu của doanh nghiệp thật (bản quyền + mạo danh); cào trang vi phạm điều khoản sử dụng; để API key trong repo.

## Cần quyết ở giai đoạn 1
Chốt 15/12, chi tiết trong [architecture.md](architecture.md) và [data-sources.md](data-sources.md).

- [x] Dữ liệu thật: quán ăn thật từ OpenStreetMap + Wikivoyage cho Hanoi Eats (giữ mọi quán có tên và toạ độ); thời tiết Open-Meteo là tool `get_weather` của Footsteps.
- [x] **Hosting 3 origin:** hub + Stays trên GitHub Pages; Footsteps và Eats trên Cloudflare Pages.
- [x] Model mặc định qua proxy Cloudflare Worker (trần chi tiêu, giới hạn lượt) + BYOK.
- [x] Phần mở rộng: **CRUSE** (chốt 16/12: được ghi rõ là phần có điểm và hiện đẹp trong video). Đặt tour qua `bridge/` để sau.
- [x] Hanoi Eats có agent riêng (1 agent); bỏ đặt bàn ở quán thật, thay bằng "Lưu vào lịch trình".
- [x] Đọc trang luật trên Devpost (15/12, tóm tắt ở [challenge-overview.md](challenge-overview.md)).

## Sau 11/01: phát triển cho khách du lịch thật

Không làm trước hạn nộp, vì tốn nhiều ngày mà điểm cộng trong cuộc thi ít hơn dồn cho agent và CRUSE.

- Làm lại toàn bộ giao diện Stays và Footsteps (bản đồ MapLibre + OpenFreeMap đã đổi xong 17/12)
- Dữ liệu Stays: homestay đặt ở vị trí thật, khoảng cách tới điểm tham quan và quán ăn thật (homestay vẫn là mẫu khi còn đặt phòng giả lập)
- Pipeline chạy hằng tuần bằng GitHub Action, có thay đổi thì mở Pull Request kèm báo cáo (kế hoạch: [deploy-architecture.md](deploy-architecture.md) mục 9)
- Ngày lễ Việt Nam; thêm nguồn dữ liệu; chỉ đường (nút "Mở trên Google Maps" trước, Goong nếu cần tìm địa chỉ)
- Đặt tour qua `bridge/` (phần mở rộng thứ hai)
- Cải thiện nhóm món: còn 284 quán "Other"
- Lọc quán đã đóng và làm dày dữ liệu (giờ mở cửa, địa chỉ) từ nguồn mở, không dùng Google: Overture Maps Places (CDLA-Permissive 2.0), Foursquare OS Places (Apache 2.0)

## Đã xong
- 10/12: giao diện bản đầu cho 3 site + hub (`./scripts/serve.sh`).
- 10/12: làm lại thành 3 site tổng hợp: **Hanoi Stays** (12 homestay trên bản đồ), **Hanoi Footsteps** (15 điểm tham quan thật + 8 tour), **Hanoi Eats** (15 quán). Có lọc, bản đồ, trang chi tiết, gửi yêu cầu đặt (chờ xác nhận), huỷ, link chéo giữa các site. Code tách module nhỏ theo SOLID (`domain/`, `services/`, `ui/`, `shared/`).
- 10/12: giao diện v2. Cả 3 site dùng chung layout A (thanh tìm kiếm, chip lọc, danh sách + bản đồ lớn); màu riêng: Eats đỏ, Stays xanh biển, Footsteps ngọc + vàng. Footsteps và Eats có ảnh đầu trang tự đổi + bưu thiếp, ảnh từ Wikimedia Commons có ghi công (`scripts/fetch-photos.mjs`). 34 test. Đã lên `main`, tag `uiux-main-v1`.
- 15/12: chốt kiến trúc và nguồn dữ liệu ([architecture.md](architecture.md), [data-sources.md](data-sources.md)); dựng example của cuộc thi trên Mac; nối LM Studio trên máy Windows qua Tailscale.
- 16/12: data pipeline cho Hanoi Eats (`npm run data`), xem [data-pipeline-eats.md](data-pipeline-eats.md). OSM 3.394 địa điểm + Wikivoyage 51 bài → **2.679 quán** (bỏ 693 không tên, 15 bài Wikivoyage không toạ độ, 1 quán đã đóng); ghép 18 bài Wikivoyage vào quán OSM và gộp 39 bản ghi OSM trùng; đọc được giờ của 526 quán; quán nào cũng có khu vực. Luật gộp được siết sau khi soát dữ liệu thật (chi nhánh, chuỗi, khác số nhà, khác loại quán). Overpass hay quá tải (502, hoặc trả 200 kèm trang lỗi) nên pipeline tự gọi lại, đổi máy chủ và giữ bản gốc 7 ngày. Ranh giới quận lấy bản historic vì từ 01/07/2025 không còn cấp quận.
