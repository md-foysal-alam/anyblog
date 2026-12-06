import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const createSearchHighlightPlugin = (searchQuery) => () => (tree) => {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return;

  const visit = (parent) => {
    if (!Array.isArray(parent.children)) return;

    parent.children = parent.children.flatMap((child) => {
      if (child.type !== "text" || typeof child.value !== "string") {
        visit(child);
        return [child];
      }

      const text = child.value;
      const normalizedText = text.toLowerCase();
      const highlighted = [];
      let offset = 0;

      while (offset < text.length) {
        const matchIndex = normalizedText.indexOf(query, offset);
        if (matchIndex === -1) {
          highlighted.push({ type: "text", value: text.slice(offset) });
          break;
        }

        if (matchIndex > offset) {
          highlighted.push({
            type: "text",
            value: text.slice(offset, matchIndex),
          });
        }
        highlighted.push({
          type: "element",
          tagName: "mark",
          properties: { className: ["markdown-search-match"] },
          children: [
            { type: "text", value: text.slice(matchIndex, matchIndex + query.length) },
          ],
        });
        offset = matchIndex + query.length;
      }

      return highlighted;
    });
  };

  visit(tree);
};

export default function MarkdownRenderer({
  content,
  className = "",
  searchQuery = "",
  onClick,
}) {
  const normalizedSearchQuery = String(searchQuery ?? "").trim();

  return (
    <div
      className={`markdown-content ${className}`.trim()}
      onClick={onClick}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={
          normalizedSearchQuery
            ? [createSearchHighlightPlugin(normalizedSearchQuery)]
            : []
        }
        components={{
          mark: ({ children }) => (
            <mark className="markdown-search-match">{children}</mark>
          ),
        }}
      >
        {String(content ?? "")}
      </ReactMarkdown>
    </div>
  );
}
