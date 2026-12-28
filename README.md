# Penko Calc

A private spreadsheet that works offline in your browser. Penko Calc is a free, open-source alternative to Excel and Google Sheets for everyday work, with formulas, charts, pivot tables, dashboards and its own small scripting language.

Open it at [calc.penkosoftware.org](https://calc.penkosoftware.org/).

## Features

- **Private by design**: no accounts, no tracking and no uploads. Your workbooks stay on your computer.
- **Saved as you work**: your workbook is still there after a refresh, with a list of files and a Trash.
- **Works offline**: the whole app is one HTML file you can keep and open from disk.
- **182 functions**: a searchable catalogue with an example you can try for each one, including `XLOOKUP`, `SUMIFS`, `IFS`, `TEXT`, `TODAY`, `FILTER`, `SORT`, `UNIQUE`, `PMT` and `XIRR`.
- **The editing you know**: copy, cut and paste with formulas and formats, drag to continue a series, insert and delete rows and columns, borders and wrapped text.
- **Formula help**: an editor that previews a formula before you apply it, a step-by-step explanation, a dependency map and a check for broken patterns.
- **Charts**: bars, lines, areas, dots and scatter with a trend line. Up to 12 on each sheet, pinned over the grid if you like, and saved as PNG.
- **Interactive reports**: dashboards with cards, charts, filters and notes, ready to present or print.
- **Pivot tables**: sum, count, average, minimum, maximum or median, sorted and shown as percentages.
- **Data tools**: join and clean tables, build queries, filter, split columns, compare records and find duplicates.
- **What-if analysis**: compare scenarios, or find the input that gives the result you want.
- **Excel and OpenDocument**: open and save XLSX, ODS and CSV.
- **Penko Script**: automate a sheet with short commands, by typing, recording or stacking visual steps. Every change is previewed first.
- **Encryption**: optional password-protected files and a private workspace that locks itself.
- **English and Spanish**, dark mode and a phone layout.

## How to use it

### Make a workbook

1. Choose **Templates** for an invoice, budget, gradebook, inventory and more, or **New** for an empty sheet.
2. Type to fill a cell. Use F2 or a double click to edit it. Start a formula with `=`.
3. Use the right rail for formatting, charts, layout, formulas and data.
4. Choose **Save**, then **Penko Calc · .pcalc**. This is your master copy, so keep it safe.

Type amounts, percentages, dates and times as you normally write them, such as `$1,200.50`, `50%`, `28 Dec 2026` or `14:30`. Start with `'` to keep something as plain text. Numeric dates are read month first in English and day first in Spanish.

While you type a formula, click or drag over cells to add them, and press Tab to accept a suggested function. Drag the small square at the corner of a selection to continue 1, 2, 3, Monday, Tuesday or a formula.

Right-click the sheet to paste values only or to insert and delete rows and columns. Formulas, charts and named tables follow the cells they use. Click a row number or a column letter to select the whole line.

Formulas use English function names, decimal points and commas, such as `=IF(B2>5,"Yes","No")`. Write `Budget!A1` to read another sheet and `B:B` for a whole column.

### Find any tool

Press **Ctrl+K** and type part of a name, such as *pivot* or *freeze*. On a Mac, use Cmd instead of Ctrl.

| Keys | What they do |
|---|---|
| F2 | Edit the cell |
| F4 | Change `A1` to `$A$1` while typing a formula |
| Shift + arrows | Select a range |
| Ctrl + arrows | Jump to the edge of the data |
| Ctrl+Home, Ctrl+End | First cell, last cell in use |
| Ctrl+A | Select everything in use |
| Ctrl+Space, Shift+Space | Select the column, the row |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut, paste |
| Ctrl+Shift+V | Paste values only, or choose how to read text from another app |
| Ctrl+B, Ctrl+I, Ctrl+U | Bold, italic, underline |
| Ctrl+; | Today's date |
| Alt+= | Add up the numbers above |
| Ctrl+D, Ctrl+R | Fill down, fill right |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| Ctrl+F | Find and replace |
| Ctrl+S | Save a copy |

### Summarise your data

1. Select the headings and records. Leave out any total rows.
2. Open **Data** and choose **Interactive report** for a dashboard, or **Create pivot table** for a summary on a new sheet.
3. After changing the original data, open the pivot sheet and choose **Data → Refresh or edit**.

### Connect tables

1. Select each table with its headings, then name it in **Data → Name a table**.
2. Choose **Join tables** for two tables, or **Relationship canvas** to link up to 12 by dragging between columns.
3. Check the matches in the preview, then send the result to a new sheet.

### Open an Excel file

Choose **Open** and read the import summary, which lists what was changed or left out. Macros and some advanced features are not supported, so keep the original file. Older `.xls` and `.xlsm` files cannot be opened.

### Automate a sheet

Open **Automate**, write a script or pick an example, then choose **Preview / Continue**. Nothing changes until you choose **Apply changes**, and **Undo** reverses it all.

```text
LET TAX = 0.16
FOR I = 2 TO 6
  SET F[I] = D[I] * TAX
  FORMULA G[I] = D[I] + F[I]
END
```

**Record** writes a script while you work. **Penko Script Visual** builds one from steps you can drag. Read the [guide in English](docs/Penko-Script.md) or the [guía en español](docs/Penko-Script-es.md).

### Protect your work

- **Encrypted file**: choose **Save**, then **Encrypted workbook · .pcalcx**.
- **Private workspace**: choose **Library → Private workspace**. It keeps an encrypted recovery copy in this browser and locks the screen after five idle minutes.

A lost password cannot be recovered. **Protect sheet** in **Review** only prevents accidental edits, and anyone can turn it off.

### Saved as you work

Your workbook is saved in this browser as you edit, and the bar at the bottom shows **Saved in this browser**. It opens again after you refresh or close the page. Dark mode, the language and other display choices are remembered too.

- **My files**, inside **Files**, lists your work. The ✕ button moves a file to **Trash**, where you can restore it or delete it for good.
- If you edit the same file in two tabs, the later edit becomes a separate copy, so neither one is lost.
- **Undo** and **Redo** still work after a refresh. The latest steps are stored with the file and deleted with it.
- Workbooks opened from a password-protected file, workbooks with encrypted recovery and private workspaces are not kept this way.
- On a shared computer, move your files to **Trash** and delete them there when you finish.
- Clearing the site's data removes these files, and some browsers do it after a long time without a visit. Download a copy of anything important.

## Files

| File | What it is | Keeps |
|---|---|---|
| `.pcalc` | Your workbook | Everything except scripts and undo history |
| `.pcalcx` | Your workbook with a password | The same as `.pcalc` |
| `.xlsx` | Excel | Cells, supported formulas and basic formatting |
| `.ods` | OpenDocument | Results only |
| `.csv` | One sheet | Results only |
| `.pks` | A Penko Script program | The script |
| `.pprivate` | Backup of a private workspace | The encrypted workbook |

Penko Calc opens `.pcalc` files up to 128 MB and other files up to 16 MB.

**Library** can keep versions in this browser only. Clearing the site's data removes them, so download a copy as well.

## Works with other Penko apps

- **Penko Writer** opens a selection exported from **Layout → Penko Writer · HTML**, and uses the CSV export for mail merge.
- **Penko Forms** exports its answers as CSV, which Penko Calc opens.

## Run it on your computer

**You need:** Node.js 22

```bash
npm install
npm run dev        # http://localhost:3111/
```

## Build

```bash
npm run build      # output in dist/
```

`dist/Penko-Calc.html` is the complete app in one file. Open it directly in Firefox or Chromium. The other files in `dist/` are the website, which also works offline after the first visit.

## Tests

```bash
npm run typecheck
npm test
```

## Technology

React 19 and TypeScript, built with Vite. The grid is drawn on a canvas, and calculations and scripts run in background workers. Encryption uses the browser's own Web Crypto (PBKDF2 and AES-GCM).

## Status

Penko Calc is in beta. Check important results and keep a copy of important files.

## Support

Found a bug or have an idea? Please open an issue on GitHub.

## License

Penko Calc is free software under the GNU General Public License v3.0. You can use, study, change and share it, as long as you share your changes under the same license. See [LICENSE.md](LICENSE.md).
