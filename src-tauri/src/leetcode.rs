use std::{
    fs,
    path::PathBuf,
    sync::Mutex,
    time::Duration as StdDuration,
};

use chrono::Utc;
use reqwest::{
    Client,
    header::{ACCEPT, COOKIE, USER_AGENT},
    StatusCode, Url,
};
use serde::Deserialize;
use serde_json::Value;
use tauri::{
    AppHandle, Manager, Runtime, WebviewWindow, WebviewWindowBuilder, WebviewUrl,
    webview::PageLoadEvent,
};
use tokio::time::sleep;

use crate::{
    error::{AppError, AppResult},
    models::{LeetcodeAuthStatus, LeetcodeLatestAcceptedSubmission},
};

const LEETCODE_BASE_URL: &str = "https://leetcode.cn/";
const LEETCODE_LOGIN_URL: &str = "https://leetcode.cn/accounts/login/?next=/problemset/all/";
const LEETCODE_STATUS_PROBE_URL: &str = "https://leetcode.cn/problems/two-sum/";
const AUTH_WINDOW_LABEL: &str = "leetcode-auth";
const PROBE_WINDOW_LABEL: &str = "leetcode-probe";
const PROBE_POLL_INTERVAL: StdDuration = StdDuration::from_millis(250);
const PROBE_TIMEOUT: StdDuration = StdDuration::from_secs(20);
const PROBE_CLEAR_DELAY: StdDuration = StdDuration::from_millis(180);
const APP_USER_AGENT: &str =
    "Codememo/0.1 (+https://github.com/open-spaced-repetition/awesome-fsrs)";

