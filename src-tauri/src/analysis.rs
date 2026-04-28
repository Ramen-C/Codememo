use std::collections::{HashMap, HashSet};

use tree_sitter::{Node, Parser};

use crate::error::{AppError, AppResult};
use crate::models::{ClozeGap, GeneratedClozeDraftBatch, GeneratedClozeUnitDraft};

#[derive(Clone, Copy, Debug)]
pub struct AnalysisConfig {
    pub max_gaps: usize,
    pub max_drafts: usize,
    pub min_window_lines: usize,
    pub max_window_lines: usize,
}

impl Default for AnalysisConfig {
    fn default() -> Self {
        Self {
            max_gaps: 3,
            max_drafts: 1,
            min_window_lines: 8,
            max_window_lines: 20,
        }
    }
}

#[derive(Clone, Copy)]
enum LanguageKind {
    Cpp,
    Python,
}

#[derive(Clone)]
struct CandidateGap {
    start_byte: usize,
    end_byte: usize,
    start_row: usize,
    start_column: usize,
    end_column: usize,
    answer: String,
    label: String,
    role: CandidateRole,
    score: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
enum CandidateRole {
    Expression,
    Condition,
    Boundary,
    Return,
    Transition,
    Recursion,
    Call,
    ResultUpdate,
    Update,
    Access,
    Memoization,
    Container,
}

#[derive(Clone)]
struct FocusGroup {
    focus_label: String,
    candidates: Vec<CandidateGap>,
}

#[cfg_attr(not(test), allow(dead_code))]
pub fn generate_cloze_draft(
    material_id: i64,
    material_title: &str,
    language: &str,
    raw_content: &str,
    config: AnalysisConfig,
) -> AppResult<GeneratedClozeUnitDraft> {
    let batch = generate_cloze_drafts(material_id, material_title, language, raw_content, config)?;
    batch
        .drafts
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Validation("当前材料中没有生成可用卡片内容。".into()))
}

pub fn generate_cloze_drafts(
    material_id: i64,
    material_title: &str,
    language: &str,
    raw_content: &str,
    config: AnalysisConfig,
) -> AppResult<GeneratedClozeDraftBatch> {
    if raw_content.trim().is_empty() {
        return Err(AppError::Validation("材料内容为空，无法自动挖空。".into()));
    }

    let language_kind = detect_language(language)?;
    let mut parser = Parser::new();
    match language_kind {
        LanguageKind::Cpp => parser
            .set_language(&tree_sitter_cpp::LANGUAGE.into())
            .map_err(|_| AppError::Validation("无法初始化 C++ 语法分析器。".into()))?,
        LanguageKind::Python => parser
            .set_language(&tree_sitter_python::LANGUAGE.into())
            .map_err(|_| AppError::Validation("无法初始化 Python 语法分析器。".into()))?,
    }

    let tree = parser
        .parse(raw_content, None)
        .ok_or_else(|| AppError::Validation("材料解析失败，无法生成卡片内容。".into()))?;
    let source = raw_content.as_bytes();
    let mut candidates = Vec::new();
    collect_candidates(tree.root_node(), source, &mut candidates);
    let focus_groups = build_focus_groups(
        candidates,
        config.max_drafts.clamp(1, 1),
        config.max_gaps.clamp(1, 3),
    );
    if focus_groups.is_empty() {
        return Err(AppError::Validation(
            "当前材料中没有找到适合自动挖空的关键结构，请先换一段更聚焦的代码片段。".into(),
        ));
    }

    let drafts = build_drafts_from_focus_groups(
        material_id,
        material_title,
        language,
        raw_content,
        config,
        focus_groups,
    )?;

    Ok(GeneratedClozeDraftBatch {
        material_id,
        material_title: material_title.to_string(),
        drafts,
    })
}

fn build_drafts_from_focus_groups(
    material_id: i64,
    material_title: &str,
    language: &str,
    raw_content: &str,
    config: AnalysisConfig,
    focus_groups: Vec<FocusGroup>,
) -> AppResult<Vec<GeneratedClozeUnitDraft>> {
    let mut label_counts = HashMap::new();
    let total_lines = raw_content.lines().count().max(1);
    let normalized_language = normalize_language(language);
    let show_full_material = focus_groups.len() == 1;

    focus_groups
        .into_iter()
        .enumerate()
        .map(|(index, group)| {
            let label_count = label_counts
                .entry(group.focus_label.clone())
                .and_modify(|count| *count += 1usize)
                .or_insert(1usize);
            let indexed_focus_label = if *label_count == 1 {
                group.focus_label.clone()
            } else {
                format!("{} {}", group.focus_label, label_count)
            };

            build_draft_from_group(
                material_id,
                material_title,
                &normalized_language,
                raw_content,
                total_lines,
                config.max_gaps.clamp(1, 3),
                config.min_window_lines.max(1),
                config.max_window_lines.max(config.min_window_lines.max(1)),
                show_full_material,
                index,
                &indexed_focus_label,
                &group.candidates,
            )
        })
        .collect()
}

