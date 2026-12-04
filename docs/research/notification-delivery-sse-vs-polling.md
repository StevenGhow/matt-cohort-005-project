# React Router 8 上的即時送達方式：SSE vs polling

研究問題來源：issue #8。目標情境：Notification bell，頁面開著時新 Notification 要在「數十秒內」出現，包含行動瀏覽器。

本文只整理事實與取捨，**不做 polling vs SSE 的決定**（由後續 ticket 決定）。

信心標記：**[已驗證]** = 直接讀過已安裝套件原始碼或一手文件原文；**[未驗證]** = 推論或未找到一手來源。

---

## 1. 本專案的實際執行環境（讀自 node_modules）

| 項目 | 版本 / 事實 | 來源 |
| --- | --- | --- |
| `react-router`, `@react-router/serve`, `@react-router/express`, `@react-router/node` | 8.3.0 | `package.json` |
| `npm start` | `react-router-serve ./build/server/index.js` | `package.json` |
| HTTP server | Express 5.2.1，**單一 Node process**（沒有 cluster） | `node_modules/@react-router/serve/dist/cli.js` |
| Middleware | `compression()`（1.8.2）在所有 route 之前；`morgan("tiny")` | 同上，第 113 行 |
| Node | v24.14.1（本機） | `node -v` |
| DB | better-sqlite3 12.11.1，單一 `data.db`，`journal_mode = WAL`，lazy 單一 connection | `app/db/index.ts` |
| `ssr` | `true`；沒有 RSC | `react-router.config.ts` |

## 2. Resource route 能否回傳 streaming Response（SSE）

**結論：可以，而且 React Router 的 Express adapter 對 `text/event-stream` 有專門處理。** [已驗證]

- 官方文件：module 只 export `loader`/`action`、沒有 default export 就是 resource route，loader 可直接回傳 `Response`。文件本身**沒有提到 SSE / `text/event-stream`**。
  來源：<https://reactrouter.com/how-to/resource-routes>
- `@react-router/express@8.3.0` 的 `sendRemixResponse`（`node_modules/@react-router/express/dist/index.js` 約第 63 行）：
  ```js
  if (nodeResponse.headers.get("Content-Type")?.match(/text\/event-stream/i)) res.flushHeaders();
  ```
  也就是看到 `text/event-stream` 會立刻送出 headers，不等 body。
- body 透過 `@react-router/node` 的 `writeReadableStreamToWritable` 寫出，**每個 chunk 寫完都會呼叫 `writable.flush()`（若存在）**（`node_modules/@react-router/node/dist/index.js` 約第 107–121 行）。
- Client 斷線：adapter 在 `res.on("close")` 時呼叫 `AbortController.abort()`，所以 loader 拿到的 `request.signal` 會 abort，可用來清掉 interval / listener（同檔約第 41–48 行）。

### 2.1 `compression()` middleware 的影響 [已驗證]

- `compression` 預設 filter 用 `compressible(type)`；`text/event-stream` 不在 mime-db 中，fallback regex `^text\/` 命中 → **會被 gzip**（`node_modules/compressible/index.js`、`node_modules/compression/index.js` `shouldCompress`）。
- gzip 會在 zlib 內 buffer；但 `compression` 在 `res` 上加了 `res.flush()`，而上面的 `writeReadableStreamToWritable` 每個 chunk 都會呼叫 `flush()`，所以事件**應該**仍能即時送出。[已驗證程式路徑；未實測]
- 若要完全跳過壓縮：回應加上 `Cache-Control: no-transform`，`compression` 的 `shouldTransform` 會直接不壓縮（同檔 `cacheControlNoTransformRegExp`）。這個 header 對中間 proxy 也有意義（RFC 9111 no-transform）。

### 2.2 Dev server（`react-router dev` / Vite）

- 未查證 Vite dev middleware 是否與 production 相同的 flush 行為。[未驗證] 建議 prototype 時兩種模式都測。

## 3. 連線數與逾時

### 3.1 Node `http.Server`（Node 24 文件）[已驗證]

來源：<https://nodejs.org/docs/latest-v24.x/api/http.html>

