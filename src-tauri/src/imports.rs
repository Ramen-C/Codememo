use std::collections::{HashMap, HashSet};
use std::time::Duration as StdDuration;

use crate::error::{AppError, AppResult};
use crate::models::{
    ImportCollection, ProblemBrief, ProblemDetail, ProblemSample, SourceCapabilities,
};
use html2md::parse_html;
use reqwest::blocking::Client;
use reqwest::redirect::Policy;
use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use urlencoding::decode;

const USER_AGENT: &str = "Codememo/0.1 (+https://github.com/open-spaced-repetition/awesome-fsrs)";

const LEETCODE_STUDY_PLANS: [(&str, &str, &str, i64); 3] = [
    (
        "top-interview-150",
        "面试经典 150 题",
        "官方面试高频题单，适合系统化准备。",
        150,
    ),
    (
        "leetcode-75",
        "LeetCode 75",
        "官方精选 75 题，适合打基础和复训。",
        75,
    ),
    (
        "top-100-liked",
        "热题 100",
        "社区高频热题，适合补齐经典套路。",
        100,
    ),
];

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ProblemSource {
    Luogu,
    Leetcode,
}

impl ProblemSource {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Luogu => "luogu",
            Self::Leetcode => "leetcode",
        }
    }

    pub fn parse(value: &str) -> AppResult<Self> {
        match value.trim().to_ascii_lowercase().as_str() {
            "luogu" => Ok(Self::Luogu),
            "leetcode" => Ok(Self::Leetcode),
            _ => Err(AppError::Validation("暂不支持这个导入来源。".into())),
        }
    }
}

pub fn capabilities_for(source: ProblemSource) -> SourceCapabilities {
    match source {
        ProblemSource::Luogu => SourceCapabilities {
            supports_collection_import: true,
            supports_problem_id_import: true,
            supports_slug_import: false,
        },
        ProblemSource::Leetcode => SourceCapabilities {
            supports_collection_import: true,
            supports_problem_id_import: false,
            supports_slug_import: true,
        },
    }
}

pub fn list_collections(source: ProblemSource) -> AppResult<Vec<ImportCollection>> {
    match source {
        ProblemSource::Luogu => LuoguAdapter::new().list_collections(),
        ProblemSource::Leetcode => LeetCodeAdapter::new().list_collections(),
    }
}

pub fn list_collection_problems(
    source: ProblemSource,
    collection_id: &str,
) -> AppResult<Vec<ProblemBrief>> {
    match source {
        ProblemSource::Luogu => LuoguAdapter::new().list_problems(collection_id),
        ProblemSource::Leetcode => LeetCodeAdapter::new().list_problems(collection_id),
    }
}

pub fn fetch_problem_detail(source: ProblemSource, key: &str) -> AppResult<ProblemDetail> {
    match source {
        ProblemSource::Luogu => LuoguAdapter::new().fetch_problem_detail(key),
        ProblemSource::Leetcode => LeetCodeAdapter::new().fetch_problem_detail(key),
    }
}

struct LuoguAdapter {
    client: Client,
}

impl LuoguAdapter {
    fn new() -> Self {
        let client = Client::builder()
            .timeout(StdDuration::from_secs(20))
            .cookie_store(true)
            .redirect(Policy::none())
            .user_agent(USER_AGENT)
            .build()
            .expect("failed to create luogu client");
        Self { client }
    }

    fn list_collections(&self) -> AppResult<Vec<ImportCollection>> {
        let html =
            self.fetch_html_with_cookie_challenge("https://www.luogu.com.cn/training/list")?;
        let injection = extract_fe_injection(&html)?;
        let trainings = injection["currentData"]["trainings"]["result"]
            .as_array()
            .ok_or_else(|| AppError::Validation("未能解析洛谷题单列表。".into()))?;
        let collections = trainings
            .iter()
            .map(|training| {
                Ok(ImportCollection {
                    source: ProblemSource::Luogu.as_str().into(),
                    external_id: json_string(training, "id")?,
                    title: training
                        .get("title")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_string(),
                    description: None,
                    url: training
                        .get("id")
                        .and_then(Value::as_i64)
                        .map(|id| format!("https://www.luogu.com.cn/training/{id}")),
                    problem_count: training.get("problemCount").and_then(Value::as_i64),
                })
            })
            .collect::<AppResult<Vec<_>>>()?;
        Ok(collections)
    }

