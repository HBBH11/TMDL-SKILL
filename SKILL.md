---
name: tmdl
description: "Use this skill whenever the user asks about TMDL (Tabular Model Definition Language) in Power BI or Analysis Services. ALWAYS trigger this skill for: generating TMDL files from scratch, reading or explaining existing .tmdl files, validating or fixing TMDL syntax errors, building CI/CD pipelines for Power BI semantic models, TMDL sync workflows in Power BI Desktop, version-controlling Power BI datasets in Git, deploying tabular models via XMLA endpoints, or any mention of .tmdl files, tabular model source files, pbi-tools, or Tabular Editor with TMDL. Covers all developer levels: beginner (first-time TMDL users), intermediate (measures, RLS, partitions), and senior (CI/CD automation, scripted deployments, multi-env promotion). Prioritizes Power BI Desktop TMDL sync workflow."
---

# TMDL — Tabular Model Definition Language

## What is TMDL?

TMDL is Power BI's text-based format for defining semantic models (datasets). Instead of a binary `.pbix`, the model is stored as a **folder of readable `.tmdl` files** — one per table, plus files for relationships, roles, perspectives, and cultures. This enables Git version control, code review, and CI/CD automation.

**Available since:** Power BI Desktop June 2023 (preview), GA late 2023.  
**Tooling:** Power BI Desktop (TMDL Sync), Tabular Editor 3, pbi-tools CLI, TOM SDK.

---

## Folder Structure

```
MyModel/                         ← Root folder (use as Git repo)
├── model.tmdl                   ← Model-level settings (culture, annotations)
├── database.tmdl                ← Database/compatibility settings
├── relationships.tmdl           ← All relationships
├── roles.tmdl                   ← Row-level security roles
├── perspectives.tmdl            ← Perspectives (optional)
├── cultures/
│   └── en-US.tmdl               ← Translations (optional)
└── tables/
    ├── Sales.tmdl               ← One file per table
    ├── Customer.tmdl
    ├── Date.tmdl
    └── _Measures.tmdl           ← Common pattern: dedicated measures table
```

**Power BI Desktop sync path:**  
`File → Save As → Power BI Template (.pbit)` is NOT TMDL.  
Use **External Tools → Tabular Editor** or enable via:  
`File → Options → Preview Features → Store semantic model using TMDL format`  
Then: `File → Save As → TMDL Folder`

---

## TMDL Syntax Rules (Critical)

| Rule | Detail |
|------|--------|
| **Indentation** | Exactly **2 spaces** per level. Tabs will break parsing. |
| **Line endings** | **LF only** (Unix). CRLF causes errors in some tools. |
| **Encoding** | UTF-8 (no BOM preferred; TE3 adds BOM — both work) |
| **Quoting** | Names with spaces, special chars, or reserved words need single quotes: `'Order Date'` |
| **Case sensitivity** | Property names are case-sensitive: `dataType` not `DataType` |
| **lineageTag** | Required on most objects — always a GUID. Generate with `New-Guid` (PS) or `uuid.uuid4()` (Python) |
| **Multi-line DAX** | Indent continuation lines 4 spaces deeper than the measure/column declaration |
| **M queries** | Must be inside a `source` block, indented 4+ spaces |

---

## Quick Syntax Reference

### model.tmdl
```tmdl
model Model
  culture: en-US
  discourageImplicitMeasures
```

### database.tmdl
```tmdl
database Database
  compatibilityLevel: 1605
```

### Table — columns, measures, partitions
```tmdl
table Sales
  lineageTag: a1b2c3d4-e5f6-7890-abcd-ef1234567890

  column OrderID
    dataType: int64
    lineageTag: b2c3d4e5-f6a7-8901-bcde-f12345678901
    summarizeBy: none
    sourceColumn: OrderID

  column OrderDate
    dataType: dateTime
    lineageTag: c3d4e5f6-a7b8-9012-cdef-123456789012
    formatString: Short Date
    summarizeBy: none
    sourceColumn: OrderDate

  column SalesAmount
    dataType: decimal
    lineageTag: d4e5f6a7-b8c9-0123-defa-234567890123
    formatString: \$#,0.00
    summarizeBy: sum
    sourceColumn: SalesAmount

  measure Revenue =
      SUM(Sales[SalesAmount])
    lineageTag: e5f6a7b8-c9d0-1234-efab-345678901234
    formatString: \$#,0.00;(\$#,0.00);\$#,0.00
    displayFolder: Financial Metrics

  measure 'Revenue YTD' =
      TOTALYTD([Revenue], 'Date'[Date])
    lineageTag: f6a7b8c9-d0e1-2345-fabc-456789012345
    formatString: \$#,0.00;(\$#,0.00);\$#,0.00
    displayFolder: Financial Metrics

  partition Sales = m
    mode: import
    source =
      let
        Source = Sql.Database("server", "database"),
        Sales = Source{[Schema="dbo", Item="Sales"]}[Data]
      in
        Sales

  annotation PBI_ResultType = Table
```

