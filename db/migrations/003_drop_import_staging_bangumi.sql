-- 旧实现残留列清理：import_staging.bangumi（v1.2 规格的匹配建议改用 match_score / match_note 承载）

SET NAMES utf8mb4;

ALTER TABLE import_staging DROP COLUMN bangumi;
