"""
Validate and render contract documents.

The editor sends its document as JSON. Only the node types below are accepted and every
text is escaped here, so no HTML written by a client ever reaches the printed contract.
"""
import re
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from html import escape
from typing import Any

from django.utils import timezone

from apps.rentals.constants.contracts import (
    BLANK_PLACEHOLDER,
    COMPONENT_PLANT_TABLE,
    CONTRACT_COMPONENT_KEYS,
    CONTRACT_FIELD_TYPES,
    DOCUMENT_INVALID_ERROR,
    DOCUMENT_TOO_LARGE_ERROR,
    DOCUMENT_UNKNOWN_FIELD_ERROR,
    FIELD_CONDITIONS,
    FIELD_FORMATS,
    LESSEE_FIELD_MAX_LENGTHS,
    MAX_DOCUMENT_DEPTH,
    MAX_DOCUMENT_NODES,
    SHORT_BLANK_PLACEHOLDER,
    FieldCondition,
    FieldFormat,
    FieldType,
)
from apps.rentals.models import (
    ContractTemplate,
    LessorProfile,
    RentalContract,
    RentalOrder,
    RentalOrderDetail,
)
from apps.rentals.services.vietnamese_text import (
    format_date,
    format_date_long,
    format_money,
    format_money_words,
)
from apps.rentals.utils.rental_periods import format_rental_term

CARE_INTERVAL_TEXT = "1 lần/tháng, vào ngày tròn tháng tính từ ngày bắt đầu thuê"
MAX_INDENT = 8
INDENT_STEP_PX = 32
MAX_CELL_SPAN = 20

_NODE_TYPES = frozenset({
    "doc", "paragraph", "heading", "text", "hardBreak", "bulletList", "orderedList", "listItem",
    "horizontalRule", "table", "tableRow", "tableHeader", "tableCell", "variable", "component",
})
_MARK_TAGS = {"bold": "strong", "italic": "em", "underline": "u"}
_MARK_TYPES = frozenset({*_MARK_TAGS, "textStyle"})
_ALIGNMENTS = frozenset({"left", "center", "right", "justify"})
_COLOR_PATTERN = re.compile(r"#[0-9a-fA-F]{3,8}")
_FONT_SIZE_PATTERN = re.compile(r"\d{1,2}(\.\d)?(px|pt)")


class DocumentError(ValueError):
    """The editor document is not one this module can render."""


@dataclass
class ContractData:
    """What a contract document is filled with; works for unsaved contracts too."""

    order: RentalOrder | None = None
    # Chỉ cần truyền khi đơn chưa lưu; nếu không, danh sách cây được đọc từ đơn.
    details: list[RentalOrderDetail] | None = None
    code: str = ""
    sign_date: date | None = None
    start_date: date | None = None
    end_date: date | None = None
    total_value: Decimal | None = None
    deposit_amount: Decimal | None = None
    lessee_info: dict[str, str] = field(default_factory=dict)
    # Ngày cửa hàng duyệt yêu cầu và lập hợp đồng, in dưới chữ ký Bên A.
    approved_date: date | None = None

    @classmethod
    def from_contract(cls, contract: RentalContract) -> "ContractData":
        return cls(
            order=contract.rental_order,
            code=contract.contract_code,
            # Bản chưa ký ghi ngày hôm nay: khách ký ngày nào thì bản ký lưu đúng ngày đó.
            sign_date=timezone.localdate(contract.signed_date) if contract.signed_date else timezone.localdate(),
            start_date=contract.start_date,
            end_date=contract.end_date,
            total_value=contract.total_value,
            deposit_amount=contract.deposit_amount,
            lessee_info=contract.lessee_info,
            approved_date=timezone.localdate(contract.created_at) if contract.created_at else None,
        )


def _attrs(node: dict) -> dict:
    attrs = node.get("attrs")
    return attrs if isinstance(attrs, dict) else {}