fn build_draft_from_group(
    material_id: i64,
    material_title: &str,
    normalized_language: &str,
    raw_content: &str,
    total_lines: usize,
    max_gaps: usize,
    min_window_lines: usize,
    max_window_lines: usize,
    show_full_material: bool,
    draft_index: usize,
    focus_label: &str,
    selected: &[CandidateGap],
) -> AppResult<GeneratedClozeUnitDraft> {
    let (source_start_line, source_end_line) = if show_full_material {
        (1, total_lines)
    } else {
        compute_window(selected, total_lines, min_window_lines, max_window_lines)
    };
    let (code_snippet, gaps) =
        build_cloze_snippet(raw_content, selected, source_start_line, source_end_line)?;

    let answer = gaps
        .iter()
        .map(|gap| format!("[{}] {}", gap.index, gap.answer))
        .collect::<Vec<_>>()
        .join("\n");
    let labels = gaps
        .iter()
        .map(|gap| gap.label.clone())
        .collect::<Vec<_>>()
        .join("、");
    let mut tags = vec![
        "代码补全".to_string(),
        normalized_language.to_string(),
        "自动挖空".to_string(),
        focus_label.to_string(),
    ];
    tags.dedup();

    Ok(GeneratedClozeUnitDraft {
        draft_id: format!("draft-{}-{}", material_id, draft_index + 1),
        material_id,
        material_title: material_title.to_string(),
        focus_label: focus_label.to_string(),
        title: format!("{material_title} · {focus_label}"),
        prompt: format!(
            "请补全下面代码中围绕“{focus_label}”的 1 到 {} 处关键空位，恢复关键结构，不要求完整手敲整段程序。",
            max_gaps
        ),
        answer,
        explanation: format!(
            "这些空位由语法分析自动提取，当前卡片围绕“{focus_label}”组织，你可以继续调整后再保存。"
        ),
        code_snippet,
        language: normalized_language.to_string(),
        hint: format!("这张卡片重点在于：{focus_label}；当前空位主要对应：{labels}"),
        tags,
        gaps,
        source_start_line: source_start_line as i64,
        source_end_line: source_end_line as i64,
    })
}

fn detect_language(language: &str) -> AppResult<LanguageKind> {
    let normalized = language.trim().to_ascii_lowercase();
    if normalized.contains("python") || normalized == "py" {
        return Ok(LanguageKind::Python);
    }
    if normalized.contains("c++") || normalized == "cpp" || normalized == "cc" {
        return Ok(LanguageKind::Cpp);
    }
    Err(AppError::Validation(
        "当前自动挖空仅支持 C++ 和 Python。".into(),
    ))
}

fn normalize_language(language: &str) -> String {
    let normalized = language.trim().to_ascii_lowercase();
    if normalized.contains("python") || normalized == "py" {
        "Python".into()
    } else if normalized.contains("c++") || normalized == "cpp" || normalized == "cc" {
        "C++".into()
    } else {
        language.trim().to_string()
    }
}

fn collect_candidates(node: Node<'_>, source: &[u8], output: &mut Vec<CandidateGap>) {
    if let Some(candidate) = candidate_from_node(node, source) {
        output.push(candidate);
    }

    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_candidates(child, source, output);
    }
}