    fn list_problems(&self, collection_id: &str) -> AppResult<Vec<ProblemBrief>> {
        let url = format!("https://www.luogu.com.cn/training/{collection_id}");
        let html = self.fetch_html_with_cookie_challenge(&url)?;
        let injection = extract_fe_injection(&html)?;
        let tag_map = self.fetch_tag_map().unwrap_or_default();
        let problems = injection["currentData"]["training"]["problems"]
            .as_array()
            .ok_or_else(|| AppError::Validation("未能解析洛谷题单题目。".into()))?;
        let rows = problems
            .iter()
            .filter_map(|entry| entry.get("problem"))
            .map(|problem| {
                let tags = problem
                    .get("tags")
                    .and_then(Value::as_array)
                    .map(|items| {
                        items
                            .iter()
                            .filter_map(Value::as_i64)
                            .filter_map(|id| tag_map.get(&id).cloned())
                            .collect::<Vec<_>>()
                    })
                    .unwrap_or_default();
                let pid = problem
                    .get("pid")
                    .and_then(Value::as_str)
                    .ok_or_else(|| AppError::Validation("题单题目缺少题号。".into()))?;
                Ok(ProblemBrief {
                    source: ProblemSource::Luogu.as_str().into(),
                    external_id: pid.to_string(),
                    display_id: Some(pid.to_string()),
                    title: problem
                        .get("title")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_string(),
                    slug: None,
                    url: Some(format!("https://www.luogu.com.cn/problem/{pid}")),
                    difficulty: problem
                        .get("difficulty")
                        .and_then(Value::as_i64)
                        .map(map_luogu_difficulty),
                    tags,
                })
            })
            .collect::<AppResult<Vec<_>>>()?;
        Ok(rows)
    }

