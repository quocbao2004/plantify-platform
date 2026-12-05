export const HCMC_CITY_NAME = "TP. Hồ Chí Minh";

export const HCMC_SHIPPING_FEES = {
  INNER: 20000,
  OUTER: 30000,
  SUBURBAN: 40000,
} as const;

export interface HcmcDistrictConfig {
  name: string;
  shippingFee: number;
  wards: readonly string[];
}

export const HCMC_DISTRICTS: readonly HcmcDistrictConfig[] = [
  {
    name: "Quận 1",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường Bến Nghé",
      "Phường Bến Thành",
      "Phường Cầu Kho",
      "Phường Cầu Ông Lãnh",
      "Phường Cô Giang",
      "Phường Đa Kao",
      "Phường Nguyễn Cư Trinh",
      "Phường Nguyễn Thái Bình",
      "Phường Phạm Ngũ Lão",
      "Phường Tân Định",
    ],
  },
  {
    name: "Quận 3",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường Võ Thị Sáu",
    ],
  },
  {
    name: "Quận 4",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 6",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 13",
      "Phường 14",
      "Phường 15",
      "Phường 16",
      "Phường 18",
    ],
  },
  {
    name: "Quận 5",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
    ],
  },
  {
    name: "Quận 6",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
    ],
  },
  {
    name: "Quận 7",
    shippingFee: HCMC_SHIPPING_FEES.OUTER,
    wards: [
      "Phường Bình Thuận",
      "Phường Phú Mỹ",
      "Phường Phú Thuận",
      "Phường Tân Hưng",
      "Phường Tân Kiểng",
      "Phường Tân Phong",
      "Phường Tân Phú",
      "Phường Tân Quy",
      "Phường Tân Thuận Đông",
      "Phường Tân Thuận Tây",
    ],
  },
  {
    name: "Quận 8",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường 15",
      "Phường 16",
    ],
  },
  {
    name: "Quận 10",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường 15",
    ],
  },
  {
    name: "Quận 11",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường 15",
      "Phường 16",
    ],
  },
  {
    name: "Quận 12",
    shippingFee: HCMC_SHIPPING_FEES.OUTER,
    wards: [
      "Phường An Phú Đông",
      "Phường Đông Hưng Thuận",
      "Phường Hiệp Thành",
      "Phường Tân Chánh Hiệp",
      "Phường Tân Hưng Thuận",
      "Phường Tân Thới Hiệp",
      "Phường Tân Thới Nhất",
      "Phường Thạnh Lộc",
      "Phường Thạnh Xuân",
      "Phường Thới An",
      "Phường Trung Mỹ Tây",
    ],
  },
  {
    name: "Quận Bình Thạnh",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường 15",
      "Phường 17",
      "Phường 19",
      "Phường 21",
      "Phường 22",
      "Phường 24",
      "Phường 25",
      "Phường 26",
      "Phường 27",
      "Phường 28",
    ],
  },
  {
    name: "Quận Phú Nhuận",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 13",
      "Phường 15",
      "Phường 17",
    ],
  },
  {
    name: "Quận Gò Vấp",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường 15",
      "Phường 16",
      "Phường 17",
    ],
  },
  {
    name: "Quận Tân Bình",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường 1",
      "Phường 2",
      "Phường 3",
      "Phường 4",
      "Phường 5",
      "Phường 6",
      "Phường 7",
      "Phường 8",
      "Phường 9",
      "Phường 10",
      "Phường 11",
      "Phường 12",
      "Phường 13",
      "Phường 14",
      "Phường 15",
    ],
  },
  {
    name: "Quận Tân Phú",
    shippingFee: HCMC_SHIPPING_FEES.INNER,
    wards: [
      "Phường Hiệp Tân",
      "Phường Hòa Thạnh",
      "Phường Phú Thạnh",
      "Phường Phú Thọ Hòa",
      "Phường Phú Trung",
      "Phường Sơn Kỳ",
      "Phường Tân Quý",
      "Phường Tân Sơn Nhì",
      "Phường Tân Thành",
      "Phường Tân Thới Hòa",
      "Phường Tây Thạnh",
    ],
  },
  {
    name: "Quận Bình Tân",
    shippingFee: HCMC_SHIPPING_FEES.OUTER,
    wards: [
      "Phường An Lạc",
      "Phường An Lạc A",
      "Phường Bình Hưng Hòa",
      "Phường Bình Hưng Hòa A",
      "Phường Bình Hưng Hòa B",
      "Phường Bình Trị Đông",
      "Phường Bình Trị Đông A",
      "Phường Bình Trị Đông B",
      "Phường Tân Tạo",
      "Phường Tân Tạo A",
    ],
  },
  {
    name: "TP. Thủ Đức",
    shippingFee: HCMC_SHIPPING_FEES.OUTER,
    wards: [
      "Phường An Khánh",
      "Phường An Lợi Đông",
      "Phường An Phú",
      "Phường Bình Chiểu",
      "Phường Bình Thọ",
      "Phường Bình Trưng Đông",
      "Phường Bình Trưng Tây",
      "Phường Cát Lái",
      "Phường Hiệp Bình Chánh",
      "Phường Hiệp Bình Phước",
      "Phường Hiệp Phú",
      "Phường Linh Chiểu",
      "Phường Linh Đông",
      "Phường Linh Tây",
      "Phường Linh Trung",
      "Phường Linh Xuân",
      "Phường Long Bình",
      "Phường Long Phước",
      "Phường Long Thạnh Mỹ",
      "Phường Long Trường",
      "Phường Phú Hữu",
      "Phường Phước Bình",
      "Phường Phước Long A",
      "Phường Phước Long B",
      "Phường Tam Bình",
      "Phường Tam Phú",
      "Phường Tăng Nhơn Phú A",
      "Phường Tăng Nhơn Phú B",
      "Phường Tân Phú",
      "Phường Thảo Điền",
      "Phường Thạnh Mỹ Lợi",
      "Phường Thủ Thiêm",
      "Phường Trường Thạnh",
      "Phường Trường Thọ",
    ],
  },
  {
    name: "Huyện Bình Chánh",
    shippingFee: HCMC_SHIPPING_FEES.SUBURBAN,
    wards: [
      "Thị trấn Tân Túc",
      "Xã An Phú Tây",
      "Xã Bình Chánh",
      "Xã Bình Hưng",
      "Xã Bình Lợi",
      "Xã Đa Phước",
      "Xã Hưng Long",
      "Xã Lê Minh Xuân",
      "Xã Phạm Văn Hai",
      "Xã Phong Phú",
      "Xã Quy Đức",
      "Xã Tân Kiên",
      "Xã Tân Nhựt",
      "Xã Tân Quý Tây",
      "Xã Vĩnh Lộc A",
      "Xã Vĩnh Lộc B",
    ],
  },
  {
    name: "Huyện Hóc Môn",
    shippingFee: HCMC_SHIPPING_FEES.SUBURBAN,
    wards: [
      "Thị trấn Hóc Môn",
      "Xã Bà Điểm",
      "Xã Đông Thạnh",
      "Xã Nhị Bình",
      "Xã Tân Hiệp",
      "Xã Tân Thới Nhì",
      "Xã Tân Xuân",
      "Xã Thới Tam Thôn",
      "Xã Trung Chánh",
      "Xã Xuân Thới Đông",
      "Xã Xuân Thới Sơn",
      "Xã Xuân Thới Thượng",
    ],
  },
  {
    name: "Huyện Củ Chi",
    shippingFee: HCMC_SHIPPING_FEES.SUBURBAN,
    wards: [
      "Thị trấn Củ Chi",
      "Xã An Nhơn Tây",
      "Xã An Phú",
      "Xã Bình Mỹ",
      "Xã Hòa Phú",
      "Xã Nhuận Đức",
      "Xã Phạm Văn Cội",
      "Xã Phú Hòa Đông",
      "Xã Phú Mỹ Hưng",
      "Xã Phước Hiệp",
      "Xã Phước Thạnh",
      "Xã Phước Vĩnh An",
      "Xã Tân An Hội",
      "Xã Tân Phú Trung",
      "Xã Tân Thạnh Đông",
      "Xã Tân Thạnh Tây",
      "Xã Tân Thông Hội",
      "Xã Thái Mỹ",
      "Xã Trung An",
      "Xã Trung Lập Hạ",
      "Xã Trung Lập Thượng",
    ],
  },
  {
    name: "Huyện Nhà Bè",
    shippingFee: HCMC_SHIPPING_FEES.SUBURBAN,
    wards: [
      "Thị trấn Nhà Bè",
      "Xã Hiệp Phước",
      "Xã Long Thới",
      "Xã Nhơn Đức",
      "Xã Phú Xuân",
      "Xã Phước Kiển",
      "Xã Phước Lộc",
    ],
  },
  {
    name: "Huyện Cần Giờ",
    shippingFee: HCMC_SHIPPING_FEES.SUBURBAN,
    wards: [
      "Thị trấn Cần Thạnh",
      "Xã An Thới Đông",
      "Xã Bình Khánh",
      "Xã Long Hòa",
      "Xã Lý Nhơn",
      "Xã Tam Thôn Hiệp",
      "Xã Thạnh An",
    ],
  },
] as const;

