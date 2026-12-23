# Checklist deploy (giai đoạn 5)

Viết đêm 23/12/2026 trên nhánh `sleepytoken/full-mesh`. Đêm đó **chỉ có code**: chưa tạo tài
khoản, chưa deploy, chưa gọi API Cloudflare, chưa tốn tiền. Danh sách dưới đây là việc chủ repo
làm khi đưa 3 site lên mạng. Thiết kế: [architecture.md](architecture.md) mục 5–6; spec: mục 6 của
[challenge-overview.md](challenge-overview.md#-checklist-chấm-spec-mục-6).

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

- [ ] Chọn host theo [architecture.md](architecture.md) mục 6 (Hub + Stays: GitHub Pages;
      Footsteps, Eats: Cloudflare Pages; hoặc cả 3 trên Cloudflare Pages). Mỗi site **một origin
      riêng** (một host name), vì runtime nhận ra trang khách đang mở theo folder + tên mạng.
- [ ] Ghi 3 URL https vào `deployed` trong `shared/js/core/sites.js`, ví dụ
      `https://<user>.github.io/hanoi-trip-agentic-web/sites/stays/`. Rồi `npm run sync`.
- [ ] `node scripts/partners.mjs --deploy`: ghi URL https vào `tools` và `link_labels` của 3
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

## 3. File tĩnh và header

- [ ] `.nojekyll` ở gốc GitHub Pages (để phục vụ `.well-known/`).
- [ ] `_headers` cho Cloudflare Pages: CORS `*` cho `agent-manifest.json`, `*.network.json`,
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

## 5. Còn để sau

- Timeout khi đối tác treo (runtime không có; cần runtime mới).
- Đặt chỗ qua đối tác (cửa sổ ghi của bridge): chưa làm, mỗi site chỉ chia sẻ action đọc.
- Theo dõi chi tiêu proxy mỗi tuần tới 19/01/2027.
