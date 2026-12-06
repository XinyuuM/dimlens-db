-- v1.10 博文表：站点博文栏目（结构同研究博文，一步到位含封面图），规格见 docs/功能设计文档.md §7.8 / §8.14

SET NAMES utf8mb4;

CREATE TABLE blog_post (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(191) NOT NULL,
  title VARCHAR(191) NOT NULL,
  content_md MEDIUMTEXT NOT NULL COMMENT 'Markdown 正文',
  cover_url VARCHAR(1024) NULL COMMENT '封面图 URL（可选，外链或站内路径）',
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME(3) NULL COMMENT '首次发布时间',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_blog_post_slug (slug),
  KEY idx_blog_post_status (status, published_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
