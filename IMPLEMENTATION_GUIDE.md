# 九宫格图片裁剪字段捷径 - 实现指南

## 概述

这个字段捷径实现了一个完整的九宫格图片裁剪解决方案，支持：
- 从飞书附件字段读取九宫格图片
- 自动分割成3×3网格（9张图片）
- 打包成ZIP文件
- 上传到火山引擎TOS对象存储
- 返回可下载的公网链接

## 核心实现

### 1. 表单配置 (formItems)

```typescript
formItems: [
  {
    key: 'source',
    label: '请选择九宫格图片（附件）',
    component: FieldComponent.FieldSelect,
    props: {
      supportType: [FieldType.Attachment],
      mode: 'single',
    },
    validator: { required: true },
  },
  {
    key: 'region',
    label: 'TOS 区域',
    component: FieldComponent.SingleSelect,
    props: {
      options: [
        { label: 'cn-beijing', value: 'cn-beijing' },
        { label: 'cn-shanghai', value: 'cn-shanghai' },
        { label: 'cn-guangzhou', value: 'cn-guangzhou' },
      ],
    },
  },
]
```

**说明**:
- `source`: 必填，用户选择包含九宫格图片的附件字段
- `region`: 可选，选择TOS区域，默认为北京

### 2. 执行函数 (execute)

执行流程：

```
1. 验证输入
   ↓
2. 从飞书获取附件（context.fetch）
   ↓
3. 使用Jimp读取图片
   ↓
4. 计算单元格尺寸（width/3, height/3）
   ↓
5. 循环裁剪9张图片
   ↓
6. 使用Archiver打包成ZIP
   ↓
7. 使用TosClient上传到TOS
   ↓
8. 返回公网可访问链接
```

### 3. 关键函数

#### createZipBuffer
```typescript
async function createZipBuffer(images: { name: string; buffer: Buffer }[]): Promise<Buffer>
```
- 使用 `archiver` 库创建ZIP文件
- 将所有裁剪后的PNG图片添加到ZIP
- 返回ZIP文件的Buffer

#### uploadToTosZip
```typescript
async function uploadToTosZip(opts: {...}): Promise<{ publicUrl: string }>
```
- 使用 `@volcengine/tos-sdk` 的 `TosClient` 上传文件
- 构造公网可访问的直链URL
- 格式: `https://{bucket}.tos-{region}.volces.com/{fileName}`

### 4. 返回结果 (resultType)

```typescript
resultType: {
  type: FieldType.Attachment,
}
```

返回一个附件字段，包含ZIP文件的下载链接。

## 技术细节

### 图片处理流程

1. **获取图片**: 通过 `context.fetch(imageUrl)` 从飞书临时URL获取
2. **读取图片**: 使用 `Jimp.read(buffer)` 解析图片
3. **计算尺寸**:
   ```typescript
   const cellWidth = Math.floor(width / 3);
   const cellHeight = Math.floor(height / 3);
   ```
4. **裁剪图片**:
   ```typescript
   for (let row = 0; row < 3; row++) {
     for (let col = 0; col < 3; col++) {
       const cropped = image.clone().crop(
         col * cellWidth,      // x
         row * cellHeight,     // y
         cellWidth,            // width
         cellHeight            // height
       );
     }
   }
   ```

### ZIP打包

使用 `archiver` 库的流式处理：

```typescript
const archive = archiver('zip', { zlib: { level: 9 } });
archive.on('data', (chunk) => chunks.push(chunk));
archive.on('end', () => resolve(Buffer.concat(chunks)));

for (const image of images) {
  archive.append(image.buffer, { name: image.name });
}
archive.finalize();
```

### TOS上传

使用火山引擎TOS SDK：

```typescript
const client = new TosClient({
  region,
  accessKeyId: TOS_AK,
  accessKeySecret: TOS_SK,
});

await client.putObject({
  bucket: TOS_BUCKET,
  key: fileName,
  body: zipBuffer,
  contentType: 'application/zip',
});
```

## 配置信息

### TOS 配置

```typescript
const TOS_BUCKET = 'sexyspecies-ai-image';
```

**注意**: 在生产环境中，建议：
1. 将AK/SK存储在环境变量中
2. 使用飞书的凭证授权系统
3. 考虑使用后端代理或预签名URL

### 支持的TOS区域

- `cn-beijing`: 北京 (tos-cn-beijing.volces.com)
- `cn-shanghai`: 上海 (tos-cn-shanghai.volces.com)
- `cn-guangzhou`: 广州 (tos-cn-guangzhou.volces.com)

## 错误处理

| 错误码 | 触发条件 | 处理方式 |
|--------|---------|---------|
| `ConfigError` | 未选择图片 | 提示用户选择附件 |
| `InvalidArgument` | 图片尺寸过小 | 提示图片尺寸要求 |
| `Error` | 其他运行时错误 | 返回错误信息 |

## 日志输出

插件使用 `console.log` 输出调试信息，格式：

```json
{
  "arg": { /* 具体信息 */ },
  "logID": "context.logID"
}
```

可通过"字段捷径开发助手"查询日志。

## 多语言支持

```typescript
i18n: {
  messages: {
    'zh-CN': { /* 中文 */ },
    'en-US': { /* 英文 */ },
    'ja-JP': { /* 日文 */ },
  }
}
```

使用 `t('key')` 获取当前语言的文本。

## 限制和注意事项

1. **附件数量**: 平台限制返回最多5个附件，本实现通过ZIP打包规避此限制
2. **附件大小**: 单个附件限制10MB，ZIP文件应在此限制内
3. **执行超时**: 
   - 异步模式: 15分钟
   - 同步模式: 58秒
4. **调试限制**: 本地调试仅处理表格第一行
5. **TOS权限**: 确保桶配置为公共读，以便生成的链接可被访问

## 部署步骤

1. **本地开发**:
   ```bash
   npm install
   npm run start
   ```

2. **本地调试**:
   - 在飞书打开"字段捷径调试助手"
   - 选择本插件并配置
   - 点击"调试字段"测试

3. **构建**:
   ```bash
   npm run build
   ```

4. **打包发布**:
   ```bash
   npm run pack
   ```
   生成 `output/output.zip`

5. **上传到飞书**:
   - 访问飞书字段捷径市场
   - 上传 `output/output.zip`
   - 填写相关信息并发布

## 常见问题

### Q: 为什么返回ZIP而不是9个独立文件？
A: 飞书平台限制附件字段最多返回5个附件，ZIP打包可规避此限制，同时便于用户下载和管理。

### Q: 如何修改TOS配置？
A: 编辑 `src/index.ts` 中的以下常量：
```typescript
const TOS_BUCKET = 'your-bucket';
const TOS_AK = 'your-ak';
const TOS_SK = 'your-sk';
```

### Q: 生成的链接无法访问？
A: 确保TOS桶配置为公共读权限。可在火山引擎控制台中配置桶策略或对象ACL。

### Q: 如何在生产环境中安全存储AK/SK？
A: 建议：
1. 使用环境变量
2. 使用飞书凭证授权系统
3. 使用后端代理（在自己的服务器上处理TOS上传）

## 参考资源

- [飞书字段捷径开发指南](./字段捷径插件开发指南（FaaS%20版）.md)
- [Jimp文档](https://github.com/jimp-dev/jimp)
- [Archiver文档](https://www.archiverjs.com/)
- [火山引擎TOS SDK](https://github.com/volcengine/ve-tos-js-sdk)

