from decimal import Decimal

RENTAL_DEPOSIT_RATE = Decimal("0.20")
RENTAL_DEPOSIT_PERCENT = 20
CONTRACT_CODE_SUFFIX = "2026/HĐTC-KB"

DEFAULT_LESSOR_INFO = {
    "lessor_name": "CỬA HÀNG CÂY CẢNH K&B PLANTS",
    "lessor_address": "TP. Hồ Chí Minh",
    "lessor_tax_code": "0312345678",
    "lessor_representative": "Đại diện K&B Plants",
    "lessor_position": "Quản lý cửa hàng",
    "lessor_phone": "1900 6868",
    "lessor_email": "contact@kbplants.vn",
    "lessor_bank_account": "0123456789",
    "lessor_bank_name": "Vietcombank - CN TP.HCM",
}

DEFAULT_CONTRACT_TEMPLATE_NAME = "Hợp đồng cho thuê và chăm sóc cây cảnh K&B Plants"
DEFAULT_CONTRACT_TEMPLATE_DESCRIPTION = (
    "Mẫu hợp đồng chuẩn của K&B Plants tự động điền thông tin Bên A, Bên B, "
    "danh mục cây mã QR, thời hạn thuê và tiền đặt cọc 20%."
)
DEFAULT_CONTRACT_HEADER_TEXT = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM · HỢP ĐỒNG THUÊ CÂY CẢNH K&B PLANTS"
DEFAULT_CONTRACT_FOOTER_TEXT = "K&B Plants · Giải pháp cây xanh nội thất & văn phòng"

