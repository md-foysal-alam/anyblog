import { markdown } from "@codemirror/lang-markdown";
import {
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";

import "./MarkdownSourceEditor.css";

const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: "var(--primary)", fontWeight: "700" },
  { tag: tags.link, color: "var(--primary)", textDecoration: "underline" },
  { tag: tags.url, color: "var(--primary-hover)", textDecoration: "underline" },
  { tag: tags.strong, color: "var(--ink)", fontWeight: "700" },
  { tag: tags.emphasis, color: "var(--ink)", fontStyle: "italic" },
  { tag: tags.monospace, color: "var(--primary-hover)" },
  { tag: tags.quote, color: "var(--muted)", fontStyle: "italic" },
  { tag: tags.list, color: "var(--primary)" },
]);

const extensions = [
  markdown(),
  syntaxHighlighting(markdownHighlightStyle),
  EditorView.lineWrapping,
];

export default function MarkdownSourceEditor({
  content,
  onChange,
  onCreateEditor,
  placeholder,
  disabled,
}) {
  return (
    <CodeMirror
      className="editor-markdown-codemirror"
      value={content}
      height="352px"
      theme="none"
      extensions={extensions}
      onChange={onChange}
      onCreateEditor={onCreateEditor}
      placeholder={placeholder}
      editable={!disabled}
    />
  );
}