fn candidate_from_node(node: Node<'_>, source: &[u8]) -> Option<CandidateGap> {
    if !node.is_named() {
        return None;
    }

    let kind = node.kind();
    let (base_score, base_label, base_role) = match kind {
        "comparison_operator" => (88, "关键条件", CandidateRole::Condition),
        "return_statement" | "return" => (84, "关键返回", CandidateRole::Return),
        "assignment_expression" | "assignment" | "augmented_assignment" => {
            (82, "关键赋值", CandidateRole::Transition)
        }
        "binary_expression" | "binary_operator" => (72, "关键表达式", CandidateRole::Expression),
        "call_expression" | "call" => (74, "关键调用", CandidateRole::Call),
        "update_expression" | "unary_operator" => (68, "关键更新", CandidateRole::Update),
        "subscript_expression" | "subscript" | "field_expression" | "attribute" => {
            (64, "关键访问", CandidateRole::Access)
        }
        _ => return None,
    };

    let start = node.start_position();
    let end = node.end_position();
    if start.row != end.row {
        return None;
    }
    if end.column <= start.column {
        return None;
    }

    let text = node.utf8_text(source).ok()?.trim().to_string();
    if text.len() < 3 || text.len() > 72 || looks_like_noise(&text) || is_io_or_logging(&text) {
        return None;
    }

    let (score, label, role) =
        contextualize_candidate(node, source, &text, base_score, base_label, base_role);

    Some(CandidateGap {
        start_byte: node.start_byte(),
        end_byte: node.end_byte(),
        start_row: start.row,
        start_column: start.column,
        end_column: end.column,
        answer: text,
        label: label.to_string(),
        role,
        score,
    })
}

fn looks_like_noise(text: &str) -> bool {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return true;
    }
    if trimmed.starts_with('#')
        || trimmed.starts_with("class ")
        || trimmed.starts_with("struct ")
        || trimmed.starts_with("using ")
    {
        return true;
    }
    if trimmed
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
    {
        return true;
    }
    false
}

fn contextualize_candidate(
    node: Node<'_>,
    source: &[u8],
    text: &str,
    base_score: i32,
    base_label: &str,
    base_role: CandidateRole,
) -> (i32, String, CandidateRole) {
    let mut score = base_score;
    let mut label = base_label.to_string();
    let mut role = base_role;
    let is_direct_condition = is_condition_like_node(node) || looks_like_condition(text);
    let is_direct_return = is_return_like_node(node);

    if looks_like_dp_transition(text) {
        score += 26;
        label = "状态转移".into();
        role = CandidateRole::Transition;
    }

    if is_direct_condition {
        score += 26;
        if looks_like_boundary_condition(text) {
            label = "边界判断".into();
            role = CandidateRole::Boundary;
        } else {
            label = "条件判断".into();
            role = CandidateRole::Condition;
        }
    } else if is_condition_context(node) {
        score += 8;
    }

    if looks_like_memoization_hit(text) {
        score += 28;
        label = "记忆命中".into();
        role = CandidateRole::Memoization;
    }

    if is_direct_return && is_condition_context(node) {
        score += 26;
        label = "边界返回".into();
        role = CandidateRole::Boundary;
    } else if is_direct_return {
        score += 20;
        if label == base_label {
            label = "关键返回".into();
            role = CandidateRole::Return;
        }
    }

    if looks_like_state_transition(text) {
        score += 18;
        if label == base_label {
            label = "状态转移".into();
            role = CandidateRole::Transition;
        }
    }

    if looks_like_result_update(text) {
        score += 22;
        label = "结果更新".into();
        role = CandidateRole::ResultUpdate;
    }

    if looks_like_binary_search_mid(text) {
        score += 24;
        label = "二分定位".into();
        role = CandidateRole::Boundary;
    }

    if looks_like_boundary_update(text) {
        score += 20;
        label = "边界推进".into();
        role = CandidateRole::Boundary;
    }

    if looks_like_container_operation(text) {
        score += 16;
        if !matches!(role, CandidateRole::Boundary | CandidateRole::Transition) {
            label = "容器操作".into();
            role = CandidateRole::Container;
        }
    }

    if is_recursive_call(node, source, text) {
        score += 30;
        label = "递归调用".into();
        role = CandidateRole::Recursion;
    }

    if is_loop_context(node) {
        score += 8;
        if matches!(role, CandidateRole::Update) {
            label = "循环推进".into();
        }
    }

    (score, label, role)
}

fn is_io_or_logging(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    let patterns = [
        "print(",
        "printf(",
        "println(",
        "cout <<",
        "std::cout",
        "cin >>",
        "std::cin",
        "scanf(",
        "input(",
        "console.log",
        "debug",
    ];
    patterns.iter().any(|pattern| normalized.contains(pattern))
}

fn looks_like_condition(text: &str) -> bool {
    let normalized = text.trim();
    [
        "==", "!=", "<=", ">=", " < ", " > ", " is ", " in ", "&&", "||",
    ]
    .iter()
    .any(|marker| normalized.contains(marker))
}

