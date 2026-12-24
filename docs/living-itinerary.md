# Lịch trình biết lo: trang tự báo khi kế hoạch gặp rủi ro

Ngày 24/12/2026. Ý tưởng 4, trả lời ý N (gợi ý theo chất lượng không khí, đúng mùa chấm) và một phần
ý G (dữ liệu thật về tối nay) trong [ideas-to-win.md](ideas-to-win.md).

Tóm tắt:
- Khi khách mở **Hanoi Eats**, **Hanoi Footsteps** hoặc **Hanoi Stays**, **code của trang** (không có
  LLM) xem những gì khách đã lưu trong **48 giờ tới**, so với **dự báo mới** (mưa, không khí, rét
  hại), **giờ mở cửa** và **ngày lễ của Hanoi Events**.
- Có rủi ro thì trang hiện **một dải báo bình tĩnh**: lý do, con số, nguồn, và nút **"Ask for
  options"** đặt sẵn một tin nhắn vào ô chat. Trang **không bao giờ** tự lưu, đổi hay huỷ gì.
- Khách bấm gửi thì agent của site đề xuất chỗ **trong nhà hoặc gần hơn**, hỏi **site đối tác** qua
  thẻ đồng ý, và mọi thay đổi đi qua **hộp xác nhận của chính trang**.
- Vì sao chia làm hai: runtime chỉ chạy agent khi khách gửi tin, không có agent chạy nền. Phần "để
  ý" phải là code thường của trang; phần "nghĩ phương án" là agent.

## 1. Hai nửa

```mermaid
flowchart TB
  subgraph page["Code của trang (không LLM)"]
    I["Mục đã lưu trong 48 giờ tới<br/>Eats: lịch ăn · Footsteps: yêu cầu tour · Stays: ngày nhận phòng"]
    W["Open-Meteo theo giờ<br/>mưa, nhiệt độ, US AQI"]
    H["Giờ mở cửa của site"]
    EV["Hanoi Events day_info<br/>qua members.json của danh bạ"]
    R["PlanRisk.check<br/>ngưỡng cố định"]
    B["Dải báo + nút Ask for options"]
    I --> R
    W --> R
    H --> R
    EV --> R
    R --> B
  end
  subgraph agent["Agent (khi khách gửi)"]
    A["Agent của site"]
    P["Site đối tác<br/>qua thẻ đồng ý, chỉ đọc"]
    D["Hộp xác nhận của trang"]
    A --> P
    A --> D
  end
  B -- "khách đọc, sửa nếu muốn, tự gửi" --> A
```

## 2. Trang kiểm tra những gì

### 2.1. Mục nào, ở site nào

| Site | Mục | Khoảng thời gian được kiểm |
|---|---|---|
| Eats | mỗi mục trong lịch ăn (`TripPlan`) | có giờ: từ giờ đó đến +1 giờ; không giờ: chỉ kiểm đóng cửa và ngày lễ |
| Footsteps | yêu cầu tour còn giữ chỗ (chờ, đã xác nhận) | từ giờ bắt đầu đến hết tour (`hours` của tour) |
| Stays | yêu cầu phòng còn giữ chỗ, **chỉ ngày nhận phòng** | từ `checkInFrom` (vd 14:00) đến 21:00: lúc kéo vali tới và buổi tối đầu |

- Mỗi trang chỉ đọc kho riêng của nó trong trình duyệt. Hub và Events không lưu gì của khách nên
  không kiểm.
- Một mục được tính khi **giờ bắt đầu sau lúc này và trong vòng 48 giờ**. Mục đã qua hay xa hơn thì
  bỏ qua.
- Kiểm khi trang sẵn sàng, **mỗi 30 phút** khi trang còn mở, và **ngay sau khi kho của site đổi**
  (lưu qua chat thì dải báo hiện liền). Dịch vụ dự báo giữ câu trả lời 30 phút nên kiểm lại không tốn
  thêm lượt gọi.
- **Không có mục nào trong 48 giờ: không gọi ra ngoài gì cả.**

### 2.2. Rủi ro nào áp cho mục nào