### relationships.tmdl
```tmdl
relationship 'Sales_Customer'
  fromColumn: Sales.CustomerKey
  toColumn: Customer.CustomerKey

relationship 'Sales_Date'
  fromColumn: Sales.OrderDate
  toColumn: 'Date'[Date]
  state: inactive  // use USERELATIONSHIP() in DAX for inactive
```

### Relationship properties
```tmdl
relationship 'Fact_Dim'
  fromColumn: FactTable.DimKey
  toColumn: DimTable.DimKey
  crossFilteringBehavior: oneDirection   // or bothDirections
  // cardinality defaults to manyToOne — most common
  // for one-to-one: add: isKey: true on both sides
```

### roles.tmdl — Row Level Security
```tmdl
role 'Sales Region RLS'
  modelPermission: read

  tablePermission Sales =
      [SalesRegion] = USERPRINCIPALNAME()

role 'Manager View'
  modelPermission: read

  tablePermission Sales =
      [SalesRegion] IN
      CALCULATETABLE(
        VALUES(UserRegions[Region]),
        UserRegions[Email] = USERPRINCIPALNAME()
      )
```

### Calculated column
```tmdl
  column 'Profit Margin' =
      DIVIDE([Revenue] - [Cost], [Revenue], 0)
    dataType: double
    lineageTag: 12345678-90ab-cdef-1234-567890abcdef
    formatString: 0.0%
    summarizeBy: none
    displayFolder: Financial Metrics
    isDataTypeInferred: false
```

### Calculated table
```tmdl
table 'Date'
  lineageTag: 99887766-5544-3322-1100-ffeeddccbbaa

  column Date
    dataType: dateTime
    isKey: true
    lineageTag: aabbccdd-eeff-0011-2233-445566778899
    formatString: Short Date
    summarizeBy: none
    sourceColumn: Date

  partition 'Date' = calculated
    mode: import
    source =
      CALENDAR(
        DATE(2020, 1, 1),
        DATE(2030, 12, 31)
      )
```

---

## Beginner Guide 🟢

**Mental model:** Think of each `.tmdl` file as a "class definition" for your table. Columns are properties, measures are methods.

**Starting point — read before you write:**
```bash
# If you have an existing .pbix, export to TMDL first:
# Power BI Desktop → File → Save as → TMDL Folder
# Then read the generated files to understand the structure
```

**Most common beginner errors:**

```tmdl
// ❌ WRONG — tab indentation
table Sales
	column OrderID        // TAB character — will fail!

// ✅ CORRECT — 2 spaces
table Sales
  column OrderID

// ❌ WRONG — missing quotes on name with space
column Order Date        // Parse error!

// ✅ CORRECT
column 'Order Date'

// ❌ WRONG — DAX on same line as measure name
measure Revenue = SUM(Sales[SalesAmount])  // Valid but breaks multi-line DAX

// ✅ CORRECT for multi-line DAX (= must be at end of first line)
measure 'Complex Revenue' =
    CALCULATE(
      SUM(Sales[SalesAmount]),
      Sales[Status] = "Confirmed"
    )
```

**Beginner workflow:**
1. Enable TMDL preview in Power BI Desktop settings
2. Save existing model as TMDL Folder
3. Open folder in VS Code
4. Install the "TMDL" VS Code extension for syntax highlighting
5. Make small edits, validate in Tabular Editor 3
6. Reload in Power BI Desktop: `External Tools → Tabular Editor → File → Save`

---

## Intermediate Guide 🟡

