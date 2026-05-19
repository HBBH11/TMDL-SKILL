import { useState, useRef, useEffect } from "react";

const MODES = [
  { id: "generate", label: "Generate", icon: "ti-bolt", desc: "Describe your model → get TMDL" },
  { id: "explain",  label: "Explain",  icon: "ti-book",  desc: "Paste TMDL → plain-English breakdown" },
  { id: "validate", label: "Validate & Fix", icon: "ti-shield-check", desc: "Paste TMDL → issues + fixed code" },
  { id: "cicd",     label: "CI/CD",    icon: "ti-rocket", desc: "Describe pipeline → deployment scripts" },
];

const LEVELS = [
  { id: "beginner",     label: "Beginner",     color: "#22c55e" },
  { id: "intermediate", label: "Intermediate", color: "#f59e0b" },
  { id: "senior",       label: "Senior",       color: "#ef4444" },
];

const PLACEHOLDERS = {
  generate: `Describe your semantic model...\n\nExamples:\n• Sales model with Revenue, YTD Revenue, and RLS by SalesRegion\n• Date table from 2018 to 2030 with Year, Month, Quarter columns\n• Customer table with calculated column for FullName + a segment measure`,
  explain:  `Paste your TMDL code here...\n\nExample:\n  measure Revenue =\n      SUM(Sales[SalesAmount])\n    formatString: \\$#,0.00\n    displayFolder: KPIs`,
  validate: `Paste TMDL to validate...\n\nExample (this has intentional errors):\ntable Sales\n\tcolumn OrderID\n\t\tdataType: int64\n\n\tmeasure Revenue = SUM(Sales[Amount])\n\t\tformatString: Currency`,
  cicd:     `Describe your deployment scenario...\n\nExamples:\n• GitHub Actions: validate on PR, deploy to Dev on merge to main\n• PowerShell script to deploy TMDL folder to Premium workspace using Service Principal\n• Git branching strategy for a team of 4 BI developers with 3 environments`,
};

const SYSTEM_PROMPTS = {
  generate: `You are an expert Power BI TMDL (Tabular Model Definition Language) developer. Generate valid, production-ready TMDL for the described model.

Output rules:
- Output separate fenced code blocks (language: tmdl) for each file, labeled with a comment showing the file path on the first line (e.g., // tables/Sales.tmdl)
- Always include model.tmdl and database.tmdl
- Use exactly 2-space indentation (TMDL is indentation-sensitive — tabs will break parsing)
- Use placeholder GUIDs like: lineageTag: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
- Include formatString for all numeric measures
- Add displayFolder when grouping makes sense
- Set summarizeBy: none on all ID/key columns
- For multi-line DAX, = must end the first line; continuation lines indented 4 more spaces
- Names with spaces must be single-quoted
- Add brief inline comments for non-obvious DAX logic
- Always include at least one partition block per table
- Adapt complexity to the requested developer level`,

  explain: `You are an expert TMDL educator. Explain the provided TMDL code clearly.

For each object found (table, column, measure, partition, relationship, role, etc.):
- State what it is and what it does in plain terms
- Explain key property choices (dataType, formatString, summarizeBy, displayFolder, etc.)
- Point out any patterns, best practices, or potential issues you notice

Adapt depth by level:
- Beginner: plain English, analogies, define every keyword
- Intermediate: focus on the "why", mention alternatives and trade-offs
- Senior: discuss performance implications, governance, edge cases, DAX engine behavior

Format with clear sections. Be concise but thorough.`,

  validate: `You are a strict TMDL linter and fixer. Analyze the provided TMDL and return:

1. ISSUES section — list every problem found:
   [ERROR]   ObjectName → description (will cause deployment failure)
   [WARNING] ObjectName → description (bad practice / will cause problems)
   [INFO]    ObjectName → suggestion (improvement opportunity)

2. EXPLANATION section — one sentence per issue explaining the root cause

3. FIXED TMDL section — the corrected code in a fenced tmdl block

Check for: tab indentation (must be 2 spaces), missing lineageTag, invalid dataType values, unquoted names with spaces, multi-line DAX indentation errors, missing required properties, relationship reference errors, RLS DAX issues, CRLF line endings (flag them), duplicate lineageTags, formatString syntax errors.

Always provide the fixed version even when there are many issues.`,

  cicd: `You are a DevOps expert specializing in Power BI CI/CD using TMDL. For the described scenario provide:

1. APPROACH — recommended architecture (2-3 sentences)
2. CODE — actual working scripts (PowerShell, Python, YAML — whatever fits the scenario)  
3. WORKFLOW — numbered step-by-step process
4. GOTCHAS — key things that trip people up

Cover as relevant: Git branching for TMDL, GitHub Actions / Azure DevOps YAML, XMLA endpoint deployment, Tabular Editor CLI (te command), pbi-tools CLI, Service Principal auth, environment promotion (Dev→Test→Prod), validation before deploy, rollback patterns, Power BI REST API.

Include real working code, not pseudocode. Label each code block with its filename.`,
};

