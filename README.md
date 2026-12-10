# 名城手帖 (Meijō Techō)

以地圖為核心的**日本 100 名城 & 續日本 100 名城（全 200 座）**商用級旅遊與朱印集章 Web 應用程式。支援 **5 國語言（繁體中文、简体中文、日本語、한국어、English）**、**和紙日間 × 墨染夜城 Dark Mode**、**Google Firebase 登入與 Cloud Firestore 跨裝置雲端同步**，以及完整桌面與行動端 RWD。

## 核心特色

- **全 200 座官方名城 5 語檔案**：收錄 No.001（根室半島チャシ跡群）至 No.200（勝連城），提供繁中／簡中／日文／韓文／英文城名、簡介、47 都道府縣、真實座標與實景照片。
- **60fps 互動地圖 × 墨染夜間等高線圖層**：預設使用免 Key、無浮水印的**日本國土地理院淡色地圖**，支援一鍵切換「山城地形圖（標準地形＋陰影起伏）」與深色模式專屬「墨染夜城暗色地圖」。
- **雙座標印章防呆系統**：精準區分「城跡本丸」與「官方印章設置處」，針對 37 座著名離城山城以朱紅虛線對照距離，搭配即時日本時間（JST）5 語營業／休館狀態判讀與一鍵 Google Maps 導航。
- **200 城專屬朱印 SVG 與旅拍手帖**：依城郭結構生成專屬朱紅印章與押印動畫，支援多張旅拍上傳、GPS 距離認證、朱印手帖 200 格圖鑑牆與 1080×1350 高清 PNG 戰績卡匯出。
- **Google Firebase 一鍵登入與免費 Cloud Firestore 同步**：整合 Firebase Auth（Google 登入）與 Cloud Firestore（免費 Spark 方案免綁卡、永不休眠），未登入時亦支援全功能離線本機保存與備份檔移轉。

## 快速啟動

```bash
npm install
npm run dev
```

開啟 http://localhost:3000 即可使用。

## 2 分鐘啟用正式 Google 登入與 Cloud Firestore 雲端同步（免費免綁卡）

1. 前往 [Firebase Console](https://console.firebase.google.com/) 建立專案（維持免費 Spark 方案）。
2. 左側 **Authentication → Sign-in method** 啟用 **Google** 登入（本機測試預設已允許 `localhost`，正式上線時將網域加入「已授權網域」即可）。
3. 左側 **Firestore Database → 建立資料庫**（推薦選 `asia-northeast1` 東京機房，台灣與日本存取最快），並於「規則（Rules）」貼上以下安全規則確保每位旅客僅能讀寫自己的手帖：

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

4. 至 **專案設定 → 新增網頁應用程式 (`</>`)**，複製 6 行設定填入 `.env.local`（參考 `.env.example`）並重啟伺服器，即可立即啟用正式 Google 登入與跨裝置雲端同步。

## 自動部署至 GitHub Pages + PWA 安裝

本專案已內建 [deploy.yml](.github/workflows/deploy.yml)，推送至 `main` 分支即自動建置靜態版本並部署至 GitHub Pages（`https://noworneverev.github.io/japan-castles/`），同時支援 Android Chrome / iOS Safari「加入主畫面」離線 PWA 安裝：

1. **GitHub 儲存庫設定**：
   - **Settings → Pages → Build and deployment → Source** 改選 **GitHub Actions**。
   - **Settings → Secrets and variables → Actions** 加入 6 個 Firebase 設定（`NEXT_PUBLIC_FIREBASE_API_KEY`、`NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`、`NEXT_PUBLIC_FIREBASE_PROJECT_ID`、`NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`、`NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`、`NEXT_PUBLIC_FIREBASE_APP_ID`）。
2. **Firebase 授權網域**：
   - 於 Firebase Console → **Authentication → Settings → 已授權網域（Authorized domains）** 新增 `noworneverev.github.io`，線上版 Google 登入即可正常彈窗授權。
3. **Cloud Firestore 安全規則（支援跨裝置同步、排行榜、城友動態與按讚）**：
   - 於 Firebase Console → **Firestore Database → Rules** 套用以下規則：

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    match /public_profiles/{uid} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.uid == uid;
    }

    match /public_checkins/{docId} {
      allow read: if true;
      allow create: if request.auth != null
                    && request.resource.data.uid == request.auth.uid;
      allow delete: if request.auth != null
                    && resource.data.uid == request.auth.uid;
      allow update: if request.auth != null && (
        (resource.data.uid == request.auth.uid && request.resource.data.uid == request.auth.uid) ||
        (
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['likes']) &&
          request.resource.data.get('likes', {}).diff(resource.data.get('likes', {})).affectedKeys().hasOnly([request.auth.uid])
        )
      );
    }
  }
}
```

