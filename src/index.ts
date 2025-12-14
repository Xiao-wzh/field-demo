import { basekit, FieldType, field, FieldComponent, FieldCode } from '@lark-opdev/block-basekit-server-api';
import Jimp from 'jimp';

import { TosClient } from '@volcengine/tos-sdk';

const { t } = field;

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
basekit.addDomainList(allDomains);

basekit.addField({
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
      component: FieldComponent.FieldSelect,
      props: {
        supportType: [FieldType.Attachment],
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
      component: FieldComponent.Input,
      props: { placeholder: '示例：sexyspecies-ai-image（留空默认同名）' },
      validator: { required: false },
      tooltips: [
        { type: 'text', content: '填写你的 TOS 桶名。留空默认使用 sexyspecies-ai-image。上线不建议硬编码。' },
      ],
    },
    {
      key: 'ak',
      label: t('akLabel'),
      component: FieldComponent.Input,
      props: { placeholder: 'AccessKeyId' },
      validator: { required: true },
      tooltips: [
        { type: 'text', content: '仅用于直连上传。建议后续切换到预签名/代理方式。' },
      ],
    },
    {
      key: 'sk',
      label: t('skLabel'),
      component: FieldComponent.Input,
      props: { placeholder: 'AccessKeySecret' },
      validator: { required: true },
      tooltips: [
        { type: 'text', content: '请勿在公共仓库泄漏；表单只对有权限的成员可见。' },
      ],
    },
    {
      key: 'group',
      label: t('groupLabel'),
      component: FieldComponent.SingleSelect,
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
    type: FieldType.Attachment,
  },
  execute: async (
    formItemParams: { source?: { tmp_url?: string; name?: string }[]; region?: { label: string; value: string }; group?: { label: string; value: string }; bucket?: string; ak?: string; sk?: string },
    context,
  ) => {
    const attachment = Array.isArray(formItemParams?.source) ? formItemParams.source[0] : undefined;
    const imageUrl = attachment?.tmp_url;
    const region = formItemParams?.region?.value || 'cn-beijing';
    const bucket = ((formItemParams as any)?.bucket as string) || 'sexyspecies-ai-image';
    const ak = (formItemParams as any)?.ak as string;
    const sk = (formItemParams as any)?.sk as string;

    if (!imageUrl) {
      return {
        code: FieldCode.ConfigError,
        msg: 'No image selected',
      };
    }

    if (!bucket || !ak || !sk) {
      return {
        code: FieldCode.ConfigError,
        msg: 'Missing TOS config: bucket/ak/sk is required',
      };
    }

    const debugLog = (arg: any) => {
      console.log(JSON.stringify({ arg, logID: context.logID }));
    };

    debugLog({ phase: 'start', region });

    try {
      // 获取图片
      const response = await context.fetch(imageUrl);
      if (!response.ok) {
        debugLog({ fetchError: `${response.status} ${response.statusText}` });
        return {
          code: FieldCode.Error,
          msg: `fetch image failed: ${response.statusText}`,
        };
      }

      const buffer = await response.buffer();
      const image = await Jimp.read(buffer);
      const { width, height } = image.bitmap;

      // 计算每个单元格的宽度和高度
      const cellWidth = Math.floor(width / 3);
      const cellHeight = Math.floor(height / 3);

      if (cellWidth <= 0 || cellHeight <= 0) {
        return {
          code: FieldCode.InvalidArgument,
          msg: 'Image is too small to crop into 3x3',
        };
      }

      // 裁剪9张图片
      const croppedImages: { name: string; buffer: Buffer }[] = [];
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const cropped = image.clone().crop(col * cellWidth, row * cellHeight, cellWidth, cellHeight);
          const imageBuffer = await cropped.getBufferAsync(Jimp.MIME_PNG);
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

      const tasks = selectedImages.map((item) =>
        uploadToTosObject(
          {
            region,
            bucket,
            accessKeyId: ak,
            accessKeySecret: sk,
            fileName: `${dir}/${item.name}`,
            data: item.buffer,
            contentType: 'image/png',
          },
          debugLog,
        ).then(({ publicUrl }) => ({
          name: item.name,
          content: publicUrl,
          contentType: 'attachment/url',
        }))
      );

      const settled = await Promise.allSettled(tasks);
      const successList = settled
        .filter((s: any) => s.status === 'fulfilled')
        .map((s: any) => s.value);
      const failReasons = settled
        .filter((s: any) => s.status === 'rejected')
        .map((s: any) => String(s.reason));

      if (successList.length === 0) {
        debugLog({ phase: 'tos_all_failed', reasons: failReasons });
        return { code: FieldCode.Error, msg: 'All uploads failed' };
      }

      if (failReasons.length > 0) {
        debugLog({ phase: 'tos_partial_failed', reasons: failReasons });
      }

      return {
        code: FieldCode.Success,
        data: successList,
      };
    } catch (error) {
      debugLog({ error: String(error) });
      return {
        code: FieldCode.Error,
        msg: String(error),
      };
    }
  },
});


// 上传对象到 TOS，返回公网可访问链接（假设桶为公共读）。
async function uploadToTosObject(
  opts: {
    region: string;
    bucket: string;
    accessKeyId: string;
    accessKeySecret: string;
    fileName: string;
    data: Buffer;
    contentType?: string;
  },
  debugLog: (arg: any) => void,
): Promise<{ publicUrl: string }> {
  const { region, bucket, accessKeyId, accessKeySecret, fileName, data, contentType } = opts;

  const client = new TosClient({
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

export default basekit;
