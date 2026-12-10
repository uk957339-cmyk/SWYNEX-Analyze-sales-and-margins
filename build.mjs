import fs from "node:fs/promises";
import { Workbook, SpreadsheetFile } from "@oai/artifact-tool";

const base = new URL("./", import.meta.url);
const data = JSON.parse(await fs.readFile(new URL("prepared.json", base), "utf8"));
const wb = Workbook.create();
const sheets = Object.fromEntries(
  ["Summary", "Month Category", "Month Region Category", "Transactions", "Source Audit", "Validation"]
    .map(name => [name, wb.worksheets.add(name)])
);
const font = "Helvetica Neue";
const money = "#,##0.00";
const percent = "0.0%";
const names = ["Transactions", "Returns", "Net sales", "Cost", "Gross profit", "Margin", "Return rate"];
const cols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const checks = [];

function block(sheet, row, column, values) {
  sheet.getRangeByIndexes(row - 1, column - 1, values.length, values[0].length).values = values;
}

function formatSheet(sheet, title, note, widths, lastRow) {
  const end = cols[widths.length];
  sheet.showGridLines = false;
  const body = sheet.getRange(`B2:${end}${lastRow}`);
  body.format.font = { name: font, size: 10, color: "#233B50" };
  body.format.rowHeight = 14;
  body.format.verticalAlignment = "center";
  sheet.getRange("A:A").format.columnWidth = 2.83203125;
  widths.forEach((width, i) => {
    const col = cols[i + 1];
    sheet.getRange(`${col}:${col}`).format.columnWidth = width;
  });
  sheet.getRange("B2").values = [[title]];
  sheet.getRange("B2").format.font = { name: font, size: 14, bold: true, color: "#233B50" };
  sheet.getRange(`B2:${end}2`).format.rowHeight = 23;
  sheet.getRange(`B2:${end}2`).format.borders = { bottom: { style: "thin", color: "#AFC6D3" } };
  sheet.getRange("B3").values = [[sheet.name]];
  sheet.getRange("B5").values = [[note]];
  sheet.getRange("B5").format.font.italic = true;
}

function header(sheet, row, labels, section) {
  const range = sheet.getRangeByIndexes(row - 1, 1, 1, labels.length);
  range.values = [labels];
  range.format.fill = "#F2F2F2";
  range.format.font.bold = true;
  range.format.horizontalAlignment = "center";
  if (section) {
    const marker = sheet.getRange(`A${row}`);
    marker.values = [["x"]];
    marker.format.font = { name: font, size: 10, color: "#ACB7C0" };
  }
}

const tran = sheets.Transactions;
const last = data.records.length + 7;
formatSheet(tran, "Eligible transactions", "Amounts are in source units. Returned transactions contribute zero sales and cost.",
  [12, 15, 14, 13, 12, 18, 11, 13, 13, 12, 15, 15, 16], last);
header(tran, 7, ["CSV line", "Order ID", "Date", "Month", "Region", "Category", "Quantity",
  "Unit price", "Unit cost", "Returned", "Net sales", "Cost", "Gross profit"]);
const excelDate = iso => Math.round(Date.parse(iso) / 86400000) + 25569;
block(tran, 8, 2, data.records.map(row => row.map((v, i) => i === 2 ? excelDate(v) : v)));
tran.getRange(`D8:D${last}`).format.numberFormat = "yyyy-mm-dd";
tran.getRange(`I8:J${last}`).format.numberFormat = money;
tran.getRange(`L8:N${last}`).format.numberFormat = money;
tran.getRange(`L8:N${last}`).formulas = data.records.map((_, i) => {
  const r = i + 8;
  return [`=IF(K${r}=1,0,H${r}*I${r})`, `=IF(K${r}=1,0,H${r}*J${r})`, `=L${r}-M${r}`];
});
tran.freezePanes.freezeRows(7);

const raw = sheets["Source Audit"];
formatSheet(raw, "Source records and dispositions", "Raw fields are preserved as text. CSV line 1 contains the original headers.",
  [12, 15, 16, 12, 18, 12, 13, 13, 12, 27], data.audit.length + 7);
header(raw, 7, ["CSV line", "order_id", "date", "region", "category", "quantity",
  "unit_price", "unit_cost", "returned", "Disposition"]);
block(raw, 8, 2, data.audit);
raw.freezePanes.freezeRows(7);

function metricsTable(sheet, row, labels, keys, groups) {
  header(sheet, row, [...labels, ...names], true);
  block(sheet, row + 1, 2, groups);
  const first = 2 + labels.length;
  const ref = col => `Transactions!$${col}$8:$${col}$${last}`;
  const formulas = groups.map((group, i) => {
    const r = row + i + 1;
    const conditions = keys.map((key, j) => `${ref(key)},${cols[j + 1]}${r}`).join(",");
    const sum = col => conditions ? `=SUMIFS(${ref(col)},${conditions})` : `=SUM(${ref(col)})`;
    const cell = offset => `${cols[first - 1 + offset]}${r}`;
    const count = conditions ? `=COUNTIFS(${conditions})` : `=COUNTA(${ref("C")})`;
    const formula = [count, sum("K"), sum("L"), sum("M"), sum("N"),
      `=IFERROR(${cell(4)}/${cell(2)},"n.a.")`,
      `=IFERROR(${cell(1)}/${cell(0)},"n.a.")`];
    checks.push([sheet, r, first, group.join("/")]);
    return formula;
  });
  sheet.getRangeByIndexes(row, first - 1, groups.length, 7).formulas = formulas;
  sheet.getRangeByIndexes(row, first + 1, groups.length, 3).format.numberFormat = money;
  sheet.getRangeByIndexes(row, first + 4, groups.length, 2).format.numberFormat = percent;
  sheet.getRangeByIndexes(row, first - 1, groups.length, 7).format.horizontalAlignment = "right";
}

