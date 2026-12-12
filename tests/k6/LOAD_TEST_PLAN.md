# Kế hoạch Test Tải K6 Thực Tế — HiVocab (`hivocab.site`)

> Kiến trúc mục tiêu: **Cloudflare Pages + Pages Functions + Durable Objects (`rate-limiter`, `battle-arena` WS) + Supabase Auth/PostgREST + PeakFour Modal Studio**.
> Công cụ: `k6` (`C:\Program Files\k6\k6.exe` — đã kiểm tra v2.2.0).

---

## 1. Mục tiêu & Ràng buộc Kiến trúc Thật

Khác với test tĩnh thông thường, HiVocab có **4 lớp hạ tầng & bảo vệ thực tế** bắt buộc kịch bản K6 phải tôn trọng để không đo sai hoặc tự kích hoạt WAF/Edge limit:

1. **Cloudflare Rate Limiter Durable Object (`functions/_rateLimit.js`)**:
   - Mọi request `/api/*` đều kiểm tra `cf-connecting-ip` ở **pre-rate-limit** (trước cả `requireSupabaseUser`), rồi kiểm tra tiếp theo `auth.user.id`:
     - `public` (`/api/topics`, `/api/battle/*`): **60 req / 60s**
     - `corpus` (`/api/corpus`): **30 req / 60s**
     - `dictionary` (`/api/dictionary`): **45 req / 60s**
     - `ai` (`/api/ai-lookup`, `/api/example`): **30 req / 60s**
     - `translate` (`/api/translate`): **35 req / 60s**
     - `tts` (`/api/tts`): **30 req / 60s**
     - `auth` (`/api/auth/refresh`): **12 req / 60s**
     - `payment` (`/api/payment/create-order`): **3 req / 60s** (KHÔNG đưa vào vòng lặp load vì sẽ dính 429 + tạo đơn rác)
   - **Hệ quả thực tế**: Khi chạy từ **1 máy / 1 IP** thẳng lên `hivocab.site`, tổng lưu lượng `/api/corpus` hoặc `/api/tts` vượt 30 req/phút sẽ nhận HTTP `429` theo đúng thiết kế bảo vệ (không phải lỗi server). Vì vậy plan chia 2 chế độ:
     - **Chế độ A — `rate-safe` (bắn trực tiếp `https://hivocab.site`)**: test `smoke` hoặc `load` nhẹ có think-time để đo độ ổn định thật của Production Edge + Cache + WS + Modal mà không vượt quota 1 IP, hoặc đánh dấu `429` là behavior hợp lệ khi stress (`ALLOW_RATE_LIMIT_429=1`).
     - **Chế độ B — `full-throughput` (Staging / Preview hoặc local `wrangler pages dev` + multi-IP runner)**: bơm full 100–200 VUs để tìm ngưỡng nghẽn thật của Durable Object, Supabase connection pool và Modal GPU.

2. **Chống hotlink & CORS/Origin (`functions/api/corpus.js`, `functions/api/battle/[[path]].js`)**:
   - `/api/corpus` trả `403 Forbidden origin` nếu `Origin` lạ hoặc `Sec-Fetch-Site` không phải `same-origin`/`same-site`/`none`.
   - `/api/battle/ws` kiểm tra `Origin` + HMAC signed `ticket` (hết hạn sau 45s).
   - Suite K6 tự động đính kèm `Origin`, `Referer`, `Sec-Fetch-Site: same-origin` y như trình duyệt thật.

3. **Chống đốt tiền AI & upstream (`CKEY`, `Google TTS`, `Modal GPU`)**:
   - `/api/dictionary` chỉ dùng danh sách từ vựng **hot words** đã warm cache (Edge -> KV -> `dictionary_ai_cache`), tránh sinh từ rác làm gọi `api.xah.io` liên tục.
   - `POST /example` và Modal `POST /tts` được đặt cờ tắt/mở (`ENABLE_AI_EXAMPLE=0`, `ENABLE_MODAL_TTS=0` mặc định ở mức tải cao) để tránh tốn credit ngoài ý muốn trừ khi chủ đích test AI.
   - `/api/tts` dùng cố định 10 cụm từ chuẩn để test **Cloudflare Edge Cache (`cacheTtl: 604800`)**, không spam chuỗi ngẫu nhiên gây Google TTS chặn IP Edge.

4. **Authentication Pool**:
   - Không cho mỗi iteration đều gọi `POST /auth/v1/token` (sẽ chạm rate-limit auth của Supabase). `setup()` đăng nhập một lần lấy JWT cho pool tài khoản test (hoặc nhận `AUTH_TOKENS`) rồi phân phối round-robin theo `__VU`.

---

## 2. Phân bổ Persona & Tỉ lệ Lưu lượng Như Thật (100%)

Mỗi iteration đều có **Think Time ngẫu nhiên** mô phỏng thao tác đọc, gõ chữ từng ô (`WordSlotsGrid`), lật flashcard hoặc nghe audio:

