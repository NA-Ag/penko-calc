# Penko Calc · interoperability and reliability audit

## Release decision · 25 December 2026

**Public beta.** The audited workflows passed. Keep original third-party files and use native copies for full-fidelity editing. Stable release still needs direct Microsoft Excel round trips, screen-reader sessions and physical touch-device checks.

### Verified in this pass

- Build succeeded before and after. Unit tests rose from 82 to 86, all passing.
- Offline portable UI and audit suites passed in Chromium and Firefox. Across 256 sheets, opening a file with missing or duplicate cells preserved the active unsaved edit. Cancelling download confirmation kept the replacement prompt. Simulated storage exhaustion during Save a Copy left the dialog usable and showed a recovery warning. These tests simulate a failed write, not a power outage.
- Locked cells report read-only status. English desktop and Spanish narrow-screen discovery checks, visual tools, flagship and advanced workflows passed in both browsers. Browser accessibility metadata alone cannot establish screen-reader usability.
- In each browser the three public models matched 1,449 formula results and retained six chart anchors. The Microsoft financial sample matched 11,216 cells within test tolerances. LibreOffice matched 52 catalogue examples, confirmed ten edge-case expectations and verified five conditional rules and two profit results per tracker export.
- Node scale tests passed for 300,000 mixed cells and one million numeric rows. These measure the engine only.
- XLSX and ODS writers reject XML-invalid characters with guidance to save a native copy. Tests cover carriage returns and supplementary characters.

### Remaining compatibility limits

ODS transfers stored values. Excel macros, live pivot definitions and unsupported formatting cannot be assumed to survive conversion. Test native Excel opening, recalculation and resaving on representative complex files before recommending replacement of originals. Check keyboard and screen-reader navigation through edits, errors and dialogs, then repeat selection and recovery on physical touch devices.

## District purchasing · independent six-sheet test

[Open the workbook](../outputs/district-2026/District-Purchasing.xlsx). LibreOffice created 1,200 fictional orders across six campuses and 12 months. The Checks sheet compares order counts, catalogue coverage, ledger spending and remaining budget.

| Cumulative changes | Delivered cost (MXN) | Catalogue status |
| --- | ---: | --- |
| Original 5% discount | 1,835,636.70 | OK |
| Set Terms B4 to 0.10 | 1,770,806.40 | OK |
| Then change Orders D4 to TEST | 1,769,996.40 | Review |

The original engine could show #LIMIT! for the first campus before the calculation cache warmed, and the total failed immediately after Undo. The fix bounds work for a single formula separately from the combined work of its dependencies. A unit test covers cold calculation and invalidation.

Generate the independent workbook and reference files with the installed LibreOffice UNO bindings using `/usr/bin/python3 tests/district.py`. Run `node tests/district.mjs` then `python3 tests/district_compare.py`. Repeat both with `--web` while serving the local build. Each browser imports the original, edits the inputs, exports after each scenario and undoes both edits. The comparison checks the location and cached value of every exported formula against LibreOffice using relative tolerance 1e-12 and absolute tolerance 1e-8 for numbers. This is separate from Calc's bounded import check. It does not compare formula syntax or certify Microsoft Excel behavior.

## Decision

Continue as a web alpha. The changes below address reproducible errors and missing checks. Microsoft Excel and ONLYOFFICE desktop were not run. Use copies of important files until representative real-world workbooks have been compared in their original applications.

## December 24, 2026 · Excel exchange and usability

**Recommendation** — Keep the web alpha label. Use .pcalc as the editable master for complex workbooks. Test a copy before relying on an exchanged file.

| Finding | Impact | Resolution and evidence |
| --- | --- | --- |
| An XLSX error constant could become ordinary text | A total could silently omit the error | Import and export standard error constants as errors. The test workbook differentiates an error from literal text with identical spelling and checks SUM propagation. |
| LibreOffice rewrote FALSE as FALSE() during XLSX exchange | A tested HLOOKUP returned #NAME? instead of 6 | Added TRUE(), FALSE() and NA(). Both browsers recovered 6 from the resaved file. |
| A recalculation could differ silently from the workbook cache | Users had no indication of which values needed review | The import summary now names cells with different results. A fixture deliberately stores 99 for a formula that recalculates to 5. The formula remains intact. |
| Euro and pound formats displayed as dollars | The displayed currency could be misleading | Added distinct € and £ formats alongside $. Tested native display in both locales and checked both formats after a LibreOffice resave. This changes formatting only. |
| Recent tools were absent from Ctrl+K | Users had to search several panels | Added seven search entries, including relationships, the editor and filters. Automated checks open five tools with English and accent-free Spanish searches. |

