# Checklist deploy (giai đoạn 5)

Viết đêm 23/12/2026 trên nhánh `sleepytoken/full-mesh`. Đêm đó **chỉ có code**: chưa tạo tài
khoản, chưa deploy, chưa gọi API Cloudflare, chưa tốn tiền.

**Cập nhật 28/12/2026:** đã deploy từ 23/12 (mục 2b). Cả 5 site (hub, Stays, Footsteps, Eats, Events) và
proxy LLM đang chạy; proxy nhận đúng 5 origin (soát 28/12). Code đang phục vụ là `UI-dev` (`f68f9fc`);
giai đoạn 6–7 chưa deploy. Toàn cảnh: [architecture-en.md](architecture-en.md) mục 13. Danh sách dưới đây là việc chủ repo
làm khi đưa 3 site lên mạng. Thiết kế: [architecture.md](architecture.md) mục 5–6; spec: mục 6 của
[challenge-overview.md](challenge-overview.md#-checklist-chấm-spec-mục-6).

Sơ đồ và lý do chọn công nghệ: [deploy-architecture.md](deploy-architecture.md).

Hạn: site và proxy phải chạy, còn tiền **đến 19/01/2027 08:00 giờ VN** (hết kỳ chấm).

## 0. Đã có trong repo

| Phần | File | Kiểm tra |
|---|---|---|
| Proxy LLM (Cloudflare Worker) | `llm-proxy/worker.js`, `llm-proxy/wrangler.jsonc`, `llm-proxy/README.md` | `node --test tests/llm-proxy.test.mjs` (9 test, không mạng) |
| URL đối tác từ một chỗ | `shared/js/core/sites.js` (`dev`, `deployed`), `scripts/partners.mjs` | `node --test tests/partners.test.mjs` |
| 3 site gọi nhau (full mesh) | `sites/*/agents/*.hocon`, `sites/*/agent-manifest.json` | `npm test`, `npm run agents` |

Proxy làm đúng những việc sau, không hơn:

- chỉ nhận `POST /chat/completions` (có hoặc không có `/v1`) và preflight CORS;
- chỉ nhận `Origin` của 3 site (`ALLOWED_ORIGINS`), trả CORS cho đúng origin đó;
- giới hạn lượt theo IP khách (binding `RATE_LIMITER`, 20 lần / 60 giây);
- ép đúng một `MODEL`, thêm `reasoning_effort` (mặc định `"none"`: model nhỏ bỏ phần "suy nghĩ",
  câu ngắn 9 s → 2 s, xem [schedule.md](schedule.md) 21/12), bỏ mọi tham số `reasoning` khác,
  giới hạn `max_tokens` (`MAX_TOKENS`);
- gửi lên nhà cung cấp bằng key trong secret `PROVIDER_KEY`, **không bao giờ** chuyển
  `Authorization` của khách; trả câu trả lời dạng stream nguyên vẹn.

Key không nằm trong repo, trong câu trả lời hay trong log. Trần chi tiêu đặt **trên chính key**
ở nhà cung cấp (bước 2).

## 1. Chọn host và địa chỉ

- [x] Host (chốt 23/12): **tất cả lên Cloudflare**, mỗi site một Worker static assets, một
      origin riêng (`hanoi-trip`, `hanoi-stays`, `hanoi-footsteps`, `hanoi-eats`
      `.hanoi-trip-agentic-web.workers.dev`), xem [architecture.md](architecture.md) mục 6. Deploy
      bằng `./scripts/deploy.sh`, sau khi `npx wrangler login` một lần trên máy.
- [x] Deploy lần đầu 23/12 ~10:20. `check_partner` trên bản deploy: **6/6 chiều OK**, 0 lỗi; cảnh
      báo duy nhất là trang bridge chuyển hướng `/bridge/action-bridge.html` → `/bridge/action-bridge`
      (Workers bỏ đuôi `.html`), runtime tự đi theo. `config.local.json` trả 404 ở cả 4 site.
- **Sự cố 23/12 ~10:03:** `wrangler pages project create` (wrangler 4.177) không tạo project Pages
      mà tự cấu hình và deploy **cả thư mục repo** thành Worker công khai `hanoi-trip`, gồm docs,
      tests, `data/raw` và `config.local.json` (địa chỉ Tailscale của máy LM Studio, không có key).
      Xoá sau khoảng 5 phút, kiểm tra lại đều 404; xoá các file wrangler tự sinh trong repo. Từ đó:
      cấu hình nằm ở `deploy/<site>.jsonc` ngoài thư mục được phục vụ, `scripts/deploy.sh` từ chối
      nếu thư mục có file bị gitignore, và **không bao giờ** chạy `wrangler deploy` hay
      `wrangler pages project create` trơn ở gốc repo.
- [x] Ghi 3 URL https vào `deployed` trong `shared/js/core/sites.js`, ví dụ
      `https://hanoi-stays.pages.dev`. Rồi `npm run sync`.
- [x] (tự động trong `scripts/deploy.sh`) `node scripts/partners.mjs --deploy`: ghi URL https vào `tools` và `link_labels` của 3
      file `.hocon`, `allowed_peers` của 3 manifest, `ALLOWED_ORIGINS` của Worker. Lệnh từ chối nếu
      còn site chưa có URL https.
- [ ] `npm run agents`: không còn dòng "Before hosting", không có WARNING.
- [ ] `npm test`: test "only this machine's dev sites until deploy" và các test dùng URL dev sẽ
      báo lỗi; sửa chúng sang URL deploy trong cùng commit (hoặc tách nhánh deploy).

## 2. Model và proxy

- [ ] Chốt model mặc định (nhỏ, gọi tool tốt, rẻ; nhận `reasoning_effort: "none"`). Nếu model
      bắt buộc phải suy nghĩ (OpenRouter từ chối `none`), đặt `REASONING_EFFORT` rỗng.
- [ ] Tạo key ở nhà cung cấp (OpenRouter hoặc Mozilla Otari) **với trần chi tiêu** đủ cho tới
      19/01/2027. Ghi lại số tiền và cách nạp thêm.
- [ ] Sửa `MODEL`, `UPSTREAM` trong `llm-proxy/wrangler.jsonc` (Otari: base URL của Otari).
- [ ] Đọc lại tài liệu Cloudflare hiện hành về binding Rate Limiting (`ratelimits`,
      `namespace_id`, `period` chỉ 10 hoặc 60) trước khi deploy.
- [ ] `cd llm-proxy && npx wrangler deploy` (cần tài khoản Cloudflare, gói miễn phí).
- [ ] `npx wrangler secret put PROVIDER_KEY` (dán key; không bao giờ ghi vào file).
- [ ] Trong 3 `agent-manifest.json`: `llm_router.base_url` = URL Worker (ví dụ
      `https://hanoi-trip-llm-proxy.<tên>.workers.dev/v1`), `publisher_funded: true`;
      `byok_router` vẫn là OpenRouter (key của khách chỉ đi tới đó, **khác** URL proxy).
- [ ] `llm_config.model_name` trong 3 `.hocon` = đúng `MODEL` của Worker (Worker vẫn ép model).
- [ ] Thử: `curl -i -X OPTIONS -H "Origin: https://<site>" <worker>/v1/chat/completions` → 204;
      origin lạ → 403; gọi quá 20 lần / phút → 429.

## 2b. Proxy đã deploy (23/12/2026, trưa)

- Proxy: https://hanoi-trip-llm-proxy.hanoi-trip-agentic-web.workers.dev (`./scripts/deploy.sh proxy`,
  `ALLOWED_ORIGINS` = 3 site đã deploy). Key OpenRouter là secret `PROVIDER_KEY` của Worker, đặt bằng
  `wrangler secret put`, không nằm trong file nào.
