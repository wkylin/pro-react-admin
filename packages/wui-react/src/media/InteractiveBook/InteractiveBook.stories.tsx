import pageTurnSound from '@assets/audio/page-turn.mp3'
import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'
import InteractiveBook, { type InteractiveBookProps } from './index'
import AiCover from '@assets/images/ai-cover.webp'
import hardcoverDemo from './hardcoverDemo.module.less'

// Sample book pages content
const bookPages = [
  {
    pageNumber: 1,
    title: '第一章：AI Agent 简介',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"AI Agent 是人工智能领域的一个重要概念，它代表着能够自主执行任务的智能实体。"</p>
        <p>"AI Agent 不仅仅是简单的程序，它们能够感知环境、做出决策并采取行动，就像人类一样。"</p>
        <p>"在现代科技中，AI Agent 正在改变我们与技术交互的方式，从简单的聊天机器人到复杂的自动化系统。"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af', marginBottom: '8px' }}>翻到下一页，探索更多...</p>
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>下一章：AI Agent 的工作原理</p>
      </div>
    ),
  },
  {
    pageNumber: 2,
    title: '第二章：AI Agent 的工作原理',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"AI Agent 的核心是感知-决策-行动循环。它首先通过传感器或输入接口感知环境。"</p>
        <p>"然后使用算法和模型分析信息，做出最佳决策。"</p>
        <p>"最后，通过执行器或输出接口采取行动。这个循环不断重复，使 Agent 能够适应变化的环境。"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af', marginBottom: '8px' }}>翻到下一页，探索更多...</p>
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>下一章：AI Agent 的类型</p>
      </div>
    ),
  },
  {
    pageNumber: 3,
    title: '第三章：AI Agent 的类型',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"AI Agent 可以分为多种类型：反应型 Agent、 deliberation Agent、混合型 Agent 等。"</p>
        <ul
          style={{ listStyleType: 'disc', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}
        >
          <li>反应型 Agent：基于当前感知做出反应</li>
          <li>Deliberation Agent：具有规划和推理能力</li>
          <li>学习型 Agent：能够从经验中学习和改进</li>
          <li>多 Agent 系统：多个 Agent 协同工作</li>
        </ul>
        <p>"每种类型的 Agent 都有其独特的优势和应用场景。"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af', marginBottom: '8px' }}>翻到下一页，探索更多...</p>
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>下一章：AI Agent 的应用领域</p>
      </div>
    ),
  },
  {
    pageNumber: 4,
    title: '第四章：AI Agent 的应用领域',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"AI Agent 在各个领域都有广泛应用，从日常生活到工业生产。"</p>
        <p>"在医疗领域，AI Agent 可以帮助诊断疾病、制定治疗方案。在金融领域，它们可以进行风险评估和投资建议。"</p>
        <p>"在交通领域，自动驾驶汽车就是一种复杂的 AI Agent。在娱乐领域，游戏中的 NPC 也越来越智能化。"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af', marginBottom: '8px' }}>翻到下一页，探索更多...</p>
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>下一章：AI Agent 的挑战</p>
      </div>
    ),
  },
  {
    pageNumber: 5,
    title: '第五章：AI Agent 的挑战',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"尽管 AI Agent 技术发展迅速，但仍面临诸多挑战。"</p>
        <p>"安全性是首要问题，如何确保 Agent 的行为符合人类价值观？"</p>
        <p>"可解释性：Agent 的决策过程往往像黑箱，如何让人类理解其推理过程？"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <h3 style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '16px', color: '#6b7280' }}>
          AI Agent 的挑战
        </h3>
        <p style={{ fontStyle: 'italic', color: '#9ca3af' }}>继续阅读下一页</p>
      </div>
    ),
  },
  {
    pageNumber: 6,
    title: '第六章：AI Agent 的未来发展',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"AI Agent 的未来充满无限可能。随着技术的进步，它们将变得更加智能和自主。"</p>
        <p>"多模态 Agent 将能够处理文本、图像、声音等多种信息。"</p>
        <p>"通用人工智能 Agent（AGI）可能会实现，能够在各种任务中表现出色。"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af', marginBottom: '8px' }}>翻到下一页，探索更多...</p>
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>下一章：AI Agent 的伦理考虑</p>
      </div>
    ),
  },
  {
    pageNumber: 7,
    title: '第七章：AI Agent 的伦理考虑',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"随着 AI Agent 的普及，伦理问题变得越来越重要。"</p>
        <p>"我们需要确保 Agent 的行为符合道德标准，避免偏见和歧视。"</p>
        <p>"隐私保护、透明度和问责制都是需要重点关注的领域。"</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af' }}>AI 时代的伦理思考继续...</p>
      </div>
    ),
  },
  {
    pageNumber: 8,
    title: '结语：拥抱 AI Agent 的时代',
    content: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p>"AI Agent 不仅仅是技术工具，它们正在重塑我们的世界。"</p>
        <p>"通过理解和正确应用 AI Agent，我们可以创造更美好的未来。"</p>
        <p style={{ fontStyle: 'italic', textAlign: 'center', marginTop: '24px', color: '#6b7280' }}>— AI 专家</p>
      </div>
    ),
    backContent: (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
        }}
      >
        <p style={{ fontStyle: 'italic', color: '#9ca3af' }}>书籍结束</p>
      </div>
    ),
  },
]
const meta: Meta<typeof InteractiveBook> = {
  title: 'Components/Stateless/InteractiveBook',
  component: InteractiveBook,
  argTypes: {
    binding: { control: 'object', description: '精装结构：书脊、封板、飘口、书槽、堵头布和书签带' },
    dustJacket: { control: false, description: '独立纸质护封与前后勒口，支持取下和套上' },
    showJacketRulers: { control: 'boolean', description: '显示护封位置与高度刻度尺' },
    onDustJacketChange: { control: false, description: '刻度尺调整后返回完整护封配置' },
    coverImage: { control: 'text', description: '封面图片 URL' },
    coverImagePosition: { control: 'text', description: '封面图片裁切位置，如 50% 40%' },
    coverLabel: { control: 'text', description: '封面标签文案' },
    coverContent: { control: 'text', description: '封面简介等叠加内容' },
    coverAuthor: { control: 'text', description: '封面作者，默认使用 bookAuthor' },
    backCoverImage: { control: 'text', description: '封底图片 URL，铺满整个封底' },
    backCoverImagePosition: { control: 'text', description: '封底图片裁切位置，如 50% 40%' },
    backCoverLabel: { control: 'text', description: '封底标签文案' },
    backCoverTitle: { control: 'text', description: '封底标题，默认使用书名' },
    backCoverSubtitle: { control: 'text', description: '封底副标题' },
    backCoverContent: { control: false, description: '封底简介等 React 内容，可叠加在封底图片上' },
    backCoverAuthor: { control: 'text', description: '封底作者，默认使用 bookAuthor' },
    backCoverPublisher: { control: 'text', description: '封底出版信息或标识文案' },
    backCoverStyle: {
      control: 'select',
      options: ['illustrated', 'classic', 'leather', 'golden-jacket', 'editorial-orange'],
      description: '封底装帧；默认沿用 coverStyle',
    },
    backCoverLayout: {
      control: 'select',
      options: ['standard', 'centered', 'publisher'],
      description: '封底文字排版；默认沿用 coverLayout',
    },
    backCoverColor: { control: 'color', description: '封底底色' },
    backCoverFontFamily: { control: 'text', description: '封底字体栈' },
    backCoverTitleColor: { control: 'color', description: '封底标题颜色' },
    backCoverTextColor: { control: 'color', description: '封底标签、简介与作者颜色' },
    backCoverAccentColor: { control: 'color', description: '封底副标题与出版信息颜色' },
    backCoverTextAlign: { control: 'select', options: ['left', 'center', 'right'], description: '封底文字对齐方式' },
    backCoverTitleStyle: { control: false, description: '封底标题 CSSProperties' },
    backCoverTextured: { control: 'boolean', description: '单独启用封底纸纹' },
    bookTitle: { control: 'text', description: '书籍标题' },
    coverTitle: { control: false, description: '自定义封面标题排版，可使用 React 节点控制断行' },
    coverSubtitle: { control: 'text', description: '封面副标题' },
    coverPublisher: { control: 'text', description: '封面出版信息或标识文案' },
    coverStyle: {
      control: 'select',
      options: ['illustrated', 'classic', 'leather', 'golden-jacket', 'editorial-orange'],
      description: '封面与书脊装帧：插画、黑金精装、酒红皮革、金色书衣、橙白编辑风',
    },
    coverLayout: {
      control: 'select',
      options: ['standard', 'centered', 'publisher'],
      description: '封面文字排版：标准、居中、出版物样式',
    },
    coverFontFamily: { control: 'text', description: '封面标题字体栈' },
    coverTitleSize: { control: 'text', description: '封面标题字号，可传 px、rem 或 CSS clamp()' },
    coverTitleColor: { control: 'color', description: '封面标题颜色' },
    coverTextColor: { control: 'color', description: '封面作者与出版信息颜色' },
    coverAccentColor: { control: 'color', description: '封面与书脊的装饰色' },
    coverTextAlign: { control: 'select', options: ['left', 'center', 'right'], description: '封面标题对齐方式' },
    coverTitleStyle: { control: false, description: '封面标题的 CSSProperties，用于精细控制字体与位置' },
    spineTitle: { control: 'text', description: '书脊标题，默认使用书名' },
    spineSubtitle: { control: 'text', description: '书脊副标题' },
    spineAuthor: { control: 'text', description: '书脊作者或出版信息' },
    spineColor: { control: 'color', description: '书脊颜色' },
    spineBackground: { control: 'text', description: '书脊 CSS 背景，应用于 3D 和 CSS 预览' },
    spineJointArtwork: { control: 'boolean', description: '将书脊纹样延伸到封面与封底书槽' },
    foreEdgeImage: { control: 'text', description: '3D 和 CSS 预览共用的书口插画 URL' },
    pageBackground: { control: 'text', description: '阅读纸面的默认 CSS 背景，可被单个源页和装帧页覆盖' },
    spineTextColor: { control: 'color', description: '书脊主文案颜色' },
    spineAccentColor: { control: 'color', description: '书脊副标题与烫金线颜色' },
    spineStyle: {
      control: 'select',
      options: ['auto', 'smooth', 'ribbed', 'banded', 'ornate', 'minimal'],
      description: '书脊装饰：自动、光滑、压纹、横带、古典装饰或极简',
    },
    bookAuthor: { control: 'text', description: '书籍作者' },
    width: { control: 'number', description: '书页宽度（px）' },
    height: { control: 'number', description: '书页高度（px）' },
    thickness: { control: { type: 'range', min: 6, max: 64, step: 1 }, description: '纸张厚度（px）' },
    coverColor: { control: 'color', description: '封面、书脊与封底的装帧颜色' },
    tilt: { control: { type: 'range', min: 0, max: 30, step: 1 }, description: '合起时的垂直倾斜角（deg）' },
    rotation: { control: { type: 'range', min: 0, max: 60, step: 1 }, description: '合起时的水平旋转角（deg）' },
    enable3DViewControls: { control: 'boolean', description: '启用合起时的 3D 拖动与视角快捷按钮' },
    showViewControls: { control: 'boolean', description: '显示视角快捷按钮和护封开关；隐藏后仍可拖动旋转' },
    pagePadding: {
      control: 'text',
      description: '内页完整边距，CSS padding 简写或 px 数值；优先级高于 pageSidePadding',
    },
    pageSidePadding: {
      control: 'object',
      description: '自定义内页水平边距：outer 为书页外侧，gutter 为靠近书脊的一侧；支持 px 数值或 CSS 长度',
    },
    fontFamily: { control: 'text', description: '内页字体，可传 CSS 字体栈' },
    paperColor: { control: 'color', description: '内页纸张颜色' },
    textColor: { control: 'color', description: '内页文字颜色' },
    mutedColor: { control: 'color', description: '页眉、页码等次要文字颜色' },
    ruleColor: { control: 'color', description: '内页分隔线和纸张边缘颜色' },
    contentsPerPage: {
      control: { type: 'range', min: 1, max: 16, step: 1 },
      description: '每张目录页显示的章节数上限，页面较矮时会自动减少',
    },
    publication: { control: 'object', description: '出版者、日期、版次、ISBN、版权声明与附加信息；缺失字段不显示' },
    frontMatter: {
      control: 'object',
      description:
        'insideCover 定制封面内页、endpaper 定制前环衬；dedication/preface 设置献词与卷首语；false 关闭开卷页',
    },
    backMatter: {
      control: 'object',
      description:
        'insideCover 定制封底内页、endpaper 定制后环衬；title/content/acknowledgments 设置后记；false 使用简略末页',
    },
    textured: { control: 'boolean', description: '是否显示封面纸纹' },
    mode: {
      control: 'select',
      options: ['auto', 'single', 'double'],
      description: '翻页模式：auto 按屏幕和容器宽度切换 / single 单页 / double 双页',
    },
    enableKeyboard: { control: 'boolean', description: '是否启用键盘导航' },
    showNavigation: { control: 'boolean', description: '是否显示底部导航栏' },
    showCornerFlip: { control: 'boolean', description: '是否启用悬停书角的预卷页效果' },
    enableSound: { control: 'boolean', description: '是否启用翻页音效' },
    soundSrc: { control: 'text', description: '自定义音效文件 URL' },
    defaultOpen: { control: 'boolean', description: '初始是否打开书籍（跳过封面动画）' },
    open: { control: 'boolean', description: '受控模式：外部控制书籍开合状态' },
    pageImages: { control: 'object', description: '图片模式：图片 URL 数组，每张图片对应书的一面' },
    pdfUrl: { control: 'text', description: 'PDF 模式：PDF 文件 URL' },
  },
  parameters: {
    layout: 'centered',
  },
}

