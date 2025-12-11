# 快速开始

## 5分钟快速上手

### 前置条件

- Node.js 14.16.0+
- npm 6.14.18+
- 飞书多维表格账户

### 步骤1: 安装依赖

```bash
npm install
```

### 步骤2: 启动本地服务

```bash
npm run start
```

输出应该显示:
```
Server running at http://localhost:8080
```

### 步骤3: 在飞书中调试

1. 打开飞书多维表格
2. 搜索并打开"字段捷径调试助手"
3. 点击"打开面板"
4. 选择本插件（九宫格裁剪）
5. 选择一个包含九宫格图片的附件字段
6. 点击"保存"创建调试字段
7. 点击"调试字段"运行

### 步骤4: 查看结果

插件会：
1. 从飞书下载您选择的图片
2. 将其分成3×3网格（9张图片）
3. 打包成ZIP文件
4. 上传到TOS对象存储
5. 返回可下载的ZIP链接

## 常见操作

### 修改TOS配置

编辑 `src/index.ts`:

```typescript
const TOS_BUCKET = 'your-bucket-name';
const TOS_AK = 'your-access-key';
const TOS_SK = 'your-secret-key';
```

### 修改支持的TOS区域

在 `formItems` 中修改 `region` 选项:

```typescript
{
  key: 'region',
  label: 'TOS 区域',
  component: FieldComponent.SingleSelect,
  props: {
    options: [
      { label: 'cn-beijing', value: 'cn-beijing' },
      { label: 'cn-shanghai', value: 'cn-shanghai' },
      // 添加更多区域...
    ],
  },
}
```

### 修改输出文件名

在 `execute` 函数中修改:

```typescript
name: `custom-name-${Date.now()}.zip`,
```

### 查看详细日志

1. 在"字段捷径开发助手"中找到您的捷径
2. 点击"查看日志"
3. 输入 tableID 和时间范围
4. 查看 `console.log` 输出的调试信息

## 构建和发布

### 本地构建

```bash
npm run build
```

生成的文件在 `output/private/build/index.js`

### 打包发布

```bash
npm run pack
```

生成 `output/output.zip`，可上传到飞书字段捷径市场。

## 故障排除

### 问题: 本地服务无法启动

**解决**: 检查端口8080是否被占用
```bash
# Windows
netstat -ano | findstr :8080

# Mac/Linux
lsof -i :8080
```

### 问题: 图片裁剪失败

**检查**:
1. 图片是否为有效的PNG/JPG格式
2. 图片尺寸是否足够大（建议至少300×300）
3. 查看日志中的错误信息

### 问题: TOS上传失败

**检查**:
1. AK/SK是否正确
2. 桶名称是否正确
3. 桶是否存在且可访问
4. 网络连接是否正常

### 问题: 生成的链接无法访问

**解决**:
1. 确保TOS桶配置为公共读
2. 检查链接格式是否正确
3. 等待几秒后重试（CDN缓存延迟）

## 下一步

- 查看 [README.md](./README.md) 了解完整功能
- 查看 [IMPLEMENTATION_GUIDE.md](./IMPLEMENTATION_GUIDE.md) 了解技术细节
- 查看 [开发指南](./字段捷径插件开发指南（FaaS%20版）.md) 了解API详情

## 获取帮助

- 查看插件日志: "字段捷径开发助手" → "查看日志"
- 查看源代码: `src/index.ts`
- 查看依赖文档:
  - [Jimp](https://github.com/jimp-dev/jimp)
  - [Archiver](https://www.archiverjs.com/)
  - [火山引擎TOS](https://www.volcengine.com/docs/6349/107822)