const LEETCODE_PROBE_INIT_SCRIPT: &str = r#"
(() => {
  if (window.__CODEMEMO_LEETCODE_BRIDGE__) return;
  window.__CODEMEMO_LEETCODE_BRIDGE__ = true;

  const invoke = window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke;
  if (typeof invoke !== "function") return;

  const lastSent = Object.create(null);
  const send = (kind, payload) => {
    try {
      const serialized = JSON.stringify(payload);
      if (lastSent[kind] === serialized) return;
      lastSent[kind] = serialized;
      invoke("record_leetcode_probe", { kind, payload }).catch(() => {});
    } catch (_) {
      // Ignore probe bridge failures and let the page continue loading.
    }
  };

  const walk = (value, visit) => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item, visit);
      return;
    }

    if (!value || typeof value !== "object") return;
    visit(value);
    for (const key of Object.keys(value)) {
      walk(value[key], visit);
    }
  };

  const reportUserStatus = () => {
    try {
      const nextDataNode = document.getElementById("__NEXT_DATA__");
      if (!nextDataNode || !nextDataNode.textContent) return;
      const data = JSON.parse(nextDataNode.textContent);
      const queries =
        (((data || {}).props || {}).pageProps || {}).dehydratedState?.queries || [];
      for (const query of queries) {
        const userStatus = query?.state?.data?.userStatus;
        if (userStatus) {
          send("userStatus", {
            isSignedIn: !!userStatus.isSignedIn,
            username: userStatus.username || null,
            userSlug: userStatus.userSlug || null,
          });
          return;
        }
      }
    } catch (_) {
      // Ignore parse failures.
    }
  };

  const reportSubmissionDetailFromNextData = () => {
    try {
      const nextDataNode = document.getElementById("__NEXT_DATA__");
      if (!nextDataNode || !nextDataNode.textContent) return;
      const data = JSON.parse(nextDataNode.textContent);
      reportSubmissionDetail(data);
    } catch (_) {
      // Ignore parse failures.
    }
  };

  const extractSubmissionDetail = (value) => {
    let match = null;

    walk(value, (node) => {
      if (match || !node || typeof node !== "object") return;
      const detail =
        node.submissionDetail && typeof node.submissionDetail === "object"
          ? node.submissionDetail
          : node;
      const code = typeof detail.code === "string" ? detail.code.trim() : "";
      if (code.length < 12) return;

      match = {
        code,
        language:
          detail.lang ||
          detail.langName ||
          detail.language ||
          detail.langSlug ||
          null,
        sourceUrl: detail.sourceUrl || detail.url || window.location.href,
      };
    });

    return match;
  };

  const reportSubmissionDetail = (value) => {
    const detail = extractSubmissionDetail(value);
    if (detail) {
      send("submissionDetail", detail);
    }
  };

  const reportCodeFromDom = () => {
    const selectors = [
      ".monaco-editor .view-lines",
      ".monaco-scrollable-element .view-lines",
      "pre code",
      "pre",
      "[class*='view-lines']",
    ];

    const candidates = [];

    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        const text = (element.textContent || "").trim();
        if (text.length < 20) continue;
        if (!/[;{}()=<>]|def |class |function |return /.test(text)) continue;
        candidates.push(text);
      }
    }

    if (!candidates.length) return;

    candidates.sort((left, right) => right.length - left.length);
    send("submissionDetail", {
      code: candidates[0],
      language: null,
      sourceUrl: window.location.href,
    });
  };

  const tryParseAndReport = (text) => {
    if (!text) return;
    try {
      const payload = JSON.parse(text);
      reportSubmissionDetail(payload);
    } catch (_) {
      // Ignore non-JSON payloads.
    }
  };

  const originalFetch = window.fetch ? window.fetch.bind(window) : null;
  if (originalFetch) {
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      try {
        const clone = response.clone();
        const contentType = clone.headers.get("content-type") || "";
        if (contentType.includes("json")) {
          clone
            .text()
            .then(tryParseAndReport)
            .catch(() => {});
        }
      } catch (_) {
        // Ignore cloned response failures.
      }
      return response;
    };
  }

  if (window.XMLHttpRequest) {
    const open = window.XMLHttpRequest.prototype.open;
    const sendRequest = window.XMLHttpRequest.prototype.send;

    window.XMLHttpRequest.prototype.open = function (...args) {
      this.__codememoProbeUrl = args[1];
      return open.apply(this, args);
    };

    window.XMLHttpRequest.prototype.send = function (...args) {
      this.addEventListener("loadend", function () {
        try {
          const text = typeof this.responseText === "string" ? this.responseText : "";
          const contentType = this.getResponseHeader("content-type") || "";
          if (contentType.includes("json") || (text.startsWith("{") && text.endsWith("}"))) {
            tryParseAndReport(text);
          }
        } catch (_) {
          // Ignore XHR parsing failures.
        }
      });
      return sendRequest.apply(this, args);
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      reportUserStatus();
      reportSubmissionDetailFromNextData();
    }, { once: true });
  } else {
    reportUserStatus();
    reportSubmissionDetailFromNextData();
  }

  window.addEventListener("load", () => {
    reportUserStatus();
    reportSubmissionDetailFromNextData();
    setTimeout(reportUserStatus, 500);
    setTimeout(reportUserStatus, 1500);
    setTimeout(reportSubmissionDetailFromNextData, 500);
    setTimeout(reportSubmissionDetailFromNextData, 1500);
    setTimeout(reportCodeFromDom, 1200);
    setTimeout(reportCodeFromDom, 2600);
    setTimeout(reportCodeFromDom, 4200);
  });
})();
"#;

#[derive(Default)]
pub struct LeetcodeBridgeState {
    probe: Mutex<LeetcodeProbeState>,
}

