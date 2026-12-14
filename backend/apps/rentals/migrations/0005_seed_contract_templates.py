from django.db import migrations

HEADER_NAME = "Đầu trang K&B Plants"
FOOTER_NAME = "Chân trang K&B Plants"
CONTRACT_NAME = "Hợp đồng cho thuê và chăm sóc cây cảnh"


def text(value, *marks):
    node = {"type": "text", "text": value}
    if marks:
        node["marks"] = [{"type": mark} for mark in marks]
    return node


def field(key, *marks, fmt="default", condition="always"):
    node = {"type": "variable", "attrs": {"key": key, "format": fmt, "condition": condition}}
    if marks:
        node["marks"] = [{"type": mark} for mark in marks]
    return node


def p(*parts, align=None, indent=0):
    content = [text(part) if isinstance(part, str) else part for part in parts]
    node = {"type": "paragraph", "attrs": {"textAlign": align, "indent": indent}}
    if content:
        node["content"] = content
    return node


def heading(value, level=3, align=None):
    return {
        "type": "heading",
        "attrs": {"level": level, "textAlign": align, "indent": 0},
        "content": [text(value)],
    }


def component(key):
    return {"type": "component", "attrs": {"key": key}}


def doc(*blocks):
    return {"type": "doc", "content": list(blocks)}


def optional(key):
    return field(key, condition="hide_if_empty")


def header_document():
    return doc(
        p(
            field("lessor.name", "bold", fmt="uppercase"),
            " · Hợp đồng số ",
            field("contract.code"),
            align="center",
        ),
    )


def footer_document():
    return doc(
        p(field("lessor.name"), " · Điện thoại: ", field("lessor.phone"), align="center"),
    )


