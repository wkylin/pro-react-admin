# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [7.5.0](docs/releases/v7.5.0.md) (2027-01-02)

### Features

- Add closed-book `captureWidth`, `captureHeight`, `captureThickness`, `cameraDistance`, and roll-aware preview controls to InteractiveBook, and unify flat-pose drag handling for single and shared closed-book scenes.
- Raise the closed-book thickness limit to 240px.

### Bug Fixes

- Synchronize WebGL canvas backing-store resizing, keep the painted closed cover during recapture, and preserve pagination readiness across equivalent source rebuilds to remove close/reopen canvas jumps and loading flashes.
- Keep the flat-book near edge following the pointer on both face-up and face-down poses.

## [7.4.0](docs/releases/v7.4.0.md) (2027-01-02)

### Features

- Add closed InteractiveBook presentation and `InteractiveBookScene`, so several closed books can share one WebGL scene with independent 3D position, orientation, click, and drag.

### Bug Fixes

- Keep a single open InteractiveBook handling reader shortcuts when focus stays in a host region outside the book.

## [7.3.0](docs/releases/v7.3.0.md) (2026-12-29)

### Features

- Add controlled InteractiveBook reading settings (`readingSettings` / `onReadingSettingsChange`), toolbar callbacks (`onPageTurnStyleChange` / `onSoundChange`), `reducedMotion`, and an extension slot `readingSettingsExtra` with imperative panel open/close methods.
- Add native source-location APIs (`readingLocation` / `onReadingLocationChange` / `flipToSource`), source attributes, `data-book-selectable` / `data-book-pan` pointer guards, lazy cover scene loading, stable design resolution, and `design.spine.jointArtwork: "cover"`.

### Bug Fixes

- Stop lazy InteractiveBook chunks from requesting omitted async CSS chunks; all styles ship in `style.css`.

## [7.2.0](docs/releases/v7.2.0.md) (2026-12-29)

### Features

- Add EPUB, CBZ and CBR archive reading support to InteractiveBook via `bookFile` and `bookFormat`, powered by `fflate` and `unrarit`.
- Add reading settings (`showReadingSettings`) for typography, paper appearance and toolbar visibility, with automatic repagination.
- Support fine-grained front/back matter, binding pages, actions and `design.generatedPages` controls, plus expanded hardcover rotation and reading angle controls.

### Bug Fixes

- Use the Storybook builder's Webpack instance for `DefinePlugin` so filesystem caching preserves injected env vars, and bundle the PDF.js worker asset for Webpack previews.
- Refine InteractiveBook page bending, curl geometry, matter rendering and reading layout spacing.

## [7.1.0](docs/releases/v7.1.0.md) (2026-12-28)

### Features

- Add an inline reading angle control to InteractiveBook and expose `openTilt`, `onOpenTiltChange` and `showOpenTiltControl`.
- Expand enterprise approvals, customer management and microfrontend previews.

### Bug Fixes

- Refine page curvature, shadows and ribbon placement during page turns.
- Preserve newer sessions when sign-out or session restoration finishes late.

## [7.0.3](https://github.com/wkylin/pro-react-admin/compare/v7.0.0...v7.0.3) (2026-12-26)

### Features

- Align the application version with `@w.ui/wui-react` 7.0.3.
- Add the admin access governance workspace.

### Bug Fixes

- Keep InteractiveBook cover, ribbon, page-turn, and dark reading behavior stable.
- Prebundle Vite dependencies from the real app entry and skip runtime discovery.
- Restore clean-checkout app and Storybook builds, and keep Vercel default and micro-frontend deploys on pnpm 11.
- Remove empty component CSS rules and keep the published library on the 7.0.3 package version.

The application and `@w.ui/wui-react` now share version 7.0.3. See [v7.0.0 release notes](docs/releases/v7.0.0.md) for the workspace layout this patch continues.

## [7.0.0](https://github.com/wkylin/pro-react-admin/compare/v6.1.1...v7.0.0) (2026-12-20)

### Features

- Move independently startable apps into `apps/` and shared runtime packages into `packages/`.
- Keep organization management, sales, terms, and privacy on the admin entry.
- Publish `@w.ui/wui-react` with 15 root components and 7 grouped entries.

### Bug Fixes

- Raise built-in module host compatibility to `<8.0.0` so 7.0.0 hosts can still load those modules.

The application Release and npm publication use separate `v7.0.0` and `wui-react-v7.0.0` tags. See [release notes](docs/releases/v7.0.0.md) for upgrade and startup commands.

## [6.1.1](https://github.com/wkylin/pro-react-admin/compare/v6.0.0...v6.1.1) (2026-10-29)

### Features

- Give every Storybook component page the same scenario, preview, caution, and Props structure.
- Rewrite the npm package home around install, shortest usage, and import entries.

### Bug Fixes

- Check Storybook document coverage and Props descriptions when components change.

The application Release and npm publication use separate `v6.1.1` and `wui-react-v6.1.1` tags. See [release notes](docs/releases/v6.1.1.md) for the documentation-focused package update.

## [6.0.0](https://github.com/wkylin/pro-react-admin/compare/v5.1.0...v6.0.0) (2026-10-25)

### Features

- Run the application, Storybook, and the public component library from shared source with either Webpack or Vite.
- Add a project overview and scenario guide that trace source, tests, build outputs, and deployment.
- Add GitHub sign-in for demo accounts, improve enterprise operations, and replace the interactive book's page-flip dependency with a local engine.

### Bug Fixes

- Restore scrolling on the public overview and signed-in home at desktop and mobile widths.
- Exclude application public assets from the Vite component package and reject unexpected package output.

The application Release and npm publication use separate `v6.0.0` and `wui-react-v6.0.0` tags. See [release notes](docs/releases/v6.0.0.md) for upgrade and deployment details.

## [5.1.0](https://github.com/wkylin/pro-react-admin/compare/v5.0.0...v5.1.0) (2026-10-12)

### Features

- Rebuild the project architecture view around the current application, platform, delivery, and deployment layers.
- Expand the Webpack reference page with the build scenarios and configuration used by this repository.
- Restore populated values when editing users and roles in the administration examples.

### Bug Fixes

- Repair Storybook previews and component behavior across animation, visualization, layout, media, and shared UI examples.
- Give the header avatar its own dimensions while preserving the compact sizing of other tool icons.
- Validate package documentation from its tracked source so release checks work in a clean checkout.

The GitHub Release includes a verified `@w.ui/wui-react` 5.1.0 tarball. npm publication remains a separate step.

## [4.0.0](https://github.com/wkylin/pro-react-admin/compare/v3.8.0...v4.0.0) (2026-07-08)

### Features

