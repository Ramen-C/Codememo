use super::*;

impl Database {
    pub fn analyze_material(
        &self,
        input: AnalyzeMaterialInput,
    ) -> AppResult<GeneratedClozeDraftBatch> {
        let settings = self.get_settings()?;
        let material = self
            .get_material(input.material_id)?
            .ok_or_else(|| AppError::Validation("未找到要分析的材料。".into()))?;
        let draft_batch = generate_cloze_drafts(
            material.id,
            &material.title,
            &material.language,
            &material.raw_content,
            AnalysisConfig {
                max_gaps: settings.default_gap_limit.clamp(1, 3) as usize,
                ..AnalysisConfig::default()
            },
        )?;

        let mut conn = self.connection()?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM memory_units WHERE material_id = ? AND unit_type = ?",
            params![material.id, UnitType::Cloze.as_db_value()],
        )?;
        tx.commit()?;

        Ok(draft_batch)
    }
}