### Limits of the checks

- The XLSX importer compares up to 200 eligible saved formula results per workbook, in file order, within a shared evaluation budget. It skips comparisons when live array formulas are present. Missing caches, unsupported result types and budget skips are counted. The comparison uses a tolerance of 1e-12 times the largest of 1 and the two absolute values. A discrepancy can reflect a stale cache or differing formula support.
- Standard error handling covers #N/A, #VALUE!, #DIV/0!, #REF!, #NAME?, #NUM!, #NULL!, #SPILL! and #CALC!. Unknown error constants become flagged text. Third-party custom number formats, accounting layouts, local currency codes and exchange rates are outside these checks.
- The exchange test uses a generated workbook opened and saved by installed LibreOffice, then imported into offline Calc. It covers a long text ID, arithmetic, dates, cross-sheet references, Boolean values, merged cells, validation, errors, currency formats and a horizontal lookup. It does not certify Excel or ONLYOFFICE behavior.
- Discovery checks run at 1280 × 740 in English and 360 × 740 in Mexican Spanish with keyboard navigation in Chromium and Firefox. These are viewport checks. Physical touch devices, screen readers and usability with new users remain untested.

### Reproduction

Run the build and unit tests. With the local test server on port 5221, run `node tests/ui.mjs` and `node tests/advanced.mjs --web`. For standalone checks run `node tests/ui.mjs --portable`, `node tests/advanced.mjs`, `node tests/audit.mjs` and `node tests/discovery.mjs`. For exchange run `node tests/exchange.mjs`, resave the generated XLSX through LibreOffice into `.checks/exchanged/`, then run `node tests/roundtrip.mjs`.

## Earlier audit findings

| Finding | Change | Regression check |
| --- | --- | --- |
| Duplicate at 256 sheets could replace the active sheet when adding a tab failed | Stop before cloning | Open 256 sheets, try Duplicate, verify first and last records |
| A .pcalc download was immediately marked saved even when cancelled | Keep the unsaved flag until File saved is selected | Dismiss the download question and try New |
| An exported .pcalc larger than 16 MB could fail to reopen | Use a consistent 128 MiB limit for native downloads and reopening. Other formats retain their previous limits | Code review of both paths. Large physical files near the new ceiling have not been tested |
| Imported FALSE could act as a true string | Use Boolean expressions for XLSX and ODS Boolean inputs | Compressed XLSX with FALSE inside IF |
| Renaming any tab was blocked by references anywhere in the book | Plan changes to supported sheet-qualified A1 references, skip quoted strings, check locks, update as one undo entry | Rename Budget to O'Brien rates, check source and result, undo and redo |
| Any edit discarded every sheet's formula results | Track dependents across sheets and detach old edges when conditions change | Conditional branch test, circular dependency test and three-sheet benchmark |
| Setting widths was repetitive | Double-click a column boundary or choose Layout → AutoFit columns | Browser tests cover the command and undo |

## Earlier verification

- Baseline build and 30 unit tests passed. Final build and 32 tests passed.
- Firefox and Chromium passed the web and direct-file workflows, plus the separate full-workbook and download-cancellation checks.
- A newly exported XLSX was resaved through LibreOffice and reopened in both offline browsers. The long identifier, arithmetic, text, Boolean, leap-day and cross-sheet results, dropdown and positive-value rule passed.
- The engine benchmark evaluated 100,000 independent formulas among 300,000 populated cells. In the separate three-sheet run, one change kept 19,998 of 20,000 cached results and recalculated the expected final value. The visible-cell worker still receives a fresh snapshot on a workbook revision. The cache result describes the engine in isolation.

## Reference review

