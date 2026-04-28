use super::*;

#[derive(Debug)]
pub(super) struct ReviewCardRow {
    pub unit_id: i64,
    pub last_review_at: Option<String>,
    pub stability: Option<f32>,
    pub difficulty: Option<f32>,
    pub reps: i64,
    pub lapses: i64,
    pub desired_retention: f32,
    pub card_state: CardState,
    pub learning_step: i64,
}

pub(super) fn unit_select_sql(include_material_raw_content: bool) -> String {
    let material_raw_content_sql = if include_material_raw_content {
        "m.raw_content"
    } else {
        "NULL"
    };

    format!(
        r#"
    SELECT
        mu.id,
        mu.project_id,
        p.name AS project_name,
        mu.material_id,
        m.title AS material_title,
        m.source_type AS material_source_type,
        m.language AS material_language,
        {material_raw_content_sql} AS material_raw_content,
        ref.source AS material_problem_source,
        ref.problem_external_id AS material_problem_external_id,
        ref.problem_display_id AS material_problem_display_id,
        ref.problem_url_snapshot AS material_problem_url,
        ref.collection_title_snapshot AS material_collection_title,
        ref.problem_description_snapshot AS material_problem_description,
        ref.tags_json AS material_problem_tags_json,
        ref.difficulty AS material_problem_difficulty,
        mu.unit_type,
        mu.title,
        mu.prompt,
        mu.answer,
        mu.explanation,
        mu.code_snippet,
        mu.language,
        mu.hint,
        mu.tags_json,
        mu.gaps_json,
        mu.source_start_line,
        mu.source_end_line,
        mu.created_at,
        mu.updated_at,
        rc.due_at,
        rc.last_review_at,
        rc.stability,
        rc.difficulty,
        rc.reps,
        rc.lapses,
        rc.card_state,
        rc.learning_step
    FROM memory_units mu
    JOIN projects p ON p.id = mu.project_id
    LEFT JOIN materials m ON m.id = mu.material_id
    LEFT JOIN material_problem_ref ref ON ref.material_id = m.id
    JOIN review_cards rc ON rc.unit_id = mu.id
    "#
    )
}

pub(super) fn map_memory_unit_row(row: &Row<'_>, fsrs_decay: f32) -> rusqlite::Result<MemoryUnit> {
    let material_problem_tags_json: Option<String> = row.get(14)?;
    let material_problem_tags = material_problem_tags_json
        .and_then(|value| serde_json::from_str::<Vec<String>>(&value).ok())
        .unwrap_or_default();
    let tags_json: String = row.get(24)?;
    let tags = serde_json::from_str::<Vec<String>>(&tags_json).unwrap_or_default();
    let gaps_json: String = row.get(25)?;
    let gaps = serde_json::from_str::<Vec<ClozeGap>>(&gaps_json).unwrap_or_default();
    let last_review_at: Option<String> = row.get(31)?;
    let stability: Option<f32> = row.get(32)?;
    let difficulty: Option<f32> = row.get(33)?;
    let card_state = CardState::from_db_value(&row.get::<_, String>(36)?);
    let retrievability = match (&last_review_at, stability, difficulty, card_state) {
        (Some(last_review), Some(stability), Some(difficulty), CardState::Review) => {
            let probability = parse_utc(last_review)
                .map(|reviewed_at| {
                    let now = Utc::now();
                    let days_elapsed =
                        ((now - reviewed_at).num_seconds().max(0) as f32 / 86_400.0).max(0.0);
                    current_retrievability(
                        MemoryState {
                            stability,
                            difficulty,
                        },
                        days_elapsed,
                        fsrs_decay,
                    )
                    .clamp(0.0, 1.0)
                })
                .ok();
            probability
        }
        _ => None,
    };
    Ok(MemoryUnit {
        id: row.get(0)?,
        project_id: row.get(1)?,
        project_name: row.get(2)?,
        material_id: row.get(3)?,
        material_title: row.get(4)?,
        material_source_type: row.get(5)?,
        material_language: row.get(6)?,
        material_raw_content: row.get(7)?,
        material_problem_source: row.get(8)?,
        material_problem_external_id: row.get(9)?,
        material_problem_display_id: row.get(10)?,
        material_problem_url: row.get(11)?,
        material_collection_title: row.get(12)?,
        material_problem_description: row.get(13)?,
        material_problem_tags,
        material_problem_difficulty: row.get(15)?,
        unit_type: UnitType::from_db_value(&row.get::<_, String>(16)?),
        title: row.get(17)?,
        prompt: row.get(18)?,
        answer: row.get(19)?,
        explanation: row.get(20)?,
        code_snippet: row.get(21)?,
        language: row.get(22)?,
        hint: row.get(23)?,
        tags,
        gaps,
        source_start_line: row.get(26)?,
        source_end_line: row.get(27)?,
        created_at: row.get(28)?,
        updated_at: row.get(29)?,
        due_at: row.get(30)?,
        last_review_at,
        stability,
        difficulty,
        reps: row.get(34)?,
        lapses: row.get(35)?,
        card_state,
        learning_step: row.get(37)?,
        retrievability,
    })
}
