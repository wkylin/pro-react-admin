import fs from 'node:fs'

const dispatch = JSON.parse(
  fs.readFileSync(
    '/Users/ningzheng/dev/pro-react-admin/packages/wui-react/.ua/intermediate/dispatch-batch-2.json',
    'utf8'
  )
)
const neighborMap = dispatch.neighborMap
const batchImportData = dispatch.batchImportData

const prefix = 'src/media/InteractiveBook/'
const fileId = (path) => `file:${path}`
const fnId = (path, name) => `function:${path}:${name}`
const classId = (path, name) => `class:${path}:${name}`

const files = [
  {
    path: `${prefix}BookBindingPage.tsx`,
    summary:
      '渲染内封与环衬等固定装帧页，提供藏书印、出版短文和返回目录、重新阅读的入口；长文应改走卷首语或后记。',
    tags: ['组件', '装帧', '环衬', '内封'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'function',
        name: 'NoteLines',
        lineRange: [51, 62],
        summary: '把一组标签排成带横线的备注栏，供装帧页填写手写式记录。',
        tags: ['组件', '装帧', '列表'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'BookBindingPage',
        lineRange: [64, 193],
        exported: true,
        summary: '按封面内页、前后环衬和封底内页选择默认文案与图案，并允许选项覆盖或显式隐藏。',
        tags: ['组件', '装帧', '环衬', '内封'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}BookDustJacket.tsx`,
    summary: '解析护封连续插画在封底、书脊、封面和勒口上的铺排，并渲染单面底色与勒口文案。',
    tags: ['组件', '护封', '装帧', '布局'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'function',
        name: 'resolveBookJacketArtwork',
        lineRange: [37, 55],
        exported: true,
        summary: '把一张连续护封插画按物理顺序切到后勒口、封底、书脊、封面和前勒口。',
        tags: ['护封', '布局', '背景'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'resolveBookJacketPosition',
        lineRange: [57, 65],
        exported: true,
        summary: '把 top、center、bottom 或 0–1 数值归一成护封在剩余空间中的垂直位置。',
        tags: ['护封', '布局', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'resolveBookJacketLayout',
        lineRange: [67, 87],
        exported: true,
        summary: '根据页高、飘口和高度配置计算护封的像素高度与顶部偏移。',
        tags: ['护封', '布局', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'BookJacketSurface',
        lineRange: [89, 105],
        exported: true,
        summary: '渲染护封单面的底色或背景，并承接封面图文子节点。',
        tags: ['组件', '护封', '装帧'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'BookJacketFlap',
        lineRange: [107, 160],
        exported: true,
        summary: '渲染前后勒口的标题、简介和出版信息，缺省文案随勒口侧别变化。',
        tags: ['组件', '护封', '勒口', '装帧'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}BookFlipEngine.test.ts`,
    summary: '用指针事件和动画帧断言翻页引擎的开合、单双页、拖拽预览以及 reduced motion 下的即时跳转。',
    tags: ['测试', '翻页', '指针', '动画'],
    complexity: 'complex',
    symbols: [
      {
        kind: 'function',
        name: 'createBook',
        lineRange: [7, 37],
        summary: '搭建八页测试书并注入尺寸与翻页回调，供各用例驱动引擎。',
        tags: ['测试', '翻页', 'fixture'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}BookFlipEngine.ts`,
    summary:
      '命令式 DOM 翻页引擎，管理跨页、硬封面与软页卷曲、指针拖拽和程序化跳转；每一页的内容仍由 React 持有。',
    tags: ['翻页', '引擎', '指针', '动画'],
    complexity: 'complex',
    languageNotes: '卷曲几何和指针状态留在命令式引擎里，React 只负责页面内容与命令式句柄。',
    symbols: [
      {
        kind: 'class',
        name: 'BookFlipEngine',
        lineRange: [72, 825],
        exported: true,
        summary: '在宿主节点上移动页面壳层，处理悬停预卷、滑动翻页、封面开合和连续导航的帧回调。',
        tags: ['翻页', '引擎', '指针', '动画'],
        complexity: 'complex',
      },
    ],
  },
  {
    path: `${prefix}BookJacketRulers.tsx`,
    summary: '在合上的书上提供护封高度与垂直位置滑杆，把百分比写回调用方。',
    tags: ['组件', '护封', '控件', '无障碍'],
    complexity: 'simple',
    symbols: [
      {
        kind: 'function',
        name: 'BookJacketRulers',
        lineRange: [3, 46],
        exported: true,
        summary: '用两枚 range 输入调节护封高度百分比和顶部位置，并带有中文 aria 标签。',
        tags: ['组件', '护封', '控件', '无障碍'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}BookMatter.tsx`,
    summary: '生成版权页、卷首语、后记和版本记录的默认内容，并把装帧页与可分页长文交给对应组件。',
    tags: ['组件', '文前', '文后', '装帧'],
    complexity: 'complex',
    symbols: [
      {
        kind: 'function',
        name: 'getMatterContent',
        lineRange: [94, 155],
        exported: true,
        summary: '按版权页、卷首语、后记和版本记录组装出版信息与默认段落。',
        tags: ['文前', '文后', '内容', '工具函数'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'BookMatterPage',
        lineRange: [157, 344],
        exported: true,
        summary: '渲染各类文前、文后和装帧页；短页走装帧页组件，长文套上可缩放的分页流。',
        tags: ['组件', '文前', '文后', '装帧'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}BookRibbonView.tsx`,
    summary: '用同一条丝带轮廓绘制阅读页、外露带尾和合上时的 CSS 回退。',
    tags: ['组件', '书签带', 'svg', '装帧'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'function',
        name: 'BookRibbonArtwork',
        lineRange: [7, 80],
        exported: true,
        summary: '把共享轮廓和渐变坐标画成 SVG 丝带，可只露出两端。',
        tags: ['组件', '书签带', 'svg'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'BookRibbon',
        lineRange: [82, 114],
        exported: true,
        summary: '按书页或书芯位置放置丝带图，并复用装帧解析后的颜色与宽度。',
        tags: ['组件', '书签带', '装帧'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}BookTurnAudio.test.ts`,
    summary: '断言一次翻页行程共用同一条纸张声线，并在有无 cancelAndHoldAtTime 时都能淡出。',
    tags: ['测试', '音效', 'webaudio'],
    complexity: 'moderate',
    symbols: [],
  },
  {
    path: `${prefix}BookTurnAudio.ts`,
    summary: '用一条循环噪声铺底，按封面或内页的翻页时长做滤波和音量包络，也可改播自定义音效文件。',
    tags: ['音效', 'webaudio', '翻页'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'class',
        name: 'BookTurnAudio',
        lineRange: [13, 110],
        exported: true,
        summary: '在用户手势后解锁 AudioContext，为连续翻页保持同一声部，并在停止时断开节点。',
        tags: ['音效', 'webaudio', '翻页'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}BookVolume.tsx`,
    summary: '提供封面、封底、书脊和书芯的平面与 CSS 3D 装配，供预览翻面和合上的书体使用。',
    tags: ['组件', '封面', '书脊', '3d'],
    complexity: 'complex',
    symbols: [
      {
        kind: 'function',
        name: 'BookCoverFinish',
        lineRange: [14, 18],
        exported: true,
        summary: '叠加书脊压痕、包边高光，以及可选的纸面颗粒。',
        tags: ['组件', '封面', '装帧'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'BookCoverArtwork',
        lineRange: [21, 114],
        exported: true,
        summary: '渲染满幅封面，并把书名、作者和简介叠在图片或纯色底上。',
        tags: ['组件', '封面', '装帧'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'BookBackCoverArtwork',
        lineRange: [117, 202],
        exported: true,
        summary: '渲染满幅封底，可叠加简介和其他自定义内容。',
        tags: ['组件', '封底', '装帧'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'BookSpineCopy',
        lineRange: [204, 239],
        exported: true,
        summary: '按书脊样式放置书名、副标题、作者以及棱线或端饰。',
        tags: ['组件', '书脊', '装帧'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'BookTurnover3D',
        lineRange: [242, 306],
        exported: true,
        summary: '用 CSS 3D 把整本书从当前角度翻到背面，两面分别装封底和封面。',
        tags: ['组件', '3d', '翻页', '封面'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'BookPageBlock',
        lineRange: [308, 350],
        exported: true,
        summary: '用层叠边条表现书芯厚度，并在有装帧数据时画出堵头布和丝带尾。',
        tags: ['组件', '书芯', '装帧', '书签带'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'BookCover3D',
        lineRange: [386, 499],
        exported: true,
        summary: '把封面、封底、书脊和书芯厚度组合成可展示的合上书体。',
        tags: ['组件', '封面', '3d', '装帧'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}HardcoverScene.tsx`,
    summary: '用 Three.js 绘制圆脊或平脊精装、护封、堵头布和书口图，并把 DOM 封面栅格成贴图。',
    tags: ['组件', 'webgl', '精装', '装帧'],
    complexity: 'complex',
    languageNotes: '封面 DOM 先被 html-to-image 一类栅格化成 CanvasTexture，再贴到挤出的精装壳体上。',
    symbols: [
      {
        kind: 'function',
        name: 'makeRibbonTexture',
        lineRange: [28, 46],
        summary: '按丝带渐变在画布上生成可贴到网格上的纹理。',
        tags: ['书签带', '纹理', 'webgl'],
        complexity: 'simple',
      },
      {
        kind: 'class',
        name: 'CanvasFallback',
        lineRange: [107, 121],
        summary: '捕获子树渲染错误，清空画面并通知外层 WebGL 失败。',
        tags: ['错误边界', 'webgl', 'react'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'ContextLossFallback',
        lineRange: [123, 137],
        summary: '监听 WebGL context lost，阻止默认行为并通知外层改走 CSS 书体。',
        tags: ['webgl', '错误处理', 'react'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'SceneReady',
        lineRange: [139, 231],
        summary: '等场景可绘制后回调，并按请求把当前角度渲染成封面快照。',
        tags: ['webgl', '快照', 'react'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'makePageTexture',
        lineRange: [233, 262],
        exported: true,
        summary: '生成书口或纸张的条纹画布纹理，可叠上一张书口插画。',
        tags: ['纹理', '书口', 'webgl'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'useCanvasTexture',
        lineRange: [264, 274],
        summary: '把 HTML canvas 包成带各向异性过滤的 CanvasTexture，并在卸载时释放。',
        tags: ['hook', '纹理', 'webgl'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'makeCaseGeometry',
        lineRange: [276, 493],
        exported: true,
        summary: '挤出精装封面的圆脊或平脊、接缝和护封勒口，并按面分组材质。',
        tags: ['几何', '精装', 'webgl', '书脊'],
        complexity: 'complex',
        languageNotes: '壳体按平面分组后单独指定封面、封底、书脊和勒口材质。',
      },
      {
        kind: 'function',
        name: 'makeHeadbands',
        lineRange: [495, 527],
        summary: '沿书芯顶底生成双色堵头布的圆柱线束几何。',
        tags: ['几何', '装帧', 'webgl'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'HardcoverModel',
        lineRange: [529, 890],
        summary: '组装封面壳、纸垛、护封和丝带网格，并在翻回正面时插值旋转。',
        tags: ['组件', 'webgl', '精装', '动画'],
        complexity: 'complex',
      },
      {
        kind: 'function',
        name: 'HardcoverScene',
        lineRange: [892, 1277],
        exported: true,
        summary: '把封面 DOM 截成贴图后挂上 R3F 画布，处理快照、拖动角度和渲染失败。',
        tags: ['组件', 'webgl', '精装', '快照'],
        complexity: 'complex',
      },
    ],
  },
  {
    path: `${prefix}InteractiveBook.stories.tsx`,
    summary:
      'Storybook 故事集，覆盖精装样式、护封刻度、单双页、图片书、PDF、音效、键盘作用域和受控开关。',
    tags: ['storybook', '示例', '组件', '装帧'],
    complexity: 'complex',
    symbols: [
      {
        kind: 'function',
        name: 'AdjustableJacketExample',
        lineRange: [571, 614],
        summary: '在故事里用本地状态接住护封高度和位置，演示刻度尺回写完整配置。',
        tags: ['storybook', '护封', '示例'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}InteractiveBook.test.tsx`,
    summary:
      '集成测试阅读器的开合、文前页、护封、装帧页、封面快照和单页分页，确认关闭动画不会被重复请求打断。',
    tags: ['测试', '组件', '集成测试', '翻页'],
    complexity: 'complex',
    symbols: [],
  },
  {
    path: `${prefix}PageFlipRenderer.tsx`,
    summary: '在 React 保持页面内容挂载的同时，把页面壳层交给翻页引擎，并通过 ref 暴露翻页、关闭和跳转。',
    tags: ['组件', '翻页', 'react', '引擎'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'function',
        name: 'PageFlipRenderer',
        lineRange: [39, 176],
        exported: true,
        summary: '创建并同步 BookFlipEngine，把下一页、上一页、关闭和跳转通过命令式句柄交给外层。',
        tags: ['组件', '翻页', 'react', '引擎'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}bookCurlGeometry.test.ts`,
    summary: '校验卷页从平放到完全翻过时的裁剪区域、折痕阴影，以及向左翻时的镜像坐标。',
    tags: ['测试', '几何', '卷页'],
    complexity: 'moderate',
    symbols: [],
  },
  {
    path: `${prefix}bookCurlGeometry.ts`,
    summary: '由拖动的外角计算平面卷页，给出折面裁剪、仍平放的正面裁剪，以及背面文字用的 CSS 反射矩阵。',
    tags: ['几何', '卷页', 'css', '工具函数'],
    complexity: 'complex',
    languageNotes: '输入始终用右页坐标；direction 为 back 时，输出镜像到书脊在右侧的左页。',
    symbols: [
      {
        kind: 'function',
        name: 'clipPolygon',
        lineRange: [69, 98],
        summary: '用有符号距离把多边形裁到折痕一侧，并去掉落在同一位置的重复顶点。',
        tags: ['几何', '裁剪', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'creaseShadow',
        lineRange: [100, 158],
        summary: '沿折痕中点和法线求出阴影线段的端点、长度和 CSS 旋转角。',
        tags: ['几何', '阴影', '卷页'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'calculateBookCurl',
        lineRange: [169, 251],
        exported: true,
        summary: '约束拖动角相对书脊的半径，返回翻页进度、裁剪路径、折面矩阵和阴影。',
        tags: ['几何', '卷页', 'css', '工具函数'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}bookDesign.test.tsx`,
    summary: '确认外观只从统一 design 解析，装帧页可覆盖默认值，单张护封图会分到五个面。',
    tags: ['测试', '装帧', '配置'],
    complexity: 'moderate',
    symbols: [],
  },
  {
    path: `${prefix}bookDesign.ts`,
    summary: '把 design 中的封面、书脊、纸张、护封和装帧页默认值展开成渲染器使用的内部字段。',
    tags: ['装帧', '配置', '工具函数'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'function',
        name: 'resolveBookDesign',
        lineRange: [94, 193],
        exported: true,
        summary: '合并部位配置与共用默认值；文前、文后或护封被显式关闭时保留 false。',
        tags: ['装帧', '配置', '工具函数'],
        complexity: 'moderate',
      },
    ],
  },
  {
    path: `${prefix}bookPageBackground.test.ts`,
    summary: '检查插图在物理页和章节边界上的轮换，以及候选用尽后避开上一页。',
    tags: ['测试', '背景', '分页'],
    complexity: 'simple',
    symbols: [],
  },
  {
    path: `${prefix}bookPageBackground.ts`,
    summary: '为每一页挑选尚未用过的插图背景，候选耗尽后再避开紧邻的上一页。',
    tags: ['背景', '分页', '工具函数'],
    complexity: 'simple',
    symbols: [
      {
        kind: 'function',
        name: 'resolvePageBackground',
        lineRange: [2, 22],
        exported: true,
        summary: '优先返回本轮未使用的背景，否则在与上一页不同的候选项中循环。',
        tags: ['背景', '分页', '工具函数'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}bookPagination.test.tsx`,
    summary: '验证长文按 Unicode 切页不丢字，拆开的 React 元素仍保留格式和点击处理。',
    tags: ['测试', '分页', 'react'],
    complexity: 'moderate',
    symbols: [],
  },
  {
    path: `${prefix}bookPagination.tsx`,
    summary: '测量正文在页框中的实际高度，把 React 树切成多页，同时保留链接和事件处理。',
    tags: ['分页', 'hook', 'react', '排版'],
    complexity: 'complex',
    languageNotes: '用二分查找每页能容纳的字符终点，并尽量收在段落或标点边界上。',
    symbols: [
      {
        kind: 'function',
        name: 'createContentTree',
        lineRange: [39, 63],
        exported: true,
        summary: '把 React 子树编成带字符区间的树，svg 等原子节点不拆开内部 DOM。',
        tags: ['分页', 'react', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'sliceContent',
        lineRange: [65, 95],
        exported: true,
        summary: '按字符区间克隆子树，只切分文本子节点，元素和事件处理保持原样。',
        tags: ['分页', 'react', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'paginateContent',
        lineRange: [104, 149],
        exported: true,
        summary: '二分查找每页能容纳的终点，并尽量落在段落或标点边界。',
        tags: ['分页', '排版', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'useBookPagination',
        lineRange: [157, 283],
        exported: true,
        summary: '在隐藏探针里测量各内容源，布局或正文变化时重新分页。',
        tags: ['hook', '分页', '排版', 'react'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'PageFlow',
        lineRange: [285, 297],
        exported: true,
        summary: '用 flow-root 承载已切片内容，空间不足时从左上角缩放。',
        tags: ['组件', '分页', '排版'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}bookStructure.ts`,
    summary: '解析精装的板厚、飘口、圆脊和丝带，并计算文前、目录、正文和文后在翻页引擎中的页序。',
    tags: ['装帧', '布局', '工具函数', '分页'],
    complexity: 'moderate',
    symbols: [
      {
        kind: 'function',
        name: 'resolveBookBinding',
        lineRange: [49, 92],
        exported: true,
        summary: '把装帧选项夹到安全范围，并补齐堵头布与丝带的默认颜色和宽度。',
        tags: ['装帧', '书脊', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'createBookLayout',
        lineRange: [95, 137],
        exported: true,
        summary: '按单双页和文前页数计算目录、正文、后记和封底在翻页引擎中的页码。',
        tags: ['分页', '布局', '工具函数'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}bookTitle.ts`,
    summary: '从较长的纯文本书名里拆出冒号后的说明性副标题；调用方传入的副标题优先。',
    tags: ['书名', '工具函数', '排版'],
    complexity: 'simple',
    symbols: [
      {
        kind: 'function',
        name: 'bookTitleParts',
        lineRange: [4, 12],
        exported: true,
        summary: '仅当标题超过 18 字且含中英文冒号时拆出短标题，非字符串标题原样返回。',
        tags: ['书名', '工具函数', '排版'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}hardcoverEngine.ts`,
    summary: '把精装 WebGL 场景延迟到需要时再加载，避免进入阅读器首包。',
    tags: ['代码分割', 'webgl', '动态导入'],
    complexity: 'simple',
    languageNotes: '动态 import 把 Three.js 场景排除在阅读器的初始包之外。',
    symbols: [
      {
        kind: 'function',
        name: 'loadHardcoverEngine',
        lineRange: [2, 4],
        exported: true,
        summary: '动态导入 HardcoverScene，返回其模块命名空间。',
        tags: ['代码分割', 'webgl', '动态导入'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}hardcoverJoint.test.ts`,
    summary: '在 Node 环境用打包后的 Three.js 断言书脊接缝贴图只在开启时覆盖斜面。',
    tags: ['测试', 'webgl', '书脊', '几何'],
    complexity: 'moderate',
    symbols: [],
  },
  {
    path: `${prefix}index.tsx`,
    summary: 'InteractiveBook 入口，统一正文、图片和 PDF 三种书页，并编排文前、目录、翻页、护封和精装预览。',
    tags: ['入口', '组件', '翻页', '装帧'],
    complexity: 'complex',
    languageNotes: '正文、图片和 PDF 共用同一套翻页引擎与装帧状态，PDF 与精装场景都按需加载。',
    symbols: [
      {
        kind: 'function',
        name: 'getVerticalPagePadding',
        lineRange: [86, 106],
        summary: '把 CSS 上下内边距解析成像素，供分页测量扣除页眉页脚所占高度。',
        tags: ['排版', '分页', '工具函数'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'LazyPageImage',
        lineRange: [296, 381],
        summary: '只在接近当前页时请求图片，并显示加载中或失败文案。',
        tags: ['组件', '图片', '懒加载'],
        complexity: 'moderate',
      },
      {
        kind: 'function',
        name: 'usePdfToImages',
        lineRange: [396, 667],
        summary: '加载 PDF 后只栅格化可见页及随后两页，并用对象 URL 缓存结果。',
        tags: ['hook', 'pdf', '懒加载'],
        complexity: 'complex',
      },
      {
        kind: 'function',
        name: 'useImagePreloader',
        lineRange: [670, 688],
        summary: '把当前页附近的图片预先放进浏览器缓存。',
        tags: ['hook', '图片', '预加载'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'InteractiveBook',
        lineRange: [690, 2481],
        exported: true,
        summary: '组装阅读器的开合、分页、导航、音效和 3D 封面，并向外报告当前页码。',
        tags: ['组件', '入口', '翻页', '装帧'],
        complexity: 'complex',
      },
    ],
  },
  {
    path: `${prefix}pdfEngine.test.ts`,
    summary: '确认默认 PDF worker 在加载 API 后被填上，调用方已设置的 URL 或端口保持不变。',
    tags: ['测试', 'pdf', 'worker'],
    complexity: 'simple',
    symbols: [],
  },
  {
    path: `${prefix}pdfEngine.ts`,
    summary: '按需加载 pdfjs-dist，并只在实例仍使用占位 worker 时写入同包 worker 地址。',
    tags: ['pdf', 'worker', '动态导入'],
    complexity: 'simple',
    languageNotes: 'Worker 地址必须来自创建文档的同一 pdfjs-dist 实例，避免主线程与 worker 协议不一致。',
    symbols: [
      {
        kind: 'function',
        name: 'configurePdfWorker',
        lineRange: [3, 9],
        exported: true,
        summary: '仅当 workerPort 为空且 workerSrc 仍是默认占位时才改写 worker 地址。',
        tags: ['pdf', 'worker', '配置'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'loadPdfEngine',
        lineRange: [12, 18],
        exported: true,
        summary: '动态导入 pdfjs-dist，配置同源 worker 后返回该 API 实例。',
        tags: ['pdf', 'worker', '动态导入'],
        complexity: 'simple',
      },
    ],
  },
  {
    path: `${prefix}ribbonGeometry.ts`,
    summary: '提供丝带的 SVG 轮廓和渐变起止点，让书页、书口和合上的书共用同一条布带。',
    tags: ['几何', '书签带', 'svg'],
    complexity: 'simple',
    symbols: [
      {
        kind: 'function',
        name: 'getRibbonGradientLine',
        lineRange: [5, 20],
        exported: true,
        summary: '按角度计算贯穿丝带画布的渐变线段，使纹理在纸边处连续。',
        tags: ['几何', '书签带', '渐变'],
        complexity: 'simple',
      },
      {
        kind: 'function',
        name: 'createRibbonOutline',
        lineRange: [26, 48],
        exported: true,
        summary: '生成带燕尾的丝带贝塞尔轮廓，坐标原点落在纸面内。',
        tags: ['几何', '书签带', 'svg'],
        complexity: 'simple',
      },
    ],
  },
]

const nodes = []
const edges = []

function symbolId(path, symbol) {
  return symbol.kind === 'class' ? classId(path, symbol.name) : fnId(path, symbol.name)
}

for (const file of files) {
  const node = {
    id: fileId(file.path),
    type: 'file',
    name: file.path.split('/').pop(),
    filePath: file.path,
    summary: file.summary,
    tags: file.tags,
    complexity: file.complexity,
  }
  if (file.languageNotes) node.languageNotes = file.languageNotes
  nodes.push(node)
  for (const symbol of file.symbols) {
    const child = {
      id: symbolId(file.path, symbol),
      type: symbol.kind,
      name: symbol.name,
      filePath: file.path,
      lineRange: symbol.lineRange,
      summary: symbol.summary,
      tags: symbol.tags,
      complexity: symbol.complexity,
    }
    if (symbol.languageNotes) child.languageNotes = symbol.languageNotes
    nodes.push(child)
    edges.push({
      source: fileId(file.path),
      target: child.id,
      type: 'contains',
      direction: 'forward',
      weight: 1,
    })
    if (symbol.exported) {
      edges.push({
        source: fileId(file.path),
        target: child.id,
        type: 'exports',
        direction: 'forward',
        weight: 0.8,
      })
    }
  }
}

let importEdgeCount = 0
for (const [path, targets] of Object.entries(batchImportData)) {
  for (const target of targets) {
    importEdgeCount += 1
    edges.push({
      source: fileId(path),
      target: fileId(target),
      type: 'imports',
      direction: 'forward',
      weight: 0.7,
    })
  }
}

const ref = (path, name, kind = 'function') =>
  kind === 'class' ? classId(`${prefix}${path}`, name) : fnId(`${prefix}${path}`, name)
const f = (path) => fileId(`${prefix}${path}`)

const calls = [
  ['BookBindingPage.tsx', 'BookBindingPage', 'bookTitle.ts', 'bookTitleParts'],
  ['BookMatter.tsx', 'getMatterContent', 'bookTitle.ts', 'bookTitleParts'],
  ['BookMatter.tsx', 'BookMatterPage', 'bookTitle.ts', 'bookTitleParts'],
  ['BookRibbonView.tsx', 'BookRibbonArtwork', 'ribbonGeometry.ts', 'createRibbonOutline'],
  ['BookRibbonView.tsx', 'BookRibbonArtwork', 'ribbonGeometry.ts', 'getRibbonGradientLine'],
  ['BookVolume.tsx', 'BookCoverArtwork', 'bookTitle.ts', 'bookTitleParts'],
  ['HardcoverScene.tsx', 'makeRibbonTexture', 'ribbonGeometry.ts', 'getRibbonGradientLine'],
  ['HardcoverScene.tsx', 'HardcoverModel', 'ribbonGeometry.ts', 'createRibbonOutline'],
  ['PageFlipRenderer.tsx', 'PageFlipRenderer', 'BookFlipEngine.ts', 'BookFlipEngine'],
  ['BookFlipEngine.test.ts', 'createBook', 'BookFlipEngine.ts', 'BookFlipEngine'],
  ['index.tsx', 'InteractiveBook', 'bookDesign.ts', 'resolveBookDesign'],
  ['index.tsx', 'InteractiveBook', 'hardcoverEngine.ts', 'loadHardcoverEngine'],
  ['index.tsx', 'InteractiveBook', 'bookTitle.ts', 'bookTitleParts'],
  ['index.tsx', 'InteractiveBook', 'BookMatter.tsx', 'getMatterContent'],
  ['index.tsx', 'InteractiveBook', 'bookPagination.tsx', 'useBookPagination'],
  ['index.tsx', 'InteractiveBook', 'bookStructure.ts', 'createBookLayout'],
  ['index.tsx', 'InteractiveBook', 'bookPageBackground.ts', 'resolvePageBackground'],
  ['index.tsx', 'InteractiveBook', 'bookStructure.ts', 'resolveBookBinding'],
  ['index.tsx', 'InteractiveBook', 'BookDustJacket.tsx', 'resolveBookJacketLayout'],
  ['index.tsx', 'InteractiveBook', 'BookDustJacket.tsx', 'resolveBookJacketArtwork'],
  ['index.tsx', 'InteractiveBook', 'BookDustJacket.tsx', 'resolveBookJacketPosition'],
  ['index.tsx', 'InteractiveBook', 'BookTurnAudio.ts', 'BookTurnAudio'],
  ['index.tsx', 'usePdfToImages', 'pdfEngine.ts', 'loadPdfEngine'],
  ['BookFlipEngine.ts', 'BookFlipEngine', 'bookCurlGeometry.ts', 'calculateBookCurl'],
]
const classSymbols = new Set(['BookFlipEngine', 'BookTurnAudio', 'CanvasFallback'])
for (const [srcFile, srcName, dstFile, dstName] of calls) {
  edges.push({
    source: ref(srcFile, srcName, classSymbols.has(srcName) ? 'class' : 'function'),
    target: ref(dstFile, dstName, classSymbols.has(dstName) ? 'class' : 'function'),
    type: 'calls',
    direction: 'forward',
    weight: 0.8,
  })
}

const contains = [
  ['BookMatter.tsx', 'BookMatterPage', 'BookBindingPage.tsx', 'BookBindingPage'],
  ['BookMatter.tsx', 'BookMatterPage', 'bookPagination.tsx', 'PageFlow'],
  ['BookRibbonView.tsx', 'BookRibbon', 'BookRibbonView.tsx', 'BookRibbonArtwork'],
  ['BookVolume.tsx', 'BookCoverArtwork', 'BookVolume.tsx', 'BookCoverFinish'],
  ['BookVolume.tsx', 'BookBackCoverArtwork', 'BookVolume.tsx', 'BookCoverFinish'],
  ['BookVolume.tsx', 'BookTurnover3D', 'BookVolume.tsx', 'BookSpineCopy'],
  ['BookVolume.tsx', 'BookPageBlock', 'BookRibbonView.tsx', 'BookRibbonArtwork'],
  ['BookVolume.tsx', 'BookCover3D', 'BookVolume.tsx', 'BookBackCoverArtwork'],
  ['BookVolume.tsx', 'BookCover3D', 'BookVolume.tsx', 'BookSpineCopy'],
  ['BookVolume.tsx', 'BookCover3D', 'BookVolume.tsx', 'BookPageBlock'],
  ['BookVolume.tsx', 'BookCover3D', 'BookVolume.tsx', 'BookCoverArtwork'],
  ['index.tsx', 'InteractiveBook', 'bookPagination.tsx', 'PageFlow'],
  ['index.tsx', 'InteractiveBook', 'BookMatter.tsx', 'BookMatterPage'],
  ['index.tsx', 'InteractiveBook', 'BookDustJacket.tsx', 'BookJacketFlap'],
  ['index.tsx', 'InteractiveBook', 'BookVolume.tsx', 'BookSpineCopy'],
  ['index.tsx', 'InteractiveBook', 'BookVolume.tsx', 'BookCoverArtwork'],
  ['index.tsx', 'InteractiveBook', 'BookVolume.tsx', 'BookBackCoverArtwork'],
  ['index.tsx', 'InteractiveBook', 'BookDustJacket.tsx', 'BookJacketSurface'],
  ['index.tsx', 'InteractiveBook', 'index.tsx', 'LazyPageImage'],
  ['index.tsx', 'InteractiveBook', 'BookRibbonView.tsx', 'BookRibbon'],
  ['index.tsx', 'InteractiveBook', 'BookVolume.tsx', 'BookPageBlock'],
  ['index.tsx', 'InteractiveBook', 'PageFlipRenderer.tsx', 'PageFlipRenderer'],
  ['index.tsx', 'InteractiveBook', 'BookVolume.tsx', 'BookTurnover3D'],
  ['index.tsx', 'InteractiveBook', 'BookJacketRulers.tsx', 'BookJacketRulers'],
]
for (const [srcFile, srcName, dstFile, dstName] of contains) {
  edges.push({
    source: ref(srcFile, srcName),
    target: ref(dstFile, dstName),
    type: 'contains',
    direction: 'forward',
    weight: 1,
  })
}

const testedBy = [
  ['BookFlipEngine.ts', 'BookFlipEngine.test.ts'],
  ['BookTurnAudio.ts', 'BookTurnAudio.test.ts'],
  ['HardcoverScene.tsx', 'InteractiveBook.test.tsx'],
  ['PageFlipRenderer.tsx', 'InteractiveBook.test.tsx'],
  ['index.tsx', 'InteractiveBook.test.tsx'],
  ['bookCurlGeometry.ts', 'bookCurlGeometry.test.ts'],
  ['BookDustJacket.tsx', 'bookDesign.test.tsx'],
  ['bookDesign.ts', 'bookDesign.test.tsx'],
  ['index.tsx', 'bookDesign.test.tsx'],
  ['bookPageBackground.ts', 'bookPageBackground.test.ts'],
  ['BookMatter.tsx', 'bookPagination.test.tsx'],
  ['bookPagination.tsx', 'bookPagination.test.tsx'],
  ['bookTitle.ts', 'bookPagination.test.tsx'],
  ['HardcoverScene.tsx', 'hardcoverJoint.test.ts'],
  ['bookStructure.ts', 'hardcoverJoint.test.ts'],
  ['pdfEngine.ts', 'pdfEngine.test.ts'],
  ['index.tsx', 'src/media/review-regressions.test.tsx'],
]
for (const [prod, test] of testedBy) {
  const target = test.startsWith('src/') ? fileId(test) : f(test)
  edges.push({
    source: f(prod),
    target,
    type: 'tested_by',
    direction: 'forward',
    weight: 0.5,
  })
}

edges.push({
  source: ref('index.tsx', 'InteractiveBook'),
  target: f('bookPagination.tsx'),
  type: 'depends_on',
  direction: 'forward',
  weight: 0.6,
})
edges.push({
  source: f('hardcoverEngine.ts'),
  target: f('HardcoverScene.tsx'),
  type: 'depends_on',
  direction: 'forward',
  weight: 0.6,
})

const nodeIds = new Set(nodes.map((node) => node.id))
if (nodeIds.size !== nodes.length) throw new Error('duplicate node ids')
for (const node of nodes) {
  if (!node.summary || !node.tags?.length || node.tags.length < 3 || node.tags.length > 5) {
    throw new Error(`bad summary/tags ${node.id}`)
  }
  if (!['simple', 'moderate', 'complex'].includes(node.complexity)) throw new Error(`bad complexity ${node.id}`)
  if ((node.type === 'function' || node.type === 'class') && (!node.lineRange || node.lineRange.length !== 2)) {
    throw new Error(`bad lineRange ${node.id}`)
  }
}

const neighborPaths = new Set()
for (const [key, neighbors] of Object.entries(neighborMap)) {
  neighborPaths.add(key)
  for (const neighbor of neighbors) neighborPaths.add(neighbor.path)
}
const importPaths = new Set()
for (const [key, targets] of Object.entries(batchImportData)) {
  importPaths.add(key)
  for (const target of targets) importPaths.add(target)
}
const neighborSymbols = new Set()
for (const neighbors of Object.values(neighborMap)) {
  for (const neighbor of neighbors) {
    for (const symbol of neighbor.symbols ?? []) {
      neighborSymbols.add(`function:${neighbor.path}:${symbol}`)
      neighborSymbols.add(`class:${neighbor.path}:${symbol}`)
    }
  }
}

function edgeOk(id, known) {
  if (known.has(id) || nodeIds.has(id)) return true
  if (id.startsWith('file:')) {
    const path = id.slice(5)
    return neighborPaths.has(path) || importPaths.has(path)
  }
  return neighborSymbols.has(id)
}

for (const edge of edges) {
  if (edge.source === edge.target) throw new Error(`self edge ${edge.source}`)
  if (!edgeOk(edge.source, nodeIds) || !edgeOk(edge.target, nodeIds)) {
    throw new Error(`dangling ${edge.type} ${edge.source} -> ${edge.target}`)
  }
}

const importEdges = edges.filter((edge) => edge.type === 'imports')
if (importEdges.length !== importEdgeCount) throw new Error('import mismatch')
const expectedImports = Object.values(batchImportData).reduce((sum, list) => sum + list.length, 0)
if (importEdges.length !== expectedImports) {
  throw new Error(`import edges ${importEdges.length} != ${expectedImports}`)
}

const batchFiles = new Set(dispatch.files.map((file) => file.path))
for (const path of batchFiles) {
  if (!nodeIds.has(fileId(path))) throw new Error(`missing file node ${path}`)
}

const nodeCount = nodes.length
const edgeCount = edges.length
const parts = Math.ceil(Math.max(nodeCount / 60, edgeCount / 120))
const sortedPaths = [...batchFiles].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
const chunkSize = Math.ceil(sortedPaths.length / parts)
const outDir = '/Users/ningzheng/dev/pro-react-admin/packages/wui-react/.ua/intermediate'

const nodeFile = new Map(nodes.map((node) => [node.id, node.filePath]))
const written = []

if (parts === 1) {
  const out = `${outDir}/batch-2.json`
  fs.writeFileSync(out, JSON.stringify({ nodes, edges }, null, 2))
  written.push({ file: out, nodes: nodes.length, edges: edges.length })
} else {
  for (let index = 0; index < parts; index += 1) {
    const slice = new Set(sortedPaths.slice(index * chunkSize, (index + 1) * chunkSize))
    const partNodes = nodes.filter((node) => slice.has(node.filePath))
    const partIds = new Set(partNodes.map((node) => node.id))
    const partEdges = edges.filter((edge) => partIds.has(edge.source))
    for (const edge of partEdges) {
      const sourceKnown = partIds.has(edge.source) || edgeOk(edge.source, partIds)
      const targetKnown = partIds.has(edge.target) || edgeOk(edge.target, partIds)
      if (!sourceKnown || !targetKnown) {
        throw new Error(`part ${index + 1} invalid ${edge.type} ${edge.source} -> ${edge.target}`)
      }
    }
    const out = `${outDir}/batch-2-part-${index + 1}.json`
    fs.writeFileSync(out, JSON.stringify({ nodes: partNodes, edges: partEdges }, null, 2))
    written.push({
      file: out,
      nodes: partNodes.length,
      edges: partEdges.length,
      files: [...slice],
    })
  }
}

const covered = new Set(written.flatMap((part) => part.files ?? sortedPaths))
if (covered.size !== sortedPaths.length) throw new Error('file partition incomplete')

console.log(
  JSON.stringify(
    {
      nodeCount,
      edgeCount,
      importEdgeCount: importEdges.length,
      parts: written.length,
      written: written.map(({ file, nodes: n, edges: e }) => ({ file, nodes: n, edges: e })),
      byType: edges.reduce((acc, edge) => {
        acc[edge.type] = (acc[edge.type] ?? 0) + 1
        return acc
      }, {}),
    },
    null,
    2
  )
)
