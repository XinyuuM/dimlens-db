-- v1.6 研究博文表：数据研究与方法论长文（结构同公告，status 复用 draft/published 语义），规格见 docs/功能设计文档.md §7.7 / §8.13

SET NAMES utf8mb4;

CREATE TABLE research_post (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  title VARCHAR(191) NOT NULL,
  content_md MEDIUMTEXT NOT NULL COMMENT 'Markdown 正文',
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME(3) NULL COMMENT '首次发布时间',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_research_post_slug (slug),
  KEY idx_research_post_status (status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