| Persona | Tỉ lệ VU | Hành vi thật trên HiVocab | Endpoints / Giao thức | Think Time |
|---|---:|---|---|---|
| **1. Khách & Người đọc lý thuyết** (`browser_guest_corpus`) | **40%** | Mở `/`, `/app`, `/login`, tải CSS/SFX, lướt thư viện Shadowing & Chuyên đề ngữ pháp | `GET /`, `GET /app`, `GET /css/hivocab.min.css`, `GET /data/sound/mech-key-1.wav`, `GET /api/corpus?name=studio-shadowing-index`, `chuyen-de-exercises`, `chuyen-de-theory&exercise_id=...` | 3s – 9s |
| **2. Người học SRS & Nghe/Điền từ** (`learner_study_tts`) | **30%** | Tải thư mục cá nhân, kéo danh sách từ Supabase, nghe phát âm từ vựng khi làm Fill/Listen | `GET /api/topics`, Supabase `GET /rest/v1/topics` + `/rest/v1/words`, `GET /api/tts?text=...&tl=en` | 4s – 10s |
| **3. Tra từ điển & Ví dụ AI** (`dictionary_ai_lookup`) | **15%** | Tra nghĩa + phiên âm khi gặp từ mới; thỉnh thoảng (~10%) bấm tạo câu ví dụ AI | `GET /api/dictionary?word=...`, (optional 10%) `POST /api/example` | 3s – 7s |
| **4. Studio Speaking / PeakFour** (`studio_peakfour`) | **10%** | Mở tab Studio -> prewarm `/health`, tải danh sách giọng Kokoro, (optional) gọi `POST /tts` | `GET /api/corpus?name=studio-voices`, `GET ${STUDIO_URL}/health`, `GET ${STUDIO_URL}/voices`, (optional) `POST ${STUDIO_URL}/tts` | 5s – 12s |
| **5. Battle Arena 1v1 Realtime** (`battle_arena_ws`) | **5%** | Xem BXH, tạo/vào hàng chờ đấu trường, nâng cấp WebSocket, ping/pong, gọi bot và thoát sạch | `GET /api/battle/leaderboard`, `GET /api/battle/topics`, `POST /api/battle/queue`, `WS wss://.../api/battle/ws?ticket=...&roomId=...` | 8s – 12s trong phòng |

---

## 3. Các Giai đoạn Chạy (Test Profiles)

Chọn bằng biến môi trường `-e PROFILE=<name>`:

| Profile | Tổng VUs đỉnh | Thời lượng | Mục đích | Dùng với môi trường nào |
|---|---:|---:|---|---|
| **`smoke`** (mặc định) | 5 VUs (1 VU/persona) | ~45 giây | Xác minh 100% flow, header, JWT, WebSocket ticket, Modal `/health` chạy đúng không 401/403/5xx | Production `hivocab.site` hoặc Preview |
| **`load`** | 30 VUs | 7 phút (1m ramp -> 5m sustain -> 1m down) | Mô phỏng lưu lượng giờ học bình thường (~100–150 người online thực tế có think-time) | Preview / Multi-IP hoặc `ALLOW_RATE_LIMIT_429=1` |
| **`stress`** | 120 VUs | 10 phút (30 -> 60 -> 120 -> 0) | Tìm điểm nghẽn Supabase REST, `BattleRoomDO` nhiều phòng song song, Memory/CPU Worker | Staging / Local / Distributed K6 |
| **`spike`** | 15 -> 150 VUs (trong 20s) | 4 phút | Mô phỏng chiến dịch TikTok/Facebook Promo nổ traffic đột ngột đổ vào `/app` + `corpus` + `topics` | Staging / Multi-IP |
| **`scale_1k`** | **1.000 VUs** (`450/350/130/20/50`) | 7.5 phút | Benchmark mốc 1.000 người học đồng thời, bật tự động `discardResponseBodies: true`, khóa trần Studio `20 VUs` | Preview + `LOADTEST_BYPASS_SECRET` |
| **`scale_5k`** | **5.000 VUs** (`2250/1750/700/30/270`) | 10 phút | Benchmark tải đỉnh 5.000 user; nên chia 5 máy bằng `--execution-segment` (mỗi máy ~1.000 VUs), khóa trần Studio `30 VUs` | Preview + 3–5 VPS / K6 Cloud |

---

## 4. Ngưỡng Đạt / Không Đạt (SLO / Pass-Fail Thresholds)

Đo riêng theo từng tầng bằng k6 `tags` để không bị che khuất bởi thời gian giữ kết nối WebSocket hoặc Modal AI:

