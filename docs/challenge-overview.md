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

### Bài nộp trên Devpost
- [ ] Link **site public** đang chạy
- [ ] **Mô tả** dự án
- [ ] **Video < 2 phút**, tự nói bằng giọng mình, up YouTube
- [ ] **Ảnh chụp màn hình**
- [ ] (Nên có) Link repo GitHub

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

### Câu hỏi còn mở
- [ ] Model mặc định (cần proxy giữ key, ví dụ Cloudflare Worker + giới hạn lượt) hay chỉ BYOK?
- [ ] Chọn 1 phần mở rộng nào: CRUSE hay cross-site booking?
- [ ] Chưa đọc trang luật trên Devpost (đọc xem có quy định gì thêm không)

### Lộ trình
| Thời gian | Việc |
|---|---|
| 09–10/12 | Chạy example pizza_agentified, hiểu cấu trúc file, chốt phạm vi MVP |
| 11–13/12 | Thiết kế mạng agent, dựng 3 site tĩnh |
| 14–17/12 | Viết network + site actions, nối 3 site |
| 18–20/12 | Deploy GitHub Pages, chạy `check_partner`, sửa lỗi |
| 21–27/12 | Viết mô tả, chụp ảnh, quay video |
| **≤ 05/01** | **Nộp bài** (để dư thời gian trước deadline 11/01) |
