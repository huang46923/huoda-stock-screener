# 達人選股系統 — 免費上線與每日自動更新指南

本系統為純靜態前端（HTML / CSS / JS）搭配自動化真實資料抓取腳本，無須租用付費主機，可用 **GitHub Pages（最推薦，含每工作日 21:00 自動抓真實資料）** 或 **Cloudflare Pages** 免費上線。

---

## 方案 A：GitHub Pages（免費公開網址 ＋ 每日 21:00 自動更新真實台股資料）

專案內已預先建立好自動化工作流：`.github/workflows/deploy-pages.yml` 與跨平台抓資料腳本 `scripts/fetch_real_data.py`。

### 3 分鐘上線步驟：
1. 登入 [GitHub](https://github.com/)，點右上角 **`+` → New repository**，建立一個新的 repo（例如 `huoda-stock-screener`，建議設為 Public 即可免費使用 GitHub Pages）。
2. 將 `C:\Users\jenda\.gemini\antigravity\scratch\huoda-stock-screener` 資料夾內的所有檔案（含 `.github`、`data`、`js`、`scripts`、`index.html`、`styles.css`）上傳或 `git push` 至該 repo 的 `main` 分支。
3. 進入該 repo 的 **Settings → Pages**：
   - **Source** 選擇 **`GitHub Actions`**。
4. 進入 **Actions** 分頁，點選 **`Daily Update & Deploy to GitHub Pages` → Run workflow**。
5. 等待約 1 分鐘完成後，就會獲得專屬公開網址：
   `https://<您的GitHub帳號>.github.io/huoda-stock-screener/`
   - 之後每個工作日晚上 **21:00（台灣時間）**，GitHub 會自動重新抓取最新證交所／櫃買 OpenAPI、FinMind 與 Yahoo 加權指數月線 MACD 並更新網站！
   - *(選用)* 若想抓取更多檔數（例如 100~200 檔），可在 repo 的 **Settings → Secrets and variables → Actions** 新增一個免費註冊的 `FINMIND_TOKEN`。

---

## 方案 B：Cloudflare Pages（直接拖曳資料夾 30 秒上線）

1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → 左側 **Workers & Pages → Create → Pages → Direct Upload**。
2. 直接把整個 `huoda-stock-screener` 資料夾拖曳上傳。
3. 立即獲得 `https://<專案名>.pages.dev` 公開網址，手機與電腦皆可開啟。
4. 日後在本機雙擊 `更新真實台股資料.bat` 更新完資料後，重新拖曳上傳即可更新。
