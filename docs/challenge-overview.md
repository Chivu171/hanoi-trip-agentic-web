# 🌐 Open Agentic Web Challenge: Tổng quan

> Repo: github.com/cognizant-ai-labs/agentic-web · Site: worldwideagenticweb.org · Devpost: cognizant-agenticweb.devpost.com
> Thời gian: 12/11/2026 → **11/01/2027, 16:00 UTC (23:00 giờ VN)** · Giải: $5,000 / $3,000 / $2,000

---

## 1. 🎯 Mục tiêu của hackathon

- Xây dựng **"Worldwide Agentic Web"**: một web mà mỗi website có agent AI của riêng mình, và **các agent ở những site khác nhau gọi được nhau** để cùng phục vụ người dùng.
- Chỉ dùng **web bình thường** (HTTPS, CORS, JavaScript, JSON Schema, MCP). **Không cần** giao thức mới, server chạy agent hay "tổng đài" trung tâm.
- Chứng minh agent network có thể **portable**: đăng như một file dữ liệu, ai cũng tải về chạy được, đổi nhà cung cấp LLM không phải sửa agent.
- Track 1: **agentify một website có sẵn**, tức biến web thường thành web có agent.

**Tiêu chí chấm:** Kỹ thuật · Thiết kế · Tác động · Ý tưởng

---

## 2. 🧩 Sản phẩm cần build

### Tổng quan
Một (hoặc nhiều) **website tĩnh đã được agentify**:
- Trên web có **khung chat agent**: khách hỏi, agent trả lời bằng dữ liệu thật của web và làm thao tác trên web (thêm giỏ hàng, đặt chỗ…).
- Agent của site này **mượn được agent của site khác** để trả lời những câu nằm ngoài khả năng của nó.

### Một agent gồm
| Thành phần | Ví dụ | Vai trò |
|---|---|---|
| 🧠 instructions | "Bạn là lễ tân homestay, chỉ dùng dữ liệu từ website_*" | Vai trò, luật lệ |
| 🖐 site actions (`website_*`) | `website_check_rooms`, `website_add_to_cart` | Hàm JS của web, có schema. Thao tác ghi phải được khách bấm xác nhận |
| 📇 tools | agent nội bộ / URL mạng agent site khác / MCP server | Những thứ agent được phép gọi |

### Nên chạy như thế nào
1. Khách vào site A → **trình duyệt** tải hồ sơ agent của A về và chạy. **Không có server.**
2. Agent của A dùng site actions để lấy dữ liệu thật và thao tác trên web.
3. Câu hỏi ngoài phạm vi → tra danh bạ (`links.json`) → **hỏi khách có đồng ý liên hệ site B không** → tải hồ sơ agent của B → **chạy ngay trong trình duyệt của khách**, bằng key và model của A.
4. Site B **không nhận được key** của khách và không đổi được model.
5. (Mở rộng) Gọi action trên site B qua `bridge/`, ví dụ đặt tour từ site homestay.

> 💡 Ví von: site A **xin công thức** của site B về **nấu trong bếp nhà mình**, chứ không gọi B nấu hộ.

### LLM
- Gọi theo chuẩn OpenAI `/chat/completions`. Dùng được **OpenAI, OpenRouter, LiteLLM, Otari**. Anthropic chỉ được nếu tổ chức cho gọi từ trình duyệt. Ollama chỉ để test local. Gemini thì đi qua OpenRouter.
- 2 chế độ: **model mặc định của site** (site trả tiền) và/hoặc **BYOK** (khách tự nhập key).
- Example trong repo mặc định dùng Otari + `alibaba/qwen3.8-flash`. Otari free credit cho 100 người đăng ký đầu.

---

## 3. 📐 Spec yêu cầu (MVP Profile 0.3)

**Luật bắt buộc duy nhất:** tuân thủ MVP spec. Ban tổ chức sẽ đưa **script kiểm tra** vào repo trước deadline. Mọi công cụ khác (Neuro SAN Studio, Otari, NANDA) đều **tuỳ chọn**.

### 3 nguyên tắc
1. **Portable network:** mạng agent theo chuẩn **Neuro SAN HOCON**, publish ở dạng JSON đã resolve (không include, không biến môi trường). Public hoàn toàn.
2. **Browser execution:** trình duyệt chạy agent bằng JavaScript (runtime nsDeploy), có kiểm tra hợp lệ, giới hạn số bước và báo lỗi rõ ràng.
3. **Pluggable inference:** model mặc định và/hoặc BYOK. Key chỉ gửi tới router LLM, không bao giờ gửi tới site đối tác.

