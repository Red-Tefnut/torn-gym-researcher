import type { Observation } from "../data/observations";

const columns: (keyof Observation)[] = [
  "timestamp", "gym", "statName", "batchSize", "statBefore",
  "happyBefore", "happyMaxBefore", "happyPercentBefore",
  "energyBefore", "energyMaxBefore", "statAfter", "gain",
  "gainPerTrain", "energyAfter", "energyMaxAfter", "energyConsumed",
  "energyPerTrain", "gainPerEnergy", "happyAfter", "happyMaxAfter", "happyPercentAfter",
  "recordedAt"
];

export function exportCSV(data: Observation[]): boolean {
  if (!data.length) return false;

  const csv = [
    columns.join(","),
    ...data.map((row) =>
      columns
        .map((column) => `"${String(row[column] ?? "").replace(/"/g, '""')}"`)
        .join(",")
    )
  ].join("\r\n");

  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "torn-gym-training.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