| 設定 | 預設 | 對 SSE 的影響 |
| --- | --- | --- |
| `server.timeout` | `0`（不逾時，v13 起） | 不會因閒置切掉長連線 |
| `server.requestTimeout` | 300000 ms | 只限制「接收完整 request」，**不含 response**；SSE 是 GET 無 body，不受影響 |
| `server.headersTimeout` | min(requestTimeout, 60000) | 只限 request headers |
| `server.keepAliveTimeout` | 文件兩處寫法不一（5000 vs `createServer` 選項 65000） | 只在「最後一個 response 寫完後」才起算，SSE 尚未結束不適用 |

`react-router-serve` 沒有覆寫任何以上設定（`cli.js` 只呼叫 `app.listen`）。[已驗證]

### 3.2 瀏覽器端連線上限 [已驗證]

- MDN：**非 HTTP/2 時，SSE 每個 browser + domain 最多 6 條連線，跨所有分頁共用**；Chrome、Firefox 標記為 Won't fix。HTTP/2 下改為協商的 stream 數（預設 100）。
  來源：<https://developer.mozilla.org/en-US/docs/Web/API/EventSource>
- `react-router-serve` 只起 HTTP/1.1（Express `app.listen`）。若前面沒有終結 HTTP/2 的 proxy，使用者開 6 個分頁就會把同網域其他請求（包含一般導覽、fetch）卡住。實務上常見緩解：只在一個分頁開連線（BroadcastChannel / Web Locks 協調）、或前面加 HTTP/2 proxy。[緩解方式為推論]
- WHATWG spec 也提醒：「支援 per-server 連線上限的 client 在開多個頁面時可能遇到問題」。

### 3.3 Server 端資源 [未驗證，推論]

- 每條 SSE = 一個 open socket + 一個 pending loader + 一份 keep-alive timer。單一 Node process 承受數百到數千條閒置連線通常可行，但沒有針對本專案測量。

## 4. 反向代理 / 部署平台限制

部署目標尚未確定，以下以 nginx 為例。[已驗證]

來源：<https://nginx.org/en/docs/http/ngx_http_proxy_module.html>

- `proxy_buffering` 預設 **on** → 會 buffer upstream 回應，SSE 事件被卡住。可在 nginx 設 `proxy_buffering off`，或由 app 回應 `X-Accel-Buffering: no`（預設會被尊重，除非 `proxy_ignore_headers`）。
- `proxy_read_timeout` 預設 **60s**，計算的是「兩次 read 之間」的間隔 → app 必須在 60 秒內送任何東西（例如 comment 行 `:\n`）否則連線被切。
- WHATWG spec 建議：為了避免 legacy proxy 切掉閒置連線，**約每 15 秒送一個 comment 行**（以 `:` 開頭）。
  來源：<https://html.spec.whatwg.org/multipage/server-sent-events.html>
- 其他平台（CDN、serverless、PaaS 的 idle timeout / response streaming 支援）各不相同，**需等部署目標確定後逐一查**。[未驗證]

Polling 在上述各點都不受影響：它就是普通的短 request。

## 5. 瀏覽器自動重連語意（EventSource）[已驗證]

來源：WHATWG HTML §9.2 <https://html.spec.whatwg.org/multipage/server-sent-events.html>

- 斷線後會自動重連；預設 reconnection time 由實作決定（「大約幾秒」），server 可用 `retry: <ms>` 覆寫。
- 重連時帶 `Last-Event-ID` header（若 server 送過 `id:`），server 可補送漏掉的事件。
- 回應 **status 非 200 或 Content-Type 非 `text/event-stream` → fail the connection，之後不再重連**。所以 session 過期回 401、或 loader 錯誤回 HTML 錯誤頁，EventSource 會永久停止，需要自己處理（監聽 `error` + `readyState === CLOSED` 後手動重建）。
- Spec 介紹段落：可用 HTTP 204 告訴 client 停止重連。
- `EventSource` 無法自訂 request headers；同源 cookie 會帶上，所以本專案的 session cookie 驗證可直接用。[MDN；`withCredentials` 僅與跨源有關]

## 6. 行動瀏覽器 / 背景分頁行為

### 6.1 Chrome（含 Android）[已驗證部分]

- Chrome 88 起 **intensive wake-up throttling**：頁面 hidden 超過 5 分鐘、timer chain ≥ 5、靜音 ≥ 30 秒時，timer 每分鐘只喚醒一次；較輕的情況每秒對齊一次。
  來源：<https://developer.chrome.com/blog/timer-throttling-in-chrome-88>
  → **`setInterval` polling 在背景分頁會被降到約每分鐘一次**。文章沒有說明 EventSource 連線本身是否被節流。