### Display folders & descriptions
```tmdl
  measure 'Revenue MTD' =
      TOTALMTD([Revenue], 'Date'[Date])
    lineageTag: ...
    formatString: \$#,0.00
    displayFolder: Financial Metrics\Time Intelligence  // backslash = subfolder
    description: "Month-to-date revenue. Requires active Date relationship."
```

### Incremental refresh partition
```tmdl
  refreshPolicy = basic
    incrementalGranularity: month
    incrementalPeriods: 3
    rollingWindowGranularity: year
    rollingWindowPeriods: 2
    pollingExpression =
      let
        Source = DateTime.LocalNow()
      in
        Source
```

### Multiple partitions (DirectQuery + Import hybrid)
```tmdl
  partition 'Sales-Historical' = m
    mode: import
    source =
      let
        Source = Sql.Database("server", "db"),
        Data = Source{[Schema="dbo", Item="Sales"]}[Data],
        Filtered = Table.SelectRows(Data, each [Year] < 2024)
      in
        Filtered

  partition 'Sales-Current' = m
    mode: directQuery
    source =
      let
        Source = Sql.Database("server", "db"),
        Data = Source{[Schema="dbo", Item="Sales"]}[Data],
        Filtered = Table.SelectRows(Data, each [Year] >= 2024)
      in
        Filtered
```

### Annotations (Power BI internal metadata)
```tmdl
  annotation PBI_ResultType = Table
  annotation PBI_NavigationStepName = Navigation
  annotation LinkedQueryName = "Sales Query"
```

---

## Senior Guide 🔴

### CI/CD with GitHub Actions

```yaml
# .github/workflows/deploy.yml
name: Deploy Power BI Semantic Model

on:
  push:
    branches: [main]
    paths: ['model/**']
  pull_request:
    branches: [main]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Validate TMDL syntax
        run: |
          pip install pbi-tools  # if using pbi-tools Python
          # or use Tabular Editor CLI:
          dotnet tool install -g TabularEditor.CLI
          te validate ./model --check-aff

  deploy-dev:
    needs: validate
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    steps:
      - uses: actions/checkout@v4
      
      - name: Deploy to Dev Workspace
        env:
          PBI_CLIENT_ID: ${{ secrets.PBI_CLIENT_ID }}
          PBI_CLIENT_SECRET: ${{ secrets.PBI_CLIENT_SECRET }}
          PBI_TENANT_ID: ${{ secrets.PBI_TENANT_ID }}
        run: |
          te deploy ./model \
            --xmla "powerbi://api.powerbi.com/v1.0/myorg/Dev Workspace" \
            --client-id $PBI_CLIENT_ID \
            --client-secret $PBI_CLIENT_SECRET \
            --tenant-id $PBI_TENANT_ID \
            --overwrite
```

### PowerShell deployment via TOM SDK
```powershell
# deploy.ps1 — Deploy TMDL folder to Power BI Premium/Fabric workspace
param(
  [string]$WorkspaceXmla,
  [string]$ModelPath,
  [string]$ClientId,
  [string]$ClientSecret,
  [string]$TenantId
)

# Install NuGet package
Install-Package Microsoft.AnalysisServices.NetCore.retail.amd64 -Scope CurrentUser

Add-Type -Path "Microsoft.AnalysisServices.Tabular.dll"

$server = New-Object Microsoft.AnalysisServices.Tabular.Server
$connStr = "Provider=MSOLAP;Data Source=$WorkspaceXmla;" +
           "User ID=app:$ClientId@$TenantId;Password=$ClientSecret;"
$server.Connect($connStr)

# Load TMDL from folder
$tmdlFS = [Microsoft.AnalysisServices.Tabular.TmdlSerializer]
$db = $tmdlFS::DeserializeDatabase($ModelPath)

# Deploy
if ($server.Databases.ContainsName($db.Name)) {
  $existing = $server.Databases[$db.Name]
  $db.CopyTo($existing)
  $existing.Update([Microsoft.AnalysisServices.Tabular.UpdateOptions]::ExpandFull)
} else {
  $server.Databases.Add($db)
  $db.Update()
}

$server.Disconnect()
Write-Host "Deployed: $($db.Name)"
```