DEFAULT_CONTRACT_TEMPLATE_HTML = """<div style="font-family: 'Times New Roman', serif; line-height: 1.6; color: #111827;">
  <div style="text-align: center; margin-bottom: 16px;">
    <p style="font-weight: bold; margin: 0;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
    <p style="font-weight: bold; margin: 0;">Độc lập – Tự do – Hạnh phúc</p>
    <p style="margin: 4px 0;">—————o0o—————</p>
    <h2 style="font-weight: bold; margin: 12px 0 4px;">HỢP ĐỒNG CHO THUÊ VÀ CHĂM SÓC CÂY CẢNH</h2>
    <p style="margin: 0;">Số: <strong>{{contract_code}}</strong></p>
  </div>

  <p>Căn cứ Bộ luật Dân sự số 91/2015/QH13 ngày 24 tháng 11 năm 2015;</p>
  <p>Căn cứ Luật Thương mại số 36/2005/QH11 ngày 14 tháng 06 năm 2005;</p>
  <p>Căn cứ nhu cầu và khả năng thực tế của hai bên.</p>
  <p>Hôm nay, ngày {{sign_day}} tháng {{sign_month}} năm {{sign_year}}, tại {{contract_location}}, chúng tôi gồm có:</p>

  <p style="font-weight: bold; margin-top: 12px;">BÊN CHO THUÊ (Gọi tắt là Bên A): {{lessor_name}}</p>
  <ul>
    <li>Địa chỉ trụ sở: {{lessor_address}}</li>
    <li>Mã số thuế: {{lessor_tax_code}}</li>
    <li>Người đại diện: {{lessor_representative}} — Chức vụ: {{lessor_position}}</li>
    <li>Số điện thoại: {{lessor_phone}} — Email: {{lessor_email}}</li>
    <li>Tài khoản ngân hàng: {{lessor_bank_account}} tại Ngân hàng: {{lessor_bank_name}}</li>
  </ul>

  <p style="font-weight: bold; margin-top: 12px;">BÊN THUÊ (Gọi tắt là Bên B): {{lessee_name}}</p>
  <ul>
    <li>Địa chỉ / Trụ sở: {{lessee_address}}</li>
    <li>CCCD / Mã số thuế: {{lessee_id_or_tax}}</li>
    <li>Người đại diện (nếu là tổ chức): {{lessee_representative}} — Chức vụ: {{lessee_position}}</li>
    <li>Số điện thoại: {{lessee_phone}} — Email: {{lessee_email}}</li>
    <li>Địa điểm đặt cây thuê: {{delivery_address}}</li>
  </ul>

  <p>Sau khi bàn bạc, hai bên thống nhất ký kết Hợp đồng cho thuê và chăm sóc cây cảnh với các điều khoản sau đây:</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 1: ĐỐI TƯỢNG HỢP ĐỒNG VÀ DANH MỤC CÂY THUÊ</h4>
  <p>1.1. Bên A đồng ý cho Bên B thuê cây cảnh (kèm chậu, đĩa lót và phụ kiện đi kèm nếu có) theo đúng chủng loại, kích thước, mã tài sản định danh (QR Code) và số lượng chi tiết dưới đây:</p>
  {{plant_items_table}}
  <p>1.2. Mỗi cây cảnh bàn giao được gắn tem mã QR định danh của K&amp;B Plants nhằm phục vụ việc kiểm tra tình trạng sinh trưởng, lịch sử chăm sóc và đối soát khi bàn giao/thu hồi.</p>
  <p>1.3. Tình trạng thực tế của cây và chậu tại thời điểm giao nhận được ghi nhận cụ thể trong Biên bản bàn giao cây cảnh đính kèm Hợp đồng này.</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 2: THỜI HẠN THUÊ VÀ GIAO NHẬN</h4>
  <p>2.1. Thời hạn thuê là <strong>{{rental_months}}</strong> tháng, tính từ ngày <strong>{{start_date}}</strong> đến hết ngày <strong>{{end_date}}</strong>.</p>
  <p>2.2. Bên A có trách nhiệm vận chuyển, bố trí cây tại địa điểm của Bên B vào ngày {{delivery_date}}. Chi phí vận chuyển hai chiều: {{shipping_fee}}.</p>
  <p>2.3. Trước khi hết hạn hợp đồng ít nhất 07 (bảy) ngày làm việc, nếu Bên B có nhu cầu gia hạn, hai bên sẽ ký Phụ lục gia hạn hợp đồng. Trường hợp không gia hạn, Bên A tiến hành thu hồi cây trong vòng 02 (hai) ngày làm việc kể từ ngày kết thúc hợp đồng.</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 3: GIÁ THUÊ, TIỀN ĐẶT CỌC VÀ PHƯƠNG THỨC THANH TOÁN</h4>
  <p>3.1. Tổng giá trị tiền thuê hàng tháng là: <strong>{{monthly_rental_amount}}</strong> (Bằng chữ: {{monthly_rental_amount_words}}). Giá trên chưa bao gồm thuế GTGT (VAT) theo quy định hiện hành.</p>
  <p>3.2. Tiền đặt cọc bảo đảm tài sản: Bên B đặt cọc cho Bên A số tiền là <strong>{{deposit_amount}}</strong> (tương đương <strong>{{deposit_percent}}%</strong> giá trị cây &amp; chậu cho thuê) ngay khi ký hợp đồng. Khoản tiền cọc này sẽ được Bên A hoàn trả đầy đủ cho Bên B trong vòng 03 (ba) ngày làm việc sau khi thanh lý hợp đồng và thu hồi đủ cây đúng hiện trạng (sau khi đã khấu trừ chi phí bồi thường hư hỏng/mất mát nếu có).</p>
  <p>3.3. Kỳ hạn và phương thức thanh toán: Bên B thanh toán tiền thuê định kỳ <strong>{{payment_cycle_months}}</strong> tháng/lần vào đầu mỗi kỳ (từ ngày 01 đến ngày 05 của tháng đầu kỳ) bằng hình thức chuyển khoản vào tài khoản của Bên A hoặc thanh toán trực tuyến trên hệ thống K&amp;B Plants.</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 4: CHẾ ĐỘ CHĂM SÓC, BẢO DƯỠNG VÀ ĐỔI CÂY</h4>
  <p>4.1. Trong suốt thời gian thuê, nhân viên kỹ thuật của Bên A sẽ đến chăm sóc cây định kỳ <strong>{{care_frequency_per_week}}</strong> lần/tuần (vào {{care_weekdays}}) bao gồm: tưới nước, bón phân vi sinh, cắt tỉa lá úa, vệ sinh lá, kiểm tra sâu bệnh và lau chậu.</p>
  <p>4.2. Trường hợp cây có dấu hiệu suy yếu, vàng lá, mất thẩm mỹ do yếu tố sinh học tự nhiên hoặc lỗi kỹ thuật chăm sóc của Bên A, Bên A có trách nhiệm đổi cây thay thế tương đương về chủng loại và kích thước trong vòng 48 giờ kể từ khi nhận được thông báo từ Bên B mà không phát sinh thêm chi phí.</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 5: QUYỀN VÀ NGHĨA VỤ CỦA CÁC BÊN</h4>
  <p>5.1. Nghĩa vụ của Bên A: Bàn giao cây khỏe mạnh, đúng chủng loại, đúng số lượng và mã QR đã cam kết; cử nhân viên đeo thẻ/đồng phục tuân thủ nội quy an ninh tại cơ sở của Bên B khi đến chăm sóc định kỳ; xuất hóa đơn tài chính hợp lệ (nếu Bên B yêu cầu).</p>
  <p>5.2. Nghĩa vụ của Bên B: Thanh toán đầy đủ, đúng hạn tiền thuê và tiền đặt cọc; tạo điều kiện thuận lợi cho nhân viên kỹ thuật của Bên A ra vào chăm sóc cây theo lịch; không tự ý di chuyển cây ra vị trí có điều kiện khắc nghiệt hoặc tự ý bón hóa chất, đổ nước nóng/chất tẩy rửa vào gốc cây.</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 6: TRÁCH NHIỆM BỒI THƯỜNG THIỆT HẠI</h4>
  <p>6.1. Trường hợp cây bị chết, gãy đổ, hư hại nghiêm trọng hoặc vỡ chậu do lỗi chủ quan từ phía Bên B, Bên B có trách nhiệm bồi thường cho Bên A theo Bảng giá trị tài sản đính kèm (tối đa không vượt quá 100% giá bán niêm yết của cây và chậu đó tại K&amp;B Plants).</p>
  <p>6.2. Khoản tiền bồi thường sẽ được đối trừ trực tiếp vào tiền đặt cọc tại Điều 3.2; nếu tiền đặt cọc không đủ, Bên B có nghĩa vụ thanh toán bổ sung phần chênh lệch trong vòng 05 (năm) ngày làm việc.</p>

  <h4 style="font-weight: bold; margin-top: 14px;">ĐIỀU 7: CHẤM DỨT HỢP ĐỒNG VÀ ĐIỀU KHOẢN CHUNG</h4>
  <p>7.1. Một bên muốn chấm dứt hợp đồng trước thời hạn phải thông báo bằng văn bản cho bên kia trước ít nhất 15 (mười lăm) ngày.</p>
  <p>7.2. Mọi tranh chấp phát sinh trong quá trình thực hiện hợp đồng sẽ được hai bên ưu tiên giải quyết thông qua thương lượng, hòa giải hoặc đưa ra Tòa án nhân dân có thẩm quyền tại TP. Hồ Chí Minh giải quyết.</p>
  <p>7.3. Hợp đồng này có hiệu lực kể từ ngày ký và được lập thành 02 (hai) bản có giá trị pháp lý như nhau, mỗi bên giữ 01 (một) bản để thực hiện.</p>

  <table style="width: 100%; margin-top: 28px; text-align: center;">
    <tr>
      <td style="width: 50%; vertical-align: top;">
        <strong>ĐẠI DIỆN BÊN A (BÊN CHO THUÊ)</strong><br />
        <em>(Ký, ghi rõ họ tên và đóng dấu)</em>
      </td>
      <td style="width: 50%; vertical-align: top;">
        <strong>ĐẠI DIỆN BÊN B (BÊN THUÊ)</strong><br />
        <em>(Ký, ghi rõ họ tên và đóng dấu nếu có)</em>
      </td>
    </tr>
  </table>
</div>"""