#[derive(Debug, Default, Clone)]
struct LeetcodeProbeState {
    user_status: Option<LeetcodeProbeUserStatus>,
    submission_detail: Option<LeetcodeProbeSubmissionDetail>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LeetcodeProbeUserStatus {
    is_signed_in: bool,
    username: Option<String>,
    user_slug: Option<String>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LeetcodeProbeSubmissionDetail {
    submission_id: String,
    code: String,
    language: Option<String>,
}

#[derive(Debug, Clone)]
struct LeetcodeSubmissionSummary {
    submission_id: String,
    status: Option<String>,
    status_code: Option<i64>,
    language: Option<String>,
    submission_url: Option<String>,
    timestamp: Option<i64>,
}

pub fn record_probe(
    window: WebviewWindow,
    state: &LeetcodeBridgeState,
    kind: &str,
    payload: Value,
) -> AppResult<()> {
    if window.label() != PROBE_WINDOW_LABEL {
        return Err(AppError::Validation(
            "LeetCode 探针窗口未就绪。".into(),
        ));
    }

    let mut probe = lock_probe_state(state)?;
    match kind {
        "userStatus" => {
            let status: LeetcodeProbeUserStatus = serde_json::from_value(payload)?;
            probe.user_status = Some(status);
        }
        "submissionDetail" => {
            let detail: LeetcodeProbeSubmissionDetail = serde_json::from_value(payload)?;
            if detail.code.trim().len() < 12 {
                return Ok(());
            }

            let should_replace = probe
                .submission_detail
                .as_ref()
                .map(|current| {
                    detail.code.trim().len() > current.code.trim().len()
                        || (current.language.is_none() && detail.language.is_some())
                })
                .unwrap_or(true);

            if should_replace {
                probe.submission_detail = Some(detail);
            }
        }
        _ => {}
    }

    Ok(())
}

pub fn open_auth_window<R: Runtime>(app: &AppHandle<R>) -> AppResult<()> {
    let login_url = parse_url(LEETCODE_LOGIN_URL)?;
    let data_directory = leetcode_webview_data_dir(app)?;

    if let Some(window) = app.get_webview_window(AUTH_WINDOW_LABEL) {
        window
            .navigate(login_url)
            .map_err(|error| AppError::Validation(error.to_string()))?;
        window
            .show()
            .map_err(|error| AppError::Validation(error.to_string()))?;
        window
            .set_focus()
            .map_err(|error| AppError::Validation(error.to_string()))?;
        return Ok(());
    }

    WebviewWindowBuilder::new(app, AUTH_WINDOW_LABEL, WebviewUrl::External(login_url))
        .title("LeetCode 授权")
        .center()
        .inner_size(1180.0, 820.0)
        .min_inner_size(980.0, 720.0)
        .user_agent(APP_USER_AGENT)
        .data_directory(data_directory)
        .build()
        .map_err(|error| AppError::Validation(error.to_string()))?;

    Ok(())
}

pub fn clear_probe_submission_detail(state: &LeetcodeBridgeState) -> AppResult<()> {
    clear_submission_detail(state)
}

pub async fn get_auth_status<R: Runtime>(
    app: &AppHandle<R>,
    state: &LeetcodeBridgeState,
) -> AppResult<LeetcodeAuthStatus> {
    reset_probe_state(state)?;
    ensure_probe_window(app, LEETCODE_STATUS_PROBE_URL)?;
    let user_status = wait_for_user_status(state).await?;
    close_probe_window(app).await?;

    Ok(LeetcodeAuthStatus {
        authorized: user_status.is_signed_in,
        username: user_status.username,
        user_slug: user_status.user_slug,
        checked_at: Utc::now().to_rfc3339(),
    })
}

pub async fn clear_auth<R: Runtime>(app: &AppHandle<R>) -> AppResult<LeetcodeAuthStatus> {
    close_window_if_exists(app, AUTH_WINDOW_LABEL)?;
    close_window_if_exists(app, PROBE_WINDOW_LABEL)?;
    sleep(PROBE_CLEAR_DELAY).await;

    let data_directory = leetcode_webview_data_dir(app)?;
    if data_directory.exists() {
        fs::remove_dir_all(&data_directory)?;
    }

    Ok(LeetcodeAuthStatus {
        authorized: false,
        username: None,
        user_slug: None,
        checked_at: Utc::now().to_rfc3339(),
    })
}

pub async fn import_latest_accepted_submission<R: Runtime>(
    app: &AppHandle<R>,
    state: &LeetcodeBridgeState,
    slug: &str,
) -> AppResult<LeetcodeLatestAcceptedSubmission> {
    let normalized_slug = normalize_leetcode_slug(slug)?;
    reset_probe_state(state)?;

    let probe_window = ensure_probe_window(
        app,
        &format!("https://leetcode.cn/problems/{normalized_slug}/"),
    )?;
    let user_status = wait_for_user_status(state).await?;
    if !user_status.is_signed_in {
        close_probe_window(app).await?;
        return Err(AppError::Validation(
            "尚未完成 LeetCode 网页授权，请先登录后再读取最近一次 AC 代码。".into(),
        ));
    }

    let cookie_header = cookie_header_for_window(&probe_window)?;
    let latest_submission =
        fetch_latest_submission_with_cookie(&normalized_slug, &cookie_header).await?;
    let submission_detail =
        fetch_submission_detail_with_cookie(&latest_submission.submission_id, &cookie_header)
            .await?;
    close_probe_window(app).await?;

    let submission_url = latest_submission
        .submission_url
        .unwrap_or_else(|| format_submission_url(&submission_detail.submission_id));

    Ok(LeetcodeLatestAcceptedSubmission {
        submission_id: latest_submission.submission_id,
        submission_url,
        status: latest_submission
            .status
            .unwrap_or_else(|| "Accepted".into()),
        language: submission_detail
            .language
            .or(latest_submission.language)
            .map(|value| value.trim().to_string()),
        code: submission_detail.code.trim().to_string(),
        username: user_status.username,
        fetched_at: Utc::now().to_rfc3339(),
    })
}

fn lock_probe_state(
    state: &LeetcodeBridgeState,
) -> AppResult<std::sync::MutexGuard<'_, LeetcodeProbeState>> {
    state
        .probe
        .lock()
        .map_err(|_| AppError::Validation("LeetCode 探针状态暂时不可用。".into()))
}

fn reset_probe_state(state: &LeetcodeBridgeState) -> AppResult<()> {
    let mut probe = lock_probe_state(state)?;
    *probe = LeetcodeProbeState::default();
    Ok(())
}

fn clear_submission_detail(state: &LeetcodeBridgeState) -> AppResult<()> {
    let mut probe = lock_probe_state(state)?;
    probe.submission_detail = None;
    Ok(())
}

async fn wait_for_user_status(state: &LeetcodeBridgeState) -> AppResult<LeetcodeProbeUserStatus> {
    let start = std::time::Instant::now();
    loop {
        if let Some(status) = lock_probe_state(state)?.user_status.clone() {
            return Ok(status);
        }

        if start.elapsed() >= PROBE_TIMEOUT {
            return Err(AppError::Validation(
                "未能从 LeetCode 页面确认当前登录状态，请稍后重试。".into(),
            ));
        }

        sleep(PROBE_POLL_INTERVAL).await;
    }
}

fn ensure_probe_window<R: Runtime>(
    app: &AppHandle<R>,
    url: &str,
) -> AppResult<WebviewWindow<R>> {
    let target_url = parse_url(url)?;
    if let Some(window) = app.get_webview_window(PROBE_WINDOW_LABEL) {
        window
            .navigate(target_url)
            .map_err(|error| AppError::Validation(error.to_string()))?;
        return Ok(window);
    }

    let data_directory = leetcode_webview_data_dir(app)?;
    WebviewWindowBuilder::new(app, PROBE_WINDOW_LABEL, WebviewUrl::External(target_url))
        .title("LeetCode 探针")
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .user_agent(APP_USER_AGENT)
        .data_directory(data_directory)
        .initialization_script(LEETCODE_PROBE_INIT_SCRIPT)
        .on_page_load(|window, payload| {
            if matches!(payload.event(), PageLoadEvent::Finished) {
                let _ = window.eval(LEETCODE_PROBE_INIT_SCRIPT);
            }
        })
        .build()
        .map_err(|error| AppError::Validation(error.to_string()))
}

async fn close_probe_window<R: Runtime>(app: &AppHandle<R>) -> AppResult<()> {
    close_window_if_exists(app, PROBE_WINDOW_LABEL)?;
    sleep(PROBE_CLEAR_DELAY).await;
    Ok(())
}

fn close_window_if_exists<R: Runtime>(app: &AppHandle<R>, label: &str) -> AppResult<()> {
    if let Some(window) = app.get_webview_window(label) {
        window
            .close()
            .map_err(|error| AppError::Validation(error.to_string()))?;
    }
    Ok(())
}

fn cookie_header_for_window<R: Runtime>(window: &WebviewWindow<R>) -> AppResult<String> {
    let cookies = window
        .cookies_for_url(parse_url(LEETCODE_BASE_URL)?)
        .map_err(|error| AppError::Validation(format!("读取 LeetCode 登录状态失败：{error}")))?;
    let header = cookies
        .into_iter()
        .map(|cookie| format!("{}={}", cookie.name(), cookie.value()))
        .collect::<Vec<_>>()
        .join("; ");

    if header.trim().is_empty() {
        return Err(AppError::Validation(
            "当前还没有检测到 LeetCode 登录信息，请先完成网页登录授权。".into(),
        ));
    }

    Ok(header)
}

async fn fetch_latest_submission_with_cookie(
    slug: &str,
    cookie_header: &str,
) -> AppResult<LeetcodeSubmissionSummary> {
    let client = Client::builder()
        .timeout(StdDuration::from_secs(20))
        .user_agent(APP_USER_AGENT)
        .build()?;
    let response = client
        .post("https://leetcode.cn/graphql/")
        .header(USER_AGENT, APP_USER_AGENT)
        .header(ACCEPT, "application/json")
        .header("content-type", "application/json")
        .header(COOKIE, cookie_header)
        .body(
            serde_json::json!({
                "operationName": "submissionList",
                "variables": {
                    "offset": 0,
                    "limit": 20,
                    "questionSlug": slug,
                },
                "query": "query submissionList($offset: Int!, $limit: Int!, $questionSlug: String) { submissionList(offset: $offset, limit: $limit, questionSlug: $questionSlug) { hasNext submissions { id statusDisplay status lang timestamp url } } }",
            })
            .to_string(),
        )
        .send()
        .await?;

    if response.status() == StatusCode::UNAUTHORIZED {
        return Err(AppError::Validation(
            "LeetCode 授权已失效，请重新网页登录后再试。".into(),
        ));
    }

    let response = response.error_for_status()?;
    let value: Value = response.json().await?;
    let mut submissions = parse_submission_summaries(
        value.get("data")
            .and_then(|data| data.get("submissionList"))
            .unwrap_or(&value),
    );
    if submissions.is_empty() {
        return Err(AppError::Validation(
            "当前题目还没有可读取的提交记录。".into(),
        ));
    }

    submissions.sort_by(|left, right| right.timestamp.cmp(&left.timestamp));
    submissions
        .into_iter()
        .find(is_accepted_submission)
        .map(|submission| LeetcodeSubmissionSummary {
            submission_url: Some(format_submission_url(
                submission
                    .submission_url
                    .as_deref()
                    .unwrap_or(&submission.submission_id),
            )),
            ..submission
        })
        .ok_or_else(|| {
            AppError::Validation(
                "这道题下还没有找到“执行通过（AC）”的提交记录。".into(),
            )
        })
}

async fn fetch_submission_detail_with_cookie(
    submission_id: &str,
    cookie_header: &str,
) -> AppResult<LeetcodeProbeSubmissionDetail> {
    let client = Client::builder()
        .timeout(StdDuration::from_secs(20))
        .user_agent(APP_USER_AGENT)
        .build()?;
    let response = client
        .post("https://leetcode.cn/graphql/")
        .header(USER_AGENT, APP_USER_AGENT)
        .header(ACCEPT, "application/json")
        .header("content-type", "application/json")
        .header(COOKIE, cookie_header)
        .body(
            serde_json::json!({
                "operationName": "submissionDetail",
                "variables": {
                    "submissionId": submission_id,
                },
                "query": "query submissionDetail($submissionId: ID!) { submissionDetail(submissionId: $submissionId) { code lang sourceUrl question { title titleSlug translatedTitle questionFrontendId } } }",
            })
            .to_string(),
        )
        .send()
        .await?;

    if response.status() == StatusCode::UNAUTHORIZED {
        return Err(AppError::Validation(
            "LeetCode 授权已失效，请重新网页登录后再试。".into(),
        ));
    }

    let response = response.error_for_status()?;
    let value: Value = response.json().await?;
    let detail = value
        .get("data")
        .and_then(|data| data.get("submissionDetail"))
        .cloned()
        .unwrap_or(Value::Null);

    if detail.is_null() {
        return Err(AppError::Validation(
            "已经定位到最新一次 AC 提交，但暂时没能读取这次提交的代码。".into(),
        ));
    }

    let code = detail
        .get("code")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or_default()
        .to_string();

    if code.len() < 12 {
        return Err(AppError::Validation(
            "读取到的提交代码内容过短，请稍后重试。".into(),
        ));
    }

    Ok(LeetcodeProbeSubmissionDetail {
        submission_id: submission_id.to_string(),
        code,
        language: detail
            .get("lang")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string),
    })
}

