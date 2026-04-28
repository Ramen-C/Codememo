export function normalizeLanguageLabel(language: string | null | undefined) {
  const normalized = language?.trim().toLowerCase() ?? "";

  if (!normalized) {
    return null;
  }

  if (["python", "py"].includes(normalized)) {
    return "Python";
  }

  if (["c++", "cpp", "cc", "cxx", "c"].includes(normalized)) {
    return "C++";
  }

  return language!.trim();
}

export function detectCodeLanguage(code: string) {
  const text = code.trim();
  if (!text) {
    return null;
  }

  const cppPatterns = [
    /#include\s*[<"]/,
    /\bstd::/,
    /\bvector\s*</,
    /\bint\s+main\s*\(/,
    /\bcout\s*<</,
    /\bcin\s*>>/,
    /\bnullptr\b/,
  ];
  const pythonPatterns = [
    /^\s*def\s+\w+\s*\(/m,
    /^\s*class\s+\w+[\(:]/m,
    /^\s*import\s+\w+/m,
    /^\s*from\s+\w+\s+import\s+/m,
    /\bprint\s*\(/,
    /\bself\b/,
    /\bNone\b/,
    /:\s*(#.*)?$/m,
  ];

  const cppScore = cppPatterns.reduce(
    (score, pattern) => score + (pattern.test(text) ? 1 : 0),
    0,
  );
  const pythonScore = pythonPatterns.reduce(
    (score, pattern) => score + (pattern.test(text) ? 1 : 0),
    0,
  );

  if (cppScore === 0 && pythonScore === 0) {
    return null;
  }

  return pythonScore > cppScore ? "Python" : "C++";
}

export function resolveCodeLanguage(code: string, fallback?: string | null) {
  return detectCodeLanguage(code) ?? normalizeLanguageLabel(fallback) ?? "C++";
}
