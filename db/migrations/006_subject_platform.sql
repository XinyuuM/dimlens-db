-- v1.11 subject.platform 加宽：收集表的长平台串（如「TOKYO MX / とちぎテレビ / … / 巴哈姆特動漫瘋」合计超 64 字符）放不进 VARCHAR(64)

SET NAMES utf8mb4;

ALTER TABLE subject MODIFY platform VARCHAR(255) NULL COMMENT '放送平台';
