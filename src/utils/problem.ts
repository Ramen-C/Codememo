import type { ProblemDetail } from "../types";

export function buildProblemReferenceMarkdown(detail: ProblemDetail) {
  const sections = [detail.description.trim()];

  if (detail.inputSpec?.trim()) {
    sections.push(`## 输入格式\n${detail.inputSpec.trim()}`);
  }

  if (detail.outputSpec?.trim()) {
    sections.push(`## 输出格式\n${detail.outputSpec.trim()}`);
  }

  if (detail.samples.length > 0) {
    const sampleText = detail.samples
      .map((sample, index) => {
        const parts = [
          `### 样例 ${index + 1}`,
          `**输入：**\n\n\`\`\`\n${sample.input || "无"}\n\`\`\``,
          `**输出：**\n\n\`\`\`\n${sample.output || "无"}\n\`\`\``,
        ];
        if (sample.explanation?.trim()) {
          parts.push(sample.explanation.trim());
        }
        return parts.join("\n\n");
      })
      .join("\n\n");
    sections.push(sampleText);
  }

  return sections.filter(Boolean).join("\n\n").trim();
}

export function buildCustomProblemDetail(
  problemId: string,
  title: string,
  description: string,
  language: string,
): ProblemDetail | null {
  if (!description.trim()) {
    return null;
  }

  return {
    source: "custom",
    externalId: problemId.trim() || "自定义",
    displayId: problemId.trim() || "自定义",
    title: title.trim() || "自定义题目",
    slug: null,
    url: null,
    description,
    inputSpec: null,
    outputSpec: null,
    samples: [],
    tags: language.trim() ? [language.trim()] : [],
    difficulty: null,
  };
}

export function formatProblemSource(source: string | null) {
  switch (source) {
    case "luogu":
      return "洛谷";
    case "leetcode":
      return "LeetCode";
    case "custom":
      return "自定义";
    default:
      return "未标注来源";
  }
}
