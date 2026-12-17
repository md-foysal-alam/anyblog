import { useState } from "react";
import {
  Bold,
  Code2,
  Heading1,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Table2,
} from "lucide-react";

import "./MarkdownToolbar.css";

const CODE_LANGUAGES = [
  ["", "Plain text"],
  ["javascript", "JavaScript"],
  ["typescript", "TypeScript"],
  ["jsx", "JSX"],
  ["tsx", "TSX"],
  ["html", "HTML"],
  ["css", "CSS"],
  ["json", "JSON"],
  ["python", "Python"],
  ["bash", "Bash"],
  ["sql", "SQL"],
  ["java", "Java"],
  ["c", "C"],
  ["cpp", "C++"],
  ["csharp", "C#"],
  ["go", "Go"],
  ["rust", "Rust"],
  ["php", "PHP"],
  ["yaml", "YAML"],
  ["markdown", "Markdown"],
];

export default function MarkdownToolbar({
  content,
  editorViewRef,
  onChange,
  disabled = false,
  ready = true,
}) {
  const [codeLanguage, setCodeLanguage] = useState("");

  const getSelection = () => {
    const selection = editorViewRef.current?.state.selection.main;
    return selection
      ? { start: selection.from, end: selection.to }
      : { start: content.length, end: content.length };
  };

  const applyEdit = (
    selectionStart,
    selectionEnd,
    insertion,
    selectedStart,
    selectedEnd
  ) => {
    const view = editorViewRef.current;
    if (!view) {
      onChange(
        content.slice(0, selectionStart) +
          insertion +
          content.slice(selectionEnd)
      );
      return;
    }

    view.dispatch({
      changes: {
        from: selectionStart,
        to: selectionEnd,
        insert: insertion,
      },
      selection: {
        anchor: selectedStart,
        head: selectedEnd,
      },
    });
    view.focus();
  };

  const insertSyntax = (prefix, suffix = "", placeholder = "text") => {
    const { start, end } = getSelection();
    const before = content.slice(0, start);
    const selected = content.slice(start, end) || placeholder;
    const insertion = `${prefix}${selected}${suffix}`;
    const selectionStart = before.length + prefix.length;

    applyEdit(
      start,
      end,
      insertion,
      selectionStart,
      selectionStart + selected.length
    );
  };

  const insertBlock = (prefixForLine, placeholder) => {
    const { start, end } = getSelection();
    const before = content.slice(0, start);
    const lines = (content.slice(start, end) || placeholder).split("\n");
    const insertion = lines
      .map((line, index) => `${prefixForLine(index)}${line}`)
      .join("\n");

    applyEdit(
      start,
      end,
      insertion,
      before.length,
      before.length + insertion.length
    );
  };

  const insertCodeBlock = () => {
    const { start, end } = getSelection();
    const before = content.slice(0, start);
    const after = content.slice(end);
    const selected = content.slice(start, end) || "code";
    const prefix = before && !before.endsWith("\n") ? "\n" : "";
    const suffix = after && !after.startsWith("\n") ? "\n" : "";
    const fence = `\`\`\`${codeLanguage}\n${selected}\n\`\`\``;
    const insertion = `${prefix}${fence}${suffix}`;
    const selectedStart =
      before.length + prefix.length + 3 + codeLanguage.length + 1;

    applyEdit(
      start,
      end,
      insertion,
      selectedStart,
      selectedStart + selected.length
    );
  };

  const insertTable = () => {
    const { start, end } = getSelection();
    const before = content.slice(0, start);
    const after = content.slice(end);
    const table =
      "| Column 1 | Column 2 |\n| --- | --- |\n| Cell 1 | Cell 2 |";
    const prefix = before && !before.endsWith("\n") ? "\n" : "";
    const suffix = after && !after.startsWith("\n") ? "\n" : "";
    const insertion = `${prefix}${table}${suffix}`;
    const cursorPosition = before.length + prefix.length + table.length;

    applyEdit(
      start,
      end,
      insertion,
      cursorPosition,
      cursorPosition
    );
  };

  const buttonDisabled = disabled || !ready;

  return (
    <div className="markdown-editor-toolbar">
      <div
        className="markdown-editor-tools"
        role="toolbar"
        aria-label="Markdown formatting"
      >
        <button
          type="button"
          title="Bold"
          aria-label="Bold"
          onClick={() => insertSyntax("**", "**", "bold text")}
          disabled={buttonDisabled}
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          title="Italic"
          aria-label="Italic"
          onClick={() => insertSyntax("*", "*", "italic text")}
          disabled={buttonDisabled}
        >
          <Italic size={16} />
        </button>
        <button
          type="button"
          title="Link"
          aria-label="Insert link"
          onClick={() => insertSyntax("[", "](url)", "link text")}
          disabled={buttonDisabled}
        >
          <Link2 size={16} />
        </button>
        <button
          type="button"
          title="Heading"
          aria-label="Insert heading"
          onClick={() => insertBlock(() => "## ", "Heading")}
          disabled={buttonDisabled}
        >
          <Heading1 size={16} />
        </button>
        <button
          type="button"
          title="Quote"
          aria-label="Insert quote"
          onClick={() => insertBlock(() => "> ", "Quote")}
          disabled={buttonDisabled}
        >
          <Quote size={16} />
        </button>
        <button
          type="button"
          title="Code block"
          aria-label="Insert code block"
          onClick={insertCodeBlock}
          disabled={buttonDisabled}
        >
          <Code2 size={16} />
        </button>
        <select
          className="markdown-editor-code-language"
          value={codeLanguage}
          onChange={(event) => setCodeLanguage(event.target.value)}
          disabled={buttonDisabled}
          aria-label="Code block language"
          title="Code block language"
        >
          {CODE_LANGUAGES.map(([value, label]) => (
            <option key={value || "plain"} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="Bulleted list"
          aria-label="Insert bulleted list"
          onClick={() => insertBlock(() => "- ", "List item")}
          disabled={buttonDisabled}
        >
          <List size={16} />
        </button>
        <button
          type="button"
          title="Numbered list"
          aria-label="Insert numbered list"
          onClick={() => insertBlock((index) => `${index + 1}. `, "List item")}
          disabled={buttonDisabled}
        >
          <ListOrdered size={16} />
        </button>
        <button
          type="button"
          title="Insert table"
          aria-label="Insert table"
          onClick={insertTable}
          disabled={buttonDisabled}
        >
          <Table2 size={16} />
        </button>
      </div>
      <span className="markdown-editor-label">Markdown</span>
    </div>
  );
}