export default meta
type Story = StoryObj<typeof InteractiveBook>

export const Default: Story = {
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full items-center justify-center bg-neutral-100 p-10">
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    pageTurnSound,
    coverImage: AiCover,
    backCoverImage: AiCover,
    backCoverContent: <p>从感知、决策到行动，探索 AI Agent 的工作原理、应用与未来。</p>,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    thickness: 36,
    coverColor: '#1d2c4b',
    tilt: 4,
    rotation: 24,
    enable3DViewControls: true,
    contentsPerPage: 6,
    textured: true,
    enableKeyboard: true,
  },
}

export const HardcoverArchitecture: Story = {
  render: (args) => (
    <div className={hardcoverDemo.stage}>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: '',
    bookTitle: '山海之间',
    bookAuthor: '山海编辑室',
    coverStyle: 'classic',
    coverLayout: 'centered',
    coverColor: '#193c45',
    coverTitleColor: '#e6d7ac',
    coverAccentColor: '#b49b64',
    coverPublisher: '山海文库',
    backCoverContent: <p>把脚步放慢，让目光越过山脊，也让文字在纸上停留。</p>,
    spineStyle: 'minimal',
    spineAuthor: '山海编辑室',
    paperColor: '#f3efdf',
    textColor: '#283a3b',
    textured: true,
    width: 340,
    height: 500,
    thickness: 38,
    binding: {
      spine: 'round',
      boardThickness: 2.5,
      overhang: 5,
      jointWidth: 8,
      headband: { color: '#b49b64', secondaryColor: '#f3efdf' },
      ribbon: { color: '#92483f', width: 6 },
    },
    dustJacket: {
      color: '#f3efdf',
      textColor: '#283a3b',
      front: (
        <div className={hardcoverDemo.jacket}>
          <span>山 海 文 库</span>
          <h2>山海之间</h2>
          <small>BETWEEN MOUNTAINS AND SEA</small>
          <svg viewBox="0 0 240 220" fill="none" stroke="currentColor" strokeWidth="0.8" aria-hidden="true">
            <path d="M4 148 75 29l43 70 35-54 83 103M4 156 75 42l43 70 35-54 83 98M4 165 75 55l43 70 35-54 83 94M4 173 75 68l43 70 35-54 83 89M4 182 75 81l43 70 35-54 83 85M4 190 75 94l43 70 35-54 83 80M4 198 75 107l43 70 35-54 83 75M4 206h232M4 214h232" />
            <circle cx="187" cy="34" r="13" stroke="#b49b64" />
          </svg>
          <footer>山海编辑室 · 编</footer>
        </div>
      ),
      back: (
        <div className={`${hardcoverDemo.jacket} ${hardcoverDemo.back}`}>
          <span>山 海 文 库</span>
          <h2>
            在山的那边，
            <br />
            在海的此岸。
          </h2>
          <p>把脚步放慢，让目光越过山脊，也让文字在纸上停留。三段关于行走与观看的短文，留给每一次开卷。</p>
          <footer>山行 ／ 观海 ／ 归途</footer>
        </div>
      ),
      spine: (
        <div className={hardcoverDemo.spine}>
          <span>山海之间</span>
          <small>山海文库</small>
        </div>
      ),
      frontFlap: {
        label: '开卷',
        title: '山海之间',
        content: (
          <>
            <p>山有层次，海有回声。行走时记录看见的事，也记下尚未想明白的问题。</p>
            <p>从一条山路、一段海岸开始，试着用缓慢的目光重新观看熟悉的地方。</p>
            <p>这本小书收录三段短文：山行、观海与归途。愿它成为旅途中可以随时打开的一页。</p>
          </>
        ),
        footer: '山海文库',
      },
      backFlap: {
        label: '编者的话',
        title: '留给重读',
        content: (
          <>
            <p>读到最后，也可以从另一页重新开始。</p>
            <p>在后环衬记下初读与再读的日子，把下一次出发的念头留在纸上。</p>
          </>
        ),
        footer: '装帧与阅读示例',
      },
    },
    frontMatter: {
      sections: ['title', 'copyright', 'preface'],
      preface: <p>一本书的开始，是纸与目光相遇的地方。带着好奇，慢慢翻开这一页。</p>,
      insideCover: { label: '私人藏书', title: '山海书房', pattern: 'plain' },
      endpaper: { title: '山海之间', pattern: 'grid', content: <p>山海有信，纸上相逢。</p> },
    },
    backMatter: {
      title: '归来之后',
      content: <p>把一路遇到的风景留在心里，把新的问题带回日常。</p>,
      endpaper: { pattern: 'grid' },
      insideCover: { title: '山海文库', pattern: 'plain' },
    },
    publication: { publisher: '山海文库', edition: '装帧示例' },
    pages: [
      {
        pageNumber: 1,
        title: '第一章 山行',
        content: (
          <p>
            山路随着地势转弯。抬头看，远处的山脊一层淡过一层；低头看，脚边的草叶还留着清晨的水珠。行走不必急于抵达，沿途的细节也是路的一部分。
          </p>
        ),
        backContent: (
          <p>在树荫下停一会儿。风穿过枝叶，光落在石阶上。把刚才没有听清的声音再听一遍，把没有看见的颜色再看一遍。</p>
        ),
      },
      {
        pageNumber: 2,
        title: '第二章 观海',
        content: <p>海面看似平静，细小的波纹却从未停歇。潮水在岸边写下又擦去一行行痕迹，提醒我们：观看也需要时间。</p>,
        backContent: <p>坐在岸边，直到远处的船变成一个小点。天空与海面的颜色慢慢靠近，身边的声音也变得清楚起来。</p>,
      },
      {
        pageNumber: 3,
        title: '第三章 归途',
        content: <p>归途经过来时的路，却看见不同的风景。记忆把远方带回身边，也让熟悉的日常多出一层纹理。</p>,
        backContent: <p>合上书，把未读尽的念头留在这里。下一次翻开时，山海仍在，而读书的人已经有了新的故事。</p>,
      },
    ],
  },
}