- Page Lifecycle：瀏覽器可把背景頁 **freeze**（timer、fetch callback 都不跑）或 **discard**（直接卸載，無事件）。文件建議 freeze 前關掉網路連線、停止 polling。行動裝置上 `visibilitychange`→hidden 常是最後可靠的事件。
  來源：<https://developer.chrome.com/docs/web-platform/page-lifecycle-api>
- 推論：不論 SSE 或 polling，**背景分頁都不能保證即時**；兩者都應在 `visibilitychange` 回到 visible 時立即抓一次最新狀態。[推論]

### 6.2 iOS Safari / WebKit [未驗證]

- 未找到 WebKit 官方對背景分頁網路連線的明確規格說明。普遍觀察是 app 切到背景後不久，頁面 JS 與網路連線會被暫停，回前景時 EventSource 會觸發 error 並重連。需實機測試。

### 6.3 電池

- WHATWG spec 指出長連線在行動裝置上耗電，並提到可透過 connectionless push（由網路營運商 proxy 代持連線）省電，但這需要網路端支援，實務上無法依賴。[已驗證引文；實務判斷為推論]

既然需求只要求「頁面開著時」數十秒內送達，背景分頁的延遲對兩種方案都是同樣的限制。

## 7. 跨程序如何得知有新 Notification（SQLite 沒有 pub/sub）

### 7.1 同一 process 內 [已驗證架構 + 推論]

- Production 只有一個 `react-router-serve` process，Notification 若都是由 app 內的 action 寫入，可在寫入後用 in-memory `EventEmitter` 通知同一 process 中的 SSE loader。**這只在單一 process 成立**；未來若水平擴充（多 process / 多機器）就失效，需要外部 pub/sub。
- 但 `scripts/seed.ts` 等獨立 process 也會寫同一個 `data.db`，那些寫入不會觸發 in-memory event。

### 7.2 跨 process：`PRAGMA data_version` [已驗證]

來源：<https://www.sqlite.org/pragma.html#pragma_data_version>

- 同一個 connection 兩次讀 `PRAGMA data_version`，若期間**其他 connection**（包含其他 process）commit 過，值就會不同。
- **同 connection 自己的 commit 不會改變值**，而本專案 app 只有一個共用 connection（`app/db/index.ts`），所以 app 自己寫入的 Notification 不會反映在 data_version 上 → 需搭配 7.1，或另開一條專門讀 data_version 的 connection。
- 這仍是 **server 端 polling**（定期查 DB），只是把 N 個 client 的 polling 合併成 server 一個 loop。
- `sqlite3_update_hook` 只在同 connection/同 process 有效；better-sqlite3 未提供此 API（其 lib 中找不到 `update_hook`）。[已驗證 grep]

### 7.3 直接查詢

- 最單純的做法：SSE loader 每 N 秒查 `notifications where user_id = ? and id > lastSeen`。SQLite 本地查詢加索引成本很低，但等於把 polling 搬到 server，每條連線各自一個 timer。[推論]

## 8. Polling 的成本與 React Router revalidation 整合

### 8.1 整合方式 [已驗證]

- `useRevalidator()`：官方描述用途就是「window focus 或 interval polling 等非資料變更的理由」重新驗證頁面資料。
  來源：<https://reactrouter.com/api/hooks/useRevalidator>
- 但 `revalidate()` 會重跑**所有 active loaders**（除非該 route 的 `shouldRevalidate` 回傳 false；文件指出 `shouldRevalidate` 也會擋掉明確的 `useRevalidator` 呼叫）。
  來源：<https://reactrouter.com/how-to/optimize-revalidation>
  → 本專案 `layout.app.tsx` 有 loader，各頁面也都有 loader；用 `useRevalidator` 輪詢會連帶重跑整頁的資料查詢，成本遠高於只查未讀數。
- 替代：bell 元件用 `useFetcher().load("/api/notifications")` 打一個 resource route，只重跑那個 loader；文件指出 `fetcher.load` 在 action 後與 `useRevalidator` 呼叫時也會自動 revalidate，所以使用者自己操作後 bell 也會更新。
- 另外 SSR framework mode 中，**任何導覽與成功的 action 都會重跑 active loaders**，所以若未讀數放在 layout loader 裡，使用者在站內操作時本來就會刷新；polling 只需補「使用者閒置時」的情況。

