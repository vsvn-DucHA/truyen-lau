# TODO: Điều khiển từ xa (sang chương bằng phím tắt iPhone)

Trạng thái ngày 28/12/2026: Worker đã deploy (bản `a1b02e41`). FE commit + push lên `main`.
Còn lại: dựng phím tắt trên iPhone (mục 3, 5) và kiểm bản thật (mục 4).

API: `POST https://woker.ducha181-work.workers.dev/_remote/next?phong=<mã phòng>`, header `x-api-key: <khoá>`.
Trả về `{"listeners": <số máy nghe>, "message": "..."}`.

## Mã phòng (mỗi người một phòng)

- Bật công tắc lần đầu: trình duyệt tạo một UUID ngẫu nhiên, lưu vĩnh viễn ở localStorage (`truyen_remote_room`).
- Bảng cài đặt hiện mã + nút "Chép". Dán mã vào `?phong=` trong URL của phím tắt.
- Tắt công tắc: ngừng nghe và xoá link đã lưu trên Worker; **mã giữ nguyên**, không phải sửa phím tắt.
- Mỗi trình duyệt một mã: phím tắt chỉ điều khiển đúng máy có mã đó. Xoá dữ liệu trình duyệt thì mất mã.
- Worker từ chối (400) nếu thiếu hoặc sai mã.

## Cách hoạt động

```text
iPhone ── POST /_remote/next ──► Worker ──► Durable Object ══ WebSocket ══► trang chương
```

- `worker/`: code Worker `woker` (đọc R2 như cũ + điều khiển từ xa).
- `src/scripts/remoteControl.js`: trang chương nghe lệnh, chỉ khi công tắc bật và tab đang hiện.
- Công tắc "Điều khiển từ xa" trong bảng cài đặt đọc, mặc định tắt.

## 1. Deploy Worker

- [x] Ghi lại cấu hình cũ: bản `0a000335`, KV + R2, ngày 2026-05-09, workers.dev. Khớp `wrangler.toml`.
      Code cũ = `worker.js` bỏ phần điều khiển từ xa.
- [x] `npx wrangler@4.177.0 deploy` → bản `a1b02e41`, có binding `REMOTE`. Gọi thiếu khoá trả 401.
- [ ] Mở một chương cũ trên web thật để chắc R2 vẫn đọc được (cần đăng nhập).

Lưu ý: lần deploy này tạo Durable Object mới (migration `v1`), có thể không rollback một nút được.

## 2. Deploy FE

- [x] Commit `8b07d3e`, push `main`. Vercel Production build xong, trang chương có công tắc.

## 3. Phím tắt iPhone

App Phím tắt → **+** → đặt tên "Chương tiếp":

- [ ] Tác vụ **Lấy nội dung của URL** (Get Contents of URL), URL `https://woker.ducha181-work.workers.dev/_remote/next?phong=<mã phòng>`
- [ ] Bấm mũi tên mở rộng: Phương thức **POST**; Đầu đề (Headers) thêm `x-api-key` = khoá đăng nhập web
- [ ] Tác vụ **Lấy giá trị từ điển** (Get Dictionary Value): khoá `message`
- [ ] Tác vụ **Hiển thị thông báo** (Show Notification) với kết quả trên
- [ ] Chạy thử lần đầu: cho phép kết nối tới `workers.dev`. Khi chưa mở trang chương nào phải thấy
      "Không có máy nào đang nghe" (đúng URL + khoá). Thấy lỗi 401 là sai khoá.
- [ ] Gán: Cài đặt → Trợ năng → Cảm ứng → Chạm mặt sau → Chạm hai lần → "Chương tiếp".
      Hoặc Cài đặt → Nút Tác vụ → Phím tắt (iPhone 15 Pro trở lên).

## 5. Widget màn hình chính

- [ ] Giữ màn hình chính → **Sửa** → **Thêm tiện ích** → **Phím tắt** → chọn cỡ nhỏ → **Thêm**
- [ ] Chạm vào widget vừa thêm → **Phím tắt** → chọn "Chương tiếp"
- [ ] (Tuỳ chọn) Màn hình khoá: giữ màn hình khoá → Tuỳ chỉnh → thêm tiện ích Phím tắt

Lưu ý: trang chương chỉ nghe khi tab **đang hiện**. Ra màn hình chính để bấm widget thì Safari bị ẩn,
lệnh không tới ai. Widget chỉ hợp khi iPhone điều khiển **máy khác** (máy tính, iPad).
Đọc ngay trên iPhone thì dùng Chạm mặt sau hoặc nút Tác vụ (mục 3).

## 6. Cách 2: mở chương tiếp ở tab mới (dùng được từ widget, màn hình khoá)

Trang chương (công tắc bật, tab đang hiện) lưu link chương tiếp lên Worker.
`GET /_remote/open` (header `x-api-key`) trả `{"url": "...", "message": "..."}`.

Phím tắt "Mở chương tiếp":
- [ ] **Lấy nội dung của URL**: `https://woker.ducha181-work.workers.dev/_remote/open?phong=<mã phòng>`, Phương thức **GET**, Đầu đề `x-api-key`
- [ ] **Lấy giá trị từ điển**: khoá `url`
- [ ] **Mở URL** (Open URLs) với Giá trị từ điển
- [ ] Gán vào widget (mục 5)

Giới hạn: mỗi lần mở thêm một tab; trang không tự đóng được tab cũ.
Link lưu theo tab hiện ra gần nhất; chương cuối thì `url` là null.

## 4. Kiểm trên bản thật

- [ ] Bật công tắc, bấm phím tắt: sang chương, độ trễ tín hiệu dưới 1 giây
- [ ] Bấm liên tiếp nhiều chương: trang mới tự nối lại
- [ ] Tắt công tắc: phím tắt báo "Không có máy nào đang nghe"
- [ ] Chương cuối: không sang đâu cả, không lỗi
- [ ] Tắt mạng rồi bật lại: tự nối lại
- [ ] Đọc trên iPhone, kích hoạt bằng Chạm mặt sau: Safari không bị che

## Giới hạn đã biết

- Mọi tab cùng trình duyệt (cùng mã phòng) đang hiện và bật công tắc sẽ cùng sang chương.
- Lệnh gửi đúng lúc trang đang tải sẽ bị bỏ.
- Mỗi lần sang chương thêm khoảng 2 request (hạn mức free 100.000/ngày).

## Thử lại trên máy

Trong `worker/`:

```bash
npx wrangler@4.177.0 kv key put SECRET_KEY test-key --binding KV --local
npx wrangler@4.177.0 dev --port 8787
node test.mjs   # ở cửa sổ khác
```