export const GradientRibbon: Story = {
  ...HardcoverArchitecture,
  name: '多色渐变书签带',
  args: {
    ...HardcoverArchitecture.args,
    defaultOpen: true,
    binding: {
      ...HardcoverArchitecture.args?.binding,
      ribbon: {
        color: '#92483f',
        width: 8,
        gradient: { colors: ['#b82c57', '#e0b969', '#29567d'], angle: 180 },
      },
    },
  },
}

function AdjustableJacketExample(args: InteractiveBookProps) {
  const [height, setHeight] = useState(35)
  const [position, setPosition] = useState<'top' | 'center' | 'bottom'>('bottom')
  return (
    <div className={`${hardcoverDemo.stage} ${hardcoverDemo.adjustableStage}`}>
      <div className={hardcoverDemo.jacketControls}>
        <label>
          护封高度 <output>{height}%</output>
          <input
            aria-label="护封高度"
            type="range"
            min="10"
            max="100"
            value={height}
            onChange={(event) => setHeight(Number(event.target.value))}
          />
        </label>
        <label>
          护封位置
          <select
            aria-label="护封位置"
            value={position}
            onChange={(event) => setPosition(event.target.value as typeof position)}
          >
            <option value="top">顶部</option>
            <option value="center">居中</option>
            <option value="bottom">底部</option>
          </select>
        </label>
      </div>
      <InteractiveBook {...args} dustJacket={{ ...(args.dustJacket || {}), height: `${height}%`, position }} />
    </div>
  )
}

