# Phase 2 – Công cụ wealth cho người dùng (ý tưởng từ JD CIO Office ACB)

Ngày: 22/12/2026. Bổ sung cho `CLAUDE.md`, `docs/DECISIONS.md` và `docs/vncma/spec.md`; khi mâu thuẫn, ba file đó được ưu tiên.

## Bối cảnh

Các ngân hàng Việt Nam (ACB, Techcombank, VPBank, MB) đang xây CIO Office: House View → khung khẩu vị rủi ro → danh mục mẫu → công cụ cho RM. Soivi xây phiên bản **công khai, minh bạch, cho chính người dùng**, ở cấp lớp tài sản, dựa trên VNCMA.

## Tính năng

| # | Tính năng | Đầu vào | Đầu ra | Phụ thuộc |
|---|---|---|---|---|
| F1 | Đánh giá khẩu vị rủi ro + máy tính mục tiêu | Bảng hỏi 3 trục: năng lực tài chính, hành vi/tâm lý, kiến thức; mục tiêu (số tiền, năm, số vốn hiện có, góp định kỳ) | Mức rủi ro 1–5 (lấy mức thấp hơn giữa năng lực và mức sẵn lòng), cờ thiên kiến, lợi nhuận cần thiết, xác suất đạt mục tiêu | Không (giả định thị trường tạm, có nhãn "placeholder" cho tới VNCMA 2027.1) |
| F2 | Khám sức khỏe danh mục | Tài sản hiện có theo lớp: tiền gửi, vàng, BĐS, cổ phiếu, quỹ, USD, tiền mặt | So với danh mục mẫu cùng mức rủi ro; chỉ số tập trung; stress test 2008, 2011, 2022 | F1, F4 (bản đầu dùng tỷ trọng mẫu tạm) |
| F3 | Soivi View hàng quý | VNCMA + quan điểm 6–12 tháng | Bảng cấp lớp tài sản: dài hạn, 3 kịch bản, nghiêng tăng/giảm tỷ trọng, lý do | VNCMA, review app |
| F4 | Danh mục mẫu | VNCMA, ràng buộc | Ma trận 5 mức rủi ro × Core/Satellite; mỗi lớp trỏ sang trang so sánh Phase 1 | VNCMA, bộ tối ưu `core/cma/` |
| F5 | Bảng chỉ báo thị trường | Pipeline `pipeline/market/` | Mỗi chỉ báo: giá trị, phân vị lịch sử, đèn xanh/vàng/đỏ, một câu diễn giải | Pipeline market |
| F6 | Soi sản phẩm | Dữ liệu sản phẩm Phase 1 + nhập tay có duyệt | Điểm rủi ro 1–5, kịch bản xấu nhất, phí, thanh khoản | Review app |
| F7 | B2B white-label | F1, F2, F4 | API / widget nhúng | Để sau |

Thứ tự: F1 → F2 → F5 → F3 → F4 → F6. F7 sau cùng.

## Nguyên tắc

1. Chỉ cấp lớp tài sản + nội dung giáo dục. Không gợi ý mã cổ phiếu, quỹ cụ thể cho từng người (tư vấn đầu tư chứng khoán cần giấy phép).
2. Miễn trừ trách nhiệm trên mọi trang kết quả.
3. Mọi tham số (giả định, ngưỡng, trọng số câu hỏi) có phiên bản, như `METHODOLOGY_VERSION`.
4. F1, F2 bản đầu chạy phía trình duyệt, không lưu dữ liệu cá nhân trên máy chủ; lưu chỉ khi người dùng đồng ý rõ ràng.
5. Hiển thị xác suất đạt mục tiêu và khoảng kết quả, không hiển thị lãi/lỗ theo ngày (giảm loss aversion).
6. Giả định tạm trước VNCMA phải có nhãn "Giả định tạm – chưa phải VNCMA" trên giao diện.

## Ghi chú xung đột lợi ích

Nếu chủ dự án nhận vai chuyên gia CIO Office tại một ngân hàng, không dùng thông tin nội bộ của ngân hàng đó cho soivi; ranh giới IP ghi trong thỏa thuận.