fn looks_like_state_transition(text: &str) -> bool {
    let normalized = text.trim();
    contains_assignment_like(normalized)
        && (normalized.contains('(')
            || normalized.contains('[')
            || normalized.contains('+')
            || normalized.contains('-')
            || normalized.contains('*')
            || normalized.contains('/'))
}

fn looks_like_dp_transition(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    has_cache_marker(&normalized)
        && (contains_assignment_like(&normalized)
            || normalized.contains("+=")
            || normalized.contains("-="))
}

fn looks_like_result_update(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    if !(contains_assignment_like(&normalized)
        || normalized.contains("+=")
        || normalized.contains("-="))
    {
        return false;
    }

    let result_names = [
        "ans", "answer", "res", "result", "best", "total", "count", "sum", "score",
    ];
    result_names.iter().any(|name| {
        normalized.starts_with(&format!("{name} ="))
            || normalized.starts_with(&format!("{name}="))
            || normalized.starts_with(&format!("{name} +="))
            || normalized.starts_with(&format!("{name} -="))
    })
}

fn looks_like_boundary_update(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    let has_update = contains_assignment_like(&normalized)
        || normalized.contains("+=")
        || normalized.contains("-=")
        || normalized.contains("++")
        || normalized.contains("--");
    let boundary_names = [
        "left", "right", "low", "high", "lo", "hi", "mid", "start", "end",
    ];
    has_update && boundary_names.iter().any(|name| normalized.contains(name))
}

fn looks_like_boundary_condition(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    looks_like_condition(text)
        && [
            "left", "right", "low", "high", "lo", "hi", "mid", "start", "end",
        ]
        .iter()
        .any(|name| normalized.contains(name))
}

fn looks_like_binary_search_mid(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    normalized.contains("mid")
        && contains_assignment_like(&normalized)
        && (normalized.contains("/ 2")
            || normalized.contains("/2")
            || normalized.contains(">> 1")
            || normalized.contains(">>1"))
}

fn looks_like_memoization_hit(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    has_memo_marker(&normalized)
        && (normalized.contains("!=")
            || normalized.contains("==")
            || normalized.starts_with("return ")
            || normalized.contains(" return "))
}

fn looks_like_container_operation(text: &str) -> bool {
    let normalized = text.trim().to_ascii_lowercase();
    let patterns = [
        ".push(",
        ".push_back(",
        ".push_front(",
        ".pop(",
        ".pop_back(",
        ".pop_front(",
        ".append(",
        ".popleft(",
        ".offer(",
        ".poll(",
        ".enqueue(",
        ".dequeue(",
    ];
    patterns.iter().any(|pattern| normalized.contains(pattern))
}

fn has_cache_marker(normalized: &str) -> bool {
    ["dp[", "memo[", "cache[", "visited["]
        .iter()
        .any(|marker| normalized.contains(marker))
}

fn has_memo_marker(normalized: &str) -> bool {
    ["memo[", "cache["]
        .iter()
        .any(|marker| normalized.contains(marker))
}

fn contains_assignment_like(text: &str) -> bool {
    let bytes = text.as_bytes();
    for (index, byte) in bytes.iter().enumerate() {
        if *byte != b'=' {
            continue;
        }
        let previous = index.checked_sub(1).and_then(|idx| bytes.get(idx)).copied();
        let next = bytes.get(index + 1).copied();
        let part_of_comparison =
            matches!(previous, Some(b'!') | Some(b'<') | Some(b'>') | Some(b'='))
                || matches!(next, Some(b'='));
        if !part_of_comparison {
            return true;
        }
    }
    false
}

fn is_condition_like_node(node: Node<'_>) -> bool {
    matches!(
        node.kind(),
        "comparison_operator" | "binary_expression" | "binary_operator"
    )
}

fn is_return_like_node(node: Node<'_>) -> bool {
    matches!(node.kind(), "return_statement" | "return") || is_return_context(node)
}

fn is_condition_context(node: Node<'_>) -> bool {
    ancestor_kinds(node).into_iter().any(|kind| {
        matches!(
            kind,
            "if_statement" | "if" | "while_statement" | "while" | "conditional_expression"
        )
    })
}

fn is_return_context(node: Node<'_>) -> bool {
    ancestor_kinds(node)
        .into_iter()
        .any(|kind| matches!(kind, "return_statement" | "return"))
}

