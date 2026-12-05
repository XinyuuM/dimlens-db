-- M2② Bangumi 匹配与补全
-- 暂存行记录 Bangumi 匹配状态与补全字段：
--   { matched, bgm_id, bgm_name, bgm_name_cn, bgm_image, bgm_date, bgm_eps,
--     by(id|search|manual), score, matched_at, completed_at,
--     fills: { name_cn, cover_url, summary, date, air_weekday, total_episodes,
--              website, studios, rating_score, rating_total, rating_rank,
--              rating_count, collection },
--     suggestion: { id, name, name_cn, image, date, score }, error }
-- 提升入库（后续里程碑）按 fills 合并写入 subject，人工锁定字段不覆盖。

ALTER TABLE import_staging
  ADD COLUMN bangumi JSON NULL COMMENT 'Bangumi 匹配状态与补全数据' AFTER match_note;
