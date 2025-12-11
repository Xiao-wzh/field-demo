# 部署指南

## 环境准备

### 前置条件

1. **Node.js 环境**
   - 版本: 14.16.0 或更高
   - 验证: `node --version`

2. **npm 包管理器**
   - 版本: 6.14.18 或更高
   - 验证: `npm --version`

3. **飞书账户**
   - 多维表格访问权限
   - 字段捷径开发助手安装

4. **火山引擎 TOS**
   - 已创建桶: `sexyspecies-ai-image`
   - 访问密钥: AK/SK
   - 桶权限: 公共读（用于生成直链）

## 本地开发流程

### 1. 克隆或初始化项目

```bash
# 如果是新项目
git clone <repo-url>
cd field-demo

# 或者使用现有项目
cd /path/to/field-demo
```

### 2. 安装依赖

```bash
npm install
```

**预期输出**:
```
added 741 packages from 607 contributors in ~30s
```

### 3. 启动本地开发服务

```bash
npm run start
```

**预期输出**:
```
Server running at http://localhost:8080
```

**保持此终端运行**，不要关闭。

### 4. 在飞书中配置调试

#### 4.1 打开字段捷径调试助手

1. 打开飞书多维表格
2. 在侧边栏搜索"字段捷径调试助手"
3. 如果未安装，在插件市场中搜索并安装
4. 点击打开面板

#### 4.2 配置调试字段

1. 在调试助手中，点击"打开面板"
2. 选择本插件（九宫格裁剪）
3. 在表单中：
   - **源图片**: 选择一个包含九宫格图片的附件字段
   - **TOS区域**: 选择 `cn-beijing`（或其他区域）
4. 点击"保存"创建调试字段

#### 4.3 运行调试

1. 在多维表格中，找到新创建的调试字段
2. 点击该字段的"调试"按钮
3. 等待执行完成（通常 1-3 秒）
4. 查看返回的 ZIP 文件链接

### 5. 查看日志

如果遇到问题，查看详细日志：

1. 在字段捷径调试助手中找到本插件
2. 点击"查看日志"
3. 输入表格 ID 和时间范围
4. 查看 `console.log` 输出的调试信息

## 构建和打包

### 构建项目

```bash
npm run build
```

**输出**:
- `output/private/build/index.js` - 编译后的代码

### 打包发布

```bash
npm run pack
```

**输出**:
- `output/output.zip` - 可上传到飞书的发布包

## 上线部署

### 步骤 1: 准备发布包

```bash
npm run pack
```

### 步骤 2: 上传到飞书

1. 访问飞书字段捷径市场
2. 点击"发布新插件"
3. 上传 `output/output.zip`
4. 填写以下信息：
   - **插件名称**: 九宫格图片裁剪
   - **描述**: 将九宫格图片自动裁剪成9张，打包成ZIP下载
   - **图标**: 选择合适的图标
   - **分类**: 图片处理
   - **使用说明**: 见下方

### 步骤 3: 配置使用说明

```markdown
## 使用说明

### 功能
将九宫格图片（3×3网格）自动裁剪成9张独立的图片，打包成ZIP文件。

### 使用步骤
1. 在表单中选择包含九宫格图片的附件字段
2. 选择 TOS 区域（默认北京）
3. 点击运行
4. 等待完成，获得 ZIP 下载链接

### 图片要求
- 格式: PNG, JPG, GIF 等常见格式
- 尺寸: 建议最小 300×300 像素
- 最佳: 正方形或长宽能被3整除的图片

### 输出
- 文件名: grid-crop-{timestamp}.zip
- 包含: 9张 PNG 图片（3×3网格）
- 大小: 通常 < 10MB
```

### 步骤 4: 发布

1. 点击"发布"
2. 等待审核（通常 1-2 个工作日）
3. 发布成功后，用户可在插件市场中搜索并安装

## 生产环境配置

### 安全性改进

#### 方案 A: 使用环境变量（推荐）

编辑 `src/index.ts`:

```typescript
const TOS_BUCKET = process.env.TOS_BUCKET || 'sexyspecies-ai-image';
const TOS_AK = process.env.TOS_AK || '';
const TOS_SK = process.env.TOS_SK || '';
```

在部署时设置环境变量：

```bash
export TOS_BUCKET=sexyspecies-ai-image
export TOS_AK=your-access-key
export TOS_SK=your-secret-key
npm run build
npm run pack
```

#### 方案 B: 使用飞书凭证授权

编辑 `src/index.ts`，添加授权配置：

```typescript
authorizations: [
  {
    id: 'tos_auth',
    platform: 'volcengine',
    type: AuthorizationType.MultiHeaderToken,
    required: true,
    params: [
      { key: 'ak', placeholder: 'Access Key' },
      { key: 'sk', placeholder: 'Secret Key' },
    ],
    instructionsUrl: 'https://www.volcengine.com/docs/6349/107822',
    label: 'TOS 授权',
  }
]
```

