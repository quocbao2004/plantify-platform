# Store policies the assistant may quote. Source: docs/business/quy-trinh-nghiep-vu-cho-thue-cay.md.
# Keep this file in sync with that document; the assistant must not state policies that are not here.

STORE_POLICIES = {
    "ordering": (
        "Khách chọn cây và kích thước trên website, thêm vào giỏ rồi đặt hàng. "
        "Khách chọn mua đứt hoặc thuê (chỉ những cây được đánh dấu cho thuê mới đặt thuê được)."
    ),
    "payment": (
        "Thanh toán khi nhận hàng (COD) hoặc thanh toán trực tuyến qua VNPay. "
        "Với đơn thuê, lần thanh toán đầu gồm tổng tiền cọc + tiền thuê kỳ 1 (hoặc toàn bộ nếu trả trước) + phí giao nếu có, "
        "hạn 48 giờ sau khi ký hợp đồng, quá hạn đơn tự hủy. Trả theo tháng: hóa đơn kỳ sau gửi 5 ngày trước ngày bắt đầu kỳ."
    ),
    "shipping": (
        "Cửa hàng giao cây tận nơi theo địa chỉ khách nhập khi đặt hàng, khung giờ 08:00-17:30, khách chọn buổi sáng hoặc chiều. "
        "Với đơn thuê: phí giao lần đầu tính theo quận/huyện tại TP. Hồ Chí Minh, từ 20.000đ đến 40.000đ, miễn phí khi tiền thuê từ 1.000.000đ/tháng; thu hồi khi hết hạn miễn phí. "
        "Khách vắng mặt được hẹn lại tối đa 2 lần, lần hẹn lại thứ 2 tính phí 100.000đ."
    ),
    "rental_service": (
        "Khách trả phí thuê hằng tháng để có cây đặt tại nhà/văn phòng; cửa hàng sở hữu cây và lo giao, lắp đặt, chăm sóc định kỳ, "
        "đổi cây khi cây yếu, thu hồi khi hết hạn. Phí thuê đã gồm cây + chậu tiêu chuẩn + đất/giá thể + đĩa lót; chăm sóc tại chỗ "
        "(tưới, cắt tỉa, lau lá, bón phân, phòng sâu bệnh); đổi cây do nguyên nhân tự nhiên không giới hạn số lần trong 3 ngày làm việc; "
        "đổi sang loại cây khác theo sở thích miễn phí 1 lần mỗi 3 tháng (cùng hoặc thấp hơn mức giá). "
        "Không bao gồm: chậu/đôn trang trí cao cấp theo yêu cầu, bồi thường hư hỏng do khách, di dời địa điểm (200.000đ/lượt nội thành)."
    ),
    "rental_terms": (
        "Khách tự chọn ngày bắt đầu và ngày kết thúc, thuê tối thiểu 7 ngày, tối đa 36 tháng. Tiền thuê tính theo tháng, ngày lẻ = giá tháng ÷ 30 × số ngày. Ngày bắt đầu sớm nhất là 2 ngày sau ngày đặt. "
        "Ưu đãi theo mốc thời hạn đã đạt: từ 3 tháng giảm 5% nếu trả trước / 2,5% nếu trả theo tháng; từ 6 tháng giảm 10% / 5%; từ 12 tháng giảm 15% / 7,5%. "
        "Giá được chốt khi đặt, không đổi trong hợp đồng và khi gia hạn. Gia hạn phải gửi trước 3 ngày; không phản hồi thì cây được thu hồi. "
        "Mua lại cây đang thuê: giá mua = giá bán - 50% tổng tiền thuê đã trả cho cây đó, tối thiểu 30% giá bán. Cây chỉ cho thuê thì không mua lại được."
    ),
    "rental_deposit": (
        "Tiền cọc mỗi cây = mức lớn hơn giữa 1 tháng tiền thuê và 30% giá bán của cây đó. Cọc giữ nguyên suốt kỳ thuê, không trừ vào tiền thuê. "
        "Cọc được hoàn trong 7 ngày làm việc sau khi thu hồi cây, sau khi trừ nợ/bồi thường nếu có, hoàn về đúng phương thức đã thanh toán."
    ),
    "rental_care": (
        "Mỗi tháng thuê nhân viên ghé chăm sóc định kỳ 1 lần, vào ngày tròn tháng tính từ ngày bắt đầu thuê "
        "(trùng ngày kỳ hóa đơn; rơi vào Chủ nhật thì dời sang thứ Hai). Khách xem lịch và phiếu chăm sóc ở tab Chăm sóc. Khách được báo lịch trước 1 ngày và được dời lịch tối đa 1 lần mỗi kỳ. "
        "Khách báo cây yếu qua app thì nhân viên đến kiểm tra trong 48 giờ làm việc."
    ),
    "rental_damage": (
        "Hư hỏng do nguyên nhân tự nhiên: cửa hàng xử lý hoặc đổi cây miễn phí. Do khách: nhẹ (gãy cành nhỏ, rụng dưới 30% lá, nứt chậu) "
        "bồi thường 20% giá trị cây ghi trong hợp đồng; nặng (gãy thân chính, mất trên 50% lá, thối rễ do tưới sai) 50%; chết hoặc mất 100%. "
        "Kết luận do khách phải có ảnh và biên bản; khách được khiếu nại trong 3 ngày."
    ),
    "rental_cancellation": (
        "Hủy trước khi ký hợp đồng: không mất phí. Đã thanh toán nhưng chưa giao cây: hoàn 100% cọc + 90% tiền thuê đã trả. "
        "Đang thuê và báo trước từ 7 ngày: hoàn 100% cọc (trừ bồi thường nếu có), không hoàn tiền thuê kỳ đang chạy; "
        "nếu trả trước thì hoàn các tháng chưa dùng nhưng tính lại theo giá không ưu đãi. Báo trước dưới 7 ngày: thêm phí thu hồi gấp 200.000đ."
    ),
}
