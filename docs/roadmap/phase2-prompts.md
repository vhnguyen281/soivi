# Phase 2 – Prompt cho Claude Code (VS Code)

Chạy từng prompt theo thứ tự. Mỗi prompt phải kết thúc với:
- test xanh (`make test`, `make web-test`);
- `make lint` sạch, kể cả mypy strict;
- một mục ngắn cuối `docs/DECISIONS.md` nếu có quyết định mới.

Bản này đã sửa ngày 22/12/2026 theo kế hoạch đã chốt (`docs/roadmap/phase2-plan.md`, DECISIONS 22/12 "Phase 2 plan
agreed"). Ba điểm khác bản đầu:
- F1 và F4 đã có từ đợt 07/11/2026, nên các prompt của chúng là **nâng cấp**, không viết lại.
- F1 và F2 chạy trong trình duyệt, không có API POST.
- F6 hoãn.

Quy ước chung:
- API không dùng tiền tố `/v1`.
- Mọi bảng mới đều append-only, chặn sửa bằng trigger như `cma_release`, ghi tên người duyệt và `approved_at`, và
  được tạo qua Alembic.
- Mọi trang kết quả đều có câu miễn trừ trách nhiệm "không phải tư vấn cá nhân".

---

## Prompt P2-0 – Định hướng (đã xong 22/12/2026)

Kết quả nằm ở `docs/roadmap/phase2-plan.md`.

## Prompt P2-1 – F1: nâng cấp hồ sơ rủi ro

Nâng cấp `/ho-so-rui-ro` (`web/lib/riskProfile.ts`, `web/components/RiskQuiz.tsx`). Giữ nguyên slug và tham số `?p=`
/ `?level=` sang `/muc-tieu` và `/phan-bo-theo-muc-tieu`.
- **Bộ câu hỏi:** tách ra `web/lib/questionnaires/risk-v2.json`. File có trường `version`; mỗi câu có trọng số và
  (nếu có) cờ thiên kiến.
- **Ba trục:**
  - năng lực tài chính;
  - hành vi/tâm lý (mức sẵn lòng);
  - kiến thức – kinh nghiệm.
- **Mức rủi ro:**
  - mức = min(năng lực, sẵn lòng);
  - giới hạn theo kỳ hạn giữ như cũ;
  - trục kiến thức chỉ được **hạ** mức: ít kinh nghiệm thì tối đa mức 3, không bao giờ nâng.
- **Cờ thiên kiến:** thêm recency và mental accounting vào loss aversion và overconfidence. Cờ chỉ hiện dưới dạng
  lời nhắc, không phán xét.
- Kết quả hiển thị phiên bản bộ câu hỏi.
- **Test** (Node test runner):
  - biên điểm;
  - câu thiếu;
  - phiên bản sai;
  - năng lực thấp nhưng sẵn lòng cao;
  - kinh nghiệm thấp giới hạn mức 3.
- Câu trả lời không rời trình duyệt.

## Prompt P2-2 – F1: nâng cấp máy tính mục tiêu

Nâng cấp `/muc-tieu` (`web/lib/goals.ts`, `web/components/GoalPlanner.tsx`).
- Thêm P90 vào kết quả, cạnh P10 và P50 đang có.
- Thêm dải P10–P50–P90 theo từng năm cho danh mục được gợi ý. Lấy từ các đường mô phỏng sẵn có, không chạy thêm.
- Giữ seed cố định và giữ nguyên cách trình bày: xác suất đạt và khoảng kết quả, không có lãi/lỗ theo năm.
- Thêm `requiredReturn(target, years, current, monthlyContribution)` vào `web/lib/goals.ts` (hiện chưa có). Hàm giải
  bằng bisection để ra lợi nhuận năm cần có. Kết quả hiển thị cạnh lợi nhuận kỳ vọng của từng danh mục. Test gồm
  trường hợp có nghiệm, vô nghiệm (đã đủ hoặc không thể đạt) và biên.
- Dùng VNCMA đã phát hành. Không cần bộ giả định tạm: công cụ vẫn ẩn khi chưa có danh mục được duyệt.

## Prompt P2-3 – F2: Khám sức khỏe danh mục

**Trình duyệt**
- `web/lib/checkup.ts`:
  - Nhận tỷ trọng theo nhóm: tiền gửi, vàng, BĐS, cổ phiếu, quỹ, USD, tiền mặt.
  - Quy về lớp VNCMA, dùng lại cách gộp nhóm của `web/lib/monitor.ts`. BĐS chỉ ghi nhận, không tối ưu.
  - So với danh mục mẫu cùng mức rủi ro, tính HHI và độ lệch từng lớp, cảnh báo tập trung.
- Trang `/kham-danh-muc` (`web/components/PortfolioCheckup.tsx`) có link sang `/bang-can-doi`. Không gửi dữ liệu lên
  máy chủ.

**Kịch bản stress (số được công bố, phải có nguồn và được duyệt)**
- Cấu hình `data/planning/stress_scenarios.yaml`: mỗi cú sốc ghi lớp tài sản, cửa sổ thời gian, giá trị, nguồn, ngày
  lấy và cờ `estimate`.
- `core/planning/stress.py`:
  - 2022: tính sụt giảm đỉnh–đáy từ chuỗi tổng lợi nhuận tháng trong `market_observation`;
  - 2008 và 2011: nhập tay có nguồn, gắn nhãn "ước tính";
  - 2018: thêm nếu dữ liệu đủ.
- Bảng `stress_scenario_set`, theo mẫu `cma_portfolio_set`: payload, SHA-256, người duyệt, tham chiếu `cma_release`.
- Duyệt trong review app.
- API `GET /planning/stress-scenarios/latest`.
- Test: tính sụt giảm trên fixture, YAML thiếu nguồn bị từ chối, trigger chặn UPDATE/DELETE.

## Prompt P2-4 – F5: Bảng chỉ báo thị trường

**Tính toán**
- `core/indicators/compute.py`: hàm thuần đọc `market_observation` và `savings_rate`.
- Các chỉ báo:
  - CPI so với cùng kỳ;
  - lãi suất thực = lãi 12 tháng trung bình Phase 1 đã duyệt − CPI;
  - P/E VN30 và phân vị (lịch sử 9 năm, ghi rõ);
  - tỷ giá trung tâm USD/VND, thay đổi 12 tháng;
  - lợi suất TPCP 10 năm từ HNX.
- Ngưỡng đèn theo phân vị, cấu hình có phiên bản trong `data/indicators/config.yaml`.
- Câu diễn giải sinh từ mẫu (template), không dùng LLM.
- Giấy phép vnstock: chỉ công bố giá trị hiện tại, phân vị và đèn, không vẽ chuỗi gốc. CPI và tỷ giá ghi nguồn chính
  thức.

**Lưu trữ, duyệt và hiển thị**
- Bảng `indicator_release`: payload, hash cấu hình, phiên bản code, người duyệt.
- Chạy cùng job VNCMA hàng tháng: `python -m pipeline market indicators`.
- Duyệt trong `review_app/indicators_view.py`, cùng lúc với lần duyệt VNCMA.
- API `GET /indicators/latest`, `GET /indicators/{version}`.
- Trang `/chi-bao-thi-truong`, ghi rõ ngày cập nhật.
- Test: phân vị và ngưỡng trên fixture, câu mẫu, trigger. Test không gọi mạng.

## Prompt P2-5 – F3: Góc nhìn SoiVí hàng quý

**Bảng**
- `house_view_release`: phiên bản dạng `2027Q1`, tham chiếu `cma_release`, người duyệt có tên, `approved_at`, trigger
  chặn UPDATE/DELETE.
- `house_view_value`: mỗi lớp tài sản một dòng gồm hướng nghiêng −1/0/+1 và lý do.
- Đây là quan điểm 6–12 tháng, tách khỏi `cma_adjustment` (chỉnh giả định 10 năm của VNCMA).

**Nội dung và quy trình**
- Nội dung: nghiêng theo từng lớp, 3 kịch bản 6–12 tháng, lý do.
- Chủ dự án tự viết. Hệ thống chỉ dựng khung và đưa số liệu (VNCMA, chỉ báo F5). Bản đầu không dùng LLM.
- Luồng: nháp (YAML hoặc form trong `review_app/house_view.py`) → duyệt → phát hành.

**API và trang**
- API `GET /house-view/latest`, `GET /house-view/{version}`.
- Trang `/goc-nhin-soivi`, kèm lưu trữ các kỳ trước.

## Prompt P2-6 – F4: Danh mục mẫu Core/Satellite

- **Core:** 5 danh mục đang có trong `core/cma/portfolios.py`, giữ nguyên.
- **Satellite:** nghiêng mỗi lớp tối đa ±5 điểm % theo F3, vẫn trong giới hạn `data/cma/portfolios.yaml`.
- Lưu bằng payload phiên bản 2 của `cma_portfolio_set`. Không thêm bảng. Duyệt như cũ trong review app.
- Liên kết từng lớp sang trang so sánh Phase 1: `web/lib/classLinks.ts`. Ví dụ `cash` → `/lai-suat-tiet-kiem`, quỹ
  và cổ phiếu → `/quy-dau-tu`.
- Cập nhật `/danh-muc-mau`. `/ho-so-rui-ro`, `/muc-tieu` và `/kham-danh-muc` đọc danh mục mới.

## Prompt P2-7 – F6: Soi sản phẩm (hoãn)

Chỉ làm sau khi có ý kiến pháp lý mới, vì chấm điểm sản phẩm có tên là điều kiện phải xem lại pháp lý (DECISIONS
07/11). Khi mở lại:
- Thiết kế bảng `product` và `product_risk_score` theo `core/versioning.py`. Kiểm tra trùng với `card_product`, sản
  phẩm tiền gửi và quỹ.
- Tiêu chí công khai trong `docs/roadmap/product-risk-method.md`.
- Dữ liệu vào qua review app. Nguồn duy nhất là trang của tổ chức phát hành.
- Trang `/soi-san-pham/[slug]`.
