use super::*;

impl Database {
    pub fn list_source_collections(
        &self,
        source: &str,
        force_refresh: bool,
    ) -> AppResult<Vec<ImportCollection>> {
        let source = ProblemSource::parse(source)?;
        if !capabilities_for(source).supports_collection_import {
            return Ok(vec![]);
        }
        let settings = self.get_settings()?;

        if !force_refresh && settings.prefer_cache {
            if let Some(cached) = self.read_collection_cache(source, settings.cache_ttl_hours)? {
                return Ok(cached);
            }
        }

        let collections = list_collections_remote(source)?;
        self.write_collection_cache(source, &collections)?;
        Ok(collections)
    }

    pub fn list_collection_problems(
        &self,
        source: &str,
        collection_id: &str,
        force_refresh: bool,
    ) -> AppResult<Vec<ProblemBrief>> {
        let source = ProblemSource::parse(source)?;
        if !capabilities_for(source).supports_collection_import {
            return Err(AppError::Validation("当前来源暂不支持题单导入。".into()));
        }
        let settings = self.get_settings()?;

        if !force_refresh && settings.prefer_cache {
            if let Some(cached) =
                self.read_problem_cache(source, collection_id, settings.cache_ttl_hours)?
            {
                return Ok(cached);
            }
        }

        let problems = list_collection_problems_remote(source, collection_id)?;
        self.write_problem_cache(source, collection_id, &problems)?;
        Ok(problems)
    }

    pub fn fetch_problem_detail(
        &self,
        source: &str,
        key: &str,
        force_refresh: bool,
    ) -> AppResult<ProblemDetail> {
        let source = ProblemSource::parse(source)?;
        let cache_key = normalized_problem_cache_key(source, key);
        let settings = self.get_settings()?;
        if !force_refresh && settings.prefer_cache {
            if let Some(cached) =
                self.read_problem_detail_cache(source, &cache_key, settings.cache_ttl_hours)?
            {
                return Ok(cached);
            }
        }

        let detail = fetch_problem_detail_remote(source, key)?;
        self.write_problem_detail_cache(source, &detail)?;
        Ok(detail)
    }

    fn read_collection_cache(
        &self,
        source: ProblemSource,
        max_age_hours: i64,
    ) -> AppResult<Option<Vec<ImportCollection>>> {
        let conn = self.connection()?;
        let mut stmt = conn.prepare(
            r#"
            SELECT payload_json, fetched_at
            FROM source_collection_cache
            WHERE source = ?
            ORDER BY title COLLATE NOCASE ASC
            "#,
        )?;
        let rows = stmt
            .query_map([source.as_str()], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        if rows.is_empty() {
            return Ok(None);
        }
        let fetched_at = parse_utc(&rows[0].1)?;
        if !is_cache_fresh(fetched_at, max_age_hours) {
            return Ok(None);
        }
        let collections = rows
            .into_iter()
            .map(|(payload, _)| serde_json::from_str::<ImportCollection>(&payload))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(Some(collections))
    }

    fn write_collection_cache(
        &self,
        source: ProblemSource,
        collections: &[ImportCollection],
    ) -> AppResult<()> {
        let mut conn = self.connection()?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM source_collection_cache WHERE source = ?",
            [source.as_str()],
        )?;
        let now = now_string();
        for collection in collections {
            tx.execute(
                r#"
                INSERT INTO source_collection_cache (source, external_id, title, url, payload_json, fetched_at)
                VALUES (?, ?, ?, ?, ?, ?)
                "#,
                params![
                    source.as_str(),
                    collection.external_id,
                    collection.title,
                    collection.url,
                    serde_json::to_string(collection)?,
                    now
                ],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    fn read_problem_cache(
        &self,
        source: ProblemSource,
        collection_id: &str,
        max_age_hours: i64,
    ) -> AppResult<Option<Vec<ProblemBrief>>> {
        let conn = self.connection()?;
        let mut stmt = conn.prepare(
            r#"
            SELECT payload_json, fetched_at
            FROM source_problem_cache
            WHERE source = ? AND collection_external_id = ?
            ORDER BY title COLLATE NOCASE ASC
            "#,
        )?;
        let rows = stmt
            .query_map(params![source.as_str(), collection_id], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        if rows.is_empty() {
            return Ok(None);
        }
        let fetched_at = parse_utc(&rows[0].1)?;
        if !is_cache_fresh(fetched_at, max_age_hours) {
            return Ok(None);
        }
        let problems = rows
            .into_iter()
            .map(|(payload, _)| serde_json::from_str::<ProblemBrief>(&payload))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(Some(problems))
    }

    fn write_problem_cache(
        &self,
        source: ProblemSource,
        collection_id: &str,
        problems: &[ProblemBrief],
    ) -> AppResult<()> {
        let mut conn = self.connection()?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM source_problem_cache WHERE source = ? AND collection_external_id = ?",
            params![source.as_str(), collection_id],
        )?;
        let now = now_string();
        for problem in problems {
            tx.execute(
                r#"
                INSERT INTO source_problem_cache (
                    source,
                    collection_external_id,
                    external_id,
                    title,
                    payload_json,
                    fetched_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                "#,
                params![
                    source.as_str(),
                    collection_id,
                    problem.external_id,
                    problem.title,
                    serde_json::to_string(problem)?,
                    now
                ],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    fn read_problem_detail_cache(
        &self,
        source: ProblemSource,
        external_id: &str,
        max_age_hours: i64,
    ) -> AppResult<Option<ProblemDetail>> {
        let conn = self.connection()?;
        let row = conn
            .query_row(
                r#"
                SELECT payload_json, fetched_at
                FROM source_problem_detail_cache
                WHERE source = ? AND external_id = ?
                "#,
                params![source.as_str(), external_id],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
            )
            .optional()?;
        let Some((payload, fetched_at)) = row else {
            return Ok(None);
        };
        if !is_cache_fresh(parse_utc(&fetched_at)?, max_age_hours) {
            return Ok(None);
        }
        Ok(Some(serde_json::from_str::<ProblemDetail>(&payload)?))
    }

    fn write_problem_detail_cache(
        &self,
        source: ProblemSource,
        detail: &ProblemDetail,
    ) -> AppResult<()> {
        let conn = self.connection()?;
        conn.execute(
            r#"
            INSERT INTO source_problem_detail_cache (source, external_id, title, url, payload_json, fetched_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(source, external_id) DO UPDATE SET
                title = excluded.title,
                url = excluded.url,
                payload_json = excluded.payload_json,
                fetched_at = excluded.fetched_at
            "#,
            params![
                source.as_str(),
                detail.external_id,
                detail.title,
                detail.url,
                serde_json::to_string(detail)?,
                now_string()
            ],
        )?;
        Ok(())
    }
}
