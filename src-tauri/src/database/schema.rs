use super::*;

impl Database {
    pub fn init(&self) -> AppResult<()> {
        let conn = self.connection()?;
        conn.execute_batch(
            r#"
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS projects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                primary_language TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS materials (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                source_type TEXT NOT NULL,
                language TEXT NOT NULL,
                raw_content TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS memory_units (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
                unit_type TEXT NOT NULL,
                title TEXT NOT NULL,
                prompt TEXT NOT NULL,
                answer TEXT NOT NULL,
                explanation TEXT NOT NULL DEFAULT '',
                code_snippet TEXT NOT NULL DEFAULT '',
                language TEXT NOT NULL DEFAULT '',
                hint TEXT NOT NULL DEFAULT '',
                tags_json TEXT NOT NULL DEFAULT '[]',
                gaps_json TEXT NOT NULL DEFAULT '[]',
                source_start_line INTEGER NOT NULL DEFAULT 1,
                source_end_line INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS review_cards (
                unit_id INTEGER PRIMARY KEY REFERENCES memory_units(id) ON DELETE CASCADE,
                due_at TEXT NOT NULL,
                last_review_at TEXT,
                stability REAL,
                difficulty REAL,
                reps INTEGER NOT NULL DEFAULT 0,
                lapses INTEGER NOT NULL DEFAULT 0,
                desired_retention REAL NOT NULL DEFAULT 0.9,
                card_state TEXT NOT NULL DEFAULT 'new',
                learning_step INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS review_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                unit_id INTEGER NOT NULL REFERENCES memory_units(id) ON DELETE CASCADE,
                reviewed_at TEXT NOT NULL,
                self_rating INTEGER NOT NULL,
                mapped_rating INTEGER NOT NULL,
                is_correct INTEGER NOT NULL,
                hint_count INTEGER NOT NULL,
                edit_count INTEGER NOT NULL,
                answer_revealed INTEGER NOT NULL,
                elapsed_seconds INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                daily_new_limit INTEGER NOT NULL DEFAULT 10,
                daily_review_limit INTEGER NOT NULL DEFAULT 100,
                next_day_start TEXT NOT NULL DEFAULT '00:00',
                learning_steps TEXT NOT NULL DEFAULT '1m 10m',
                relearning_steps TEXT NOT NULL DEFAULT '10m',
                desired_retention REAL NOT NULL DEFAULT 0.9,
                cache_ttl_hours INTEGER NOT NULL DEFAULT 24,
                prefer_cache INTEGER NOT NULL DEFAULT 1,
                auto_open_draft_after_analysis INTEGER NOT NULL DEFAULT 1,
                default_gap_limit INTEGER NOT NULL DEFAULT 3,
                analysis_window_min_lines INTEGER NOT NULL DEFAULT 8,
                analysis_window_max_lines INTEGER NOT NULL DEFAULT 20,
                fsrs_parameters_json TEXT,
                fsrs_last_optimized_at TEXT,
                fsrs_last_evaluated_at TEXT,
                fsrs_last_review_log_count INTEGER,
                fsrs_last_fsrs_item_count INTEGER,
                fsrs_last_long_term_review_count INTEGER,
                fsrs_last_active_log_loss REAL,
                fsrs_last_active_rmse_bins REAL,
                fsrs_last_default_log_loss REAL,
                fsrs_last_default_rmse_bins REAL
            );

            CREATE TABLE IF NOT EXISTS source_collection_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT,
                payload_json TEXT NOT NULL,
                fetched_at TEXT NOT NULL,
                UNIQUE(source, external_id)
            );

            CREATE TABLE IF NOT EXISTS source_problem_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                collection_external_id TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                fetched_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS source_problem_detail_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT,
                payload_json TEXT NOT NULL,
                fetched_at TEXT NOT NULL,
                UNIQUE(source, external_id)
            );

            CREATE TABLE IF NOT EXISTS material_problem_ref (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
                source TEXT NOT NULL,
                problem_external_id TEXT NOT NULL,
                problem_display_id TEXT,
                problem_title_snapshot TEXT NOT NULL,
                problem_url_snapshot TEXT,
                collection_external_id TEXT,
                collection_title_snapshot TEXT,
                problem_description_snapshot TEXT,
                tags_json TEXT NOT NULL DEFAULT '[]',
                difficulty TEXT,
                created_at TEXT NOT NULL,
                UNIQUE(material_id)
            );

            CREATE INDEX IF NOT EXISTS idx_materials_project_created_at
            ON materials(project_id, created_at DESC);

            CREATE INDEX IF NOT EXISTS idx_memory_units_project_unit_type_updated_at
            ON memory_units(project_id, unit_type, updated_at DESC);

            CREATE INDEX IF NOT EXISTS idx_memory_units_material_id
            ON memory_units(material_id);

            CREATE INDEX IF NOT EXISTS idx_review_cards_due_at_card_state
            ON review_cards(due_at, card_state);

            CREATE INDEX IF NOT EXISTS idx_review_logs_unit_reviewed_at_id
            ON review_logs(unit_id, reviewed_at DESC, id DESC);

            CREATE INDEX IF NOT EXISTS idx_review_logs_reviewed_at
            ON review_logs(reviewed_at);

            CREATE INDEX IF NOT EXISTS idx_source_problem_cache_source_collection_title
            ON source_problem_cache(source, collection_external_id, title COLLATE NOCASE);
            "#,
        )?;
        add_column_if_missing(
            &conn,
            "review_cards",
            "card_state TEXT NOT NULL DEFAULT 'new'",
        )?;
        add_column_if_missing(
            &conn,
            "review_cards",
            "learning_step INTEGER NOT NULL DEFAULT 0",
        )?;
        add_column_if_missing(
            &conn,
            "memory_units",
            "gaps_json TEXT NOT NULL DEFAULT '[]'",
        )?;
        add_column_if_missing(
            &conn,
            "memory_units",
            "source_start_line INTEGER NOT NULL DEFAULT 1",
        )?;
        add_column_if_missing(
            &conn,
            "memory_units",
            "source_end_line INTEGER NOT NULL DEFAULT 1",
        )?;
        add_column_if_missing(
            &conn,
            "material_problem_ref",
            "problem_description_snapshot TEXT",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "next_day_start TEXT NOT NULL DEFAULT '00:00'",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "learning_steps TEXT NOT NULL DEFAULT '1m 10m'",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "relearning_steps TEXT NOT NULL DEFAULT '10m'",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "desired_retention REAL NOT NULL DEFAULT 0.9",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "cache_ttl_hours INTEGER NOT NULL DEFAULT 24",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "prefer_cache INTEGER NOT NULL DEFAULT 1",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "auto_open_draft_after_analysis INTEGER NOT NULL DEFAULT 1",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "default_gap_limit INTEGER NOT NULL DEFAULT 3",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "analysis_window_min_lines INTEGER NOT NULL DEFAULT 8",
        )?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "analysis_window_max_lines INTEGER NOT NULL DEFAULT 20",
        )?;
        add_column_if_missing(&conn, "app_settings", "fsrs_parameters_json TEXT")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_optimized_at TEXT")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_evaluated_at TEXT")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_review_log_count INTEGER")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_fsrs_item_count INTEGER")?;
        add_column_if_missing(
            &conn,
            "app_settings",
            "fsrs_last_long_term_review_count INTEGER",
        )?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_active_log_loss REAL")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_active_rmse_bins REAL")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_default_log_loss REAL")?;
        add_column_if_missing(&conn, "app_settings", "fsrs_last_default_rmse_bins REAL")?;
        conn.execute(
            r#"
            INSERT INTO app_settings (
                id,
                daily_new_limit,
                daily_review_limit,
                next_day_start,
                learning_steps,
                relearning_steps,
                desired_retention,
                cache_ttl_hours,
                prefer_cache,
                auto_open_draft_after_analysis,
                default_gap_limit,
                analysis_window_min_lines,
                analysis_window_max_lines,
                fsrs_parameters_json,
                fsrs_last_optimized_at,
                fsrs_last_evaluated_at,
                fsrs_last_review_log_count,
                fsrs_last_fsrs_item_count,
                fsrs_last_long_term_review_count,
                fsrs_last_active_log_loss,
                fsrs_last_active_rmse_bins,
                fsrs_last_default_log_loss,
                fsrs_last_default_rmse_bins
            )
            VALUES (1, 10, 100, '00:00', '1m 10m', '10m', 0.9, 24, 1, 1, 3, 8, 20, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)
            ON CONFLICT(id) DO NOTHING
            "#,
            [],
        )?;
        conn.execute(
            "UPDATE review_cards SET card_state = 'review' WHERE reps > 0 AND card_state = 'new'",
            [],
        )?;
        Ok(())
    }
}

fn add_column_if_missing(conn: &Connection, table: &str, column_definition: &str) -> AppResult<()> {
    let column_name = column_definition
        .split_whitespace()
        .next()
        .ok_or_else(|| AppError::Validation("无效的列定义。".into()))?;
    let mut stmt = conn.prepare(&format!("PRAGMA table_info({table})"))?;
    let rows = stmt.query_map([], |row| row.get::<_, String>(1))?;
    let existing_columns = rows.collect::<Result<Vec<_>, _>>()?;
    if existing_columns.iter().any(|name| name == column_name) {
        return Ok(());
    }

    conn.execute(
        &format!("ALTER TABLE {table} ADD COLUMN {column_definition}"),
        [],
    )?;
    Ok(())
}