然后在 `execute` 函数中使用授权信息：

```typescript
// 从 context 中获取授权信息
const tosAk = context.authorizations?.tos_auth?.ak;
const tosSk = context.authorizations?.tos_auth?.sk;
```

#### 方案 C: 使用后端代理（最安全）

1. 在自己的服务器上创建 API 端点
2. 在插件中调用后端 API
3. 后端处理 TOS 上传

```typescript
// 在 execute 函数中
const response = await context.fetch('https://your-api.com/upload-to-tos', {
  method: 'POST',
  body: JSON.stringify({
    zipBuffer: zipBuffer.toString('base64'),
    fileName: `grid-crop-${Date.now()}.zip`,
  }),
});

const { publicUrl } = await response.json();
```

### TOS 桶配置

#### 设置公共读权限

1. 登录火山引擎控制台
2. 进入 TOS 服务
3. 选择桶 `sexyspecies-ai-image`
4. 进入"权限管理"
5. 设置桶策略为公共读：

```json
{
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": "tos:GetObject",
      "Resource": "tos:cn-beijing:sexyspecies-ai-image/*"
    }
  ]
}
```

#### 配置跨域（如需要）

1. 进入桶设置
2. 找到"跨域设置"
3. 添加允许的来源：

```json
{
  "AllowedOrigins": ["*"],
  "AllowedMethods": ["GET", "HEAD"],
  "AllowedHeaders": ["*"],
  "MaxAgeSeconds": 3600
}
```

## 监控和维护

### 日志监控

1. 在字段捷径开发助手中查看日志
2. 关键信息：
   - `phase: 'start'` - 开始执行
   - `fetchError` - 图片下载失败
   - `phase: 'tos_putObject'` - TOS 上传中
   - `phase: 'tos_done'` - TOS 上传完成
   - `error` - 运行时错误

### 性能监控

- 平均执行时间: 1-3 秒
- 如果超过 5 秒，检查：
  - 网络连接
  - 图片大小
  - TOS 服务状态

### 错误处理

| 错误 | 原因 | 解决 |
|------|------|------|
| `ConfigError` | 未选择图片 | 提示用户选择附件 |
| `InvalidArgument` | 图片过小 | 提示图片尺寸要求 |
| `Error: fetch image failed` | 网络问题 | 检查网络连接 |
| `Error: Failed to upload to TOS` | TOS 问题 | 检查 AK/SK 和桶配置 |

## 更新和回滚

### 更新流程

1. 修改代码
2. 本地测试
3. 构建和打包
4. 上传新版本到飞书
5. 等待审核

### 回滚流程

1. 在飞书字段捷径市场中找到本插件
2. 点击"版本管理"
3. 选择之前的版本
4. 点击"回滚"

## 故障排除

### 常见问题

#### Q: 本地服务无法启动

```bash
# 检查端口占用
netstat -ano | findstr :8080

# 杀死占用进程（Windows）
taskkill /PID <PID> /F

# 或使用其他端口
PORT=8081 npm run start
```

#### Q: 图片裁剪失败

- 检查图片格式是否支持
- 检查图片尺寸是否足够大
- 查看日志中的错误信息

#### Q: TOS 上传失败

```bash
# 验证 AK/SK
echo $TOS_AK
echo $TOS_SK

# 验证桶名称
# 验证桶是否存在且可访问
```

#### Q: 生成的链接无法访问

1. 检查桶是否为公共读
2. 检查链接格式
3. 等待 CDN 缓存（通常 1-2 分钟）

## 性能优化

### 图片处理优化

```typescript
// 使用更高的压缩率
const archive = archiver('zip', { zlib: { level: 9 } });

// 或者使用更低的压缩率以提高速度
const archive = archiver('zip', { zlib: { level: 6 } });
```

### TOS 上传优化

```typescript
// 使用分块上传（适合大文件）
const multipartUpload = await client.createMultipartUpload({
  bucket: TOS_BUCKET,
  key: fileName,
});
```

## 备份和恢复

### 备份配置

```bash
# 备份源代码
git clone <repo-url> backup-$(date +%Y%m%d)

# 备份构建产物
cp -r output output-backup-$(date +%Y%m%d)
```

### 恢复

```bash
# 从备份恢复
cp -r backup-20240101/* .
npm install
npm run build
```

## 总结

部署流程：
1. 本地开发 (`npm run start`)
2. 本地测试（字段捷径调试助手）
3. 构建 (`npm run build`)
4. 打包 (`npm run pack`)
5. 上传到飞书
6. 等待审核和发布

生产环境建议：
- ✅ 使用环境变量存储密钥
- ✅ 配置 TOS 桶为公共读
- ✅ 监控执行日志
- ✅ 定期备份代码
- ✅ 实现错误告警