### Bảo mật bắt buộc
- Agent của site khác bị coi là **không đáng tin** (có thể chứa prompt injection).
- **Hỏi khách trước** khi liên hệ domain lạ.
- **Runtime xác nhận** thao tác ghi, model không tự xác nhận được.
- **Dữ liệu riêng (sly_data)** mặc định không sang site khác, trừ trường được ghi rõ là cho phép.
- Lỗi phải báo là lỗi. Timeout giữa chừng lúc đang ghi phải báo **"không rõ kết quả"**.

### ✅ Checklist chấm (spec mục 6)
- [ ] Đăng mạng **≥ 2 agent** + manifest trên host HTTPS
- [ ] Chạy bằng **model mặc định** của site (+ BYOK nếu có)
- [ ] Gọi agent nội bộ + **≥ 1 tool có dữ liệu thật** (MCP hoặc site action)
- [ ] Khách đồng ý → tải **đúng tên mạng từ domain thứ 2**, chạy local
- [ ] Chứng minh site 2 **không nhận key** và không đổi được router
- [ ] Chứng minh **dữ liệu riêng không lọt** sang site đối tác
- [ ] **Báo lỗi rõ ràng** khi: mạng sai, gọi vòng tròn, vượt giới hạn, domain bị chặn

### Phần mở rộng (ghi điểm)
- **CRUSE:** agent hiện form, bảng, biểu đồ ngay trong chat
- **Cross-site actions:** gọi action của site khác qua bridge
- **WebLLM:** model chạy ngay trong trình duyệt, không cần key
- Commerce/negotiation, A2A, mobile…

---

## 4. 📦 Các file cần có và cần nộp

### File public trên mỗi site (build tự sinh)
`.hocon` (mình viết) → `build_network.mjs` (skill `agentify-website`, Node ≥ 22) → up cùng web lên GitHub Pages

| File | Bắt buộc | Vai trò |
|---|---|---|
| `agent-manifest.json` | ✅ | **Biển hiệu**: tên mạng, agent tiếp khách (`front_man`), vị trí file mạng, router, chính sách đối tác |
| `<tên>.network.json` | ✅ | **Não**: định nghĩa agent dạng public để site khác tải về chạy |
| `links.json` | ✅ | **Danh bạ**: bí danh → URL mạng agent của site đối tác |
| `runtime/` | ✅ | Bộ chạy agent trên trình duyệt (copy vào, không sửa) |
| `bridge/` | Mở rộng | Cửa để site khác gọi action của mình |
| `.well-known/`, `agent-mcp.json` | Tuỳ chọn | Metadata để khám phá |

Hosting: **HTTPS + bật CORS** cho các file public (GitHub Pages ổn).

### Bài nộp trên Devpost (theo trang Overview, đọc 15/12/2026)
Ai được thi: đủ tuổi trưởng thành ở nước mình sống; mọi quốc gia "trừ các ngoại lệ thông thường" (danh sách cụ thể nằm ở trang Rules, chưa đọc). Giải: **$10.000** tiền mặt ($5k / $3k / $2k) + credit Mozilla Otari. Deadline 11/01/2027 23:00 giờ VN.

- [ ] **URL site public**, trong đó có: file `.json` mô tả mạng agent đúng spec; file `runtime` chạy mạng trên trình duyệt; giao diện để người hoặc agent nói chuyện với mạng; (tuỳ chọn) chỗ cấu hình LLM và key. Mạng agent phải làm việc được với website, và có thể với site khác.
- [ ] **Mô tả** tính năng và cách hoạt động
- [ ] **Video < 2 phút** (giám khảo không phải xem quá 2 phút): quay dự án chạy trên trình duyệt; **chính mình giải thích, không dùng giọng AI**; đăng public trên YouTube; **không có thương hiệu của bên thứ ba, nhạc hay tư liệu có bản quyền** nếu chưa được phép
- [ ] **Ảnh chụp màn hình**
- [ ] Nếu dùng **Mozilla Otari**: email tài khoản Otari + 1–2 câu về một vấn đề gặp phải khi dùng Otari và cách cải thiện
- [ ] (Khuyến khích) Công cụ hoặc dịch vụ mình làm ra và chia sẻ cho cộng đồng: được tính vào tiêu chí Potential Impact
- Mọi thứ làm ra là **mã nguồn mở** → repo public, có file LICENSE