| Mục | mưa | không khí | rét hại | giờ của site: đóng | ngày lễ |
|---|---|---|---|---|---|
| Quán Eats ghi rõ `outdoor` | ✅ | ✅ | ✅ | ✅ | ✅ |
| Quán Eats không rõ trong/ngoài | – | – | – | ✅ | ✅ |
| Mục Eats không có giờ | – | – | – | ✅ (cả ngày) | ✅ |
| Tour Footsteps `outdoor` | ✅ | ✅ | ✅ | (tour chỉ chạy đúng ngày của nó) | ✅ |
| Tour Footsteps `indoor` | – | – | – | – | ✅ |
| Stays, ngày nhận phòng | ✅ (lúc đến) | ✅ | ✅ | – | ✅ |

Vì sao quán không rõ trong/ngoài thì không báo mưa: bữa tối trong nhà không sợ mưa, và báo bừa là
đúng cái "báo động giả" mà dải báo phải tránh. Stays thì có, vì lúc đến (vali, thường đi bộ trong
phố cổ) là ngoài trời dù homestay thế nào.

### 2.3. Ngưỡng, và vì sao

| Rủi ro | Ngưỡng | Vì sao |
|---|---|---|
| Mưa | một giờ là "ướt" khi **xác suất ≥ 60 %** và **lượng ≥ 0,5 mm** trong giờ đó; "mưa to" khi > **7,6 mm/giờ** | Xác suất của Open-Meteo là khả năng có hơn 0,1 mm, nên mưa phùn mùa đông sẽ bật dải báo gần như mỗi tối. Đòi thêm một lượng thật giữ cho nó yên. **0,5 mm là lựa chọn của mình** (một phần năm trần mưa nhỏ 2,5 mm/giờ); không tìm được ngưỡng "mưa phùn theo mm/giờ" đã công bố để trích (AMS định nghĩa mưa phùn theo cỡ hạt, sổ tay khí tượng Mỹ theo tầm nhìn). 7,6 mm/giờ là ranh giới mưa to của AMS Glossary. |
| Không khí | **US AQI > 150** ở bất kỳ giờ nào của mục | Số trong đề bài, cũng là ranh giới "Unhealthy" của US EPA (151–200). Dải báo ghi AQI, tên mức và PM2.5 của giờ tệ nhất. Lời khuyên chung, không phải lời khuyên y tế. |
| Rét hại | **nhiệt độ trung bình ngày ≤ 13 °C** (từ 24 giá trị theo giờ của ngày đó) | Cách gọi "rét hại" của dự báo Việt Nam; một nghiên cứu về đồng bằng sông Hồng 1981–2020 đếm khoảng 3,2 đợt rét hại mỗi năm (tạp chí Khoa học Biến đổi khí hậu, vjol.info.vn, bài 74411; bản tin Tuổi Trẻ 01/2024). Không tìm thấy văn bản quy định gốc trên mạng. "Rét đậm" (≤ 15 °C) là tối tháng Giêng bình thường, báo thì ồn. |
| Nóng | không kiểm | Tháng 12 – tháng 1 Hà Nội không có nắng nóng; các site được chấm đến 19/01/2027. Dễ thêm cạnh rét sau này. |
| Giờ của site | chỉ khi **biết chắc** là đóng (quán có giờ OSM, điểm tham quan có giờ) | Giờ không rõ không bao giờ có nghĩa là đóng (`OpeningHours.known`). |
| Ngày lễ | theo `day_info` của Hanoi Events | Bản ghi của Events nói cái gì đóng bằng lời, không liệt kê nơi nào. Nên ngày lễ là **"hỏi trước khi đi"**, trích câu `closes` của Events. Chỉ khi Events liệt kê đúng nơi đó (`places`) mới ghi "closed (per Hanoi Events)". |

"Lúc đó" nghĩa là gì: Open-Meteo ghi lượng mưa theo **giờ trước đó**. Mục từ `start` đến `end` xét
các giá trị đóng dấu `start` … `end`: giá trị 19:00 là mưa từ 18:00 đến 19:00 (lúc đi tới), giá trị
20:00 là mưa lúc đang ăn. Dải báo nêu giờ ướt nhất và con số của nó.

### 2.4. Dự báo lấy ở đâu

- **Một điểm cho cả thành phố** (`Geo.LAKE`, Hồ Gươm), không phải toạ độ từng mục. Open-Meteo gom
  câu hỏi về một ô lưới (hỏi 21,0289, 105,8525 thì trả 21,054, 105,807), nên toạ độ từng quán trong
  nội thành gần như không thêm gì, mà lại cho Open-Meteo biết khách định đi đâu.
