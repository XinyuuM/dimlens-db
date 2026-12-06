-- v1.9 研究博文封面图：首页 banner（16:9 大图）与方形卡片（1:1 方图）展示，规格见 docs/功能设计文档.md §7.7 / §8.13

SET NAMES utf8mb4;

ALTER TABLE research_post
  ADD COLUMN cover_url VARCHAR(1024) NULL COMMENT '封面图 URL（可选，外链或站内路径）' AFTER content_md;