export const AdjustableJacket: Story = {
  name: '可调高度护封与腰封',
  render: (args) => <AdjustableJacketExample {...args} />,
  args: {
    ...HardcoverArchitecture.args,
    backCoverColor: '#6e3949',
    dustJacket: {
      height: '35%',
      position: 'bottom',
      color: '#d8b884',
      textColor: '#283a3b',
      front: (
        <div className={hardcoverDemo.waistArtwork}>
          <span>山 海 文 库</span>
          <h2>山海有信，纸上相逢。</h2>
          <p>山行 · 观海 · 归途</p>
        </div>
      ),
      back: (
        <div className={hardcoverDemo.waistArtwork}>
          <span>把脚步放慢</span>
          <h2>留给每一次开卷。</h2>
          <p>三段关于行走与观看的文字。</p>
        </div>
      ),
      spine: <div className={hardcoverDemo.waistSpine}>山海之间</div>,
      frontFlap: { label: '开卷', title: '关于本书', content: <p>慢读山海。</p>, footer: '山海文库' },
      backFlap: { label: '重读', title: '读到此处', content: <p>重读常新。</p>, footer: '山海编辑室' },
    },
  },
}

export const FlatSpineHardcover: Story = {
  ...HardcoverArchitecture,
  args: {
    ...HardcoverArchitecture.args,
    dustJacket: false,
    binding: { spine: 'flat', boardThickness: 3, overhang: 6, jointWidth: 9, headband: false, ribbon: false },
  },
}