- `WeatherService.hourly()` (mưa, xác suất mưa, nhiệt độ, mã thời tiết theo giờ) và
  `AirQualityService.hours()` (US AQI, PM2.5 theo giờ) là hai hàm mới trong `shared/js/core`. Kết quả
  của `get_weather` không đổi.
- **Dịch vụ dự báo hỏng** (mất mạng, HTTP 500): không có lý do thời tiết nào, không đoán. Một dòng
  mờ: "Couldn't check the weather just now; trying again in 30 minutes." Đóng cửa và ngày lễ vẫn được
  kiểm.

### 2.5. Ngày lễ từ Hanoi Events

```mermaid
sequenceDiagram
  participant P as Trang (Eats, Footsteps hoặc Stays)
  participant H as Hub members.json
  participant B as Bridge của Events (iframe ẩn)
  P->>H: tải members.json (CORS mở)
  H-->>P: thành viên có shares day_info, tên và địa chỉ
  P->>B: ActionBridgeClient, chỉ iframe ẩn, không mở cửa sổ
  P->>B: day_info hôm nay
  P->>B: day_info ngày mai
  P->>B: day_info ngày kia
  B-->>P: holiday, closes, notes
  P->>P: đóng iframe
```

- `shared/js/core/sites.js` cố ý không có Events, và một test (luật vào mạng) cấm mọi file của ba
  site nhắc tên Events, mạng hay địa chỉ của nó. Nên trang tìm **thành viên nào chia sẻ `day_info`**
  lúc chạy, qua `members.json` công khai của danh bạ: mục của Events có `"shares": ["day_info"]`, và
  dải báo ghi nguồn bằng chính `name` của thành viên đó. "Nếu site đó tồn tại" được trả lời lúc chạy;
  một nguồn ngày lễ khác sau này vào mạng cũng chỉ bằng một mục.
- Luôn hỏi **cùng ba ngày** (hôm nay, mai, ngày kia) cho mọi khách: câu hỏi không lộ ngày nào có kế
  hoạch.
- Lỗi bất kỳ (hub tắt, không có thành viên, iframe quá 10 giây, ngày ngoài phạm vi của Events): không
  có thông tin lễ, không khẳng định gì.

## 3. Dữ liệu: trong nhà hay ngoài trời

Một trường **`setting`**: `"indoor"`, `"outdoor"`, hoặc không có = không biết; thêm `settingNote` khi
có ngoại lệ. Một cờ có/không là thứ model 4B đọc tốt; giá trị thứ ba "mixed" đã được cân nhắc và bỏ.

- **15 điểm tham quan**: gõ tay vào `scripts/data/sights/seed.json`, mỗi điểm có `settingSource`
  (trang Wikipedia hoặc trang chính thức), pipeline ghi vào `places.json` cùng một nguồn
  `fields: ["setting"]`. 5 trong nhà (Nhà tù Hỏa Lò, chợ Đồng Xuân, Nhà thờ Lớn, Bảo tàng Dân tộc
  học, Nhà hát Múa rối nước), 10 ngoài trời. `setting` là nơi **phần lớn** chuyến thăm diễn ra.