    fn fetch_problem_detail(&self, key: &str) -> AppResult<ProblemDetail> {
        let pid = normalize_luogu_problem_key(key)?;
        let url = format!("https://www.luogu.com.cn/problem/{pid}");
        let html = self.fetch_html_with_cookie_challenge(&url)?;
        let context = extract_lentille_context(&html)?;
        let problem = &context["data"]["problem"];
        let content = &problem["content"];
        let tag_map = self.fetch_tag_map().unwrap_or_default();
        let tags = problem
            .get("tags")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(Value::as_i64)
                    .filter_map(|id| tag_map.get(&id).cloned())
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        let samples = problem
            .get("samples")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(Value::as_array)
                    .map(|sample| ProblemSample {
                        input: sample
                            .first()
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_string(),
                        output: sample
                            .get(1)
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_string(),
                        explanation: sample.get(2).and_then(Value::as_str).map(str::to_string),
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();

        let mut description_sections = Vec::new();
        for (heading, value) in [
            (
                "题目背景",
                content.get("background").and_then(Value::as_str),
            ),
            (
                "题目描述",
                content.get("description").and_then(Value::as_str),
            ),
            ("提示", content.get("hint").and_then(Value::as_str)),
        ] {
            if let Some(text) = value {
                let trimmed = text.trim();
                if !trimmed.is_empty() {
                    description_sections.push(format!("{heading}\n{trimmed}"));
                }
            }
        }

        Ok(ProblemDetail {
            source: ProblemSource::Luogu.as_str().into(),
            external_id: pid.clone(),
            display_id: Some(pid.clone()),
            title: problem
                .get("title")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string(),
            slug: None,
            url: Some(url),
            description: description_sections.join("\n\n"),
            input_spec: content
                .get("formatI")
                .and_then(Value::as_str)
                .map(str::to_string),
            output_spec: content
                .get("formatO")
                .and_then(Value::as_str)
                .map(str::to_string),
            samples,
            tags,
            difficulty: problem
                .get("difficulty")
                .and_then(Value::as_i64)
                .map(map_luogu_difficulty),
        })
    }

    fn fetch_tag_map(&self) -> AppResult<HashMap<i64, String>> {
        let response = self
            .client
            .get("https://www.luogu.com.cn/_lfe/tags")
            .send()?
            .error_for_status()?;
        let body = response.text()?;
        let data: Value = serde_json::from_str(&body)?;
        let tags = data["tags"]
            .as_array()
            .ok_or_else(|| AppError::Validation("未能解析洛谷标签数据。".into()))?;
        let mut map = HashMap::new();
        for tag in tags {
            if let (Some(id), Some(name)) = (
                tag.get("id").and_then(Value::as_i64),
                tag.get("name").and_then(Value::as_str),
            ) {
                map.insert(id, name.to_string());
            }
        }
        Ok(map)
    }

    fn fetch_html_with_cookie_challenge(&self, url: &str) -> AppResult<String> {
        let first = self.client.get(url).send()?;
        if !first.status().is_success() && !first.status().is_redirection() {
            return Err(AppError::Validation(format!(
                "请求洛谷页面失败：{}",
                first.status()
            )));
        }
        let response = self.client.get(url).send()?.error_for_status()?;
        response.text().map_err(Into::into)
    }
}

struct LeetCodeAdapter {
    client: Client,
}

impl LeetCodeAdapter {
    fn new() -> Self {
        let client = Client::builder()
            .timeout(StdDuration::from_secs(20))
            .user_agent(USER_AGENT)
            .build()
            .expect("failed to create leetcode client");
        Self { client }
    }

    fn list_collections(&self) -> AppResult<Vec<ImportCollection>> {
        Ok(LEETCODE_STUDY_PLANS
            .iter()
            .map(
                |(slug, title, description, problem_count)| ImportCollection {
                    source: ProblemSource::Leetcode.as_str().into(),
                    external_id: (*slug).to_string(),
                    title: (*title).to_string(),
                    description: Some((*description).to_string()),
                    url: Some(format!("https://leetcode.cn/studyplan/{slug}/")),
                    problem_count: Some(*problem_count),
                },
            )
            .collect())
    }

    fn list_problems(&self, collection_id: &str) -> AppResult<Vec<ProblemBrief>> {
        let slug = collection_id.trim().trim_matches('/');
        if slug.is_empty() {
            return Err(AppError::Validation("LeetCode 题单标识不能为空。".into()));
        }

        let url = format!("https://leetcode.cn/studyplan/{slug}/");
        let html = self.client.get(&url).send()?.error_for_status()?.text()?;
        let next_data = extract_next_data(&html)?;
        let detail = find_study_plan_detail(&next_data)
            .ok_or_else(|| AppError::Validation("未能解析 LeetCode 官方题单。".into()))?;
        let groups = detail
            .get("planSubGroups")
            .and_then(Value::as_array)
            .ok_or_else(|| AppError::Validation("LeetCode 题单格式异常。".into()))?;

        let mut seen = HashSet::new();
        let mut problems = Vec::new();

        for group in groups {
            let questions = group
                .get("questions")
                .and_then(Value::as_array)
                .ok_or_else(|| AppError::Validation("LeetCode 题单题目列表格式异常。".into()))?;
            for question in questions {
                let title_slug = question
                    .get("titleSlug")
                    .and_then(Value::as_str)
                    .ok_or_else(|| AppError::Validation("LeetCode 题目缺少 slug。".into()))?;
                if !seen.insert(title_slug.to_string()) {
                    continue;
                }
                let tags = question
                    .get("topicTags")
                    .and_then(Value::as_array)
                    .map(|items| {
                        items
                            .iter()
                            .filter_map(|item| {
                                item.get("nameTranslated")
                                    .and_then(Value::as_str)
                                    .or_else(|| item.get("translatedName").and_then(Value::as_str))
                                    .or_else(|| item.get("name").and_then(Value::as_str))
                                    .or_else(|| item.get("slug").and_then(Value::as_str))
                                    .map(str::to_string)
                            })
                            .collect::<Vec<_>>()
                    })
                    .unwrap_or_default();
                problems.push(ProblemBrief {
                    source: ProblemSource::Leetcode.as_str().into(),
                    external_id: title_slug.to_string(),
                    display_id: question
                        .get("questionFrontendId")
                        .and_then(Value::as_str)
                        .map(str::to_string),
                    title: question
                        .get("translatedTitle")
                        .and_then(Value::as_str)
                        .or_else(|| question.get("title").and_then(Value::as_str))
                        .unwrap_or_default()
                        .to_string(),
                    slug: Some(title_slug.to_string()),
                    url: Some(format!("https://leetcode.cn/problems/{title_slug}/")),
                    difficulty: question
                        .get("difficulty")
                        .and_then(Value::as_str)
                        .map(str::to_string),
                    tags,
                });
            }
        }

        Ok(problems)
    }

    fn fetch_problem_detail(&self, key: &str) -> AppResult<ProblemDetail> {
        let slug = normalize_leetcode_key(key)?;
        let body = serde_json::json!({
            "query": "query questionTitle($titleSlug: String!) { question(titleSlug: $titleSlug) { questionFrontendId translatedTitle titleSlug translatedContent difficulty topicTags { translatedName slug } } }",
            "variables": { "titleSlug": slug }
        });
        let response = self
            .client
            .post("https://leetcode.cn/graphql/")
            .json(&body)
            .send()?
            .error_for_status()?;
        let value: Value = response.json()?;
        let question = &value["data"]["question"];
        if question.is_null() {
            return Err(AppError::Validation("未找到对应的 LeetCode 题目。".into()));
        }
        let translated_content = question
            .get("translatedContent")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let description = parse_html(translated_content).trim().to_string();
        let tags = question
            .get("topicTags")
            .and_then(Value::as_array)
            .map(|items| {
                items
                    .iter()
                    .filter_map(|item| {
                        item.get("translatedName")
                            .and_then(Value::as_str)
                            .or_else(|| item.get("slug").and_then(Value::as_str))
                            .map(str::to_string)
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();

        Ok(ProblemDetail {
            source: ProblemSource::Leetcode.as_str().into(),
            external_id: slug.clone(),
            display_id: question
                .get("questionFrontendId")
                .and_then(Value::as_str)
                .map(str::to_string),
            title: question
                .get("translatedTitle")
                .and_then(Value::as_str)
                .or_else(|| question.get("titleSlug").and_then(Value::as_str))
                .unwrap_or_default()
                .to_string(),
            slug: Some(slug.clone()),
            url: Some(format!("https://leetcode.cn/problems/{slug}/")),
            description,
            input_spec: None,
            output_spec: None,
            samples: vec![],
            tags,
            difficulty: question
                .get("difficulty")
                .and_then(Value::as_str)
                .map(str::to_string),
        })
    }
}

fn extract_fe_injection(html: &str) -> AppResult<Value> {
    let needle = "window._feInjection = JSON.parse(decodeURIComponent(\"";
    let start = html
        .find(needle)
        .ok_or_else(|| AppError::Validation("页面里没有找到题单注入数据。".into()))?
        + needle.len();
    let rest = &html[start..];
    let end = rest
        .find("\"));")
        .ok_or_else(|| AppError::Validation("题单注入数据格式异常。".into()))?;
    let encoded = &rest[..end];
    let decoded =
        decode(encoded).map_err(|_| AppError::Validation("题单注入数据解码失败。".into()))?;
    serde_json::from_str(&decoded).map_err(Into::into)
}

fn extract_lentille_context(html: &str) -> AppResult<Value> {
    let document = Html::parse_document(html);
    let selector = Selector::parse("script#lentille-context")
        .map_err(|_| AppError::Validation("解析题目详情页面失败。".into()))?;
    let script = document
        .select(&selector)
        .next()
        .ok_or_else(|| AppError::Validation("页面里没有找到题目详情数据。".into()))?;
    let text = script.text().collect::<String>();
    serde_json::from_str(&text).map_err(Into::into)
}

fn extract_next_data(html: &str) -> AppResult<Value> {
    let document = Html::parse_document(html);
    let selector = Selector::parse(r#"script#__NEXT_DATA__"#)
        .map_err(|_| AppError::Validation("解析题单页面失败。".into()))?;
    let script = document
        .select(&selector)
        .next()
        .ok_or_else(|| AppError::Validation("页面里没有找到题单数据。".into()))?;
    let text = script.text().collect::<String>();
    serde_json::from_str(&text).map_err(Into::into)
}

fn find_study_plan_detail(value: &Value) -> Option<&Value> {
    if let Some(detail) = value.get("studyPlanV2Detail") {
        return Some(detail);
    }
    match value {
        Value::Object(map) => map.values().find_map(find_study_plan_detail),
        Value::Array(items) => items.iter().find_map(find_study_plan_detail),
        _ => None,
    }
}

fn json_string(value: &Value, key: &str) -> AppResult<String> {
    if let Some(text) = value.get(key).and_then(Value::as_str) {
        return Ok(text.to_string());
    }
    if let Some(number) = value.get(key).and_then(Value::as_i64) {
        return Ok(number.to_string());
    }
    Err(AppError::Validation(format!("字段 {key} 缺失。")))
}

fn normalize_luogu_problem_key(key: &str) -> AppResult<String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("请输入洛谷题号，例如 P1000。".into()));
    }
    let value = if let Some(index) = trimmed.find("/problem/") {
        trimmed[index + "/problem/".len()..]
            .trim_matches('/')
            .to_string()
    } else {
        trimmed.to_string()
    };
    Ok(value.to_ascii_uppercase())
}

fn normalize_leetcode_key(key: &str) -> AppResult<String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "请输入 LeetCode 题目链接或 slug。".into(),
        ));
    }
    let value = if let Some(index) = trimmed.find("/problems/") {
        trimmed[index + "/problems/".len()..]
            .split('/')
            .next()
            .unwrap_or_default()
            .to_string()
    } else {
        trimmed.trim_matches('/').to_string()
    };
    if value.is_empty() {
        return Err(AppError::Validation("未能解析 LeetCode 题目 slug。".into()));
    }
    Ok(value)
}

fn map_luogu_difficulty(level: i64) -> String {
    match level {
        1 => "入门".into(),
        2 => "普及-".into(),
        3 => "普及/提高-".into(),
        4 => "普及+/提高".into(),
        5 => "提高+/省选-".into(),
        6 => "省选/NOI-".into(),
        7 => "NOI/NOI+/CTSC".into(),
        _ => format!("难度 {level}"),
    }
}