- **Tỷ lệ lỗi server (`hivocab_unexpected_5xx`)**: `< 0.5%` (tuyệt đối không để lỗi 500/502/503/504 tràn lan).
- **Static & Edge Pages (`tag: tier=edge_static`)**: `p(95) < 400ms`, `p(99) < 800ms`.
- **Corpus API (`tag: tier=api_corpus`)**: `p(95) < 600ms`.
- **Dictionary Cache-Hit (`tag: tier=api_dict`)**: `p(95) < 500ms` (miss xuống DB `p(95) < 1200ms`).
- **Supabase REST / Topics (`tag: tier=supabase_rest`)**: `p(95) < 800ms`.
- **Battle HTTP + Ticket (`tag: tier=api_battle`)**: `p(95) < 700ms`; **WebSocket RTT (`ping` -> `pong`)**: `p(95) < 250ms`.
- **PeakFour Modal `/health` (`tag: tier=modal_health`)**: `p(95) < 2500ms` (bao gồm đánh thức container warm).
- **Rate-limit (`429`)**:
  - Chế độ `smoke` trên 1 IP: `hivocab_429_rate < 0.05` (5%).
  - Chế độ `stress`/`spike` 1 IP với `ALLOW_RATE_LIMIT_429=1`: không fail assertion do `429`, nhưng báo cáo riêng `%429` để phân biệt *rate-limited* vs *server error*.

---

## 5. Cách Chạy Thực Tế Trên Máy Windows

### Bước 1: Kiểm tra cú pháp script (không gửi request nào)
```powershell
k6 inspect tests\k6\hivocab-load.js
```

### Bước 2: Chạy Smoke Test 5 VUs kiểm tra toàn bộ flow thật
*(Khuyến nghị chạy với tài khoản test phụ thay vì tài khoản admin)*
```powershell
k6 run `
  -e PROFILE=smoke `
  -e BASE_URL=https://hivocab.site `
  -e SUPABASE_URL="https://<project-ref>.supabase.co" `
  -e SUPABASE_ANON_KEY="<anon-key>" `
  -e TEST_USERS="test1@example.com:Pass123!,test2@example.com:Pass123!" `
  tests\k6\hivocab-load.js
```
> Nếu muốn chạy không cần tài khoản Supabase (chỉ chạy Persona 1 Guest/Corpus & Persona 4 Studio `/health`): đặt `SKIP_AUTH=1`, K6 sẽ skip các bước cần JWT (`topics`, `dictionary`, `battle`) thay vì trả 401 giả.

### Bước 3: Chạy Load / Stress Test
```powershell
# Load test trên Preview deployment mới nhất, cho phép ghi nhận 429 khi cùng 1 IP:
k6 run `
  -e PROFILE=load `
  -e BASE_URL=https://36d234d5.hivocab.pages.dev `
  -e ALLOW_RATE_LIMIT_429=1 `
  -e SUPABASE_URL="https://<project-ref>.supabase.co" `
  -e SUPABASE_ANON_KEY="<anon-key>" `
  -e TEST_USERS="test1@example.com:Pass123!,test2@example.com:Pass123!,test3@example.com:Pass123!" `
  tests\k6\hivocab-load.js
```

### Bước 4: Chạy mốc 1.000 – 5.000 VUs trên Preview (không chạm Production)
`functions/_rateLimit.js` chỉ cho phép bypass Rate Limiter qua header `X-Loadtest-Bypass` khi **đủ cả 3 điều kiện**:
1. Hostname là `*.hivocab.pages.dev` hoặc `localhost`/`127.0.0.1` (tuyệt đối chặn `hivocab.site` / `www.hivocab.site`).
2. `env.LOADTEST_BYPASS_SECRET` dài tối thiểu 24 ký tự được gắn trên môi trường Preview và khớp `timingSafeEqual`.
3. Rule không phải `payment` hoặc `webhook`.

```powershell
# Mốc 1.000 VUs trên bản Preview
k6 run `
  -e PROFILE=scale_1k `
  -e BASE_URL=https://<preview-hash>.hivocab.pages.dev `
  -e LOADTEST_BYPASS_SECRET="<secret-min-24-chars>" `
  -e SUPABASE_URL="https://<project-ref>.supabase.co" `
  -e SUPABASE_ANON_KEY="<anon-key>" `
  -e AUTH_TOKENS="jwt1,jwt2,jwt3,..." `
  tests\k6\hivocab-load.js

# Mốc 5.000 VUs chia 5 máy (mỗi máy chạy 1 segment 20% = 1.000 VUs):
k6 run --execution-segment="0:1/5" -e PROFILE=scale_5k -e BASE_URL=https://<preview-hash>.hivocab.pages.dev -e LOADTEST_BYPASS_SECRET="<secret-min-24-chars>" tests\k6\hivocab-load.js
```

### Bước 5: Đọc báo cáo sau khi chạy
Script tự in tóm tắt SLO theo từng tầng ra terminal và xuất JSON chi tiết (nếu truyền `--summary-export=tests\k6\summary.json`). Khi đọc kết quả chú ý 3 điểm:
1. Tách riêng `hivocab_unexpected_5xx` (lỗi thật) khỏi `hivocab_429_rate` (do Rate Limit DO chặn khi 1 IP vượt quota).
2. Kiểm tra `ws_connecting` và `hivocab_ws_rtt_ms` của Battle Arena xem có tăng vọt khi `> 20` phòng mở đồng thời không.
3. Kiểm tra `http_req_duration{tier:modal_health}` để đánh giá tỷ lệ cold-start của container PeakFour trên Modal.