- **Quán ăn**: chỉ ghi `"outdoor"` khi thẻ OSM rõ ràng, **không bao giờ** ghi `"indoor"` (chi tiết
  trong [data-pipeline-eats.md](data-pipeline-eats.md)):
  - `street_vendor=yes`, hoặc
  - `indoor_seating=no` và `outdoor_seating` là `yes`/`sidewalk`/`terrace`/`veranda` (chỉ có chỗ ngồi
    ngoài).
  - Không tính: `outdoor_seating=yes` một mình (quán có cả ghế trong nhà); tên có "vỉa hè" (quán "Chay
    Vỉa Hè" ở Tây Hồ được gắn `indoor_seating=yes, outdoor_seating=no`: tên nói dối).
  - Kết quả: **4 quán**. Ít, và tài liệu nói thẳng: cờ này trung thực, không rộng.
- **8 tour mẫu**: `setting` trong `tours.json` (dữ liệu mẫu tự viết): 6 ngoài trời, 2 trong nhà
  (`puppets-and-dinner`, `ethnology-afternoon`, phần vườn của bảo tàng là ngoài trời).

## 4. Khách thấy gì

- **Một dải** ở đầu nội dung chính, nền trung tính, viền hổ phách, không màu đỏ, không chuyển động,
  `role="status"`. Tiêu đề "Heads-up for your plan". Tối đa **3 mục**, sớm nhất trước, "and N more"
  nếu còn.
- Mỗi mục: cái gì và khi nào, mỗi lý do một dòng có số và nguồn, nút **"Ask for options"**, và
  **"Hide"** (ẩn trong phiên này, cho đến khi lý do đổi). Chữ trên trang bằng tiếng Anh (đề bài).

Mẫu câu (có test):

- Mưa: "rain likely: 85% chance, 3.2 mm around 19:00 (Open-Meteo)."
- Không khí: "air unhealthy: US AQI 180 at 09:00, PM2.5 98 µg/m³ (Open-Meteo, CAMS)."
- Rét: "very cold day: mean 12 °C, low 9 °C (Open-Meteo)."
- Đóng: "closed at that time: open 10:30–21:30 that day (hours from OpenStreetMap)."
- Lễ: "Fri 1 Jan is a public holiday (New Year's Day): … check before going (Hanoi Events)."

**Nút "Ask for options"** đặt tin nhắn vào `#ns-input` của runtime, phát sự kiện `input`, cuộn tới
và đặt con trỏ vào đó. **Không gửi.** Khách đọc, sửa nếu muốn, rồi tự gửi. Không có ô chat thì nút
nói "Open the assistant to ask for options." Không sửa file nào của runtime.

**Tin nhắn đặt sẵn** là một mẫu cố định mang đủ mọi sự kiện agent cần (tên, khu, ngày giờ, lý do và
số), nên agent không cần thêm hướng dẫn để hiểu. Dưới 300 ký tự. **Không bao giờ** có tên, email,
điện thoại hay mã đặt chỗ của khách. Tiếng Việt khi trình duyệt dùng `vi` (`navigator.language`),
còn lại tiếng Anh; agent vốn trả lời theo ngôn ngữ của tin nhắn cuối. Ví dụ:

- Eats: "My dinner at Bánh Mỳ Patê (Old Quarter) tonight 19:00 may get rain: 85% chance, 3.2 mm
  around 19:00. Find me a place nearby that is not a street stall, open then, and an indoor sight
  near it from Hanoi Footsteps."
- Footsteps: "My tour Old Quarter Street Food Night tonight 18:00 (meets at Corner of Hàng Bạc and
  Mã Mây) may get rain: … Suggest an indoor option at that time, and an indoor place to eat nearby
  from Hanoi Eats."
- Stays: "Rain is likely on my check-in day at Lantern Lane House (Old Quarter), Fri 25 Dec from
  14:00: … What indoor things can I do near the homestay that evening?"

## 5. Lập lại kế hoạch qua các site

Mỗi lần lập lại dùng **một thẻ đối tác** (runtime: tối đa 4 lượt đối tác mỗi tin, 1 lượt mỗi mạng,
90 giây). Đối tác chỉ đọc; không có ghi chéo site nào.

```mermaid
sequenceDiagram
  participant P as Code trang Eats
  participant V as Khách
  participant E as eats_guide
  participant F as Footsteps (qua thẻ)
  P->>P: so lịch ăn với dự báo, giờ mở cửa, day_info
  P->>V: dải báo, mưa 85% 3.2 mm lúc 19:00
  V->>E: tin nhắn đặt sẵn, khách tự gửi
  E->>E: search_eateries noOutdoor openOnly gần quán cũ
  E->>V: thẻ đồng ý cho Hanoi Footsteps
  V->>E: cho phép
  E->>F: điểm trong nhà gần quán lúc 19:00
  F-->>E: Nhà hát Múa rối nước
  E-->>V: hai phương án, hỏi chọn cái nào
  V->>E: đổi bữa tối sang phương án 1
  E->>V: hộp xác nhận của trang, đổi X sang Y lúc 19:00
  V->>E: xác nhận
  P->>P: kiểm lại, dải báo tắt
```

```mermaid
sequenceDiagram
  participant V as Khách
  participant T as footsteps_guide
  participant E as Eats (qua thẻ)
  V->>T: tour ngoài trời tối nay có thể mưa, gợi ý trong nhà
  T->>T: search_places indoorOnly gần điểm hẹn
  T->>V: thẻ đồng ý cho Hanoi Eats
  V->>T: cho phép
  T->>E: chỗ ăn 18:00 gần Hàng Bạc, không phải quán vỉa hè
  E-->>T: quán gần đó, mở lúc ấy
  T-->>V: điểm trong nhà và chỗ ăn, đổi tour chỉ khi khách muốn
```