const months = [...new Set(data.records.map(row => row[3]))].sort();
const regions = [...new Set(data.records.map(row => row[4]))].sort();
const categories = [...new Set(data.records.map(row => row[5]))].sort();
const summary = sheets.Summary;
formatSheet(summary, "Retail sales and profitability", "Synthetic practice data. Amounts are in source units. Returns are counted across eligible transactions.",
  [22, 15, 12, 16, 16, 16, 13, 14], 30);
metricsTable(summary, 7, ["Scope"], [], [["Total"]]);
summary.getRange("B8:I8").format.fill = "#E7F0F5";
summary.getRange("B8:I8").format.font.bold = true;
metricsTable(summary, 11, ["Month"], ["E"], months.map(x => [x]));
metricsTable(summary, 19, ["Category"], ["G"], categories.map(x => [x]));
metricsTable(summary, 26, ["Region"], ["F"], regions.map(x => [x]));

const monthly = sheets["Month Category"];
formatSheet(monthly, "Sales and gross profit by month and category", "All month and category combinations from the eligible data.",
  [13, 18, 15, 12, 15, 15, 16, 12, 14], 7 + months.length * categories.length);
metricsTable(monthly, 7, ["Month", "Category"], ["E", "G"],
  months.flatMap(month => categories.map(category => [month, category])));
monthly.freezePanes.freezeRows(7);

const regional = sheets["Month Region Category"];
formatSheet(regional, "Sales and gross profit by month, region and category", "A zero-transaction group has an undefined return rate.",
  [13, 13, 18, 15, 12, 15, 15, 16, 12, 14], 7 + months.length * regions.length * categories.length);
metricsTable(regional, 7, ["Month", "Region", "Category"], ["E", "F", "G"],
  months.flatMap(month => regions.flatMap(region => categories.map(category => [month, region, category]))));
regional.freezePanes.freezeRows(7);

const validation = sheets.Validation;
formatSheet(validation, "Validation evidence", "Synthetic fixtures exercise the same cleaning and calculation rules used for the source.",
  [22, 26, 39, 39, 12, 58], 20);
header(validation, 7, ["Test ID", "Case", "Expected", "Observed", "Result", "Evidence"], true);
block(validation, 8, 2, data.tests);
const testBody = validation.getRange("C8:G11");
testBody.format.wrapText = true;
testBody.format.rowHeight = 44;
header(validation, 14, ["Control", "Expected", "Observed", "Basis"], true);
block(validation, 15, 2, [
  ["Source rows", data.audit.length, data.audit.length, "Input CSV record count"],
  ["Included", data.dispositions.Included, data.records.length, "Eligible transaction count"],
  ["Source balance", data.audit.length, Object.values(data.dispositions).reduce((a, b) => a + b, 0), "Included plus all exclusion dispositions"],
  ...Object.entries(data.dispositions).filter(([reason]) => reason !== "Included").map(([reason, count]) =>
    [reason, count, data.audit.filter(row => row.at(-1) === reason).length, "Source Audit dispositions"])
]);

wb.recalculate();
for (const [sheet, row, first, key] of checks) {
  const [count, returns, sales, cost, profit] = data.controls[key] ?? [0, 0, 0, 0, 0];
  const expected = [count, returns, sales, cost, profit, sales ? profit / sales : "n.a.",
    count ? returns / count : "n.a."];
  const actual = sheet.getRangeByIndexes(row - 1, first - 1, 1, 7).values[0];
  if (expected.some((v, i) => typeof v === "number" ?
    typeof actual[i] !== "number" || Math.abs(actual[i] - v) > 0.000001 : v !== actual[i])) {
    throw new Error(`${sheet.name} row ${row} (${key}): expected ${expected}, got ${actual}`);
  }
}
console.log(`Reconciled ${checks.length} workbook rows against Decimal source calculations.`);
const file = await SpreadsheetFile.exportXlsx(wb);
await file.save(new URL("retail-sales-analysis.xlsx", base).pathname);
if (process.env.RETAIL_RENDER_DIR) {
  for (const [sheetName, range] of Object.entries({
    Summary: "A1:I30", "Month Category": "A1:J13", "Month Region Category": "A1:K13",
    Transactions: "A1:N12", "Source Audit": "A1:K12", Validation: "A1:G20"
  })) {
    const blob = await wb.render({ sheetName, range, scale: 1, format: "png" });
    await fs.writeFile(`${process.env.RETAIL_RENDER_DIR}/${sheetName}.png`, new Uint8Array(await blob.arrayBuffer()));
  }
}
