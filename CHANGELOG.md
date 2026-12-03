# Changelog

## 0.1.2 - 2026-12-03

- 改用独立发布的 `@fagao-ai/opendal-s3` S3-only Node 包
- 支持 macOS Apple Silicon/Intel、Windows x64、Linux x64
- 同一个安装包包含四个平台二进制，约 9.5 MB

## 0.1.1 - 2026-12-01

- 界面移除底层存储组件名称和运行环境信息
- 下载页标题改为 S3 / S3 兼容存储下载器
- 增加插件市场构建入口，首发支持 macOS Apple Silicon

## 0.1.0 - 2026-11-30

- 首次实现：通过 OpenDAL 下载 S3 / S3 兼容对象存储文件
- 增加凭证管理、桶管理、object key 前缀、进度与取消
- 增加最近下载和下载目录设置
