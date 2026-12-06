-- v1.12 条目季度迁移史：跨季续播条目随最新放送期迁移季度时，记录「原属季度 / 迁入季度 / 调整时间」
-- 结构：[{ from, to, fromLabel, toLabel, at, batch }]

SET NAMES utf8mb4;

ALTER TABLE subject ADD COLUMN season_history JSON NULL COMMENT '季度迁移史' AFTER season_id;