export const MultiPageContents: Story = {
  ...Default,
  name: '多页目录与阅读样式',
  args: {
    ...Default.args,
    defaultOpen: true,
    contentsPerPage: 3,
    tilt: 8,
    rotation: 32,
    pageSidePadding: { outer: '28px', gutter: '40px' },
    fontFamily: "'Songti SC', 'Noto Serif CJK SC', Georgia, serif",
    paperColor: '#f4f0e6',
    textColor: '#3b352b',
    mutedColor: '#81745f',
    ruleColor: '#d4cbbb',
  },
}

export const PublisherCoverLayout: Story = {
  ...Default,
  name: '出版物封面与书脊排版',
  args: {
    ...Default.args,
    bookTitle: '创新同域化',
    bookAuthor: '主编',
    coverSubtitle: '成都都市圈探索实践',
    coverPublisher: '中国发展出版社',
    coverLayout: 'publisher',
    coverFontFamily: "'Songti SC', 'Noto Serif CJK SC', Georgia, serif",
    coverTitleSize: 'clamp(28px, 11cqi, 48px)',
    coverTextAlign: 'center',
    coverAccentColor: '#d99053',
    spineTitle: '创新同域化',
    spineSubtitle: '成都都市圈探索实践',
    spineAuthor: '中国发展出版社',
    spineColor: '#284b52',
    spineTextColor: '#f5f0dc',
    spineAccentColor: '#e4a26b',
  },
}

export const BookMatterDesign: Story = {
  ...Default,
  name: '完整开卷与卷末设计',
  args: {
    ...Default.args,
    defaultOpen: true,
    coverSubtitle: '从感知、决策到行动',
    coverPublisher: '技术阅读系列',
    publication: { edition: '阅读示例版', details: [{ label: '内容形式', value: '数字交互阅读' }] },
    frontMatter: {
      dedication: (
        <p>
          献给每一位
          <br />
          愿意追问「为什么」的读者。
        </p>
      ),
    },
    backMatter: {
      title: '从阅读到实践',
      content: (
        <>
          <p>认识 Agent 的意义，不止于了解一个新名词。</p>
          <p>当你再次面对一个任务，试着把它拆成感知、决策与行动：哪些步骤适合自动完成，哪些判断仍应由人来做？</p>
          <p>带着这个问题，回到自己的工作与生活中。</p>
        </>
      ),
      acknowledgments: <p>感谢每一次认真阅读、提问与讨论。</p>,
    },
  },
}

export const CustomBookBinding: Story = {
  ...BookMatterDesign,
  name: '自定义内封与前后环衬',
  args: {
    ...BookMatterDesign.args,
    bookTitle: '从感知到行动',
    bookAuthor: 'AI 专家',
    coverStyle: 'classic',
    coverColor: '#284b52',
    coverPublisher: '技术阅读文库',
    publication: { edition: '珍藏阅读版', date: '2026 年秋' },
    frontMatter: {
      insideCover: {
        label: '私人藏书',
        title: '技术阅读室',
        content: (
          <>
            <p>藏书人：林舟</p>
            <p>收藏于二〇二六年秋</p>
          </>
        ),
        footer: '从感知到行动 · 个人珍藏',
        backgroundColor: '#e4ece8',
        color: '#253d3e',
        accentColor: '#416c68',
        pattern: 'ornamental',
      },
      endpaper: {
        label: '阅读之前',
        title: '带着问题，翻开这一页',
        content: (
          <p>
            记录所见，思考所由。
            <br />
            让阅读与实践彼此照见。
          </p>
        ),
        footer: '技术阅读文库',
        backgroundColor: '#e4ece8',
        accentColor: '#416c68',
      },
    },
    backMatter: {
      endpaper: {
        label: '阅读之后',
        title: '留给下一次思考',
        content: (
          <>
            <p>最想继续追问的问题</p>
            <p>从一次熟悉的任务开始实践。</p>
          </>
        ),
        footer: '合上书，继续探索。',
        backgroundColor: '#e4ece8',
        accentColor: '#416c68',
        pattern: 'grid',
      },
      insideCover: {
        label: '出版留印',
        title: '技术阅读文库',
        content: (
          <>
            <p>从感知到行动</p>
            <p>珍藏阅读版 · 2026 年秋</p>
          </>
        ),
        footer: '阅读有记，常读常新。',
        backgroundColor: '#e4ece8',
        color: '#253d3e',
        accentColor: '#416c68',
      },
    },
  },
}

