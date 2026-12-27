# Penko Calc

A private spreadsheet that runs in your browser, with formulas, charts, pivot tables and Excel import. It is in beta, so keep a copy of important files.

Open it at [calc.penkosoftware.org](https://calc.penkosoftware.org/).

## Run it on your computer

You need Node.js 22. No other packages are required.

~~~text
npm run build
npm test
npm run dev
~~~

Then open http://127.0.0.1:5221/. The build also makes `dist/Penko-Calc.html`, a single file that works offline.

## Grid

The sheet uses a sparse map and a viewport-sized 2D canvas. Logical coordinates run from A1 to XFD1048576. Vertical scrolling maps logical rows onto a shorter scroll track. Jump with the address field. Drawing is scheduled through requestAnimationFrame and reads visible values. Calculation follows off-screen references as needed, caches formulas and invalidates downstream results on edits. Visible formulas and Penko Script use background workers. Direct lookups and file processing still use the main thread. Large imports and dense calculations can pause editing. The address limit is not a capacity benchmark.

Type or double-click to edit. Drag, hold Shift with arrows or enter A1:D7 in the address field to select. Copy transfers results as tab-separated text. Bulk pastes open a preview. Enable formulas explicitly for trusted clipboard data. Click the active sheet tab to rename it. Download .pcalc before closing. Recovery is opt-in through Library. A .pcalc workbook keeps sheets, formulas, formatting, rules, notes, named tables and chart definitions. Save scripts separately as .pks. Undo history and settings stay separate.

The left rail holds workbook actions. The right rail opens one tool at a time. Use Data to create a named table, Insert for a chart and Review for notes and checks. Use the HTML table and CSV exports to carry selected data into Writer workflows. Check the downloaded file before closing the workbook.

Optional browser versions are manual snapshots. Anyone sharing this browser profile can see entry names and open unprotected versions. A passphrase encrypts an individual snapshot. Losing it can make the contents unrecoverable. Deleting a version leaves downloaded copies untouched. Downloads are unencrypted.

## Penko Script

Open Penko Script, edit the example, preview and apply. Undo reverses a batch. Variables are case insensitive. FOR bounds are increasing or equal nonnegative integer literals, inclusive. Up to four nested loops, 10,000 destinations and an operation budget apply. SET evaluates now. FORMULA stores the expression for calculation. Brackets interpolate a variable into an address. The script is separate from the workbook and runs only on request. There is no JavaScript evaluation, VBA or Office Scripts runtime.

~~~text
LET TAX = 0.16
FOR I = 2 TO 6
  SET F[I] = D[I] * TAX
  FORMULA G[I] = D[I] + F[I]
END
~~~

## File limits

Use copies. Native .pcalc files have a 128 MiB save and open limit. Other file imports have a 16 MB cap and XML expansion has a 48 MiB budget. XLSX import and export handle simple sheets, inline and shared text on import, numbers and ordinary formula expressions. Supported formulas carry cached results. Formulas without a computed result need a recalculating reader. No fidelity guarantee for dates, styles, shared or array formulas, external links, charts, protection, hidden sheets, drawings or macros. Hidden sheets can appear as ordinary tabs. Only open trusted files and check formulas before exporting to another application. ODS imports and exports stored results, including repeated cells. CSV reads commas, semicolons or tabs and exports active sheet values with formula-like text escaped. Legacy XLS, XLSM and encrypted packages are unsupported.

Functions use English names and commas. Cross-sheet references use Sheet1!A1 or 'Income plan'!A1. See Formulas for the function list. Numeric precision, blank handling and type conversions may differ from Excel. General calculation ranges are capped at 100,000 cells. Direct single-column summaries on the current sheet have the exception below. Validate important results independently.

## References

- [Excel calculation dependencies](https://learn.microsoft.com/en-us/office/vba/excel/concepts/excel-performance/excel-improving-calculation-performance)
- [SpreadsheetML parts](https://learn.microsoft.com/en-us/office/open-xml/spreadsheet/structure-of-a-spreadsheetml-document)
- [Office Scripts and VBA platforms](https://learn.microsoft.com/en-us/office/dev/scripts/resources/vba-differences)
- [ODS differences](https://support.microsoft.com/en-us/excel/differences-between-the-opendocument-spreadsheet-ods-format-and-the-excel-for-windows-xlsx-format)


## Penko Script documentation

- [English guide](docs/Penko-Script.md)
- [Guía en español](docs/Penko-Script-es.md)

Run npm test to check the examples in both guides against the current interpreter.

## Pivot tables

On the classroom supplies example, enter A1:D6 in the address box and press Enter. Choose Data → Create pivot table. The first row supplies field names. Exclude existing total rows. Choose a row field and optionally a different column field. Pick the value field and aggregation. Count includes nonempty text. Numeric operations skip blanks and text. Totals use all included records.

Review the preview and create a separate sheet. Use Data → Go to source to inspect the original range. After editing the source, return to the summary sheet and choose Data → Refresh or edit. Refresh replaces values and formatting within both the previous and new summary rectangles. Keep annotations outside those areas. Undo reverses the refresh. The source range stays fixed. Create a new summary to include added rows or changed headings.

Save in .pcalc to retain the refresh settings. Spreadsheet exports carry ordinary cells. Source selections are limited to 100,000 cells and results to 50,000 cells with at most 254 column groups.
## Standalone Calc

Open [Penko-Calc.html](https://calc.penkosoftware.org/Penko-Calc.html) directly in Firefox or Chromium. Copy just that file to another computer. It includes both manuals, the interface, the icon, the spreadsheet engine and both workers. The hosted edition offers this same file under Files → Download offline Calc. The application file contains no workbooks. Keep a separate .pcalc copy and any .pks scripts. Browser versions can be unavailable in another profile or at a different path.

Run npm run build to create both editions. Run node tests/ui.mjs --portable without a server to verify the file edition with the local browser runner. The web tests use node tests/ui.mjs with the development server on port 5221.

## Grid and analysis

Drag the trailing edge of a column or row heading, or set dimensions in Layout. Layout also freezes the first row or column. Drag a single cell's green corner down or right to extend a formula. Right-click a selection for shortcuts. Data supports semicolon-separated dropdown choices, numeric highlighting and comparison filters. The formula bar shows a picker on validated cells. Insert supports bar, line, area and dot charts, with an optional floating chart moved by its title grip or arrow keys.

- XLOOKUP("Elm",A2:A9,B2:B9,"Missing") uses exact matches in aligned one-dimensional ranges. VLOOKUP("Elm",A2:B9,2,FALSE) uses exact mode. The default approximate mode expects ascending keys.
- INDEX(A2:B9,MATCH("Elm",A2:A9,0),2) reads a two-dimensional range. MATCH supports exact mode 0 and sorted modes 1 and -1.
- PMT, PV and FV use per-period rates, signed cash flows and optional beginning-of-period payments. NPV discounts the first cash flow by one period.
- Studio can watch up to ten comma-separated cell addresses at a pause. CHART accepts BAR, LINE, DOTS and AREA. Script definitions remain local to the running script.


## Import and clean records

Open a UTF-8 CSV or TSV file to check the separator and the first few rows. The automatic choice examines the first record outside quotes. Override it for ambiguous files. Protect IDs keeps leading zeros, long digit strings, plus-prefixed numbers and codes such as 1E10 as text. Use All text for exact string treatment, or enter source column letters such as A,C to keep just those columns as text alongside the automatic protection. Enable decimal commas to read 2,35 as 2.35 in numeric fields. CSV files carry no type information, so another application may reinterpret codes when reopening them.

In the grid, paste a block to review destinations. Transpose swaps axes. Skip blanks preserves destination cells beneath empty fields. Paste can be undone as a single batch. The preview samples the first few records and counts replacements across the whole paste. To preserve formulas from trusted sources, enable Allow formulas. Copying from Calc uses displayed results.

Data → Trim extra spaces works on selected literal text and leaves formulas alone. Data → Split into columns applies a literal separator to one selected column and sends results to a new sheet. Use CSV import for quoted delimiters.
## Reviewing workbooks

- In Review, use Scan sheet to see up to 100 formula errors. Select an error to edit the formula or trace its references. A formula returning ordinary text such as "#REF!" is left alone.
- In Data, select the range including headings and choose Compare records. Pick a key, then a sheet and range in this workbook or a second .pcalc, .xlsx, .ods, .csv or .tsv file. Adjust the other range to cover all the records there. Headings are compared without case or surrounding whitespace. Keys and evaluated values are exact, so numeric 1 differs from text 001. Empty or repeated keys are flagged without guessing which records belong together. The report lists differences by field. It does not compare styles or formula source.
- Review duplicates compares evaluated values. Match entire rows or choose one key column. Key mode ignores blank keys. Copy flagged records to another sheet or keep the first occurrence of each key in a new values-only sheet. Only entire-row mode offers in-place removal. Undo restores the original selection data.
- One named table per sheet can use Auto-expand. Type or paste directly below it into an empty row. The range expands and the last record supplies formulas and formatting for omitted cells. Existing values block expansion. Explicit pasted cells take priority. Use Undo to revert the data and expansion together. Save in .pcalc to keep these settings.

Run node tests/scale.mjs for the synthetic calculation benchmark. It builds isolated sheets with two numbers and one formula per record, measures full and cached evaluations, and checks that a single input edit invalidates only the affected result. Results depend on the machine. A separate three-sheet check verifies targeted invalidation. Browser paint and file processing are excluded.
## Analysis and audit

Try these examples in the classroom supplies workbook.

1. Select D7, open Data → What-if analysis and enter B2 as the changing cell. Compare quantities 20, 24 and 30. For Goal Seek, try a total of 1506 with lower and upper bounds of 0 and 100. Only Apply input modifies the source and Undo restores it. The solver tests a single numeric input and a numeric formula on the same sheet. It uses bisection and needs a bracketed target. It can return a fractional input and cannot guarantee a unique solution.
2. Select A1:D6, excluding totals. Data → Dashboard groups by Material and sums Total. Change the filter to Quantity and select 24. Both charts and the totals update together. Totals include all matching numeric values. The charts display up to 40 groups. Results to new sheet exports the grouped values.
3. With that selection, Data → Build query can keep rows where Total ≥ 200, then sort descending by Total. Move or remove individual steps in the preview. Save one query of up to 32 steps on each source sheet in .pcalc. Run saved query reads the current values at the saved addresses and checks the headings. The source range is fixed. Output sheets are snapshots. Column-based duplicate removal keeps the first occurrence in the current order.
4. Select D7 and open Review → Dependency map. Click an input to follow it. Only currently evaluated branches are included. The dependent scan stops at 10,000 formulas or 75 results. Review → Compare workbook takes a previous .pcalc and lists changed raw values and formulas at matching sheet names and addresses, including additions and deletions. Formulas in exported reports are text. For reordered records use Data → Compare records instead.

Additional functions include DATE, YEAR, MONTH, DAY, DAYS, EDATE, EOMONTH, VAR and STDEV (sample), PERCENTILE (inclusive), CORREL, NPER and SLN. Calendar calculations use UTC dates and skip the fictitious 1900 leap day. Use the Home date format to display numeric date results.
## Table and reporting workflows

On the classroom example choose Data → Table tools. Slice by Material or Quantity and select one or more values. The subtotal, average and preview follow that filter. Results to new sheet creates a values-only report. To fill Total from its inputs, use =[@Quantity]*[@Unit cost] in the calculated column preview. To total a named column elsewhere on the same sheet use =SUM(Supplies[Total]). Keep heading names unique. For named references use table identifiers beginning with a letter or underscore, without spaces. Use the explicit Supplies[@Quantity] form when more than one table contains that heading on a row. XLSX export translates these references to fixed addresses.

Review → Edit history shows the current undo stack with before and after cell contents. Use Review to lock and unlock a selected range. A workbook can be saved or opened as .pcalcx. Library offers Start encrypted recovery for the current workbook. Choose Open copy on the recovery entry to restore a snapshot.

Try the invoice, income statement and cash flow examples in Templates. Invoice quantities, prices, tax rate and amount paid are editable. The cash flow sheet carries each closing balance into the next period. Use Layout to print a formatted selection. In Data → Dashboard, use Print dashboard / PDF for the current filtered view.
## Finding tools and exchanging Excel files

Press Ctrl+K or use Tools in the formula bar. Type part of a command or function name, move through results with the arrow keys and press Enter. Search also understands alternate terms such as invoice, freeze and pivot.

The XLSX importer reconstructs shared A1 formulas from their master when possible. The import summary flags unresolved shared cells that may contain only a saved result, array formulas, hidden content that becomes visible and other unsupported features. Date-formatted numeric constants from 1904 workbooks are offset by 1,462 days. Review date formulas separately. Column widths and row heights are approximate. First-row and first-column freezes, short inline dropdowns and positive decimal validation are supported. Keep the original file when working with complex documents.

For the optional LibreOffice round trip, create .checks with the local tests, run node tests/exchange.mjs, resave .checks/exchange.xlsx to .checks/exchanged/exchange.xlsx through LibreOffice and run node tests/roundtrip.mjs. The test opens the resaved workbook directly from disk in both browsers and checks results and validation behaviour.

## Merges and calculated ranges

Enter E1:F2 in the address box and choose Layout → Merge selection. Keep any content in E1. Overlaps, locked cells, array results and other occupied cells prevent the merge. Select the merged cell and choose Unmerge to restore its grid. Native files and XLSX keep supported merges.

Try `=SEQUENCE(3,2)` in F2 on an empty sheet and `=FILTER(F2:G4,G2:G4>2)` in J2. Blue marks indicate calculated cells. Edit the first cell to change the range. If another value obstructs it, move that value or change the formula to resolve #SPILL!.

SEQUENCE, FILTER, TRANSPOSE, UNIQUE and SORT work as top-level formulas. FILTER accepts a single vertical mask or simple comparison. Reference explicit rectangles for chained calculations. Each operation supports up to 50,000 cells and the workbook has a combined 100,000-cell result budget. Calculations that fail to settle in ten passes can return #LIMIT!. Array work runs on the main thread.

Keep a .pcalc copy to edit the formulas later. XLSX exports array results as values. Imported Excel array and data table formulas use stored results when available. Check the import summary. ODS and CSV are values transfers.

## Explore a selection

- **Insert → Scatter** plots the first and last columns as numeric X/Y pairs. A straight line appears when X varies. R² requires variation on both axes. Use **Save chart as PNG** for a static copy of any chart.
- **Data → Conditional formatting** offers signed data bars, a colour scale, repeated values and above-average highlighting. One visual rule per cell can coexist with numeric thresholds. Comparisons use the cells still sharing the rule and original selection on the sheet. Clear conditional rules leaves ordinary formatting intact.
- **Data → Column statistics** reports numeric counts, excluded cells, quartiles, sample standard deviation and outliers. Switch the histogram between numeric columns. The last bin includes the maximum. Results to new sheet creates a snapshot.
- **Data → Create pivot table** includes median and sorting by row totals. Sums and counts support percentages of row, column or grand total. A zero denominator leaves the result blank. Sorting uses original totals before percentage conversion.

Keep the native .pcalc workbook to preserve interactive charts, conditional rules and pivot settings. XLSX transfers the pivot cells as a static report.


## More ways to work with a sheet

- Choose Insert and a chart type to create the first chart. Select another range and choose **Add chart from selection** to keep both. The active chart is first in the picker. Type buttons use the current cell selection, so reselect the original range if necessary. Up to 12 charts per sheet can be saved in .pcalc, pinned independently and printed. Penko Script CHART updates the active slot.
- Data → Build query supports filling down or up, filling blanks with text, renaming headings, splitting at the first literal delimiter and explicit decimal conversion. A split appends the remainder as the last column. Steps target original column positions. Conversion rejects nondecimal strings and more than 15 digits. Keep identifiers as text. Review the preview before sending results to a new sheet.
- Review → Check formula patterns compares formulas two cells apart horizontally and vertically. If shifting one formula matches the other, Calc suggests the intervening pattern. This heuristic can flag intentional exceptions and never repairs a cell automatically. Scan workbook lists the first 100 formula errors across sheets.
- Additional functions include EFFECT, NOMINAL, SYD, IPMT, PPMT and XNPV. XNPV accepts numeric cash flows and matching serial dates with a 365-day year. Use FORMAT in Penko Script to apply a number format without rewriting values.


## Relationships, filters and editing

1. Under **Data**, give two ranges names, including their headings. Choose **Join tables**, select a key from each table and review the unmatched and multiple-match counts. Left, inner, left-only and full joins are available. Blank keys never match. Text and numeric identifiers are distinct. Optional matching ignores case and outer spaces for text.
2. Save one join definition per sheet in .pcalc. **Run saved join** reads current table ranges. If a table or key was renamed, recreate the definition. **Results to new sheet** creates a values snapshot. Reports are limited to 100,000 cells and 16,384 columns.
3. **Data → Advanced filter** combines up to eight rules using all or any. Select headings plus records first. Text comparisons ignore case. Numeric inequalities require numbers.
4. **Review → Protect sheet** prevents accidental edits. Select a range and choose **Allow edits only in selection** to keep those inputs editable. Explicit cell locks still apply. Anyone can unprotect the sheet or undo the change. This is an editing guard without passwords or encryption. Save in .pcalc to retain it.
5. **Formulas → Formula editor** previews a draft on an isolated copy. Use F4 with the cursor on a reference to cycle absolute and relative row and column references. Ctrl + Enter applies the formula. Previewing a very large workbook may take additional memory.

HLOOKUP searches across the first row. XMATCH and XLOOKUP support exact (0), next smaller (-1) and next larger (1) match modes, with forward (1) and reverse (-1) search. For example, `=XLOOKUP(E2,A2:A50,B2:B50,"",0,-1)` returns the last exact match. Wildcard and binary search modes are unavailable.


## Reviewing an Excel import

Read the import summary before editing. Calc compares up to 200 eligible cached results per XLSX file within a calculation budget. It lists cells that recalculate differently and counts skipped comparisons. A mismatch may mean that a cached result was stale. Compare flagged cells in the original application. Keep the source file and save edits in a separate native copy.

Use Ctrl+K to search for the formula editor, advanced filters, joins, statistics, conditional formatting, scatter charts and sheet protection. Accent-free Spanish searches work too. The $, € and £ buttons set display formats only.

See the [compatibility and usability audit](docs/Calc-audit.md) for test scope and limitations.

## Try an independent LibreOffice workbook

Download [School Supplies](examples/School-Supplies.xlsx) and open it from Calc. On **Prices**, enter **40** in **C4**. The **Orders** sheet looks up the new unit price and **Overview** should show **7,302** ordered and **198** left. Undo the edit to restore **6,852** ordered and **648** left. See [verification notes](docs/Calc-audit.md) for the comparison with LibreOffice.

## Chart gallery and series comparisons

Select a heading row, a category column and up to 12 numeric columns. Choose **Insert → Compare columns**, then **Chart gallery**. The gallery also opens from the import summary on a sheet with charts. Inspect a chart to jump to a source range or select two series with matching categories. The comparison shows second minus first and divides that difference by the absolute first value and multiplies by 100. The percentage stays blank for zero bases. Results to new sheet produces a snapshot. The original charts remain live.

Linked series previews show up to 40 categories. Calc rebuilds supported worksheet-linked bar and line charts and single-series area and scatter charts. It uses its own colours, arrangement and basic formatting. Stacking, horizontal orientation, precise placement, trend lines, mixed charts and custom drawings may change or be omitted. Up to 12 charts per sheet are supported. Keep original files for high-fidelity presentation.

## Circular calculations

Formulas → Iterative calculation applies to the workbook. New workbooks start with iteration off. Excel files that request iteration enable it automatically. Numeric loops start with a seed of 1. Calc can refine beyond the requested tolerance, within the pass limit, to improve precision. The control shows the current result, pass count, last change and a sample of the convergence history. Check results with different inputs. Convergence is not proof that a model has a unique solution.

The maximum is 500 passes, subject to calculation work limits. Unsettled loops return #CONVERGENCE!. Circular array calculations are unsupported. NORMSDIST and NORMDIST are available in the formula list. Settings persist in .pcalc and XLSX.


## Interactive reports

Open **Data → Interactive report** on a sheet with one named table or select a rectangle including unique column headings and excluding totals (100,000 cells maximum). Ctrl+K also finds reports. For the Microsoft Financial Sample, choose Sales, Country and Segment. Click Canada, pin the baseline, then click Government.

- Both charts respond to selections in the other chart. The current chart keeps alternative choices visible. Multiple values in a field mean OR. Different fields mean AND. Up to 16 filter values are supported.
- Choose sum, average, minimum, maximum, filled count, distinct count or ratio of sums. For profit margin, divide Profit by Sales. Only paired numeric values contribute and a zero denominator gives no result.
- Pinning stores the filters. Both sides use the current measure and recalculate from current data. Changes are ranked by absolute difference in the first grouping. A percentage scenario scales the selected aggregate only.
- With at least four numeric observations, the numeric summaries flag values more than 1.5 interquartile ranges beyond either quartile. Inspect flagged records before drawing conclusions. Click a source address to return to the sheet.
- Save up to 16 named views per sheet and keep them in a .pcalc file. Reopening follows named table size changes and checks headings. **Report to new sheet** creates a static summary with the comparison. **Rows to new sheet** copies matching records. Use these snapshots for XLSX exchange. No PBIX, Tableau workbook or DAX import.

Select a formula cell and choose **Formulas → Explain formula**. The preview uses a copy, shows evaluated scalar steps and can write up to 100 steps to a new sheet. Use Dependency map to inspect the original references.

Optional offline regression test with the Microsoft Financial Sample at .checks/samples/Financial-Sample.xlsx: run node tests/bi.mjs after building. Add --web with the local server running for the cached edition.

### Guided dashboard design

Click one cell inside a clean block of data. Open **Data → Interactive report**. Check the source address at the top. For plain sheets the detector expands until it hits blank rows or columns. For a title row, totals or neighbouring datasets, select the exact rectangle instead. Named tables take priority. A lone named table remains the fallback.

**Ask your data** suggests calculations from the column names and values. Choosing one keeps filters and a pinned baseline but resets the percentage scenario. **Customize** lets you choose the fields, calculation, additional filters and chart widths. Drag one chart heading onto the other or use **Swap charts**. The first chart determines the comparison groups. **Undo filter** steps back through the last 30 filter edits while this report is open.

**Present** fills the available browser area and hides setup controls and source rows. The bars still work. Choose **Back to editing** to return. Save a named view and save the .pcalc workbook to keep the layout.

### Design dashboard

Open an interactive report and select **Design dashboard**. The canvas starts from the four indicators and two linked charts. Move a tile by its heading or resize it from the lower right. The 12-column grid pushes overlapping tiles down. With a heading focused, press arrow keys to move or Shift + arrows to resize. **Tidy up** packs free space. **Undo layout** restores a previous arrangement. Narrow screens stack the tiles in reading order.

Choose Lagoon, Orchard or Twilight. Add text, record tables or a coordinate map, up to 18 tiles total. Tables preview the first 100 selected rows and up to 20 columns. The coordinate grid plots the first 500 valid numeric latitude and longitude pairs. Use Latitude and Longitude, Latitud and Longitud, or Lat and Lon. Click a point to filter by the first grouping. There are no geographic boundaries or place-name lookup.

Choose **Finish design**, name the view, save it and save the workbook as .pcalc. Present keeps filters active. Worksheet snapshots contain report data, not canvas styling or notes.

### Visual templates

Under **Design dashboard**, choose Category explorer, Contribution breakdown or Trend outlook to replace the current tiles. Use Undo layout to recover the previous arrangement during this session. To preserve the old saved view, give the new view a different name. You can also add individual charts.

- Heatmap uses the first two grouping fields. Click a value to select both groups. It shows the first 40 rows and 20 columns in source order.
- Waterfall adds group contributions in source order. Choose Sum or Count filled. The funnel ranks nonnegative groups by size. It does not infer a conversion path. Both support up to 100 groups.
- Forecast fits a straight line through the selected aggregate per period. Choose Period while editing. Use at least three equally spaced numeric periods or a Date or Fecha field with Excel date serials or ISO dates, one distinct date per month at regular intervals. Missing results and irregular intervals suppress the estimate. The striped bar projects one interval ahead. The chart shows up to 24 historical periods, and the fit uses all periods. R² describes historical fit, not prediction accuracy. There is no seasonal adjustment.

### Combine, clean and refresh

Define two named tables under Data in the same workbook. Use **Data → Join tables**. Check the suggested shared heading, especially if several columns have similar names. Pick different key columns manually when needed. Blank keys never match. The diagram counts distinct nonblank keys, blanks and repeated occurrences beyond the first. Multiple matches can repeat amounts. For monthly extracts with identical headings choose **Stack rows by heading**. Column order can differ. This keeps all rows including duplicates.

Use **Clean column** and **Operation** to add up to 32 ordered steps to the combined data. Preview the result before saving. **Save join** keeps one plan on the current sheet in .pcalc. **Run saved join** reopens the preview with current source values. **Refresh join to new sheet** reruns the plan directly. **New sheet and interactive report** opens the dashboard on a fresh snapshot. Snapshots do not update automatically. Keep the source tables in the workbook and extend their ranges when adding records.

### Relationship canvas

Define named tables under Data. Open **Data → Relationship canvas** or search for “blueprints” with Ctrl+K. The first three tables appear automatically on a new canvas. Add or remove cards as needed, up to 12. Removing a card leaves the source table intact.

Drag from a column’s right dot to another column’s left dot, or activate the two dots in sequence. Suggestions use matching headings only. Verify that both columns represent the same information. Move cards by their titles or focus a title and use arrow keys. Arrange resets the layout. Undo restores the preceding edit.

For example, connect Orders.Product to Products.ID, then Products.City to Cities.City. A table can feed several others, but can have only one incoming connection. Loops are rejected. Connect all cards for a preview. Left joins preserve incoming rows. Matches only removes unmatched rows. Blank keys do not match. Each link can ignore case and surrounding spaces.

Each step compares the accumulated rows to the next table. The relationship indicator uses repeated nonblank keys at that step. Multiple matches can inflate totals. Check the preview before creating a worksheet or opening an interactive report. Intermediate and final results are limited to 100,000 cells each.

Save model retains one diagram per sheet in .pcalc, independently of Save join. Reopen the canvas to read current source data. Existing output sheets are snapshots. Excel exports do not carry the diagram.

## Formula catalogue

Open **Formulas → Formula catalogue** or search with Ctrl+K. Search by function or browse seven categories. Each of the 137 functions has an example. Change A1, A2, A3 or the example expression in the sandbox. **Preview on my sheet** evaluates the draft against a copy of your current worksheet. Check the addresses, then choose Apply formula to write it.

The new functions include IFERROR, IFNA, conditional averages and extrema, TEXTJOIN, time calculations and mathematical functions. In conditional aggregations, * matches a sequence, ? matches a single character and ~ escapes a wildcard. IFERROR leaves circular references and calculation limits visible. Tests and measured limitations are in docs/Calc-audit.md.

## Guided start and large summaries

Choose **Templates → Sales tracker** for a fictional twelve-month workbook. The opening choices let you explore a filtered dashboard, inspect the profit formula, run a conditional label in Penko Script Visual or edit a sale. The dashboard remains under **Data → Monthly overview** on the sales sheet.

Direct single-column SUM, COUNT, COUNTA, COUNTBLANK, AVERAGE, MIN and MAX formulas on the current sheet can use more than 100,000 rows. Try `=SUM(A1:A1000000)` outside column A. Calc tracks the interval and invalidates downstream formulas when the interval changes. Explicit budgets still apply. Nested expressions, multi-column ranges and external sheet references retain their existing limits.

Select a single cell in a named table when creating a pivot to bind it to the table. Use Auto-expand and then Refresh or edit to pick up new records. Save in .pcalc for future refreshes. XLSX carries pivot results as ordinary cells.

XLSX supports simplified data bars, colour scales, duplicates, above-average formatting, and numeric greater-than and less-than rules. Check the import summary for skipped or simplified rules. Supported two-cell Excel chart anchors are retained for re-export. Chart appearance and unsupported drawing objects may differ.

## Licence

GNU General Public License, version 3 or later. See [LICENSE.md](LICENSE.md).
