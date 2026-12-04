# Báo cáo Tiến độ Địa phương hóa Song ngữ Anh–Việt (Operly)

**Tài liệu:** `docs/operly-bilingual-localization-progress.md`  
**Cập nhật:** 2026-12-02 (Khắc phục sau Đánh giá Độc lập Phase 1)  
**Giai đoạn hiện tại:** Hoàn thành **Phase 1 + Khắc phục Phase 1**  
**Trạng thái Phase 2:** **CHƯA BẮT ĐẦU** (đang chờ phê duyệt để triển khai tiếp Phase 2)

---

## 1. Tóm tắt Khắc phục Sau Đánh giá Phase 1

Thực hiện khắc phục toàn bộ các vấn đề High và Medium được chỉ ra trong báo cáo đánh giá độc lập Phase 1 trong phạm vi tệp được cấp phép (`domainMappings.ts`, `vi.ts`, `en.ts`, `LanguageContext.tsx`, và tài liệu tiến độ này):

### A. Sửa các vấn đề mức High
1. **Loại bỏ rò rỉ ngôn ngữ chéo từ `mode: 'preserve'` (`prototype/src/locales/domainMappings.ts`):**
   - Thay thế `mode: 'preserve'` bằng chính sách fallback an toàn `mode: 'localized'` (mặc định) cho toàn bộ 8 hàm (`translateDishNameValue`, `translateDishDescriptionValue`, `translateInventoryItemValue`, `translateModifierValue`, `translatePermissionValue`, `translateAreaOrFloorValue`, `translateBackendTextValue`, `translateApiErrorValue`).
   - Khi giá trị chưa có trong từ điển, giao diện chỉ hiển thị nhãn fallback đã địa phương hóa theo ngôn ngữ đang chọn (`DOMAIN_FALLBACK_LABELS`), không để lọt văn bản tiếng Anh sang chế độ tiếng Việt (hoặc ngược lại). Giá trị gốc vẫn được lưu trong `runtimeUnmappedRegistry` (`getUnmappedValues()` / `getUnmappedRecords()`) phục vụ chẩn đoán.
   - Xử lý hai chiều nhất quán cho tên món ăn song ngữ dạng `"English Name (Vietnamese Name)"`: chế độ `en` trả về phần tiếng Anh, chế độ `vi` trả về phần tiếng Việt trong ngoặc thay vì trả nguyên chuỗi trộn hai ngôn ngữ.
2. **Xử lý xung đột khóa trong từ điển trạng thái gộp (`prototype/src/locales/domainMappings.ts`):**
   - Thay thế `ALL_STATUS_DICTIONARY` bằng cơ chế tự động phát hiện khóa mơ hồ (`AMBIGUOUS_STATUS_KEYS`) khi gộp 20 bảng trạng thái, cô lập các khóa có nghĩa khác nhau theo ngữ cảnh (`AVAILABLE`, `HIGH`, `LOW`, `CRITICAL`).
   - Khi truyền rõ `domain` (`tableStatus`, `stockStatus`, `demandLevel`, `recommendationPriority`, `anomalySeverity`), hệ thống trả đúng nghĩa theo ngữ cảnh nghiệp vụ.
   - Khi gọi `translateStatus(status)` không truyền `domain` đối với các khóa mơ hồ (`AVAILABLE`, `HIGH`, `LOW`, `CRITICAL`), hệ thống không tự đoán nghĩa mà trả nhãn fallback yêu cầu chỉ định ngữ cảnh (`Trạng thái cần chỉ định ngữ cảnh` / `Status requires domain context`) và ghi nhận vào chẩn đoán.