**Tiêu chí chấm:** Technological Implementation (dùng spec tốt đến đâu) · Design (sản phẩm hoàn chỉnh, không chỉ là bản thử kỹ thuật) · Potential Impact (giải quyết vấn đề thật cho người dùng thật, có công cụ chia sẻ) · Quality of the Idea (sáng tạo, hiểu vấn đề).

### Luật chính thức (trang Rules, đọc 15/12/2026): những điểm ảnh hưởng tới mình
- **Việt Nam được thi.** Bị loại chỉ gồm Brazil, Quebec, Russia, Crimea, Cuba, Iran, North Korea và các nước bị OFAC cấm vận toàn diện. Nhân viên (và người nhà) của Cognizant hoặc đối tác (Mozilla, MIT, AWS/Amazon, UT Austin, AI Commons, kể cả công ty con) chỉ được tranh **Employee Prize**.
- **Vòng 1 là đạt/trượt**: site có đúng chuẩn spec không (bản spec tính **từ đầu kỳ nộp bài, 11/11/2026**). Trượt là không được chấm tiếp. **Vòng 2**: 4 tiêu chí **trọng số bằng nhau**; hoà điểm thì so lần lượt theo thứ tự Technological Implementation → Design → Potential Impact → Quality of the Idea.
- **Site phải public, chạy ổn định trên trình duyệt hiện tại, đúng như video và mô tả**, và **miễn phí, không giới hạn cho giám khảo đến hết kỳ chấm: 18/01/2027 17:00 PT = 19/01/2027 08:00 giờ VN**. Vậy site và proxy model mặc định phải sống và còn tiền tới lúc đó; giám khảo không phải tự nhập key.
- **Dự án phải mới làm** (hoặc cập nhật đáng kể) trong kỳ nộp bài: repo bắt đầu 08/12, đạt.
- **Dùng mã nguồn mở được** (ví dụ runtime của cuộc thi) nếu tuân thủ giấy phép và **làm thêm** chứ không chỉ copy.
- **API và dữ liệu bên thứ ba phải được phép dùng theo điều khoản**: OSM (ODbL), Wikivoyage (CC BY-SA), Wikimedia Commons, Open-Meteo (CC BY 4.0) đều phải ghi nguồn.
- **Bài nộp phải là của mình, mình sở hữu, không vi phạm bản quyền hay thương hiệu.** Video **không có thương hiệu bên thứ ba**, nhạc hay tư liệu có bản quyền nếu chưa được phép. Lúc nhận giải có **xác minh danh tính và vai trò** của mình trong việc làm ra dự án, nên mình phải hiểu và giải thích được mọi phần.
- **Mọi tài liệu nộp bằng tiếng Anh** (hoặc kèm bản dịch tiếng Anh): mô tả, video, hướng dẫn test.
- Quyền sở hữu vẫn là của mình. Cognizant được dùng bài để chấm, và được dùng tên, hình, giọng của mình để quảng bá trong 3 năm.
- Mỗi bài chỉ được tối đa 1 giải. Người ở ngoài Mỹ phải điền **W-8BEN**; tự chịu phí chuyển tiền và thuế.
- Hết hạn nộp thì không sửa được bài, trừ khi ban tổ chức cho gỡ nội dung vi phạm.


---

## 5. 💡 Ý tưởng hiện tại của nhóm: Hanoi Travel Agent Network

### Concept
Mạng agent du lịch Hà Nội gồm **3 site của 3 "doanh nghiệp" khác nhau**. Khách chat ở bất kỳ site nào cũng được phục vụ trọn gói: chỗ ở, tour, ăn uống.

| Site | Mạng agent | Site actions (dự kiến) | Tương ứng example trong repo |
|---|---|---|---|
| 🏨 Homestay Phố Cổ | `le_tan` (front) + `phong` | check phòng trống, đặt phòng (demo) | Tidewhistle Guesthouse |
| 🚶 Hanoi Tours | `hanoi_tours` | xem tour, đặt tour | Harbor Tours |
| 🍜 Quán ăn / cafe | `quan_an` | xem menu, đặt bàn | Little Oven Pizza |

### Kịch bản demo
> "Cho t phòng 2 đêm ở phố cổ, tối thứ 7 có food tour nào không? Đặt luôn."

1. Homestay check phòng (site action) → còn phòng Deluxe
2. Hỏi khách đồng ý → tải mạng `hanoi_tours` từ domain khác → gợi ý Street Food Tour 18h
3. (Mở rộng) Đặt tour qua bridge, hiện màn hình xác nhận
4. Hiện form/bảng lịch trình bằng CRUSE
5. Quay tab DevTools: key không sang site tour + thử các trường hợp lỗi