- ai workbench ([a802285](https://github.com/wkylin/pro-react-admin/commits/a8022857c542e2c798e2e139cc4e47bcbf01bb1d))
- interactive book ([2d68633](https://github.com/wkylin/pro-react-admin/commits/2d68633d3bc3f350721a1cc80d23aeff0b56350d))
- interactive book ([06f1c39](https://github.com/wkylin/pro-react-admin/commits/06f1c39b2d1c92624160d20210bd102561bba409))
- pwa ([b515382](https://github.com/wkylin/pro-react-admin/commits/b5153827e5071b60ada23c12252eb2af817e65de))

## [3.8.0](https://github.com/wkylin/pro-react-admin/compare/v3.7.0...v3.8.0) (2026-06-17)

## [3.7.0](https://github.com/wkylin/pro-react-admin/compare/v3.6.2...v3.7.0) (2026-06-17)

### Features

- book page ([7565efc](https://github.com/wkylin/pro-react-admin/commits/7565efc5e390f74245d20df62e2b4fda41feac74))
- delete actions ([b747b20](https://github.com/wkylin/pro-react-admin/commits/b747b200ea3436977ae904bb78b2ef9155bad82c))
- int book images ([e82d1f5](https://github.com/wkylin/pro-react-admin/commits/e82d1f56a6c63f1950c25de992c3aaca26f6eafc))
- interactive book ([896b1d7](https://github.com/wkylin/pro-react-admin/commits/896b1d782e21f2e611fd31aaf507527f81ea44f0))
- interactive book ([3837b56](https://github.com/wkylin/pro-react-admin/commits/3837b56d9ad1e2ddb5a111c08742c7db2dddeb8f))
- interactive book ([e82f7e0](https://github.com/wkylin/pro-react-admin/commits/e82f7e063610d66f2e56d9aefcd800e62a967de4))
- interactive book ([a3dbc2d](https://github.com/wkylin/pro-react-admin/commits/a3dbc2db887c25039450c758ae78625e1d1a9202))
- interactive book ([c82f4ac](https://github.com/wkylin/pro-react-admin/commits/c82f4ac72426349236b46955c6b28a34cce0017f))
- interactive book ([60219ff](https://github.com/wkylin/pro-react-admin/commits/60219ffec23672e495a1254afdb322247c587444))
- interactive book ([3137154](https://github.com/wkylin/pro-react-admin/commits/31371547bc86e6000cb45f1262dff1e404960976))
- interactive book pdf ([ec2d5ff](https://github.com/wkylin/pro-react-admin/commits/ec2d5ffceb03214989e04375f7e59187296a1d7e))
- Interactive Book 翻页音效 ([eff4db6](https://github.com/wkylin/pro-react-admin/commits/eff4db65ed72960433712f7965b451991706d07b))
- my profile ([ccfbd9c](https://github.com/wkylin/pro-react-admin/commits/ccfbd9cd05e71a30d57296046ba3301f5ab794ff))
- tailwind ([c75f1b0](https://github.com/wkylin/pro-react-admin/commits/c75f1b068ab5b5b65ee34c6699521346717d3604))
- tracking skd ([f357355](https://github.com/wkylin/pro-react-admin/commits/f3573550b05345a7881af222d9446dc722f9c13d))
- 书籍列表 ([f56cd22](https://github.com/wkylin/pro-react-admin/commits/f56cd2236887730dc31a1126246063181f78160d))
- 书籍列表动画优化 ([18f3313](https://github.com/wkylin/pro-react-admin/commits/18f3313469754c9e723207876736b9de11147501))
- 书籍动画优化 ([6d7c2e0](https://github.com/wkylin/pro-react-admin/commits/6d7c2e07bc74cc248bf879ca251ca6a51aed6213))
- 书籍支持单页及Auto和双页模式 ([2281b19](https://github.com/wkylin/pro-react-admin/commits/2281b193ae5eeddcbab24eb18150a212bcb2ccae))
- 拖拽优化 ([2591077](https://github.com/wkylin/pro-react-admin/commits/25910772bafb9cfc8c5713a0506b4cc1ace211c0))
- 项目依赖列表 ([e1ad53e](https://github.com/wkylin/pro-react-admin/commits/e1ad53e47e4ad217ed37e2d0dd9986970384c163))

### Bug Fixes

- eslint ([8f08eec](https://github.com/wkylin/pro-react-admin/commits/8f08eec049bb2a261a1a54434534df3711b78a64))

### [3.6.2](https://github.com/wkylin/pro-react-admin/compare/v3.6.1...v3.6.2) (2026-02-04)

### [3.6.1](https://github.com/wkylin/pro-react-admin/compare/v3.5.1...v3.6.1) (2026-02-04)

### Features

- 多项目模式 ([278f712](https://github.com/wkylin/pro-react-admin/commits/278f71239d408fabce4125608f798f6de96a7b4c))
- 异步函数调用+ 统一提示 ([9b3c7e4](https://github.com/wkylin/pro-react-admin/commits/9b3c7e408196e86ad3f989b2c2219b29e10fe4de))
- animated icons ([8d28ce2](https://github.com/wkylin/pro-react-admin/commits/8d28ce2e92dc1088da9993f5a5af4298da156e47))
- antd icons animated ([82597e8](https://github.com/wkylin/pro-react-admin/commits/82597e8111f2b0b938929c79bd66bb245e5ede77))
- Arc Preview ([3d4bfc7](https://github.com/wkylin/pro-react-admin/commits/3d4bfc73dd2660bff2a3290e6732bf6c8d6658e4))
- auto deploy ([c4d692c](https://github.com/wkylin/pro-react-admin/commits/c4d692c7cf7a0e59f6abd9d12f51305ae52e25bd))
- auto deploy ([8653976](https://github.com/wkylin/pro-react-admin/commits/8653976a0b9aad46a155edc66f05dc599623d86a))
- delete mdx editor ([16e7402](https://github.com/wkylin/pro-react-admin/commits/16e7402c33d8835a23de2936ffecb4a4ffaf9453))
- deployment flow ([1c92ccf](https://github.com/wkylin/pro-react-admin/commits/1c92ccf109762b1d7a94d87de2a97a7b35bc4198))
- echarts update ([90f4f0b](https://github.com/wkylin/pro-react-admin/commits/90f4f0b1632fb297920b93f49b7558eac03b88e5))
- export svg ([33af046](https://github.com/wkylin/pro-react-admin/commits/33af046cccf0872d26d114ef6cd489a3c5205e2f))
- fix mobile ([724a4b2](https://github.com/wkylin/pro-react-admin/commits/724a4b20d830086343ad4ea324f66a77f3261f73))
- keepalive ([98f68c7](https://github.com/wkylin/pro-react-admin/commits/98f68c743fe60c83e48e0485ce0a5dda012cb983))
- knowledge summary ([763cae3](https://github.com/wkylin/pro-react-admin/commits/763cae35871c861a8f9763b19514b123f49b8470))
- mdx editor ([ad44ae5](https://github.com/wkylin/pro-react-admin/commits/ad44ae512abd0cf0331d4ef877abc0d5feea34fe))
- move checker ([3c607cc](https://github.com/wkylin/pro-react-admin/commits/3c607ccb75561c08a07f3f7c5d6bb65b891e0f03))
- perf crypto ([93fe28a](https://github.com/wkylin/pro-react-admin/commits/93fe28a8ca82e11bbe2163a5aa1025a7c6c77a97))
- pro mdx editor ([8474a34](https://github.com/wkylin/pro-react-admin/commits/8474a349b0d50298b9ed707cdb8530a5d159c51f))
- pro mdx editor ([e821907](https://github.com/wkylin/pro-react-admin/commits/e821907d5a1c5fb2a14d5af61d229a23ba03258f))
- pro mdx editor ([b8501f0](https://github.com/wkylin/pro-react-admin/commits/b8501f03ed8c979d957f4f863588f0e956d1b2ff))
- Request Crypto ([1bff296](https://github.com/wkylin/pro-react-admin/commits/1bff29693e4a244229328fe18918c5af95151adb))
- rich mdx editor ([88eaa3d](https://github.com/wkylin/pro-react-admin/commits/88eaa3d132249430eb035410d490b05bff0eaf12))
- sandpack box ([5ec0ce8](https://github.com/wkylin/pro-react-admin/commits/5ec0ce8060b2b4858d6d479cba25c1d66eff52d4))
- save html ([98178f5](https://github.com/wkylin/pro-react-admin/commits/98178f58de5acbb390385b0f405390556d28bd61))
- scroll layout ([c66c1d9](https://github.com/wkylin/pro-react-admin/commits/c66c1d9356d55429381eb4a61f30a4210fbc99f4))
- slider captcha ([22ed8af](https://github.com/wkylin/pro-react-admin/commits/22ed8affec87cc1ddd9f20d1fc7818320f71d49d))
- svg viewer ([5ec4faa](https://github.com/wkylin/pro-react-admin/commits/5ec4faa9129e86934872a752a4caa47c3c460268))
- svg viewer full screen ([718e980](https://github.com/wkylin/pro-react-admin/commits/718e980bae0a63723be0a659ab5273b6d2243c63))
- SvgPreview source component ([3635a87](https://github.com/wkylin/pro-react-admin/commits/3635a87a6908572aba61c5dbafb9803f4a4a2692))
- text overflow ([c5a00da](https://github.com/wkylin/pro-react-admin/commits/c5a00da90780638cf5ce1930ca5c496ba53c6352))
- theme system ([fa4234c](https://github.com/wkylin/pro-react-admin/commits/fa4234c2a9cfd6130a87b8b67bdf4896b5775309))
- use auto scale ([ee12a6f](https://github.com/wkylin/pro-react-admin/commits/ee12a6f8a0ea612dee00f45c3a39332d8896b0e3))
- use auto scale ([07aea61](https://github.com/wkylin/pro-react-admin/commits/07aea614ff43939c678ed2ad40951773dbf28ec5))
- webpack mfe ([d179bb3](https://github.com/wkylin/pro-react-admin/commits/d179bb3251032202d72eb5730fcc611a49b9de72))
- Zustand + Immer 示例 ([44033bd](https://github.com/wkylin/pro-react-admin/commits/44033bd1423e12ed1d4a0c36aa6429277e946ad5))
- Zustand状态迁移 ([c3df76c](https://github.com/wkylin/pro-react-admin/commits/c3df76c39d666e3284d6b921048d90b716e60d0d))

### Bug Fixes

- add missing styles and type stub for RichEditor ([dfca462](https://github.com/wkylin/pro-react-admin/commits/dfca4625e85d82bd37cf3c3cd918e5749affb820))
- delete theme setting ([3b0924f](https://github.com/wkylin/pro-react-admin/commits/3b0924f0ebbc8d3c5be2091de0d22525efb8b653))
- fix build storybook ([418859c](https://github.com/wkylin/pro-react-admin/commits/418859c6053bddacc90519cfa5afff67afb34621))
- fix esbuildplugin error ([61797e4](https://github.com/wkylin/pro-react-admin/commits/61797e4eb9bb7dab3249f8b605bfb599029939da))
- fix HLS ([5c826fd](https://github.com/wkylin/pro-react-admin/commits/5c826fd3e01fb7d85d9f4aba4fee55d8761ade3e))
- fix less ([0217628](https://github.com/wkylin/pro-react-admin/commits/0217628cc5110b4bec1d850b90c577cad0625ddd))
- fix middleware ([f018596](https://github.com/wkylin/pro-react-admin/commits/f018596d3a95849b6844e738712f82dfd02f3e5d))
- fix route middleware ([fb0ed24](https://github.com/wkylin/pro-react-admin/commits/fb0ed2497bb9b5271a92ae830df58df9a8bca03a))
- fix storybook vite copy public dir false ([41ba7ff](https://github.com/wkylin/pro-react-admin/commits/41ba7ff930b1315da3d984648d00202239118e2a))
- fix style ([a4962ba](https://github.com/wkylin/pro-react-admin/commits/a4962ba7aa7b527f560d88df1b3c1b54dce40082))
- fix uncaught TypeError ([40445e7](https://github.com/wkylin/pro-react-admin/commits/40445e738da5d8fdad6d29d88a0e661a50fe8920))
- **mfe:** avoid TDZ in webpack config ([c46ef22](https://github.com/wkylin/pro-react-admin/commits/c46ef222b2876cae176ae3c05be03ac8fe96dfdd))
- **mfe:** expose container on window to avoid minifier rename ([5ab18dd](https://github.com/wkylin/pro-react-admin/commits/5ab18dda6dc73f349bd9a0ef77ae5c2c8f68bd82))
- **mfe:** force remote container export on window ([3a632be](https://github.com/wkylin/pro-react-admin/commits/3a632bee4794233d28bcdecefe0f2b912be89db2))
- Uncaught TypeError ([697431a](https://github.com/wkylin/pro-react-admin/commits/697431ade3a42d40ec82907d7aa919daefbc1578))
- Uncaught TypeError ([431dde9](https://github.com/wkylin/pro-react-admin/commits/431dde9363e759273b0d939c6a22dea93e583d89))

### [3.5.1](https://github.com/wkylin/pro-react-admin/compare/v3.5.0...v3.5.1) (2025-12-23)

## [3.5.0](https://github.com/wkylin/pro-react-admin/compare/v3.4.0...v3.5.0) (2025-12-23)

## [3.4.0](https://github.com/wkylin/pro-react-admin/compare/v3.3.2...v3.4.0) (2025-12-23)

### [3.3.1](https://github.com/wkylin/pro-react-admin/compare/v3.3.0...v3.3.1) (2025-12-23)

### Bug Fixes

- fix vite storybook ([077e064](https://github.com/wkylin/pro-react-admin/commits/077e064186c145b2e1f15c431188a1d2772bfd94))

## [3.3.0](https://github.com/wkylin/pro-react-admin/compare/v3.2.0...v3.3.0) (2025-12-22)

### Features

- i18n key ([3d6e6be](https://github.com/wkylin/pro-react-admin/commits/3d6e6bed827881ca52e8f133b3cba49519704eba))

## [3.2.0](https://github.com/wkylin/pro-react-admin/compare/v3.1.0...v3.2.0) (2025-12-22)

## [3.1.0](https://github.com/wkylin/pro-react-admin/compare/v3.0.0...v3.1.0) (2025-12-22)

### Features

- storybook stories ([cb31b5c](https://github.com/wkylin/pro-react-admin/commits/cb31b5c491b1db671989c868f3584875d18c06a7))
- storybook update ([f1cfa0f](https://github.com/wkylin/pro-react-admin/commits/f1cfa0f3a188d9bcda9cf562a05576bc942d5b2d))
- video ([baeb1e4](https://github.com/wkylin/pro-react-admin/commits/baeb1e4e31b31cf8de0f2d29d76a1d931b89d07e))
- video layout ([3aee6e5](https://github.com/wkylin/pro-react-admin/commits/3aee6e5a0c328187954b3596c8848eabc7a0dbee))
- video list ([f984183](https://github.com/wkylin/pro-react-admin/commits/f984183432054cfece06bf4b0e1155a221af383a))
- video update ([b0e5d86](https://github.com/wkylin/pro-react-admin/commits/b0e5d865f5359cd28d12803ac7588d96fbf7cc8d))
- video update ([e044e8c](https://github.com/wkylin/pro-react-admin/commits/e044e8cb23dbc1c90e7f47449df4fbd6947fe2c7))
- video update ([40757b4](https://github.com/wkylin/pro-react-admin/commits/40757b47bd97215a38ac207a11ab18002f926283))
- video update ([e414aaa](https://github.com/wkylin/pro-react-admin/commits/e414aaa37cd5fbdbf75720d84ed26d10e3016840))

### Bug Fixes

- fix video error ([dcb60d7](https://github.com/wkylin/pro-react-admin/commits/dcb60d751d6f05ea9025ea8977bf4c39f2ffee49))

## [3.0.0](https://github.com/wkylin/pro-react-admin/compare/v2.2.0...v3.0.0) (2025-12-19)

### Features

- 构建lib瘦身 ([0020efa](https://github.com/wkylin/pro-react-admin/commits/0020efaa8866af931b191a081fbcda4c4fb6d36a))
- 权限集中 ([1c98b23](https://github.com/wkylin/pro-react-admin/commits/1c98b238e992fb3b484466662d26a37ecba207c3))
- 权限示例 ([615d78e](https://github.com/wkylin/pro-react-admin/commits/615d78e0c9ee4a1af8b5fb3f85c358ceae8ce6fa))
- error boundary error tip ([0e19ca3](https://github.com/wkylin/pro-react-admin/commits/0e19ca3b4a2e5d7c9537aad5c10330571651e0a5))
- fix panel scroll ([0986434](https://github.com/wkylin/pro-react-admin/commits/098643425955bd73e18324b3a161d04a49e401cc))
- gpt mermaid ([500a5b7](https://github.com/wkylin/pro-react-admin/commits/500a5b7aac856ac98e071892ce716368527880d9))
- gpt mermaid markmap ([4eaf2dc](https://github.com/wkylin/pro-react-admin/commits/4eaf2dccf37238e345450b02491d8598000739d0))
- motion ([d5366db](https://github.com/wkylin/pro-react-admin/commits/d5366dbc0c8ba15a04861259f8da576c3df5e9f8))
- motion ([f45b5d4](https://github.com/wkylin/pro-react-admin/commits/f45b5d407bfa16e3b071eda4eddfb33b5cf39164))
- motion scrollbar ([7caf879](https://github.com/wkylin/pro-react-admin/commits/7caf879922b00eb82eb20528346092bb6c256afa))
- one time passcode ([4a14586](https://github.com/wkylin/pro-react-admin/commits/4a14586b04fb22c27eb5c98b027f4e23505d391a))
- perf sonarqube ([0f210df](https://github.com/wkylin/pro-react-admin/commits/0f210df5819abce917c9581f03a815d233e6936e))
- permission ([8990e94](https://github.com/wkylin/pro-react-admin/commits/8990e949c0b2dfdc6fd426a54cb57edaf13b6abd))
- sentry ([f24e277](https://github.com/wkylin/pro-react-admin/commits/f24e27736eedfe431a9c2160947eed0f5a171069))
- topology ([429c10e](https://github.com/wkylin/pro-react-admin/commits/429c10e0f252670407e4476368374049fc12ee26))
- topology dashed flowing ([c8c8b96](https://github.com/wkylin/pro-react-admin/commits/c8c8b9675a2d4652e2fcc70e3ecd8078797530a8))
- ui perf ([69d7fc9](https://github.com/wkylin/pro-react-admin/commits/69d7fc9d0cc91ddd080484c7709c4a6a51986c7b))

### Bug Fixes

- bug fix ([f3f5e09](https://github.com/wkylin/pro-react-admin/commits/f3f5e09e819b7376f01118b7662ba3ea9a259af9))
- Cannot convert undefined or null to object ([796a3a0](https://github.com/wkylin/pro-react-admin/commits/796a3a05118e453e4452e045fc125ab842eae718))
- fix dependencier ([61449b4](https://github.com/wkylin/pro-react-admin/commits/61449b429647c3e4d5854ce347899fe556cf8870))
- fix sonaqube ([d5de247](https://github.com/wkylin/pro-react-admin/commits/d5de24760acf8991bee92e2966d68f697fced8b1))
- fix sonarqube ([303b683](https://github.com/wkylin/pro-react-admin/commits/303b6837da3cee2453ba4c197afec274a41879e3))

# [2.2.0](https://github.com/wkylin/pro-react-admin/compare/v2.1.1...v2.2.0) (2025-12-05)

### Bug Fixes

- fix error ([fab78ae](https://github.com/wkylin/pro-react-admin/commit/fab78aee52c8bc388bec6dd780de4fb74d9dce4d))
- fix go back ([60bf3ee](https://github.com/wkylin/pro-react-admin/commit/60bf3ee8dbc37458a3b327bfa7a1b443c7a1bb57))
- fix routes ([7a6eaf3](https://github.com/wkylin/pro-react-admin/commit/7a6eaf3781f07ae8cb9099fa36baaf35f95261ad))
- fix style ([54dc27b](https://github.com/wkylin/pro-react-admin/commit/54dc27b8baa9f2d49fb79ec0376be74c6c64f52d))
- fix theme ([ee689b8](https://github.com/wkylin/pro-react-admin/commit/ee689b87f3a19eec5e281100c9b72923f02f36e1))
- fix theme ([6487a12](https://github.com/wkylin/pro-react-admin/commit/6487a124b3b7b2d0437359351b758c253f410029))
- fix theme ([6ee4738](https://github.com/wkylin/pro-react-admin/commit/6ee4738db7e588f983328aa2168a0d50331d89c0))
- mobile ([cbf98af](https://github.com/wkylin/pro-react-admin/commit/cbf98af063ffb3654fff491fd15e1f941bcfd0f7))
- route ([d5e2752](https://github.com/wkylin/pro-react-admin/commit/d5e2752797d81bac4fed0a676e9cf9b9b7cae3d1))
- src/hooks->app hooks ([88fb0d4](https://github.com/wkylin/pro-react-admin/commit/88fb0d48c0b879a102a6ae333bdc8887500a51d4))

### Features

- fix permission hooks ([e972aaa](https://github.com/wkylin/pro-react-admin/commit/e972aaa895da0a46faddf1b8d219c1d3d762ea20))
- fix theme ([1726081](https://github.com/wkylin/pro-react-admin/commit/1726081d03553e2fa3c5d5323e089e747980fe4f))
- global search ([dcc0a98](https://github.com/wkylin/pro-react-admin/commit/dcc0a98b070ae4ed8d40cc6c5ff8988adb90cc0b))
- request update ([d5b17cd](https://github.com/wkylin/pro-react-admin/commit/d5b17cd62064dc2f205c4f3587a58f6cbf3c4030))
- update component ([288fa67](https://github.com/wkylin/pro-react-admin/commit/288fa676bc8bd67e59364ec85be526704518adea))
- update components ([74c00e1](https://github.com/wkylin/pro-react-admin/commit/74c00e1e3a6edf0a8d335be5dbbd91020f7ccc7c))
- update patch ([afb1f9f](https://github.com/wkylin/pro-react-admin/commit/afb1f9fa61ca110b6e04408a8008361a6a988872))
- update request ([e4bff0f](https://github.com/wkylin/pro-react-admin/commit/e4bff0f7250eb7ab1e0acd5b1a9170c1e759b00d))

## [2.1.1](https://github.com/wkylin/pro-react-admin/compare/v2.1.0...v2.1.1) (2025-12-03)

### Bug Fixes

- fix vulnerabilities ([73f4d45](https://github.com/wkylin/pro-react-admin/commit/73f4d459226dd7cd0fdebed613dc1e40894c9279))

### Features

- update compontens ([a9680bb](https://github.com/wkylin/pro-react-admin/commit/a9680bbd59a0a0126863c0f69682a781702a32da))

# [2.1.0](https://github.com/wkylin/pro-react-admin/compare/v2.0.0...v2.1.0) (2025-12-02)

### Bug Fixes

- back top ([96fa216](https://github.com/wkylin/pro-react-admin/commit/96fa216bc4ca4d1fb03de7dbd150f41b389c6e60))
- decimals ([b649673](https://github.com/wkylin/pro-react-admin/commit/b649673cef4cfe3de62ef14d3fcdca7541e72a17))
- Dockerfile to reduce vulnerabilities ([d3cd914](https://github.com/wkylin/pro-react-admin/commit/d3cd914331a34b2c0068a0e6f3af9226c20f3acb))
- error boundary ([7e395a9](https://github.com/wkylin/pro-react-admin/commit/7e395a91ce48f761c43a86ac049a83f91d11451e))
- fix ([88d6e48](https://github.com/wkylin/pro-react-admin/commit/88d6e4898a5872bdd5799a7bc3cec3f5e393043d))
- fix 404 ([2c2aef0](https://github.com/wkylin/pro-react-admin/commit/2c2aef07d409fc85cab33e177885d43746024c3a))
- fix antd v6 ([64566ed](https://github.com/wkylin/pro-react-admin/commit/64566ed7427615a707c6ff43ab1eddb98d11515e))
- fix antd v6 ([6d9f221](https://github.com/wkylin/pro-react-admin/commit/6d9f22146c282e632b107ef6cc87e24c62cb157a))
- fix antd v6 ([a9d8abc](https://github.com/wkylin/pro-react-admin/commit/a9d8abcc3182980c1a896aaea66234da9e69360c))
- fix auto ([eaf0258](https://github.com/wkylin/pro-react-admin/commit/eaf0258e25c4175a804b154f8d6c4242d68ae404))
- fix control warning error ([f5e8272](https://github.com/wkylin/pro-react-admin/commit/f5e82726b591716ba070c90bdf49e747b1b440cc))
- fix float button ([a60e9d3](https://github.com/wkylin/pro-react-admin/commit/a60e9d301f1500e46437cd2fe1d1bdf921698e4a))
- fix i18nkey ([e16d364](https://github.com/wkylin/pro-react-admin/commit/e16d364134504ddaa62b85928df1c484bf1254fe))
- fix layout ([a7275c3](https://github.com/wkylin/pro-react-admin/commit/a7275c3219145112abf6fb2870db857d9c506cfe))
- fix mobile ([4d10fbc](https://github.com/wkylin/pro-react-admin/commit/4d10fbc60b46fc7484f24b6a3d96b663f8192ebf))
- fix notification ([a1887fc](https://github.com/wkylin/pro-react-admin/commit/a1887fc99dd47f3caa6ec17f9226a0a6787d487f))
- fix portfilo ([34206ea](https://github.com/wkylin/pro-react-admin/commit/34206ea2e97ad6359314f5b0ffe13d11bf253f1c))
- fix print error ([a95ad48](https://github.com/wkylin/pro-react-admin/commit/a95ad48bc70a4b76989e95aad5fe51f569877b0d))
- fix react ([216beed](https://github.com/wkylin/pro-react-admin/commit/216beedca1799eb8506b8214083965244668df19))
- fix scroll top ([4aa9282](https://github.com/wkylin/pro-react-admin/commit/4aa92824d5bedbb2baecffcad3e1277166e49f6e))
- fix search query ([12dc2cf](https://github.com/wkylin/pro-react-admin/commit/12dc2cfb6bb372ed9d975b87dcc90ff5ebf980d5))
- fix tabs ([14ce834](https://github.com/wkylin/pro-react-admin/commit/14ce83497cd9a3ac9ac7549a5e99736c52c52e9a))
- fix tailwind ([e6b12f1](https://github.com/wkylin/pro-react-admin/commit/e6b12f14c66be7f2843d3c436d6781d5c4d59547))
- fix theme ([a8e0529](https://github.com/wkylin/pro-react-admin/commit/a8e0529472070ecc3650d146e07e8f97c8e1a9fb))
- full screen ([f08273c](https://github.com/wkylin/pro-react-admin/commit/f08273c4e261ec3a4d6af34ba7a6632fe42d299f))
- go to signup ([f047b10](https://github.com/wkylin/pro-react-admin/commit/f047b1096c73e616587192697692e52393f62391))
- hidden sandbox ([805c714](https://github.com/wkylin/pro-react-admin/commit/805c714fdc100a6624c71a7b9b73f6b6b8f147a3))
- icons ([eab8d6b](https://github.com/wkylin/pro-react-admin/commit/eab8d6b35b7890bde3dae452b387da2cb5c3865c))
- localhost ([fee4aa4](https://github.com/wkylin/pro-react-admin/commit/fee4aa4bacc8b11ac82d27040bc5397214f7bc60))
- menu inline indent ([cd97fb1](https://github.com/wkylin/pro-react-admin/commit/cd97fb1bbbaceced918969de30da8c2852c99853))
- mobile ([bbaecc6](https://github.com/wkylin/pro-react-admin/commit/bbaecc6c8afea67797a6c0daf32a92d807aa3b64))
- mobile ([991a548](https://github.com/wkylin/pro-react-admin/commit/991a548ee6442859951c848c15fde118fb5c6ef2))
- mobile ([f9fa491](https://github.com/wkylin/pro-react-admin/commit/f9fa491e10b65aa6ec3769c63f8dbf37d497805c))
- notification mobile ([43a7015](https://github.com/wkylin/pro-react-admin/commit/43a70158801f11748219f537a93e588311aa6a82))
- responsive table ([701ecdb](https://github.com/wkylin/pro-react-admin/commit/701ecdb3382468a45235b05286a38736ac6595d8))
- **storybook:** guard postbuild base insertion to accept only web-style base href ([1ce3156](https://github.com/wkylin/pro-react-admin/commit/1ce3156c01cf5396761e6ac8138132661739df9a))
- transfer history ([5ef97ba](https://github.com/wkylin/pro-react-admin/commit/5ef97ba98b1654820715d45808bed3661f6c192a))
- trapezoid tabs ([7598bba](https://github.com/wkylin/pro-react-admin/commit/7598bbacaacb9a96f23ab2b3de14413371394fcc))
- user icon ([241774f](https://github.com/wkylin/pro-react-admin/commit/241774fbf6ed832d9951d61dae7f32d3edd53011))

### Features

- 3d card ([dd94d98](https://github.com/wkylin/pro-react-admin/commit/dd94d98feab6343017f2721e52915d3814717821))
- 3d card ([ae41143](https://github.com/wkylin/pro-react-admin/commit/ae411436dc9b83da1894d05684286d844643fcb1))
- 不匹配路由跳转 ([1a00e41](https://github.com/wkylin/pro-react-admin/commit/1a00e411ce9ccb7da782a1a27830c4ebbf6eece3))
- 多路由设置 ([e9022fc](https://github.com/wkylin/pro-react-admin/commit/e9022fc16903ac1dd9211a36392c2cfd2c67485e))
- 多页签订支持查询参数及动态路由 ([8d143a6](https://github.com/wkylin/pro-react-admin/commit/8d143a6b5475188bc44b7e3c8bf5cf3fb7f8f9ba))
- 构建置升级, 发布npm组件包 ([f1b722a](https://github.com/wkylin/pro-react-admin/commit/f1b722a28b38fdac8ebc0b0382d13e2457740cd6))
- 加密算法实验室 ([9987f89](https://github.com/wkylin/pro-react-admin/commit/9987f89740a149d2257e6a3f332ebbb617e3918e))
- 路由测试 ([91289c9](https://github.com/wkylin/pro-react-admin/commit/91289c9fb4f93ecf61025e97000bbb1c4113be56))
- 权限重构 ([d597c6e](https://github.com/wkylin/pro-react-admin/commit/d597c6ebf5793ffb3fb98a6fad1d433ddea4fe4f))
- 优化懒加载 ([c7db202](https://github.com/wkylin/pro-react-admin/commit/c7db202c512cc3f5bd592e7932bb12f1634c281d))
- 转让历史 ([976d189](https://github.com/wkylin/pro-react-admin/commit/976d1898ddb068d3e515c0463639fa3f985c49aa))
- 组织架构组件 ([c412374](https://github.com/wkylin/pro-react-admin/commit/c4123748e9d61b14bd0fc6f14f9798ad3e877155))
- alternation text ([ce1bcff](https://github.com/wkylin/pro-react-admin/commit/ce1bcffb225d0831835f8d010e3916d79403a3c4))
- animation gradient text ([c9fb7a6](https://github.com/wkylin/pro-react-admin/commit/c9fb7a6e69eb833ddc2d271056721ea442860645))
- animation list ([d7555b5](https://github.com/wkylin/pro-react-admin/commit/d7555b558969ff41821c23269e2d13373ff3e5c2))
- animation text ([ec67659](https://github.com/wkylin/pro-react-admin/commit/ec67659d7693cb75c4c7b23fe5f5d318200104af))
- avatar ([0e03bfb](https://github.com/wkylin/pro-react-admin/commit/0e03bfbb244fe229cf0155600c91ca3dca0513b8))
- axios download progress ([9324904](https://github.com/wkylin/pro-react-admin/commit/932490405413ec872421e4e46793bd3828ff5daf))
- backdrop filter ([7252cb3](https://github.com/wkylin/pro-react-admin/commit/7252cb36516eb16c8ad57b58d7981c528b84ea18))
- background-clip text ([11cb05d](https://github.com/wkylin/pro-react-admin/commit/11cb05d8df63f4f89e40101e5672051c30f91b79))
- bg gradient ([20a0c12](https://github.com/wkylin/pro-react-admin/commit/20a0c125bf243430d0e5f57e1dca558c2fc52e9a))
- border beam ([9f10097](https://github.com/wkylin/pro-react-admin/commit/9f10097568a050400bb10fbc570efaa3dc2f1c97))
- bread crumb ([17c61d5](https://github.com/wkylin/pro-react-admin/commit/17c61d5f5cc56d8aa6b53fe900046f33c5848ac6))
- chat gpt ([b6e6c0a](https://github.com/wkylin/pro-react-admin/commit/b6e6c0aebaa7d0eba63ea18269a5dcea30ccc5bf))
- chrome style tabs ([50d9d2a](https://github.com/wkylin/pro-react-admin/commit/50d9d2a5d65bfb65a177b1a82a815626bad17ea7))
- clear url after initial merge ([a336391](https://github.com/wkylin/pro-react-admin/commit/a336391fda8c0aa2751a87bb5c47759cf57c4c24))
- clock face ([6fcb2d1](https://github.com/wkylin/pro-react-admin/commit/6fcb2d14f3777abd0ad3094109ad39c6065daf53))
- compound pattern ([1a55402](https://github.com/wkylin/pro-react-admin/commit/1a55402b61005c1879fc5c2818b6ef7c91ddc4fc))
- contact ([d8f913c](https://github.com/wkylin/pro-react-admin/commit/d8f913cf2cb8cfd2120e9dff2891db1d8be4ebb7))
- content-disposition ([c375aab](https://github.com/wkylin/pro-react-admin/commit/c375aab863b92b93035e00640dca6f2187024104))
- delete animated list ([90c00d3](https://github.com/wkylin/pro-react-admin/commit/90c00d3208b226fb0ec02c64e0d73d2852ff2a20))
- delete draggle list ([481bf86](https://github.com/wkylin/pro-react-admin/commit/481bf867674e5c9f019a2c6d77100ed83113a9d0))
- delete script view ([46d5641](https://github.com/wkylin/pro-react-admin/commit/46d56419438257c633c6d27d64a2972bb9ae84de))
- demo ([4ed5d57](https://github.com/wkylin/pro-react-admin/commit/4ed5d57151a413b79e67580d256c794524756ed8))
- demo ([91e2b99](https://github.com/wkylin/pro-react-admin/commit/91e2b992b38e2bfe69b09dae4f67a08ca87455b8))
- desc box ([9b73966](https://github.com/wkylin/pro-react-admin/commit/9b73966349bdeaa3ffe7f10b4e1ab21eb68c7b01))
- draggalbe list ([2903060](https://github.com/wkylin/pro-react-admin/commit/2903060f0becae394b1da34fed4f0648cf607e4c))
- echart config ([15b9ebd](https://github.com/wkylin/pro-react-admin/commit/15b9ebd11bd0102fb9490bfe2a893367522076e7))
- echarts pie nest ([ad8867b](https://github.com/wkylin/pro-react-admin/commit/ad8867bbac1c95a92c6f830975b578a855e6cfd6))
- export pdf ([a4c34ac](https://github.com/wkylin/pro-react-admin/commit/a4c34ac901e56a977b4f866e12ddea6db3056600))
- fix carouse ([e46d5dd](https://github.com/wkylin/pro-react-admin/commit/e46d5dd8595ff9977923a13380052062d2385514))
- fix control warning ([af4ccd2](https://github.com/wkylin/pro-react-admin/commit/af4ccd276b0f2c45a664d54fa8a24c84d149821b))
- fix github login ([5bae930](https://github.com/wkylin/pro-react-admin/commit/5bae9306cb06459f44d44344cf1c9ec5e3be4643))
- fix icon ([c37a3d5](https://github.com/wkylin/pro-react-admin/commit/c37a3d58668e82aa2647c9ecb524a0dad415454a))
- fix vite landing page ([5924ad1](https://github.com/wkylin/pro-react-admin/commit/5924ad1a449a35d9888d89209ccbdfe640c897ad))
- flip link ([f9c092c](https://github.com/wkylin/pro-react-admin/commit/f9c092c9ae869eac5d802be19bcfa5a08b77aed0))
- float icons ([e01c251](https://github.com/wkylin/pro-react-admin/commit/e01c251b11c30b4ff6c5788d0d4161eb665f8d45))
- footer ([fa28e46](https://github.com/wkylin/pro-react-admin/commit/fa28e461dfde2f937d69016257567313c021bab8))
- generate unique hex ([08dd2f1](https://github.com/wkylin/pro-react-admin/commit/08dd2f144f1594ddcf3c0507eb7f6a062f10d99e))
- git wrapped ([dc9d905](https://github.com/wkylin/pro-react-admin/commit/dc9d9058a2b261c71374d3dfa420bedc01ff902b))
- github auth ([ee25a8c](https://github.com/wkylin/pro-react-admin/commit/ee25a8cc2efdb4a77ead4cf51cb4d25ec1fd0a64))
- github oauth ([54d833d](https://github.com/wkylin/pro-react-admin/commit/54d833ddd8690fb6ad2d8d18ac433405a68a3f80))
- gpt image ([fd07ee6](https://github.com/wkylin/pro-react-admin/commit/fd07ee60d45c3cdf7ad01006adb6179e2a0f19f9))
- gradient tracing ([a6b92c4](https://github.com/wkylin/pro-react-admin/commit/a6b92c4431ccc73da4c39003093b26e69fc0b3af))
- gradient tracing ([6a3f347](https://github.com/wkylin/pro-react-admin/commit/6a3f3479d2a83f64ad9ae94df671be3957aa494a))
- gradient trancing ([ae71088](https://github.com/wkylin/pro-react-admin/commit/ae710881862cc7aa2bea073b865c5f927dd75b25))
- i18n key ([b4c6db1](https://github.com/wkylin/pro-react-admin/commit/b4c6db1baba725839f96f4b39480cc605c70cf7a))
- item circle ([17fbc22](https://github.com/wkylin/pro-react-admin/commit/17fbc22ad3685f913df9c01e30b816d3828b562b))
- keep alive activation ([50cfc2a](https://github.com/wkylin/pro-react-admin/commit/50cfc2a4273d2e2c7e5c29dd63492d7beb0f490c))
- linear ([3247c4a](https://github.com/wkylin/pro-react-admin/commit/3247c4ae404621f3d9c00ba1adcbf76b9a1a059f))
- loading ([51cff24](https://github.com/wkylin/pro-react-admin/commit/51cff24d462d01e92806049be9065c3c94c7ac88))
- logo ([818fc58](https://github.com/wkylin/pro-react-admin/commit/818fc589d16cf6192aac03c4c0f571e35bb30898))
- logo slider ([eb38795](https://github.com/wkylin/pro-react-admin/commit/eb3879538c36a9c65f38199685b99fc27fbbe4d6))
- main overflow auto ([21add96](https://github.com/wkylin/pro-react-admin/commit/21add961f68f9365c9038f334eb2db05fff67504))
- menu search ([8af7c09](https://github.com/wkylin/pro-react-admin/commit/8af7c094cb3227efb41e621d8dd82371e3d0c596))
- mouse move trail ([2323935](https://github.com/wkylin/pro-react-admin/commit/2323935ea82e2f9115d682230b7e4e10ded720aa))
- move dot ([af8f741](https://github.com/wkylin/pro-react-admin/commit/af8f7418a7a29d0e46ea5be12a729f09636b198c))
- mp3 dynamically set css variables ([3f5f60c](https://github.com/wkylin/pro-react-admin/commit/3f5f60cfe30fe4e3fbfadd7ca7a83e3ca65d46aa))
- music ([117f0c4](https://github.com/wkylin/pro-react-admin/commit/117f0c4490b1782d8243c8fe14284b53559ec00a))
- music player ([11204e0](https://github.com/wkylin/pro-react-admin/commit/11204e0ad2cc0244083fbec6deb1788f0980ef81))
- my portfilo ([75deecf](https://github.com/wkylin/pro-react-admin/commit/75deecfc22d90dcc403ce5d47698df281cd7542f))
- net work status ([32a7dbe](https://github.com/wkylin/pro-react-admin/commit/32a7dbeee8855a439992b4bdb7bcc6925c9719d2))
- notifications ([1017ba4](https://github.com/wkylin/pro-react-admin/commit/1017ba40d0abfba878f335b32a92df1f10871a80))
- **notifications:** make table scroll responsive and fixed bottom-right pagination ([296862b](https://github.com/wkylin/pro-react-admin/commit/296862b4b871477d6d2c44b88c08edaa7759df84))
- on view ([79be149](https://github.com/wkylin/pro-react-admin/commit/79be149b3be9b111a8f83c950112ebfaf1092354))
- org chart ([2659ae1](https://github.com/wkylin/pro-react-admin/commit/2659ae1309ca783906ac4093c27568c94448b50b))
- org chart ([edc95a2](https://github.com/wkylin/pro-react-admin/commit/edc95a2d4805750562f15ec35c1e332f1d06b3b2))
- pdf view ([2d70071](https://github.com/wkylin/pro-react-admin/commit/2d70071754a57b560eedfb43ce97a287f349af65))
- permission ([1e0cb7f](https://github.com/wkylin/pro-react-admin/commit/1e0cb7f3691a5a219a08c7fea7e790819afeb34b))
- permission ([73d1705](https://github.com/wkylin/pro-react-admin/commit/73d170552c916d76d7e75ab82807b34375eea518))
- portfilo ([f6e761a](https://github.com/wkylin/pro-react-admin/commit/f6e761a54840d0d5f70940678b414617a52a3301))
- portfilo ([c85816b](https://github.com/wkylin/pro-react-admin/commit/c85816b6c6751a095feb040d6e72c1d8730df441))
- portfilo ([305345a](https://github.com/wkylin/pro-react-admin/commit/305345a4023aea994958330b6112bc32874333da))
- profile ([34ae6da](https://github.com/wkylin/pro-react-admin/commit/34ae6daec6a8ed245ae134fd40f723902da81610))
- profile ([6099a83](https://github.com/wkylin/pro-react-admin/commit/6099a83c4aef0ae747c2100a86649493bc657893))
- react hooks use hover mounted ([a70bc7f](https://github.com/wkylin/pro-react-admin/commit/a70bc7fc79b8ad53922333aa72fef6ba470beb87))
- react v19 create root options ([89a180a](https://github.com/wkylin/pro-react-admin/commit/89a180ac9729b48b97c00583460ade21777a2247))
- react19 antd5 ([48ef24e](https://github.com/wkylin/pro-react-admin/commit/48ef24ebe94f2cbbe27bfc9d83fd99fe920578aa))
- refactor ([4d1d205](https://github.com/wkylin/pro-react-admin/commit/4d1d205c8245c64cc9c4b96e722feeebcb927263))
- responsive table ([6816f87](https://github.com/wkylin/pro-react-admin/commit/6816f87d3040cec9b377b813bf7b4f40d4d7f5ab))
- responsive table ([fccb1fb](https://github.com/wkylin/pro-react-admin/commit/fccb1fbd701a321a758af95bd354c4612c9c886b))
- responsive talbe ([1222e8a](https://github.com/wkylin/pro-react-admin/commit/1222e8a3fb9605ed2148512b1cf1a40d5faf54f8))
- responsiveTable add apiRef ([f6777e7](https://github.com/wkylin/pro-react-admin/commit/f6777e710a63fd4704cd61104d2c043bfe2e5a19))
- Routing Optimization ([29d640a](https://github.com/wkylin/pro-react-admin/commit/29d640a309341d1e5c18d382ed0a868424c226ca))
- script view ([c138a18](https://github.com/wkylin/pro-react-admin/commit/c138a18deea6ea7edef863dc7f978154d7ffa0d8))
- script view ([dadb8b7](https://github.com/wkylin/pro-react-admin/commit/dadb8b731864e844b295c6c9fe0ce795d630b85e))
- sign in signup ([1b69778](https://github.com/wkylin/pro-react-admin/commit/1b697782e26f247c0e1acc98c4b2286b2a2978bc))
- slide border button ([6c891f3](https://github.com/wkylin/pro-react-admin/commit/6c891f398625defe859cbe5c87941cb17e556d22))
- slider ([d83603d](https://github.com/wkylin/pro-react-admin/commit/d83603d2cbdae25ca071e004d7ae3e42ff90d385))
- slider image ([a63ea29](https://github.com/wkylin/pro-react-admin/commit/a63ea29b415ab38fb07fbfc2efe6dc86944fbb14))
- star background ([12f97b5](https://github.com/wkylin/pro-react-admin/commit/12f97b5859575597e04e7a6dc19e4fbe996e2c86))
- star fall ([d1500f5](https://github.com/wkylin/pro-react-admin/commit/d1500f590d0ad00c2e3a44f7c6885cdf9cbb6502))
- statistic card ([cb7396f](https://github.com/wkylin/pro-react-admin/commit/cb7396f7a3095bdfba0e628628d394d35382fc71))
- statistic card ([5043ef5](https://github.com/wkylin/pro-react-admin/commit/5043ef5fa4d1e08eb1e7585abfb55b3c750a15aa))
- sticky card ([3bd6781](https://github.com/wkylin/pro-react-admin/commit/3bd67812a8129b3f8ce8b1f82aa15850a122f2d5))
- sticky footer ([71d37f5](https://github.com/wkylin/pro-react-admin/commit/71d37f52c92bf319dd97f183ca0784edc50cddae))
- sticky footer ([f2d82fc](https://github.com/wkylin/pro-react-admin/commit/f2d82fc1b1fcf8a05ab5b492444bf0ea7d37c46d))
- story book ([e9d758d](https://github.com/wkylin/pro-react-admin/commit/e9d758d7407e240ee8364d5df757ff03342914d3))
- sub route ([a746d35](https://github.com/wkylin/pro-react-admin/commit/a746d35a1261fe16a7f6a34234295af703a04904))
- sub system init ([29427b9](https://github.com/wkylin/pro-react-admin/commit/29427b9e9aabe9842028fa4c4f2c0edcbdfcc937))
- svg path ([56ded06](https://github.com/wkylin/pro-react-admin/commit/56ded06556cbd61ff21c38e2c1917e077aa6fced))
- **table:** add ResponsiveTable component and refactor NotificationsPage to use it ([68e47da](https://github.com/wkylin/pro-react-admin/commit/68e47dacfb2626761257066f7548568cc7ffe999))
- tag card ([474a86a](https://github.com/wkylin/pro-react-admin/commit/474a86ae16fe61664d8339a418159bb01aa1f02d))
- tailwindcss animation ([533d810](https://github.com/wkylin/pro-react-admin/commit/533d810c298d3baada39c392a5597d37e3a2ba72))
- tailwindcss theme customizing ([b39079d](https://github.com/wkylin/pro-react-admin/commit/b39079d51067813833a7e0dd9f7a59498e3219b5))
- test.e2e ([b74c427](https://github.com/wkylin/pro-react-admin/commit/b74c4279bd063a437083cbe216028f4b703b14f4))
- testing-library/react jest ([2db5df9](https://github.com/wkylin/pro-react-admin/commit/2db5df9e51581c0920778e63d91ab29d0b3d96fd))
- text reveal ([26a6e08](https://github.com/wkylin/pro-react-admin/commit/26a6e082a707ed2ff21c4417817c567403d6bca3))
- theme setting ([61e0405](https://github.com/wkylin/pro-react-admin/commit/61e0405f75149eb918489699bac6c8a3897e7208))
- translate ([624283c](https://github.com/wkylin/pro-react-admin/commit/624283cee6a29b85372a8998f5b2904e3f2d9d3e))
- trapezoid tab ([5120f70](https://github.com/wkylin/pro-react-admin/commit/5120f7080370db8591fa767bb9cf068615ef1e71))
- update ([521990a](https://github.com/wkylin/pro-react-admin/commit/521990acce67a869466be82d0e75fa3307ef05c4))
- update music ([c707421](https://github.com/wkylin/pro-react-admin/commit/c7074215ebe94963f911458ba855da1faf77f6ef))
- update pkg ([e43f779](https://github.com/wkylin/pro-react-admin/commit/e43f77931df81b6c6553b96ba56cfa13518c7146))
- use copy ([177d1d5](https://github.com/wkylin/pro-react-admin/commit/177d1d5ec284d72b4bae0909a8fb7f1cdc49644d))
- use table ([a03cefa](https://github.com/wkylin/pro-react-admin/commit/a03cefaef0ded4a7a09679966dacf3b93e58bbbd))
- video play ([2d59015](https://github.com/wkylin/pro-react-admin/commit/2d5901581b570182da80fcf2e682cd4d6c9f09e1))
- wallet png ([d491ceb](https://github.com/wkylin/pro-react-admin/commit/d491ceb16391fc8936b9aadf76a7e4e6d451f2a4))
- wave ([2086100](https://github.com/wkylin/pro-react-admin/commit/2086100a0ebca4f67c519c150b207cf8f45b971e))

### Performance Improvements

- perf ([12b9902](https://github.com/wkylin/pro-react-admin/commit/12b9902f12138ea8f31b3015ac6de9912f75d0c5))
- table key ([ca052fa](https://github.com/wkylin/pro-react-admin/commit/ca052fa4764dffd06c279da47a8b8331f1b252b5))

# [2.0.0](https://github.com/wkylin/pro-react-admin/compare/v1.5.0...v2.0.0) (2025-02-10)

### Bug Fixes

- mjs fully specified false ([00d5371](https://github.com/wkylin/pro-react-admin/commit/00d5371a6e1e73835f3629d0965794d19cb0eaee))
- scale ([3edb31c](https://github.com/wkylin/pro-react-admin/commit/3edb31c0f3257d5f8590d3a42c4e7189fc6488f2))

### Features

- count up ([59d146a](https://github.com/wkylin/pro-react-admin/commit/59d146a9eb6d61b4f2dcf7dc093d717cc2b883f9))
- dotted stepper ([e3d58f0](https://github.com/wkylin/pro-react-admin/commit/e3d58f0da187bda26920745d71865dbf49028370))
- gradual spacing ([ebdf934](https://github.com/wkylin/pro-react-admin/commit/ebdf934201b86f09e2f07bc1952d28fa04107fdd))
- icon cloud ([117fd0a](https://github.com/wkylin/pro-react-admin/commit/117fd0a96ce19e9554fe32682ea08bae4a115e8a))
- linear gradient ([0e613fc](https://github.com/wkylin/pro-react-admin/commit/0e613fcfb07e561b2802db04ba6515f950dff92e))
- mask image ([1f7a0e4](https://github.com/wkylin/pro-react-admin/commit/1f7a0e4d6e7619d093b6af763b4ee2f32cd2fb03))
- motion blur fade ([b5be86e](https://github.com/wkylin/pro-react-admin/commit/b5be86e5499c21740bf04ea6813b86cbe28cd91b))
- motion in view ([cf0adef](https://github.com/wkylin/pro-react-admin/commit/cf0adef84df82c2a13b4e549039e5ddcc5236468))
- react v19 ([58c0094](https://github.com/wkylin/pro-react-admin/commit/58c0094b5b18f04b77f405a7a568e9c37bc3c415))
- responsive masonry ([8174ae3](https://github.com/wkylin/pro-react-admin/commit/8174ae3ab6b3aca0c4e4921bf7b8e4fa6fb2a4b2))
- sand pack ([8ec0b1b](https://github.com/wkylin/pro-react-admin/commit/8ec0b1bf46ccf2d9bb356e48c4f11326fadeed17))
- skeleton ([04785f1](https://github.com/wkylin/pro-react-admin/commit/04785f1af61fac5565a5df74ffc5de2b5b0dd3d6))
- testimonial carousel ([d4ce382](https://github.com/wkylin/pro-react-admin/commit/d4ce3827db1348a9a43fc29d3f261b7987ef4ac9))
- use velocity ([1123806](https://github.com/wkylin/pro-react-admin/commit/11238066c34e04748511c00671d4e42da1545051))
- violet gradient ([511778f](https://github.com/wkylin/pro-react-admin/commit/511778fed4febade61ea17f7741650172092b7bd))

# [1.5.0](https://github.com/wkylin/pro-react-admin/compare/v1.4.0...v1.5.0) (2025-01-23)

### Bug Fixes

- background clip text ([2cfb22f](https://github.com/wkylin/pro-react-admin/commit/2cfb22fc3c33159f7a5d622f0693b0133ffb0daa))
- canvas ([8d3f731](https://github.com/wkylin/pro-react-admin/commit/8d3f73101ddc0576d8cc76ab945b5167e8085f2e))
- css ([7ce5815](https://github.com/wkylin/pro-react-admin/commit/7ce5815a96ac1a7b9694700176fa8e50fa4fe612))
- error ([e688ebc](https://github.com/wkylin/pro-react-admin/commit/e688ebc154e06e95c6a1e283da6befb496e44e2e))
- fix ([0f1cb75](https://github.com/wkylin/pro-react-admin/commit/0f1cb7510ef5483fa55b859041fb457475107e57))
- fix build error ([0d0f925](https://github.com/wkylin/pro-react-admin/commit/0d0f92590ec5730f8501c81ffe46573137190cf3))
- fix error for vercel.app ([a0a5c1d](https://github.com/wkylin/pro-react-admin/commit/a0a5c1ddb81088e32fa614640385ba18e5f35566))
- fix react ([97ab41c](https://github.com/wkylin/pro-react-admin/commit/97ab41cd5a28305c3b0cb39113e8244aab9872e7))
- fix warn ([129cecf](https://github.com/wkylin/pro-react-admin/commit/129cecfcada719dfe204b26927de75f0776c5c47))
- react ([da6eacf](https://github.com/wkylin/pro-react-admin/commit/da6eacf0ccd4b89cb4f5d736a4fbae2c6897b73d))
- react echarts ([fc08380](https://github.com/wkylin/pro-react-admin/commit/fc0838016304a612c04e886c5be496f1fd9927c4))
- react is not defined ([91c715c](https://github.com/wkylin/pro-react-admin/commit/91c715c73373107c1a05300befe91158aba8d3c6))
- react is not defined ([233dc2e](https://github.com/wkylin/pro-react-admin/commit/233dc2edb711f41b0eb031e578816273b3951092))
- sparkles ([fd533ce](https://github.com/wkylin/pro-react-admin/commit/fd533ce652fa70e5060a8781bd142e23b6e5314a))
- type error ([1a598a9](https://github.com/wkylin/pro-react-admin/commit/1a598a9780eee354cfd8745e71ce30d32dd51981))
- update tailwind v4 ([a0dc9d3](https://github.com/wkylin/pro-react-admin/commit/a0dc9d363fd064f9c92f3a37cd1adecf5bfe2e2c))
- update tailwind v4 ([e3d9601](https://github.com/wkylin/pro-react-admin/commit/e3d96010b14304faeb7df04e30f2ed8a5fff07d9))

### chore

- **2:** 23 ([f947bea](https://github.com/wkylin/pro-react-admin/commit/f947bea69cf8cd7bfd2d9e9e4531740bfc4000e7))
- **adf:** a ([4f16637](https://github.com/wkylin/pro-react-admin/commit/4f166372dde4f9b06e89da202019e2a45d34e9d7))

### Features

- 数字签名 ([39c5817](https://github.com/wkylin/pro-react-admin/commit/39c5817bd4d0cc7fd052a2f40ecb771510f6460e))
- backdrop filter ([6ab8aa0](https://github.com/wkylin/pro-react-admin/commit/6ab8aa0dd97dcb3ec059cebcd3472236add9ece7))
- beams ([2c7da86](https://github.com/wkylin/pro-react-admin/commit/2c7da863c775d88690dbd50db5d7e7c43347ca15))
- blur text ([323579c](https://github.com/wkylin/pro-react-admin/commit/323579c5ab221c8db01659fabbc988c1af4d6d86))
- circled highlight ([aa52859](https://github.com/wkylin/pro-react-admin/commit/aa528591907fe915ee453e0cd55f63fc5e5acde1))
- client react direction ([6a30929](https://github.com/wkylin/pro-react-admin/commit/6a309299bf5ebd39bc832e170326edfb7c777088))
- clsx ([fe249a9](https://github.com/wkylin/pro-react-admin/commit/fe249a91c7ab66bc510af940a8e86549a2adaf95))
- compare ([e746c7f](https://github.com/wkylin/pro-react-admin/commit/e746c7ff929d53523c7f0a5ecd2a3c5d4963a20f))
- compare ([ba96152](https://github.com/wkylin/pro-react-admin/commit/ba961526a9972b409beeef4c41e0d1cc1659a694))
- content placeholder ([d819f58](https://github.com/wkylin/pro-react-admin/commit/d819f588278c306152ed697c6f41748373299198))
- count up ([958a799](https://github.com/wkylin/pro-react-admin/commit/958a7997e50c6a56ee1f8428e05163928ad5ce31))
- css dropping ([8977262](https://github.com/wkylin/pro-react-admin/commit/8977262c71931521329cddf932e260a99112216a))
- delete boxes ([98ae1fe](https://github.com/wkylin/pro-react-admin/commit/98ae1fece32de26e5d0b1bd16916ec770ec8bd28))
- delete rate ([e040e8e](https://github.com/wkylin/pro-react-admin/commit/e040e8e11785d871d1e13bf9ab58210bad74aa4f))
- dot mask background ([ddacb4a](https://github.com/wkylin/pro-react-admin/commit/ddacb4ac6439c47a80ab15a47fcb5b6585073c32))
- feature slider ([c17a9f1](https://github.com/wkylin/pro-react-admin/commit/c17a9f1574f35a6a293437b2cc9b7d6752b5dfed))
- fix css ([750ca1e](https://github.com/wkylin/pro-react-admin/commit/750ca1e71f1eb0511e7d8bd38d284fef0aa38602))
- float any ([0304695](https://github.com/wkylin/pro-react-admin/commit/0304695b43f0ae6620c79230993b4339232da2ff))
- get bounding client rect ([a4d577f](https://github.com/wkylin/pro-react-admin/commit/a4d577ffde146a20afba05611365e637ff7cf650))
- gh skyline ([0ca41de](https://github.com/wkylin/pro-react-admin/commit/0ca41dec5a567f5f2a10a04e1e0bd26ffc5ca331))
- iframe sandbox allow ([667d614](https://github.com/wkylin/pro-react-admin/commit/667d6141b1bef268755c34c2b367bcae151e70bf))
- masonry style ([2303c4e](https://github.com/wkylin/pro-react-admin/commit/2303c4ea89b446d45dbb4787eba454a80619b8d4))
- meteors ([e14c29f](https://github.com/wkylin/pro-react-admin/commit/e14c29f3ad519989f3ec9ab4652c980a4c1f6072))
- meteors and sparkles ([396d6c8](https://github.com/wkylin/pro-react-admin/commit/396d6c8a416a4cdbd0f6d440c9123185d45f5dc5))
- motion ([5982720](https://github.com/wkylin/pro-react-admin/commit/5982720caa06eab6f4b4dc527f567132f6690f34))
- motion ([5df95d1](https://github.com/wkylin/pro-react-admin/commit/5df95d1fac6ea2efd23d479c373607bdb49996bd))
- motion ([7c0f009](https://github.com/wkylin/pro-react-admin/commit/7c0f0098fc2c80fb1df4353d2f99b0069c633b58))
- motion container target offset ([9cfad3c](https://github.com/wkylin/pro-react-admin/commit/9cfad3c633503afa3fb81f5188808b1f26e186d4))
- motion direction ([b0f9b21](https://github.com/wkylin/pro-react-admin/commit/b0f9b218d101f4067c2ed4e6a7687031bb85f247))
- motion react ([8c3d5b2](https://github.com/wkylin/pro-react-admin/commit/8c3d5b2dc1bb625451e9cd0795e913e56acf6a10))
- motion sticky ([fd42ce2](https://github.com/wkylin/pro-react-admin/commit/fd42ce20f63971efe81794bd5ba5423de8982ae6))
- motion sticky ([b2d71bb](https://github.com/wkylin/pro-react-admin/commit/b2d71bbf5c431eaf65ea41a3aff4242576fb8b58))
- motion transform style 3d ([6a7b46d](https://github.com/wkylin/pro-react-admin/commit/6a7b46d6ea3b7f298228beb72c942b165a42c416))
- motoin sticky ([08bb1be](https://github.com/wkylin/pro-react-admin/commit/08bb1be83494d56af9829baf2dcd8547a9c6a03b))
- no update pkg ([cacf4e2](https://github.com/wkylin/pro-react-admin/commit/cacf4e2f3e18e33154dae5c9a1f35d9f86d08c06))
- number flow ([d45a776](https://github.com/wkylin/pro-react-admin/commit/d45a77680489f08eeb948a3ef43b4024795a0427))
- pkg update ([42e0a1f](https://github.com/wkylin/pro-react-admin/commit/42e0a1f1e7969b8fbb96c0485ce42c73da3e9eeb))
- point move ([4cbef4e](https://github.com/wkylin/pro-react-admin/commit/4cbef4ec5dfe91e79cf41324f0d6ae2d26af7729))
- pointer move ([dc38319](https://github.com/wkylin/pro-react-admin/commit/dc38319f61797d0c2a64149ee9e59fd650f54f03))
- pro tabs sticky ([34fcf58](https://github.com/wkylin/pro-react-admin/commit/34fcf58503c32cdfc17e89fba01b3f35de121131))
- promise catch ([e029861](https://github.com/wkylin/pro-react-admin/commit/e029861b5ab69f6820a6fc888d040e833227644b))
- react ([da07d8f](https://github.com/wkylin/pro-react-admin/commit/da07d8f2edebd18ecb3fcc22b4341d0b748d9ad6))
- react animation ([008b20b](https://github.com/wkylin/pro-react-admin/commit/008b20b0510ec2611673c80796c197e6165e47aa))
- react hooks ([300a300](https://github.com/wkylin/pro-react-admin/commit/300a3009389d6c4b65ce29bad6d603762e36302d))
- react marquee ([66abf46](https://github.com/wkylin/pro-react-admin/commit/66abf46f277396c7d56d23090d5a9bfb937328c5))
- react masonry container ([1a18687](https://github.com/wkylin/pro-react-admin/commit/1a186877334df298f252c0ea2697609e595d4725))
- react motion ([08a7ffc](https://github.com/wkylin/pro-react-admin/commit/08a7ffc08ac7d88300d04ac15e36e5880514431b))
- react motion ([b7fa021](https://github.com/wkylin/pro-react-admin/commit/b7fa0218507ed5bddc99c6a233dcf46febc1658b))
- scratch to reveal ([7c38ff4](https://github.com/wkylin/pro-react-admin/commit/7c38ff4a70556cd66250743233abc2c14c4c23c6))
- scroll animation ([8c67150](https://github.com/wkylin/pro-react-admin/commit/8c6715036ade1fad544918bc2847b4316715d750))
- scroll direction position ([4ee0b89](https://github.com/wkylin/pro-react-admin/commit/4ee0b89742b011dd63d9cea2bd4bbdc7b1b163f4))
- shifting card ([944515d](https://github.com/wkylin/pro-react-admin/commit/944515d65ec8367b3ae28406e9ba8ac38ec39df5))
- shiki ([685a67c](https://github.com/wkylin/pro-react-admin/commit/685a67c220d33670df13fd56b1cfcd3b6445d4c4))
- shiki code ([514ba13](https://github.com/wkylin/pro-react-admin/commit/514ba132410ec422890c03cea7b0e2f30bdcf9e9))
- shiki code highlighter ([8fe534c](https://github.com/wkylin/pro-react-admin/commit/8fe534c88856693bf5c4d0ea45d4f50b269bfe44))
- skeleton ([55900e3](https://github.com/wkylin/pro-react-admin/commit/55900e3b3758465902be3ec5e9ac067f6dba9773))
- slider linear ([3c3800b](https://github.com/wkylin/pro-react-admin/commit/3c3800b17b76e41b0196767998aab27dcf2800f6))
- sparkles text ([a36e6ad](https://github.com/wkylin/pro-react-admin/commit/a36e6ad5802433974290d3c62de031f74669c2b7))
- spot light ([c8cea37](https://github.com/wkylin/pro-react-admin/commit/c8cea37e5e522d955885b7113dd2c5f526daac68))
- spotlight border ([1f73a41](https://github.com/wkylin/pro-react-admin/commit/1f73a4191cc49038c403afa52f3109566c869f1c))
- squares grid ([ab02d79](https://github.com/wkylin/pro-react-admin/commit/ab02d793b007eec9403696373607480826037460))
- stars ([b45b1e1](https://github.com/wkylin/pro-react-admin/commit/b45b1e152715285b14a5abba823ebc8fc92c2a20))
- static stepper ([3559b4f](https://github.com/wkylin/pro-react-admin/commit/3559b4f3e5e4177650f44f88c481e7b0eefe8215))
- style ([f62303a](https://github.com/wkylin/pro-react-admin/commit/f62303ac014cea94e7dabce636744b1a0d37aaca))
- tag cloud ([274ab66](https://github.com/wkylin/pro-react-admin/commit/274ab662775bf6393bc91b0ad4086764d1920485))
- text loader ([624ad0f](https://github.com/wkylin/pro-react-admin/commit/624ad0fc368f0511c0e1a4957b743e587b350720))
- transform rotate ([f1dc800](https://github.com/wkylin/pro-react-admin/commit/f1dc800d3e8ad5bb9a950d5e71c8a3024861f209))
- type loop ([47f880d](https://github.com/wkylin/pro-react-admin/commit/47f880d280a1e552eb1f3ec3706018be92e9f9ed))
- type writer ([1fc8a0d](https://github.com/wkylin/pro-react-admin/commit/1fc8a0d26b80333cc93a9eb892b9f50d49ae562e))
- use copy ([b5b06f5](https://github.com/wkylin/pro-react-admin/commit/b5b06f52b284adcdcfbb20801de6c2d284464121))
- use random interval ([d7e4cf6](https://github.com/wkylin/pro-react-admin/commit/d7e4cf68f7abdb80e8b59eb86b0a66053b6a7fcd))
- use video ([c101256](https://github.com/wkylin/pro-react-admin/commit/c1012569e1b7a723162180039453358867cafa70))
- view img ([9ed8c15](https://github.com/wkylin/pro-react-admin/commit/9ed8c15684ec84c11828df402601760b0131a35f))

### BREAKING CHANGES

- **2:** y

y

- **adf:** y

2

# [1.4.0](https://github.com/wkylin/pro-react-admin/compare/v1.3.0...v1.4.0) (2024-11-28)

# [1.3.0](https://github.com/wkylin/pro-react-admin/compare/v1.2.0...v1.3.0) (2024-11-28)

### Bug Fixes

- animation ([0985332](https://github.com/wkylin/pro-react-admin/commit/098533283c842865ea0d00b9954ddef2d90d1045))
- answer display ([026fc44](https://github.com/wkylin/pro-react-admin/commit/026fc44af9a3210231e307735ff8e1db780c5361))
- chatgpt fetch reader ([b06c395](https://github.com/wkylin/pro-react-admin/commit/b06c395cba2ca812f1754c1260fbd8687c97daa1))
- debugger ([3b848c3](https://github.com/wkylin/pro-react-admin/commit/3b848c3693713f74df7a6fff2dea7d7159014691))
- delete console ([e593793](https://github.com/wkylin/pro-react-admin/commit/e59379389c71189efb50a8051052ea7246d73f4d))
- Dockerfile to reduce vulnerabilities ([507caa4](https://github.com/wkylin/pro-react-admin/commit/507caa41b98f6d8b188582ec783b9a3a90efab83))
- Dockerfile to reduce vulnerabilities ([84e1f99](https://github.com/wkylin/pro-react-admin/commit/84e1f99c0b97fa8eb5a876418323fb827fe1e29b))
- Dockerfile to reduce vulnerabilities ([efbea96](https://github.com/wkylin/pro-react-admin/commit/efbea96b7512001a8f9466bb153af51bb06c5861))
- Dockerfile to reduce vulnerabilities ([17f9234](https://github.com/wkylin/pro-react-admin/commit/17f92349038d2ba1c65fd0fcc37109af7658f1c5))
- eslint noconfig ([4ab4115](https://github.com/wkylin/pro-react-admin/commit/4ab4115c1e3c65692f9faa14238c9a9d44a613c3))
- html2png ([abd1ce4](https://github.com/wkylin/pro-react-admin/commit/abd1ce43fcf023b9298c5629297469a9478e04e8))
- iframe fix ([b2432fd](https://github.com/wkylin/pro-react-admin/commit/b2432fd1daccd94a1e29e7a8e50cbccbd972cb2a))
- open api error ([a0324ef](https://github.com/wkylin/pro-react-admin/commit/a0324ef7e0ebac2c15527320bee7bd34badc2289))
- package.json & package-lock.json to reduce vulnerabilities ([7e38c40](https://github.com/wkylin/pro-react-admin/commit/7e38c4056495a12eaf013be845baeb52439708db))
- package.json & package-lock.json to reduce vulnerabilities ([d454d62](https://github.com/wkylin/pro-react-admin/commit/d454d62887102d10f88e0afc969d0f257474bc9a))
- package.json & package-lock.json to reduce vulnerabilities ([e6ee171](https://github.com/wkylin/pro-react-admin/commit/e6ee1718570153b6e77fd688f554e77597a0375a))
- package.json & package-lock.json to reduce vulnerabilities ([c4b309c](https://github.com/wkylin/pro-react-admin/commit/c4b309c9525383dc77de0e32455ea947595d4cf7))
- react ([bca5a84](https://github.com/wkylin/pro-react-admin/commit/bca5a8480a2021091d57118eeaa13f3ba91b6dd9))
- sonar scanner ([196bf03](https://github.com/wkylin/pro-react-admin/commit/196bf03e6df3a8e3fdd52e1f7a9f2a945ec4c82d))
- sonar scanner ([e539666](https://github.com/wkylin/pro-react-admin/commit/e53966686584cf1517d4dda80744ef0fcf41d157))
- sonarqube scanner ([0ed957e](https://github.com/wkylin/pro-react-admin/commit/0ed957ef96dc9b57ce514df930f371c4560a72f8))
- upgrade @react-three/drei from 9.108.3 to 9.109.2 ([481288c](https://github.com/wkylin/pro-react-admin/commit/481288cabf4099127d80e7430e218db29b9252b1))
- upgrade @react-three/drei from 9.88.2 to 9.88.7 ([2c18f50](https://github.com/wkylin/pro-react-admin/commit/2c18f50c7937bd6c9af75548f65e63b9393196c4))
- upgrade @react-three/drei from 9.88.7 to 9.88.11 ([417bbab](https://github.com/wkylin/pro-react-admin/commit/417bbabe7ea69c43863e9e5007cd9edafcf538e0))
- upgrade @react-three/drei from 9.89.3 to 9.90.0 ([f8ed5bb](https://github.com/wkylin/pro-react-admin/commit/f8ed5bb59510e44ac9000dc391ba595f58e7f08a))
- upgrade @react-three/drei from 9.90.0 to 9.92.1 ([62deb6b](https://github.com/wkylin/pro-react-admin/commit/62deb6b7e43d04b3d59d9952eb01602f63344da1))
- upgrade @react-three/fiber from 8.14.5 to 8.15.10 ([a7f216b](https://github.com/wkylin/pro-react-admin/commit/a7f216b32e512db39225d1e71e50514ca5b6e158))
- upgrade @sentry/react from 7.73.0 to 7.77.0 ([9207188](https://github.com/wkylin/pro-react-admin/commit/920718857885bde5d457d932635eab617cc89b3d))
- upgrade @sentry/react from 7.84.0 to 7.85.0 ([a0c7e32](https://github.com/wkylin/pro-react-admin/commit/a0c7e32bae95c40867863b454cb3b40ba1cd9721))
- upgrade @sentry/react from 8.15.0 to 8.18.0 ([b149276](https://github.com/wkylin/pro-react-admin/commit/b149276c51391490408e85907d513a421b53adfd))
- upgrade @sentry/tracing from 7.114.0 to 7.118.0 ([0e32b6a](https://github.com/wkylin/pro-react-admin/commit/0e32b6ad2a288547c23d23dbee82e4ba4e156f16))
- upgrade @sentry/tracing from 7.74.0 to 7.75.1 ([1793918](https://github.com/wkylin/pro-react-admin/commit/1793918bc47501842cdd5fb7dcbf96b21489df5f))
- upgrade @sentry/tracing from 7.84.0 to 7.86.0 ([e144599](https://github.com/wkylin/pro-react-admin/commit/e14459911e1c77db2d91d3a8c811c4f15567fb66))
- upgrade @types/three from 0.157.0 to 0.158.2 ([26a454b](https://github.com/wkylin/pro-react-admin/commit/26a454bade22658fc16e3178adbc95de7a2a975d))
- upgrade antd from 5.11.5 to 5.12.2 ([1d92811](https://github.com/wkylin/pro-react-admin/commit/1d9281134332da348040553943247d69d290e110))
- upgrade mongoose from 7.6.10 to 7.6.11 ([f988a67](https://github.com/wkylin/pro-react-admin/commit/f988a67274828457c530b3e699e6e67e09185830))
- upgrade mongoose from 7.6.11 to 7.6.12 ([9764217](https://github.com/wkylin/pro-react-admin/commit/9764217b81e6fc419c59458c905cd1f6c8e99f7b))
- upgrade mongoose from 7.6.12 to 7.6.13 ([47c5316](https://github.com/wkylin/pro-react-admin/commit/47c5316039764c64aa78ea4eeb11c4c5641ee889))
- upgrade mongoose from 7.6.13 to 7.7.0 ([d6459fe](https://github.com/wkylin/pro-react-admin/commit/d6459fe6d19e496e04b75df25c44338ea86bb491))
- upgrade mongoose from 7.6.2 to 7.6.4 ([16d2d6e](https://github.com/wkylin/pro-react-admin/commit/16d2d6e111bcf16e7a1a7df590ac215084752e6d))
- upgrade mongoose from 7.6.4 to 7.6.9 ([3c72173](https://github.com/wkylin/pro-react-admin/commit/3c72173ad1c5cd1deef9fb249248ce633f0d1421))
- upgrade mongoose from 7.6.9 to 7.6.10 ([2bb1656](https://github.com/wkylin/pro-react-admin/commit/2bb16562214b3b0ac9c678a698cfb02b9901b5f3))
- upgrade mongoose from 7.7.0 to 7.8.0 ([a7a3bd9](https://github.com/wkylin/pro-react-admin/commit/a7a3bd9e92f936a012ac27464ae632a1adfd2c53))
- upgrade multiple dependencies with Snyk ([dde8a34](https://github.com/wkylin/pro-react-admin/commit/dde8a344efc3b91ebe9c212f06c6185940ee91e5))
- upgrade qs from 6.12.2 to 6.12.3 ([493a649](https://github.com/wkylin/pro-react-admin/commit/493a6492897aa71d0051e911e9313d3f77c8a37e))
- upgrade react-parallax-tilt from 1.7.230 to 1.7.231 ([1242619](https://github.com/wkylin/pro-react-admin/commit/12426195f48fd447b09011bdb4689ca3651fe5c3))
- upgrade react-router-dom from 6.16.0 to 6.18.0 ([1a90e1a](https://github.com/wkylin/pro-react-admin/commit/1a90e1a35f7f06d16a2eeb22b8be5dc78f4dd00b))
- upgrade react-router-dom from 6.24.1 to 6.25.1 ([5d4b06d](https://github.com/wkylin/pro-react-admin/commit/5d4b06d8a0439a9248fe56cb0e57ef426008091c))
- upgrade user-agents from 1.0.1444 to 1.1.4 ([b1bcd12](https://github.com/wkylin/pro-react-admin/commit/b1bcd1258d907672929caf3f5f6ea9fc2f92e28c))
- upgrade user-agents from 1.1.258 to 1.1.259 ([32f16bb](https://github.com/wkylin/pro-react-admin/commit/32f16bb7a01c8e6a3c68c079d8509ef868e2af35))
- upgrade user-agents from 1.1.259 to 1.1.276 ([be0b201](https://github.com/wkylin/pro-react-admin/commit/be0b201f1d83a7741dca0e01ca4d043f6823d922))
- upgrade user-agents from 1.1.42 to 1.1.43 ([f14acc0](https://github.com/wkylin/pro-react-admin/commit/f14acc0e5002cdd1f4e0780088017520868cd294))
- upgrade user-agents from 1.1.43 to 1.1.51 ([230fa1a](https://github.com/wkylin/pro-react-admin/commit/230fa1ad740743372925db71a2a0db77f401643f))
- upgrade user-agents from 1.1.5 to 1.1.19 ([ad32cb5](https://github.com/wkylin/pro-react-admin/commit/ad32cb5fd1c805a40dbff4f2d1dde357ddeecd6a))

### Features

- 查询表单及表格hook ([21feadc](https://github.com/wkylin/pro-react-admin/commit/21feadc847bc22c5a9592b55f4af9ba4885f31b3))
- 超图supermapgis ([150aa2c](https://github.com/wkylin/pro-react-admin/commit/150aa2c4b9302c1f00e3de3fa5445f11da4fa8b8))
- 大屏可视化 ([5cc21c9](https://github.com/wkylin/pro-react-admin/commit/5cc21c98806c7a659de3868c7df653d00abe0e5d))
- 大屏可视化 ([8329f6b](https://github.com/wkylin/pro-react-admin/commit/8329f6b3ea6cf6988db1e6b0af97bbfe0a29dfda))
- 大屏可视化 ([5a39e3e](https://github.com/wkylin/pro-react-admin/commit/5a39e3ecb8e05e740db7820e41f71eb2ea4dd3dd))
- 大屏可视化 ([8d9d256](https://github.com/wkylin/pro-react-admin/commit/8d9d25649ce16632e25bb4107f29554081850f04))
- 高德地图 ([d9d3007](https://github.com/wkylin/pro-react-admin/commit/d9d3007b2f43712822b74d79d35e91cd2bfe7f3d))
- 异常优化 ([0c5a641](https://github.com/wkylin/pro-react-admin/commit/0c5a6418a423ec675ecd427dc23b2e1fd22300f7))
- 暂时隐藏 ([62f0450](https://github.com/wkylin/pro-react-admin/commit/62f0450b891a92950e52fa47764ab9ce144680a5))
- alternationg text ([4049127](https://github.com/wkylin/pro-react-admin/commit/40491275bbe771d94a6a8fac6a99636c75f6dd44))
- animate ripple ([ac12f02](https://github.com/wkylin/pro-react-admin/commit/ac12f02129999fb096c984461da806c91d6c0114))
- animation ([67c9b0c](https://github.com/wkylin/pro-react-admin/commit/67c9b0c708f82e7190849f5474f8ac7904fca240))
- animation background ([20a9487](https://github.com/wkylin/pro-react-admin/commit/20a94876cebdc22a4b28a8e1d1e7166a203e10a7))
- animation ripple ([2cdb7d8](https://github.com/wkylin/pro-react-admin/commit/2cdb7d81b0d3f4e874ce84e857642ac32788c89d))
- axios ([8f6f85b](https://github.com/wkylin/pro-react-admin/commit/8f6f85bf414e9f34d85df2ece471b150abece183))
- barcode ([3cddd1b](https://github.com/wkylin/pro-react-admin/commit/3cddd1b933fe8a06f05da9d475972a0ef11eda86))
- big screen ([8c28ff7](https://github.com/wkylin/pro-react-admin/commit/8c28ff7b15fa09cbd2d749b8b389da87414956fe))
- Big Screen ([6316842](https://github.com/wkylin/pro-react-admin/commit/6316842d273e858e36c69dce9daf79f3f5af06dd))
- breathe ([99df3bb](https://github.com/wkylin/pro-react-admin/commit/99df3bbca567a873f12587ae3a9651fca4e723ac))
- chatgpt ([cd336f0](https://github.com/wkylin/pro-react-admin/commit/cd336f03823b4ba7c15efb44a27f560db923862a))
- **chore husy:** husky ([337e877](https://github.com/wkylin/pro-react-admin/commit/337e8773624da891fa38f5a04d8039ce7f1e15fd))
- circle animation ([d8cb5ae](https://github.com/wkylin/pro-react-admin/commit/d8cb5ae6c334807a0f94b7480b1953c28c6a7b4d))
- common fun ([d05676e](https://github.com/wkylin/pro-react-admin/commit/d05676edf57fa633b46c5f736778c597d6c28e06))
- css animation ([2185cc3](https://github.com/wkylin/pro-react-admin/commit/2185cc33071f1edc16a9895fbe6272d88cbf5da7))
- d3 react ([4819e09](https://github.com/wkylin/pro-react-admin/commit/4819e094c25f1c6af8814cf752bc0b64f9cd20ce))
- deep scan fix ([078888c](https://github.com/wkylin/pro-react-admin/commit/078888c1e85b05ef0b8989fcfb006d296a56380b))
- deep scan fix ([4688570](https://github.com/wkylin/pro-react-admin/commit/46885700527888da5160d0e773a3e2a63d97d74c))
- delete dynamic modal ([5e53fb4](https://github.com/wkylin/pro-react-admin/commit/5e53fb49e0ece45deb8bbbb6d10fe6cff2693ba4))
- delete shifting ([3c7f58e](https://github.com/wkylin/pro-react-admin/commit/3c7f58e4c6cc67587323dcafefd7e4f39e952011))
- download file ([3a919ef](https://github.com/wkylin/pro-react-admin/commit/3a919efe18956a8c15ca28d47587d80eb1eac161))
- echart ([11d6cc3](https://github.com/wkylin/pro-react-admin/commit/11d6cc32a6b04033765b581cf91b211160743bdd))
- EChart ([7465d27](https://github.com/wkylin/pro-react-admin/commit/7465d27812bd10732d6ad43ef43ee768b4118286))
- echart option ([7ba27c9](https://github.com/wkylin/pro-react-admin/commit/7ba27c9014395da526626818d4fc53f0b6c9db89))
- echarts ([59ca277](https://github.com/wkylin/pro-react-admin/commit/59ca277738615ccdb6fed76c19f240c8b10351e4))
- fetch body reader ([e205100](https://github.com/wkylin/pro-react-admin/commit/e20510048940a250f1e501725fa1d19e44dec4a0))
- fix pre code ([6f5c5c8](https://github.com/wkylin/pro-react-admin/commit/6f5c5c8e4e82f69aca9dd0aa91f208098b3d4419))
- fix sandbox ([ec6859f](https://github.com/wkylin/pro-react-admin/commit/ec6859f46f548afe3a1f524125dbf2f6cb1c54a0))
- fn ([aa9c7be](https://github.com/wkylin/pro-react-admin/commit/aa9c7be875d37f95b7e154007959f1e88aa39206))
- geo chart ([c459f27](https://github.com/wkylin/pro-react-admin/commit/c459f279f0cfcd407a437776fedf99c6fb03d93a))
- gpt chat ([32c7132](https://github.com/wkylin/pro-react-admin/commit/32c7132c3f241b2e5553bc6b661d77874c18b0b3))
- gpt chat ([e1d2a02](https://github.com/wkylin/pro-react-admin/commit/e1d2a025282a31df879c998c5358c7f5da7257e1))
- hello css ([ee3478f](https://github.com/wkylin/pro-react-admin/commit/ee3478ff9feb98f2083bc39fc9a91619387ce58f))
- hooks hocs ([f42d209](https://github.com/wkylin/pro-react-admin/commit/f42d209e7d6e5c80bb7b1e9c62b8ba98bc609419))
- http.dev ([96cce08](https://github.com/wkylin/pro-react-admin/commit/96cce08fd0613a76587b5a43f74ca8abd87823ff))
- i18next ([4c1c4b2](https://github.com/wkylin/pro-react-admin/commit/4c1c4b24fed0d0bcdf9fc7f55a2b1f94eb2c618d))
- i18next ([e1fe1cf](https://github.com/wkylin/pro-react-admin/commit/e1fe1cfc64c5c880d94a4a5950cddf673cdef1be))
- lazy image ([4c9a525](https://github.com/wkylin/pro-react-admin/commit/4c9a5250ec53ecd195fe72b4f2e67e1c928b3cab))
- linear wrap ([090de3a](https://github.com/wkylin/pro-react-admin/commit/090de3acdd02d4b94d5cba2a5dd5a7f353c5cd6a))
- lucide icon ([4f4182f](https://github.com/wkylin/pro-react-admin/commit/4f4182f13069c92f4f1d9a8e13d64c36ea11b01a))
- mermaid ([6067c6b](https://github.com/wkylin/pro-react-admin/commit/6067c6bb5b742a1739f2d3c16a875d0af86f679a))
- mesh gradient background ([1d53a03](https://github.com/wkylin/pro-react-admin/commit/1d53a03af79b32d7dd76b9e322d631eec8c10f38))
- mix-blend-mode: screen ([66818be](https://github.com/wkylin/pro-react-admin/commit/66818be317a85bf53e22ded90f0cf8a7f7ff442a))
- pdf view ([90bbe27](https://github.com/wkylin/pro-react-admin/commit/90bbe278393e26cdacfc5a447a9062d8cd3520ed))
- pdf worker.mjs ([f9b8271](https://github.com/wkylin/pro-react-admin/commit/f9b82714cbb7dab6b33da72889bbf992059585a5))
- pdf.worker.mjs ([fc1a760](https://github.com/wkylin/pro-react-admin/commit/fc1a76044d4281886820dedff21e9719e2bdf533))
- pin input ([647a70d](https://github.com/wkylin/pro-react-admin/commit/647a70d5e9bcc9adeb35079086fc9ef932e1fe6c))
- postmessage ([4f458a7](https://github.com/wkylin/pro-react-admin/commit/4f458a730605587fdba20c5106c681acdb174bcf))
- postmessage ([089cec7](https://github.com/wkylin/pro-react-admin/commit/089cec7b3e3eedc63c8aa35a353a0decdd71c121))
- postmessage ([f38cf5a](https://github.com/wkylin/pro-react-admin/commit/f38cf5ae9f2f9b2f15a6f16e75b78ee9af74ae0a))
- print ([a34b61f](https://github.com/wkylin/pro-react-admin/commit/a34b61fabb13473ade291917ca209748980f5167))
- pro tabs ([5872365](https://github.com/wkylin/pro-react-admin/commit/587236541c4d03df27253c43328921e44e8be652))
- radial-gradient ([5cb88a6](https://github.com/wkylin/pro-react-admin/commit/5cb88a6bda0b151ef71470b2fd96d812e7aebdce))
- react gantt ([356677f](https://github.com/wkylin/pro-react-admin/commit/356677fad924a89903a1b42a5845eeb0d8e19ccb))
- react pdf ([b9371c4](https://github.com/wkylin/pro-react-admin/commit/b9371c47189c37b3da6a7e301af8d5e348d0cc9d))
- react-use-websocket ([cc9bfb1](https://github.com/wkylin/pro-react-admin/commit/cc9bfb16ebf8fabd13e858774def3901076585b1))
- response type blob export ([7e5d352](https://github.com/wkylin/pro-react-admin/commit/7e5d352b96ca0df64e3ed7e114b42b86b93026b8))
- scroll animation ([c459220](https://github.com/wkylin/pro-react-admin/commit/c459220a10ac4a495c7a97ad2e08268d509a68ea))
- search form ([5478a95](https://github.com/wkylin/pro-react-admin/commit/5478a95c462c46cd9388ae41c7b21ce80e8bc0bc))
- shifting ([c2e0e18](https://github.com/wkylin/pro-react-admin/commit/c2e0e18630e3b083d3013e68fffe99d28ef7fbc8))
- shifting card ([d8833b7](https://github.com/wkylin/pro-react-admin/commit/d8833b7020b44be25b732ea67b997aaa996d1a7f))
- shifting card ([81b9df5](https://github.com/wkylin/pro-react-admin/commit/81b9df5be57fe19547566179357a60b122edda10))
- sse other method ([af3255e](https://github.com/wkylin/pro-react-admin/commit/af3255ead7fbf289e3c672010a55a06e28351f77))
- star lazy load image ([cb08aad](https://github.com/wkylin/pro-react-admin/commit/cb08aadc001f38df0a82b5efd489ecb22d92056e))
- svg animation ([1b31e4a](https://github.com/wkylin/pro-react-admin/commit/1b31e4a3ac3e0edbda8a394801ac48d5978db9da))
- tree list ([39bba26](https://github.com/wkylin/pro-react-admin/commit/39bba26371f9f69413803a019d072506cd41e72c))
- typed cursor blink ([27823e2](https://github.com/wkylin/pro-react-admin/commit/27823e2eedc68d2e235e8fed5b8825b93927b865))
- update 18.3.1 ([3765c23](https://github.com/wkylin/pro-react-admin/commit/3765c23f7a595751d89a3f8271ec8d6280a10785))
- use scroll positon ([7e45097](https://github.com/wkylin/pro-react-admin/commit/7e45097bebf1343787e2004945c486367e7d9e6e))
- use systme theme ([27fa2cd](https://github.com/wkylin/pro-react-admin/commit/27fa2cd0bb1b341bcc5e2a318cbf7ed15507c0c5))
- view file ([2a0596b](https://github.com/wkylin/pro-react-admin/commit/2a0596b6b4383a23b620d7b1dabe891f5413f61c)), closes [#111](https://github.com/wkylin/pro-react-admin/issues/111)
- zoom-in-zoom-out ([33100d8](https://github.com/wkylin/pro-react-admin/commit/33100d8b59c3b10c1c254479ab7ae31f47265b40))

### BREAKING CHANGES

- view

# [1.2.0](https://github.com/wkylin/pro-react-admin/compare/v1.1.1...v1.2.0) (2023-11-14)

### Bug Fixes

- api/package.json & api/package-lock.json to reduce vulnerabilities ([883a745](https://github.com/wkylin/pro-react-admin/commit/883a7455b43bab35b5f017786469cbe0142d0529))
- api/package.json & api/package-lock.json to reduce vulnerabilities ([d86d797](https://github.com/wkylin/pro-react-admin/commit/d86d79763362db393c42481a44380baab83735dd))
- fix react tips ([d5f5909](https://github.com/wkylin/pro-react-admin/commit/d5f5909c57d222808f08b9e8f38a169c2de6bdc4))
- package.json & package-lock.json to reduce vulnerabilities ([c5df279](https://github.com/wkylin/pro-react-admin/commit/c5df279eda95119aefdfc2db59522355aa4a0c9e))
- upgrade @ant-design/cssinjs from 1.13.2 to 1.14.0 ([33d9f95](https://github.com/wkylin/pro-react-admin/commit/33d9f953fb1411277909b97119d99dd30c146590))
- upgrade @ant-design/cssinjs from 1.14.0 to 1.16.1 ([dde1eba](https://github.com/wkylin/pro-react-admin/commit/dde1ebab4b24d3a94d80458a4e8c4bc4eb8f60ce))
- upgrade @ant-design/cssinjs from 1.16.1 to 1.16.2 ([c87f49e](https://github.com/wkylin/pro-react-admin/commit/c87f49e9337746655075d4489e00b1dca887096e))
- upgrade @ant-design/cssinjs from 1.16.2 to 1.17.0 ([e54509f](https://github.com/wkylin/pro-react-admin/commit/e54509f86e42ad778ce04ef0f737b91960cc2fc6))
- upgrade @ant-design/cssinjs from 1.17.0 to 1.17.2 ([8544778](https://github.com/wkylin/pro-react-admin/commit/8544778ad214ec99efe9a2328b011c1dbd07abe2))
- upgrade @ant-design/cssinjs from 1.9.1 to 1.10.1 ([1370ccd](https://github.com/wkylin/pro-react-admin/commit/1370ccd97b48fafd3d1f92f4e82662da104dfe7f))
- upgrade @react-three/drei from 9.79.3 to 9.79.4 ([cea03ff](https://github.com/wkylin/pro-react-admin/commit/cea03ff32f1ddc9250f9e3258623c156d7684d69))
- upgrade @react-three/drei from 9.79.4 to 9.80.1 ([ed67548](https://github.com/wkylin/pro-react-admin/commit/ed675480e92efb1b811b5645e953608bde98e514))
- upgrade @react-three/drei from 9.80.1 to 9.80.3 ([0f0259f](https://github.com/wkylin/pro-react-admin/commit/0f0259f610d5ad1776fe238d01279c09d045940d))
- upgrade @react-three/drei from 9.80.3 to 9.80.6 ([7445a1b](https://github.com/wkylin/pro-react-admin/commit/7445a1b5989eea5ea7d5771f387772fe8f687008))
- upgrade @react-three/drei from 9.80.6 to 9.80.8 ([b6f7324](https://github.com/wkylin/pro-react-admin/commit/b6f73242e1418062294bfa098af40928e312eba7))
- upgrade @react-three/drei from 9.80.8 to 9.80.9 ([62d109d](https://github.com/wkylin/pro-react-admin/commit/62d109dd8e68d44429d3eef23a693102054527bb))
- upgrade @react-three/drei from 9.80.9 to 9.82.0 ([9143e4a](https://github.com/wkylin/pro-react-admin/commit/9143e4a2268b87e1cf32e2c39d96a688a23b20d3))
- upgrade @react-three/drei from 9.82.0 to 9.83.1 ([852e6b8](https://github.com/wkylin/pro-react-admin/commit/852e6b8e33b0488c1aea3005d873a5ceae759d2d))
- upgrade @react-three/drei from 9.83.1 to 9.83.9 ([50878ff](https://github.com/wkylin/pro-react-admin/commit/50878ff34acc9be51ee0cb3e7cb3a564f5666e72))
- upgrade @react-three/drei from 9.83.9 to 9.84.1 ([0e84643](https://github.com/wkylin/pro-react-admin/commit/0e84643f3d7c3824ca1f493ebab043ad824f867e))
- upgrade @react-three/drei from 9.84.1 to 9.85.0 ([0edda8c](https://github.com/wkylin/pro-react-admin/commit/0edda8cacfb392232c0bfcb8d900f324d23cff3e))
- upgrade @react-three/drei from 9.85.0 to 9.88.0 ([5cf829a](https://github.com/wkylin/pro-react-admin/commit/5cf829afb1b4fe0b7def261184d9c348de5a4e5e))
- upgrade @react-three/drei from 9.88.0 to 9.88.2 ([53100c5](https://github.com/wkylin/pro-react-admin/commit/53100c5d077c4afda88e471dee82c4eb033dd00f))
- upgrade @react-three/fiber from 8.13.5 to 8.13.6 ([0abe7dc](https://github.com/wkylin/pro-react-admin/commit/0abe7dc4d03c0f2a4d666d411b50c1485a741a7f))
- upgrade @react-three/fiber from 8.13.6 to 8.13.7 ([4889ba1](https://github.com/wkylin/pro-react-admin/commit/4889ba118778b59fd433341d88265367f95a3a71))
- upgrade @react-three/fiber from 8.13.7 to 8.14.2 ([be4a079](https://github.com/wkylin/pro-react-admin/commit/be4a079cf29c109e0483d1144109e977ed34206e))
- upgrade @react-three/fiber from 8.14.2 to 8.14.3 ([cfe95ae](https://github.com/wkylin/pro-react-admin/commit/cfe95ae69a3b65e5e4c2e0ce25e0773ed208c7e8))
- upgrade @react-three/fiber from 8.14.3 to 8.14.4 ([993a330](https://github.com/wkylin/pro-react-admin/commit/993a330a98c0ba40af747db09dd895903d7fcf96))
- upgrade @react-three/fiber from 8.14.4 to 8.14.5 ([6312287](https://github.com/wkylin/pro-react-admin/commit/6312287ccb63492b05f683c8ccc813440b06deb3))
- upgrade @reduxjs/toolkit from 1.9.5 to 1.9.6 ([d1f3989](https://github.com/wkylin/pro-react-admin/commit/d1f3989967a5d1f31010ea7e9dc7bf7054e09112))
- upgrade @sentry/cli from 2.19.4 to 2.20.0 ([6215e6e](https://github.com/wkylin/pro-react-admin/commit/6215e6e8781504d2ef66817aa064600b0a311927))
- upgrade @sentry/cli from 2.20.0 to 2.20.1 ([a82c846](https://github.com/wkylin/pro-react-admin/commit/a82c84647ba02b990a0f8f2a50d9df3dc5bcde48))
- upgrade @sentry/cli from 2.20.1 to 2.20.3 ([0a2104f](https://github.com/wkylin/pro-react-admin/commit/0a2104f1a36a9c4244b26d113d8f3d2870cc895e))
- upgrade @sentry/cli from 2.20.3 to 2.20.4 ([3bf7511](https://github.com/wkylin/pro-react-admin/commit/3bf75111b6f4ff9607927ad97b5d4f8a812f8afd))
- upgrade @sentry/cli from 2.20.4 to 2.20.5 ([e0168db](https://github.com/wkylin/pro-react-admin/commit/e0168db0e7d73965e289b5d9a981ca7890e35914))
- upgrade @sentry/cli from 2.20.5 to 2.20.6 ([b29d858](https://github.com/wkylin/pro-react-admin/commit/b29d858a6424f4e633d9b895698ee2d32b4c7959))
- upgrade @sentry/cli from 2.20.6 to 2.20.7 ([7f1532b](https://github.com/wkylin/pro-react-admin/commit/7f1532bee37d2ee9d405b29cb7246150b9289e41))
- upgrade @sentry/cli from 2.20.7 to 2.21.1 ([9ba29f3](https://github.com/wkylin/pro-react-admin/commit/9ba29f3f44fb90f6f4d45fa230eef5fab7077744))
- upgrade @sentry/cli from 2.21.1 to 2.21.2 ([b8291ba](https://github.com/wkylin/pro-react-admin/commit/b8291ba5a1d548ce79adbb801a1e252f171411ef))
- upgrade @sentry/react from 7.53.1 to 7.55.2 ([5884363](https://github.com/wkylin/pro-react-admin/commit/588436319069c09b4b6b1c495447b107cea17986))
- upgrade @sentry/react from 7.60.0 to 7.69.0 ([bf29501](https://github.com/wkylin/pro-react-admin/commit/bf295016bcd56f9066d7059e10f5d8e13b43302c))
- upgrade @sentry/react from 7.69.0 to 7.73.0 ([d78a7eb](https://github.com/wkylin/pro-react-admin/commit/d78a7eb37d55a8705947cd4c67c43f646edef222))
- upgrade @sentry/tracing from 7.53.1 to 7.54.0 ([d606d85](https://github.com/wkylin/pro-react-admin/commit/d606d85a4005e9bbf4a361ff95faa3a4d618f4f2))
- upgrade @sentry/tracing from 7.60.0 to 7.61.0 ([1596cb6](https://github.com/wkylin/pro-react-admin/commit/1596cb6e3c4c9cf56e46558898d6d1cf5c56bb97))
- upgrade @sentry/tracing from 7.61.0 to 7.63.0 ([5811a4b](https://github.com/wkylin/pro-react-admin/commit/5811a4b813fe343b9e0f25cfdd60c05d4688d5dc))
- upgrade @sentry/tracing from 7.63.0 to 7.64.0 ([487e28b](https://github.com/wkylin/pro-react-admin/commit/487e28bb72465bf3ebe4614c9f14037e605d4573))
- upgrade @sentry/tracing from 7.64.0 to 7.66.0 ([c83d92a](https://github.com/wkylin/pro-react-admin/commit/c83d92ab84a779ec6053f917d9e3a85c09a5a2d7))
- upgrade @sentry/tracing from 7.66.0 to 7.67.0 ([446596c](https://github.com/wkylin/pro-react-admin/commit/446596c0a51845abb92a0e808f8686a010911abb))
- upgrade @sentry/tracing from 7.67.0 to 7.68.0 ([105367d](https://github.com/wkylin/pro-react-admin/commit/105367d7ad2156e3694de84e8acc02dc7af59162))
- upgrade @sentry/tracing from 7.68.0 to 7.72.0 ([e21bfec](https://github.com/wkylin/pro-react-admin/commit/e21bfec0f4f90441edc847bc9569d6063b90ca37))
- upgrade @sentry/tracing from 7.72.0 to 7.74.0 ([0a96155](https://github.com/wkylin/pro-react-admin/commit/0a9615547271a02315ba1857e76baa6b9a8cd0f4))
- upgrade @types/three from 0.152.1 to 0.153.0 ([3d07a80](https://github.com/wkylin/pro-react-admin/commit/3d07a80bd152ec9bf1ceb6de307e54fa88492dbf))
- upgrade @types/three from 0.153.0 to 0.154.0 ([7aecb1f](https://github.com/wkylin/pro-react-admin/commit/7aecb1f28917f76b99b952fefb0146a37e332aa7))
- upgrade @types/three from 0.154.0 to 0.155.0 ([135e8ed](https://github.com/wkylin/pro-react-admin/commit/135e8edf5457cdd13fb80caf6234e4eb55c9148d))
- upgrade @types/three from 0.155.0 to 0.155.1 ([b8a6b62](https://github.com/wkylin/pro-react-admin/commit/b8a6b62a1af8b4339df84fec066d0e0b6a24e45b))
- upgrade @types/three from 0.155.1 to 0.156.0 ([cbb28f5](https://github.com/wkylin/pro-react-admin/commit/cbb28f54997aff56891fbf24a6476515c85ebb4a))
- upgrade @types/three from 0.156.0 to 0.157.0 ([82d9286](https://github.com/wkylin/pro-react-admin/commit/82d92868fab3410f7968c7284e1ff953777a9458))
- upgrade antd from 5.5.1 to 5.5.2 ([b7bae91](https://github.com/wkylin/pro-react-admin/commit/b7bae9127979304cbf184e1a69a5258b2f698212))
- upgrade antd from 5.5.2 to 5.6.0 ([318ac81](https://github.com/wkylin/pro-react-admin/commit/318ac8174da831ff96b9432fcd083377cf05f256))
- upgrade antd from 5.6.0 to 5.6.1 ([9e57686](https://github.com/wkylin/pro-react-admin/commit/9e57686a9fdcdab56a7ae226787546798204bf49))
- upgrade antd from 5.7.2 to 5.7.3 ([d0a01b2](https://github.com/wkylin/pro-react-admin/commit/d0a01b235f3029017df0e9c66d6135965c63af7b))
- upgrade antd from 5.7.3 to 5.8.1 ([3c018a4](https://github.com/wkylin/pro-react-admin/commit/3c018a42886648a131899122b126927829744e43))
- upgrade antd from 5.8.1 to 5.8.3 ([ab5267e](https://github.com/wkylin/pro-react-admin/commit/ab5267ea888cbbeb0a048138c0f812e7962bd67d))
- upgrade antd from 5.8.3 to 5.8.4 ([18c7a5c](https://github.com/wkylin/pro-react-admin/commit/18c7a5c13b3162cd4cd9f3ec6e75c15b50d1638a))
- upgrade antd from 5.8.4 to 5.8.6 ([fd5453d](https://github.com/wkylin/pro-react-admin/commit/fd5453d1b71776b00500143f1af1e1008706d375))
- upgrade antd from 5.8.6 to 5.9.1 ([cdd87be](https://github.com/wkylin/pro-react-admin/commit/cdd87be92d227ece83a62fc0c9dd76bcebe216e3))
- upgrade antd from 5.9.1 to 5.9.3 ([5e19192](https://github.com/wkylin/pro-react-admin/commit/5e1919270b8a2a62075f592fd0f01e901adb2c4a))
- upgrade antd from 5.9.3 to 5.9.4 ([ec1926f](https://github.com/wkylin/pro-react-admin/commit/ec1926f4a2f2c31d8c455a49943a02e5b7d9414d))
- upgrade axios from 1.4.0 to 1.5.0 ([617dcd6](https://github.com/wkylin/pro-react-admin/commit/617dcd6b5a3e73c355f3d45d6d455a0bd84a99ad))
- upgrade dayjs from 1.11.9 to 1.11.10 ([6e080c9](https://github.com/wkylin/pro-react-admin/commit/6e080c9ce9baf61b7d6c0291ecdf0cb44a4859ab))
- upgrade js-md5 from 0.7.3 to 0.8.0 ([b30a923](https://github.com/wkylin/pro-react-admin/commit/b30a9237eba7721246b32a7baf2eadd1d240a3e8))
- upgrade js-md5 from 0.8.0 to 0.8.3 ([ccc00b5](https://github.com/wkylin/pro-react-admin/commit/ccc00b5cb85aff70fa888f7fa8f8453a0807d59f))
- upgrade less from 4.1.3 to 4.2.0 ([72da704](https://github.com/wkylin/pro-react-admin/commit/72da704417bc36a06c95e8331c27ce7fd26ba13d))
- upgrade maath from 0.7.0 to 0.8.1 ([a53df35](https://github.com/wkylin/pro-react-admin/commit/a53df35a352da0d522f57008a3d873535d829cdd))
- upgrade maath from 0.8.1 to 0.9.0 ([c813933](https://github.com/wkylin/pro-react-admin/commit/c8139338b7af38750bbd3ee1c21b78578896324c))
- upgrade maath from 0.9.0 to 0.10.4 ([2249857](https://github.com/wkylin/pro-react-admin/commit/224985784089679274c8b9e2771e81166b8565a0))
- upgrade markmap-common from 0.15.0 to 0.15.3 ([92c5e11](https://github.com/wkylin/pro-react-admin/commit/92c5e11ed57e5a4b62fcc421da7629cbdb32ff78))
- upgrade markmap-view from 0.15.0 to 0.15.4 ([20ca434](https://github.com/wkylin/pro-react-admin/commit/20ca4348b49434a7a94399d8c8690392db454f3b))
- upgrade mermaid from 10.2.4 to 10.3.0 ([cc034b0](https://github.com/wkylin/pro-react-admin/commit/cc034b08e3199b3ea7d3858437330fc15ef1496a))
- upgrade mermaid from 10.3.0 to 10.3.1 ([75cf549](https://github.com/wkylin/pro-react-admin/commit/75cf549aacb3579010acf75b2bedff44ee09875b))
- upgrade mermaid from 10.3.1 to 10.4.0 ([e8e7bed](https://github.com/wkylin/pro-react-admin/commit/e8e7bedf2fa9fc1136260d9321d161f776934dd3))
- upgrade mermaid from 10.4.0 to 10.5.0 ([599ef83](https://github.com/wkylin/pro-react-admin/commit/599ef83831fa0a141fc3160d1aad27dbf245b548))
- upgrade mongoose from 7.0.3 to 7.0.4 ([38ccb13](https://github.com/wkylin/pro-react-admin/commit/38ccb13bbbfd87d6b8356bdd2b8869899b1d6675))
- upgrade mongoose from 7.0.4 to 7.0.5 ([06ea53a](https://github.com/wkylin/pro-react-admin/commit/06ea53adf9fb29eaca8485cfe941958fb91d19b8))
- upgrade mongoose from 7.0.5 to 7.1.0 ([a6b0b2f](https://github.com/wkylin/pro-react-admin/commit/a6b0b2f9a0460d0b8b2c928e8e3105f8af184a68))
- upgrade mongoose from 7.1.0 to 7.1.1 ([9027270](https://github.com/wkylin/pro-react-admin/commit/9027270feff8d5c71fe5dfc8318c6a5150b99a2a))
- upgrade mongoose from 7.1.1 to 7.1.2 ([47cee13](https://github.com/wkylin/pro-react-admin/commit/47cee1382ba7b81443dab0ceb116ac161009e4e1))
- upgrade mongoose from 7.1.2 to 7.2.0 ([5c615d4](https://github.com/wkylin/pro-react-admin/commit/5c615d48f69c1bbe1c2315d9b1caeeebb742254d))
- upgrade mongoose from 7.2.0 to 7.2.1 ([7a82842](https://github.com/wkylin/pro-react-admin/commit/7a8284263de69f63c3a8489c8c54cab71c3ee9e0))
- upgrade mongoose from 7.2.1 to 7.2.2 ([2e5a354](https://github.com/wkylin/pro-react-admin/commit/2e5a354ab2612155ec210a1e988ee72b674786cd))
- upgrade mongoose from 7.2.2 to 7.2.4 ([4896331](https://github.com/wkylin/pro-react-admin/commit/48963314dd28b88dffde46cf7e3802010540a0f1))
- upgrade mongoose from 7.2.4 to 7.3.0 ([4334e37](https://github.com/wkylin/pro-react-admin/commit/4334e3797fdccc3cb118cb73e908301acbe35c3d))
- upgrade mongoose from 7.3.0 to 7.3.1 ([1d4fbc8](https://github.com/wkylin/pro-react-admin/commit/1d4fbc86380d02c781ab19ed80c56d3e7a12b212))
- upgrade mongoose from 7.3.4 to 7.4.1 ([e05e96c](https://github.com/wkylin/pro-react-admin/commit/e05e96cc9f3ff99387e17bbc2730b13675e684ec))
- upgrade mongoose from 7.4.1 to 7.4.2 ([4a4bda6](https://github.com/wkylin/pro-react-admin/commit/4a4bda614b7eacb19d86c3b6ae1a3add8a6a2821))
- upgrade mongoose from 7.5.0 to 7.5.2 ([17afad0](https://github.com/wkylin/pro-react-admin/commit/17afad0b04d497fe815112cccefc703f509aa594))
- upgrade mongoose from 7.5.2 to 7.5.3 ([c1a3802](https://github.com/wkylin/pro-react-admin/commit/c1a3802f8f9b1200311961be272e23a95bd676a3))
- upgrade mongoose from 7.5.3 to 7.5.4 ([ee1a6b5](https://github.com/wkylin/pro-react-admin/commit/ee1a6b519a40d8306bfbe12fa119b026ca04c788))
- upgrade mongoose from 7.5.4 to 7.6.1 ([a11a93a](https://github.com/wkylin/pro-react-admin/commit/a11a93a141809697ca9a3612fb54c8552f24aa3a))
- upgrade mongoose from 7.6.1 to 7.6.2 ([051c928](https://github.com/wkylin/pro-react-admin/commit/051c928ba512d144d0968602515989092bc44eb4))
- upgrade prism-react-renderer from 2.0.4 to 2.0.5 ([35306d9](https://github.com/wkylin/pro-react-admin/commit/35306d9ebf20ec1fb6c5aeba8350c260c74363ce))
- upgrade prism-react-renderer from 2.0.6 to 2.1.0 ([af1ba6f](https://github.com/wkylin/pro-react-admin/commit/af1ba6f95715d145655944d4d8ff3940542d027d))
- upgrade react-error-boundary from 4.0.10 to 4.0.11 ([08931c1](https://github.com/wkylin/pro-react-admin/commit/08931c1b3436651081dbc7170f090eb53bd5ca93))
- upgrade react-error-boundary from 4.0.7 to 4.0.8 ([01aa044](https://github.com/wkylin/pro-react-admin/commit/01aa0441feb714953a6d30e94a4e697c605c6e64))
- upgrade react-error-boundary from 4.0.8 to 4.0.9 ([95fe725](https://github.com/wkylin/pro-react-admin/commit/95fe7251f2cc87b911754a4139545e5ddb57a186))
- upgrade react-error-boundary from 4.0.9 to 4.0.10 ([0bd31f5](https://github.com/wkylin/pro-react-admin/commit/0bd31f50779ec72696f0e74003884448e52032dc))
- upgrade react-icons from 4.10.1 to 4.11.0 ([aea1a64](https://github.com/wkylin/pro-react-admin/commit/aea1a64d66e4bdeae18cd6b0ff82b566dbaa3815))
- upgrade react-parallax-tilt from 1.7.164 to 1.7.166 ([a02f930](https://github.com/wkylin/pro-react-admin/commit/a02f930f6a29713674f4b98dfa7a1b32615a8715))
- upgrade react-parallax-tilt from 1.7.166 to 1.7.168 ([b5f5716](https://github.com/wkylin/pro-react-admin/commit/b5f5716c7c5391463c227429f0272f230766d513))
- upgrade react-parallax-tilt from 1.7.168 to 1.7.170 ([cf50b86](https://github.com/wkylin/pro-react-admin/commit/cf50b86ba6a126567b39809da758fb894c1632e3))
- upgrade react-player from 2.12.0 to 2.13.0 ([d9218a2](https://github.com/wkylin/pro-react-admin/commit/d9218a2678f49b12f53562729aae8f30288ba3e2))
- upgrade react-qr-code from 2.0.11 to 2.0.12 ([98cb1f5](https://github.com/wkylin/pro-react-admin/commit/98cb1f59d194780b00fcfac9a59dddfd6876cbf3))
- upgrade react-redux from 8.1.1 to 8.1.3 ([c8f2fc5](https://github.com/wkylin/pro-react-admin/commit/c8f2fc53792f982729384f797b7eaeecacb1c76c))
- upgrade react-router-dom from 6.11.2 to 6.12.0 ([343bb10](https://github.com/wkylin/pro-react-admin/commit/343bb105e06a33e5aa93f9992cc6316045b02dec))
- upgrade react-router-dom from 6.12.0 to 6.12.1 ([6dae391](https://github.com/wkylin/pro-react-admin/commit/6dae39120359531cd97fe6e64b8d77f30c60510a))
- upgrade react-router-dom from 6.14.2 to 6.15.0 ([cf1a502](https://github.com/wkylin/pro-react-admin/commit/cf1a502469eac9216aa9b883e24c1a6bcbd5a3f9))
- upgrade react-router-dom from 6.15.0 to 6.16.0 ([c5b9531](https://github.com/wkylin/pro-react-admin/commit/c5b9531a4a3cff0578c8d8cdfcab8d45b80a48b1))
- upgrade react-zoom-pan-pinch from 3.1.0 to 3.2.0 ([5b4dbc0](https://github.com/wkylin/pro-react-admin/commit/5b4dbc0f9871f5e825b6281928db85dc23cced33))
- upgrade styled-components from 6.0.5 to 6.0.7 ([b0467f0](https://github.com/wkylin/pro-react-admin/commit/b0467f001cd8fc16778330c1699bdf90d10da593))
- upgrade styled-components from 6.0.7 to 6.0.8 ([ded5045](https://github.com/wkylin/pro-react-admin/commit/ded504555e9e21aae44a7557affa07e6bfb257aa))
- upgrade three from 0.154.0 to 0.155.0 ([811b55a](https://github.com/wkylin/pro-react-admin/commit/811b55afaec16b548c3bdb4f0b71ad83b885730b))
- upgrade three from 0.155.0 to 0.156.1 ([629c5b0](https://github.com/wkylin/pro-react-admin/commit/629c5b0a47bff6555b9496cfdbf2fcfefe3b6203))
- upgrade typescript from 5.1.6 to 5.2.2 ([0aaf04f](https://github.com/wkylin/pro-react-admin/commit/0aaf04f57eb1840817b89cbb1fae442f43fec059))

### Features

- 国际化 ([f05d09c](https://github.com/wkylin/pro-react-admin/commit/f05d09cd0e18f132d611d5906127c9f99806f9db))
- 获取32位随机字符串 ([cce8705](https://github.com/wkylin/pro-react-admin/commit/cce870567e5327c9e5781b9235be8d2e2cd8d244))
- 集成Tailwind.css及React.Tilt ([f3abfe0](https://github.com/wkylin/pro-react-admin/commit/f3abfe053b3fd8b1693cb2523e8d593d5449cf51))
- 路由权限控制 ([de4144b](https://github.com/wkylin/pro-react-admin/commit/de4144b6d5ad4a2a4e228ff43fcd408abb5796de))
- 支持国际化 ([9c555d6](https://github.com/wkylin/pro-react-admin/commit/9c555d68465b543976166f813b2cc4a7a22df869))
- 主内容全屏 ([85472dc](https://github.com/wkylin/pro-react-admin/commit/85472dc1f798c53947fb78f03a701bd805ac9331))
- auth router ([e7393e7](https://github.com/wkylin/pro-react-admin/commit/e7393e78c358b07901faad1d2e36d14d5b846ad0))
- chatgpt fetch reader ([9e47574](https://github.com/wkylin/pro-react-admin/commit/9e475746512111eb6f529e0e187b4ec98d895817))
- chatgpt markmap ([bfcfb2f](https://github.com/wkylin/pro-react-admin/commit/bfcfb2fd73dd2ab5680e7f74c3e4db3963f93130))
- chatgpt markmap sse ([88cdd92](https://github.com/wkylin/pro-react-admin/commit/88cdd92cbec85c4074165d09f5248fb9d5bc9d37))
- chatpgt copy text ([b0a3883](https://github.com/wkylin/pro-react-admin/commit/b0a3883754dde1d1eedd2fc2748e6334cef36e04))
- crypto ([866fe13](https://github.com/wkylin/pro-react-admin/commit/866fe13357a69ef338c494989e3086f8bbadf52b))
- echarts ([3e50996](https://github.com/wkylin/pro-react-admin/commit/3e5099663149d1e803b9481ef0a95a80e48651bd))
- fetch reader ([b3ffd43](https://github.com/wkylin/pro-react-admin/commit/b3ffd43e71abb5b2a5f97b63aad2e50cef72d5d2))
- find ip ([2d15254](https://github.com/wkylin/pro-react-admin/commit/2d15254199ad649ac8e47fe46ed314984f94070f))
- fix vite loadable-components adaptation ([274cde1](https://github.com/wkylin/pro-react-admin/commit/274cde15afb462028fd7e7251f1e1b36baf61841))
- i18n ([e126852](https://github.com/wkylin/pro-react-admin/commit/e126852369a4b24f498dedcc1bedd8289abfc26d))
- i18next ([4fbf669](https://github.com/wkylin/pro-react-admin/commit/4fbf6694d5762eefd78bca998e82ca509fea3215))
- i18next fix webpack json ([4d3d1de](https://github.com/wkylin/pro-react-admin/commit/4d3d1deb0b6d6fb3e582b4b6701840efe2a9557f))
- ip ([fb28d0a](https://github.com/wkylin/pro-react-admin/commit/fb28d0ac1db28037c13a8fed405a53d7ed319013))
- markmap ([df1be2c](https://github.com/wkylin/pro-react-admin/commit/df1be2cb0b2cc344dc586762ee108062ab2db761))
- markmap ([09d7304](https://github.com/wkylin/pro-react-admin/commit/09d7304a2b7366fda84e0b3d7002805645056ae5))
- mermaid ([12cc66b](https://github.com/wkylin/pro-react-admin/commit/12cc66bff14737bb11cb4e65bbbe1b4e92f5b18c))
- mermaid ([c84c699](https://github.com/wkylin/pro-react-admin/commit/c84c69934de273fe3ec662567843a221a02317bb))
- music player ([92061c2](https://github.com/wkylin/pro-react-admin/commit/92061c2bf97d6040862b69683b2c979905ee44ba))
- react three fiber ([3adbfb1](https://github.com/wkylin/pro-react-admin/commit/3adbfb1a1df003bd4882d2d493739bf749892ed6))
- react three fiber ([a8b7485](https://github.com/wkylin/pro-react-admin/commit/a8b74854145c4ab6df9ace845b3c2e1a43b75adb))
- react-zoom-pan-pinch ([9a520d7](https://github.com/wkylin/pro-react-admin/commit/9a520d72428278799c9405e4a53238a6b5384b26))
- remove profiler ([bbf4ec2](https://github.com/wkylin/pro-react-admin/commit/bbf4ec2735c326ddcc8451d4eeed2afe524071dd))
- sonar lint ([c17a7f9](https://github.com/wkylin/pro-react-admin/commit/c17a7f9313895be117f80a7b14008b04f81114ba))
- sse options ([541c66b](https://github.com/wkylin/pro-react-admin/commit/541c66be75ab6fe3b26b43f57c5679defd7cf036))
- update pkg ([99b9d8a](https://github.com/wkylin/pro-react-admin/commit/99b9d8a1c98a3e809ff32a8108f55351e7e16675))
- video ([ce37d0f](https://github.com/wkylin/pro-react-admin/commit/ce37d0fed6bab3fd4e427ea7192a664da9e9e609))
- video controls ([68c8221](https://github.com/wkylin/pro-react-admin/commit/68c822141d79045104f6240a373afb4865da5143))

## [1.1.1](https://github.com/wkylin/pro-react-admin/compare/v1.0.0...v1.1.1) (2023-04-28)

### Bug Fixes

- fix vite build error ([74976ee](https://github.com/wkylin/pro-react-admin/commit/74976ee3cb51114f23e4f91ff454839a36bebe2b))
- tab right menu ([b4b9252](https://github.com/wkylin/pro-react-admin/commit/b4b9252f55aab1ed61a1cefaf15c7341a39ebaf9))
- upgrade @ant-design/cssinjs from 1.6.1 to 1.6.2 ([6a010f3](https://github.com/wkylin/pro-react-admin/commit/6a010f3f529d09df99e96014c8ef94c5a6e45f4e))
- upgrade @sentry/cli from 2.15.2 to 2.16.0 ([0e76a2d](https://github.com/wkylin/pro-react-admin/commit/0e76a2dc3e0ea63c2e119c02eade9c976782052b))
- upgrade @sentry/react from 7.43.0 to 7.44.0 ([8724926](https://github.com/wkylin/pro-react-admin/commit/8724926291f1a81ddfecacf0707ddc674809b0fc))
- upgrade @sentry/tracing from 7.43.0 to 7.45.0 ([1bbdbf2](https://github.com/wkylin/pro-react-admin/commit/1bbdbf26565df1ac23eb281952b88c441c7872a3))
- upgrade antd from 5.3.1 to 5.3.2 ([0a48e2a](https://github.com/wkylin/pro-react-admin/commit/0a48e2ac325ea4d50fe776f0fc492769deecde04))

### Features

- @loadable/component ([104bf2f](https://github.com/wkylin/pro-react-admin/commit/104bf2f50ad4924924550f834e718f512b9f77e4))
- / redirect basis ([b5ec860](https://github.com/wkylin/pro-react-admin/commit/b5ec86008a66e149ed6f47eb93b6abc8822de621))
- 基于Antd 5.0结合紧凑算法实现亮白与暗黑主题切换 ([61e720e](https://github.com/wkylin/pro-react-admin/commit/61e720e058b3537f8530e210982953872b324f69))
- 升级Antd 5.0 ([139359b](https://github.com/wkylin/pro-react-admin/commit/139359b4b84d0ec4ae6d6e355dd64a960220b32b))
- 文案聚光灯效果 ([fd17464](https://github.com/wkylin/pro-react-admin/commit/fd17464919123d00a71b0c9fb9995dbea64b323b))
- 文案聚光灯效果 ([b6663c0](https://github.com/wkylin/pro-react-admin/commit/b6663c079f2490a16ec40bc4aeeb8d7b26dc34cd))
- 文案聚光灯效果 ([fadef51](https://github.com/wkylin/pro-react-admin/commit/fadef5159398049a080ffd1cc0d8c2acc2170288))
- 文案聚光灯效果 ([5f79a67](https://github.com/wkylin/pro-react-admin/commit/5f79a6780e017916fcfa19e70fa8d38a0ff72f62))
- 文案聚光灯效果 ([1281a66](https://github.com/wkylin/pro-react-admin/commit/1281a6680c9599b0b1dba069cff83d43bd33fd75))
- 文案聚光灯效果 ([9974e7a](https://github.com/wkylin/pro-react-admin/commit/9974e7a417cb24637fce4827d4ed3fdc9856d153))
- ad fn ([2b011f5](https://github.com/wkylin/pro-react-admin/commit/2b011f503ac58e2bb38d9b350f094ee03213973f))
- add bookstory ([f78a77a](https://github.com/wkylin/pro-react-admin/commit/f78a77a9d746ca60478d428e69e8b18d52332807))
- add object-hash ([590309d](https://github.com/wkylin/pro-react-admin/commit/590309dc72b0b21324f9538b7def52ff77fc2a90))
- add tabs ([549d5a3](https://github.com/wkylin/pro-react-admin/commit/549d5a34a5155a582d58fdaf9a6d0ed5faf455fa))
- aid fn ([8135062](https://github.com/wkylin/pro-react-admin/commit/8135062575a8781eae36325d9a579910ab16d5e4))
- aid fn ([42aea19](https://github.com/wkylin/pro-react-admin/commit/42aea19b51562afa68298107549fa6d8443d9b06))
- aidFn ([2fcb38d](https://github.com/wkylin/pro-react-admin/commit/2fcb38df811b455cec645d32565b27ce7549066b))
- ant-back-top ([c1a266b](https://github.com/wkylin/pro-react-admin/commit/c1a266b59c7a382c5b4da924b28e4875c96bb6e0))
- antd auto complete off ([2ba5472](https://github.com/wkylin/pro-react-admin/commit/2ba547253ae9c9e114f031c5c12e97815ae97ef6))
- antd dark theme ([509578f](https://github.com/wkylin/pro-react-admin/commit/509578f11c7fa8b90f44dd3e9484cbcf97279bd3))
- antd tabs ([9487b28](https://github.com/wkylin/pro-react-admin/commit/9487b28f51b24006b1aa8feef6127d5d1bde1f0c))
- antd theme ([240a4c2](https://github.com/wkylin/pro-react-admin/commit/240a4c29c5fdeb81aa0f3ff77d97dc528881dbde))
- antd theme ([aa8a966](https://github.com/wkylin/pro-react-admin/commit/aa8a9668157bc9ffc4f60e4afc8d8a55b8fe69a6))
- antd theme ([be1545b](https://github.com/wkylin/pro-react-admin/commit/be1545bee920c4100cc68862f72ec8a190b55d1b))
- antd theme ([378abd5](https://github.com/wkylin/pro-react-admin/commit/378abd5dedd3c125515fbdbfb6f8c0b9bc7a53b3))
- antd themefix generator color ([ed5c726](https://github.com/wkylin/pro-react-admin/commit/ed5c726638a4267a05c8b94e66f6169582090fec))
- antv charts ([a8a8e2a](https://github.com/wkylin/pro-react-admin/commit/a8a8e2a87e943712ff542cc8505636a811edb80e))
- api state handler ([b9a984c](https://github.com/wkylin/pro-react-admin/commit/b9a984c79fa0444382b471b8a220afe915af2144))
- async fetch ([0026f2e](https://github.com/wkylin/pro-react-admin/commit/0026f2edf3a1c410539427c926a981d757021aef))
- async fetch ([4d30b86](https://github.com/wkylin/pro-react-admin/commit/4d30b86f5bfc2e88a87de286156eafcf4fcf5d20))
- axios && cancellation ([ba4d687](https://github.com/wkylin/pro-react-admin/commit/ba4d687d6e6432ab98de61fc6c6852f974f476a7))
- axios hooks ([6ed3fab](https://github.com/wkylin/pro-react-admin/commit/6ed3fabd05a2d3d6d9292b581ad7d5e7e83781f4))
- axios-retry ([a0a766a](https://github.com/wkylin/pro-react-admin/commit/a0a766a56b53fffb7b281f532821108e54e95b8e))
- babel-plugin-await-add-trycatch ([bbbe59c](https://github.com/wkylin/pro-react-admin/commit/bbbe59c6aedbbe216148b92fc765655ae34c4071))
- back to top ([27b8ea9](https://github.com/wkylin/pro-react-admin/commit/27b8ea90bc8f71811f9f475f81805c12af19f99a))
- back top icon ([9c3af42](https://github.com/wkylin/pro-react-admin/commit/9c3af429fce1f912ad17b51276df20c1757c76ac))
- bit-Build composable software ([34ef08f](https://github.com/wkylin/pro-react-admin/commit/34ef08f6f7b8e3f933bd543873fbd6d667b9620d))
- bread crumb ([6071c4f](https://github.com/wkylin/pro-react-admin/commit/6071c4f5cdf4434d5635a4a741acbd70cadee554))
- bread crumb list ([87dde8c](https://github.com/wkylin/pro-react-admin/commit/87dde8c7434ca08cca9f272ec31fa61c76716f98))
- build antd theme dark ([f298db6](https://github.com/wkylin/pro-react-admin/commit/f298db604cd3b3ab15b2acb883fe022ea8185657))
- build version ([000f807](https://github.com/wkylin/pro-react-admin/commit/000f80712e8f45ff601618c84cee368fbb8b96a3))
- cascader test ([65c84b1](https://github.com/wkylin/pro-react-admin/commit/65c84b124aa15567ad88a7bbb732a8caca5cce29))
- check version ([5232927](https://github.com/wkylin/pro-react-admin/commit/52329275424eb9804025cbc8462f4e8d0ea594f7))
- chrome debugger ([d0830ae](https://github.com/wkylin/pro-react-admin/commit/d0830ae3977c744b7d92ff60b25427b827048025))
- ci ([abf85e3](https://github.com/wkylin/pro-react-admin/commit/abf85e3b24da884f520014766eadc21d20eaeb47))
- common Fn ([2a4858c](https://github.com/wkylin/pro-react-admin/commit/2a4858c8967fcb429420f16f5001675412dc671d))
- compilation stats ignore ([bed005c](https://github.com/wkylin/pro-react-admin/commit/bed005c7b339dd49edc357e9273985ebedd296f1))
- css spinner ([49e814b](https://github.com/wkylin/pro-react-admin/commit/49e814bd146f4bb6bfcdd26ceb6a36e9a5ffc6f6))
- dark ([a4ac54d](https://github.com/wkylin/pro-react-admin/commit/a4ac54deb6aba7f525716f2fc61017b3ed8e438a))
- deep scan fix bug ([69562e8](https://github.com/wkylin/pro-react-admin/commit/69562e8131402f4cfd5d5cf8d9b0b0bbbc40992b))
- deepsource fix ([2cdd613](https://github.com/wkylin/pro-react-admin/commit/2cdd6139cb3a06560efb1af03d1fe0aed47761b0))
- deepsource fix' ([6a62a74](https://github.com/wkylin/pro-react-admin/commit/6a62a7497d8438d43834c3c7c12880e30501e043))
- delete ([62b8645](https://github.com/wkylin/pro-react-admin/commit/62b8645f1439c4bb3286faa0eb9c85d5e8761189))
- delete dis ([27e8c89](https://github.com/wkylin/pro-react-admin/commit/27e8c8977e1b960f38522b39acdc2be0ca4e83f8))
- delete fetch intercept ([4c716a6](https://github.com/wkylin/pro-react-admin/commit/4c716a6c2b45f49ad5a00ce48f8ecf2e840497bc))
- delete md5 ([4957b09](https://github.com/wkylin/pro-react-admin/commit/4957b09d9de2edea38d67cb8a222515c2198c849))
- delete some code ([4045dab](https://github.com/wkylin/pro-react-admin/commit/4045dabac5e32dfd10e8da2fc854f892afae3a06))
- delete story book ([46ec30f](https://github.com/wkylin/pro-react-admin/commit/46ec30f9d4d638f9de760cd105bffc859b7e72b3))
- delete tab ([bc3900c](https://github.com/wkylin/pro-react-admin/commit/bc3900c464a41114572be21f380f79dede5bf0de))
- deletesome file ([72da3a2](https://github.com/wkylin/pro-react-admin/commit/72da3a2398f9db1c231ca858e5e235fc10382c07))
- deploy gh-pages ([51310b6](https://github.com/wkylin/pro-react-admin/commit/51310b6feed306c4e65d54d8b07b6b99d6434a2b))
- dorpdown menu ([a3fc43c](https://github.com/wkylin/pro-react-admin/commit/a3fc43c5110c6047c2d2f0481d13be2df3fb69ad))
- error boundary ([795811c](https://github.com/wkylin/pro-react-admin/commit/795811cd201b05ee0cc38a1eb92fabaa9ff1b3d5))
- error boundary ([82d62e8](https://github.com/wkylin/pro-react-admin/commit/82d62e86511446010eeb9c06d6be8352276f378d))
- error no reload ([cf923cf](https://github.com/wkylin/pro-react-admin/commit/cf923cfb13c388cf785bd126014b1f43d578dcfa))
- faker data ([390ebb9](https://github.com/wkylin/pro-react-admin/commit/390ebb968160ccf98db4194bdab2389a54b97913))
- faker data hot loader ([6faa599](https://github.com/wkylin/pro-react-admin/commit/6faa59923f7a0d3b10c2f65713fef3a716209a07))
- faker delete online ([7a5b8ff](https://github.com/wkylin/pro-react-admin/commit/7a5b8ffc76187c8dc1026ebc69b492071c88bb71))
- faker typicode ([d8c687d](https://github.com/wkylin/pro-react-admin/commit/d8c687d6b200bfbbf1b721cb4b5f1ffc300af5bc))
- featch interceptor ([b1c0c3e](https://github.com/wkylin/pro-react-admin/commit/b1c0c3e4df85dc9738625c134da4ac033fda7a3b))
- fetch ([5aa7904](https://github.com/wkylin/pro-react-admin/commit/5aa790408166520ed49238997ed7a8ebf2ef00c1))
- fetch ([20e68f7](https://github.com/wkylin/pro-react-admin/commit/20e68f7c688fce0fc1d691897f12e0217ae83a9a))
- fetch api ([ab98d37](https://github.com/wkylin/pro-react-admin/commit/ab98d379ee2b401ec3f504de9aa28b545d9107a2))
- fetch api ([ec6938a](https://github.com/wkylin/pro-react-admin/commit/ec6938aef43daedcb8ec121697ad2c069c95f953))
- fetch api server ([304f554](https://github.com/wkylin/pro-react-admin/commit/304f554b869e5f1be232af4b9c25e40ae5b74059))
- fetch dowload name ([56631a0](https://github.com/wkylin/pro-react-admin/commit/56631a0a6c90168e8b89913ddc0d12d97e0b70c6))
- fetch polyfill ([a4838ce](https://github.com/wkylin/pro-react-admin/commit/a4838ce1d509850d76d5f784ebdb72cb7b30472a))
- fetch put delete patch ([85098df](https://github.com/wkylin/pro-react-admin/commit/85098df8a57429242959d48a7b7c1c6acc1fb6ca))
- fetch time ([9b7811a](https://github.com/wkylin/pro-react-admin/commit/9b7811a146a360c9ccd7bc1091bf4e706c872b48))
- file upload ([214f409](https://github.com/wkylin/pro-react-admin/commit/214f4096e0f2b25eb564d68be2f333eaa6b103ba))
- file upload axios ([c2b1910](https://github.com/wkylin/pro-react-admin/commit/c2b1910155ba78026880042a7490de4e8eff7077))
- fix anyk ([1e6d313](https://github.com/wkylin/pro-react-admin/commit/1e6d3131df669e9e64ed3f2d82abe61d36116a91))
- fix zIndex ([6960441](https://github.com/wkylin/pro-react-admin/commit/6960441e3cabd3602ed36dbbec980c0b283eed55))
- for typescript ([324cfa8](https://github.com/wkylin/pro-react-admin/commit/324cfa858045019584d5b3c04591ac56754c0cab))
- force package-manager ([3dbcbd9](https://github.com/wkylin/pro-react-admin/commit/3dbcbd9f972bb83c0918f89471425ba22d99af73))
- full screen ([1b60d80](https://github.com/wkylin/pro-react-admin/commit/1b60d80c9f797983a06b3ae535b976dd8ff26c7e))
- github home ([1d6e1ab](https://github.com/wkylin/pro-react-admin/commit/1d6e1ab14d9d2508ac6f2e64f06f316bdeb692c9))
- github pages headers permission-policy ([9731d6a](https://github.com/wkylin/pro-react-admin/commit/9731d6adf8637a8e11f2f705f8e867f6e7fa5e3e))
- github pages permission policy ([8bad728](https://github.com/wkylin/pro-react-admin/commit/8bad72829365456ca0840f3f1092c4b1232e8d3a))
- good code deepscan ([a75c0a3](https://github.com/wkylin/pro-react-admin/commit/a75c0a3aad170481169f68723a3c18ce4914600b))
- husky ([cb5c342](https://github.com/wkylin/pro-react-admin/commit/cb5c342e716f137ea6acdd52948afae194e661da))
- koa faker data ([72b8810](https://github.com/wkylin/pro-react-admin/commit/72b8810e7ca46e6b85c72d19fc1866a01a200c5a))
- koa server port ([73747fd](https://github.com/wkylin/pro-react-admin/commit/73747fd69af36f96fa48a39ca69bb7dc7c57ce76))
- loading ([e744b4c](https://github.com/wkylin/pro-react-admin/commit/e744b4cd7a5ddc2506b864aa0c76e02bd5666d00))
- loading ([5cf38d9](https://github.com/wkylin/pro-react-admin/commit/5cf38d937179a05810dd38468be63d0da0b47bb9))
- matchRoutes ([77060b0](https://github.com/wkylin/pro-react-admin/commit/77060b06925c6beb7551dbd6cec2be132d726416))
- menu add tabs ([d7060ce](https://github.com/wkylin/pro-react-admin/commit/d7060ceb80da8697682087978ca5bc4a149760f1))
- menu items antd 4.20.1 ([9fb00e3](https://github.com/wkylin/pro-react-admin/commit/9fb00e3bf9ff37c917a041c87fbe4923473e9c63))
- menu select ([2799f86](https://github.com/wkylin/pro-react-admin/commit/2799f86eecf2c5fd6b58fa224e98767bbc1b8084))
- menu tabs ([726ebc4](https://github.com/wkylin/pro-react-admin/commit/726ebc40de98045b4ea9beab2cc9952f1392a427))
- menu tabs ganged ([7b9fabe](https://github.com/wkylin/pro-react-admin/commit/7b9fabe702d96c8173a2e093dbc12234f3b2e48f))
- mockjs ([d27f25a](https://github.com/wkylin/pro-react-admin/commit/d27f25a68f178956f028467d139c8e2ad3cb7c37))
- more router ([cfb7c49](https://github.com/wkylin/pro-react-admin/commit/cfb7c4927a014eb9a7539138669bc8e8209cec25))
- more routes ([47104cb](https://github.com/wkylin/pro-react-admin/commit/47104cb1f6e04672a5f292e49b38f2868e984043))
- multiple file ([f75f42d](https://github.com/wkylin/pro-react-admin/commit/f75f42d70cf3175499ac8ee8412bcba555ddcaac))
- navigate replace ([4e3e26c](https://github.com/wkylin/pro-react-admin/commit/4e3e26c66c4b3888d4bf95714967a511aa7e87dd))
- nest route ([a3712d0](https://github.com/wkylin/pro-react-admin/commit/a3712d0d0a8ddf48e17b224c362e9475b44a1226))
- nest router ([67ea2d7](https://github.com/wkylin/pro-react-admin/commit/67ea2d7dec66afbde4084d5ecd6d1b077ab502d7))
- no sentry ([7b2e78b](https://github.com/wkylin/pro-react-admin/commit/7b2e78b353c42c7cecd62242d015de240b9c6c13))
- node webpack.dev.server pm2 ([01c0105](https://github.com/wkylin/pro-react-admin/commit/01c01059a7484d368683b86e7804e7f944c79497))
- npm i constate ([c9f57a0](https://github.com/wkylin/pro-react-admin/commit/c9f57a02d785eae601222b045e40e2751bd125bf))
- npm registry ([ea4255f](https://github.com/wkylin/pro-react-admin/commit/ea4255ff386afa068ef45de6f7123e0a61882955))
- npm registry ([402cbfc](https://github.com/wkylin/pro-react-admin/commit/402cbfc0402d635fa6acbda18d96a14691a30ac3))
- on upload progress ([242428b](https://github.com/wkylin/pro-react-admin/commit/242428bb1b7269b25f9315de2353b3e960c970b5))
- pre gh-pages ([a303647](https://github.com/wkylin/pro-react-admin/commit/a3036476ffc598827328738bc2500bdc0c04a48f))
- prism render ([00ced7e](https://github.com/wkylin/pro-react-admin/commit/00ced7ed50dc98d9dcce953328f30e5a771de0bf))
- pro breadcrumb ([984c200](https://github.com/wkylin/pro-react-admin/commit/984c200a8b2fba141fedf7872a9f9c0718e8f336))
- pro tab provider ([b41d27d](https://github.com/wkylin/pro-react-admin/commit/b41d27d207973ac4d9c3e6a9eb1243d90142dac2))
- pro tabs ([e4c79e7](https://github.com/wkylin/pro-react-admin/commit/e4c79e7f2ae1e32f5cd945b244ee48bbf7707153))
- pro tabs remove tab ([eb3f54a](https://github.com/wkylin/pro-react-admin/commit/eb3f54a7e5dffcb9f2a5e96ed558687d2dfc9e7b))
- pro tabs z-index:2 ([19a3b69](https://github.com/wkylin/pro-react-admin/commit/19a3b69ba419bd1fb7f3989b52b733da9b16eecf))
- process vite webpack ([7a1445f](https://github.com/wkylin/pro-react-admin/commit/7a1445f327c5953dd8338fab97e6025dc8e9200e))
- props ([3095eb6](https://github.com/wkylin/pro-react-admin/commit/3095eb62429d2d447cc21bf81050c5cf597723c7))
- proReactAdmin ([097cd04](https://github.com/wkylin/pro-react-admin/commit/097cd04dad3198fa70afc99c4e77be1b66ae2801))
- protected route ([531270b](https://github.com/wkylin/pro-react-admin/commit/531270b20e26e47bc01f4f07434d1578cd7a5bbc))
- qr code ([e1a8f89](https://github.com/wkylin/pro-react-admin/commit/e1a8f89b8bc547a67b29bea57382646bb77dfb13))
- qr code urls ([3e1f195](https://github.com/wkylin/pro-react-admin/commit/3e1f195ffd95ffc005ea50262c1ab255ae19d73f))
- react hooks ([8bdd077](https://github.com/wkylin/pro-react-admin/commit/8bdd077c71781c482d1b3dc2a673def6a4cf2cdd))
- react player ([9c23c26](https://github.com/wkylin/pro-react-admin/commit/9c23c26372a8aaeae711e775c5de957938ada243))
- react player ([441ea4b](https://github.com/wkylin/pro-react-admin/commit/441ea4b799ab7efaa38caa7a0caff860b523fa5d))
- react router v6.0.2 ([cc98d6d](https://github.com/wkylin/pro-react-admin/commit/cc98d6d87f5065460c3f72ec0aff748fc32bb817))
- react sping parallax ([f942355](https://github.com/wkylin/pro-react-admin/commit/f942355d811683ec5becf59ffa67e1a94ab809b0))
- react spring ([673caec](https://github.com/wkylin/pro-react-admin/commit/673caec8559dda1f5f3cccaa38d26e561d2f10e4))
- react v18 ([737be36](https://github.com/wkylin/pro-react-admin/commit/737be36ba99f2fcfa4dac5c119b39506124ebb6a))
- react v18 create root ([125ed21](https://github.com/wkylin/pro-react-admin/commit/125ed21ce918f67f5bcd3fa9510643dca4aaa362))
- react v18 push tags ([188e3d0](https://github.com/wkylin/pro-react-admin/commit/188e3d06bceb9490080c23a973f3c193f701e811))
- react-profiler ([b647010](https://github.com/wkylin/pro-react-admin/commit/b6470108254c33cb28b9cdc4f730e99a54d13c8c))
- reat loading ([ef8417d](https://github.com/wkylin/pro-react-admin/commit/ef8417def566fcf0cbeb76f83a3b677757fc928b))
- redux store fetch api ([ba177da](https://github.com/wkylin/pro-react-admin/commit/ba177da217719eaf9d3a060627aebc7fa469175b))
- refresh loadable loading ([64450cf](https://github.com/wkylin/pro-react-admin/commit/64450cf3a2b1ea5d0a21a733ebf98ba1b8a69c64))
- remove debugger ([1c53631](https://github.com/wkylin/pro-react-admin/commit/1c53631622f150e08466dd6cfc06b5a4a4e739ce))
- remove something ([88a6341](https://github.com/wkylin/pro-react-admin/commit/88a6341521e6bebe41f4f35d5e74223045046b73))
- request superagent ([ed6af37](https://github.com/wkylin/pro-react-admin/commit/ed6af37b0f184a1ca59f867bf6f56e748542e422))
- router ([2661438](https://github.com/wkylin/pro-react-admin/commit/266143899ea1a0fdaf8a4ef1e756b5aa0fe90d27))
- scrollbar ([a4d01d0](https://github.com/wkylin/pro-react-admin/commit/a4d01d071ba94bad31baf5ee0c8e4bfecf55efee))
- semi ([c2c2c7b](https://github.com/wkylin/pro-react-admin/commit/c2c2c7b7d2d8c287169987e8741c81e57034a387))
- sentry ([cefd920](https://github.com/wkylin/pro-react-admin/commit/cefd92087264ca0d2a8a494f00a8fd88825be558))
- server.js ([c07c48d](https://github.com/wkylin/pro-react-admin/commit/c07c48d82cb7dea9cdf4820c6d32fe88c669de92))
- skyline ([2bc0ca5](https://github.com/wkylin/pro-react-admin/commit/2bc0ca52b87febc2654712199b0c416f903e576e))
- skyline for wkylin.w ([93b906d](https://github.com/wkylin/pro-react-admin/commit/93b906d1b49351104eb45d82a4aa246b5142430c))
- sonarqube ([e8ce201](https://github.com/wkylin/pro-react-admin/commit/e8ce2016f52b183607500581aacaa22171b0160a))
- sonarqube bug ([1e416c2](https://github.com/wkylin/pro-react-admin/commit/1e416c2c57f720bdfa3785961913a58c5e707adc))
- spot light ([1dbb2a9](https://github.com/wkylin/pro-react-admin/commit/1dbb2a9da58fa651e347970a6eb79e6c4b227e3f))
- spot light ([190aadd](https://github.com/wkylin/pro-react-admin/commit/190aadd8a8ff0c1f2ec25bf686363393152429ea))
- standard code ([385fc68](https://github.com/wkylin/pro-react-admin/commit/385fc68888f250aa08cb30b89013ecc8aef6af74))
- sticky nanoid ([73d7b8b](https://github.com/wkylin/pro-react-admin/commit/73d7b8b13abdb2f5a3e995688e37606c833febab))
- style flex ([7aabef3](https://github.com/wkylin/pro-react-admin/commit/7aabef35eab1df8f89df1e53125a51b0b9d6296d))
- svg declaration ([605f855](https://github.com/wkylin/pro-react-admin/commit/605f855fc41c745130ddbdb94268ca94f44b34a8))
- tab bar gutter ([764c27b](https://github.com/wkylin/pro-react-admin/commit/764c27bba9d42d9c65bcc9578b51fb1f77d43704))
- tab context menu ([6eec012](https://github.com/wkylin/pro-react-admin/commit/6eec0122f43f2fa2531f9dbce13e859bb423e866))
- tab right menu ([b5c5903](https://github.com/wkylin/pro-react-admin/commit/b5c5903f17874de578abc13fb72b8d44ca033cc8))
- tabs ([69d305d](https://github.com/wkylin/pro-react-admin/commit/69d305d8398c36807759fe1e7898939676cfed77))
- tabs ([4feb39b](https://github.com/wkylin/pro-react-admin/commit/4feb39bd0ed14075c716a2a63424ee36637a00eb))
- tabs ([09e9a71](https://github.com/wkylin/pro-react-admin/commit/09e9a718361c9f008e63b95e84bec6a963440a72))
- tabs ([93f37b0](https://github.com/wkylin/pro-react-admin/commit/93f37b03b53e1f7f960a614e271999af49c87d5a))
- tabs context menu ([391f509](https://github.com/wkylin/pro-react-admin/commit/391f5099401c6285db94bcd54bc50bc152eefd44))
- tabs react-sticky ([69938df](https://github.com/wkylin/pro-react-admin/commit/69938df90ef44db0e49381bac1d462f6cbcdecad))
- test ([f17a459](https://github.com/wkylin/pro-react-admin/commit/f17a459a961a64aa8bd9090d00b8a6ed50b73aed))
- text nowrap ([8d96f3e](https://github.com/wkylin/pro-react-admin/commit/8d96f3e413d732e7ff632ed82e9035f6b4bfe940))
- them provider ([5eccf4a](https://github.com/wkylin/pro-react-admin/commit/5eccf4a5209a9d295aec140f535f0c163c9156ad))
- them provider ([e1ab753](https://github.com/wkylin/pro-react-admin/commit/e1ab753f39839ca4d26bcd031c309031b21ac2ea))
- theme ([67c673e](https://github.com/wkylin/pro-react-admin/commit/67c673e0c63840c7416e2f0adb1c3f891280bea6))
- theme ([5644cfa](https://github.com/wkylin/pro-react-admin/commit/5644cfad3bcd7c10d9f80ee9b4baa40904796a23))
- theme dark ([fed579e](https://github.com/wkylin/pro-react-admin/commit/fed579eb482a5d6225dab5d49b4ccc668d94672c))
- theme dark ([8c2c5bb](https://github.com/wkylin/pro-react-admin/commit/8c2c5bb1fff74e8c115aa881104b454e9fcd5faf))
- theme dark light theme ([614ff87](https://github.com/wkylin/pro-react-admin/commit/614ff872e40f5c17b1b7493d85dd92d56c7736ca))
- theme light ([9830f98](https://github.com/wkylin/pro-react-admin/commit/9830f983760207d133a55b3d61baba80d6a075ca))
- theme make color ([e58fff2](https://github.com/wkylin/pro-react-admin/commit/e58fff2182f05e58ce6b316f0e06ae43450c2d38))
- theme path ([9abb836](https://github.com/wkylin/pro-react-admin/commit/9abb836961986d5a51a25ff8e5ad968ece2d29e8))
- to fixed ([34349e7](https://github.com/wkylin/pro-react-admin/commit/34349e732e149e0f1b5a854ff0171ccaa3f1e9e2))
- token ([21c61b6](https://github.com/wkylin/pro-react-admin/commit/21c61b672ddc1350716b437a29fafc59deaac649))
- tools fun ([cfe7910](https://github.com/wkylin/pro-react-admin/commit/cfe791069cb3c6279d97e561dd4f00e06f0c9677))
- ts ([a49fabc](https://github.com/wkylin/pro-react-admin/commit/a49fabcb6896621579b5221d7100cb2fa1093c83))
- ts exclude ([09e2014](https://github.com/wkylin/pro-react-admin/commit/09e2014fa458d062e1b50a74c7609b3fd9957a2c))
- tsconfig ([67bd3d7](https://github.com/wkylin/pro-react-admin/commit/67bd3d7d0b15d7015036741432014a0c96fa9aef))
- tscongig es2021 ([513ec0c](https://github.com/wkylin/pro-react-admin/commit/513ec0ceaa912cd0e37fd7f44be9d56e8ed2cc06))
- typed text ([5dc6c59](https://github.com/wkylin/pro-react-admin/commit/5dc6c59a7348701a62d869eb157bafec48bf1a41))
- typescript ([3b14834](https://github.com/wkylin/pro-react-admin/commit/3b14834e5b75aa10b59cd3703a80590429dffbc1))
- update antd 5.0 ([ce85aeb](https://github.com/wkylin/pro-react-admin/commit/ce85aeb5b9d9c33e7b598755f80868e9df6e6cab))
- update antd to 5.0 ([661ee9f](https://github.com/wkylin/pro-react-admin/commit/661ee9fbfcb6bfce5fb1883ce8b0658177fab6eb))
- update redux toolkit ([06b86d6](https://github.com/wkylin/pro-react-admin/commit/06b86d6d5b4d92ea5d49277e89bcd3fb013157bc))
- update v2.0.0 react router v6.0.2 ([dcc4ded](https://github.com/wkylin/pro-react-admin/commit/dcc4dedc74a098cf71250ef9c4c5bb9bd64dabdd))
- use callback ([d4247ab](https://github.com/wkylin/pro-react-admin/commit/d4247abf45bc1cd50eba38c7e8c197825a1375a1))
- use debounce ([830885e](https://github.com/wkylin/pro-react-admin/commit/830885e3d6810007395942270781a714f75bf40f))
- use deep compare effect ([a770dea](https://github.com/wkylin/pro-react-admin/commit/a770dea26e6b681da3ac2921c305436090153e94))
- use fetch reducer and run promise ([7f84ac7](https://github.com/wkylin/pro-react-admin/commit/7f84ac78c2eda05857bc009e9ad9af4d749b12c6))
- use force update ([152f2b1](https://github.com/wkylin/pro-react-admin/commit/152f2b1efc2819091cfae121efb850bdee2a27b3))
- use http ([1b5cc33](https://github.com/wkylin/pro-react-admin/commit/1b5cc33e013f67952aae219e836259bad935b3aa))
- use local storage ([e40b51f](https://github.com/wkylin/pro-react-admin/commit/e40b51fbdbd92023a076dbc18c962175d015582f))
- use navigation type ([e565534](https://github.com/wkylin/pro-react-admin/commit/e5655341d3a5b0a80d4ac1895527d60790835e42))
- use persisted state ([0f42793](https://github.com/wkylin/pro-react-admin/commit/0f427937095a5fbff362e74a29940c7a7c4e008b))
- use polling effect ([4196d14](https://github.com/wkylin/pro-react-admin/commit/4196d14c902179dbc86d728577bd10219bc74830))
- use upload image ([dd56914](https://github.com/wkylin/pro-react-admin/commit/dd569145aafd3c33fcf6e5971b12d718044a5942))
- useInterval ([4ef528e](https://github.com/wkylin/pro-react-admin/commit/4ef528e7c51748aa25b10990294e227fb3d4c18e))
- useParams ([3ac4f9c](https://github.com/wkylin/pro-react-admin/commit/3ac4f9c2828f93eeeacdbea01701dbddc955069b))
- vite global css module ([49d53c6](https://github.com/wkylin/pro-react-admin/commit/49d53c6759e8ce5d4f700f7541d8760ac26e06db))
- vite global immer no support ([56fdcfc](https://github.com/wkylin/pro-react-admin/commit/56fdcfc379df2e3e2e63bcc14bd356897f542ff0))
- vite remove debugger ([66174d7](https://github.com/wkylin/pro-react-admin/commit/66174d7b48792efe69ba43a8e41c1314bbbe0448))
- vite support ([9687058](https://github.com/wkylin/pro-react-admin/commit/9687058bfdceaee5bd8e31993d985dcbafb7f710))
- vite webpack env ([fb5779e](https://github.com/wkylin/pro-react-admin/commit/fb5779ed08df068d6074dc12d0fa808bd1a4854d))
- water mark ([2271556](https://github.com/wkylin/pro-react-admin/commit/22715565ad11c2f3a759c7567b1f50c3f361522a))
- watermark ([cc7a3db](https://github.com/wkylin/pro-react-admin/commit/cc7a3db863fa50e936f5e9d9e4f4503f1c3f9834))
- webpack ([1fb6a5a](https://github.com/wkylin/pro-react-admin/commit/1fb6a5a9da9d74b6d43b9d475b9fcd4b7077af60))
- webpack ([55ee638](https://github.com/wkylin/pro-react-admin/commit/55ee638011830e63c3658c7d0a56e34febd10233))
- webpack alias ([f29bcda](https://github.com/wkylin/pro-react-admin/commit/f29bcda113b041deaef7389536b55c138a52f1d8))
- webpack media ([10e7268](https://github.com/wkylin/pro-react-admin/commit/10e72686d58b48590a83568da0578370064ab519))
- webpack package version ([6d96b00](https://github.com/wkylin/pro-react-admin/commit/6d96b005c17dabf20bffe370431b685127d1d81a))
- webpack typesctipt ([ad7a82a](https://github.com/wkylin/pro-react-admin/commit/ad7a82a9930d7270b2343372dd94e0e0a1761cb8))
- webpack video ([4fd7f09](https://github.com/wkylin/pro-react-admin/commit/4fd7f099576bed61e997e476bc3021cfdd05bcaa))
- websocket ([682ca15](https://github.com/wkylin/pro-react-admin/commit/682ca157819a55a89a5b24f1ac436ce653c61317))
- with layout ([bc7f414](https://github.com/wkylin/pro-react-admin/commit/bc7f4144d91dece369d95b7d19282ea2f4bc4af2))
- wky did you render ([13603c4](https://github.com/wkylin/pro-react-admin/commit/13603c4b1161a8aed82483ac6b5d6047bce1f4d1))
- wui-ant ([e381cbe](https://github.com/wkylin/pro-react-admin/commit/e381cbecb7991deed4e382a0a901ad189095cf86))

# 1.0.0 (2021-04-09)