3. **Bổ sung đầy đủ các ánh xạ còn thiếu (`prototype/src/locales/domainMappings.ts`):**
   - `dishSales.calculationNote` từ `backend/src/modules/analytics/revenue-analytics.service.ts`.
   - Từ khóa `'ingredient'` trong `INVENTORY_ITEM_MAPPINGS`.
   - Đầy đủ biến thể cho cả 11 món ăn seed trong DB (dạng đầy đủ `"EN (VI)"`, tên tiếng Anh thuần, tên tiếng Việt không dấu như `Pho Bo Dac Biet`, `Goi Du Du Tom`, và tên tiếng Việt có dấu).
   - Tên bàn / khu vực đã xác minh (`VIP Suite 01`, `VIP Suite 02`, `Takeaway #098`, `Takeaway #101`) cùng mẫu nhận diện động cho `VIP Suite ...` và `Takeaway #...`.
   - Bảng ánh xạ thực thể `ENTITY_NAME_MAPPINGS` cho lỗi `not found` (có hoặc không có ID): `User`, `Order`, `OrderItem`, `Bill`, `Payment`, `Table`, `Reservation`, `MenuItem`, `Dish`, `Category`, `InventoryItem`, `Ingredient`, `Anomaly`, `Recommendation`, `Session`, `DiningSession`, `Shift`, `LeaveRequest`, `Promotion`, `Role`.
   - Các lỗi NestJS DTO / Auth / Kho / Khoảng ngày đã xác minh: `startDate must be before or equal to endDate`, `Email already exists`, `Phone number already exists`, `Insufficient stock`, lỗi định dạng/giá trị ngày lịch `YYYY-MM-DD`, và lỗi vượt giới hạn khoảng ngày.

### B. Sửa các vấn đề mức Medium
1. **Hiệu đính thuật ngữ và loại bỏ từ tiếng Anh sót trong bản tiếng Việt (`prototype/src/locales/vi.ts`, `en.ts`, `domainMappings.ts`):**
   - Loại bỏ `(STAR)`, `(PLOWHORSE)`, `(PUZZLE)`, `(DOG)` khỏi `menuProfitability.starTitle` / `plowhorseTitle` / `puzzleTitle` / `underperformerTitle` trong `vi.ts`.
   - Loại bỏ `(Medium Rare)`, `(Medium)`, `(Well Done)` khỏi `MODIFIER_MAPPINGS` tiếng Việt trong `domainMappings.ts`.
   - Loại bỏ wording `BOM COGS` / `COGS` khỏi nhãn tiếng Việt trong `menuProfitability` (`vi.ts`).
   - Sửa `adminConsole.rbacNav` thành `'Vai trò & Phân quyền (SCR-ADM-01)'` (`vi.ts`) và `'Roles & Permissions (SCR-ADM-01)'` (`en.ts`) để bảo đảm đúng ngữ nghĩa và đối xứng 1:1.
   - Thay `'Tình báo tài chính'` thành `'Phân tích Tài chính'` trong `adminConsole.badge` và `adminConsole.sectionFinancial` (`vi.ts`).
2. **Sửa lỗi định dạng và nội suy chuỗi (`prototype/src/context/LanguageContext.tsx`):**
   - `formatDate`: Phân tích an toàn chuỗi chỉ có ngày `YYYY-MM-DD` (đặt mốc UTC giữa ngày và định dạng với `timeZone: 'UTC'`) và dùng múi giờ `Asia/Ho_Chi_Minh` cho timestamp đầy đủ, ngăn lỗi lệch lùi 1 ngày ở các trình duyệt có múi giờ UTC âm.
   - `formatCurrency`, `formatNumber`, `formatPercent`: Chuẩn hóa qua `toValidNumber()`, xử lý thống nhất `null`, `undefined`, chuỗi rỗng `''`/`'   '`, `NaN`, và `boolean` về `'—'`; định dạng tiền tệ `0` và các giá trị số nhất quán theo locale `en-US` / `vi-VN`.
   - `t(path, params)`: Thay `new RegExp` + `replace` bằng `text.split(\`{\${k}}\`).join(String(v))` để các giá trị chứa ký tự `$` (như `$100`, `$&`) được chèn nguyên văn.

---

## 2. Danh sách Tệp đã Thay đổi trong Đợt Khắc phục

| Tác vụ | Đường dẫn tệp | Nội dung chính |
|---|---|---|
| **Cập nhật** | `prototype/src/locales/domainMappings.ts` | Fallback `mode: 'localized'`, phân tách song ngữ tên món, phát hiện & chặn xung đột trạng thái mơ hồ, bổ sung toàn bộ ánh xạ thiếu |
| **Cập nhật** | `prototype/src/locales/vi.ts` | Hiệu đính nhãn ma trận món, bỏ `BOM COGS`, sửa `rbacNav` và `Phân tích Tài chính` |
| **Cập nhật** | `prototype/src/locales/en.ts` | Đồng bộ `adminConsole.rbacNav` thành `'Roles & Permissions (SCR-ADM-01)'` |
| **Cập nhật** | `prototype/src/context/LanguageContext.tsx` | Chuẩn hóa `formatDate`, `formatCurrency`/`formatNumber`/`formatPercent`, sửa nội suy `$` trong `t()` |
| **Cập nhật** | `docs/operly-bilingual-localization-progress.md` | Cập nhật báo cáo khắc phục Phase 1 bằng tiếng Việt |

