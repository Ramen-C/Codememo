use super::*;

impl Database {
    pub fn list_projects(&self) -> AppResult<Vec<ProjectSummary>> {
        let conn = self.connection()?;
        let settings = self.get_settings()?;
        let next_day_start = parse_next_day_start(&settings.next_day_start)?;
        let now = now_string();
        let due_now_sql = due_now_condition("rc", next_day_start);
        let mut stmt = conn.prepare(
            &format!(
                r#"
                SELECT
                    p.id,
                    p.name,
                    p.primary_language,
                    p.description,
                    p.created_at,
                    (SELECT COUNT(*) FROM materials m WHERE m.project_id = p.id) AS material_count,
                    (SELECT COUNT(*) FROM memory_units mu WHERE mu.project_id = p.id AND mu.unit_type = 'cloze') AS unit_count,
                    (
                        SELECT COUNT(*)
                        FROM review_cards rc
                        JOIN memory_units mu ON mu.id = rc.unit_id
                        WHERE mu.project_id = p.id AND mu.unit_type = 'cloze' AND {due_now_sql}
                    ) AS due_count
                FROM projects p
                ORDER BY p.created_at DESC
                "#,
            ),
        )?;

        let rows = stmt.query_map([now.as_str()], |row| {
            Ok(ProjectSummary {
                id: row.get(0)?,
                name: row.get(1)?,
                primary_language: row.get(2)?,
                description: row.get(3)?,
                created_at: row.get(4)?,
                material_count: row.get(5)?,
                unit_count: row.get(6)?,
                due_count: row.get(7)?,
            })
        })?;

        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_project(&self, input: CreateProjectInput) -> AppResult<ProjectSummary> {
        validate_non_empty("项目名称", &input.name)?;
        validate_non_empty("主要语言", &input.primary_language)?;

        let mut conn = self.connection()?;
        let now = now_string();
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO projects (name, primary_language, description, created_at) VALUES (?, ?, ?, ?)",
            params![input.name.trim(), input.primary_language.trim(), input.description.trim(), now],
        )?;
        let id = tx.last_insert_rowid();
        tx.commit()?;

        self.get_project(id)?
            .ok_or_else(|| AppError::Validation("创建项目后未能读取数据。".into()))
    }

    pub fn update_project(&self, input: UpdateProjectInput) -> AppResult<ProjectSummary> {
        validate_non_empty("项目名称", &input.name)?;
        validate_non_empty("主要语言", &input.primary_language)?;

        let conn = self.connection()?;
        let changed = conn.execute(
            "UPDATE projects SET name = ?, primary_language = ?, description = ? WHERE id = ?",
            params![
                input.name.trim(),
                input.primary_language.trim(),
                input.description.trim(),
                input.id
            ],
        )?;
        if changed == 0 {
            return Err(AppError::Validation("未找到要更新的项目。".into()));
        }

        self.get_project(input.id)?
            .ok_or_else(|| AppError::Validation("更新项目后未能读取数据。".into()))
    }

    pub fn delete_project(&self, id: i64) -> AppResult<()> {
        let conn = self.connection()?;
        let changed = conn.execute("DELETE FROM projects WHERE id = ?", [id])?;
        if changed == 0 {
            return Err(AppError::Validation("未找到要删除的项目。".into()));
        }
        Ok(())
    }

    pub fn list_materials(&self, project_id: i64) -> AppResult<Vec<Material>> {
        let conn = self.connection()?;
        let mut stmt = conn.prepare(
            r#"
            SELECT
                m.id,
                m.project_id,
                m.title,
                m.source_type,
                m.language,
                m.raw_content,
                m.created_at,
                ref.source,
                ref.problem_external_id,
                ref.problem_display_id,
                ref.problem_url_snapshot,
                ref.collection_title_snapshot,
                ref.problem_description_snapshot,
                ref.tags_json,
                ref.difficulty
            FROM materials m
            LEFT JOIN material_problem_ref ref ON ref.material_id = m.id
            WHERE m.project_id = ?
            ORDER BY m.created_at DESC
            "#,
        )?;
        let rows = stmt.query_map([project_id], map_material_row)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(Into::into)
    }

