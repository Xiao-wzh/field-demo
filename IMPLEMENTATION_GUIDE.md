# 九宫格图片裁剪字段捷径 - 实现指南（当前版本）

本指南与当前代码保持一致：不再打包 ZIP，而是将 3×3 的九张图片分别上传到火山引擎 TOS，并通过“输出分组（前5/后4）”配合两个字段在表格中展示全部 9 张图片。

## 功能概述
- 从飞书附件字段读取原图（仅处理第一张）
- 使用 Jimp 将图片裁剪为 3×3 共 9 张小图
- 并行上传所选分组的图片到 TOS（一次最多返回 5 个附件）
- 返回图片的公网直链（attachment/url），用于在表格中直接点击查看
- 通过在同一表格创建两个字段：
  - 字段A：输出分组=前5
  - 字段B：输出分组=后4
 共同实现展示 9 张图片

## 表单配置（formItems）
当前表单包含：
- 源图片（附件）：仅处理第一张附件
- TOS 桶名（bucket）：必填
- AK（AccessKey ID）：必填
- SK（AccessKey Secret）：必填
- 输出分组：必选（前5 / 后4）

说明：
- 区域（region）已从表单中移除，代码固定使用 cn-beijing，避免误选导致“桶不存在”。请确保你的桶创建在北京区域。

## 执行流程（execute 概要）
1) 校验表单：必须包含源图片、bucket、AK、SK。
2) 下载原图：通过 context.fetch 获取附件临时链接的二进制数据。
3) 使用 Jimp 读取并裁剪：
   - 计算 cellWidth = floor(width/3)，cellHeight = floor(height/3)
   - 按行列裁剪得到 9 张 PNG 小图，命名为 grid-{row}-{col}.png
4) 依据“输出分组”选择需要上传的子集：
   - 前5：索引 [0,5)
   - 后4：索引 [5,9)
5) 并行上传所选图片到 TOS（固定 region = cn-beijing）：
   - 路径：grid-crop-{timestamp}/grid-1-1.png 等
   - 逐段编码 URL 路径，避免 “/” 被整体编码成 %2F
   - 单张失败不影响其他图片，最终返回成功列表；全部失败则报错
6) 返回结果：Attachment（attachment/url）数组，长度 ≤ 5

## 关键实现点
- 并行上传：使用 Promise.allSettled 收敛结果，部分失败会在日志中记录（tos_partial_failed）。
- URL 生成：对 key 逐段 encodeURIComponent 再拼接，避免路径被整体编码。
- 区域固定：region = cn-beijing。你的桶必须建在北京区域；否则 TOS 会返回 “The specified bucket does not exist.”
- 表格限制：单次最多写入 5 个附件，建议创建两个字段分别选择“前5”“后4”。

## TOS 与权限要求
- 桶必须在 cn-beijing 区域。
- 桶或对象需为公共读（或确保飞书能直接访问），否则链接会 403 无法展示。
- 使用最小权限的子账号 AK/SK（仅允许 PutObject 到指定桶，读取走公共读）。

## 安全与合规（重要）
- 不要在代码或文档中硬编码真实 AK/SK；当前代码改为通过表单项收集。
- 避免在 Git 历史、文档、示例中出现看似真实的密钥串，GitHub Push Protection 会拦截。
- 推荐长期方案：改为“预签名上传”或“后端代上传”，彻底避免在客户端持有密钥。

## 日志与排查
- 所有关键步骤会通过 console.log 输出结构化日志，包含 { arg, logID }：
  - start：记录 region、分组等信息
  - tos_putObject：记录 bucket、fileName、region
  - tos_done：记录生成的 publicUrl
  - tos_partial_failed / tos_all_failed：记录失败原因
- 可通过“字段捷径开发助手”查询日志（需提供捷径ID、tableID）。

## 构建与发布
- 开发调试
  - npm install
  - npm run start
  - 使用“字段捷径调试助手”在表格内选择本插件进行调试（仅处理第一行）
- 打包
  - npm run pack
  - 产物：output/output.zip
- 上线
  - 上传 output.zip 至平台，填写上架信息并提交审核
  - 上线后，在目标表创建两个字段（同一插件）；分别配置“前5”“后4”，并填写相同的 bucket/AK/SK

## 常见问题（FAQ）
1) 为什么 9 张图片上传成功但表格里不全显示？
   - 附件字段每次最多写入 5 个。需要两个字段分别选择“前5/后4”才能展示 9 张。

2) “后4”字段报错 “The specified bucket does not exist.”？
   - 桶区域与代码使用的区域不一致。本插件固定使用 cn-beijing，请确保你的桶建在北京区。

3) 链接打开是 403？
   - 确认桶或对象为公共读，或确认你的网络环境可访问该直链。

4) 能否自动运行？
   - 上线后默认“自动更新”开启：当源附件变更时，两个字段会自动触发执行。
   - 本地调试阶段只能手动用“字段捷径调试助手”，且仅处理第一行。

5) 能否保留原图格式？
   - 目前统一导出 PNG。如需按原图 MIME 自适应或自定义命名/顺序，可在代码中调整。

## 参考
- 飞书字段捷径开发指南（FaaS 版）
- Jimp: https://github.com/jimp-dev/jimp
- 火山引擎 TOS SDK: https://github.com/volcengine/ve-tos-js-sdk