fn is_loop_context(node: Node<'_>) -> bool {
    ancestor_kinds(node).into_iter().any(|kind| {
        matches!(
            kind,
            "for_statement" | "for_in_statement" | "while_statement" | "while"
        )
    })
}

fn is_recursive_call(node: Node<'_>, source: &[u8], text: &str) -> bool {
    if !matches!(node.kind(), "call_expression" | "call") {
        return false;
    }

    let Some(function_name) = enclosing_function_name(node, source) else {
        return false;
    };

    let normalized = text.trim_start();
    normalized.starts_with(&format!("{function_name}("))
        || normalized.contains(&format!(" {function_name}("))
}

fn enclosing_function_name(node: Node<'_>, source: &[u8]) -> Option<String> {
    let mut current = node.parent();
    while let Some(parent) = current {
        if matches!(
            parent.kind(),
            "function_definition" | "function_definition_item"
        ) {
            let text = parent.utf8_text(source).ok()?;
            return extract_function_name(text);
        }
        current = parent.parent();
    }
    None
}

fn extract_function_name(signature: &str) -> Option<String> {
    let trimmed = signature.trim();

    if let Some(after_def) = trimmed.strip_prefix("def ") {
        return after_def
            .split('(')
            .next()
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .map(ToOwned::to_owned);
    }

    let before_paren = trimmed.split('(').next()?.trim();
    let candidate = before_paren
        .split(|ch: char| !ch.is_ascii_alphanumeric() && ch != '_')
        .filter(|piece| !piece.is_empty())
        .next_back()?;

    Some(candidate.to_string())
}