export const LongBookMatter: Story = {
  ...BookMatterDesign,
  name: '长标题与长篇后记',
  args: {
    ...BookMatterDesign.args,
    bookTitle: '从感知到行动：理解人工智能代理的工作方式与实践路径',
    coverTitle: '从感知到行动',
    coverSubtitle: '理解人工智能代理的工作方式与实践路径',
    frontMatter: { preface: <p>一本书可以慢慢读，也可以带着问题反复读。目录中的每个章节都可以直接打开。</p> },
    backMatter: {
      title: '把问题带回日常工作',
      content: (
        <>
          {Array.from({ length: 12 }, (_, index) => (
            <p key={index}>
              阅读之后，可以从一个熟悉的任务开始：记录输入信息、判断依据与行动结果，再检查哪些环节需要人的确认。这些具体的问题，比抽象的答案更能帮助我们理解工具。
            </p>
          ))}
        </>
      ),
    },
  },
}

export const ClassicHardcover: Story = {
  ...Default,
  name: '黑金精装',
  args: {
    ...Default.args,
    bookTitle: 'AI Agent 完全指南',
    coverStyle: 'classic',
    coverLayout: 'standard',
    coverSubtitle: '从感知到行动',
    coverPublisher: 'PRO REACT ADMIN',
    coverColor: '#17181d',
    coverAccentColor: '#d8ba68',
    spineTitle: 'AI Agent 完全指南',
    spineSubtitle: '从感知到行动',
    spineAuthor: 'AI 专家',
  },
}

export const LeatherHardcover: Story = {
  ...Default,
  name: '酒红皮革精装',
  args: {
    ...Default.args,
    bookTitle: '典藏手册',
    coverStyle: 'leather',
    coverLayout: 'standard',
    coverColor: '#70282d',
    coverAccentColor: '#e0bd6c',
    spineTitle: '典藏手册',
    spineSubtitle: '精选篇章',
    spineAuthor: '典藏版',
  },
}

export const GoldenJacket: Story = {
  ...Default,
  name: '金色插画书衣',
  args: {
    ...Default.args,
    bookTitle: '世界上最神奇的24堂课',
    bookAuthor: '经典纪念版',
    coverStyle: 'golden-jacket',
    coverLayout: 'publisher',
    coverSubtitle: '一部关于成长与改变的经典',
    coverPublisher: '中国出版集团',
    coverColor: '#e5a21b',
    coverAccentColor: '#f2bd38',
    coverTitleColor: '#f5d54b',
    coverTextColor: '#fff1c8',
    coverFontFamily: "'Songti SC', 'Noto Serif CJK SC', Georgia, serif",
    spineTitle: '世界上最神奇的24堂课',
    spineSubtitle: '经典纪念版',
    spineAuthor: '中国出版集团',
    spineColor: '#e5a21b',
    spineTextColor: '#842c2e',
    spineAccentColor: '#8c3030',
  },
}

export const EditorialOrange: Story = {
  ...Default,
  name: '橙白文学编辑风',
  args: {
    ...Default.args,
    bookTitle: '文學的40堂公開課',
    bookAuthor: 'JOHN SUTHERLAND',
    coverStyle: 'editorial-orange',
    coverLayout: 'publisher',
    coverTitle: (
      <span>
        <span
          style={{
            display: 'block',
            marginBottom: '0.3em',
            color: '#ef5b25',
            fontSize: '0.28em',
            fontWeight: 700,
            letterSpacing: '0.08em',
          }}
        >
          YALE · A LITTLE HISTORY
        </span>
        文學的 <strong style={{ color: '#ef5b25', fontSize: '1.55em', fontWeight: 800 }}>40</strong> 堂公開課
      </span>
    ),
    coverSubtitle: '通過經典，重讀經典，和全世界讀者一起在其中',
    coverPublisher: 'A LITTLE HISTORY OF LITERATURE',
    coverColor: '#efeee8',
    coverAccentColor: '#ef5b25',
    coverTitleColor: '#4b2b29',
    coverTextColor: '#4b2b29',
    coverFontFamily: "'Avenir Next', 'PingFang SC', 'Microsoft YaHei', sans-serif",
    spineTitle: '文學的40堂公開課',
    spineSubtitle: 'A LITTLE HISTORY OF LITERATURE',
    spineAuthor: 'JOHN SUTHERLAND',
    spineColor: '#efeee8',
    spineTextColor: '#4b2b29',
    spineAccentColor: '#ef5b25',
  },
}

