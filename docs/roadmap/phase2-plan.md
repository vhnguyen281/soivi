# Phase 2 – Kế hoạch triển khai (kết quả Prompt P2-0)

Ngày: 22/12/2026. Trạng thái: **đã chốt ngày 22/12/2026**: chủ dự án đồng ý mọi đề xuất ở mục 5, slug tiếng Việt
(`/chi-bao-thi-truong`, `/goc-nhin-soivi`). Xem DECISIONS 22/12 "Phase 2 plan agreed". Bộ prompt đã sửa theo.

Đã đọc: `CLAUDE.md`, `docs/DECISIONS.md` (đến mục 2026-12-22), `docs/vncma/spec.md`,
`docs/roadmap/phase2-wealth-tools.md`, `docs/roadmap/phase2-prompts.md`, cùng code hiện có ở `core/`, `api/`,
`review_app/` và `web/`.

## 1. Phát hiện chính: phần lớn F1, F4 và một nửa F2 đã có

`phase2-prompts.md` viết như thể Phase 2 bắt đầu từ đầu. Thực tế, đợt "goals-based planning" ngày 07/11/2026 đã làm
xong phần lớn F1 và F4, cùng một nửa F2. VNCMA 2027.1 đã phát hành, và danh mục mẫu đã được duyệt và đang chạy trên
site.

| # | Đã có (file, quyết định) | Còn thiếu so với roadmap |
|---|---|---|
| F1 | `/ho-so-rui-ro`: `web/lib/riskProfile.ts`, 9 câu, 2 trục năng lực/sẵn lòng, mức = min, giới hạn theo kỳ hạn, cờ loss aversion, overconfidence (DECISIONS 07/11 Phase C). `/muc-tieu`: `web/lib/goals.ts`, Monte Carlo log-normal, seed cố định, xác suất đạt, P10/P50, số tiền góp cho 80%, 3 kịch bản VNCMA (Phase B). `/phan-bo-theo-muc-tieu`, `/bang-can-doi` | Trục thứ 3 "kiến thức – kinh nghiệm" (hiện câu kinh nghiệm nằm trong trục sẵn lòng); bộ câu hỏi có số phiên bản; cờ recency và mental accounting; khoảng P90 và dải theo từng năm |
| F2 | `/bang-can-doi`: `web/lib/monitor.ts` so tỷ trọng thực tế với kế hoạch, hành lang ±5 điểm %, gợi ý mua/bán (DECISIONS 07/11 bước 8) | Trang "khám nhanh" không cần nhập cả bảng cân đối; chỉ số tập trung HHI; **stress test 2008, 2011, 2022** |
| F3 | VNCMA có `cma_adjustment`: chỉnh lợi nhuận kỳ vọng **10 năm** ±1 pp, có lý do | Quan điểm **6–12 tháng** theo lớp tài sản, 3 kịch bản, phát hành hàng quý |
| F4 | `core/cma/portfolios.py`, 5 mức rủi ro, resampling Michaud, giới hạn tỷ trọng, bảng `cma_portfolio_set` bất biến, duyệt trong review app, trang `/danh-muc-mau` (DECISIONS 07/11 Phase A) | Lớp Core/Satellite; liên kết từng lớp tài sản sang trang so sánh Phase 1 |
| F5 | Dữ liệu đã có trong `market_observation`: CPI, lãi suất điều hành và liên ngân hàng, tỷ giá trung tâm, đường cong lợi suất HNX, P/E VN30 và P/E bottom-up mid/small | Toàn bộ phần tính chỉ báo, ngưỡng đèn, câu diễn giải, trang |
| F6 | Không có | Toàn bộ |

**Đề xuất:** P2-1, P2-2, P2-3 và P2-7 đổi từ "tạo mới" sang "nâng cấp cái đang có". Phần việc thật sự mới nằm ở F2
(stress test, HHI), F5, F3 và F6.

## 2. Mâu thuẫn giữa `phase2-prompts.md` và các quyết định đã chốt

Theo `phase2-wealth-tools.md`, khi có mâu thuẫn thì `CLAUDE.md`, `DECISIONS.md` và spec được ưu tiên. Các chỗ cần
sửa trong bộ prompt:

