# Getting Started with TMDL in Power BI Desktop

## Prerequisites

- Power BI Desktop (June 2023 or later)
- VS Code with [TMDL extension](https://marketplace.visualstudio.com/items?itemName=analysis-services.tm-language)
- (Optional) [Tabular Editor 3](https://tabulareditor.com) for advanced editing and deployment

---

## Step 1 — Enable TMDL in Power BI Desktop

1. Open Power BI Desktop
2. Go to `File → Options and settings → Options`
3. Under **Preview features**, enable: **Store semantic model in TMDL format**
4. Restart Power BI Desktop

---

## Step 2 — Save Your Model as TMDL

For an existing `.pbix`:
1. Open your report in Power BI Desktop
2. `File → Save As`
3. Select **TMDL Folder** as the file type
4. Choose a location — Power BI creates the folder structure automatically

> **Tip:** Keep the TMDL folder separate from your `.pbix` file. Treat it as your source of truth.

---

## Step 3 — Open in VS Code

```bash
code ./your-model-folder
```

Install the **TMDL** extension by Microsoft for syntax highlighting.

Your folder will look like this:
```
your-model/
├── model.tmdl
├── database.tmdl
├── relationships.tmdl
├── roles.tmdl
└── tables/
    ├── Sales.tmdl
    ├── Customer.tmdl
    └── Date.tmdl
```

---

## Step 4 — Make Your First Edit

Open `tables/Sales.tmdl` and add a measure:

```tmdl
  measure 'Total Orders' =
      COUNTROWS(Sales)
    lineageTag: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    formatString: #,0
    displayFolder: Volume Metrics
```

**Critical:** 2-space indentation only. No tabs.

To generate a GUID for `lineageTag`:
```powershell
# PowerShell
[guid]::NewGuid().ToString()

# Python
import uuid; print(uuid.uuid4())
```

---

## Step 5 — Reload in Power BI Desktop

1. In Power BI Desktop: `File → Open`
2. Navigate to your TMDL folder
3. Select the folder (not a specific file) and open it

Your changes will load. If there are syntax errors, Power BI will show a parse error — fix the TMDL and reload.

---

## Step 6 — Version Control with Git

```bash
cd your-model-folder
git init
git add .
git commit -m "Initial TMDL commit"
git remote add origin https://github.com/yourname/your-model
git push -u origin main
```

Add a `.gitignore`:
```
*.pbix
*.pbit
.vs/
```

---

## Common Issues

**"Parse error at line N"**
→ Almost always a tab character instead of 2 spaces. Run:
```bash
grep -Pn "\t" tables/*.tmdl
```

**"Object reference not set"**
→ Missing `lineageTag`. Every table, column, and measure needs one.

**"Invalid property"**
→ Property name is case-sensitive. Check against the SKILL.md syntax reference.

**Measures not showing in Power BI after reload**
→ Check `displayFolder` path — backslash `\` is the subfolder separator, not forward slash.

---

## Next Steps

- Read `SKILL.md` for the full syntax reference
- Use the **TMDL Assistant** artifact in Claude.ai to generate and validate TMDL
- See the CI/CD section in `SKILL.md` for deployment automation