export const CoverAndSpineStyles: Story = {
  ...Default,
  name: '封面文案与书脊样式',
  args: {
    ...Default.args,
    bookTitle: 'AI Agent 完全指南',
    coverLabel: '人工智能 · 专题出版',
    coverContent: '从感知、决策到行动，全面了解智能体的工作原理与应用场景。',
    coverAuthor: 'AI 专家',
    coverImagePosition: '50% 38%',
    coverStyle: 'classic',
    coverLayout: 'publisher',
    spineStyle: 'ornate',
    spineTitle: 'AI Agent 完全指南',
    spineSubtitle: '从感知到行动',
    spineAuthor: 'AI 专家',
  },
}

export const SharedSurfaceConfiguration: Story = {
  ...Default,
  name: '跨封面样式的共用配置',
  argTypes: {
    dustJacket: { control: 'object', description: '编辑护封纸色、高度、位置及勒口背景' },
  },
  args: {
    ...Default.args,
    coverStyle: 'classic',
    pageBackground: 'linear-gradient(135deg, #f6efdf, #e5d4b2)',
    spineBackground: 'linear-gradient(90deg, #172b31, #45616a, #172b31)',
    pages: bookPages.map((page, index) => ({
      ...page,
      ...(index === 0 ? { background: 'linear-gradient(135deg, #e8eee8, #c3d5c9)' } : {}),
    })),
    frontMatter: { insideCover: { background: '#e3e9dc', plateBackground: 'transparent' } },
    dustJacket: {
      color: '#e3e9dc',
      textColor: '#263a35',
      height: '35%',
      position: 'bottom',
      front: null,
      back: null,
      spine: null,
      flapBackground: 'linear-gradient(135deg, #d8e5d5, #a9c3b4)',
    },
  },
}

export const JacketRulers: Story = {
  ...SharedSurfaceConfiguration,
  name: '护封位置与高度刻度尺',
  args: { ...SharedSurfaceConfiguration.args, showJacketRulers: true },
}

export const MultiAngle3D: Story = {
  ...EditorialOrange,
  name: '3D 多角度视角预览',
  args: {
    ...EditorialOrange.args,
    defaultOpen: false,
    enable3DViewControls: true,
  },
}

export const OpenSpread: Story = {
  ...Default,
  name: '展开阅读',
  args: {
    ...Default.args,
    defaultOpen: true,
  },
}

export const BackCover: Story = {
  ...Default,
  name: '封底与整书翻转',
  args: {
    ...Default.args,
    pages: bookPages.slice(-1),
    defaultOpen: true,
    backCoverImage: '',
    backCoverLabel: '出版说明',
    backCoverTitle: 'AI Agent 完全指南',
    backCoverSubtitle: '从感知到行动，读懂智能体',
    backCoverStyle: 'editorial-orange',
    backCoverLayout: 'publisher',
    backCoverColor: '#f3f1eb',
    backCoverTextColor: '#4b2b29',
    backCoverAccentColor: '#ef5b25',
    backCoverAuthor: 'AI 专家',
    backCoverPublisher: 'Pro React Admin 出版',
    backCoverContent: (
      <>
        <p>一本关于智能体的入门指南，带你了解 AI Agent 如何感知世界、做出决策并采取行动。</p>
        <p>翻过最后一页，封底会停留；点击“翻到封面”，整本书会翻转回正面。</p>
      </>
    ),
  },
}

export const CornerCurlHint: Story = {
  name: '页角翻页提示',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 400 }}>
        打开书籍后，将鼠标悬停在页面的右下角或左下角，页角会随指针轻轻卷起。可点击书角翻页，也可按住书角拖动，松手后翻页或回弹。
      </p>
      <InteractiveBook {...args} pdfUrl={new URL('./assets/pdf/sample.pdf', window.location.href).href} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
  },
}

export const FewPages: Story = {
  name: '少量页面',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full items-center justify-center bg-neutral-100 p-10">
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: '简短手册',
    bookAuthor: '作者',
    pages: [
      {
        pageNumber: 1,
        title: '唯一的章节',
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p>这本短篇手册支持正文、末页与封底之间的连续翻页。</p>
            <p>"将鼠标移到右下角，可以看到页角卷起效果。"</p>
          </div>
        ),
        backContent: (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <p style={{ fontStyle: 'italic', color: '#9ca3af' }}>背面内容</p>
          </div>
        ),
      },
      {
        pageNumber: 2,
        title: '结束',
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <p>最后一页后继续翻动，即可显示封底；也可以从封底返回阅读。</p>
          </div>
        ),
      },
    ],
    width: 350,
    height: 500,
  },
}

// 用 picsum.photos 生成示例图片 URL，模拟按页码分割的书页图片
const demoPageImages = Array.from({ length: 20 }, (_, i) => `https://picsum.photos/seed/page${i + 1}/700/1000`)

// ─── 单页模式 ───────────────────────────────────
export const SinglePageMode: Story = {
  name: '单页模式',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        单页模式（<code>mode="single"</code>）：每次显示一页，适合移动端。
        <br />
        使用书角点击或拖拽、横向滑动和底部按钮翻页。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    mode: 'single',
    width: 320,
    height: 460,
    enableKeyboard: true,
  },
}

// ─── 单页图片模式 ───────────────────────────────
export const SinglePageImageBook: Story = {
  name: '单页图片模式',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        单页图片模式：每张图片是一个独立页面。
        <br />
        双页模式下每 2 张图片组成一个书页（正面 + 背面），单页模式下每张图片是独立一页。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: '单页图片示例',
    bookAuthor: 'Demo',
    pages: [],
    pageImages: demoPageImages,
    mode: 'single',
    width: 320,
    height: 460,
    enableKeyboard: true,
  },
}

