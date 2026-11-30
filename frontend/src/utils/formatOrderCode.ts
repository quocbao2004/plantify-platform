export const ORDER_CODE_SHORT_LENGTH = 11;

export const formatShortOrderCode = (orderCode: string): string => {
  if (!orderCode) return "";
  if (orderCode.length <= ORDER_CODE_SHORT_LENGTH) return orderCode;
  return orderCode.slice(0, ORDER_CODE_SHORT_LENGTH);
};
