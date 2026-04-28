use super::*;

impl Database {
    pub fn list_memory_units(&self, project_id: i64) -> AppResult<Vec<MemoryUnit>> {
        let conn = self.connection()?;
        let fsrs_decay = super::fsrs_admin::active_fsrs_decay_from_conn(&conn)?;
        let sql = format!(
            "{} WHERE mu.project_id = ? AND mu.unit_type = 'cloze' ORDER BY rc.due_at ASC, mu.updated_at DESC",
            unit_select_sql(false)
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt.query_map([project_id], |row| map_memory_unit_row(row, fsrs_decay))?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_memory_unit(&self, input: CreateMemoryUnitInput) -> AppResult<MemoryUnit> {
        validate_non_empty("卡片标题", &input.title)?;
        validate_non_empty("题目内容", &input.prompt)?;
        validate_non_empty("参考答案", &input.answer)?;
        validate_cloze_input(input.gaps.len(), &input.code_snippet)?;

        let mut conn = self.connection()?;
        let gaps_json = serde_json::to_string(&input.gaps)?;
        ensure_memory_unit_not_duplicated(
            &conn,
            input.material_id,
            &input.prompt,
            &input.answer,
            &input.code_snippet,
            &gaps_json,
            input.source_start_line,
            input.source_end_line,
            None,
        )?;
        let tx = conn.transaction()?;
        if let Some(material_id) = input.material_id {
            sync_linked_material_snapshot(
                &tx,
                input.project_id,
                material_id,
                &input.title,
                &input.language,
                &input.prompt,
            )?;
        }
        let id = self.insert_memory_unit_in_tx(&tx, input.project_id, &input)?;
        tx.commit()?;

        self.get_memory_unit(id)?
            .ok_or_else(|| AppError::Validation("创建卡片后未能读取数据。".into()))
    }

    pub fn update_memory_unit(&self, input: UpdateMemoryUnitInput) -> AppResult<MemoryUnit> {
        validate_non_empty("卡片标题", &input.title)?;
        validate_non_empty("题目内容", &input.prompt)?;
        validate_non_empty("参考答案", &input.answer)?;
        validate_cloze_input(input.gaps.len(), &input.code_snippet)?;

        let mut conn = self.connection()?;
        let gaps_json = serde_json::to_string(&input.gaps)?;
        ensure_memory_unit_not_duplicated(
            &conn,
            input.material_id,
            &input.prompt,
            &input.answer,
            &input.code_snippet,
            &gaps_json,
            input.source_start_line,
            input.source_end_line,
            Some(input.id),
        )?;
        let tx = conn.transaction()?;
        if let Some(material_id) = input.material_id {
            sync_linked_material_snapshot(
                &tx,
                input.project_id,
                material_id,
                &input.title,
                &input.language,
                &input.prompt,
            )?;
        }
        let now = now_string();
        let tags_json = serde_json::to_string(&input.tags)?;
        let changed = tx.execute(
            r#"
            UPDATE memory_units
            SET project_id = ?,
                material_id = ?,
                unit_type = ?,
                title = ?,
                prompt = ?,
                answer = ?,
                explanation = ?,
                code_snippet = ?,
                language = ?,
                hint = ?,
                tags_json = ?,
                gaps_json = ?,
                source_start_line = ?,
                source_end_line = ?,
                updated_at = ?
            WHERE id = ?
            "#,
            params![
                input.project_id,
                input.material_id,
                UnitType::Cloze.as_db_value(),
                input.title.trim(),
                input.prompt.trim(),
                input.answer.trim(),
                input.explanation.trim(),
                input.code_snippet.trim(),
                input.language.trim(),
                input.hint.trim(),
                tags_json,
                gaps_json,
                input.source_start_line,
                input.source_end_line,
                now,
                input.id
            ],
        )?;
        if changed == 0 {
            return Err(AppError::Validation("未找到要更新的卡片。".into()));
        }
        tx.commit()?;

        self.get_memory_unit(input.id)?
            .ok_or_else(|| AppError::Validation("更新卡片后未能读取数据。".into()))
    }

    pub fn delete_memory_unit(&self, id: i64) -> AppResult<()> {
        let mut conn = self.connection()?;
        let tx = conn.transaction()?;
        let linked_material_id = tx
            .query_row(
                "SELECT material_id FROM memory_units WHERE id = ?",
                [id],
                |row| row.get::<_, Option<i64>>(0),
            )
            .optional()?
            .flatten();

        if let Some(material_id) = linked_material_id {
            tx.execute("DELETE FROM memory_units WHERE material_id = ?", [material_id])?;
            let changed = tx.execute("DELETE FROM materials WHERE id = ?", [material_id])?;
            if changed == 0 {
                return Err(AppError::Validation("未找到要删除的完整源码记录。".into()));
            }
        } else {
            let changed = tx.execute("DELETE FROM memory_units WHERE id = ?", [id])?;
            if changed == 0 {
                return Err(AppError::Validation("未找到要删除的卡片。".into()));
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub(super) fn get_memory_unit(&self, id: i64) -> AppResult<Option<MemoryUnit>> {
        let conn = self.connection()?;
        let fsrs_decay = super::fsrs_admin::active_fsrs_decay_from_conn(&conn)?;
        let sql = format!("{} WHERE mu.id = ?", unit_select_sql(true));
        conn.query_row(&sql, [id], |row| map_memory_unit_row(row, fsrs_decay))
            .optional()
            .map_err(Into::into)
    }

    pub(super) fn insert_memory_unit_in_tx(
        &self,
        tx: &Transaction<'_>,
        project_id: i64,
        input: &CreateMemoryUnitInput,
    ) -> AppResult<i64> {
        let settings = settings_from_tx(tx)?;
        let now = now_string();
        let tags_json = serde_json::to_string(&input.tags)?;
        let gaps_json = serde_json::to_string(&input.gaps)?;
        tx.execute(
            r#"
            INSERT INTO memory_units (
                project_id,
                material_id,
                unit_type,
                title,
                prompt,
                answer,
                explanation,
                code_snippet,
                language,
                hint,
                tags_json,
                gaps_json,
                source_start_line,
                source_end_line,
                created_at,
                updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
            params![
                project_id,
                input.material_id,
                UnitType::Cloze.as_db_value(),
                input.title.trim(),
                input.prompt.trim(),
                input.answer.trim(),
                input.explanation.trim(),
                input.code_snippet.trim(),
                input.language.trim(),
                input.hint.trim(),
                tags_json,
                gaps_json,
                input.source_start_line,
                input.source_end_line,
                now,
                now
            ],
        )?;
        let unit_id = tx.last_insert_rowid();
        tx.execute(
            "INSERT INTO review_cards (unit_id, due_at, desired_retention, card_state, learning_step) VALUES (?, ?, ?, 'new', 0)",
            params![unit_id, now_string(), settings.desired_retention],
        )?;
        Ok(unit_id)
    }
}

fn ensure_memory_unit_not_duplicated(
    conn: &Connection,
    material_id: Option<i64>,
    prompt: &str,
    answer: &str,
    code_snippet: &str,
    gaps_json: &str,
    source_start_line: i64,
    source_end_line: i64,
    exclude_id: Option<i64>,
) -> AppResult<()> {
    let Some(material_id) = material_id else {
        return Ok(());
    };

    let existing_title_for_material = if let Some(id) = exclude_id {
        conn.query_row(
            r#"
            SELECT title
            FROM memory_units
            WHERE material_id = ?
              AND unit_type = 'cloze'
              AND id <> ?
            LIMIT 1
            "#,
            params![material_id, id],
            |row| row.get::<_, String>(0),
        )
        .optional()?
    } else {
        conn.query_row(
            r#"
            SELECT title
            FROM memory_units
            WHERE material_id = ?
              AND unit_type = 'cloze'
            LIMIT 1
            "#,
            params![material_id],
            |row| row.get::<_, String>(0),
        )
        .optional()?
    };

    if let Some(existing_title) = existing_title_for_material {
        return Err(AppError::Validation(format!(
            "这份材料已经绑定卡片“{}”，请直接编辑现有卡片或先重新分析。",
            existing_title
        )));
    }

    let existing_title = if let Some(id) = exclude_id {
        conn.query_row(
            r#"
            SELECT title
            FROM memory_units
            WHERE material_id = ?
              AND unit_type = 'cloze'
              AND source_start_line = ?
              AND source_end_line = ?
              AND trim(prompt) = trim(?)
              AND trim(answer) = trim(?)
              AND trim(code_snippet) = trim(?)
              AND gaps_json = ?
              AND id <> ?
            LIMIT 1
            "#,
            params![
                material_id,
                source_start_line,
                source_end_line,
                prompt,
                answer,
                code_snippet,
                gaps_json,
                id
            ],
            |row| row.get::<_, String>(0),
        )
        .optional()?
    } else {
        conn.query_row(
            r#"
            SELECT title
            FROM memory_units
            WHERE material_id = ?
              AND unit_type = 'cloze'
              AND source_start_line = ?
              AND source_end_line = ?
              AND trim(prompt) = trim(?)
              AND trim(answer) = trim(?)
              AND trim(code_snippet) = trim(?)
              AND gaps_json = ?
            LIMIT 1
            "#,
            params![
                material_id,
                source_start_line,
                source_end_line,
                prompt,
                answer,
                code_snippet,
                gaps_json
            ],
            |row| row.get::<_, String>(0),
        )
        .optional()?
    };

    if let Some(existing_title) = existing_title {
        return Err(AppError::Validation(format!(
            "这张卡片已经保存为“{}”，不需要重复创建。",
            existing_title
        )));
    }

    Ok(())
}

fn sync_linked_material_snapshot(
    tx: &Transaction<'_>,
    project_id: i64,
    material_id: i64,
    title: &str,
    language: &str,
    prompt: &str,
) -> AppResult<()> {
    super::content::ensure_material_title_available(tx, title.trim(), Some(material_id))?;

    let changed = tx.execute(
        r#"
        UPDATE materials
        SET project_id = ?, title = ?, language = ?
        WHERE id = ?
        "#,
        params![project_id, title.trim(), language.trim(), material_id],
    )?;
    if changed == 0 {
        return Err(AppError::Validation(
            "未找到与这张卡片关联的完整源码记录。".into(),
        ));
    }

    tx.execute(
        r#"
        UPDATE material_problem_ref
        SET problem_title_snapshot = ?, problem_description_snapshot = ?
        WHERE material_id = ?
        "#,
        params![title.trim(), prompt.trim(), material_id],
    )?;

    Ok(())
}

fn validate_cloze_input(gap_count: usize, code_snippet: &str) -> AppResult<()> {
    if gap_count == 0 || gap_count > 3 {
        return Err(AppError::Validation(
            "每张补全卡片必须包含 1 到 3 个空位。".into(),
        ));
    }
    let line_count = code_snippet.lines().count();
    if line_count == 0 {
        return Err(AppError::Validation("补全代码片段不能为空。".into()));
    }
    Ok(())
}