export interface HcmcAddressOption {
  id: string;
  ward: string;
  district: string;
  fullAddress: string;
  shippingFee: number;
  searchKey: string;
}

export const normalizeVietnameseText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();

export const HCMC_WARD_OPTIONS: readonly HcmcAddressOption[] = HCMC_DISTRICTS.flatMap(
  (district) =>
    district.wards.map((ward) => {
      const fullAddress = `${ward}, ${district.name}, ${HCMC_CITY_NAME}`;
      return {
        id: `${district.name}::${ward}`,
        ward,
        district: district.name,
        fullAddress,
        shippingFee: district.shippingFee,
        searchKey: normalizeVietnameseText(`${ward} ${district.name}`),
      };
    })
);

export const HCMC_DEFAULT_SUGGESTION_LIMIT = 12;

export const searchHcmcWards = (
  query: string,
  limit: number = HCMC_DEFAULT_SUGGESTION_LIMIT
): readonly HcmcAddressOption[] => {
  const normalizedQuery = normalizeVietnameseText(query);
  if (!normalizedQuery) {
    return HCMC_WARD_OPTIONS.slice(0, limit);
  }
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return HCMC_WARD_OPTIONS.filter((option) =>
    tokens.every((token) => option.searchKey.includes(token))
  ).slice(0, limit);
};

export const findHcmcWardByFullAddress = (
  address: string
): HcmcAddressOption | undefined => {
  const normalized = normalizeVietnameseText(address);
  return HCMC_WARD_OPTIONS.find(
    (option) => normalizeVietnameseText(option.fullAddress) === normalized
  );
};
