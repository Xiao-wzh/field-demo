"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const block_basekit_server_api_1 = require("@lark-opdev/block-basekit-server-api");
const jimp_1 = __importDefault(require("jimp"));
const tos_sdk_1 = require("@volcengine/tos-sdk");
const { t } = block_basekit_server_api_1.field;
// TOS 配置改由表单项收集（bucket/AK/SK）以便上架时不在代码中硬编码
// 添加飞书和 TOS 域名到白名单（context.fetch 仅用于下载附件；TOS SDK 直连可能也需要放行域名）
const feishuDomains = [
    'feishu.cn',
    'feishucdn.com',
    'larksuitecdn.com',
    'larksuite.com',
    // 为了兼容附件临时下载链接的内部域名，显式加入以下域名
    'internal-api-drive-stream.feishu.cn',
    'internal-api-drive.feishu.cn',
    'internal-api-drive-stream.larksuite.com',
    'internal-api-drive.larksuite.com',
];
const tosHosts = [
    'tos-cn-beijing.volces.com',
    'tos-cn-shanghai.volces.com',
    'tos-cn-guangzhou.volces.com',
];
const allDomains = [...feishuDomains, 'volces.com', ...tosHosts];
console.log('[domainList]', JSON.stringify(allDomains));
block_basekit_server_api_1.basekit.addDomainList(allDomains);
block_basekit_server_api_1.basekit.addField({
    i18n: {
        messages: {
            'zh-CN': {
                sourceImage: '请选择九宫格图片（附件）',
                taskName: '九宫格裁剪',
                missing: '未选择图片',
                invalid: '图片尺寸过小，无法裁剪成九宫格',
                regionLabel: 'TOS 区域',
                bucketLabel: 'TOS 桶名',
                akLabel: 'AccessKeyId',
                skLabel: 'AccessKeySecret',
                groupLabel: '输出分组',
                first5Label: '前5',
                last4Label: '后4',
            },
            'en-US': {
                sourceImage: 'Select the 3x3 grid image',
                taskName: '3x3 Grid Crop',
                missing: 'No image selected',
                invalid: 'Image is too small to crop into 3x3',
                regionLabel: 'TOS Region',
                bucketLabel: 'TOS Bucket',
                akLabel: 'AccessKeyId',
                skLabel: 'AccessKeySecret',
                groupLabel: 'Output Group',
                first5Label: 'First 5',
                last4Label: 'Last 4',
            },
            'ja-JP': {
                sourceImage: '九宮格画像を選択してください',
                taskName: '九宮格トリミング',
                missing: '画像が選択されていません',
                invalid: '画像が小さすぎて3x3に分割できません',
                regionLabel: 'TOS リージョン',
                groupLabel: '出力グループ',
                first5Label: '最初の5つ',
                last4Label: '最後の4つ',
            },
        },
    },
    formItems: [
        {
            key: 'source',
            label: t('sourceImage'),
            component: block_basekit_server_api_1.FieldComponent.FieldSelect,
            props: {
                supportType: [block_basekit_server_api_1.FieldType.Attachment],
                mode: 'single',
            },
            validator: {
                required: true,
            },
            tooltips: [
                {
                    type: 'text',
                    content: '仅处理第一张附件，建议正方形或长宽可整除3的图片',
                },
            ],
        },
        {
            key: 'bucket',
            label: t('bucketLabel'),
            component: block_basekit_server_api_1.FieldComponent.Input,
            props: { placeholder: '示例：sexyspecies-ai-image（留空默认同名）' },
            validator: { required: false },
            tooltips: [
                { type: 'text', content: '填写你的 TOS 桶名。留空默认使用 sexyspecies-ai-image。上线不建议硬编码。' },
            ],
        },
        {
            key: 'ak',
            label: t('akLabel'),
            component: block_basekit_server_api_1.FieldComponent.Input,
            props: { placeholder: 'AccessKeyId' },
            validator: { required: true },
            tooltips: [
                { type: 'text', content: '仅用于直连上传。建议后续切换到预签名/代理方式。' },
            ],
        },
        {
            key: 'sk',
            label: t('skLabel'),
            component: block_basekit_server_api_1.FieldComponent.Input,
            props: { placeholder: 'AccessKeySecret' },
            validator: { required: true },
            tooltips: [
                { type: 'text', content: '请勿在公共仓库泄漏；表单只对有权限的成员可见。' },
            ],
        },
        {
            key: 'group',
            label: t('groupLabel'),
            component: block_basekit_server_api_1.FieldComponent.SingleSelect,
            props: {
                options: [
                    { label: t('first5Label'), value: 'first5' },
                    { label: t('last4Label'), value: 'last4' },
                ],
            },
            validator: { required: true },
            tooltips: [
                {
                    type: 'text',
                    content: '附件字段每次最多写入5个。请创建两个字段分别选择“前5”和“后4”。',
                },
            ],
        },
    ],
    resultType: {
        type: block_basekit_server_api_1.FieldType.Attachment,
    },
    execute: async (formItemParams, context) => {
        const attachment = Array.isArray(formItemParams?.source) ? formItemParams.source[0] : undefined;
        const imageUrl = attachment?.tmp_url;
        const region = formItemParams?.region?.value || 'cn-beijing';
        const bucket = formItemParams?.bucket || 'sexyspecies-ai-image';
        const ak = formItemParams?.ak;
        const sk = formItemParams?.sk;
        if (!imageUrl) {
            return {
                code: block_basekit_server_api_1.FieldCode.ConfigError,
                msg: 'No image selected',
            };
        }
        if (!bucket || !ak || !sk) {
            return {
                code: block_basekit_server_api_1.FieldCode.ConfigError,
                msg: 'Missing TOS config: bucket/ak/sk is required',
            };
        }
        const debugLog = (arg) => {
            console.log(JSON.stringify({ arg, logID: context.logID }));
        };
        debugLog({ phase: 'start', region });
        try {
            // 获取图片
            const response = await context.fetch(imageUrl);
            if (!response.ok) {
                debugLog({ fetchError: `${response.status} ${response.statusText}` });
                return {
                    code: block_basekit_server_api_1.FieldCode.Error,
                    msg: `fetch image failed: ${response.statusText}`,
                };
            }
            const buffer = await response.buffer();
            const image = await jimp_1.default.read(buffer);
            const { width, height } = image.bitmap;
            // 计算每个单元格的宽度和高度
            const cellWidth = Math.floor(width / 3);
            const cellHeight = Math.floor(height / 3);
            if (cellWidth <= 0 || cellHeight <= 0) {
                return {
                    code: block_basekit_server_api_1.FieldCode.InvalidArgument,
                    msg: 'Image is too small to crop into 3x3',
                };
            }
            // 裁剪9张图片
            const croppedImages = [];
            for (let row = 0; row < 3; row++) {
                for (let col = 0; col < 3; col++) {
                    const cropped = image.clone().crop(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
                    const imageBuffer = await cropped.getBufferAsync(jimp_1.default.MIME_PNG);
                    croppedImages.push({
                        name: `grid-${row + 1}-${col + 1}.png`,
                        buffer: imageBuffer,
                    });
                }
            }
            // 根据分组选择要上传的图片（每次最多返回5条）
            const groupVal = formItemParams?.group?.value || 'first5';
            const start = groupVal === 'last4' ? 5 : 0;
            const end = groupVal === 'last4' ? 9 : 5; // [5,9) 共4张，或 [0,5) 共5张
            const selectedImages = croppedImages.slice(start, end);
            // 并行上传选中的裁剪图到 TOS 并返回 URL（每次最多5张）
            const timestamp = Date.now();
            const dir = `grid-crop-${timestamp}`;
            const tasks = selectedImages.map((item) => uploadToTosObject({
                region,
                bucket,
                accessKeyId: ak,
                accessKeySecret: sk,
                fileName: `${dir}/${item.name}`,
                data: item.buffer,
                contentType: 'image/png',
            }, debugLog).then(({ publicUrl }) => ({
                name: item.name,
                content: publicUrl,
                contentType: 'attachment/url',
            })));
            const settled = await Promise.allSettled(tasks);
            const successList = settled
                .filter((s) => s.status === 'fulfilled')
                .map((s) => s.value);
            const failReasons = settled
                .filter((s) => s.status === 'rejected')
                .map((s) => String(s.reason));
            if (successList.length === 0) {
                debugLog({ phase: 'tos_all_failed', reasons: failReasons });
                return { code: block_basekit_server_api_1.FieldCode.Error, msg: 'All uploads failed' };
            }
            if (failReasons.length > 0) {
                debugLog({ phase: 'tos_partial_failed', reasons: failReasons });
            }
            return {
                code: block_basekit_server_api_1.FieldCode.Success,
                data: successList,
            };
        }
        catch (error) {
            debugLog({ error: String(error) });
            return {
                code: block_basekit_server_api_1.FieldCode.Error,
                msg: String(error),
            };
        }
    },
});
// 上传对象到 TOS，返回公网可访问链接（假设桶为公共读）。
async function uploadToTosObject(opts, debugLog) {
    const { region, bucket, accessKeyId, accessKeySecret, fileName, data, contentType } = opts;
    const client = new tos_sdk_1.TosClient({
        region,
        accessKeyId,
        accessKeySecret,
    });
    debugLog({ phase: 'tos_putObject', bucket, fileName, region });
    await client.putObject({
        bucket,
        key: fileName,
        body: data,
        contentType: contentType || 'application/octet-stream',
    });
    // 构造公共读直链（请确保桶策略或对象ACL为公共读）
    const endpointHost = `tos-${region}.volces.com`;
    const safeKey = fileName.split('/').map(encodeURIComponent).join('/');
    const publicUrl = `https://${bucket}.${endpointHost}/${safeKey}`;
    debugLog({ phase: 'tos_done', publicUrl });
    return { publicUrl };
}
exports.default = block_basekit_server_api_1.basekit;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi9zcmMvaW5kZXgudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7QUFBQSxtRkFBNEc7QUFDNUcsZ0RBQXdCO0FBRXhCLGlEQUFnRDtBQUVoRCxNQUFNLEVBQUUsQ0FBQyxFQUFFLEdBQUcsZ0NBQUssQ0FBQztBQUVwQiwyQ0FBMkM7QUFFM0MsOERBQThEO0FBQzlELE1BQU0sYUFBYSxHQUFHO0lBQ3BCLFdBQVc7SUFDWCxlQUFlO0lBQ2Ysa0JBQWtCO0lBQ2xCLGVBQWU7SUFDZiw2QkFBNkI7SUFDN0IscUNBQXFDO0lBQ3JDLDhCQUE4QjtJQUM5Qix5Q0FBeUM7SUFDekMsa0NBQWtDO0NBQ25DLENBQUM7QUFDRixNQUFNLFFBQVEsR0FBRztJQUNmLDJCQUEyQjtJQUMzQiw0QkFBNEI7SUFDNUIsNkJBQTZCO0NBQzlCLENBQUM7QUFDRixNQUFNLFVBQVUsR0FBRyxDQUFDLEdBQUcsYUFBYSxFQUFFLFlBQVksRUFBRSxHQUFHLFFBQVEsQ0FBQyxDQUFDO0FBQ2pFLE9BQU8sQ0FBQyxHQUFHLENBQUMsY0FBYyxFQUFFLElBQUksQ0FBQyxTQUFTLENBQUMsVUFBVSxDQUFDLENBQUMsQ0FBQztBQUN4RCxrQ0FBTyxDQUFDLGFBQWEsQ0FBQyxVQUFVLENBQUMsQ0FBQztBQUVsQyxrQ0FBTyxDQUFDLFFBQVEsQ0FBQztJQUNmLElBQUksRUFBRTtRQUNKLFFBQVEsRUFBRTtZQUNSLE9BQU8sRUFBRTtnQkFDUCxXQUFXLEVBQUUsY0FBYztnQkFDM0IsUUFBUSxFQUFFLE9BQU87Z0JBQ2pCLE9BQU8sRUFBRSxPQUFPO2dCQUNoQixPQUFPLEVBQUUsaUJBQWlCO2dCQUMxQixXQUFXLEVBQUUsUUFBUTtnQkFDckIsV0FBVyxFQUFFLFFBQVE7Z0JBQ3JCLE9BQU8sRUFBRSxhQUFhO2dCQUN0QixPQUFPLEVBQUUsaUJBQWlCO2dCQUMxQixVQUFVLEVBQUUsTUFBTTtnQkFDbEIsV0FBVyxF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