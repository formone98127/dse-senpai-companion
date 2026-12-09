# AI 美術資產生成指南與 Prompt 模板

為確保三位首發學姐（Yumi、Chloe、Kiki）畫風高度統一，請先使用 **SDXL / Illustrious / NoobAI** 或 **Midjourney Niji 6** 生成基礎立繪，再用 **Inpainting（局部重繪）** 鎖定 Seed 替換五官表情。

## 一、 全局畫風錨點 (Global Style Anchor)

- **正向畫風詞 (`[STYLE_BASE]`)**:
  `masterpiece, best quality, visual novel character sprite, anime illustration style, clean thin lineart, soft cel shading, vibrant yet gentle colors, upper body portrait, facing viewer, centered composition, isolated on pure solid white background, simple background, no shadow on background`
- **負向詞 (`[NEGATIVE_BASE]`)**:
  `lowres, bad anatomy, bad hands, extra fingers, missing fingers, text, watermark, signature, complex background, scenery, drop shadow, gradient background, 3d, photorealistic, blurry, cropped head`

---

## 二、 三位首發學姐基礎半身立繪 Prompt

### 01. Yumi（溫柔補底型）→ 存為 `raw_assets/yumi_default.png`
```text
masterpiece, best quality, visual novel character sprite, anime illustration style, clean thin lineart, soft cel shading, vibrant yet gentle colors, upper body portrait, facing viewer, centered composition, isolated on pure solid white background, simple background, no shadow on background, 1girl, solo, gentle senior high school girl, long straight warm brown hair with soft bangs, warm amber eyes, wearing a cream knit cardigan over a white collared blouse with a thin beige ribbon, holding a pastel blue notebook and a gel pen with both hands near chest, warm welcoming gentle smile, soft approachable aura
```

### 02. Chloe（毒舌學霸型）→ 存為 `raw_assets/chloe_default.png`
```text
masterpiece, best quality, visual novel character sprite, anime illustration style, clean thin lineart, soft cel shading, vibrant yet gentle colors, upper body portrait, facing viewer, centered composition, isolated on pure solid white background, simple background, no shadow on background, 1girl, solo, sharp-witted top student senior girl, sleek silver-grey hair tied in a high ponytail, sharp violet eyes, wearing thin gold-rimmed glasses, crisp white button-up school blouse with a dark navy ribbon tie, arms crossed holding a red marking pen, confident slight smirk, intelligent and strict aura
```

### 03. Kiki（實戰秒殺型）→ 存為 `raw_assets/kiki_default.png`
```text
masterpiece, best quality, visual novel character sprite, anime illustration style, clean thin lineart, soft cel shading, vibrant yet gentle colors, upper body portrait, facing viewer, centered composition, isolated on pure solid white background, simple background, no shadow on background, 1girl, solo, energetic sporty senior girl, messy short dark teal bob hair with yellow hairpins, bright emerald green eyes, wearing an oversized white and orange streetwear hoodie, white over-ear wireless headphones resting around her neck, holding a dark grey scientific calculator in one hand, lively winking grin, playful confident pose
```

---

## 三、 5 種表情 Inpainting 重繪關鍵字
將基礎立繪放入圖生圖 Inpainting，**僅塗抹眼睛與嘴巴區域**，鎖定同一 Seed，Denoising Strength 設為 `0.45 - 0.55`：

| 檔名後綴 | 表情狀態 | Inpainting 替換關鍵字 |
| :--- | :--- | :--- |
| `_default.png` | 預設微笑 | `gentle closed-mouth smile, calm warm eyes, looking at viewer` |
| `_happy.png` | 開心大笑 | `happy open-mouth smile, bright sparkling eyes, slight blush, cheerful expression` |
| `_amazed.png` | 驚喜崇拜 | `surprised wide eyes, star-shaped highlights in eyes, impressed open mouth, excited blush` |
| `_teasing.png` | 鼓面嬲嬲 | `pouting cheeks, furrowed eyebrows, teasing annoyed glare, puffed cheeks, playful scolding face` |
| `_worried.png` | 擔憂鼓勵 | `worried furrowed eyebrows, gentle concerned eyes, small comforting smile, empathetic expression` |

---

## 四、 生活照圖鑑 Prompt (3:4 直向，配合 IP-Adapter FaceID 或 `--cref`)

- **`raw_assets/yumi_01.png`**: `masterpiece, best quality, anime illustration, 1girl, Yumi, wearing cream knit cardigan over white blouse, standing on a cozy Hong Kong street at golden hour sunset, holding a cup of iced pearl milk tea with a straw, looking back at viewer with a bright happy smile, warm sunset lens flare, soft bokeh city background`
- **`raw_assets/yumi_02.png`**: `masterpiece, best quality, anime illustration, 1girl, Yumi, sitting by the window in a quiet Japanese-style wooden cafe, open math notebook and iced latte on the table, resting chin on her hand looking gently at viewer, warm afternoon sunlight streaming through glass, peaceful study atmosphere`
- **`raw_assets/chloe_01.png`**: `masterpiece, best quality, anime illustration, 1girl, Chloe, silver-grey high ponytail, gold-rimmed glasses, white shirt with sleeves rolled up, sitting in a quiet library study booth under a warm desk lamp, stacks of past papers beside her, pushing up her glasses with a slight proud smirk at viewer, moody evening lighting`
- **`raw_assets/chloe_02.png`**: `masterpiece, best quality, anime illustration, 1girl, Chloe, silver-grey hair blowing gently in the sea breeze, wearing casual off-duty beige trench coat without glasses, standing along Victoria Harbour waterfront promenade at dusk, city lights reflecting on water, rare soft genuine smile looking at viewer`
- **`raw_assets/kiki_01.png`**: `masterpiece, best quality, anime illustration, 1girl, Kiki, short teal bob hair, oversized hoodie with headphones around neck, standing outside a brightly lit convenience store at night, holding two cans of cold soda and snacks, offering one toward the viewer with a playful wink, vibrant neon street bokeh`
- **`raw_assets/kiki_02.png`**: `masterpiece, best quality, anime illustration, 1girl, Kiki, wearing over-ear headphones, sitting on a school rooftop bench against a vibrant orange and purple sunset sky, holding a smartphone and a math formula card, flashing a V-sign with an energetic grin, wind blowing hair, dynamic anime lighting`