fn parse_submission_summaries(value: &Value) -> Vec<LeetcodeSubmissionSummary> {
    let mut best = Vec::new();
    collect_submission_candidates(value, &mut best);
    best
}

fn collect_submission_candidates(value: &Value, best: &mut Vec<LeetcodeSubmissionSummary>) {
    match value {
        Value::Object(map) => {
            for key in [
                "submissions_dump",
                "submissions",
                "submissionList",
                "questionSubmissionList",
            ] {
                if let Some(items) = map.get(key).and_then(Value::as_array) {
                    let parsed = items
                        .iter()
                        .filter_map(parse_submission_summary)
                        .collect::<Vec<_>>();
                    if parsed.len() > best.len() {
                        *best = parsed;
                    }
                }
            }

            for child in map.values() {
                collect_submission_candidates(child, best);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_submission_candidates(child, best);
            }
        }
        _ => {}
    }
}

fn parse_submission_summary(value: &Value) -> Option<LeetcodeSubmissionSummary> {
    let object = value.as_object()?;
    let submission_id = string_or_number(object.get("id"))
        .or_else(|| string_or_number(object.get("submissionId")))
        .or_else(|| string_or_number(object.get("submission_id")))?;

    Some(LeetcodeSubmissionSummary {
        submission_id,
        status: string_value(object.get("status_display"))
            .or_else(|| string_value(object.get("statusDisplay")))
            .or_else(|| string_value(object.get("status")))
            .or_else(|| string_value(object.get("statusMsg"))),
        status_code: integer_value(object.get("status_code"))
            .or_else(|| integer_value(object.get("statusCode"))),
        language: string_value(object.get("lang"))
            .or_else(|| string_value(object.get("lang_name")))
            .or_else(|| string_value(object.get("langName")))
            .or_else(|| string_value(object.get("language"))),
        submission_url: string_value(object.get("url"))
            .or_else(|| string_value(object.get("submission_url")))
            .or_else(|| string_value(object.get("submissionUrl"))),
        timestamp: integer_value(object.get("timestamp"))
            .or_else(|| integer_value(object.get("submitTime")))
            .or_else(|| integer_value(object.get("createdAt"))),
    })
}

