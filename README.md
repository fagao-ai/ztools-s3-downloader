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
- 通过 [Apache OpenDAL](https://opendal.apache.org/) 的 Node.js binding 读取对象
- 大文件流式下载，不把整个对象读进内存
- 下载进度、速度、取消、重名自动追加序号
- 下载完成后打开所在文件夹
- 保留最近 6 条下载记录
- 支持 AWS S3、MinIO、Cloudflare R2、阿里云 OSS 等 S3 兼容服务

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
├── scripts/package.mjs      # 一键打本地安装 zip
├── test/                    # 单元测试、UI 测试、集成测试
└── node_modules/            # 运行时必须一起打包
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

ZTools 本地导入只接受 `.zip` / `.zpx` 文件，因此需要把插件目录打成 zip，并且 **zip 必须包含 `node_modules`**。

```bash
npm install
npm run package
```

会同时生成：

- `s3-downloader-0.1.1.zip`
- `s3-downloader-0.1.1.zpx`（ZTools 原生安装格式，可直接双击安装）

macOS arm64 的 zip 当前约 24 MB。脚本会在临时目录里执行 `npm ci --omit=dev`，确保包内只包含运行时依赖。

然后打开 ZTools → 插件管理 → 导入本地插件，选择这个 zip。

> `opendal` 是原生 N-API 模块，macOS 和 Windows 的二进制不同。给另一个平台打包时，必须在那个平台上重新 `npm install`，不能直接复用它平台的 `node_modules`。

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

代价是 `opendal` 的原生二进制比较大（当前 macOS arm64 约 67 MB，zip 压缩后约 24 MB），并且不同平台要分别打包。

## 凭证安全

凭证当前保存在 ZTools 的本地插件数据库中（`dbStorage`），**没有加密**。请不要在共用电脑上保存生产密钥。如果需要更严格的安全策略，可以后续改成每次输入 Secret，或接入系统钥匙串。

## 发布说明

`ztools publish` 默认会忽略 `node_modules`，但这个插件运行时必需 OpenDAL 原生模块。因此：

- 个人使用 / 团队内分发：用上面的 zip 方式安装最稳。
- 发布到官方插件市场：需要先确认市场是否支持携带原生依赖；如果不支持，需要把 OpenDAL binding 放到市场允许的目录并调整加载路径，或者推动 ZTools 支持安装 npm 运行时依赖。

## License

插件代码可按 MIT 使用。`opendal` npm 包及其原生二进制遵循 Apache-2.0（并包含 MPL-2.0 第三方组件），分发时请保留 `node_modules/opendal` 和 `node_modules/@opendal/*` 中的 LICENSE / NOTICE 文件。
