---
comments: false
hide:
  - statistics
---

# 课程目录

每门课程独立聚合为一个目录，内部固定包含：

- `notes/`：按章节组织的课堂笔记与复习提纲
- `exams/`：历年真题汇总表、在线 PDF 预览、打包下载与文字版解析

## 课程列表

| 课程名称 | 分类 | 学期 | 笔记 | 历年题 | 状态 |
| :--- | :--- | :--- | :---: | :---: | :---: |
| [示例课程（模板演示）](example-course/index.md) | 模板演示 | 2024 秋 | [查看笔记](example-course/notes/index.md) | [历年题库](example-course/exams/index.md) | 示例 |

!!! tip "如何新增一门课程？"
    1. 复制 `docs/courses/example-course/` 文件夹并重命名为课程英文简称（例如 `docs/courses/data-structures/`）。
    2. 参照 [课程主页模板](../guides/course-index.md) 填写课程信息。
    3. 在 `mkdocs.yml` 的 `nav:` 中注册新课程，并更新本页的课程总表。
