# Penko Script · Calc 0.2

A practical guide for the web alpha. Numbered examples run independently on a blank sheet unless a table is specified. Start with New, open Automate → Penko Script, replace the example, choose Preview and check every destination. Apply commits the batch. One Undo reverses that batch. Keep a separate text copy of your script. Saving a workbook keeps the cells, not the program.

## 1 · Compare a snapshot with a live result

```text
SET A1 = 12
SET B1 = 5
SET C1 = A1 * B1
FORMULA D1 = A1 * B1
```

Both results start at 60. Change A1 to 10 after applying. C1 still holds 60. D1 now shows 50. Use SET to record an agreed amount and FORMULA for a figure that should keep changing.

## 2 · Fill a series and calculate its total

```text
LET PRICE = 4
FOR I = 2 TO 5
  SET A[I] = I - 1
  SET B[I] = PRICE
  FORMULA C[I] = A[I] * B[I]
END
FORMULA C6 = SUM(C2:C5)
```

The four quantities are 1, 2, 3 and 4. The total is 40. Change B5 to 5 and the total becomes 44. The loop expands [I] into a row number. Inspect C5 to see the actual formula. The loop has finished, so the worksheet has no variable called I or PRICE.

## 3 · Handle a missing denominator

```text
SET A1 = 18
SET B1 = 0
FORMULA C1 = IF(B1=0,"—",ROUND(A1/B1,2))
```

C1 shows a dash. Put 7 in B1 to get 2.57. IF evaluates the selected branch. The other branch still needs valid syntax.

## 4 · Keep identifiers as text

```text
// 0017
SET A1 = "0017"
SET B1 = "ID-" & A1
SET C1 = "A ""B"""
```

B1 shows ID-0017. C1 contains A followed by a space and a quoted B. Double a quotation mark inside a string. Preview can show a leading apostrophe that marks a text cell.

## Reference

Write one statement per line. Keywords and variable names ignore case. Use English keywords and function names in both interfaces. Use decimal points and commas between arguments. Spaces below reflect the accepted syntax. In particular, use single spaces in the FOR header. Blank lines and full lines starting with // are ignored.

- **LET** assigns or replaces a variable containing letters A–Z only. Avoid function names and TRUE or FALSE. A loop counter cannot be reassigned. Other variables persist for the current run.

- **SET** evaluates the right side once. Later lines see earlier writes. If several statements target one cell, the preview shows its final write. Use an empty string to clear a cell. A direct boolean result is currently stored as text.

- **FORMULA** stores the right side as a formula. Omit the initial equals sign after the assignment. Bracket substitutions happen before storage. A bare variable in a stored formula will not resolve later. Write it to a cell first. Preview evaluates changed formulas and stops on calculation errors.

- **FOR … TO … END** uses inclusive, ascending, nonnegative integer literals. Row addresses start at 1. Use different names for nested counters. Brackets substitute a variable outside quoted strings.

### Expressions and limits

Operators from high to low are postfix %, unary signs, ^, * and /, + and -, &, then comparisons = <> < > <= >=. Equal precedence associates left. Use parentheses for clarity. Text comparisons are case-sensitive. A1 and $A$1 read the same cell. Use rectangular ranges inside functions on the current sheet.

SUM, COUNT, AVERAGE, MIN and MAX use numeric values. ABS takes one number. ROUND takes a number and decimal places. IF takes a condition, a true result and a false result. Read other sheets with Budget!D7 or 'Term 1'!A1. Script writes target the active sheet. No VBA, file access or automatic execution.

Limits include 32,767 UTF-16 units per script, four nested loops, 10,000 distinct destinations, a shared budget of 150,000 interpreter steps, 2,048 tokens per evaluated expression and 100,000 cells per range. Limits interact. A large range can exhaust the step budget first.

### Troubleshooting

- **#NAME?** Check spelling, variable lifetime and supported functions. **#REF!** Check addresses from A1 to XFD1048576.

- **#DIV/0!** Check the divisor or an average without numbers. **#VALUE!** Check text used in arithmetic. **#NUM!** Check numeric overflow.

- **#CYCLE!** Trace references back to the original cell. **#ERROR!** Check punctuation and matching END lines. **#LIMIT!** Reduce batch size, nesting or reference depth.


## 5 · Functions, checks and decisions

```text
DEF NET(PRICE, RATE) = ROUND(PRICE * (1 - RATE), 2)
SET A1 = NET(80, 0.25)
CHECK A1 >= 0
IF A1 < 70
  FILL A1 MINT
  BOLD A1
ELSE
  COLOR A1 RED
END
```

A1 becomes 60 with mint fill and bold text. DEF defines a calculation for this run. Use parameters or cell addresses in its body. Call it from SET, LET, IF or CHECK. A stored FORMULA cannot use a temporary function. Change 80 to -80 to see CHECK reject the batch without changing the sheet.

## 6 · Fill formulas and plot results

```text
SET A1 = "N"
SET B1 = "N²"
FOR I = 2 TO 5
  SET A[I] = I - 1
END
FORMULA B2:B5 = A2 ^ 2
BOLD A1:B1
CHART A1:B5 LINE
```

