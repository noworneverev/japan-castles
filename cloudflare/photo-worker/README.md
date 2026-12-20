# 名城手帖 — Cloudflare Workers + D1 免綁卡圖床服務

專為《名城手帖》設計的零綁卡、零誤扣風險圖片儲存與快取微服務：

- **100% 免綁信用卡**：使用 Cloudflare Workers Free（每日 10 萬次請求）＋ D1 Free（單庫 500 MB、帳號最多 10 庫共 5 GB、每日 500 萬列讀取 / 10 萬列寫入），超額僅回傳錯誤、絕不扣款。
- **零信任 Firebase RS256 驗證**：直接透過 Google 官方 JWKS 驗證登入使用者的 Firebase ID Token，只有本人能上傳、刪除或清理自己城堡的照片。
- **真正圖片網址與永久快取**：`GET /api/photos/:id` 回傳 `Cache-Control: public, max-age=31536000, immutable`、`ETag`（支援 `304`）、`X-Content-Type-Options: nosniff` 與 `Cross-Origin-Resource-Policy: cross-origin`。
- **檔頭魔數檢查與空間控管**：忽略客戶端 `Content-Type`，直接檢查二進位檔頭（僅放行真 WebP / JPEG / PNG）、單張上限 650 KB、單庫硬上限 460 MB（距離 500 MB 留緩衝）、同城同檔自動 SHA-256 去重、換圖或刪打卡時自動回收舊圖。

---

## 2 分鐘一鍵部署（透過 GitHub Actions，免本機安裝）

1. 前往 [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) → **Create Token** → 選 **Create Custom Token**：
   - **Account** → **D1** → `Edit`
   - **Account** → **Workers Scripts** → `Edit`
   - **Account** → **Account Settings** → `Read`
2. 回到 GitHub Repo 的 **Settings → Secrets and variables → Actions**：
   - 在 **Secrets** 新增 `CLOUDFLARE_API_TOKEN`（貼上剛剛建立的 Token）
   - 在 **Variables** 新增 `CLOUDFLARE_ACCOUNT_ID`（填入你的 Cloudflare Account ID）
3. 打開 GitHub Repo → **Actions** → 選 **Deploy Cloudflare Photo Worker (D1)** → 按 **Run workflow**：
   - Workflow 會自動建立 APAC 機房的 `japan-castles-photos` D1 資料庫、套用 `schema.sql`、並部署 Worker。
4. 複製部署出來的 Worker 網址（例如 `https://japan-castles-photos.<你的子網域>.workers.dev`），填入：
   - GitHub Repo **Settings → Secrets and variables → Actions → Variables**：新增 `NEXT_PUBLIC_PHOTO_API_URL`
   - （選配）本機開發也填入 `.env.local` 的 `NEXT_PUBLIC_PHOTO_API_URL`
5. 到 **Actions → Deploy to GitHub Pages** 按一次 **Run workflow** 重新建置前端，完成！既有 Firestore 的 Base64 舊圖會在下次登入時自動背景轉存進 D1，完全免重傳。

---

## API 端點

| 方法 | 路徑 | 權限 | 說明 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | 公開 | 回傳目前分庫、照片數量與已用位元組 |
| `GET` | `/api/photos/:id` | 公開 | 讀取圖片二進位檔（1 年永久快取 + `ETag`） |
| `POST` | `/api/photos?castleId=59&kind=travel` | Firebase Bearer Token | 上傳二進位 WebP/JPEG/PNG（自動魔數檢查與去重） |
| `DELETE` | `/api/photos/:id` | Firebase Bearer Token（限本人） | 刪除單張圖片並回收 `db_stats` |
| `POST` | `/api/photos/cleanup` | Firebase Bearer Token（限本人） | 傳入 `{ castleId, keepIds }` 清理該城孤兒舊圖 |

> **Observability 備註**：`cloudflare.config.ts` 已依 Cloudflare 最佳實踐啟用 Workers Logs、Traces（5% 取樣）與 Issues；免費方案皆有免費額度，若未來升級 Workers Paid 請留意 [Observability 定價](https://developers.cloudflare.com/observability/pricing/)。