### Python — programmatic TMDL generation
```python
# generate_tmdl.py — generate table TMDL from a schema dict
import uuid
from pathlib import Path

def generate_table_tmdl(table_name: str, columns: list[dict], measures: list[dict] = None) -> str:
    lines = [f"table '{table_name}'"]
    lines.append(f"  lineageTag: {uuid.uuid4()}")
    lines.append("")

    for col in columns:
        lines.append(f"  column '{col['name']}'")
        lines.append(f"    dataType: {col['dataType']}")
        lines.append(f"    lineageTag: {uuid.uuid4()}")
        if col.get('formatString'):
            lines.append(f"    formatString: {col['formatString']}")
        lines.append(f"    summarizeBy: {col.get('summarizeBy', 'none')}")
        lines.append(f"    sourceColumn: {col['name']}")
        lines.append("")

    for m in (measures or []):
        lines.append(f"  measure '{m['name']}' =")
        for i, dax_line in enumerate(m['dax'].splitlines()):
            lines.append(f"      {dax_line}")
        lines.append(f"    lineageTag: {uuid.uuid4()}")
        if m.get('formatString'):
            lines.append(f"    formatString: {m['formatString']}")
        if m.get('displayFolder'):
            lines.append(f"    displayFolder: {m['displayFolder']}")
        lines.append("")

    return "\n".join(lines)

# Usage:
tmdl = generate_table_tmdl(
  "Sales",
  columns=[
    {"name": "OrderID", "dataType": "int64"},
    {"name": "SalesAmount", "dataType": "decimal", "formatString": "\\$#,0.00", "summarizeBy": "sum"}
  ],
  measures=[
    {"name": "Revenue", "dax": "SUM(Sales[SalesAmount])", "formatString": "\\$#,0.00", "displayFolder": "KPIs"}
  ]
)
Path("tables/Sales.tmdl").write_text(tmdl, encoding="utf-8")
```

### TMDL diff for PR reviews
```bash
# Compare two TMDL versions — show only semantic changes
diff -rq --exclude="*.tmdl" model-main/ model-feature/ 
# Or more readable with git:
git diff main...feature-branch -- model/
```

---

## Validation Checklist

Before deploying any TMDL:

- [ ] All indentation is 2 spaces (no tabs) — `grep -Pn "\t" tables/*.tmdl`
- [ ] All `lineageTag` values are unique GUIDs — `grep -h lineageTag **/*.tmdl | sort | uniq -d`
- [ ] Names with spaces are single-quoted
- [ ] DAX continuation lines indented 4 spaces deeper than measure
- [ ] M query `source` block properly indented
- [ ] `summarizeBy: none` on key/ID columns
- [ ] `isKey: true` on table primary key columns
- [ ] Relationships reference valid table.column paths
- [ ] RLS DAX filters reference existing columns
- [ ] `compatibilityLevel` in database.tmdl matches target workspace

---

## Common Errors & Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `Expected token: Identifier` | Tab indentation | Replace all tabs with 2 spaces |
| `Object reference not set` | Missing lineageTag | Add `lineageTag: <new-guid>` |
| `Invalid column reference` | Wrong table.column path in relationship | Check exact table/column names, add quotes if spaces |
| `Parsing failed at line N` | CRLF line endings | Convert to LF: `sed -i 's/\r//' *.tmdl` |
| `DAX parse error` | Multi-line DAX not indented | Each DAX continuation needs 4+ spaces |
| `Duplicate lineageTag` | Copy-paste lineageTags | Regenerate GUIDs for duplicates |
| `Unknown property: X` | Typo in property name | Check case-sensitive property names |

---

## Tools Reference

| Tool | Use case | Notes |
|------|----------|-------|
| **Power BI Desktop** | TMDL Sync (save/load) | Preview feature, enable in settings |
| **Tabular Editor 3** | Edit, validate, deploy | Best IDE for TMDL; native TE3 support |
| **pbi-tools CLI** | Extract/compile .pbix ↔ TMDL | Open source, great for CI/CD |
| **VS Code + TMDL ext** | Editing with syntax highlight | No intellisense but readable |
| **TOM SDK (.NET)** | Programmatic deployment | `Microsoft.AnalysisServices.Tabular` |
| **Tabular Editor CLI** | Pipeline validation & deploy | `te` command, great for GitHub Actions |
