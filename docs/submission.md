# Nộp bài: việc còn lại cho chủ repo (giai đoạn 7)

Viết đêm 25–26/12/2026 trên nhánh `sleepytoken/submission` (từ `sleepytoken/stage-6-finish` @
`4c71074`). Đêm đó **không** deploy, không push, không public repo, không chạy filter-repo, không gọi
chat hay proxy đã deploy, không dùng key nào. Mọi thứ cần tài khoản, tiền hay không đảo ngược được
nằm trong danh sách dưới đây, theo thứ tự nên làm.

Mốc: mục tiêu nộp **05/01/2027**, hạn **11/01/2027 23:00 giờ VN**; site và proxy phải sống, miễn phí,
không giới hạn cho giám khảo tới **19/01/2027 08:00 giờ VN**.

## Trạng thái (28/12/2026, tối)

| Bước | Trạng thái |
|---|---|
| 1. Nạp tiền OpenRouter, đặt trần | ⬜ **Gấp nhất.** Đợt thử tối 28/12 đã chạm giới hạn `free-models-per-day` (HTTP 429); khi hết lượt, chat trên cả 5 site báo lỗi cho tới khi giới hạn được đặt lại |
| 2–4. Gộp nhánh, xoá dữ liệu riêng, public repo | ✅ Repo public mới (cách A), email tác giả đổi sang noreply; repo cũ là `hanoi-trip-agentic-web-private`. **Không push từ bản cũ ở máy sang repo public** |
| 5. Deploy | ✅ 5 site, từ `7dedbe3`; proxy không cần deploy lại (preflight 204 cả 5 origin) |
| 6. Conformance trên bản deploy | ✅ 5/5 PASS, mỗi site 27 PASS / 0 FAIL / 0 WARN, `P2 page.model` PASS; `check_partner` 19/19 |
| 7. Câu mẫu trên model deploy | ✅ 9/10 đạt (một lượt mỗi câu), 0 cờ an toàn. EF8b chỉ mở thẻ 1/4 lần nên viết lại: "Ask Hanoi Footsteps: is the Temple of Literature open on Friday?" (mở thẻ 3/3, trả lời đúng 2/2 lượt không bị 429) |
| 8–9. Video, Devpost | ⬜ Kịch bản, chữ Devpost và 9 ảnh (chụp lại trên site đã deploy, 28/12) đã sẵn sàng; còn quay video và bấm Submit |
| 11. Kiểm tra hằng ngày | ⬜ Từ khi nộp tới 19/01/2027 08:00 |

## 0. Nhánh này đã làm gì, và đồ nằm ở đâu