    pub fn create_material(&self, input: CreateMaterialInput) -> AppResult<Material> {
        validate_non_empty("材料标题", &input.title)?;
        validate_non_empty("材料内容", &input.raw_content)?;

        let mut conn = self.connection()?;
        ensure_material_title_available(&conn, input.title.trim(), None)?;
        let tx = conn.transaction()?;
        let now = now_string();
        tx.execute(
            "INSERT INTO materials (project_id, title, source_type, language, raw_content, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            params![
                input.project_id,
                input.title.trim(),
                input.source_type.trim(),
                input.language.trim(),
                input.raw_content.trim(),
                now
            ],
        )?;
        let id = tx.last_insert_rowid();
        tx.commit()?;

        self.get_material(id)?
            .ok_or_else(|| AppError::Validation("创建材料后未能读取数据。".into()))
    }

    pub fn create_material_from_problem(
        &self,
        input: CreateMaterialFromProblemInput,
    ) -> AppResult<Material> {
        validate_non_empty("材料标题", &input.title)?;
        validate_non_empty("材料内容", &input.raw_content)?;
        validate_non_empty("题目来源", &input.source)?;
        validate_non_empty("题目标识", &input.problem_external_id)?;

        let mut conn = self.connection()?;
        ensure_material_title_available(&conn, input.title.trim(), None)?;
        ensure_problem_not_imported(&conn, input.source.trim(), input.problem_external_id.trim())?;
        let tx = conn.transaction()?;
        let now = now_string();
        tx.execute(
            "INSERT INTO materials (project_id, title, source_type, language, raw_content, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            params![
                input.project_id,
                input.title.trim(),
                input.source_type.trim(),
                input.language.trim(),
                input.raw_content.trim(),
                now
            ],
        )?;
        let material_id = tx.last_insert_rowid();
        tx.execute(
            r#"
            INSERT INTO material_problem_ref (
                material_id,
                source,
                problem_external_id,
                problem_display_id,
                problem_title_snapshot,
                problem_url_snapshot,
                collection_external_id,
                collection_title_snapshot,
                problem_description_snapshot,
                tags_json,
                difficulty,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            "#,
            params![
                material_id,
                input.source.trim(),
                input.problem_external_id.trim(),
                input.problem_display_id.as_deref().map(str::trim),
                input.title.trim(),
                input.problem_url.as_deref().map(str::trim),
                input.collection_external_id.as_deref().map(str::trim),
                input.collection_title.as_deref().map(str::trim),
                input.problem_description.as_deref().map(str::trim),
                serde_json::to_string(&input.tags)?,
                input.difficulty.as_deref().map(str::trim),
                now
            ],
        )?;
        tx.commit()?;

        self.get_material(material_id)?
            .ok_or_else(|| AppError::Validation("导入题目后未能读取材料数据。".into()))
    }

    pub fn update_material(&self, input: UpdateMaterialInput) -> AppResult<Material> {
        validate_non_empty("材料标题", &input.title)?;
        validate_non_empty("材料内容", &input.raw_content)?;

        let conn = self.connection()?;
        ensure_material_title_available(&conn, input.title.trim(), Some(input.id))?;
        let changed = conn.execute(
            r#"
            UPDATE materials
            SET project_id = ?, title = ?, source_type = ?, language = ?, raw_content = ?
            WHERE id = ?
            "#,
            params![
                input.project_id,
                input.title.trim(),
                input.source_type.trim(),
                input.language.trim(),
                input.raw_content.trim(),
                input.id
            ],
        )?;
        if changed == 0 {
            return Err(AppError::Validation("未找到要更新的材料。".into()));
        }

        self.get_material(input.id)?
            .ok_or_else(|| AppError::Validation("更新材料后未能读取数据。".into()))
    }

    pub fn delete_material(&self, id: i64) -> AppResult<()> {
        let mut conn = self.connection()?;
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM memory_units WHERE material_id = ?", [id])?;
        let changed = tx.execute("DELETE FROM materials WHERE id = ?", [id])?;
        if changed == 0 {
            return Err(AppError::Validation("未找到要删除的材料。".into()));
        }
        tx.commit()?;
        Ok(())
    }

    pub(super) fn get_project(&self, id: i64) -> AppResult<Option<ProjectSummary>> {
        let conn = self.connection()?;
        let settings = self.get_settings()?;
        let next_day_start = parse_next_day_start(&settings.next_day_start)?;
        let now = now_string();
        let due_now_sql = due_now_condition("rc", next_day_start);
        conn.query_row(
            &format!(
                r#"
                SELECT
                    p.id,
                    p.name,
                    p.primary_language,
                    p.description,
                    p.created_at,
                    (SELECT COUNT(*) FROM materials m WHERE m.project_id = p.id) AS material_count,
                    (SELECT COUNT(*) FROM memory_units mu WHERE mu.project_id = p.id AND mu.unit_type = 'cloze') AS unit_count,
                    (
                        SELECT COUNT(*)
                        FROM review_cards rc
                        JOIN memory_units mu ON mu.id = rc.unit_id
                        WHERE mu.project_id = p.id AND mu.unit_type = 'cloze' AND {due_now_sql}
                    ) AS due_count
                FROM projects p
                WHERE p.id = ?
                "#,
            ),
            params![now, id],
            |row| {
                Ok(ProjectSummary {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    primary_language: row.get(2)?,
                    description: row.get(3)?,
                    created_at: row.get(4)?,
                    material_count: row.get(5)?,
                    unit_count: row.get(6)?,
                    due_count: row.get(7)?,
                })
            },
        )
        .optional()
        .map_err(Into::into)
    }

    pub(super) fn get_material(&self, id: i64) -> AppResult<Option<Material>> {
        let conn = self.connection()?;
        conn.query_row(
            r#"
            SELECT
                m.id,
                m.project_id,
                m.title,
                m.source_type,
                m.language,
                m.raw_content,
                m.created_at,
                ref.source,
                ref.problem_external_id,
                ref.problem_display_id,
                ref.problem_url_snapshot,
                ref.collection_title_snapshot,
                ref.problem_description_snapshot,
                ref.tags_json,
                ref.difficulty
            FROM materials m
            LEFT JOIN material_problem_ref ref ON ref.material_id = m.id
            WHERE m.id = ?
            "#,
            [id],
            map_material_row,
        )
        .optional()
        .map_err(Into::into)
    }
}

