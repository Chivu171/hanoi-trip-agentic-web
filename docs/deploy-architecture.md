# Kiến trúc deploy: 3 site, proxy LLM và data pipeline

Viết ngày 23/12/2026, sau lần deploy đầu. Tài liệu này trả lời 3 câu hỏi: mọi thứ chạy ở đâu, dữ
liệu đi đường nào, và vì sao chọn công nghệ này mà không chọn công nghệ kia.

Checklist từng bước deploy: [deploy.md](deploy.md). Kiến trúc agent: [architecture.md](architecture.md).
Ba site gọi nhau: [cross-site.md](cross-site.md).

## Mục lục

1. [Tóm tắt](#1-tóm-tắt)
2. [Sơ đồ deploy](#2-sơ-đồ-deploy)
3. [Một câu chat đi qua đâu](#3-một-câu-chat-đi-qua-đâu)
4. [Thành phần và nơi chạy](#4-thành-phần-và-nơi-chạy)
5. [Vì sao Cloudflare](#5-vì-sao-cloudflare)
6. [Proxy LLM và model](#6-proxy-llm-và-model)
7. [Deploy thế nào](#7-deploy-thế-nào)
8. [Data pipeline: dữ liệu đi đường nào](#8-data-pipeline-dữ-liệu-đi-đường-nào)
9. [Chạy pipeline hàng tuần (kế hoạch)](#9-chạy-pipeline-hàng-tuần-kế-hoạch)
10. [Vì sao GitHub Actions và vì sao lưu dữ liệu trong Git](#10-vì-sao-github-actions-và-vì-sao-lưu-dữ-liệu-trong-git)
11. [Khi lên production](#11-khi-lên-production)
12. [Còn phải làm](#12-còn-phải-làm)

## 1. Tóm tắt

- **Tất cả chạy trên Cloudflare**, gói miễn phí: 5 trang (hub, Stays, Footsteps, Eats, Events; Events từ 24/12) và 1 proxy
  LLM. Mỗi trang là một Worker chỉ phục vụ file tĩnh của nó, nên mỗi trang có **một origin riêng**.
- **Không có server ứng dụng, không có database.** Agent chạy trong trình duyệt của khách. Dữ liệu
  quán ăn, điểm tham quan, homestay là file JSON đi kèm trang. Đặt phòng, đặt tour, lịch trình lưu
  trong trình duyệt khách (`localStorage`).
- **Thứ duy nhất chạy phía server là proxy LLM**: nó giữ key OpenRouter trong secret, để key
  không bao giờ nằm trong trang.
- **Model:** `nvidia/nemotron-3-ultra-550b-a55b:free` qua OpenRouter. Bản chạy ở máy dùng LM Studio
  ở nhà, qua Tailscale.
- **Dữ liệu** được pipeline tạo ra, lưu trong **repo Git**, rồi được deploy lên Cloudflare cùng trang.
  Kế hoạch: GitHub Actions chạy pipeline mỗi tuần và mở Pull Request (mục 9, **chưa làm**).

| Trang | Địa chỉ |
|---|---|
| Hub | https://hanoi-trip.hanoi-trip-agentic-web.workers.dev |
| Hanoi Stays | https://hanoi-stays.hanoi-trip-agentic-web.workers.dev |
| Hanoi Footsteps | https://hanoi-footsteps.hanoi-trip-agentic-web.workers.dev |
| Hanoi Eats | https://hanoi-eats.hanoi-trip-agentic-web.workers.dev |
| Hanoi Events | https://hanoi-events.hanoi-trip-agentic-web.workers.dev |
| Proxy LLM | https://hanoi-trip-llm-proxy.hanoi-trip-agentic-web.workers.dev |

## 2. Sơ đồ deploy

```mermaid
flowchart TB
  subgraph Dev["Máy Mac (dev)"]
    Repo["Repo trên máy"]
    Deploy["scripts/deploy.sh"]
  end
  Origin["GitHub<br/>repo UI-dev, bản gốc"]

  subgraph CF["Cloudflare, gói miễn phí"]
    direction LR
    Hub["hanoi-trip<br/>hub"]
    Stays["hanoi-stays"]
    Foot["hanoi-footsteps"]
    Eats["hanoi-eats"]
    Events["hanoi-events"]
    Proxy["hanoi-trip-llm-proxy<br/>secret PROVIDER_KEY"]
  end

  subgraph Browser["Trình duyệt khách"]
    Page["Trang đang mở<br/>agent chạy ở đây"]
    Local["localStorage<br/>đặt chỗ, lịch trình"]
  end

  OR["OpenRouter<br/>Nemotron 3 Ultra"]
  OM["Open-Meteo<br/>thời tiết, không khí"]

  Repo -- "git push" --> Origin
  Deploy -- "wrangler deploy<br/>6 Worker" --> CF
  Page -- "1 tải trang và data JSON" --> Stays
  Page -- "2 câu hỏi, không kèm key" --> Proxy
  Proxy -- "gắn key" --> OR
  Page -- "3 sau thẻ xin phép" --> Foot
  Page -- "3 sau thẻ xin phép" --> Eats
  Page -- "4 gọi thẳng" --> OM
  Page --- Local
```

Sơ đồ vẽ khách đang ở trang Stays; ở trang khác cũng vậy. Số trên mũi tên là thứ tự:

1. Trình duyệt tải trang, runtime và file dữ liệu JSON của chính site đó.
2. Mỗi câu chat đi qua proxy. Proxy gắn key rồi gửi tới OpenRouter.
3. Khi cần site khác, khách bấm đồng ý trên thẻ xin phép, rồi trang đọc mạng agent của site kia.
4. Thời tiết và không khí lấy thẳng từ Open-Meteo, không cần key.

Mũi tên deploy chỉ chạy khi chủ repo đẩy bản mới, khách không bao giờ chạm tới máy Mac hay GitHub.

## 3. Một câu chat đi qua đâu

Ví dụ khách ở Stays hỏi "gần homestay có quán phở nào không?":

```mermaid
sequenceDiagram
  participant K as Khách
  participant S as Trang Stays (trình duyệt)
  participant P as Proxy LLM
  participant O as OpenRouter
  participant E as Site Eats

  K->>S: Gõ câu hỏi
  S->>P: Gửi đoạn chat, không có key
  P->>O: Gắn key, ép model, giới hạn độ dài
  O-->>P: Model muốn hỏi Hanoi Eats
  P-->>S: Trả về
  S->>K: Hiện thẻ xin phép hỏi Hanoi Eats
  K->>S: Bấm đồng ý
  S->>E: Tải mạng agent và bridge của Eats
  E-->>S: Danh sách quán phở, chỉ đọc
  S->>P: Gửi kết quả để model viết câu trả lời
  P->>O: Như trên
  O-->>S: Câu trả lời
  S->>K: Hiện câu trả lời
```

Agent của Eats chạy **trong trình duyệt của khách**, ngay trên trang Stays. Eats chỉ cho đọc,
không cho ghi, và dữ liệu riêng của khách (`sly_data`, ví dụ mã đặt phòng) không bao giờ sang
site khác.

## 4. Thành phần và nơi chạy

| Thành phần | Là gì | Chạy ở đâu | Cấu hình |
|---|---|---|---|
| 3 site + hub | HTML, JS, CSS, ảnh, `data/*.json`, file mạng agent | Cloudflare Workers static assets | `deploy/<site>.jsonc`, `sites/<site>/_headers` |
| Agent runtime | Code của cuộc thi, chạy agent và gọi chéo site | Trình duyệt khách | `sites/<site>/runtime/` (copy nguyên từ repo cuộc thi) |
| Proxy LLM | Worker giữ key, ép model, giới hạn lượt gọi | Cloudflare Workers | `llm-proxy/worker.js`, `llm-proxy/wrangler.jsonc` |
| Key OpenRouter | Secret `PROVIDER_KEY` | Cloudflare, **không** ở repo | `wrangler secret put PROVIDER_KEY` |
| Model | Nemotron 3 Ultra 550B (free) | OpenRouter, do NVIDIA host | `MODEL` trong `llm-proxy/wrangler.jsonc` |
| Thời tiết, không khí | Open-Meteo, không cần key | Trình duyệt gọi thẳng | `shared/js/core/weather.js`, `air-quality.js` |
| Đặt chỗ, lịch trình | Dữ liệu của khách | `localStorage` trình duyệt khách | |
| Dữ liệu quán, điểm tham quan | JSON tạo bởi pipeline | Repo Git, rồi Cloudflare | `npm run data`, `npm run data:sights` |

## 5. Vì sao Cloudflare

### Dự án cần gì

1. **3 site, mỗi site một origin riêng**, để chúng gọi chéo nhau và runtime biết khách đang ở site nào.
2. **Header riêng cho từng site**: CORS `*` cho file mạng agent, CSP cho `runtime/sandbox-worker.js`,
   không chặn `bridge/` trong iframe.
3. **Một chỗ chạy proxy và cất key**, luôn bật, không ngủ, vì ban giám khảo mở trang bất cứ lúc nào
   cho tới **19/01/2027 08:00**.
4. **Chờ LLM 10–30 giây** mà không bị cắt và không bị tính tiền thời gian chờ.
5. **Giới hạn lượt gọi theo IP**, để người lạ không dùng proxy làm AI miễn phí.
6. **Miễn phí** (chỉ trả tiền model).

### So sánh

| | GitHub Pages | Vercel | Fly.io | **Cloudflare** |
|---|---|---|---|---|
| Bản chất | Chỉ file tĩnh | File tĩnh + hàm serverless | Cả một server (container) | File tĩnh + Workers |
| (1) Origin riêng cho 3 site | ❌ chung `<user>.github.io` | ✅ `<project>.vercel.app` | ✅ `<app>.fly.dev` | ✅ `<worker>.<account>.workers.dev` |
| (2) Header riêng | ❌ | ✅ `vercel.json` | ✅ tự code | ✅ `_headers` |
| (3) Proxy, cất key | ❌ | ✅ | ✅ | ✅ |
| Không ngủ | ✅ | Có thể khởi động chậm | Máy ngủ khi rảnh, muốn luôn bật thì trả tiền | ✅ |
| (4) Chờ LLM lâu | — | Hàm gói miễn phí có giới hạn thời gian chạy | ✅ | ✅ chỉ tính thời gian CPU |
| (5) Giới hạn lượt gọi | — | Tự viết, thường cần thêm Redis | Tự viết | ✅ có sẵn (binding Rate Limiting) |
| (6) Miễn phí | ✅ | ✅ gói Hobby, **chỉ phi thương mại** | Tài khoản mới phải gắn thẻ, trả theo mức dùng | ✅ |

Giá và giới hạn của các bên đổi thường xuyên; bảng trên theo hiểu biết lúc viết (12/2026), nên xem
lại trang giá trước khi quyết lại.

**Kết luận:**

- **GitHub Pages** loại ngay: 3 site chung một origin và không có chỗ chạy proxy.
- **Vercel** làm được gần hết, là lựa chọn thứ hai. Thua ở: hàm miễn phí bị giới hạn thời gian chạy
  (câu trả lời LLM dài có thể bị cắt), phải tự viết giới hạn lượt gọi, và gói miễn phí không cho
  dùng thương mại.
- **Fly.io** thừa và tốn: cả một server trong khi dự án chỉ có file tĩnh và một proxy vài chục dòng.
  Hợp khi cần backend thật (database, tác vụ dài, websocket).
- **Cloudflare** có đủ 6 thứ trong một tài khoản, một công cụ (`wrangler`), miễn phí.

### Nhược điểm của Cloudflare

- Workers **không phải Node đầy đủ**: nhiều thư viện npm không chạy. Proxy không dùng thư viện nào.
- Gói miễn phí giới hạn **khoảng 10 ms CPU mỗi request**: đủ để chuyển tiếp, không đủ để tính nặng.
- Công cụ đổi nhanh: wrangler 4.177 đã gộp Pages vào Workers, và lệnh `pages project create` đã
  deploy nhầm cả thư mục repo ngày 23/12 (xem [deploy.md](deploy.md)).
- Cả 4 site chung đuôi `hanoi-trip-agentic-web.workers.dev`: mỗi site vẫn là một origin riêng, nhưng
  muốn domain khác hẳn nhau thì phải gắn domain riêng.

### Đã cân nhắc và bỏ

- **Hub + Stays trên GitHub Pages, Footsteps + Eats trên Cloudflare Pages** (bản 16/12): hai nơi
  quản lý, và GitHub Pages không đặt được header.
- **Cloudflare Pages** (sáng 23/12): wrangler mới đẩy người dùng sang Workers; chỉ còn dùng được
  bằng cờ `--force`, nên chọn Workers static assets.

## 6. Proxy LLM và model

### Vì sao phải có proxy

Agent chạy trong trình duyệt. Nếu trang gọi thẳng OpenRouter thì key phải nằm trong trang, và ai mở
DevTools cũng copy được. Checklist chấm có mục "key không lộ khi mở DevTools". Proxy giải quyết:
trang gọi proxy **không kèm key**, proxy gắn key từ secret rồi chuyển tiếp.

Luật của proxy (`llm-proxy/worker.js`):

- chỉ nhận yêu cầu từ 3 origin của mình (`ALLOWED_ORIGINS`), origin lạ bị trả 403;
- ép đúng một model (`MODEL`), người gọi không đổi được;
- 20 lượt gọi mỗi phút cho mỗi IP;
- giới hạn độ dài câu trả lời (`MAX_TOKENS`);
- `reasoning_effort: none` để model bỏ phần suy nghĩ, trả lời nhanh và rẻ hơn.

### Vì sao OpenRouter

Một key dùng được hàng trăm model, cả model miễn phí. Đổi model chỉ cần sửa `MODEL` rồi deploy lại
proxy. Khách muốn dùng key riêng thì nhập ở ⚙, key đó đi thẳng tới OpenRouter (`byok_router`),
không qua proxy.

### Vì sao Nemotron 3 Ultra

Ngày 23/12 thử 12 model miễn phí có gọi công cụ (tool calling), mỗi model 1 câu khó:

| Model | Kết quả |
|---|---|
| **Nemotron 3 Ultra 550B** | "gần t" → near me; "tối thứ 6 này 7h" → 25/12 19:00. 1,2–1,4 s. Không bị 429 |
| Nemotron 3.5 Lightning (dùng trước đó) | "tối 7h" thành 07:00; hay để món ăn vào ô tên quán |
| Gemma 4 31B, 26B; Particle | 429 (nhà cung cấp nghẽn) |
| GLM 5.3, Intellect-4, Flint | bắt buộc suy nghĩ (chậm), thử thêm thì cũng 429 |

Trên trang Eats, Ultra đạt 3/3 câu khó (8–23 s). Các model Nemotron do NVIDIA tự host nên không
bị nghẽn trong các lần thử.

### Vì sao bản deploy không dùng LM Studio ở nhà

- LM Studio chỉ mở trong Tailscale: trình duyệt của ban giám khảo không vào được.
- Trang `https` không được gọi `http` (trình duyệt chặn mixed content).
- Muốn người ngoài dùng được thì phải mở máy nhà ra internet, trái luật đã thống nhất, và máy phải
  bật liên tục tới 19/01.

Bản chạy ở máy (`npm run serve`) vẫn dùng LM Studio ở nhà: `scripts/serve.mjs` đổi `base_url` và
model khi phục vụ, file trên đĩa không đổi.

## 7. Deploy thế nào

```shell
npx wrangler login                     # một lần trên máy, bấm Allow trong trình duyệt
./scripts/deploy.sh                    # hub + 3 site
./scripts/deploy.sh stays eats         # chỉ vài site
./scripts/deploy.sh proxy              # proxy LLM
cd llm-proxy && npx wrangler secret put PROVIDER_KEY   # dán key trong Terminal, không vào file
```

`scripts/deploy.sh` làm theo thứ tự:

1. Đổi địa chỉ partner sang https (`node scripts/partners.mjs --deploy`), build lại mạng agent.
2. Từ chối nếu thư mục sắp đẩy có file bị gitignore (`config.local.json`, dữ liệu thô, key).
3. Đẩy từng thư mục bằng cấu hình `deploy/<site>.jsonc` đặt **ngoài** thư mục đó.
4. Đổi địa chỉ partner về dev. Repo luôn ở chế độ dev, nên `npm run serve` và `npm test` chạy như cũ.

**Không bao giờ** chạy `wrangler deploy` hay `wrangler pages project create` trơn ở gốc repo:
wrangler mới sẽ đẩy cả thư mục (sự cố 23/12).

Sau mỗi lần deploy, kiểm tra: `check_partner` cho 6 chiều gọi, `config.local.json` trả 404, và hỏi
thử 1–2 câu trên trang bằng trình duyệt mới (không có key riêng).

## 8. Data pipeline: dữ liệu đi đường nào

### Hôm nay (chạy tay trên Mac)

```mermaid
flowchart LR
  OSM["OpenStreetMap<br/>Overpass"] --> Raw
  WV["Wikivoyage"] --> Raw
  WD["Wikidata"] --> Raw
  Off["Trang chính thức<br/>chỉ lấy sự kiện, nhập tay vào seed"] --> Build

  subgraph Mac["Máy Mac"]
    Raw["data/raw/*.json<br/>dữ liệu thô, gitignore"] --> Build["npm run data<br/>npm run data:sights"]
    Build --> Out["sites/eats/data/eateries.json<br/>sites/tours/data/places.json"]
  end

  Out -- "git push" --> Git["Repo GitHub<br/>bản gốc"]
  Out -- "deploy.sh" --> CF["Cloudflare<br/>bản phục vụ"]
  CF -- "khách mở trang" --> Br["Trình duyệt<br/>tải JSON, lọc tại chỗ"]
```

### Dữ liệu nằm ở đâu

| Loại | Ở đâu | Bao lâu |
|---|---|---|
| Dữ liệu thô (`data/raw/`) | Máy chạy pipeline | Tạm. Dùng lại nếu dưới 7 ngày, không đẩy đi đâu |
| **Dữ liệu đã xử lý** (`eateries.json`, `places.json`) | **Repo Git** | Vĩnh viễn, có lịch sử từng lần cập nhật |
| Bản phục vụ khách | Cloudflare | Đến lần deploy sau |
| Bản khách đang xem | Trình duyệt khách | Mỗi lần mở trang |
| Đặt chỗ, lịch trình của khách | `localStorage` trình duyệt khách | Riêng từng máy, **không** đi qua pipeline |

Trang web **không** đọc dữ liệu từ GitHub (repo private, và trang chỉ đọc file cùng origin). Merge
dữ liệu mới vào repo thì trang **chưa** đổi: phải deploy thì Cloudflare mới có bản mới.

## 9. Chạy pipeline hàng tuần (kế hoạch)

**Chưa làm.** Đề xuất ngày 23/12:

```mermaid
flowchart TB
  Cron["GitHub Actions<br/>thứ Hai 03:00"] --> VM["Máy ảo Linux mới"]
  VM --> Fetch["Tải lại OSM, Wikivoyage, Wikidata<br/>chạy 2 pipeline với cờ fresh"]
  Fetch --> Gate{"Chốt chặn chất lượng"}
  Gate -- "không đạt" --> Stop["Dừng, báo lỗi<br/>site giữ dữ liệu cũ"]
  Gate -- "đạt, có thay đổi" --> PR["Mở Pull Request<br/>kèm tóm tắt thay đổi"]
  PR --> Review["Chủ repo xem và merge"]
  Review --> Dep["Deploy lên Cloudflare<br/>tay, hoặc tự động sau 19/01"]
  VM -. "chạy xong" .-> Gone["Máy ảo bị xoá<br/>dữ liệu thô mất theo"]
```

Chốt chặn chất lượng:

- `npm test` phải qua (cần repo cuộc thi `agentic-web` ở đúng commit `b33d11b` trong CI);
- số quán không giảm quá 10% so với bản trong repo (OSM bị phá hoại hoặc Overpass trả thiếu thì
  dừng, không cập nhật);
- điểm tham quan nào mất toạ độ hay giờ mở cửa thì dừng;
- điểm nào có giờ hoặc giá vé **từ trang chính thức** đã kiểm tra quá 60 ngày thì ghi trong PR để
  người xem lại tay (không scrape trang chính thức).

Tóm tắt trong PR, ví dụ: "+12 quán mới, −3 quán đóng, 5 quán đổi giờ; Văn Miếu đổi giá vé".

**Vì sao mở PR mà không tự deploy:**

- Dữ liệu mở có thể sai hoặc bị phá hoại: cần một bước người duyệt.
- **Trong kỳ chấm (tới 19/01) site không được tự đổi**: lỡ dữ liệu xấu làm hỏng demo.
- Tự deploy cần một Cloudflare API token chỉ có quyền deploy Workers, cất trong GitHub Secrets. Bật
  sau 19/01 nếu muốn.

## 10. Vì sao GitHub Actions và vì sao lưu dữ liệu trong Git

### Chỗ chạy pipeline

| | Chạy tay trên Mac | Cloudflare Cron + Worker | Vercel Cron | Fly.io (máy chạy theo lịch) | **GitHub Actions** |
|---|---|---|---|---|---|
| Chạy được script Node đọc ghi file, tải nhiều MB | ✅ | ❌ không phải Node đầy đủ, ~10 ms CPU | ⚠️ hàm bị giới hạn thời gian | ✅ | ✅ máy ảo Linux đầy đủ |
| Tự chạy theo lịch | ❌ phải nhớ, máy phải bật | ✅ | ✅ | ✅ | ✅ `schedule:` cron |
| Ghi kết quả vào repo, mở PR | Tay | Khó | Khó | Phải tự cấu hình git | ✅ sẵn, nằm cạnh code |
| Miễn phí | ✅ | ✅ | ✅ (Hobby) | Trả tiền | ✅ repo private có số phút miễn phí mỗi tháng, mỗi lần chạy vài phút |

**Kết luận:** GitHub Actions hợp nhất vì pipeline là script Node cần máy đầy đủ, và kết quả phải
vào repo dưới dạng PR. Cloudflare không chạy nổi pipeline. Fly.io làm được nhưng tốn tiền và phải tự
lo git.

### Chỗ lưu dữ liệu

| | **Repo Git (đang dùng)** | Cloudflare R2 / KV (kho file) | Database (D1, Postgres) |
|---|---|---|---|
| Hợp với | Dữ liệu nhỏ, đổi theo tuần, cần duyệt | File lớn, đổi thường | Dữ liệu người dùng ghi vào, đổi từng giây |
| Lịch sử, xem khác biệt, quay lại bản cũ | ✅ `git log`, `git diff` | ❌ | ⚠️ tự làm |
| Duyệt trước khi lên | ✅ Pull Request | ❌ | ❌ |
| Trang đọc thế nào | File tĩnh cùng origin, nhanh, CDN | Gọi API hoặc URL riêng | Cần backend |
| Chi phí, độ phức tạp | Không thêm gì | Thêm dịch vụ | Thêm dịch vụ + backend |

**Kết luận:** dữ liệu chỉ 1,4 MB (2.321 quán, 15 điểm), cập nhật mỗi tuần, cần người duyệt. Git làm
tốt cả 3 việc mà không thêm dịch vụ nào. Đổi sang kho file hay database khi dữ liệu lên cỡ trăm MB,
đổi từng phút, hoặc khi người dùng tự ghi vào (đặt chỗ thật).

## 11. Khi lên production

Cho người dùng thật dùng thử thì vẫn giữ Cloudflare, nhưng cần thêm:

| Thiếu | Vì sao | Làm bằng gì |
|---|---|---|
| Database chung | Đặt chỗ đang nằm trong trình duyệt từng khách; 2 người có thể đặt trùng | Cloudflare D1 hoặc Durable Objects |
| Backend đặt chỗ | Khoá chỗ, gửi email xác nhận | Workers (+ Email, Queues) |
| Tài khoản người dùng | Xem lại đơn trên máy khác | Dịch vụ đăng nhập (Clerk, Supabase Auth…) |
| Domain riêng | Đáng tin hơn, mỗi site một domain khác hẳn | Mua domain, gắn vào Cloudflare |
| Theo dõi | Biết khi nào hỏng, khi nào tốn tiền | Workers Logs, trần chi tiêu trên OpenRouter |
| Tiền model | Gói free ít lượt gọi mỗi ngày | Nạp tiền OpenRouter, chọn model trả phí rẻ |

Chuyển một phần sang **Fly.io** khi backend vượt sức Workers (Python, Postgres thật, tác vụ dài,
websocket). Chuyển frontend sang **Vercel** nếu viết lại bằng Next.js. Thu tên, email của người dùng
thật thì phải tuân theo quy định bảo vệ dữ liệu cá nhân ở Việt Nam (Nghị định 13/2023/NĐ-CP); phần
pháp lý cần người có chuyên môn xem.

## 12. Còn phải làm

- [ ] Nạp tiền OpenRouter: tài khoản đang ở gói free, số lượt gọi model free mỗi ngày rất thấp.
- [ ] Đặt trần chi tiêu cho key OpenRouter.
- [ ] Xoá file cache wrangler (account ID, email) khỏi lịch sử git trước khi để repo public.
- [ ] Workflow `.github/workflows/data-weekly.yml` theo mục 9.
- [ ] Sau 19/01: cân nhắc tự deploy khi merge PR dữ liệu, domain riêng.
