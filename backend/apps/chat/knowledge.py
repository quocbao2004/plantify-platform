from collections import Counter
from dataclasses import dataclass
from math import log

from .criteria import normalize


@dataclass(frozen=True)
class CarePassage:
    key: str
    title: str
    text: str
    publisher: str
    url: str
    search_terms: str


# Reviewed public summaries. Only these passages are eligible for the Gemini prompt.
CARE_PASSAGES = (
    CarePassage(
        "yellow_leaves",
        "Lá cây chuyển vàng",
        "Lá vàng có thể do nhiều nguyên nhân. Trước hết hãy kiểm tra độ ẩm của giá thể và xem chậu có thoát nước "
        "được không. Nếu giá thể vẫn thường xuyên sũng nước, điều chỉnh cách tưới và kiểm tra rễ. Nếu chậu thoát nước "
        "tốt, quan sát thêm mức ánh sáng, lá bị vàng ở đâu và cây có dấu hiệu sâu hại hay không.",
        "University of Maryland Extension",
        "https://extension.umd.edu/resource/yellowing-leaves-indoor-plants",
        "vàng lá lá vàng ngả vàng chuyển vàng úa lá lá úa lá đổi màu",
    ),
    CarePassage(
        "watering",
        "Kiểm tra độ ẩm trước khi tưới",
        "Lượng nước tùy loài cây, giá thể, nhiệt độ và độ ẩm môi trường. Kiểm tra giá thể trước khi tưới, "
        "thay vì tưới theo lịch cố định. Với phần lớn cây trồng trong nhà, tưới đều rồi để nước thừa chảy ra "
        "qua lỗ thoát và đổ nước đọng trong đĩa lót. Cây mọng nước thường cần để giá thể khô hơn.",
        "University of Maryland Extension",
        "https://extension.umd.edu/resource/watering-indoor-plants",
        "tưới nước cách tưới tưới thế nào tưới cây thế nào tưới mấy lần bao lâu tưới bao nhiêu nước đất khô úng nước",
    ),
    CarePassage(
        "light",
        "Bố trí cây theo ánh sáng",
        "Nhu cầu ánh sáng khác nhau theo loài. Xem hướng dẫn của cây trước khi chuyển chậu, quan sát lượng ánh sáng "
        "ở vị trí đặt chậu và điều chỉnh dần. Cây trồng trong nhà có thể bị cháy lá nếu đột ngột chuyển sang nơi "
        "nắng chiếu trực tiếp. Có thể dùng rèm mỏng nếu loài cây phù hợp với ánh sáng gián tiếp.",
        "Royal Horticultural Society",
        "https://www.rhs.org.uk/plants/types/houseplants/how-to-help-a-poorly-houseplant",
        "ánh sáng chiếu sáng cháy lá nắng gắt cửa sổ nắng chiếu chỗ đặt cây",
    ),
    CarePassage(
        "repotting",
        "Khi nào cần thay chậu",
        "Kiểm tra rễ khi cây chậm lớn hoặc giá thể khô rất nhanh. Nếu rễ đã quấn kín bầu hoặc chui ra lỗ thoát nước, "
        "có thể chuyển sang chậu lớn hơn một cỡ, có lỗ thoát nước, và dùng giá thể phù hợp. Một chậu quá lớn có thể "
        "giữ ẩm lâu hơn nhu cầu của cây.",
        "University of Minnesota Extension",
        "https://extension.umn.edu/houseplants/spring-houseplant-care",
        "thay chậu sang chậu thay đất chậu chật rễ chui rễ mọc rễ trồi quấn bầu",
    ),
    CarePassage(
        "fertilizing",
        "Bón phân cho cây trồng trong nhà",
        "Nhu cầu phân bón tùy loại cây và điều kiện trồng. Dùng loại phân phù hợp và tuân theo liều trên nhãn. "
        "Khi cây đang sinh trưởng, có thể bón theo nhu cầu. Giảm hoặc tạm ngưng khi cây ít tăng trưởng.",
        "University of Minnesota Extension",
        "https://extension.umn.edu/houseplants/spring-houseplant-care",
        "bón phân phân bón dinh dưỡng liều lượng",
    ),
    CarePassage(
        "pests",
        "Kiểm tra sâu hại trên cây trong nhà",
        "Tách chậu có dấu hiệu sâu hại khỏi các cây bên cạnh. Kiểm tra mặt dưới lá, nách lá và thân để nhận biết "
        "dấu vết. Nếu chỉ có ít côn trùng, có thể dùng khăn ẩm lau lá hoặc rửa cây phù hợp bằng nước sạch.",
        "University of Minnesota Extension",
        "https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/insects-on-indoor-plants",
        "sâu rệp rệp sáp nhện đỏ tơ mỏng mạng nhện côn trùng đốm trắng bám lá",
    ),
    CarePassage(
        "general",
        "Chăm sóc cây trong nhà",
        "Kiểm tra độ ẩm giá thể trước khi tưới và theo dõi nhu cầu ánh sáng của từng loài. Quan sát lá, thân "
        "và tốc độ sinh trưởng trước khi thay đổi cách chăm. Tên cây giúp chọn hướng dẫn phù hợp hơn.",
        "Royal Horticultural Society",
        "https://www.rhs.org.uk/plants/types/houseplants/how-to-help-a-poorly-houseplant",
        "cách chăm chăm sóc thế nào chăm thế nào cách chăm sóc chăm cây",
    ),
)
PASSAGES_BY_KEY = {passage.key: passage for passage in CARE_PASSAGES}

STOP_WORDS = {
    "a", "ban", "bi", "cay", "cho", "co", "cua", "de", "do", "duoi", "gi", "giup", "hoac",
    "hoi", "it", "khong", "la", "lai", "lam", "minh", "mot", "nao", "nen", "nha", "nhe",
    "nhieu", "nhung", "o", "sao", "thi", "the", "toi", "trong", "va", "vi", "voi",
}


def search_terms(text):
    words = normalize(text).split()
    terms = {word for word in words if word.isalpha() and word not in STOP_WORDS}
    pairs = {
        f"{left} {right}" for left, right in zip(words, words[1:])
        if left.isalpha() and right.isalpha() and (left in terms or right in terms)
    }
    return terms | pairs


PASSAGE_TERMS = [
    (passage, search_terms(f"{passage.title} {passage.text} {passage.search_terms}"),
     search_terms(f"{passage.title} {passage.search_terms}"))
    for passage in CARE_PASSAGES
]
DOCUMENT_FREQUENCY = Counter(term for _, terms, _ in PASSAGE_TERMS for term in terms)


def retrieve_care_passage(text):
    query = search_terms(text)
    best_passage = None
    best_score = 0
    for passage, terms, heading_terms in PASSAGE_TERMS:
        overlap = query & terms
        if not overlap & heading_terms or (len(overlap) < 2 and not any(" " in term for term in overlap)):
            continue
        score = sum(
            (1 + log((len(CARE_PASSAGES) + 1) / (DOCUMENT_FREQUENCY[term] + 1)))
            * (3 if " " in term else 1)
            * (2 if term in heading_terms else 1)
            for term in sorted(overlap)
        )
        if score > best_score:
            best_passage, best_score = passage, score
    return best_passage