// ─── 自动模式（默认） ──────────────────────────────
export const AutoMode: Story = {
  name: '自动模式（响应式）',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        自动模式（<code>mode="auto"</code>，默认值）：窗口宽度 &lt; 768px 自动切换单页模式。
        <br />
        尝试调整浏览器窗口宽度观察效果。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    mode: 'auto',
    width: 350,
    height: 500,
    enableKeyboard: true,
  },
}

export const ImageBook: Story = {
  name: '图片模式（逐页图片）',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        传入 <code>pageImages</code> 数组后，书页内容改为逐页加载图片。
        <br />
        仅预加载当前页 ±2 范围内的图片，支持几百页不卡顿。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: '图片翻书示例',
    bookAuthor: 'Demo',
    pages: [],
    pageImages: demoPageImages,
    width: 350,
    height: 500,
    enableKeyboard: true,
  },
}

// ─── PDF 模式 ─────────────────────────────────────
export const PdfBook: Story = {
  name: 'PDF 模式（PDF.js）',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        传入 <code>pdfUrl</code> 后，使用 PDF.js 渲染 PDF 文件。
        <br />
        Worker 与 PDF.js API 使用相同版本；按需渲染当前页面并预加载后续两页。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'PDF 翻书示例',
    bookAuthor: 'Demo',
    pages: [],
    pdfUrl: new URL('./assets/pdf/sample.pdf', window.location.href).href,
    width: 350,
    height: 500,
    enableKeyboard: true,
  },
}

// ─── 隐藏导航栏 ─────────────────────────────────────
export const HideNavigation: Story = {
  name: '隐藏底部导航栏',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        设置 <code>showNavigation=false</code> 隐藏底部导航栏，仅保留拖拽、页角点击和键盘翻页方式。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
    showNavigation: false,
  },
}

// ─── 隐藏页角翻页 ─────────────────────────────────────
export const HideCornerFlip: Story = {
  name: '关闭悬停卷角预览',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        设置 <code>showCornerFlip=false</code> 关闭悬停书角的预卷页效果，仍可拖拽、点击书角，或使用导航栏和键盘翻页。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
    showCornerFlip: false,
  },
}

// ─── 极简模式（同时隐藏导航栏和页角翻页）─────────────
export const MinimalMode: Story = {
  name: '极简模式',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        同时设置 <code>showNavigation=false</code> 和 <code>showCornerFlip=false</code>，
        仅保留拖拽和键盘翻页，适合嵌入式场景。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
    showNavigation: false,
    showCornerFlip: false,
  },
}

// ─── 翻页音效（开启）─────────────────────────
export const SoundEnabled: Story = {
  name: '翻页音效（开启）',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        默认开启翻页音效（<code>enableSound=true</code>），翻页时会播放纸张翻动的声音。 点击、拖拽、键盘翻页均触发音效。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
    enableSound: true,
  },
}

// ─── 翻页音效（禁用）─────────────────────────
export const SoundDisabled: Story = {
  name: '翻页音效（禁用）',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        设置 <code>enableSound=false</code> 禁用翻页音效，适合需要安静环境的场景。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
    enableSound: false,
  },
}

// ─── 移动端模拟（窄容器） ──────────────────────────
export const MobileSimulation: Story = {
  name: '移动端模拟（窄容器）',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-4">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 360 }}>
        在 375px 宽容器中模拟移动端效果。<code>mode="auto"</code> 会自动检测窗口宽度，
        窄屏（&lt;768px）切换为单页模式。可拖拽或点击书角，也可横向滑动翻页。
      </p>
      <div
        style={{
          width: 375,
          border: '2px dashed #d1d5db',
          borderRadius: 16,
          padding: 0,
          overflow: 'hidden',
          background: '#fff',
        }}
      >
        <InteractiveBook {...args} />
      </div>
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    mode: 'single',
    width: 350,
    height: 500,
    enableKeyboard: true,
  },
}

// ─── 受控模式 ──────────────────────────────────
export const ControlledMode: Story = {
  name: '受控模式',
  render: (args: InteractiveBookProps) => (
    <div className="flex h-200 w-full flex-col items-center justify-center gap-4 bg-neutral-100 p-10">
      <p style={{ color: '#6b7280', fontSize: '0.875rem', textAlign: 'center', maxWidth: 460 }}>
        使用 <code>open</code> 和 <code>onClose</code> 外部控制书籍开合状态。 设置 <code>defaultOpen=true</code>{' '}
        可直接打开书籍。
      </p>
      <InteractiveBook {...args} />
    </div>
  ),
  args: {
    coverImage: AiCover,
    bookTitle: 'AI Agent 完全指南',
    bookAuthor: 'AI 专家',
    pages: bookPages,
    width: 350,
    height: 500,
    enableKeyboard: true,
    defaultOpen: true,
  },
}

export const KeyboardScope: Story = {
  ...Default,
  name: '多本书键盘导航',
  render: (args: InteractiveBookProps) => (
    <div className="flex w-full items-center justify-center gap-4 bg-neutral-100 p-4">
      <InteractiveBook {...args} bookTitle="书 A" mode="single" width={230} height={330} defaultOpen />
      <InteractiveBook {...args} bookTitle="书 B" mode="single" width={230} height={330} defaultOpen />
    </div>
  ),
  args: {
    ...Default.args,
    pages: bookPages.slice(0, 2),
  },
}
