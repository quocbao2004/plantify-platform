export const ORDER_CODE_SHORT_LENGTH = 11;

/** Mã đơn thuê (RO-ngày-xxxxxx) giữ nguyên: cắt ngắn thì mọi đơn cùng ngày trùng nhau. */
export const formatShortOrderCode = (orderCode: string): string => {
  if (!orderCode || orderCode.startsWith("RO-")) return orderCode || "";
  if (orderCode.length <= ORDER_CODE_SHORT_LENGTH) return orderCode;
  return orderCode.slice(0, ORDER_CODE_SHORT_LENGTH);
};
