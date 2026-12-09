# HERMES AGENT EXECUTION BRIEF: DSE 學姐伴讀遊戲 (MVP v1.0)

## 1. 任務目標 (Objective)
你現在是一名前端與全端產品工程師。請根據本專案包內提供的設計規格、TypeScript 核心引擎 (`src/lib/engine.ts`)、題庫與台詞 JSON (`data/`)，為香港 DSE 考生打造一個 **Mobile-First (`100dvh`) 網頁版「DSE 學姐伴讀遊戲」MVP**。

## 2. 技術棧要求 (Tech Stack)
- **Framework**: Astro + Tailwind CSS + Preact (或 React) Islands
- **Math Rendering**: KaTeX (`katex` + `auto-render` 或 React KaTeX 元件，務必支援 `$...$` 與 `$$...$$` 行內與區塊公式)
- **Persistence**: 零後端架構，所有用戶進度、好感度、SM-2 遺忘曲線狀態、已解鎖圖鑑與秘笈全部儲存於瀏覽器 `localStorage`。
- **Deployment Target**: Cloudflare Pages (純靜態輸出 `dist/`)

## 3. 執行步驟 (Step-by-Step Execution Plan)

### Step 1: 初始化專案與安裝依賴
1. 在當前目錄建立 Astro 專案（啟用 TypeScript 與 Tailwind CSS），安裝 `katex` 與 `@astrojs/react`（或 `@astrojs/preact`）。
2. 將本套件中的 `src/lib/engine.ts` 與 `data/*.json` 複製到 Astro 專案對應目錄中。
3. 執行 `python scripts/process_assets.py --generate-placeholders`（若尚未放入真實 AI 立繪，腳本會自動在 `public/assets/` 生成對應尺寸與表情標籤的佔位圖及 `manifest.json`，確保前端可直接運行）。

### Step 2: 實作核心 Mobile-First 單屏介面 (`100dvh`)
請建立主頁面 `src/pages/index.astro` 並掛載互動主應用，嚴格遵守以下視口比例（手機直向鎖死，避免上下捲動條破壞遊戲感）：
1. **頂部狀態列 (~8% 高度)**:
   - 左側：學姐切換 / 重設測試進度按鈕
   - 中間：本局進度條（例如 `3 / 10`）+ 連擊徽章（`🔥 Combo`）+ 當前題目來源標籤（`SRS 突擊檢查` / `弱點攻堅` / `送分連擊`）
   - 右側：當前學姐好感度等級與進度條（例如 `Lv.2 (65/150 ♥)`）
2. **學姐舞台與回饋區 (~32% 高度)**:
   - 柔和背景 + 學姐半身立繪（根據 `engineResult.senpaiMood` 即時切換圖片，必須在開局前 Preload 所有表情圖以達致 0 延遲切換）。
   - 對話氣泡框：顯示學姐針對 `triggeredTrapTag` 或當前情緒的廣東話台詞（最多 2-3 行，不遮擋臉部）。
   - 好感度飄字動效（如 `+10 ♥` 或亂撳時的 `-2 ♥` 震動提示）。
3. **題目卡片區 (~28% 高度)**:
   - 白色圓角卡片，使用 KaTeX 渲染 `stem`。長公式容器必須加上 `overflow-x-auto` 防止手機螢幕撐爆。
   - 右上角提供 `💡 提示` 按鈕（點擊後展開 `hint`，並將 `usedHint` 標記為 `true`，影響隱性評分）。
   - **降維視覺切換**：當 `currentTier === 2` 時，卡片邊框轉為薄荷綠虛線，頂部顯示 `【起手式拆解】` 標籤；當 `currentTier === 1` 時，顯示 `【概念確認】` 標籤。
4. **拇指答題區 (~32% 高度)**:
   - 渲染 `options`（短選項用 `2x2` 網格，長文字選項用 `1x4` 寬條，按鈕最小高度 `52px`）。
   - 點擊選項後：停留 `1.4 秒` 展示學姐變臉與吐槽氣泡（支援點擊任意處加速跳過），隨後根據 `nextAction` 進入下一題、切換至 `Tier 2` 子題、或彈出 `Tier 1` 急救動畫 Modal。
   - **防亂撳鎖定**：若觸發 `grade === 'SPAM'`（作答時間 `< 2.5s` 且答錯），顯示學姐無奈表情並鎖定選項按鈕 `1.5 秒`。

### Step 3: 實作急救動畫 Modal (`WATCH_REMEDIAL_VIDEO`)
- 當 `triggerVideoRemedial === true` 時，由底部滑出 Bottom Sheet Modal，載入該知識點的 45 秒教學短片（若無實體 MP4，請內建一個模擬 10 秒倒數的動態 SVG 拋物線判別式 $\Delta < 0$ 視覺示範元件，讓測試者完整體驗流程）。
- 播放進度達 80% 後解鎖「明晒！去做 1 條超簡單確認題」按鈕，點擊後進入 `Tier 1` 確認題。

### Step 4: 實作底部導覽列 (`溫習` / `學姐` / `圖鑑`)
1. **溫習 (Study)**: 即上述答題主畫面。
2. **學姐 (Senpais)**: 展示 `data/senpai_roster.json` 中的 8 位學姐：
   - 前 3 位（Yumi、Chloe、Kiki）可直接點擊切換伴讀角色，並查看好感度解鎖進度條。
   - 後 5 位顯示剪影鎖定狀態（Coming Soon）及「投票期待」按鈕（紀錄於 `localStorage`）。
3. **圖鑑 (Collection)**: 分為兩個 Sub-tabs：
   - **生活照圖鑑**: 2 列網格 (`3:4` 比例)，未達指定好感度等級顯示毛玻璃剪影 + 解鎖條件（如 `Yumi Lv.2 解鎖`）；已解鎖可點擊開啟全屏燈箱與學姐日記。
   - **學姐手寫秘笈**: 純 CSS 實現的「方格紙 (Grid Paper) + 螢光筆重點 + 紅筆伏位便利貼」卡片，直接讀取 `data/math_quad_03_pack.json` 中的 `cheatSheet` 資料渲染，支援「⭐ 考前必睇」收藏篩選。

## 4. 驗收標準 (Acceptance Criteria)
- [ ] 在手機視口 (`375x812` / `390x844`) 下無垂直頁面滾動條 (`100dvh` 完美貼合)。
- [ ] 故意在 `Tier 3` 連續答錯 2 次，能自動降級進入 `Tier 2` 起手式拆解題；若 `Tier 2` 再錯，能彈出急救動畫並進入 `Tier 1` 確認題，答對後逐級升回 `Tier 3`。
- [ ] 2.5 秒內亂按錯誤選項能觸發 `SPAM` 警告且不破壞 SM-2 排程。
- [ ] 累積好感度達 `50` 分（約答對 5 題）時，彈出 Toast 通知解鎖首張生活照與手寫秘笈，並可在「圖鑑」分頁正常查看。
- [ ] 執行 `npm run build` 無任何 TypeScript 或建置錯誤。