- Model (đổi chiều 23/12): `nvidia/nemotron-3-ultra-550b-a55b:free`, `reasoning_effort: none`. Thử 12 model free có tool calling: Ultra đúng nhất ("gần t" → near me; "tối thứ 6 7h" → 25/12 19:00), 1,2–1,4 s, NVIDIA tự host nên không bị 429; Lightning hiểu "tối 7h" thành 07:00; Gemma 4, GLM 5.3, Intellect-4, Particle bị 429 hoặc bắt buộc suy nghĩ. Trên Eats (BYOK Ultra): 3/3 câu khó đạt, 8–23 s. Trước đó dùng `nemotron-3.5-lightning:free`. Thử thẳng: 1,4 s. Chat trên
- Dự phòng (24/12): endpoint free duy nhất của Ultra (Nvidia) hỏng, trả 404 "Function not found", và OpenRouter không tự chuyển model khi gặp 404. Proxy giờ tự thử lần lượt khi nhà cung cấp trả 404, 408, 429 hoặc 5xx: Ultra trước, rồi `nemotron-3.5-super-vl:free`, rồi `nemotron-3.5-lightning:free` (`FALLBACK_MODELS` trong `llm-proxy/wrangler.jsonc`). Trường `models`, `route`, `provider` do trình duyệt gửi luôn bị bỏ, nên khách không tự chọn được model khác.
  Footsteps bản deploy, trình duyệt mới không có key: 2 câu đúng, 9 s và 5 s.
- Kiểm tra: preflight từ site mình 204, origin lạ 403.
- 3 `agent-manifest.json`: `llm_router.base_url` = proxy + `/v1`, `publisher_funded: true`,
  `byok_router` vẫn là OpenRouter. Ở máy, `scripts/serve.mjs` vẫn đổi về LM Studio ở nhà.
- **Còn thiếu:** tài khoản OpenRouter **chưa nạp tiền** (gói free: giới hạn lượt gọi model `:free`
  mỗi ngày rất thấp) và key **chưa có trần chi tiêu**. Nạp tiền và đặt trần trước kỳ chấm.

## 3. File tĩnh và header

- [x] `_headers` cho Cloudflare Pages (`sites/<site>/_headers`, test `tests/hosting.test.mjs`): CORS `*` cho `agent-manifest.json`, `*.network.json`,
      `links.json`, `agent-mcp.json`, `.well-known/*`; **không** gửi `X-Frame-Options` hay
      `frame-ancestors` cho `bridge/`; `runtime/sandbox-worker.js` có CSP như `scripts/serve.mjs`.