def validate_document(document: Any) -> None:
    """Raise DocumentError unless every node of the editor document is supported."""
    if not isinstance(document, dict) or document.get("type") != "doc":
        raise DocumentError(DOCUMENT_INVALID_ERROR)

    remaining = MAX_DOCUMENT_NODES
    stack = [(document, 1)]
    while stack:
        node, depth = stack.pop()
        remaining -= 1
        if remaining < 0 or depth > MAX_DOCUMENT_DEPTH:
            raise DocumentError(DOCUMENT_TOO_LARGE_ERROR)
        node_type = node.get("type") if isinstance(node, dict) else None
        if not isinstance(node_type, str) or node_type not in _NODE_TYPES:
            raise DocumentError(DOCUMENT_INVALID_ERROR)

        if node_type == "text" and not isinstance(node.get("text"), str):
            raise DocumentError(DOCUMENT_INVALID_ERROR)
        marks = node.get("marks") or []
        if not isinstance(marks, list) or any(
            not isinstance(mark, dict) or str(mark.get("type")) not in _MARK_TYPES for mark in marks
        ):
            raise DocumentError(DOCUMENT_INVALID_ERROR)
        if node_type == "variable":
            _validate_variable(_attrs(node))
        elif node_type == "component" and str(_attrs(node).get("key")) not in CONTRACT_COMPONENT_KEYS:
            raise DocumentError(DOCUMENT_UNKNOWN_FIELD_ERROR.format(key=_attrs(node).get("key")))

        children = node.get("content") or []
        if not isinstance(children, list):
            raise DocumentError(DOCUMENT_INVALID_ERROR)
        stack.extend((child, depth + 1) for child in children)


def _validate_variable(attrs: dict) -> None:
    key = attrs.get("key")
    field_type = CONTRACT_FIELD_TYPES.get(key) if isinstance(key, str) else None
    if field_type is None:
        raise DocumentError(DOCUMENT_UNKNOWN_FIELD_ERROR.format(key=key))
    if attrs.get("format", FieldFormat.DEFAULT) not in FIELD_FORMATS[field_type]:
        raise DocumentError(DOCUMENT_INVALID_ERROR)
    if attrs.get("condition", FieldCondition.ALWAYS) not in FIELD_CONDITIONS:
        raise DocumentError(DOCUMENT_INVALID_ERROR)


def is_blank_document(document: Any) -> bool:
    """True when the document holds no text, field or component."""
    stack = [document]
    while stack:
        node = stack.pop()
        if not isinstance(node, dict):
            continue
        if node.get("type") in ("variable", "component") or str(node.get("text") or "").strip():
            return False
        stack.extend(node.get("content") or [])
    return True


def _order_details(data: ContractData) -> list[RentalOrderDetail]:
    if data.details is not None:
        return data.details
    if data.order is None:
        return []
    return list(data.order.details.select_related("plant_detail__plant").order_by("created_at"))


def build_field_values(data: ContractData) -> dict[str, Any]:
    order = data.order
    details = _order_details(data)
    start, end = data.start_date, data.end_date

    # BR-17: mọi hợp đồng có một lượt chăm sóc định kỳ mỗi tháng, ngoài các lượt khách báo cây yếu.
    care_interval = CARE_INTERVAL_TEXT if details else ""

    values: dict[str, Any] = {
        "contract.code": data.code,
        "contract.sign_date": data.sign_date,
        "contract.start_date": start,
        "contract.end_date": end,
        "contract.rental_term": format_rental_term(start, end) if start and end else "",
        "contract.monthly_amount": (
            sum((detail.rental_price * detail.quantity for detail in details), Decimal("0"))
            if details
            else None
        ),
        "contract.total_value": data.total_value,
        "contract.deposit_amount": data.deposit_amount,
        "contract.payment_plan": order.get_payment_plan_display() if order else "",
        "contract.care_interval": care_interval,
        "contract.delivery_address": order.delivery_address if order else "",
        "contract.order_code": order.order_code if order else "",
    }
    for name in LESSEE_FIELD_MAX_LENGTHS:
        values[f"lessee.{name}"] = data.lessee_info.get(name, "")

    lessor = LessorProfile.objects.first() or LessorProfile()
    for key in CONTRACT_FIELD_TYPES:
        group, name = key.split(".", 1)
        if group == "lessor":
            values[key] = getattr(lessor, name)
    return values


def _is_empty(value: Any) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def format_field(key: str, field_format: str, value: Any) -> str:
    field_type = CONTRACT_FIELD_TYPES[key]
    if _is_empty(value):
        if field_type == FieldType.DATE and field_format == FieldFormat.LONG:
            dots = SHORT_BLANK_PLACEHOLDER
            return f"ngày {dots} tháng {dots} năm {dots}"
        return BLANK_PLACEHOLDER
    if field_type == FieldType.MONEY:
        return format_money_words(value) if field_format == FieldFormat.WORDS else format_money(value)
    if field_type == FieldType.DATE:
        return format_date_long(value) if field_format == FieldFormat.LONG else format_date(value)
    text = str(value).strip()
    return text.upper() if field_format == FieldFormat.UPPERCASE else text