Open Insert to view the chart. The points are 1, 4, 9 and 16. Use BAR for bars. FORMULA shifts references relative to the top left of the range. $A$2 stays fixed. SET fills a range with one evaluated value. CLEAR removes contents while preserving styles.

Use CHART A1:B5 SCATTER to plot numeric pairs and fit a straight line. The first column supplies X and the last supplies Y. R² appears when both vary.

FORMAT B2:B5 CURRENCY changes the display without changing values. Other options are INTEGER, DECIMAL, PERCENT, EURO, STERLING, DATE and GENERAL. Number formats are also captured by the recorder.

## 7 · Clean a list

```text
SET A1 = "ID"
SET A2 = 10
SET A3 = 2
SET A4 = 10
UNIQUE A1:A4
SORT A1:A4 DESC
```

UNIQUE keeps the first occurrence of each full row based on its values and clears unused positions. SORT orders by the first column, using ASC by default. Both keep row one of the selected range as a header. Include every related column. Cells outside the rectangle do not move. Inspect blank rows before applying.

## 8 · Named tables

Open the English classroom example or create a table called Supplies with Quantity, Unit cost and Total headings. Select the headers and data, then choose Data → Define. Spaces in headings are omitted in code. Each row alias resolves to concrete cell addresses. Renaming a column later does not rewrite existing formulas.

```text
FOR EACH row IN TABLE "Supplies"
  FORMULA row.Total = row.Quantity * row.UnitCost
  IF row.Total > 200
    FILL row.Total MINT
  END
END
```

Use row.Cantidad and row.CostoUnitario on the Spanish example. #TABLE! means the table is missing, #COLUMN! means the heading was not found, and #HEADER! means a heading was empty or duplicated.

## Studio workflow

Record captures edits on one sheet, including cell writes, bold, colours, sorting and charts. Stop appends instructions to the editor. Recording does not generalize ranges or record navigation, Undo or every formatting option. Use blocks to assemble additional statements. The upward arrow changes their order. Append to code before previewing.

Click a line number to pause before a statement. Step advances one statement. Continue runs to the next breakpoint. The trace shows variables and the most recent write. Stop discards the preview. Review execution counts and changes before applying. Changed cells are calculated against a working copy. A workbook edit requires a fresh preview. Each uninterrupted run has an eight-second timeout.

BOLD accepts ON or OFF. COLOR sets text and FILL sets background. Use RED, GREEN, BLUE, GOLD, WHITE, BLACK, MINT, ROSE or six-digit hexadecimal colours beginning with #.

## Coming from VBA

Use SET for Range.Value, FORMULA for Range.Formula and FOR … END for For … Next. Use explicit addresses in place of Selection. CHECK cancels a batch if its condition is false. #ARGS! indicates a wrong argument count. #END! means an open block needs END. Importing a workbook does not translate VBA. Scripts travel separately as .pks text.



## Penko Script Visual

Open Automate → Penko Script Visual. Choose a named table on the current sheet or a rectangle with one row of unique headings. Use Add step to build an ordered pipeline. Drag a step heading onto another step or use the arrows to reorder. Each count shows how many records remain after that step. Preview leaves the source intact. Save with ↓ .pks before closing. Open .pks restores REPORT programs. Replace editor code transfers the generated program to the text editor and replaces its current draft.

Try this on the English classroom supplies example.

```text
REPORT TABLE "Supplies"
TRIM "Material"
KEEP "Quantity" >= "24"
CALC "Amount" = "Quantity" * "Unit cost"
DESC "Amount"
OUTPUT DASHBOARD
```

A REPORT program runs independently. It cannot include ordinary cell commands. Use REPORT A1:D6 instead of REPORT TABLE "Supplies" for a fixed range. Quote column names and filter values as JSON strings. Heading matches are exact.

- TRIM, UPPER and LOWER change text. FILLED skips empty cells. UNIQUE keeps the first row per value. ASC and DESC sort the entire records by the specified column.
- KEEP accepts = and <> for case-insensitive text comparisons. <, <=, > and >= require a numeric comparison value and select numeric cells only.
- CALC adds a uniquely named column from two columns using +, -, * or /. Blank operands leave an empty result. Text operands and division by zero stop the preview. Later steps can use the new heading.
- OUTPUT SHEET, OUTPUT DASHBOARD and OUTPUT CSV each require a separate action after preview. A dashboard creates a sheet first. CSV exports values. Select a new input explicitly when switching workbooks.

Limits are 32 transformations, 32,767 script characters and 100,000 cells including headers. Save the program separately from the workbook.


### Conditional labels and reusable steps

In Penko Script Visual, choose **If / otherwise** to add a column of text labels. For example, insert `BRANCH "Status" IF "Profit" < "500" THEN "Review" ELSE "OK"` between REPORT and OUTPUT when the source has a Profit column. Follow with `KEEP "Status" = "Review"` to extract only the flagged rows. Comparisons follow KEEP rules. Each input row follows one of two labels. The branches do not run independent programs.

**Duplicate step** copies a node. **Append steps** adds the transformations from another .pks report while retaining the current source and output. Column names must match. Use Undo step to reverse the append.