fn is_accepted_submission(summary: &LeetcodeSubmissionSummary) -> bool {
    if summary.status_code == Some(10) {
        return true;
    }

    summary
        .status
        .as_deref()
        .map(|status| {
            let normalized = status.trim().to_ascii_lowercase();
            normalized == "accepted"
                || normalized == "ac"
                || status.contains("执行通过")
                || status.trim() == "通过"
        })
        .unwrap_or(false)
}

fn normalize_leetcode_slug(value: &str) -> AppResult<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "请先选择 LeetCode 题目，再读取最近一次 AC 代码。".into(),
        ));
    }

    let slug = if let Some(index) = trimmed.find("/problems/") {
        trimmed[index + "/problems/".len()..]
            .split('/')
            .next()
            .unwrap_or_default()
            .trim()
            .to_string()
    } else {
        trimmed.trim_matches('/').to_string()
    };

    if slug.is_empty() {
        return Err(AppError::Validation(
            "未能解析当前 LeetCode 题目的 slug。".into(),
        ));
    }

    Ok(slug)
}

fn format_submission_url(value: &str) -> String {
    if value.starts_with("http://") || value.starts_with("https://") {
        return value.to_string();
    }

    if value.contains("/submissions/detail/") {
        return format!("https://leetcode.cn{}", ensure_leading_slash(value));
    }

    format!(
        "https://leetcode.cn/submissions/detail/{}/",
        value.trim().trim_matches('/')
    )
}

fn ensure_leading_slash(value: &str) -> String {
    if value.starts_with('/') {
        value.to_string()
    } else {
        format!("/{value}")
    }
}

fn parse_url(value: &str) -> AppResult<Url> {
    Url::parse(value).map_err(|error| AppError::Validation(error.to_string()))
}

fn leetcode_webview_data_dir<R: Runtime>(app: &AppHandle<R>) -> AppResult<PathBuf> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| AppError::Validation(error.to_string()))?
        .join("leetcode-webview");
    fs::create_dir_all(&path)?;
    Ok(path)
}

fn string_value(value: Option<&Value>) -> Option<String> {
    value.and_then(|item| item.as_str().map(str::to_string))
}

fn string_or_number(value: Option<&Value>) -> Option<String> {
    value.and_then(|item| match item {
        Value::String(text) => Some(text.to_string()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    })
}

fn integer_value(value: Option<&Value>) -> Option<i64> {
    value.and_then(|item| match item {
        Value::Number(number) => number.as_i64(),
        Value::String(text) => text.parse::<i64>().ok(),
        _ => None,
    })
}