fn ancestor_kinds(node: Node<'_>) -> Vec<&'static str> {
    let mut kinds = Vec::new();
    let mut current = node.parent();
    while let Some(parent) = current {
        kinds.push(parent.kind());
        current = parent.parent();
    }
    kinds
}

fn select_candidates(mut candidates: Vec<CandidateGap>, max_gaps: usize) -> Vec<CandidateGap> {
    candidates.sort_by(|left, right| {
        right
            .score
            .cmp(&left.score)
            .then(left.start_row.cmp(&right.start_row))
            .then((left.end_byte - left.start_byte).cmp(&(right.end_byte - right.start_byte)))
    });

    let mut selected = Vec::new();
    let mut used_roles = HashSet::new();
    let mut line_counts = HashMap::new();

    for require_unique_role in [true, false] {
        for candidate in &candidates {
            if selected.len() >= max_gaps {
                break;
            }
            if require_unique_role && candidate.score < 80 {
                continue;
            }
            if require_unique_role && used_roles.contains(&candidate.role) {
                continue;
            }
            if line_counts.get(&candidate.start_row).copied().unwrap_or(0) >= 2 {
                continue;
            }
            let overlaps = selected.iter().any(|existing: &CandidateGap| {
                candidate.start_byte < existing.end_byte && candidate.end_byte > existing.start_byte
            });
            if overlaps {
                continue;
            }
            used_roles.insert(candidate.role);
            *line_counts.entry(candidate.start_row).or_insert(0usize) += 1;
            selected.push(candidate.clone());
        }
    }

    selected.sort_by(|left, right| left.start_byte.cmp(&right.start_byte));
    selected
}

fn build_focus_groups(
    candidates: Vec<CandidateGap>,
    max_drafts: usize,
    max_gaps: usize,
) -> Vec<FocusGroup> {
    let mut sorted = candidates;
    sorted.sort_by(|left, right| {
        right
            .score
            .cmp(&left.score)
            .then(left.start_row.cmp(&right.start_row))
            .then((left.end_byte - left.start_byte).cmp(&(right.end_byte - right.start_byte)))
    });

    if max_drafts <= 1 {
        let selected = select_candidates(sorted.clone(), max_gaps);
        let Some(seed) = selected.iter().max_by_key(|candidate| candidate.score) else {
            return Vec::new();
        };
        return vec![FocusGroup {
            focus_label: determine_focus_label(seed, &selected),
            candidates: selected,
        }];
    }

    let preferred_roles = [
        CandidateRole::Transition,
        CandidateRole::Boundary,
        CandidateRole::Recursion,
        CandidateRole::ResultUpdate,
        CandidateRole::Return,
        CandidateRole::Condition,
        CandidateRole::Memoization,
        CandidateRole::Call,
        CandidateRole::Container,
        CandidateRole::Update,
        CandidateRole::Access,
        CandidateRole::Expression,
    ];

    let mut seeds = Vec::new();
    for role in preferred_roles {
        if seeds.len() >= max_drafts {
            break;
        }
        if let Some(candidate) = sorted.iter().find(|candidate| {
            candidate.role == role && !is_too_close_to_existing_seed(candidate, &seeds)
        }) {
            seeds.push(candidate.clone());
        }
    }

    for candidate in &sorted {
        if seeds.len() >= max_drafts {
            break;
        }
        if is_too_close_to_existing_seed(candidate, &seeds) {
            continue;
        }
        seeds.push(candidate.clone());
    }

    let mut used_ranges = Vec::new();
    let mut groups = Vec::new();
    for seed in seeds {
        let local_candidates = sorted
            .iter()
            .filter(|candidate| !overlaps_any_range(candidate, &used_ranges))
            .filter(|candidate| {
                let line_distance = candidate.start_row.abs_diff(seed.start_row);
                let same_role = candidate.role == seed.role;
                let complementary = are_roles_compatible(candidate.role, seed.role);
                line_distance <= if same_role { 6 } else { 4 }
                    && (same_role || complementary || candidate.score >= seed.score - 12)
            })
            .cloned()
            .collect::<Vec<_>>();
        let selected = select_candidates(local_candidates, max_gaps);
        if selected.is_empty() {
            continue;
        }
        used_ranges.extend(
            selected
                .iter()
                .map(|candidate| (candidate.start_byte, candidate.end_byte)),
        );
        let focus_label = determine_focus_label(&seed, &selected);
        groups.push(FocusGroup {
            focus_label,
            candidates: selected,
        });
    }

    groups
}

fn determine_focus_label(seed: &CandidateGap, selected: &[CandidateGap]) -> String {
    if selected
        .iter()
        .any(|candidate| matches!(candidate.role, CandidateRole::Transition))
    {
        return "状态转移".into();
    }
    if selected
        .iter()
        .any(|candidate| matches!(candidate.role, CandidateRole::Boundary))
    {
        return "边界判断".into();
    }
    if selected
        .iter()
        .any(|candidate| matches!(candidate.role, CandidateRole::Recursion))
    {
        return "递归调用".into();
    }
    if selected
        .iter()
        .any(|candidate| matches!(candidate.role, CandidateRole::ResultUpdate))
    {
        return "结果更新".into();
    }
    seed.label.clone()
}

fn are_roles_compatible(left: CandidateRole, right: CandidateRole) -> bool {
    if left == right {
        return true;
    }

    matches!(
        (left, right),
        (CandidateRole::Boundary, CandidateRole::Condition)
            | (CandidateRole::Condition, CandidateRole::Boundary)
            | (CandidateRole::Boundary, CandidateRole::Return)
            | (CandidateRole::Return, CandidateRole::Boundary)
            | (CandidateRole::Transition, CandidateRole::ResultUpdate)
            | (CandidateRole::ResultUpdate, CandidateRole::Transition)
            | (CandidateRole::Transition, CandidateRole::Call)
            | (CandidateRole::Call, CandidateRole::Transition)
            | (CandidateRole::Memoization, CandidateRole::Return)
            | (CandidateRole::Return, CandidateRole::Memoization)
            | (CandidateRole::Access, CandidateRole::Condition)
            | (CandidateRole::Condition, CandidateRole::Access)
            | (CandidateRole::Update, CandidateRole::Boundary)
            | (CandidateRole::Boundary, CandidateRole::Update)
    )
}

fn overlaps_any_range(candidate: &CandidateGap, ranges: &[(usize, usize)]) -> bool {
    ranges
        .iter()
        .any(|(start, end)| candidate.start_byte < *end && candidate.end_byte > *start)
}

fn is_too_close_to_existing_seed(candidate: &CandidateGap, seeds: &[CandidateGap]) -> bool {
    seeds.iter().any(|seed| {
        overlaps_any_range(candidate, &[(seed.start_byte, seed.end_byte)])
            || candidate.start_row.abs_diff(seed.start_row) <= 2
    })
}

fn compute_window(
    selected: &[CandidateGap],
    total_lines: usize,
    min_window_lines: usize,
    max_window_lines: usize,
) -> (usize, usize) {
    let min_row = selected
        .iter()
        .map(|item| item.start_row)
        .min()
        .unwrap_or(0);
    let max_row = selected
        .iter()
        .map(|item| item.start_row)
        .max()
        .unwrap_or(0);

    let mut start = min_row.saturating_sub(2);
    let mut end = (max_row + 2).min(total_lines.saturating_sub(1));

    while end.saturating_sub(start) + 1 < min_window_lines && (start > 0 || end + 1 < total_lines) {
        if start > 0 {
            start -= 1;
        }
        if end + 1 < total_lines && end.saturating_sub(start) + 1 < min_window_lines {
            end += 1;
        }
    }

    while end.saturating_sub(start) + 1 > max_window_lines {
        if end > max_row + 1 {
            end -= 1;
        } else if start < min_row.saturating_sub(1) {
            start += 1;
        } else {
            break;
        }
    }

    (start + 1, end + 1)
}

fn build_cloze_snippet(
    raw_content: &str,
    selected: &[CandidateGap],
    source_start_line: usize,
    source_end_line: usize,
) -> AppResult<(String, Vec<ClozeGap>)> {
    let line_offsets = compute_line_offsets(raw_content);
    let start_byte = line_offsets[source_start_line - 1];
    let end_byte = if source_end_line < line_offsets.len() {
        line_offsets[source_end_line]
    } else {
        raw_content.len()
    };

    let mut snippet = raw_content[start_byte..end_byte].to_string();
    let mut gaps = selected
        .iter()
        .enumerate()
        .map(|(index, item)| ClozeGap {
            index: index as i64 + 1,
            placeholder: format!("__GAP_{}__", index + 1),
            answer: item.answer.clone(),
            line: item.start_row as i64 + 1,
            start_column: item.start_column as i64,
            end_column: item.end_column as i64,
            label: item.label.clone(),
        })
        .collect::<Vec<_>>();

    for (item, gap) in selected.iter().zip(gaps.iter()).rev() {
        let relative_start = item.start_byte.saturating_sub(start_byte);
        let relative_end = item.end_byte.saturating_sub(start_byte);
        if relative_start >= relative_end || relative_end > snippet.len() {
            return Err(AppError::Validation("自动挖空时定位代码片段失败。".into()));
        }
        snippet.replace_range(relative_start..relative_end, &gap.placeholder);
    }

    Ok((snippet, std::mem::take(&mut gaps)))
}

fn compute_line_offsets(content: &str) -> Vec<usize> {
    let mut offsets = vec![0];
    for (index, byte) in content.bytes().enumerate() {
        if byte == b'\n' {
            offsets.push(index + 1);
        }
    }
    offsets
}

#[cfg(test)]
mod tests {
    use super::{generate_cloze_draft, generate_cloze_drafts, AnalysisConfig};

    #[test]
    fn generates_cpp_cloze_draft_with_key_gaps() {
        let source = r#"int find(int x) {
  if (parent[x] == x) {
    return x;
  }
  return parent[x] = find(parent[x]);
}"#;

        let draft = generate_cloze_draft(1, "并查集", "C++", source, AnalysisConfig::default())
            .expect("draft");
        assert!(!draft.code_snippet.is_empty());
        assert!((1..=3).contains(&draft.gaps.len()));
        assert!(draft.code_snippet.contains("__GAP_"));
    }

    #[test]
    fn generates_python_cloze_draft_with_key_gaps() {
        let source = r#"def append_item(item, bucket=None):
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket"#;

        let draft =
            generate_cloze_draft(2, "默认参数", "Python", source, AnalysisConfig::default())
                .expect("draft");
        assert!(!draft.code_snippet.is_empty());
        assert!((1..=3).contains(&draft.gaps.len()));
        assert!(draft.code_snippet.contains("__GAP_"));
    }

    #[test]
    fn avoids_io_noise_when_algorithmic_structure_exists() {
        let source = r#"def solve(nums, target):
    for index, value in enumerate(nums):
        if value == target:
            return index
    print("not found")
    return -1"#;

        let draft =
            generate_cloze_draft(3, "查找目标", "Python", source, AnalysisConfig::default())
                .expect("draft");
        assert!(draft.gaps.iter().all(|gap| !gap.answer.contains("print(")));
        assert!(draft
            .gaps
            .iter()
            .any(|gap| gap.label == "条件判断" || gap.label == "关键返回"));
    }

    #[test]
    fn prioritizes_recursive_or_transition_like_structure() {
        let source = r#"int fib(int n) {
  if (n <= 1) {
    return n;
  }
  return fib(n - 1) + fib(n - 2);
}"#;

        let draft =
            generate_cloze_draft(4, "递归斐波那契", "C++", source, AnalysisConfig::default())
                .expect("draft");

        assert!(draft
            .gaps
            .iter()
            .any(|gap| gap.label == "递归调用" || gap.label == "条件判断"));
    }

    #[test]
    fn prioritizes_dynamic_programming_transition_over_nested_calls() {
        let source = r#"int lis_step(vector<int>& dp, const vector<int>& nums, int i, int j) {
  if (nums[j] < nums[i]) {
    dp[i] = max(dp[i], dp[j] + 1);
  }
  return dp[i];
}"#;

        let draft = generate_cloze_draft(
            5,
            "最长上升子序列",
            "C++",
            source,
            AnalysisConfig::default(),
        )
        .expect("draft");

        assert!(draft
            .gaps
            .iter()
            .any(|gap| gap.label == "状态转移" && gap.answer.contains("dp[i] =")));
    }

    #[test]
    fn recognizes_boundary_logic_in_binary_search_style_code() {
        let source = r#"int lower_bound_like(vector<int>& nums, int target) {
  int left = 0, right = nums.size();
  while (left < right) {
    int mid = left + (right - left) / 2;
    if (nums[mid] < target) left = mid + 1;
    else right = mid;
  }
  return left;
}"#;

        let draft = generate_cloze_draft(6, "二分查找", "C++", source, AnalysisConfig::default())
            .expect("draft");

        assert!(draft.gaps.iter().any(|gap| {
            matches!(gap.label.as_str(), "边界判断" | "边界推进" | "二分定位")
        }));
    }

    #[test]
    fn keeps_complex_material_as_single_main_draft() {
        let source = r#"int lower_bound_like(vector<int>& nums, int target) {
  int left = 0, right = nums.size();
  while (left < right) {
    int mid = left + (right - left) / 2;
    if (nums[mid] < target) left = mid + 1;
    else right = mid;
  }
  return left;
}"#;

        let batch = generate_cloze_drafts(8, "二分查找", "C++", source, AnalysisConfig::default())
            .expect("draft batch");

        assert_eq!(batch.drafts.len(), 1);
        assert_eq!(batch.drafts[0].source_start_line, 1);
        assert_eq!(batch.drafts[0].source_end_line, 9);
        assert_eq!(batch.drafts[0].code_snippet.lines().count(), 9);
        assert!(batch.drafts[0].code_snippet.contains("int left = 0"));
        assert!(batch.drafts[0]
            .code_snippet
            .contains("while (left < right)"));
    }

    #[test]
    fn keeps_simple_material_as_single_candidate_draft() {
        let source = r#"int sum_pair(int a, int b) {
  int total = a + b;
  return total;
}"#;

        let batch = generate_cloze_drafts(9, "求和函数", "C++", source, AnalysisConfig::default())
            .expect("draft batch");

        assert_eq!(batch.drafts.len(), 1);
    }

    #[test]
    fn keeps_generated_batch_single_even_for_complex_material() {
        let source = r#"int solve(vector<int>& nums, int target) {
  int left = 0;
  int right = nums.size();
  while (left < right) {
    int mid = left + (right - left) / 2;
    if (nums[mid] < target) left = mid + 1;
    else right = mid;
  }
  int answer = left;
  if (answer < nums.size() && nums[answer] == target) {
    return answer;
  }
  return -1;
}"#;

        let batch = generate_cloze_drafts(10, "二分查找", "C++", source, AnalysisConfig::default())
            .expect("draft batch");

        assert_eq!(batch.drafts.len(), 1);
    }

    #[test]
    fn allows_multiple_same_line_key_candidates_when_they_do_not_overlap() {
        let source = r#"int move_left(vector<int>& nums, int mid, int target, int left) {
  if (nums[mid] < target) left = mid + 1;
  return left;
}"#;

        let draft = generate_cloze_draft(
            7,
            "单行边界推进",
            "C++",
            source,
            AnalysisConfig {
                max_gaps: 3,
                max_drafts: 1,
                min_window_lines: 3,
                max_window_lines: 6,
            },
        )
        .expect("draft");

        let same_line_gap_count = draft.gaps.iter().filter(|gap| gap.line == 2).count();
        assert!(same_line_gap_count >= 2);
        assert!(draft.gaps.iter().any(|gap| gap.label == "边界推进"));
        assert!(draft
            .gaps
            .iter()
            .filter(|gap| gap.line == 2)
            .any(|gap| gap.answer.contains("nums[mid]") || gap.answer.contains("target")));
    }
}
