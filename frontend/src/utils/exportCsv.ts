const escapeCsvCell = (value: string | number | undefined | null): string => {
  const str = String(value ?? "").replace(/"/g, '""');
  return `"${str}"`;
};

export const exportCsv = (
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly (string | number | undefined | null)[])[]
): void => {
  const csvContent =
    "\uFEFF" +
    [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((row) => row.map(escapeCsvCell).join(",")),
    ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