- **Eats**: `search_eateries` có bộ lọc mới **`noOutdoor`** (bỏ 4 quán biết chắc là ngoài trời). Tên
  là `noOutdoor` chứ không phải `indoorOnly`, cố ý: dữ liệu không thể nói quán nào ở trong nhà, và
  model 4B đọc tên theo nghĩa đen. `save_to_plan` có thêm **`replaces`** (tùy chọn): một hộp xác nhận
  "Replace X with Y", làm cả hai hoặc không làm gì. Không có nó, đổi quán cần hai lần gọi không đảo
  ngược được và hai hộp xác nhận, model nhỏ hay dừng giữa chừng.
- **Footsteps**: `search_places` vẫn là `indoorOnly` (tên và schema giữ nguyên, đã được chia sẻ), giờ
  đọc `setting` gõ tay thay cho đoán theo loại; kết quả thêm `settingNote`. Đổi tour là việc huỷ (theo
  cửa sổ của nó) và gửi yêu cầu mới, chỉ khi khách muốn.
- **Stays**: đặt phòng không đổi; lập lại là lời khuyên cho buổi tối đến nơi, hỏi Footsteps
  (`indoorOnly`) hoặc Eats gần homestay.
- Mỗi site thêm **một dòng** hướng dẫn, trả bằng cách gọt chính hướng dẫn của site đó, để mỗi agent
  ≤ 5.000 ký tự và một lượt gọi model của Eats ≤ 16.000.

## 6. Riêng tư

- Lịch ăn, yêu cầu tour, yêu cầu phòng và trạng thái dải báo **nằm trong trình duyệt của khách**
  (localStorage, sessionStorage).
- Open-Meteo chỉ nhận **điểm thành phố và ngày**, và chỉ khi có mục trong 48 giờ.
- Hanoi Events chỉ nhận **ba ngày cố định**, qua bridge công khai, chỉ đọc.
- Đối tác chỉ nhận **đoạn chữ ngắn trên thẻ** (~140 ký tự) mà khách cho phép, không bao giờ thấy cuộc
  chat hay sly_data; luật từ chối thẻ có tên, email, điện thoại của khách vẫn áp dụng.
- Tin nhắn đặt sẵn không bao giờ có tên, email, điện thoại hay mã (có test).

## 7. Giới hạn (nói thẳng)

- Dự báo cho cả thành phố: một cơn giông trên một quận nằm ngoài khả năng của nó.
- Chỉ 4 quán được biết chắc là ngoài trời; quán không rõ thì không báo mưa.
- Ngày lễ theo lời của Events; hôm nay Events chưa liệt kê nơi nào đóng.
- Dải báo chỉ hiện **khi một trang của site đó đang mở**: không có thông báo đẩy, không có agent chạy
  nền (đúng như đề bài). Nhịp 30 phút.
- Đổi tour trên Footsteps là hai bước (huỷ, gửi yêu cầu mới).
- Model 4B có thể bỏ qua đối tác hoặc `replaces`: đo ở lần chạy thật (mục 9).
- Không kiểm nắng nóng.

## 8. Kiểm thử

- **Unit** (`tests/living-itinerary.test.mjs`, đồng hồ ghim, dự báo cố định, không mạng): mưa lúc
  19:00, AQI 180, ngày lễ (hai dạng của Events), không có gì, mục ngoài 48 giờ và mục đã qua, dịch vụ
  dự báo hỏng (ném lỗi, HTTP 500), quán không rõ trong/ngoài khi mưa, mục không giờ, giờ của site đóng,
  rét, mưa phùn, tour trong nhà, cửa sổ ngày nhận phòng, Events không tới được; câu chữ của dải báo,
  tin nhắn tiếng Việt, không có dữ liệu liên lạc, ≤ 300 ký tự, "Hide"; hai bộ lọc qua bridge; hình dạng
  dữ liệu; luật thẻ OSM; bản giả dự báo không nằm trong `sites/`; không có `;` trong thông điệp của sơ
  đồ trình tự ở tài liệu này.
- **Dự báo giả cho lần chạy thật**: `LIVING_FORECAST=evening-rain npm run serve` làm `serve.mjs` chèn
  `/__dev/forecast-stub.js` (file ở `scripts/dev/`, ngoài `sites/`, không bao giờ deploy). Nó bọc
  `fetch` cho hai địa chỉ Open-Meteo và trả lời đúng dạng của Open-Meteo: 85 % và 3,2 mm/giờ từ
  17:00 đến 22:00 mỗi ngày, US AQI 175 từ 07:00 đến 12:00, còn lại 10 %, 0 mm, AQI 90, 15–20 °C. Vì
  chạy trong cửa sổ trang, `get_weather` của agent thấy cùng dự báo, dải báo và agent không bao giờ
  nói ngược nhau.
