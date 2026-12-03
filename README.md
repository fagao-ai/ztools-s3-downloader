# ZTools S3 下载插件

给 [ZTools](https://github.com/ZToolsCenter/ZTools) 用的 S3 / S3 兼容对象存储下载插件。

下载页只保留三个输入：

1. 选择预先保存好的 **凭证**
2. 选择预先保存好的 **桶**
3. 填写 **object key**

点击下载后，文件会保存到系统下载目录（也可以在设置里改），并自动处理重名文件。

## 功能

- 凭证管理：Endpoint、Region、Access Key、Secret Key、Session Token、匿名访问、Path Style
- 桶管理：显示名称、bucket、可选 object key 前缀
- 通过 S3-only 的 [@fagao-ai/opendal-s3](https://github.com/fagao-ai/opendal-s3) Node binding 读取对象
- 大文件流式下载，不把整个对象读进内存
- 下载进度、速度、取消、重名自动追加序号
- 下载完成后打开所在文件夹
- 保留最近 6 条下载记录
- 支持 AWS S3、MinIO、Cloudflare R2、阿里云 OSS 等 S3 兼容服务

## 支持平台

- macOS Apple Silicon（arm64）
- macOS Intel（x64）
- Windows x64
- Linux x64

## 目录结构

```
s3-downloader/
├── plugin.json              # ZTools 插件配置
├── index.html               # 插件页面
├── styles.css               # 页面样式
├── app.js                   # 页面交互
├── preload.js               # 向页面注入 OpenDAL 下载能力
├── lib/
│   └── opendal-service.js   # 凭证映射、下载、错误处理
├── logo.png
├── package.json
├── build-plugin.sh           # 插件市场构建入口
├── scripts/package.mjs      # 一键打本地安装 zip
├── test/                    # 单元测试、UI 测试、集成测试
└── node_modules/            # 由依赖安装生成，不提交
```

## 开发

要求 Node.js >= 18。

```bash
npm install
npm run check
```

## 本地测试

单元测试和 UI 测试：

```bash
npm test
```

真实 S3 集成测试需要先启动一个 S3 兼容服务并准备对象，然后设置：

```bash
S3_TEST_ENDPOINT=http://127.0.0.1:9000 \
S3_TEST_ACCESS_KEY=minioadmin \
S3_TEST_SECRET_KEY=minioadmin \
S3_TEST_BUCKET=demo \
S3_TEST_KEY=folder/hello.txt \
npm test
```

没有设置这些环境变量时，集成测试会自动跳过。

## 本地安装

ZTools 本地导入只接受 `.zip` / `.zpx` 文件，因此需要把插件目录打成 zip，并且包内要包含生产依赖。

```bash
npm install
npm run package
```

会同时生成：

- `s3-downloader-0.1.2.zip`
- `s3-downloader-0.1.2.zpx`（ZTools 原生安装格式，可直接双击安装）

当前 zip 约 10 MB，包含 macOS、Windows、Linux 四个原生二进制。脚本会在临时目录里执行 `npm ci --omit=dev`，把多平台依赖一起打包。

然后打开 ZTools → 插件管理 → 导入本地插件，选择这个 zip。

> 本地打包会通过 jsDelivr 下载 `@fagao-ai/opendal-s3` 的多平台 tarball，安装包可直接在 macOS、Windows 和 Linux 上使用。

## OpenDAL 配置映射

`lib/opendal-service.js` 会把凭证转换成 OpenDAL 的 S3 options：

```js
const op = new Operator('s3', {
  bucket: 'my-bucket',
  region: 'us-east-1',
  endpoint: 'http://127.0.0.1:9000',
  access_key_id: '...',
  secret_access_key: '...',
  disable_config_load: 'true',
  enable_virtual_host_style: 'false'
})
```

说明：

- `disable_config_load: 'true'` 防止意外读取本机 `~/.aws` 配置，下载只用插件里保存的凭证。
- `enable_virtual_host_style: 'false'` 表示 Path Style，MinIO / R2 通常使用；AWS S3 通常关闭 Path Style。
- 匿名公开桶会设置 `allow_anonymous: 'true'` 和 `skip_signature: 'true'`。
- 桶配置里的前缀会在下载前拼到 object key 前面。

## 为什么用 OpenDAL

- 一套 `Operator` 配置兼容 S3、MinIO、R2、OSS 等实现，不用自己维护 SigV4 签名。
- `reader().createReadStream()` 提供流式读取，适合大文件。
- OpenDAL 原生模块使用 N-API，ZTools 的 Electron 运行时可以直接加载。

官方 `opendal` 预编译包包含全部后端，macOS 单平台约 67 MB。这里改用只编译 `services-s3` 的 `@fagao-ai/opendal-s3`，单平台二进制约 3–5 MB。

## 凭证安全

凭证当前保存在 ZTools 的本地插件数据库中（`dbStorage`），**没有加密**。请不要在共用电脑上保存生产密钥。如果需要更严格的安全策略，可以后续改成每次输入 Secret，或接入系统钥匙串。

## 发布说明

`ztools publish` 默认会忽略 `node_modules`，但插件市场 CI 会根据 `package.json` 安装生产依赖。因此：

- 个人使用 / 团队内分发：用上面的 zip 方式安装。
- 发布到官方插件市场：`build-plugin.sh` 会安装 `@fagao-ai/opendal-s3`，CI 再打包成约 10 MB 的全平台 zip。

## License

插件代码可按 MIT 使用。`@fagao-ai/opendal-s3` 及其原生二进制遵循 Apache-2.0（并包含 MPL-2.0 第三方组件），分发时请保留依赖包中的 LICENSE / NOTICE 文件。