def contract_document():
    return doc(
        p(text("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", "bold"), align="center"),
        p(text("Độc lập - Tự do - Hạnh phúc", "bold"), align="center"),
        p(),
        heading("HỢP ĐỒNG CHO THUÊ VÀ CHĂM SÓC CÂY CẢNH", level=1, align="center"),
        p("Số: ", field("contract.code", "bold"), align="center"),
        p(),
        p(text("Căn cứ Bộ luật Dân sự số 91/2015/QH13 và Luật Thương mại số 36/2005/QH11;", "italic")),
        p(text("Căn cứ nhu cầu và khả năng của hai bên.", "italic")),
        p("Hôm nay, ", field("contract.sign_date", fmt="long"), ", chúng tôi gồm có:"),
        heading("BÊN CHO THUÊ (BÊN A)"),
        p("Tên: ", field("lessor.name", "bold")),
        p("Địa chỉ: ", field("lessor.address")),
        p("Mã số thuế: ", field("lessor.tax_code")),
        p("Người đại diện: ", field("lessor.representative"), " - Chức vụ: ", field("lessor.position")),
        p("Điện thoại: ", field("lessor.phone"), " - Email: ", field("lessor.email")),
        p("Số tài khoản: ", field("lessor.bank_account"), " tại ", field("lessor.bank_name")),
        heading("BÊN THUÊ (BÊN B)"),
        p("Họ tên / Tên công ty: ", field("lessee.name", "bold")),
        p("Địa chỉ: ", field("lessee.address")),
        p("CCCD / Mã số thuế: ", field("lessee.id_number")),
        p("Người đại diện: ", optional("lessee.representative"), " - Chức vụ: ", field("lessee.position")),
        p("Điện thoại: ", field("lessee.phone"), " - Email: ", field("lessee.email")),
        p("Hai bên thống nhất ký hợp đồng với các điều khoản sau:"),
        heading("ĐIỀU 1. CÂY CHO THUÊ"),
        p("1.1. Bên A cho Bên B thuê các cây dưới đây, gồm cây, chậu tiêu chuẩn, đĩa lót và giá thể:"),
        component("plant_table"),
        p("1.2. Địa điểm đặt cây: ", field("contract.delivery_address"), "."),
        p("1.3. Cây thuộc sở hữu của Bên A trong suốt thời hạn thuê. Mỗi cây có mã QR để kiểm tra khi giao, chăm sóc và thu hồi."),
        heading("ĐIỀU 2. THỜI HẠN THUÊ VÀ GIAO NHẬN"),
        p(
            "2.1. Thời hạn thuê là ",
            field("contract.rental_months", "bold"),
            " tháng, từ ngày ",
            field("contract.start_date", "bold"),
            " đến ngày ",
            field("contract.end_date", "bold"),
            ".",
        ),
        p("2.2. Bên A giao và lắp đặt cây trong khung giờ 08:00 - 17:30. Phí giao lần đầu trong nội thành là 150.000 đồng, miễn phí khi tiền thuê từ 1.000.000 đồng/tháng. Thu hồi cây khi hết hạn được miễn phí."),
        p("2.3. Khi nhận cây, hai bên ký biên bản bàn giao ghi mã QR, tình trạng và ảnh của từng cây."),
        p("2.4. Bên B muốn gia hạn phải báo trước ít nhất 03 ngày so với ngày hết hạn. Giá thuê khi gia hạn được giữ nguyên. Nếu không có yêu cầu gia hạn, Bên A thu hồi cây khi hết hạn."),
        heading("ĐIỀU 3. TIỀN THUÊ, TIỀN CỌC VÀ THANH TOÁN"),
        p(
            "3.1. Tiền thuê theo bảng giá tại Điều 1 là ",
            field("contract.monthly_amount", "bold"),
            "/tháng, chưa trừ ưu đãi. Tổng giá trị hợp đồng là ",
            field("contract.total_value", "bold"),
            " (bằng chữ: ",
            field("contract.total_value", "italic", fmt="words"),
            "). Giá đã gồm thuế GTGT.",
        ),
        p(
            "3.2. Bên B đặt cọc ",
            field("contract.deposit_amount", "bold"),
            " (bằng chữ: ",
            field("contract.deposit_amount", "italic", fmt="words"),
            "). Tiền cọc được giữ suốt kỳ thuê và không dùng để trừ tiền thuê hằng tháng.",
        ),
        p("3.3. Bên B chọn một trong hai hình thức trả tiền thuê và không đổi trong thời hạn hợp đồng:"),
        p("☐ Trả trước toàn bộ          ☐ Trả theo tháng", indent=1),
        p("3.4. Lần thanh toán đầu gồm tiền cọc, tiền thuê kỳ đầu (hoặc toàn bộ nếu trả trước) và phí giao nếu có, trong vòng 48 giờ kể từ khi ký hợp đồng. Quá hạn, đơn thuê bị hủy."),
        p("3.5. Nếu trả theo tháng, Bên A gửi hóa đơn trước 05 ngày; hạn thanh toán là ngày bắt đầu kỳ. Chậm 07 ngày, Bên A tạm ngừng chăm sóc cho tới khi được thanh toán. Chậm 15 ngày, Bên A được chấm dứt hợp đồng, thu hồi cây và trừ nợ vào tiền cọc."),
        p("3.6. Tiền cọc được hoàn trong 07 ngày làm việc sau khi thu hồi cây, sau khi trừ các khoản nợ và bồi thường nếu có."),
        heading("ĐIỀU 4. CHĂM SÓC VÀ ĐỔI CÂY"),
        p(
            "4.1. Bên A chăm sóc cây tại chỗ ",
            field("contract.care_interval", "bold"),
            ", gồm tưới, cắt tỉa, lau lá, bón phân và phòng sâu bệnh. Bên A báo lịch trước 01 ngày.",
        ),
        p("4.2. Khi Bên B báo cây yếu, Bên A đến kiểm tra trong 48 giờ làm việc. Cây yếu hoặc chết do nguyên nhân tự nhiên được đổi miễn phí trong 03 ngày làm việc."),
        heading("ĐIỀU 5. TRÁCH NHIỆM CỦA HAI BÊN"),
        p("5.1. Bên A giao cây khỏe, đúng loại, đúng hẹn; chăm sóc đúng lịch, có ảnh báo cáo; bảo mật thông tin của Bên B."),
        p("5.2. Bên B đặt cây đúng vị trí đã thống nhất, không tự di dời cây ra ngoài trời; tạo điều kiện cho nhân viên vào chăm sóc; báo ngay khi cây có dấu hiệu bất thường và thanh toán đúng hạn."),
        heading("ĐIỀU 6. BỒI THƯỜNG"),
        p("6.1. Nếu cây hư hỏng hoặc mất do Bên B, mức bồi thường tính theo giá bán của cây tại Điều 1:"),
        p("- Hư nhẹ (gãy cành nhỏ, rụng dưới 30% lá, nứt chậu): 20% giá bán;", indent=1),
        p("- Hư nặng (gãy thân chính, mất trên 50% lá, thối rễ): 50% giá bán;", indent=1),
        p("- Cây chết hoặc mất: 100% giá bán.", indent=1),
        p("6.2. Kết luận hư hỏng do Bên B phải có ảnh và biên bản. Bên B được khiếu nại trong 03 ngày; Bên A trả lời trong 02 ngày làm việc."),
        heading("ĐIỀU 7. CHẤM DỨT HỢP ĐỒNG VÀ ĐIỀU KHOẢN CHUNG"),
        p("7.1. Bên B muốn chấm dứt trước hạn phải báo trước ít nhất 07 ngày, được hoàn tiền cọc sau khi trừ bồi thường nếu có, và không được hoàn tiền thuê của kỳ đang chạy. Báo trước dưới 07 ngày phải trả thêm phí thu hồi gấp 200.000 đồng."),
        p("7.2. Nếu đã trả trước, Bên B được hoàn tiền các tháng chưa dùng, tính lại theo giá không ưu đãi."),
        p("7.3. Thay đổi cây, địa điểm hoặc thời hạn thuê được lập thành phụ lục hợp đồng."),
        p("7.4. Tranh chấp được giải quyết bằng thương lượng trước. Nếu không thành, một trong hai bên có quyền yêu cầu Tòa án có thẩm quyền giải quyết."),
        p("7.5. Hợp đồng có hiệu lực từ ngày ký, lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản."),
        p(),
        component("signatures"),
    )


def seed(apps, schema_editor):
    ContractTemplate = apps.get_model("rentals", "ContractTemplate")
    LessorProfile = apps.get_model("rentals", "LessorProfile")

    header = ContractTemplate.objects.create(
        name=HEADER_NAME, kind="HEADER", content=header_document(), is_default=True
    )
    footer = ContractTemplate.objects.create(
        name=FOOTER_NAME, kind="FOOTER", content=footer_document(), is_default=True
    )
    ContractTemplate.objects.create(
        name=CONTRACT_NAME,
        kind="CONTRACT",
        content=contract_document(),
        header=header,
        footer=footer,
        is_default=True,
    )
    LessorProfile.objects.create(name="K&B Plants", phone="1900 6868")


class Migration(migrations.Migration):
    dependencies = [("rentals", "0004_rental_contract_documents")]

    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
