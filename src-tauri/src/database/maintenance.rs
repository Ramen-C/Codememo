use super::*;

impl Database {
    pub fn purge_legacy_demo_data(&self) -> AppResult<()> {
        let conn = self.connection()?;
        conn.execute(
            r#"
            DELETE FROM projects
            WHERE name = ?
              AND primary_language = ?
              AND description = ?
            "#,
            params![
                "程序设计复习演示",
                "C++ / Python",
                "内置的演示项目，覆盖模板记忆、输出预测和错题复盘三类典型场景。"
            ],
        )?;
        Ok(())
    }

    pub fn database_path(&self) -> String {
        self.path.display().to_string()
    }

    pub fn export_database_backup(&self) -> AppResult<String> {
        let backup_dir = self
            .path
            .parent()
            .ok_or_else(|| AppError::Validation("无法定位数据库目录。".into()))?
            .join("backups");
        std::fs::create_dir_all(&backup_dir)?;

        let filename = format!(
            "codememo-backup-{}.sqlite3",
            Local::now().format("%Y%m%d-%H%M%S")
        );
        let backup_path = backup_dir.join(filename);
        std::fs::copy(&self.path, &backup_path)?;

        Ok(backup_path.display().to_string())
    }

    pub fn restore_database_backup(&self, backup_path: &str) -> AppResult<String> {
        validate_non_empty("备份路径", backup_path)?;

        let backup_path = PathBuf::from(backup_path.trim());
        if !backup_path.exists() {
            return Err(AppError::Validation("指定的备份文件不存在。".into()));
        }
        if !backup_path.is_file() {
            return Err(AppError::Validation("指定的备份路径不是文件。".into()));
        }

        std::fs::copy(&backup_path, &self.path)?;
        self.init()?;
        self.purge_legacy_demo_data()?;

        Ok(self.database_path())
    }

    pub fn clear_import_caches(&self) -> AppResult<ImportCacheClearResult> {
        let conn = self.connection()?;
        let collections = conn.execute("DELETE FROM source_collection_cache", [])? as i64;
        let problems = conn.execute("DELETE FROM source_problem_cache", [])? as i64;
        let details = conn.execute("DELETE FROM source_problem_detail_cache", [])? as i64;

        Ok(ImportCacheClearResult {
            collections,
            problems,
            details,
        })
    }
}