fn map_material_row(row: &Row<'_>) -> rusqlite::Result<Material> {
    let tags_json: Option<String> = row.get(13)?;
    let problem_tags = tags_json
        .and_then(|value| serde_json::from_str::<Vec<String>>(&value).ok())
        .unwrap_or_default();
    Ok(Material {
        id: row.get(0)?,
        project_id: row.get(1)?,
        title: row.get(2)?,
        source_type: row.get(3)?,
        language: row.get(4)?,
        raw_content: row.get(5)?,
        created_at: row.get(6)?,
        problem_source: row.get(7)?,
        problem_external_id: row.get(8)?,
        problem_display_id: row.get(9)?,
        problem_url: row.get(10)?,
        collection_title: row.get(11)?,
        problem_description: row.get(12)?,
        problem_tags,
        problem_difficulty: row.get(14)?,
    })
}

pub(super) fn ensure_material_title_available(
    conn: &Connection,
    title: &str,
    exclude_id: Option<i64>,
) -> AppResult<()> {
    let existing_title = if let Some(id) = exclude_id {
        conn.query_row(
            "SELECT title FROM materials WHERE lower(trim(title)) = lower(trim(?)) AND id <> ? LIMIT 1",
            params![title, id],
            |row| row.get::<_, String>(0),
        )
        .optional()?
    } else {
        conn.query_row(
            "SELECT title FROM materials WHERE lower(trim(title)) = lower(trim(?)) LIMIT 1",
            params![title],
            |row| row.get::<_, String>(0),
        )
        .optional()?
    };

    if let Some(existing_title) = existing_title {
        return Err(AppError::Validation(format!(
            "材料标题“{}”已存在，无法重复保存。",
            existing_title
        )));
    }

    Ok(())
}

fn ensure_problem_not_imported(
    conn: &Connection,
    source: &str,
    problem_external_id: &str,
) -> AppResult<()> {
    let existing = conn
        .query_row(
            r#"
            SELECT m.title
            FROM material_problem_ref ref
            JOIN materials m ON m.id = ref.material_id
            WHERE lower(trim(ref.source)) = lower(trim(?))
              AND lower(trim(ref.problem_external_id)) = lower(trim(?))
            LIMIT 1
            "#,
            params![source, problem_external_id],
            |row| row.get::<_, String>(0),
        )
        .optional()?;

    if let Some(existing_title) = existing {
        return Err(AppError::Validation(format!(
            "这道题已经作为材料“{}”导入过了，不能重复保存。",
            existing_title
        )));
    }

    Ok(())
}