### Câu hỏi còn mở (đã chốt)
- [x] Model: có cả hai. Mặc định site trả tiền qua proxy Cloudflare Worker (giám khảo dùng miễn phí, không cần key), và BYOK cho khách tự nhập key. Xem [architecture.md](architecture.md) mục 5.
- [x] Phần mở rộng: CRUSE (16/12).
- [x] Đã đọc trang luật Devpost (15–16/12), tóm tắt ở mục 4 phía trên.

### Lộ trình
Lịch chi tiết và việc từng ngày: [schedule.md](schedule.md). Mục tiêu nộp ≤ 05/01, deadline 11/01.

## 6. 🥊 Đối thủ và điểm khác biệt (soát 19/12/2026)

Nguồn: `docs/agentic_websites.md` trong repo cuộc thi (commit `b33d11b`, 18/12), danh bạ các site
đã theo Open Agentic Web, khoảng 190 dòng. Phần lớn là bài của các đội đang thi. Soát lại trước khi
viết bài nộp (03/01).

### Cùng mảng du lịch
| Site | Làm gì | Giống / khác mình |
|---|---|---|
| **Trip Relay** (`pham-canh.github.io/trip-relay`) | 2 site du lịch ở 2 origin: đặt vé máy bay, rồi trợ lý hãng bay hỏi khách sạn sau thẻ đồng ý ghi rõ origin và yêu cầu | Rất giống phần mượn chéo của mình. Có vẻ cũng là đội Việt Nam |
| **TripSteward Concierge** (`pnrs.is-a.dev/tripsteward`) | Trợ lý du lịch: đặt phòng khách sạn (HarborView, dữ liệu mẫu), soát lịch bay, lịch trình, ngân sách | Một trợ lý làm hết, khách sạn hư cấu |
| **FlightRights** | Tư vấn bồi thường chuyến bay, chạy hoàn toàn trong trình duyệt | Khác mảng, không cạnh tranh trực tiếp |
| **Hitokoto** (`promptbiblejp.github.io/hitokoto`) | Sổ câu tiếng Nhật cho khách du lịch, gia sư chỉ dùng câu đã kiểm | Khác mảng; ứng viên để mượn chéo |

### Xu hướng chung
- Nhiều đội làm **bảo mật và độ tin cậy**: ký và kiểm manifest, tường lửa sly_data, cổng xác
  nhận trước khi ghi, chấm độ đúng spec, kiểm tra đối tác trước khi gọi. Giám khảo sẽ để ý mảng
  này, nên video phải cho thấy rõ: hộp xác nhận trước khi đặt hoặc lưu, mã đặt chỗ không lọt vào
  model (sly_data), thẻ hỏi đồng ý trước khi gọi site khác.
- Nhiều site ghi "callable by peers": chia sẻ action đọc qua bridge cho đội khác gọi.

### Điểm khác biệt của mình (dùng khi viết bài nộp và quay video)
1. **Dữ liệu thật, có nguồn:** 2.321 quán ăn thật (OpenStreetMap + Wikivoyage, đã soát bỏ quán
   chưa xác nhận, chuẩn hoá địa chỉ), 15 điểm tham quan thật, thời tiết thật (Open-Meteo). Các bài
   du lịch khác dùng khách sạn, chuyến bay hư cấu.
2. **Một thành phố cụ thể:** Hà Nội, tên phố tiếng Việt, giờ mở cửa, khoảng cách đi bộ từ vị trí
   thật của khách ("Near me").
3. **Ba site, ba origin, mượn chéo nhiều chiều:** Stays → Eats, Stays → Footsteps, Footsteps → Eats,
   Eats → Footsteps, không chỉ một chiều giữa hai site.
4. **Trung thực về dữ liệu:** thiếu thì agent nói "chưa rõ", không đoán giờ mở cửa; quán thật thì
   không giả vờ đặt bàn mà "lưu vào lịch trình".

### Việc nên làm
- Sau khi deploy (giai đoạn 5): gửi PR thêm 3 site vào `docs/agentic_websites.md` để đội khác tìm
  thấy và gọi được.
- Nếu còn thời gian: cho một agent gọi mạng của một đội khác (ví dụ Hitokoto), để chứng minh tính
  "open web" thật, không chỉ giữa các site của mình.
