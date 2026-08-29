# Cờ Caro (Gomoku)

Trò chơi cờ caro chạy trên web bằng **HTML/CSS/JS thuần** — không cần build, không cần server. Chỉ cần mở `index.html` là chơi được.

## Tính năng

- **Màn hình Home** để chọn cấu hình trước khi vào ván.
- **2 chế độ chơi:**
  - 2 người (cùng một máy)
  - Chơi với máy (AI)
- **Độ khó của máy:** Dễ · Bình thường · Khó
- **Số quân thắng:** 4 nước ăn hoặc 5 nước ăn
- **Kích thước bàn:** 10×10, 15×15, 19×19 hoặc tùy chọn (5–30 ô)
- Đánh dấu nước đi cuối, tô sáng hàng quân thắng, nút **Đi lại (Undo)** và **Chơi lại**.
- Giao diện co giãn theo màn hình, chơi được trên điện thoại.

## Cách chạy

Mở trực tiếp `index.html` bằng trình duyệt, hoặc chạy một web server tĩnh:

```bash
# Python
python3 -m http.server 8000
# rồi mở http://localhost:8000
```

## Deploy

Vì chỉ là file tĩnh nên deploy được lên bất kỳ đâu: GitHub Pages, Netlify, Vercel, Cloudflare Pages… chỉ cần upload 4 file: `index.html`, `style.css`, `game.js`, `ai.js`.

## Cấu trúc

| File | Vai trò |
|------|---------|
| `index.html` | Cấu trúc Home + màn hình game + modal kết quả |
| `style.css` | Toàn bộ giao diện, responsive |
| `game.js` | Logic game, kiểm tra thắng/hòa, điều khiển UI, undo |
| `ai.js` | Thuật toán AI (heuristic + look-ahead), 3 mức độ khó |

## AI hoạt động thế nào

- Luôn **bắt nước thắng** của mình và **chặn nước thắng** của đối thủ (mức Dễ đôi khi cố tình bỏ lỡ).
- Đánh giá bàn cờ theo "cửa sổ trượt" `winLen` ô cho cả tấn công lẫn phòng thủ.
- Mức **Khó** thêm look-ahead 1 lượt để tránh bị tạo thế đôi và ưu tiên phòng thủ.