### 8.2 間隔與成本 [推論]

- 需求是「數十秒內」：例如 15–30 秒間隔，最壞延遲 = 間隔 + 請求時間。
- 每個開著的分頁每間隔一個短 HTTP request + 一個有索引的 SQLite 查詢；request 經過 `compression`、`morgan`（每次都會寫一行 log，log 量會明顯增加）。
- 背景分頁會被 Chrome 降到約每分鐘一次（§6.1），反而自然省成本；可再加上 `document.visibilityState === "hidden"` 時暫停、回到 visible 時立刻抓一次。
- 不受 6 條連線上限、proxy buffering、idle timeout 影響；也沒有 401 後 EventSource 永久停止的問題。

## 9. 取捨對照表

| 面向 | Polling（`useFetcher` + resource route） | SSE（resource route 回傳 `text/event-stream`） |
| --- | --- | --- |
| React Router 8.3 支援 | 原生、文件化 | 可行（adapter 對 event-stream 有 flushHeaders + per-chunk flush），但文件未提及 |
| 延遲 | ≤ 間隔（如 15–30s） | 取決於 server 如何得知新資料（§7）；同 process EventEmitter 可近乎即時 |
| Server 如何得知新資料 | 不需要，client 每次查 | 需 EventEmitter（單 process）或 server 端定期查 DB / `data_version` |
| 連線上限 | 無影響 | HTTP/1.1 下每 browser+domain 6 條，跨分頁共用 |
| Proxy / 平台 | 無特殊需求 | 需關 buffering、送 heartbeat（≤ 15s 建議、nginx 預設 60s 逾時）、確認平台支援長連線 |
| `compression` middleware | 無影響 | 程式路徑上會 flush；建議 `Cache-Control: no-transform` |
| 錯誤 / 登出 | 下一次 request 自然處理 | 非 200 → EventSource 永久停止，需手動重建 |
| 背景分頁（行動） | timer 被節流 / freeze | 連線可能被暫停或切斷；回前景需重連並補資料 |
| 水平擴充 | 無影響 | in-memory 通知失效，需外部 pub/sub |
| 實作 / 測試複雜度 | 低 | 中（stream 生命週期、abort 清理、heartbeat、重連、Last-Event-ID） |

## 10. 尚未解決 / 需 prototype 驗證

1. 實測 production build 下 SSE 經過 `compression()` 是否逐事件送達（預期是，因 per-chunk flush）。
2. Vite dev server 下 SSE 行為。
3. iOS Safari 背景/前景切換時 EventSource 與 polling 的實際行為。
4. 部署平台（尚未決定）的 idle timeout 與 response streaming 支援。
5. 目前誰會寫入 Notification（只有 app action？還是也有背景 script / 排程？）——這決定 §7 是否需要跨 process 偵測。

## 來源

- React Router — Resource Routes: <https://reactrouter.com/how-to/resource-routes>
- React Router — useRevalidator: <https://reactrouter.com/api/hooks/useRevalidator>
- React Router — Optimize Revalidation: <https://reactrouter.com/how-to/optimize-revalidation>
- WHATWG HTML — Server-sent events: <https://html.spec.whatwg.org/multipage/server-sent-events.html>
- MDN — EventSource: <https://developer.mozilla.org/en-US/docs/Web/API/EventSource>
- Node.js v24 — HTTP: <https://nodejs.org/docs/latest-v24.x/api/http.html>
- Chrome — Timer throttling in Chrome 88: <https://developer.chrome.com/blog/timer-throttling-in-chrome-88>
- Chrome — Page Lifecycle API: <https://developer.chrome.com/docs/web-platform/page-lifecycle-api>
- nginx — ngx_http_proxy_module: <https://nginx.org/en/docs/http/ngx_http_proxy_module.html>
- SQLite — PRAGMA data_version: <https://www.sqlite.org/pragma.html#pragma_data_version>
- 已安裝原始碼：`node_modules/@react-router/serve/dist/cli.js`、`node_modules/@react-router/express/dist/index.js`、`node_modules/@react-router/node/dist/index.js`、`node_modules/compression/index.js`、`node_modules/compressible/index.js`