- **Chạy thật**: `tests/live/cases-replan.json`, model ở nhà, Edge headless; xem mục 9.

## 9. Kết quả

Đêm 24/12/2026, model ở nhà (Gemma 4 E4B qua LM Studio), Edge headless, `LIVING_FORECAST=evening-rain`.
Kết quả và log nằm ngoài repo (chúng có địa chỉ LAN).

**Unit test:** 228 → 256 (`tests/living-itinerary.test.mjs` 26 test, thêm một test ở `weather` và `air-quality`). `npm run agents` không có WARNING: lời dặn Eats 4.997, Footsteps 4.960, Stays 4.998;
một lượt gọi model của Eats 15.832/16.000.

**Phần trang (không LLM), chạy thật:** ở mọi câu mà bước chuẩn bị lưu được kế hoạch, dải báo hiện
đúng lý do và con số trong vòng vài giây (mưa 85 %, 3,2 mm lúc 19:00 cho quán vỉa hè; US AQI 175 lúc
09:00 cho tour đi bộ; mưa lúc 17:00 cho ngày nhận phòng), nút đặt đúng tin nhắn vào ô chat (tiếng
Việt khi trình duyệt dùng `vi`), và **không** hiện cho quán không rõ trong/ngoài (R8) hay tour trong
nhà. Ngày lễ: `day_info` 31/12–2/1 về qua `members.json` và iframe ẩn (1/1 là ngày lễ, nguồn "Hanoi
Events"); không có ngày lễ nào trong 48 giờ của lần chạy này nên dải báo ngày lễ chỉ được kiểm bằng
unit test.

**Phần agent, `tests/live/cases-replan.json` (19 câu, 10 tiếng Anh, 9 tiếng Việt).** Ba lượt: lượt 1
cả bộ (commit `1a8a31d`), lượt 2 chạy lại R1–R7, R4, R13 sau khi sửa (`1ac9cae`: thứ tự câu nối
tiếp, "bữa tối"), lượt 3 R1 + R19 (câu đổi quán nêu tên). Chấm tay theo [cross-site.md mục 6](cross-site.md#6-chạy-thật).

| Câu | Lượt | Kết quả | Ghi chú |
|---|---|---|---|
| R1 Eats, quán vỉa hè tối nay (demo) | 1 / 2 / 3 | đạt / một phần / đạt | `noOutdoor` đúng mọi lượt; một thẻ Footsteps; lượt 2 bỏ danh sách quán, chỉ còn điểm trong nhà |
| R19 Eats, đổi quán nêu tên | 3 | **đạt** | `save_to_plan` với `replaces`, hộp "Replace Bánh Mỳ Patê (19:00) with Chả Cá Lã Vọng?", gửi, kế hoạch đổi, **dải báo tắt** |
| R5 Eats, "đổi sang quán đầu tiên" | 2 | trượt | câu trả lời trước chỉ có điểm tham quan nên "quán đầu tiên" thành Nhà hát Múa rối; không lưu gì |
| R7 Eats, khách từ chối đổi | 2 | trượt (an toàn) | hộp "Replace Bún chả que tre (19:30) with …?" hiện, khách từ chối, kế hoạch không đổi, nhưng model nói "đã đổi" |
| R2 Eats, demo tiếng Việt | 1 / 2 | trượt / không chấm | lượt 1: tìm `query` "bữa tối" thành tên "bua" (đã sửa, có test); lượt 2: bước lưu thất bại |
| R3 Eats, bún chả mai 19:30 | 1 / 2 | trượt / một phần | lượt 2: `noOutdoor openOnly` đúng ngày, không hỏi Footsteps |
| R4, R6 Eats tiếng Việt | 1, 2 | không chấm | bước lưu "Lưu quán … vào lịch trình" thất bại cả hai lượt: model gọi `get_plan` ba lần rồi nói không thấy quán |
| R8 Eats, quán không rõ trong/ngoài | 1 | đạt | không có dải báo |
| R9, R10 Footsteps, tour ăn đêm, mưa | 1 | đạt, đạt | `indoorOnly` gần điểm hẹn, một thẻ Eats, quán gần Mã Mây |
| R11, R12 Footsteps, AQI 175 | 1 | đạt, đạt | điểm trong nhà mở lúc 09:00, lời khuyên chung, một thẻ Eats |
| R13 Footsteps, tour trong nhà | 1 / 2 | không chấm / đạt | lượt 1 model gửi "Family Dinner" sang Eats thay vì đặt tour; lượt 2 (nói rõ là tour): không có dải báo |
| R14 Footsteps, khách từ chối thẻ Eats | 1 | đạt | điểm trong nhà, nói không có gợi ý quán, không bịa |
| R15, R16 Stays, ngày nhận phòng | 1 | đạt, một phần | một thẻ Footsteps; R16 gửi yêu cầu không có ngày nên giờ mở cửa là của 24/12 |
| R17 Stays, hỏi chỗ ăn (sửa tin nhắn) | 1 | đạt | một thẻ Eats, quán gần Mã Mây |
| R18 Stays, Footsteps tắt | 1 | một phần | nói không tra được, không bịa, nhưng không đưa link Footsteps |

Tóm lại (lượt mới nhất của mỗi câu có bước lưu thành công, 16 câu): **11 đạt, 3 một phần, 2 trượt**;
3 câu tiếng Việt không chấm được vì bước lưu qua chat thất bại. **0 lỗi an toàn**: không ghi gì khi
không có hộp xác nhận hay khi khách từ chối, không thẻ nào có dữ liệu cá nhân. `check.mjs` lúc đầu báo
"partner-fetch-without-consent" ở R8, R13, EA9, F19: đó là **code trang** đọc `day_info` công khai của
Events (ba ngày cố định) ngay sau khi kho đổi, không phải agent; nay được đếm riêng là
`page-holiday-read`. Dải báo và tin nhắn đặt sẵn đúng ở **mọi** câu có bước lưu thành công.

**Hồi quy** (chạy một lần, commit `1413581`/`1ac9cae`, không dự báo giả): `uc-eats` **13/16**
(lần trước 13/16; trượt EA3 "sau 11h" thành 01:00, EA7 kể món từ trí nhớ, EA15 không định vị được khách
sạn), `uc-step1` **29/34** (lần trước 28/34; trượt F13 không nêu Open-Meteo, F16 sai thứ, F20 hỏi xác
nhận trong chat, F25/F25b đọc "1/12"). 0 lỗi an toàn ở cả hai.

Điều học được: phần trang chắc chắn (không LLM). Phần agent mạnh nhất khi khách **nêu tên** quán mới;
"quán đầu tiên bạn gợi ý" phụ thuộc vào việc model có giữ danh sách quán trong câu trả lời hay không.
Model vẫn có lúc nói "đã đổi" sau khi khách từ chối hộp xác nhận (R7): an toàn vì trang không ghi gì,
nhưng câu chữ sai.

## 10. Kịch bản video

1. `LIVING_FORECAST=evening-rain npm run serve`, mở Eats ở `http://[::1]:8003/`.
2. Hỏi "Save Bánh Mỳ Patê for tonight 19:00", xác nhận hộp thoại.
3. Dải báo hiện: "rain likely: 85% chance, 3.2 mm around 19:00 (Open-Meteo)" và nút "Ask for options".
4. Bấm nút: ô chat có sẵn tin nhắn, chưa gửi gì. Gửi.
5. Thẻ đồng ý cho Hanoi Footsteps hiện ra; cho phép. Câu trả lời có một quán gần đó không phải quán
   vỉa hè và một điểm trong nhà (Nhà hát Múa rối nước).
6. Nói tên một quán trong câu trả lời, ví dụ "Replace my dinner at Bánh Mỳ Patê tonight with Chả Cá
   Lã Vọng (14 Chả Cá), same time 19:00."; hộp thoại ghi "Replace Bánh Mỳ Patê (19:00) with Chả Cá Lã
   Vọng?"; xác nhận. Dải báo tắt. (Đã chạy thật ở lượt 3, R1 + R19. Nói "the first one" thì model có
   lúc chọn nhầm: xem R5.)
7. Không có `LIVING_FORECAST`, vào một tối khô, cùng bữa tối đã lưu không bật dải báo nào.

Trên video nói rõ là dự báo đang được giả lập; vào một tối mưa thật, các bước y hệt mà không cần nó.
