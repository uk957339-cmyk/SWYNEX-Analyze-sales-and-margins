# SWYNEX Task 02 — Analyze sales and margins

## Findings

The 483 eligible transactions from January through May 2026 generated **699,180.00 in net sales**, **454,517.12 in cost**, and **244,662.88 in gross profit**. The overall gross margin was **35.0%**. Of the 483 transactions, 39 were returned, for an **8.1% return rate**. Monetary figures use the dataset’s unspecified source units.

- **March led in net sales at 150,400.00.** Its gross margin was 33.1%, the lowest monthly margin, and its gross profit was 49,831.21. May earned the most gross profit at 51,560.21 on net sales of 146,920.00.
- **Home led all categories in both net sales and gross profit.** It generated 190,450.00 in net sales (27.2% of the total) and 68,606.18 in gross profit (28.0% of the total), with a 36.0% margin.
- **February had the highest monthly return rate at 11.7%** (11 of 94 transactions). May had the lowest at 4.0% (4 of 101).
- **West led the regions in gross profit at 67,471.98**. North had the highest regional gross margin at 36.2%, on gross profit of 64,348.53 and net sales of 177,930.00.

## Review the workbook

Start with **Summary** for the overall KPI and separate month, category, and region totals. **Month Category** contains the 20 required month-by-category results. **Month Region Category** contains the 80 detailed combinations. **Transactions** shows eligible input rows and the formulas that compute sales, cost and profit. **Source Audit** traces every raw record to its original CSV line and disposition. **Validation** shows expected and observed results and their synthetic fixtures.

## Original-to-output workflow

1. Preserve the supplied 525-row file as `retail-sales-raw.csv`. Its eight fields are described in `data-dictionary.csv`.
2. Retain the first occurrence of each exact duplicate row. If distinct versions share an order ID, exclude the conflicting records for review. This file contained 25 repeat rows and no conflicting IDs. Trim text and normalize category and region labels to their canonical spelling. Treat one unique order ID as one transaction.
3. Validate required fields, ISO calendar date, recognized region and category, positive integer quantity, nonnegative price and cost with at most two decimal places of precision, and return flag of 0 or 1. Exclude the first issue found per unique row. That excluded 8 records for a missing unit price and 9 for an invalid date. The audit reconciles 525 raw rows to 483 eligible rows and 42 exclusions. No values were imputed.
4. Calculate quantity × unit price for net sales and quantity × unit cost for cost. A returned transaction contributes zero to both. Gross profit is net sales minus cost. Group margin is total gross profit divided by total net sales. Return rate is returned transactions divided by all eligible transactions in the group. An undefined ratio is displayed as `n.a.`.
5. Use `validation-results.csv` or the workbook’s Validation sheet to review the four executed test cases. The test fixtures are synthetic and kept outside the analysis population. The builder reconciles all 114 aggregate rows to separate Python Decimal calculations before export.

## Reproduce

The finished workbook opens directly in Excel. To regenerate it, place the included files in one directory and use Python 3.10+ and Node.js 24 with Codex’s `@oai/artifact-tool` available in the Node module path. The Python preparation step uses the standard library.

```sh
python3 prepare.py
node build.mjs
```

The first command rebuilds the intermediate `prepared.json` and the validation results CSV. The second generates `retail-sales-analysis.xlsx`. Rerun both commands when the source changes.

## Limitations

All records are fictional. Exclusions can affect totals and rates. The source provides neither a currency code nor separate discounts, taxes, shipping, or return timing. Returns use the order date, and profit reflects only the supplied unit cost.