- [LibreOffice Calc formula implementation](https://docs.libreoffice.org/sc/html/formulacell_8cxx_source.html) and [document implementation](https://docs.libreoffice.org/sc/html/document_8cxx_source.html). Reference updates and listener lifecycles informed the rename and dependency checks.
- [ONLYOFFICE worksheet example](https://api.onlyoffice.com/docs/office-api/usage-api/spreadsheet-api/ApiWorksheet/Methods/SetName) and [indexed description of its formula engine](https://deepwiki.com/ONLYOFFICE/sdkjs/3.2-formula-engine). The example combines naming and automatic sizing. The engine description distinguishes numeric, Boolean and text values. Direct access to the independent SDK source mirror failed, so this part is a partial review. No third-party code or dependencies were added.

## Remaining priorities

1. Keep native backups when exchanging files. Merged cells, hidden items, array formulas, external references, charts and macros still have compatibility limits. A workbook with unsupported formulas can give different results. ODS transfers results only.
2. Test imported workbooks against Excel and ONLYOFFICE with source and destination copies. Compare raw types, formula errors and formatting independently.
3. Ordinary edits now send incremental worker messages. Benchmark UI latency on lower-end hardware, especially with dynamic arrays that recalculate on the main thread. Reopening large native files is still memory-dependent.
4. Extend rename support to imported named expressions and complex external workbook syntax only after those formats are represented explicitly. Static text, independent scripts and earlier snapshots are outside the rename operation.


## Independent workbook test · December 24

LibreOffice Calc created [School Supplies](../examples/School-Supplies.xlsx) from a blank spreadsheet through its local UNO interface. No Penko spreadsheet was used as input. It has three sheets, nine orders, six products and three classrooms. The MXN amounts are fictional.

| Check | Before | After changing Prices C4 from 35 to 40 |
| --- | ---: | ---: |
| Ocean orders | 1,984 | 2,134 |
| Forest orders | 2,248 | 2,388 |
| Sun orders | 2,620 | 2,780 |
| Total ordered | 6,852 | 7,302 |
| Remaining | 648 | 198 |
| Budget used | 91.36% | 97.36% |

The creator script takes its expected values from LibreOffice before and after the change. It saves only the initial workbook. The browser test independently opens it, checks the merged heading and the text SKU 00101, compares 35 calculated values, changes the price in Penko, compares all 35 again and undoes the edit. Chromium and Firefox passed for the web build with the network disabled after initial loading and for the standalone file. All 35 imported formula caches agreed. This covers cross-sheet VLOOKUP and SUMIF, arithmetic, SUM and IF. Excel itself was not run.

Reproduce with the installed LibreOffice and system Python UNO bindings using `/usr/bin/python3 tests/libreoffice.py`, then `node tests/school.mjs`. The generator writes the example and the expected values under .checks. Run the latter test with `--web` while the local server runs on port 5221 for the web build.

### Performance observations

A single Node run formatting 30,000 mixed numeric values across English and Mexican Spanish took 1,800 ms before formatter reuse and 101 ms after. The formatted output length was unchanged at 161,248 characters. This benchmark measures number formatting only. Reproduce with `node tests/format-speed.mjs`. The separate scale check passed at 300,000 cells. XLSX cell processing yields every 4,096 cells. ZIP decompression, XML parsing, formula calculations and workbook allocation can still be expensive on large files.

## Microsoft Financial Sample

The [Microsoft sample](https://learn.microsoft.com/en-us/power-bi/create-reports/sample-financial-download) is stored locally under `.checks/samples/Financial-Sample.xlsx`, outside the web build. Run `node tests/financial.mjs` followed by `python3 tests/financial_compare.py`. Repeat with `--web` on both commands while serving the local build. The original has no formulas. The browser test adds SUM formulas for three financials columns and exports XLSX. The comparison reads source and exported XML, checking original cell values and comparing new totals to decimal sums. The first run shortened 243 decimal constants. After preserving numeric source strings all original values matched. This check does not cover table style, filter settings or native Excel table export.

## Third-party spreadsheet checks

The public originals are in .checks/samples and are excluded from deployment. The two tests are tests/public-models.mjs (open and export) and tests/public_models.py (read both files and compare). Use --web on both for the local web build. The default tests the standalone copy.

| Source | Local original | Sheets | Matching formula results | Known limitations |
| --- | --- | ---: | ---: | --- |
| [Smartsheet three-year cash flow forecast](https://www.smartsheet.com/content/cash-flow-forecast-templates) | forecast.xlsx | 4 | 158 / 158 | Template includes empty inputs and zero balances. No scenario edits tested. |
| [Smartsheet KPI dashboard](https://www.smartsheet.com/all-about-kpi-dashboards) | kpi.xlsx | 2 | 60 / 60 | All six charts now retain series references. Layout and formatting are simplified. |
| [NYU Stern FCFF valuation model](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/spreadsh.htm) | ginzu.xlsx | 17 | 1,231 / 1,231 | Iteration and NORMSDIST resolve the seven earlier mismatches on Option value. The workbook enables iteration on import. |

The comparison checks worksheet names, the presence of formula cells and their saved result types and values after export. Numeric tolerance is 1e-10 relative or 1e-8 absolute. Built-in date formats 14–17 are normalized for the source model's 1904 calendar. Matching results do not establish formula equivalence for other inputs, visual fidelity or successful recalculation in Microsoft Excel.


### Chart and iteration follow-up

All 1,449 saved results matched in both browsers and both editions. The KPI check compares the chart series references, changes a data cell, verifies the gallery redraws and undoes the edit before export. LibreOffice also reopened and resaved all six charts. These are reconstructed charts using worksheet references. Complex drawings, exact geometry, linked objects, formatting and series on unsupported chart types are outside the check.

The valuation test opens Option value B17 and checks the convergence report. Results from the sample inputs do not establish convergence for other starting points, inputs or circular models. No direct Microsoft Excel test was performed.

## Formula catalogue and recalculation checks

Run the checks from the Calc directory after building. Keep the generated files and LibreOffice profile under .checks. The optional browser tests require the local samples and the existing Playwright installation.

| Check | Observed result |
| --- | --- |
| node tests/catalog-cross.mjs followed by /usr/bin/python3 tests/catalog-cross.py | LibreOffice recalculated 52 new formula examples from a Calc XLSX file. All matched. |
| node tests/catalog.mjs, also with --web | Both browsers passed catalogue search, sample edits, sheet preview, XLSX export/reopen and the 360px width check. |
| node tests/public-models.mjs and python3 tests/public_models.py | 158 forecast, 60 KPI and 1,231 valuation formula caches matched in each browser. The six chart series definitions checked were retained. |
| node tests/financial.mjs and python3 tests/financial_compare.py | 11,216 original cell values retained and three totals matched within tolerance in each browser. |
| node tests/district.mjs and python3 tests/district_compare.py | 7,338 formula values matched the reference in each of three scenarios in each browser. |
| node tests/scale.mjs | Node loaded one million numeric cells in a single column in 2,075 ms and read them in 786 ms on one run. The checksum and endpoint dependency update passed. |

These are fixture comparisons. The million-row engine check excludes file parsing, rendering and one-million-cell aggregate formulas. A single range expansion is still limited to 100,000 cells. Workbook comparisons use stored source values and LibreOffice references. Native Microsoft Excel was not run.

## Flagship workflow checks

The later single-column summary implementation supersedes the earlier general range limitation for seven top-level local functions. The Node scale check measured 549 ms on one run for SUM over a million numeric rows, verified a middle-row edit, and checked related dependency invalidation. This does not measure opening a million-row XLSX file.

- tests/flagship.mjs exercises a conditional output, duplicate and undo, pivot refresh from A1:F37 to A1:F38, active-cell semantics, XLSX re-import and template layout at 360 pixels. Both browsers passed the portable and cached web runs.
- tests/tracker-check.py independently opened the two generated workbooks in LibreOffice and verified five conditional rules and two recalculated profit cells. This tests rule presence rather than visual equivalence.
- tests/public-models.mjs --web, tests/public_models.py --web and tests/chart-positions.py --web checked 1,449 saved formula values and all six two-cell chart anchors in both browsers.
- tests/visual.mjs checks appending steps from a saved pipeline and undoing the append. Actual screen reader and physical mobile device testing remain outstanding.
