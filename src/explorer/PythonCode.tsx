import { useMemo } from "react";

// Display tokens as React text nodes: source code is never evaluated or inserted as HTML.
export default function PythonCode({ code, label }: { code: string; label: string }) {
  const tokens = useMemo(() => {
    const pattern = /(?:[rubf]{0,2})(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|#[^\n]*|\b(?:def|class|return|if|elif|else|for|while|in|not|is|and|or|from|import|as|try|except|finally|raise|with|yield|lambda|pass|continue|break|None|True|False)\b|\b\d+(?:\.\d+)?\b/g;
    let end = 0;
    const parts = [];
    for (const match of code.matchAll(pattern)) {
      const index = match.index!;
      parts.push(code.slice(end, index));
      const value = match[0];
      const kind = value.startsWith("#") ? "comment" : /["']/.test(value) ? "string" : /^\d/.test(value) ? "number" : "keyword";
      parts.push(<span key={index} className={`python-${kind}`}>{value}</span>);
      end = index + value.length;
    }
    parts.push(code.slice(end));
    return parts;
  }, [code]);
  return <div className="explorer-code-scroll" tabIndex={0} role="region" aria-label={label}>
    <pre className="explorer-code-lines" aria-hidden="true">{code.split("\n").map((_, i) => i + 1).join("\n")}</pre>
    <pre className="explorer-code-source"><code>{tokens}</code></pre>
  </div>;
}
