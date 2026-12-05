-- DimLens initial schema
-- Target: MariaDB 10.11+ / MySQL 8.0+, InnoDB, utf8mb4_unicode_ci
-- Generated from docs/数据库与入库表单设计.md

SET NAMES utf8mb4;

CREATE TABLE season (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  year SMALLINT UNSIGNED NOT NULL,
  quarter TINYINT UNSIGNED NOT NULL COMMENT '1=冬 2=春 3=夏 4=秋',
  label VARCHAR(16) NOT NULL COMMENT '如 2026 秋',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_season_year_quarter (year, quarter)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  medium ENUM('tv','movie','ova','ona','special','other') NOT NULL DEFAULT 'tv',
  name VARCHAR(255) NOT NULL COMMENT '原文名',
  name_cn VARCHAR(255) NULL,
  summary TEXT NULL,
  date DATE NULL COMMENT '放送开始日期',
  platform VARCHAR(64) NULL,
  eps SMALLINT UNSIGNED NULL,
  total_episodes SMALLINT UNSIGNED NULL,
  images JSON NULL COMMENT 'Bangumi 图片集 large/common/medium/small/grid',
  cover_url VARCHAR(512) NULL COMMENT '自有对象存储的竖版海报 URL',
  hero_url VARCHAR(512) NULL COMMENT '自有对象存储的横版头图 URL',
  rating_score DECIMAL(3,1) NULL,
  rating_total INT UNSIGNED NOT NULL DEFAULT 0,
  rating_rank INT UNSIGNED NULL,
  rating_count JSON NULL COMMENT '1-10 分人数',
  collection JSON NULL COMMENT '想看/在看/看过/搁置/抛弃',
  season_id BIGINT UNSIGNED NULL,
  air_weekday TINYINT UNSIGNED NULL COMMENT '1=周一 ... 7=周日',
  air_time TIME NULL,
  air_timezone VARCHAR(32) NOT NULL DEFAULT 'Asia/Tokyo' COMMENT '放送时间时区',
  nsfw TINYINT(1) NOT NULL DEFAULT 0,
  data_status ENUM('draft','reviewing','published','hidden') NOT NULL DEFAULT 'draft',
  synced_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_subject_slug (slug),
  KEY idx_subject_season (season_id),
  KEY idx_subject_weekday (air_weekday),
  KEY idx_subject_date (date),
  KEY idx_subject_rating (rating_score),
  FULLTEXT KEY ft_subject_search (name, name_cn, summary),
  CONSTRAINT fk_subject_season FOREIGN KEY (season_id) REFERENCES season (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject_alias (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  alias VARCHAR(191) NOT NULL,
  lang VARCHAR(16) NULL COMMENT 'ja/zh/en',
  source ENUM('bangumi','ai','manual','import') NOT NULL DEFAULT 'manual',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_alias_subject (subject_id, alias),
  KEY idx_alias_text (alias),
  CONSTRAINT fk_alias_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject_infobox (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  `key` VARCHAR(191) NOT NULL,
  value JSON NULL,
  sort INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_infobox_subject_key (subject_id, `key`),
  CONSTRAINT fk_infobox_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject_tag (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(64) NOT NULL,
  count INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tag_subject_name (subject_id, name),
  KEY idx_tag_name (name),
  CONSTRAINT fk_tag_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE episode (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  type ENUM('main','sp','op','ed') NOT NULL DEFAULT 'main',
  sort DECIMAL(6,1) NOT NULL,
  ep DECIMAL(6,1) NULL,
  name VARCHAR(255) NULL,
  name_cn VARCHAR(255) NULL,
  airdate DATE NULL,
  duration INT UNSIGNED NULL COMMENT '秒',
  description TEXT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_episode_sort (subject_id, type, sort),
  CONSTRAINT fk_episode_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE external_id_map (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type ENUM('subject','person','character','episode') NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  source VARCHAR(32) NOT NULL COMMENT 'bangumi / bilibili / youtube',
  external_id VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_external (source, entity_type, external_id),
  KEY idx_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE person (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  type ENUM('person','company') NOT NULL DEFAULT 'person',
  career JSON NULL COMMENT '职业数组',
  images JSON NULL,
  summary TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_person_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject_person (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  person_id BIGINT UNSIGNED NOT NULL,
  relation VARCHAR(64) NOT NULL COMMENT '导演/脚本/动画制作等',
  eps JSON NULL COMMENT '负责集数',
  sort INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_subject_person (subject_id, person_id, relation),
  KEY idx_person (person_id),
  CONSTRAINT fk_sp_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_sp_person FOREIGN KEY (person_id) REFERENCES person (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `character` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  images JSON NULL,
  summary TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_character_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject_character (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NOT NULL,
  role ENUM('main','support','background') NOT NULL DEFAULT 'support',
  sort INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_subject_character (subject_id, character_id),
  KEY idx_character (character_id),
  CONSTRAINT fk_sc_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_sc_character FOREIGN KEY (character_id) REFERENCES `character` (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE character_actor (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  character_id BIGINT UNSIGNED NOT NULL,
  person_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_actor (character_id, person_id, subject_id),
  KEY idx_person (person_id),
  CONSTRAINT fk_ca_character FOREIGN KEY (character_id) REFERENCES `character` (id) ON DELETE CASCADE,
  CONSTRAINT fk_ca_person FOREIGN KEY (person_id) REFERENCES person (id) ON DELETE CASCADE,
  CONSTRAINT fk_ca_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE subject_relation (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  related_subject_id BIGINT UNSIGNED NOT NULL,
  relation VARCHAR(64) NOT NULL COMMENT '续集/前传/系列/番外篇等',
  relation_group ENUM('MAIN','BRANCH','ADAPTATION','OTHER') NOT NULL DEFAULT 'OTHER',
  source ENUM('bangumi','manual','import') NOT NULL DEFAULT 'bangumi',
  sort INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_relation (subject_id, related_subject_id, relation),
  KEY idx_related (related_subject_id),
  CONSTRAINT fk_rel_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_rel_related FOREIGN KEY (related_subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE franchise (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  cover_subject_id BIGINT UNSIGNED NULL,
  source ENUM('auto','manual') NOT NULL DEFAULT 'auto',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_franchise_slug (slug),
  CONSTRAINT fk_franchise_cover FOREIGN KEY (cover_subject_id) REFERENCES subject (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE franchise_subject (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  franchise_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  season_no SMALLINT UNSIGNED NULL COMMENT '第几部正传；分割放送不变',
  part_no SMALLINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '同一季的第几个部分',
  entry_type ENUM('tv','movie','ova','ona','special','spinoff') NOT NULL DEFAULT 'tv',
  timeline_order INT NOT NULL DEFAULT 0,
  release_order INT NOT NULL DEFAULT 0,
  is_main TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uk_franchise_subject (franchise_id, subject_id),
  KEY idx_fs_subject (subject_id),
  CONSTRAINT fk_fs_franchise FOREIGN KEY (franchise_id) REFERENCES franchise (id) ON DELETE CASCADE,
  CONSTRAINT fk_fs_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pv (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NOT NULL,
  type ENUM('pv','teaser','cm','ncop','nced','interview','special','other') NOT NULL DEFAULT 'pv',
  sequence_no SMALLINT UNSIGNED NULL COMMENT 'PV1 / PV2 / CM1 等序号',
  label VARCHAR(64) NULL COMMENT 'PV1 / 第2弾PV / NCOP 等展示标签',
  version VARCHAR(32) NULL COMMENT 'TV size / full / creditless',
  episode_id BIGINT UNSIGNED NULL COMMENT 'NCOP / NCED 可关联具体话',
  source ENUM('bilibili','youtube') NOT NULL DEFAULT 'bilibili',
  video_id VARCHAR(64) NOT NULL COMMENT 'BV 号或 YouTube ID',
  url VARCHAR(512) NULL,
  uploader_mid BIGINT UNSIGNED NULL,
  uploader_name VARCHAR(128) NULL,
  lang VARCHAR(16) NULL,
  status ENUM('candidate','confirmed','rejected') NOT NULL DEFAULT 'candidate',
  matched_by ENUM('auto','manual') NOT NULL DEFAULT 'auto',
  match_score DECIMAL(4,3) NULL,
  match_key VARCHAR(191) NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0 COMMENT '仅 pv / teaser 可设主 PV',
  published_at DATETIME NULL,
  duration INT UNSIGNED NULL COMMENT '秒',
  sort INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_pv_video (subject_id, source, video_id),
  KEY idx_pv_subject_type (subject_id, type, sort),
  KEY idx_pv_subject_status (subject_id, status),
  KEY idx_pv_episode (episode_id),
  CONSTRAINT fk_pv_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_pv_episode FOREIGN KEY (episode_id) REFERENCES episode (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE bilibili_uploader (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  mid BIGINT UNSIGNED NOT NULL,
  name VARCHAR(128) NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  last_bvid VARCHAR(32) NULL COMMENT '增量抓取游标：最后处理的 BV 号',
  last_pubdate DATETIME NULL COMMENT '增量抓取游标：最后投稿时间',
  last_synced_at DATETIME NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_uploader_mid (mid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE import_batch (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  season_id BIGINT UNSIGNED NULL,
  filename VARCHAR(255) NULL,
  source ENUM('ai','manual','mixed') NOT NULL DEFAULT 'ai',
  status ENUM('created','staged','validating','reviewing','imported','failed','rolled_back') NOT NULL DEFAULT 'created',
  total_rows INT UNSIGNED NOT NULL DEFAULT 0,
  success_rows INT UNSIGNED NOT NULL DEFAULT 0,
  skipped_rows INT UNSIGNED NOT NULL DEFAULT 0,
  failed_rows INT UNSIGNED NOT NULL DEFAULT 0,
  stats JSON NULL,
  operator VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_batch_season (season_id),
  KEY idx_batch_status (status),
  CONSTRAINT fk_batch_season FOREIGN KEY (season_id) REFERENCES season (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE import_staging (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id BIGINT UNSIGNED NOT NULL,
  row_no INT UNSIGNED NOT NULL,
  raw_row JSON NOT NULL,
  normalized JSON NULL,
  status ENUM('pending','valid','invalid','imported','skipped') NOT NULL DEFAULT 'pending',
  subject_id BIGINT UNSIGNED NULL COMMENT '提升后的条目 ID',
  match_score DECIMAL(4,3) NULL COMMENT '自动匹配置信度',
  match_note VARCHAR(255) NULL COMMENT '建议匹配 / 歧义说明',
  errors JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_staging_row (batch_id, row_no),
  KEY idx_staging_status (status),
  KEY idx_staging_subject (subject_id),
  CONSTRAINT fk_staging_batch FOREIGN KEY (batch_id) REFERENCES import_batch (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE raw_import (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source VARCHAR(32) NOT NULL COMMENT 'bangumi / bilibili',
  external_id VARCHAR(64) NULL,
  payload JSON NOT NULL,
  fetched_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_raw_source (source, external_id),
  KEY idx_raw_time (fetched_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rating_snapshot (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id BIGINT UNSIGNED NOT NULL,
  score DECIMAL(3,1) NULL,
  total INT UNSIGNED NOT NULL DEFAULT 0,
  count JSON NULL,
  collected_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_rating_subject_time (subject_id, collected_at),
  CONSTRAINT fk_rating_subject FOREIGN KEY (subject_id) REFERENCES subject (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE field_override (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type ENUM('subject','person','character','franchise') NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  field_name VARCHAR(64) NOT NULL,
  value JSON NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 1,
  operator VARCHAR(64) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_override_field (entity_type, entity_id, field_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE change_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type VARCHAR(32) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  action ENUM('create','update','delete','lock','promote','rollback') NOT NULL,
  diff JSON NULL,
  batch_id BIGINT UNSIGNED NULL COMMENT '关联导入批次，便于回滚',
  operator VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_change_entity (entity_type, entity_id),
  KEY idx_change_batch (batch_id),
  KEY idx_change_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sync_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  job_name VARCHAR(64) NOT NULL COMMENT 'bangumi_rating / calendar / bilibili_pv 等',
  target_type VARCHAR(32) NULL,
  target_id BIGINT UNSIGNED NULL,
  status ENUM('running','success','failed') NOT NULL DEFAULT 'running',
  message TEXT NULL,
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_sync_job_time (job_name, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
