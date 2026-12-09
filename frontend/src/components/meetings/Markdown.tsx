// Shows markdown as a calm, readable page. GitHub style markdown (task lists, tables) comes from
// remark-gfm. Raw HTML in the text is never rendered, so a summary can't inject anything.
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Icon } from "./icons";

type Props = {
  children: string;
  // Called with where the ticked list item starts in the markdown. Leave out to make ticks read only.
  onToggleTask?: (offset: number) => void;
};

export function Markdown({ children, onToggleTask }: Props) {
  const components: Components = {
    // Task list checkboxes are drawn by the li below, so the plain input is dropped
    input: () => null,
    li({ node, children: content, className, ...rest }) {
      const box = node?.children.find((c) => c.type === "element" && c.tagName === "input");
      if (!className?.includes("task-list-item") || !box || box.type !== "element") {
        return <li className={className} {...rest}>{content}</li>;
      }
      const checked = Boolean(box.properties.checked);
      const offset = node?.position?.start.offset;
      return (
        <li className={`${className} ${checked ? "done" : ""}`} {...rest}>
          <button
            type="button"
            className="nt-check"
            role="checkbox"
            aria-checked={checked}
            aria-label={checked ? "Mark as not done" : "Mark as done"}
            disabled={!onToggleTask || offset === undefined}
            onClick={() => offset !== undefined && onToggleTask?.(offset)}
          >
            {checked && <Icon name="check" size={12} strokeWidth={2.4} />}
          </button>
          <div className="nt-task-text">{content}</div>
        </li>
      );
    },
    a({ node: _node, ...rest }) {
      return <a {...rest} target="_blank" rel="noopener noreferrer" />;
    },
    table({ node: _node, ...rest }) {
      return (
        <div className="nt-table-wrap">
          <table {...rest} />
        </div>
      );
    },
  };

  return (
    <div className="nt-prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