- [ ] Nếu có Content-Security-Policy: cho phép origin của 2 site đối tác trong `connect-src` và
      `frame-src`, và URL Worker trong `connect-src`.
- [ ] `config.local.json` **không** được up (đã gitignore).

## 4. Kiểm tra sau khi deploy (spec mục 6)

- [ ] Mỗi site: `node $AGENTIC_WEB/skills/agentify-website/scripts/check_partner.mjs <URL mạng>`
      (không `--origin`) chạy được; và với mỗi đối tác:
      `check_partner.mjs <URL mạng đối tác> --origin <origin của site>`.
- [ ] Mạng **≥ 2 agent** + manifest trên HTTPS (Stays, Footsteps: 2 agent; Eats: 1 agent → nếu spec
      đòi ≥ 2 cho mọi site thì Stays/Footsteps là site nộp chính).
- [ ] Chạy bằng model mặc định, không nhập key: hỏi 1 câu mỗi site.
- [ ] Gọi tool có dữ liệu thật (website action) trên mỗi site.
- [ ] Đồng ý trên thẻ → DevTools: tải **đúng** `agent-manifest.json` + `<mạng>.network.json` từ
      domain đối tác, chạy trong trình duyệt khách.
- [ ] DevTools: không request nào tới site đối tác mang key; site đối tác không đổi được router
      (model của đối tác vẫn đi qua router của site đang mở).
- [ ] DevTools: `stay_code`, `tour_code` không có trong request tới đối tác (không có `to_downstream`).
- [ ] Từ chối thẻ → không có request nào tới đối tác.
- [ ] Các ca lỗi báo rõ ràng: mạng sai tên, gọi vòng (A → B → A: không hiện thẻ cho chính trang),
      vượt giới hạn (1 lần / đối tác / tin nhắn, 90 s), đối tác tắt ("không liên lạc được" + link).
- [ ] Lặp lại 6 hướng gọi với vài câu trong `docs/cross-site.md` trên bản deploy.

## 4b. Đã kiểm tra ở máy, không cần tài khoản (23/12/2026)

Chạy bằng `live/stage5-local.mjs` (script nằm trong thư mục của đêm chạy, ngoài repo; kết quả
`live/stage5-local.json`), server `npm run serve` ở 3 host name dev, Edge headless với profile tạm
(đã xoá), model LM Studio ở máy nhà. Không tạo tài khoản, không deploy, không gọi API Cloudflare.

| Kiểm tra | Kết quả |
|---|---|
| `check_partner.mjs <mạng đối tác> --origin <site gọi>`, đủ 6 hướng | **6/6 exit 0**, không lỗi |
| Mạng sai tên: `http://[::1]:8003/hanoi_food` từ Footsteps | exit 1, báo rõ: "The manifest lists no network named "hanoi_food"… It lists: hanoi_eats." |
| Đối tác tắt: `ONLY=hub,stays,tours`, kiểm tra Eats từ Footsteps | exit 1, báo rõ: "…cannot be fetched: nothing is listening there, so the partner's site may not be running." |
| Gọi vòng A → B → A | unit test `tests/cross-site.test.mjs` (tool của A bị ẩn trong B); live lượt 1: 5 câu vòng gọi (FE9, FS10, EF9, ES9, SE9) **0 thẻ cho chính trang** ([cross-site.md](cross-site.md) §6) |
| Key không tới trang: log Network của DevTools (CDP) trên mỗi site, 1 tin nhắn | Stays 204 / Footsteps 283 / Eats 253 request; model chỉ gọi `<home-model-host>:1234`; **0 request có header `Authorization`, 0 chuỗi giống key** (script chỉ đếm, không in giá trị) |
| File phục vụ (`sites/**`: js, json, html, hocon, css, md) | 348 file quét, **0 chuỗi giống key** (`sk-…`, `Bearer …`) |
| `sly_data` không sang site khác | cả 3 agent đầu (`stays_desk`, `footsteps_guide`, `eats_guide`) có 2 tool đối tác và **không** có `to_downstream` / `from_downstream`; có test trong `tests/cross-site.test.mjs` |
| Proxy (Worker) | `node --test tests/llm-proxy.test.mjs` với fake (CORS, 429, model ép, key không trong response) |

Ghi chú: ở máy, model không cần key nên "0 header `Authorization`" mới chỉ chứng minh trang không
tự thêm key. Sau khi deploy, làm lại dòng DevTools ở mục 4 với URL Worker: request từ trang tới
Worker không có key; key chỉ là secret của Worker.

Không có gì chặn deploy.

## 5. Còn để sau

- Timeout khi đối tác treo (runtime không có; cần runtime mới).
- Đặt chỗ qua đối tác (cửa sổ ghi của bridge): chưa làm, mỗi site chỉ chia sẻ action đọc.
- Theo dõi chi tiêu proxy mỗi tuần tới 19/01/2027.