def _span(value: Any) -> int:
    return value if isinstance(value, int) and 1 <= value <= MAX_CELL_SPAN else 1


class DocumentRenderer:
    """Turn a validated editor document into safe HTML."""

    def __init__(self, data: ContractData):
        self.data = data
        self.values = build_field_values(data)
        self.details = _order_details(data)

    def render(self, document: dict | None) -> str:
        return self._children(document) if document else ""

    def _children(self, node: dict) -> str:
        return "".join(self._node(child) for child in node.get("content") or [])

    def _node(self, node: dict) -> str:
        return getattr(self, f"_render_{node['type'].lower()}")(node)

    def _is_hidden(self, node: dict) -> bool:
        return any(
            child["type"] == "variable"
            and _attrs(child).get("condition") == FieldCondition.HIDE_IF_EMPTY
            and _is_empty(self.values[_attrs(child)["key"]])
            for child in node.get("content") or []
        )

    @staticmethod
    def _block_style(node: dict) -> str:
        attrs = _attrs(node)
        styles = []
        if str(attrs.get("textAlign")) in _ALIGNMENTS:
            styles.append(f"text-align:{attrs['textAlign']}")
        indent = attrs.get("indent")
        if isinstance(indent, int) and 0 < indent <= MAX_INDENT:
            styles.append(f"margin-left:{indent * INDENT_STEP_PX}px")
        return f' style="{";".join(styles)}"' if styles else ""

    def _text_block(self, tag: str, node: dict) -> str:
        if self._is_hidden(node):
            return ""
        return f"<{tag}{self._block_style(node)}>{self._children(node) or '<br>'}</{tag}>"

    def _render_paragraph(self, node: dict) -> str:
        return self._text_block("p", node)

    def _render_heading(self, node: dict) -> str:
        level = _attrs(node).get("level")
        return self._text_block(f"h{level if level in (1, 2, 3) else 3}", node)

    @staticmethod
    def _with_marks(html: str, node: dict) -> str:
        for mark in node.get("marks") or []:
            if mark["type"] in _MARK_TAGS:
                tag = _MARK_TAGS[mark["type"]]
                html = f"<{tag}>{html}</{tag}>"
                continue
            attrs = _attrs(mark)
            styles = []
            if _COLOR_PATTERN.fullmatch(str(attrs.get("color") or "")):
                styles.append(f"color:{attrs['color']}")
            if _FONT_SIZE_PATTERN.fullmatch(str(attrs.get("fontSize") or "")):
                styles.append(f"font-size:{attrs['fontSize']}")
            if styles:
                html = f'<span style="{";".join(styles)}">{html}</span>'
        return html

    def _render_text(self, node: dict) -> str:
        return self._with_marks(escape(node["text"]), node)

    def _render_variable(self, node: dict) -> str:
        attrs = _attrs(node)
        text = format_field(
            attrs["key"], attrs.get("format", FieldFormat.DEFAULT), self.values[attrs["key"]]
        )
        return self._with_marks(escape(text), node)

    def _render_hardbreak(self, _node: dict) -> str:
        return "<br>"

    def _render_horizontalrule(self, _node: dict) -> str:
        return "<hr>"

    def _render_bulletlist(self, node: dict) -> str:
        items = self._children(node)
        return f"<ul>{items}</ul>" if items else ""

    def _render_orderedlist(self, node: dict) -> str:
        items = self._children(node)
        start = _attrs(node).get("start")
        start_attr = f' start="{start}"' if isinstance(start, int) and start > 1 else ""
        return f"<ol{start_attr}>{items}</ol>" if items else ""

    def _render_listitem(self, node: dict) -> str:
        content = self._children(node)
        return f"<li>{content}</li>" if content else ""

    def _render_table(self, node: dict) -> str:
        css_class = "columns" if _attrs(node).get("borderless") is True else "grid"
        return f'<table class="{css_class}"><tbody>{self._children(node)}</tbody></table>'

    def _render_tablerow(self, node: dict) -> str:
        return f"<tr>{self._children(node)}</tr>"

    def _cell(self, tag: str, node: dict) -> str:
        attrs = _attrs(node)
        spans = "".join(
            f' {name}="{_span(attrs.get(name))}"'
            for name in ("colspan", "rowspan")
            if _span(attrs.get(name)) > 1
        )
        return f"<{tag}{spans}>{self._children(node)}</{tag}>"

    def _render_tableheader(self, node: dict) -> str:
        return self._cell("th", node)

    def _render_tablecell(self, node: dict) -> str:
        return self._cell("td", node)

    def _render_component(self, node: dict) -> str:
        if _attrs(node)["key"] == COMPONENT_PLANT_TABLE:
            return self._plant_table()
        return self._signatures()

    def _plant_table(self) -> str:
        rows = []
        total = Decimal("0")
        for index, detail in enumerate(self.details, start=1):
            monthly = detail.rental_price * detail.quantity
            total += monthly
            plant_detail = detail.plant_detail
            rows.append(
                "<tr>"
                f'<td class="center">{index}</td>'
                f"<td>{escape(plant_detail.plant.name)}</td>"
                f"<td>{escape(plant_detail.sku)}</td>"
                f'<td class="center">{escape(plant_detail.size)}</td>'
                f'<td class="center">{detail.quantity}</td>'
                f'<td class="right">{format_money(detail.rental_price)}</td>'
                f'<td class="right">{format_money(monthly)}</td>'
                f'<td class="right">{format_money(plant_detail.sale_price)}</td>'
                "</tr>"
            )
        if not rows:
            rows.append('<tr><td colspan="8" class="center">Chưa có danh sách cây thuê</td></tr>')
        return (
            '<table class="grid plants"><thead><tr>'
            "<th>STT</th><th>Tên cây</th><th>Mã cây</th><th>Cỡ</th><th>SL</th>"
            "<th>Giá thuê/tháng</th><th>Thành tiền/tháng</th><th>Giá trị mỗi cây</th>"
            f"</tr></thead><tbody>{''.join(rows)}"
            '<tr><td colspan="6" class="right"><strong>Tổng tiền thuê mỗi tháng</strong></td>'
            f'<td class="right"><strong>{format_money(total)}</strong></td><td></td></tr>'
            "</tbody></table>"
        )

    def _signatures(self) -> str:
        """Tên người ký của hai bên; Bên A kèm ngày duyệt (Bên B có dòng ký điện tử thêm vào khi ký)."""
        values = self.values
        lessor = escape(str(values.get("lessor.representative") or "").strip())
        position = escape(str(values.get("lessor.position") or "").strip())
        lessee = escape(str(values.get("lessee.name") or "").strip())
        approved = (
            f"<br><em>Đã duyệt ngày {format_date(self.data.approved_date)}</em>" if self.data.approved_date else ""
        )
        lessor_line = f"<br><br><strong>{lessor}</strong>" if lessor else ""
        if lessor and position:
            lessor_line += f"<br>{position}"
        lessee_line = f"<br><br><strong>{lessee}</strong>" if lessee else ""
        return (
            '<table class="columns signatures"><tbody><tr>'
            f"<td><strong>ĐẠI DIỆN BÊN A</strong><br><em>(Ký, ghi rõ họ tên)</em>{lessor_line}{approved}</td>"
            f"<td><strong>ĐẠI DIỆN BÊN B</strong><br><em>(Ký, ghi rõ họ tên)</em>{lessee_line}</td>"
            "</tr></tbody></table>"
        )


def render_contract_document(
    data: ContractData,
    content: dict | None,
    *,
    header: ContractTemplate | None = None,
    footer: ContractTemplate | None = None,
    repeat_header: bool = True,
    repeat_footer: bool = True,
) -> dict[str, Any]:
    renderer = DocumentRenderer(data)
    return {
        "body_html": renderer.render(content),
        "header_html": renderer.render(header.content) if header else "",
        "footer_html": renderer.render(footer.content) if footer else "",
        "repeat_header": repeat_header,
        "repeat_footer": repeat_footer,
    }


def render_saved_contract(contract: RentalContract) -> dict[str, Any]:
    """The frozen copy once signed, otherwise the draft with today's data."""
    if contract.signed_document:
        return contract.signed_document
    return render_contract_document(
        ContractData.from_contract(contract),
        contract.content,
        header=contract.header,
        footer=contract.footer,
        repeat_header=contract.repeat_header,
        repeat_footer=contract.repeat_footer,
    )