const TIPS = {
  generate: ["Be specific about column names and data types", "Mention measure display folders for organization", "Specify if you need RLS roles", "Include relationship requirements between tables"],
  explain:  ["Paste complete table blocks for best results", "You can paste just one measure or column", "Works with relationships.tmdl content too"],
  validate: ["Paste the full file content", "Common errors: tabs instead of spaces, missing lineageTag", "Try pasting model.tmdl content too"],
  cicd:     ["Mention your source control platform (GitHub/ADO)", "Specify number of environments", "Include auth method (Service Principal / user)"],
};

export default function TmdlAssistant() {
  const [mode, setMode]       = useState("generate");
  const [level, setLevel]     = useState("intermediate");
  const [input, setInput]     = useState("");
  const [output, setOutput]   = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied]   = useState(false);
  const [error, setError]     = useState("");
  const [tipIdx, setTipIdx]   = useState(0);
  const outputRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setTipIdx(i => (i + 1) % TIPS[mode].length), 4000);
    return () => clearInterval(t);
  }, [mode]);

  const handleRun = async () => {
    if (!input.trim() || loading) return;
    setLoading(true);
    setError("");
    setOutput("");

    const userMsg =
      mode === "explain"
        ? `Developer level: ${level}\n\nTMDL to explain:\n\`\`\`tmdl\n${input}\n\`\`\``
        : mode === "validate"
        ? `Validate and fix this TMDL:\n\`\`\`tmdl\n${input}\n\`\`\``
        : mode === "generate"
        ? `Generate TMDL for the following (developer level: ${level}):\n\n${input}`
        : `Scenario: ${input}`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          system: SYSTEM_PROMPTS[mode],
          messages: [{ role: "user", content: userMsg }],
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      const text = (data.content || []).map(b => b.text || "").join("");
      setOutput(text);
      setTimeout(() => outputRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 50);
    } catch (e) {
      setError("Request failed. Please try again.");
    }
    setLoading(false);
  };

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const currentLevel = LEVELS.find(l => l.id === level);
  const showLevel = mode === "generate" || mode === "explain";
  const runLabel = { generate: "Generate TMDL", explain: "Explain", validate: "Validate & Fix", cicd: "Generate Scripts" }[mode];

  return (
    <div style={{ fontFamily: "var(--font-sans)", padding: "0 0 2rem" }}>
      <div style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginBottom: "4px" }}>
          <span style={{ fontSize: "18px", fontWeight: 500, color: "var(--color-text-primary)" }}>TMDL Assistant</span>
          <span style={{ fontSize: "12px", color: "var(--color-text-tertiary)", background: "var(--color-background-secondary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", padding: "2px 8px" }}>Power BI · Semantic Models</span>
        </div>
        <p style={{ fontSize: "14px", color: "var(--color-text-secondary)", margin: 0 }}>
          Generate, explain, validate TMDL code — and build CI/CD pipelines for Power BI.
        </p>
      </div>

      <div style={{ display: "flex", gap: "6px", marginBottom: "1.5rem", flexWrap: "wrap" }}>
        {MODES.map(m => (
          <button
            key={m.id}
            onClick={() => { setMode(m.id); setInput(""); setOutput(""); setError(""); }}
            style={{
              display: "flex", alignItems: "center", gap: "6px",
              padding: "7px 14px", borderRadius: "var(--border-radius-md)",
              border: mode === m.id ? "1.5px solid var(--color-border-info)" : "0.5px solid var(--color-border-tertiary)",
              background: mode === m.id ? "var(--color-background-info)" : "var(--color-background-primary)",
              color: mode === m.id ? "var(--color-text-info)" : "var(--color-text-secondary)",
              fontSize: "13px", fontWeight: mode === m.id ? 500 : 400, cursor: "pointer",
              transition: "all 0.12s",
            }}
          >
            <i className={`ti ${m.icon}`} style={{ fontSize: "14px" }} aria-hidden="true" />
            {m.label}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        <div style={{ background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-lg)", padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--color-text-tertiary)", letterSpacing: "0.08em", textTransform: "uppercase" }}>Input</span>
            {showLevel && (
              <div style={{ display: "flex", gap: "4px" }}>
                {LEVELS.map(l => (
                  <button key={l.id} onClick={() => setLevel(l.id)} style={{
                    padding: "3px 10px", borderRadius: "var(--border-radius-md)",
                    border: level === l.id ? `1.5px solid ${l.color}40` : "0.5px solid var(--color-border-tertiary)",
                    background: level === l.id ? `${l.color}15` : "transparent",
                    color: level === l.id ? l.color : "var(--color-text-tertiary)",
                    fontSize: "12px", fontWeight: level === l.id ? 500 : 400, cursor: "pointer",
                  }}>{l.label}</button>
                ))}
              </div>
            )}
          </div>

          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder={PLACEHOLDERS[mode]}
            onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleRun(); }}
            style={{
              width: "100%", boxSizing: "border-box",
              height: "240px", resize: "none",
              background: "var(--color-background-secondary)",
              border: "0.5px solid var(--color-border-tertiary)",
              borderRadius: "var(--border-radius-md)",
              color: "var(--color-text-primary)",
              fontFamily: "var(--font-mono)", fontSize: "12px",
              padding: "10px 12px", lineHeight: "1.6", outline: "none",
            }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 10px", background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)", border: "0.5px solid var(--color-border-tertiary)" }}>
            <i className="ti ti-bulb" style={{ fontSize: "13px", color: "var(--color-text-tertiary)", flexShrink: 0 }} aria-hidden="true" />
            <span style={{ fontSize: "12px", color: "var(--color-text-secondary)", lineHeight: 1.4 }}>{TIPS[mode][tipIdx % TIPS[mode].length]}</span>
          </div>

          {error && (
            <div style={{ display: "flex", gap: "6px", padding: "8px 10px", background: "var(--color-background-danger)", border: "0.5px solid var(--color-border-danger)", borderRadius: "var(--border-radius-md)" }}>
              <i className="ti ti-alert-circle" style={{ fontSize: "14px", color: "var(--color-text-danger)", flexShrink: 0 }} aria-hidden="true" />
              <span style={{ fontSize: "13px", color: "var(--color-text-danger)" }}>{error}</span>
            </div>
          )}

          <button
            onClick={handleRun}
            disabled={loading || !input.trim()}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: "6px",
              padding: "9px 16px", borderRadius: "var(--border-radius-md)",
              border: "0.5px solid var(--color-border-info)",
              background: loading || !input.trim() ? "var(--color-background-secondary)" : "var(--color-background-info)",
              color: loading || !input.trim() ? "var(--color-text-tertiary)" : "var(--color-text-info)",
              fontSize: "13px", fontWeight: 500, cursor: loading || !input.trim() ? "not-allowed" : "pointer",
              transition: "all 0.12s",
            }}
          >
            {loading
              ? <><i className="ti ti-loader-2" style={{ fontSize: "14px", animation: "spin 1s linear infinite" }} aria-hidden="true" /> Processing...</>
              : <><i className={`ti ${MODES.find(m2 => m2.id === mode)?.icon}`} style={{ fontSize: "14px" }} aria-hidden="true" /> {runLabel}</>
            }
            <span style={{ fontSize: "11px", color: "inherit", opacity: 0.6 }}>⌘↵</span>
          </button>
        </div>

        <div style={{ background: "var(--color-background-primary)", border: "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-lg)", padding: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--color-text-tertiary)", letterSpacing: "0.08em", textTransform: "uppercase" }}>Output</span>
            {output && (
              <button onClick={handleCopy} style={{
                display: "flex", alignItems: "center", gap: "4px",
                padding: "3px 10px", borderRadius: "var(--border-radius-md)",
                border: copied ? "0.5px solid var(--color-border-success)" : "0.5px solid var(--color-border-tertiary)",
                background: copied ? "var(--color-background-success)" : "transparent",
                color: copied ? "var(--color-text-success)" : "var(--color-text-secondary)",
                fontSize: "12px", cursor: "pointer",
              }}>
                <i className={`ti ${copied ? "ti-check" : "ti-copy"}`} style={{ fontSize: "13px" }} aria-hidden="true" />
                {copied ? "Copied!" : "Copy"}
              </button>
            )}
          </div>

          <div
            ref={outputRef}
            style={{
              flex: 1, height: "300px", overflowY: "auto",
              background: "var(--color-background-secondary)",
              border: "0.5px solid var(--color-border-tertiary)",
              borderRadius: "var(--border-radius-md)",
              fontFamily: "var(--font-mono)", fontSize: "12px",
              color: "var(--color-text-primary)", lineHeight: "1.65",
              padding: "10px 12px", whiteSpace: "pre-wrap", wordBreak: "break-word",
            }}
          >
            {loading ? (
              <span style={{ color: "var(--color-text-tertiary)", fontStyle: "italic" }}>
                <i className="ti ti-loader-2" style={{ fontSize: "13px", animation: "spin 1s linear infinite", marginRight: "6px" }} aria-hidden="true" />
                Generating...
              </span>
            ) : output ? (
              output
            ) : (
              <span style={{ color: "var(--color-text-tertiary)", fontStyle: "italic" }}>
                Output will appear here. Use the input panel on the left to get started.
              </span>
            )}
          </div>

          {output && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {mode === "generate" && (
                <button onClick={() => { setMode("validate"); setInput(output.replace(/```tmdl\n?/g, "").replace(/```\n?/g, "").replace(/\/\/ tables\/.*\n/g, "").trim()); setOutput(""); }}
                  style={{ display: "flex", alignItems: "center", gap: "5px", padding: "5px 12px", borderRadius: "var(--border-radius-md)", border: "0.5px solid var(--color-border-tertiary)", background: "transparent", color: "var(--color-text-secondary)", fontSize: "12px", cursor: "pointer" }}>
                  <i className="ti ti-shield-check" style={{ fontSize: "13px" }} aria-hidden="true" />Validate this output
                </button>
              )}
              {(mode === "validate" || mode === "explain") && (
                <button onClick={() => { setMode("cicd"); setInput("Generate a GitHub Actions pipeline to validate and deploy this model."); setOutput(""); }}
                  style={{ display: "flex", alignItems: "center", gap: "5px", padding: "5px 12px", borderRadius: "var(--border-radius-md)", border: "0.5px solid var(--color-border-tertiary)", background: "transparent", color: "var(--color-text-secondary)", fontSize: "12px", cursor: "pointer" }}>
                  <i className="ti ti-rocket" style={{ fontSize: "13px" }} aria-hidden="true" />Build CI/CD pipeline ↗
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginTop: "12px" }}>
        {MODES.map(m => (
          <div key={m.id} onClick={() => { setMode(m.id); setInput(""); setOutput(""); setError(""); }}
            style={{ padding: "10px 12px", background: "var(--color-background-secondary)", border: mode === m.id ? "0.5px solid var(--color-border-info)" : "0.5px solid var(--color-border-tertiary)", borderRadius: "var(--border-radius-md)", cursor: "pointer", transition: "all 0.12s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <i className={`ti ${m.icon}`} style={{ fontSize: "14px", color: mode === m.id ? "var(--color-text-info)" : "var(--color-text-secondary)" }} aria-hidden="true" />
              <span style={{ fontSize: "12px", fontWeight: 500, color: mode === m.id ? "var(--color-text-info)" : "var(--color-text-primary)" }}>{m.label}</span>
            </div>
            <p style={{ margin: 0, fontSize: "11px", color: "var(--color-text-tertiary)", lineHeight: 1.4 }}>{m.desc}</p>
          </div>
        ))}
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