---

## 3. Kết quả Kiểm tra & Build Thực tế (Sau Chỉnh sửa Cuối)

| Kiểm tra | Lệnh / Phạm vi | Kết quả | Chi tiết |
|---|---|---|---|
| **Kiểm thử đơn vị có mục tiêu (in-memory bằng `esbuild` + `node`)** | Kiểm tra 310 khóa `en.ts`/`vi.ts`, xung đột `AVAILABLE`/`HIGH`/`LOW`/`CRITICAL`, fallback `localized`, tách tên món 2 chiều, ánh xạ mới, `TZ='America/New_York'`, `null`/`undefined`/`''`, nội suy `$100 & $&` | **Đạt (exit code 0)** | Toàn bộ assertion pass; `AVAILABLE` với `tableStatus` → `'Có sẵn'`, với `stockStatus` → `'Còn hàng'`, không truyền `domain` → `'Trạng thái cần chỉ định ngữ cảnh'`; `Pho Bo Dac Biet` → `'Special Traditional Beef Pho'` / `'Phở Bò Đặc Biệt'`; `'Order not found'` → `'Không tìm thấy Đơn hàng.'`; `'Anomaly id-123 not found'` → `'Không tìm thấy Cảnh báo bất thường (id-123).'`. |
| **Kiểm tra TypeScript** | `cd prototype; npx tsc --noEmit` | Có lỗi có sẵn ngoài phạm vi Phase 1 | **0 lỗi** trong tất cả tệp Phase 1; chỉ còn 2 lỗi có sẵn từ trước tại `src/api/auth.ts(42,22)` và `src/api/client.ts(14,22)` (`Property 'env' does not exist on type 'ImportMeta'`). |
| **Build Production (Vite)** | `cd prototype; npm run build` | **Thành công (exit code 0)** | `1957 modules transformed`, build hoàn tất trong `5.41s` (`dist/assets/index-CGh71caT.js` `721.92 kB`). |

---

## 4. Vấn đề / Hạn chế Còn Tồn tại

1. **Nhãn tuần `Tuần W40` (Low-severity):** Tại `prototype/src/components/admin/financial/RevenueAnalyticsView.jsx` dòng 1012 (`bucket.bucket.replace(/^\d{4}-/, t('revenue.trends.weekPrefix') || 'W')`), chữ `'W'` nằm trong chính giá trị `bucket.bucket` (`'2026-W40'`) từ API. Không thể xử lý triệt để chỉ bằng sửa `vi.ts` mà cần sửa regex trong `RevenueAnalyticsView.jsx` (ví dụ `replace(/^\d{4}-W?/, ...)`). Do `RevenueAnalyticsView.jsx` không nằm trong danh sách tệp được phép chỉnh sửa ở đợt khắc phục Phase 1, mục này được giữ nguyên để xử lý ở giai đoạn được cấp phép tiếp theo.
2. **Đấu nối màn hình & dữ liệu runtime (Phase 2–4):** Các hàm dịch mới và `MockStoreProvider` / `App.jsx` / 6 vai trò / các màn hình Tài chính vẫn chưa đấu nối sử dụng các hàm `translate*` vừa bổ sung.
3. **Văn bản tự do chưa có trong từ điển:** Với các chuỗi tự nhập hoàn toàn mới ở runtime chưa ánh xạ, chế độ `localized` trả về nhãn fallback tiếng Việt hoặc tiếng Anh thuần túy để tránh rò rỉ ngôn ngữ chéo, nhưng đồng nghĩa tên riêng của món mới tạo tay sẽ hiển thị nhãn fallback cho đến khi được bổ sung vào từ điển hoặc cơ chế dịch phù hợp.

---

**Xác nhận:**
- Không có bất kỳ thay đổi nào về giao diện (layout, màu sắc, kiểu chữ, kích thước, icon), backend, Prisma schema, seed data, hợp đồng API hay logic tính toán tài chính.
- Không thực hiện bất kỳ thao tác Git làm thay đổi trạng thái nào (`git add`, `commit`, `push`, `merge`, `reset`, `stash`, `checkout`, `clean`).
- **Phase 2 chưa được triển khai** và đang chờ phê duyệt tiếp theo.
