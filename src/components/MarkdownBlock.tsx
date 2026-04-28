import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

interface MarkdownBlockProps {
  content: string;
  className?: string;
}

function normalizeImportedMarkdown(content: string) {
  const normalized = content.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    return "";
  }

  const fixedStrongMarkers = normalized
    .replace(
      /\\\*\\\*\s*(输入|输出|解释|Input|Output|Explanation)\s*([：:])\s*\\\*\\\*/g,
      (_match, label: string, punctuation: string) => `**${label}${punctuation}**`,
    )
    .replace(
      /\*\*\s*(输入|输出|解释|Input|Output|Explanation)\s*([：:])\s*\*\*/g,
      (_match, label: string, punctuation: string) => `**${label}${punctuation}**`,
    );

  const trimmedStrongMarkers = fixedStrongMarkers.replace(
    /\*\*([\s\S]*?)\*\*/g,
    (_match, inner: string) => `**${inner.replace(/^\s+|\s+$/g, "")}**`,
  );

  return trimmedStrongMarkers
    .replace(
      /\*\*((?:示例|样例|Example)\s*\d+\s*[：:])\*\*/g,
      (_match, heading: string) => `**${heading}**`,
    )
    .replace(
      /(^|[^\n*])((?:示例|样例|Example)\s*\d+\s*[：:])/g,
      (_match, prefix: string, heading: string) => `${prefix}\n\n${heading}`,
    )
    .replace(
      /\s*(\*\*(?:输入|输出|解释|Input|Output|Explanation)[：:]\*\*)\s*/g,
      "\n\n$1 ",
    )
    .replace(/([\u4e00-\u9fff])\s+\*\*/g, "$1**")
    .replace(/\*\*\s+([\u4e00-\u9fff])/g, "**$1")
    .replace(/\*\*\s+([，。！？：；）】》])/g, "**$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function MarkdownBlock({
  content,
  className = "",
}: MarkdownBlockProps) {
  const normalized = normalizeImportedMarkdown(content);
  if (!normalized) {
    return null;
  }

  return (
    <div className={className ? `markdown-content ${className}` : "markdown-content"}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