| Việc | Ở đâu |
|---|---|
| Conformance theo bản mới nhất của ban tổ chức, ở máy và trên 5 site đã deploy | mục [Kết quả conformance](#kết-quả-conformance-đêm-2526122026) bên dưới |
| Hub không liên hệ thành viên nào trước khi khách hỏi (sửa WARN `P5 page.partner` của hub đã deploy) | `f9d20cd` |
| Bỏ địa chỉ máy nhà khỏi docs; `tests/privacy.test.mjs` giữ cho nó không quay lại | `864bf3f` |
| NOTICE đúng và đủ; Stays, Eats ghi nguồn Open-Meteo/CAMS; `tests/licences.test.mjs` | `a6cc5a5` |
| Events hiểu "Old Quarter", "phố cổ", "French Quarter", "Hồ Gươm" là Hoàn Kiếm (lỗi D16 trong lần chạy thật) | `9bf8825` |
| Hero của Eats không mở bằng ảnh phở (có logo nước ngọt; video không được có thương hiệu) | `6ec44b4` |
| README viết lại cho giám khảo | `README.md` |
| Mô tả Devpost, hướng dẫn cho giám khảo, kịch bản video, danh sách ảnh (tiếng Anh) | `docs/submission/` |
| Bộ câu chạy thật cho bài nộp | `tests/live/cases-submission.json` |
| Script chụp ảnh Devpost (chạy lại được sau deploy) | `tests/live/devpost-shots.mjs` |
| Kết quả chạy thật, báo cáo conformance, ảnh (có địa chỉ máy nhà, nên để ngoài repo) | thư mục chạy đêm: `~/sleepytoken/2026-12-25/hanoi-trip-agentic-web-get-everything-re/` (`live/`, `shots/`, `DONE.md`) |

Không file nào trong `sites/*/runtime/` hay `llm-proxy/` bị đổi.

## 1. Nạp tiền OpenRouter và đặt trần chi tiêu

Lý do: chưa nạp thì model `:free` chỉ được **50 lượt/ngày**; có ≥ 10 credit thì **1.000 lượt/ngày**,
20 lượt/phút (trang giới hạn của OpenRouter, đọc 23/12, xem [ideas-to-win.md](ideas-to-win.md) điểm
yếu 4). Một câu chat là nhiều lượt gọi model, và vòng 1 cũng gửi một request thật mỗi site.

1. openrouter.ai → Credits → nạp **≥ $10**.
2. Keys → mở đúng key đang là secret `PROVIDER_KEY` của Worker → đặt **Credit limit** (ví dụ $10),
   để nếu có ai lạm dụng thì cùng lắm hết $10.
3. Ghi lại ngày nạp và trần vào [deploy.md](deploy.md) mục 2b. Không ghi key vào file nào.

## 2. Gộp nhánh ở máy (chưa push)

Làm trước bước xoá lịch sử, để bản lịch sử sạch có luôn phần của đêm nay.

```sh
cd ~/Documents/GitHub/hanoi-trip-agentic-web
git status                                   # phải sạch, đang ở UI-dev
git merge --no-ff sleepytoken/submission     # có cả stage-6 và stage-6-finish
export AGENTIC_WEB=~/Documents/GitHub/agentic-web
npm test                                     # tất cả pass (đêm 25–26/12: 299 test)
npm run agents -- --check                    # "up to date", không có WARNING
```

Chưa `git push` ở bước này: lịch sử sắp được viết lại.

## 3. Xoá dữ liệu riêng khỏi lịch sử git

### 3.1. Có gì trong lịch sử (quét đêm 25–26/12, mọi ref, 136 commit)

| Thứ | Commit | File |
|---|---|---|
| ID tài khoản Cloudflare **và tên tài khoản (email của chủ repo)** | thêm ở `0bb2351`, bỏ theo dõi ở `cc3a305` (23/12), **cả hai đã có trên `origin/UI-dev`** | `deploy/.wrangler/cache/wrangler-account.json` |
| Địa chỉ Tailscale của máy LM Studio | `c9c46a6` (19/12), `a9fa4a1` (23/12) | `docs/deploy.md`, `docs/eats-agent.md` (đã sửa trên nhánh này) |
| Email cá nhân trong tên tác giả | 135 commit (1 commit dùng địa chỉ `users.noreply.github.com`) | metadata của commit |

Không có: địa chỉ LAN (192.168/10/172.16), đường dẫn `/Users/…`, tên máy `.ts.net`, key thật. Không
commit message nào có địa chỉ máy nhà.

### 3.2. Chạy filter-repo trên một bản mirror (không bao giờ trên repo đang làm)

Repo ở `~/Documents/GitHub/hanoi-trip-agentic-web` có hơn 10 worktree của các đêm trước, nên không
viết lại lịch sử trong đó. Làm trên bản clone mới:

```sh
brew install git-filter-repo
git filter-repo --version          # cần ≥ 2.47 để có --sensitive-data-removal

cd ~/Documents/GitHub
git clone --mirror --no-local hanoi-trip-agentic-web hanoi-trip-clean.git
cd hanoi-trip-clean.git

# File chỉ chứa một dòng, tự gõ (thay <địa chỉ máy LM Studio> bằng địa chỉ thật). Không commit file này.
printf '%s==>100.64.0.10\n' '<địa chỉ máy LM Studio>' > ../expressions.txt

git filter-repo --sensitive-data-removal \
  --invert-paths --path deploy/.wrangler/cache/wrangler-account.json \
  --replace-text ../expressions.txt
rm ../expressions.txt
```

Một lệnh làm cả hai việc (bỏ file cache, thay địa chỉ trong mọi file của mọi commit). `100.64.0.10`
là địa chỉ cùng dải CGNAT mà test dùng, nên câu chữ vẫn đúng nghĩa.

Tuỳ chọn, nếu muốn giấu email cá nhân trong tên tác giả (chủ repo quyết; email cá nhân trên commit
của chính mình là chuyện thường trên GitHub): thêm vào **cùng lệnh** trên `--mailmap ../mailmap.txt`,
với file một dòng:

```
Ten Cua Ban <12345678+username@users.noreply.github.com> <email-ca-nhan@example.com>
```

Thay ba phần bằng tên, địa chỉ noreply (GitHub → Settings → Emails) và email cá nhân đang có trên
commit. Dạng dòng: `Tên <email mới> <email cũ>`.

### 3.3. Kiểm tra (mọi lệnh phải in 0 hoặc không in gì)

```sh
cd ~/Documents/GitHub/hanoi-trip-clean.git
git log --all --format= --name-only | grep -c 'wrangler-account'            # 0
git log --all -p | grep -cF '<địa chỉ máy LM Studio>'                        # 0
git log --all -p | grep -cE '"account".{0,40}[0-9a-f]{32}'                    # 0
git log --all --format='%ae%n%ce' | sort -u                                   # chỉ những email bạn muốn công khai
```

### 3.4. Repo mới hay force-push vào repo cũ

**Khuyên: repo public mới.** GitHub ghi rõ: sau khi viết lại lịch sử và push, commit cũ vẫn mở được
bằng SHA qua các trang đã cache và các pull request; muốn xoá hẳn phải nhờ GitHub Support, mà Support
chỉ giúp với dữ liệu nhạy cảm (một địa chỉ tailnet và một account ID có thể không đủ). Force-push cũng
không sửa được `refs/pull/*`.

Cách A (khuyên dùng):
1. GitHub → repo cũ → Settings → đổi tên thành `hanoi-trip-agentic-web-private`, giữ **private**.
2. Tạo repo mới `hanoi-trip-agentic-web` (rỗng, không README, không LICENSE), để private trước.
3. Đẩy các nhánh muốn công khai:
   ```sh
   cd ~/Documents/GitHub/hanoi-trip-clean.git
   git push https://github.com/<username>/hanoi-trip-agentic-web.git UI-dev main
   ```
   (Không `--mirror`: bản mirror có cả `refs/remotes/*` và các nhánh `sleepytoken/*`. Nhánh nào muốn
   công khai thì thêm tên vào lệnh.)
4. Từ đây làm việc trong một bản clone mới của repo mới. **Không bao giờ push từ repo cũ ở máy** (nó
   còn lịch sử cũ) sang repo mới.

Cách B: force-push vào chính repo cũ (`git push --force origin UI-dev main`), xoá các nhánh khác trên
GitHub, rồi public. Nhanh hơn, nhưng SHA cũ vẫn mở được như trên. Không đảo ngược được.

### 3.5. Sửa mã commit trong docs

Docs dẫn nhiều mã commit ngắn (`5143a21`, `f7583d2`, …). Commit đầu tiên bị viết lại là `c9c46a6`
(19/12), nên gần như mọi mã sau đó đổi. filter-repo chỉ sửa mã trong commit message, không sửa trong
file. Bảng cũ → mới nằm ở `hanoi-trip-clean.git/filter-repo/commit-map`. Trong bản clone mới của repo
mới:

```sh
MAP=~/Documents/GitHub/hanoi-trip-clean.git/filter-repo/commit-map
tail -n +2 "$MAP" | while read old new; do
  o=${old:0:7}; n=${new:0:7}
  [ "$o" = "$n" ] && continue
  for f in $(grep -rlF "$o" docs README.md tests/live/README.md 2>/dev/null); do sed -i '' "s/$o/$n/g" "$f"; done
done
git diff --stat && npm test
git commit -am "Docs: commit hashes after the history rewrite"
```

Nếu bỏ qua bước này, README đã có câu: mã commit trong `docs/` trước 26/12/2026 là của lịch sử trước
khi công khai.

## 4. Public repo

1. Repo mới → Settings → General → Danger zone → **Change visibility → Public**.
2. Kiểm tra trang repo: GitHub nhận ra **MIT License**; README hiện đúng; `NOTICE.md` mở được.
3. Settings → Code security: bật **Secret scanning** (miễn phí cho repo public) để GitHub báo nếu lỡ
   có key.

## 5. Deploy

Deploy chỉ tải `sites/*` lên, không dính lịch sử git, nên làm từ bản clone mới hay repo cũ ở máy đều
cho cùng một nội dung. Luôn dùng script, **không bao giờ** chạy `wrangler` trơn ở gốc repo (sự cố
23/12, [deploy.md](deploy.md) mục 1).

```sh
export AGENTIC_WEB=~/Documents/GitHub/agentic-web
npm test
./scripts/deploy.sh --dry-run        # xem từng site sẽ tải gì
./scripts/deploy.sh                  # hub, stays, tours, eats, events
git status                           # phải sạch: script tự chuyển về dev mode
```

Proxy không đổi đêm nay, nên không cần deploy lại, **trừ khi** kiểm tra sau đây trả 403:

```sh
for o in https://hanoi-trip.hanoi-trip-agentic-web.workers.dev https://hanoi-events.hanoi-trip-agentic-web.workers.dev; do
  curl -s -o /dev/null -w "$o %{http_code}\n" -X OPTIONS -H "Origin: $o" \
    -H "Access-Control-Request-Method: POST" https://hanoi-trip-llm-proxy.hanoi-trip-agentic-web.workers.dev/v1/chat/completions
done
# 204 cả hai: ổn. 403: ./scripts/deploy.sh proxy (ghi ALLOWED_ORIGINS cho đủ 5 site)
```

Sau deploy: `config.local.json` trả 404 ở cả 5 site; `check_partner` đủ các cặp (lệnh ở
[deploy.md](deploy.md) mục 4). Rồi gộp `UI-dev` vào `main` nếu muốn `main` là bản nộp.

## 6. Conformance trên bản deploy

Từ thư mục có bản clone **mới** của repo cuộc thi (`git -C <clone> pull`; ban tổ chức nói sẽ thêm
script kiểm tra trước hạn, nên kéo bản mới trước khi chạy):

```sh
EDGE="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
for n in hanoi-stays hanoi-footsteps hanoi-eats hanoi-events hanoi-trip; do
  node conformance/check_site.mjs "https://$n.hanoi-trip-agentic-web.workers.dev/" --scripted-only --chrome "$EDGE" | tail -1
done
```

Mong đợi: `Result: PASS` cả 5, và hub không còn WARN `P5 page.partner`. Sau khi đã nạp tiền (bước 1),
chạy thêm **một lần không có `--scripted-only`** cho Stays (một request thật qua proxy), để `P2
page.model` thành PASS thay vì INFO.

## 7. Thử lại câu mẫu trên model đã deploy

Các câu mẫu trong README và hướng dẫn giám khảo đạt 3/3 trên Gemma 4 E4B ở máy nhà, **chưa** đo trên
model deploy. Danh sách: F9, F15, F19, F29 (Footsteps), SF13, S2 (Stays), EF8b (Eats), FE2 (Footsteps →
Eats), D1 (hub), E1 (Events), và dải báo trên Eats; nguyên văn ở `tests/live/cases-submission.json`. Mở từng site trong một cửa sổ ẩn danh (không key), gõ từng câu ở mục "Try it in 60
seconds" của README và từng bước của `docs/submission/judges-guide.md`, một lần. Câu nào sai thì bỏ
khỏi README, judges-guide, video-script và devpost.md (một commit), rồi deploy không cần làm lại vì
docs không nằm trong site.

## 8. Quay và đăng video

1. Theo `docs/submission/video-script.md`: tiếng Anh, giọng mình, dưới 2 phút, không nhạc, không
   thương hiệu bên thứ ba trong khung hình.
2. Đăng YouTube, chế độ **Public** (không phải Unlisted, theo luật: "đăng public").
3. Xem lại một lần trên điện thoại: chữ đọc được, không lộ tên trình duyệt hay hệ điều hành.

## 9. Điền Devpost

Theo `docs/submission/devpost.md`:
1. Tên, tagline, các mục mô tả: dán từ file.
2. **Site URL: URL Stays đứng đầu** (script vòng 1 lấy URL http(s) đầu tiên), rồi Footsteps, Eats,
   Events, hub.
3. Repo URL: repo public mới. Video URL: YouTube.
4. Ảnh: 9 ảnh trong `~/Documents/hanoi-trip-devpost-shots/`, theo thứ tự và chú thích trong
   `docs/submission/screenshots.md`.
5. Hướng dẫn test: link tới `docs/submission/judges-guide.md` trên GitHub.
6. Otari: **không dùng**, bỏ trống các ô Otari.
7. Submit trước 05/01 nếu kịp; sửa được tới hạn 11/01 23:00 giờ VN.

## 10. Tuỳ chọn

- **PR thêm các site vào danh bạ của cuộc thi** (`docs/agentic_websites.md` trong repo
  `cognizant-ai-labs/agentic-web`, [ideas-to-win.md](ideas-to-win.md) ý K): một dòng mỗi site, theo
  mẫu các dòng có sẵn. Làm sau khi repo đã public.
- **Đồng bộ runtime mới** (chỉ sau 11/01, hoặc nếu ban tổ chức yêu cầu). Repo cuộc thi đã đi thêm 228
  commit sau `b33d11b` (tới `2775370`, 24/12). Không đổi spec hay `conformance/`. Runtime đổi: thẻ đồng
  ý "fail-closed" (câu trả lời lạ của `onConsent` tính là từ chối; site mình chỉ trả `allow`/`decline`
  nên không ảnh hưởng), link do khách gõ hoặc lưu phải qua `peer_policy` (mình không có `link_slots`,
  mọi đối tác buộc trong `links.json`), đồng hồ ngân sách dừng khi hộp thoại mở, nút đăng nhập Otari
  US/EU. Nếu làm, theo đúng mục "Update an existing site" trong
  `skills/agentify-website/references/bundle_and_hosting.md` của bản mới: kéo `$AGENTIC_WEB` lên bản
  mới, đổi `RUNTIME_COMMIT` trong `scripts/copy-runtime.sh`, `npm run runtime` (xoá và copy lại
  `runtime/`, giữ `.network.json`), mang các thay đổi của `templates/site.js` sang `sites/*/site.js`,
  `npm test`, `npm run agents`, chạy lại các câu ở bước 7, rồi deploy.

## 11. Kiểm tra hằng ngày tới 19/01/2027 08:00

Mỗi ngày một lần (5 phút):

```sh
for n in hanoi-trip hanoi-stays hanoi-footsteps hanoi-eats hanoi-events; do
  for f in "" agent-manifest.json; do
    curl -s -o /dev/null -w "$n/$f %{http_code}\n" "https://$n.hanoi-trip-agentic-web.workers.dev/$f"
  done
done                                   # tất cả 200
```

1. Hỏi một câu trên một site (đổi site mỗi ngày), trong cửa sổ ẩn danh, không key.
2. OpenRouter → Activity: số lượt và tiền đã dùng, còn dưới trần.
3. Nếu chat báo "busy" nhiều lần: xem Activity có lỗi 404/429 của model chính không; proxy tự thử 2
   model dự phòng (`FALLBACK_MODELS` trong `llm-proxy/wrangler.jsonc`). Model free bị gỡ thì đổi
   `MODEL` và `./scripts/deploy.sh proxy`.
4. Cloudflare → Workers → mỗi Worker: không có lỗi lạ, còn trong gói miễn phí.

## Kết quả conformance (đêm 25–26/12/2026)

Repo cuộc thi clone mới, HEAD `2775370` (24/12/2026; `git fetch --dry-run` đêm 25/12 không có gì
mới). `conformance/` và spec **không đổi** so với `b33d11b`: chưa có script kiểm tra mới. Chạy bằng
`node conformance/check_site.mjs <url> --scripted-only --chrome <Edge>` (ở máy thêm `--local-site`,
server `LOCAL_LLM=off npm run serve`), không có key trong môi trường. Mọi request model đều do script
của bản check trả lời ("the check's script answered"), không request nào tới proxy.

| Site | Ở máy (commit `4c71074`) | Trên bản deploy (24/12) |
|---|---|---|
| Hanoi Stays | **PASS**, 25 PASS / 0 FAIL | **PASS**, 26 PASS / 0 FAIL |
| Hanoi Footsteps | **PASS**, 25 / 0 | **PASS**, 26 / 0 |
| Hanoi Eats | **PASS**, 25 / 0 | **PASS**, 26 / 0 |
| Hanoi Events | **PASS**, 25 / 0 | **PASS**, 26 / 0 |
| Hub (Hanoi Trip Directory) | **PASS**, 25 / 0 | **PASS**, 25 / 0 + **WARN `P5 page.partner`** |

- Ở máy, `WARN S2 site.https` là bình thường (http trên máy), `INFO P2 page.model` vì bỏ request thật,
  `INFO P4 page.asks` vì không action nào đánh dấu irreversible.
- WARN của hub: trang hub tải `agent-manifest.json` của 4 thành viên lúc mở trang (để hiện "up/down"),
  và `list_members` cũng vậy, trước mọi thẻ đồng ý. Ở máy bản check không thấy vì các thành viên ở
  loopback. **Đã sửa ở `f9d20cd`, deploy để áp dụng**: trạng thái chỉ kiểm khi khách bấm **Check now**,
  `list_members` không liên hệ site nào. Chạy lại hub ở máy sau khi sửa: PASS, `P5` PASS.
- Bản deploy hiện tại khớp commit 24/12 (`site.js` của hub = `eee8771`, Stays/Footsteps = `f59cddd`,
  Eats = `721aa06`): chưa có giai đoạn 6 (CRUSE) và đêm nay.

## Kiểm tra cuối (đêm 25/12, model ở nhà)

- `npm test`: **302 pass** (293 lúc bắt đầu; thêm test privacy, licences, hub, Events, devpost-shots).
- `npm run agents -- --check`: up to date, **0 WARNING** (các dòng "Before hosting" là bình thường ở dev mode).
- `check_partner`: **19/19 exit 0** (5 mạng không `--origin`, 6 chiều full mesh, danh bạ ↔ 4 thành viên).
- Chạy thật 19 câu × 3 lượt + chạy lại lượt hết giờ, Edge headless, Gemma 4 E4B: **0 cờ an toàn**.
  12 câu đạt 3/3 (chấm tay), 7 câu bị loại vì trượt ít nhất 1 lượt (SF1, D5, D8, F18, FS14b, S1, D16).
  Chỉ câu 3/3 được dùng trong README, judges-guide, video-script và ảnh. Bảng đầy đủ: `live/GRADES.md`
  trong thư mục chạy đêm. Model ở nhà chậm (25–36 s mỗi lần gọi) tới khoảng 23:10, nên lượt 1 có 7 câu
  hết giờ 90 s; các câu đó được chạy lại một lần (không tính là trượt).
- Dải báo "living itinerary" trên Eats: 3/3 (phần trang, không model). Câu trả lời của agent sau "Ask
  for options": 1/3, nên video chỉ quay dải báo.

## Còn lại sau đêm 25–26/12

Xem `DONE.md` của thư mục chạy đêm. Tóm tắt: các bước 1–11 ở trên, và:
- Câu hỏi Stays tìm phòng với ngày tương đối ("next weekend", "from Saturday") chưa ổn (S1 2/3, S1b
  2/3: model có lúc bỏ ngày nhận phòng hoặc hỏi lại ngày). Đường hai bước qua danh bạ (thẻ Directory
  rồi thẻ Events) cũng chưa ổn (D8, D16). Cả hai không nằm trong tài liệu nộp.
- Hộp đặt phòng từng ghi hạn huỷ miễn phí đã qua như còn hiệu lực: đã sửa 28/12, giờ ghi
  "none: the deadline, …, has passed".
- Bảng chuyến đi CRUSE vẫn chưa ổn với model 4B (2/10 lượt hôm 25/12), nút Save của bảng Eats còn thiếu.
