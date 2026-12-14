import { lazyComponents } from '../config/lazyLoad.config'

/**
 * UI 组件相关路由
 * 包含各种 UI 展示页面
 */
export const uiRoutes = [
  { path: 'motion', name: 'Motion', element: <lazyComponents.Motion /> },
  {
    path: 'qrcode',
    name: 'QrGenerate',
    element: <lazyComponents.QrCode />,
  },
  {
    path: 'tilt',
    name: 'React Tilt',
    element: <lazyComponents.ReactTilt />,
  },
  {
    path: 'music',
    name: 'React Music',
    element: <lazyComponents.ReactMusic />,
  },
  {
    path: 'reading',
    name: 'Reading Room',
    i18nKey: 'menu.reading',
    element: <lazyComponents.ReadingRoom />,
  },
  {
    path: 'movies',
    name: 'Cinema',
    i18nKey: 'menu.movies',
    element: <lazyComponents.Cinema />,
  },
  {
    path: 'video',
    name: 'React Video',
    element: <lazyComponents.MyVideo />,
  },
  {
    path: 'crypto',
    name: 'React Crypto',
    element: <lazyComponents.MyCrypto />,
  },
  {
    path: 'chat',
    name: 'Chat',
    i18nKey: 'chatRoom.title',
    element: <lazyComponents.ChatRoom />,
  },
  {
    path: 'chatgpt',
    name: 'ChatGPT Markmap',
    element: <lazyComponents.ChatGpt />,
  },
  {
    path: 'ai-workbench',
    name: 'AI Workbench',
    i18nKey: 'menu.aiWorkbench',
    element: <lazyComponents.AiWorkbench />,
  },
  {
    path: 'prism',
    name: 'Prism Render',
    element: <lazyComponents.PrismRender />,
  },
  {
    path: 'postmessage',
    name: 'Post Message',
    element: <lazyComponents.PostMessage />,
  },
  {
    path: 'my-iframe',
    name: 'My Iframe',
    element: <lazyComponents.MyIframe />,
  },
  {
    path: 'print',
    name: 'Print',
    element: <lazyComponents.Print />,
  },
  {
    path: 'profile',
    name: 'Profile',
    element: <lazyComponents.Profile />,
  },
  {
    path: 'contact',
    name: 'Contact',
    element: <lazyComponents.Contact />,
  },
  {
    path: 'ph-bar',
    name: 'PH Bar',
    element: <lazyComponents.PHBar />,
  },
  {
    path: 'permission',
    name: '权限示例',
    i18nKey: 'menu.permissionExample',
    element: <lazyComponents.PermissionExample />,
  },
  {
    path: 'auto-deploy',
    name: '自动部署',
    i18nKey: 'menu.autoDeploy',
    element: <lazyComponents.AutoDeploy />,
  },
  {
    path: 'dependencies',
    name: '项目依赖分析',
    i18nKey: 'menu.dependencies',
    element: <lazyComponents.Dependencies />,
  },
  {
    path: 'editors/markdown',
    name: 'Markdown',
    i18nKey: 'menu.editorMarkdown',
    element: <lazyComponents.MarkdownEditor />,
  },
  {
    path: 'text-editor',
    name: 'Tiptap',
    i18nKey: 'menu.editorTiptap',
    element: <lazyComponents.RichTextEditor />,
  },
  {
    path: 'editors/sandpack',
    name: 'Sandpack',
    i18nKey: 'menu.editorSandpack',
    element: <lazyComponents.SandpackEditor />,
  },
  {
    path: 'editors/monaco',
    name: 'Monaco Editor',
    i18nKey: 'menu.editorMonaco',
    element: <lazyComponents.MonacoEditor />,
  },
  {
    path: 'deploy-flow',
    name: 'Deploy Flow',
    i18nKey: 'menu.deployFlow',
    element: <lazyComponents.DeployFlow />,
  },
  {
    path: 'deployment-guide',
    name: '部署指南',
    i18nKey: 'menu.deploymentGuide',
    element: <lazyComponents.DeploymentGuide />,
  },
  {
    path: 'tracking',
    name: '埋点数据看板',
    i18nKey: 'menu.tracking',
    element: <lazyComponents.TrackingDashboard />,
  },
]