1. **P2-1 và P2-3 đưa F1 sang Python (`core/planning/`) và gọi `POST /v1/planning/...`.** Làm vậy, câu trả lời của
   người dùng sẽ được gửi lên máy chủ. Điều này trái với quyết định pháp lý ngày 07/11 ("No storing of visitors'
   answers. The tools run in the browser") và trái với nguyên tắc 4 của chính roadmap. Đề xuất: giữ logic F1/F2 bằng
   TypeScript, chạy trong trình duyệt, và không thêm API POST.
2. **Tiền tố `/v1`:** API của dự án không dùng tiền tố phiên bản trên đường dẫn (DECISIONS 29/10). Route mới nên đặt
   theo cùng kiểu, ví dụ `GET /indicators/latest`.
3. **"Giả định tạm `placeholder_v0`":** không cần nữa vì VNCMA 2027.1 đã phát hành. Các công cụ hiện chỉ hiện khi đã
   có danh mục được duyệt, nên không có trường hợp phải dùng giả định tạm.
4. **Slug `/ke-hoach/khau-vi-rui-ro`, `/ke-hoach/muc-tieu`:** site đã có `/ho-so-rui-ro`, `/muc-tieu` và trang tổng
   `/lap-ke-hoach`. Đổi slug sẽ làm hỏng các link đang có (link từ bài học, `?p=`, `?level=`). Đề xuất giữ slug cũ.
5. **F2 "BĐS chỉ ghi nhận":** khớp với VNCMA, nơi `real_estate` chỉ dùng để tham chiếu. Không có mâu thuẫn.

## 3. Mỗi tính năng cắm vào đâu

### F1 – nâng cấp hồ sơ rủi ro và máy tính mục tiêu (nhỏ)
- `web/lib/riskProfile.ts`:
  - Tách bộ câu hỏi ra `web/lib/questionnaires/risk-v2.json`. File có trường `version`, trọng số và cờ thiên kiến
    của từng câu.
  - Thêm trục kiến thức – kinh nghiệm. Trục này chỉ được **hạ** mức rủi ro (người ít kinh nghiệm bị giới hạn ở mức
    3), không bao giờ nâng.
  - Thêm cờ recency và mental accounting.
- Kết quả hiển thị số phiên bản bộ câu hỏi, để người dùng biết mình làm theo bản nào.
- `web/lib/goals.ts`: thêm P90 và dải P10–P50–P90 theo từng năm (dữ liệu đã có trong các đường mô phỏng).
- Không thêm bảng, không thêm API.

### F2 – Khám sức khỏe danh mục (vừa)
- **Trình duyệt:** `web/lib/checkup.ts`.
  - Nhận tỷ trọng theo 7 nhóm: tiền gửi, vàng, BĐS, cổ phiếu, quỹ, USD, tiền mặt.
  - Quy về các lớp VNCMA, dùng lại cách gộp nhóm của `monitor.ts`.
  - Tính HHI, độ lệch từng lớp so với danh mục mẫu cùng mức, cảnh báo tập trung.
  - Áp các cú sốc stress.
- **Trang:** `/kham-danh-muc`, component `PortfolioCheckup.tsx`. Trang này có link sang `/bang-can-doi` để ai muốn kế
  hoạch đầy đủ thì sang đó.
- **Kịch bản stress** là số được công bố, nên phải có nguồn và được duyệt:
  - Cấu hình `data/planning/stress_scenarios.yaml`: mỗi cú sốc ghi lớp tài sản, cửa sổ thời gian, giá trị, nguồn,
    ngày lấy và cờ `estimate`.
  - Tính toán: `core/planning/stress.py`. Số nào có dữ liệu trong `market_observation` (chủ yếu 2022) thì tính sụt
    giảm từ đỉnh xuống đáy theo chuỗi tổng lợi nhuận tháng. Số nào không có dữ liệu (phần lớn 2008, 2011) thì nhập
    tay kèm nguồn.
  - Duyệt trong review app; bản đã duyệt lưu vào **bảng mới `stress_scenario_set`**. Bảng này append-only, chặn sửa
    bằng trigger, có payload, SHA-256, người duyệt, và tham chiếu `cma_release`. Mẫu giống hệt `cma_portfolio_set`.
  - API: `GET /planning/stress-scenarios/latest`.

### F5 – Bảng chỉ báo thị trường (vừa)
- **Tính toán:** `core/indicators/`.
  - `compute.py`: các hàm thuần tính giá trị và phân vị từ `market_observation`.
  - Ngưỡng đèn có phiên bản trong `data/indicators/config.yaml`.
- **Chỉ báo:**
  - CPI so với cùng kỳ;
  - lãi suất thực = lãi 12 tháng trung bình (Phase 1, đã duyệt) − CPI;
  - P/E và phân vị (lịch sử 9 năm, ghi rõ). Roadmap ghi P/E VN-Index, nhưng hiện chỉ có P/E VN30 và P/E
    bottom-up mid/small, nên đề xuất dùng VN30;
  - tỷ giá trung tâm USD/VND, thay đổi 12 tháng;
  - lợi suất TPCP 10 năm từ HNX.
- **Câu diễn giải:** sinh từ mẫu (template) theo vùng phân vị, không dùng LLM.
- **Lưu trữ:** **bảng mới `indicator_release`**, append-only. Mỗi lần chạy hàng tháng là một bản gồm payload,
  hash cấu hình, phiên bản code và tham chiếu tới dữ liệu đầu vào.
- **Lịch chạy và duyệt:**
  - Chạy cùng job VNCMA hàng tháng trên Mac: `python -m pipeline market indicators`.
  - Duyệt trong `review_app/indicators_view.py`.
- **API:** `GET /indicators/latest`, `GET /indicators/{version}`.
- **Trang:** đề xuất `/chi-bao-thi-truong`, để trong nhóm menu "So sánh" hoặc "Minh bạch".

### F3 – Soivi View hàng quý (vừa)
- **Bảng mới:**
  - `house_view_release`: phiên bản dạng `2027Q1`, tham chiếu `cma_release`, người duyệt có tên, `approved_at`,
    trigger chặn UPDATE/DELETE.
  - `house_view_value`: mỗi lớp tài sản một dòng gồm hướng nghiêng −1/0/+1 và lý do. Ba kịch bản lưu trong payload.
- **Không trùng `cma_adjustment`:** bảng đó chỉnh giả định 10 năm và nằm trong mô hình VNCMA. F3 là quan điểm ngắn
  hạn, đứng tách riêng và không thay đổi danh mục mẫu, trừ khi F4 dùng nó cho phần Satellite.
- **Luồng:** nháp dạng YAML hoặc form trong review app (`review_app/house_view.py`) → duyệt → phát hành.
- **API:** `GET /house-view/latest`, `GET /house-view/{version}`.
- **Trang:** `/goc-nhin-soivi` (đề xuất slug tiếng Việt) kèm lưu trữ các kỳ trước.

### F4 – Danh mục mẫu: Core/Satellite (nhỏ đến vừa)
- **Core** là 5 danh mục đang có, không đổi.
- **Satellite** là phần nghiêng theo F3 trong một biên độ cố định, ví dụ ±5 điểm % mỗi lớp, vẫn nằm trong giới hạn
  của `portfolios.yaml`.
- Thêm vào `core/cma/portfolios.py` và payload `cma_portfolio_set` (payload phiên bản 2). Không thêm bảng.
- Liên kết từng lớp sang trang Phase 1: `web/lib/classLinks.ts`. Ví dụ `cash` → `/lai-suat-tiet-kiem`, `corp_bond`
  và `eq_*` → `/quy-dau-tu`.
- **Phụ thuộc F3**, nên làm F4 sau F3. Thứ tự trong roadmap đã như vậy.

### F6 – Soi sản phẩm (lớn, đề xuất hoãn)
- Cần bảng sản phẩm và bảng điểm theo `core/versioning.py`: `product`, `product_risk_score` (có phiên bản). Bảng
  `product` sẽ trùng một phần với `card_product`, các sản phẩm tiền gửi và quỹ đang có.
- Đây là chấm điểm **từng sản phẩm có tên**. Quyết định pháp lý 07/11 ghi rõ phải xem lại pháp lý trước khi "naming
  specific funds, ETFs or stocks".
- Nguyên tắc 1 (nguồn duy nhất là trang của ngân hàng hoặc tổ chức phát hành) cũng áp dụng ở đây.

## 4. Bảng mới và chuyện trùng lặp

| Bảng | Tính năng | Trùng với bảng có sẵn? |
|---|---|---|
| `stress_scenario_set` | F2 | Không. Theo mẫu `cma_portfolio_set` |
| `indicator_release` | F5 | Không. Chỉ đọc từ `market_observation` và `savings_rate` |
| `house_view_release`, `house_view_value` | F3 | Không trùng `cma_adjustment` (khác kỳ hạn và mục đích, xem F3) |
| (không thêm) | F1, F4 | F4 mở rộng payload của `cma_portfolio_set` |
| `product`, `product_risk_score` | F6 | Trùng một phần `card_product`, sản phẩm tiền gửi, quỹ. Thiết kế sau |

Mọi bảng mới đều append-only, chặn sửa bằng trigger như `cma_release`, ghi tên người duyệt và `approved_at`, và
được tạo qua Alembic.

## 5. Rủi ro và câu hỏi anh cần chốt

### Rủi ro
1. **Pháp lý.**
   - F3 là quan điểm ngắn hạn "nghiêng tăng/giảm", gần với khuyến nghị hơn VNCMA.
   - F6 chấm điểm từng sản phẩm có tên, đúng vào điều kiện "phải xem lại pháp lý" ghi trong DECISIONS 07/11.
2. **Dữ liệu 2008 và 2011.**
   - Phần lớn chuỗi bắt đầu muộn: lợi suất HNX từ 2013, P/E từ 2017, tỷ giá trung tâm thu từ 2016 trở đi.
   - Vì vậy hai kịch bản này chủ yếu là số ước tính từ nguồn thứ cấp và phải gắn nhãn rõ.
3. **Giấy phép vnstock.**
   - Chỉ được công bố số liệu dẫn xuất, không công bố chuỗi gốc.
   - F5 chỉ nên hiện giá trị hiện tại kèm phân vị và đèn, không vẽ đường giá gốc lấy từ vnstock.
   - CPI và tỷ giá nên ghi nguồn chính thức (Cục Thống kê, NHNN).
4. **Độ tươi dữ liệu.**
   - F5 chạy theo job hàng tháng trên Mac. Mac tắt thì bảng chỉ báo cũ đi, nên trang phải hiện rõ "cập nhật ngày".
   - Hiện lãi suất được duyệt lần cuối ngày 29/10/2026, và nguyên nhân chưa được kiểm tra.
5. **Gánh nặng duyệt.** Nguyên tắc 4 yêu cầu người duyệt mọi thay đổi, nên F5 thêm một lần duyệt mỗi tháng và F3
   thêm một lần duyệt mỗi quý.
6. **Build site phụ thuộc API.** Thêm trang thì build gọi API nhiều hơn. Khi máy Fly đang tắt, build dễ lỗi quá thời
   gian (đã gặp ngày 22/12).

### Câu hỏi cần chốt
1. Giữ F1 và F2 chạy trong trình duyệt bằng TypeScript, bỏ `core/planning/risk_profile.py`, `goals.py` và các API
   POST? *(Đề xuất: có.)*
2. Giữ slug cũ `/ho-so-rui-ro`, `/muc-tieu` thay cho `/ke-hoach/...`? *(Đề xuất: giữ.)*
3. Trục kiến thức – kinh nghiệm chỉ được hạ mức rủi ro (giới hạn mức 3 khi ít kinh nghiệm)? *(Đề xuất: có.)*
4. F2 là trang riêng `/kham-danh-muc` có link sang `/bang-can-doi`, hay gộp vào `/bang-can-doi`? *(Đề xuất: trang
   riêng.)*
5. Stress 2008 và 2011: chấp nhận số ước tính từ nguồn thứ cấp có ghi nguồn và nhãn "ước tính"? Hay chỉ dùng kịch
   bản đủ dữ liệu của mình (2018, 2020, 2022)? *(Đề xuất: 2022 tính từ dữ liệu, 2008 và 2011 nhập tay có nguồn, kèm
   thêm 2018 nếu đủ dữ liệu.)*
6. F5: anh duyệt một lần mỗi tháng trong review app, gộp với lần duyệt VNCMA? *(Đề xuất: có.)*
7. Slug F5 và F3: `/chi-bao-thi-truong` và `/goc-nhin-soivi`, hay giữ `/thi-truong/chi-bao` và `/soivi-view` như
   roadmap?
8. F3: anh tự viết nội dung mỗi quý, hệ thống chỉ cung cấp khung và số liệu? Có cho LLM viết nháp (qua review app)
   không? *(Đề xuất: anh viết, không dùng LLM ở bản đầu.)*
9. F4 Satellite: biên độ nghiêng ±5 điểm % mỗi lớp theo F3, vẫn trong giới hạn `portfolios.yaml`?
10. F6: hoãn tới khi xin ý kiến pháp lý lại? Nếu làm thì bắt đầu với loại sản phẩm nào (bảo hiểm liên kết đầu tư,
    trái phiếu bán qua ngân hàng, chứng chỉ tiền gửi)?

## 6. Thứ tự đề xuất sau khi chốt

| Bước | Nội dung | Thay cho prompt |
|---|---|---|
| 1 | F1 nâng cấp: trục 3, bộ câu hỏi có phiên bản, P90 | P2-1, P2-2, P2-3 |
| 2 | F2: `/kham-danh-muc`, HHI, `stress_scenario_set` | P2-4 |
| 3 | F5: `indicator_release`, `/chi-bao-thi-truong` | P2-5 |
| 4 | F3: `house_view_release`, `/goc-nhin-soivi` | P2-6 |
| 5 | F4: Core/Satellite, liên kết Phase 1 | P2-7 |
| 6 | F6, sau khi có ý kiến pháp lý | P2-8 |

Sau khi anh chốt, em sẽ:
- cập nhật `phase2-prompts.md` cho khớp;
- ghi các quyết định vào `docs/DECISIONS.md`.
