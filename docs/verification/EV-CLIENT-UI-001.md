# EV-CLIENT-UI-001：React 交互客户端验证

> Evidence ID：`EV-CLIENT-UI-001`
>
> 日期：2026-08-13
>
> 最近复核：2026-08-18
>
> 工作包：CLIENT-UI-01
>
> 状态：`PASSED / READY_FOR_REVIEW`
>
> 生命周期：`UI_ONLY / MOCK_ONLY`

## 1. 验证目标

验证 `apps/client/` 已把高保真媒体管理器迁移为可持续开发的 React
组件，并在不接入文件系统、数据库、网络、模型或 Adobe 的前提下完成
关键用户交互、双向生命周期、布局持久化和桌面窗口视觉约束。

本客户端是纯桌面应用，不提供移动端适配。正式 UI 检查统一使用
`1920x1080` 窗口，较小视口不作为布局验收依据。

本证据不表示 Gate C 或 Gate D 已通过，也不表示任何真实
`capabilityId`、Adobe 写入或媒体分析能力可用。

## 2. 验证对象

- `apps/client/`
- `contracts/generated/typescript/client-fixtures.ts`
- `contracts/generated/typescript/client-policy.ts`
- `package.json`
- `docs/changes/CR-2026-002-React-Interaction-Client.md`
- `output/playwright/shadowstudio-client-1920x1080.png`

技术栈：

- React 18.3.1
- TypeScript 5.5
- Vite 6.4
- MUI 9.2 + Emotion 11.14
- lucide-react
- Playwright Test 1.62（仅开发与浏览器回归）

## 3. 自动验证

客户端目录执行：

```powershell
npm run test:e2e:install
npm run build
npm run test:e2e
npm audit --json
```

仓库根目录执行：

```powershell
npm run verify:all
npm run verify:client:browser
git diff --check
```

结果：

| 检查项 | 结果 |
| --- | --- |
| TypeScript | `PASSED` |
| Vite 生产构建 | `PASSED`，2479 modules |
| 生产 JS | 534.79 kB，gzip 168.40 kB；存在 Vite 500 kB chunk 非阻断警告 |
| 生产 CSS | 48.92 kB，gzip 8.63 kB |
| Playwright Chrome 回归 | `PASSED`，3 tests，固定 `1920x1080`、单 worker |
| npm audit | 0 vulnerabilities |
| 浏览器控制台 | 0 errors / 0 warnings |
| 契约沙盒边界 | 15 场景、97 Fixture、108 权限组合、15 个客户端任务投影与 Policy 逐项一致、0 runtime dependencies |
| D2 测试依赖边界 | `@playwright/test` 必须位于客户端 `devDependencies`；运行时依赖及 `apps/client/src` 导入均由 Tier-1 校验拒绝 |
| M0A-09 候选基线 | `sha256:556a4505ad25a6984d493245fdcd01bb23f1ba40a16c1294e29a3965d9add603`；Gate D 仍为 `PRE_FREEZE / NOT_READY` |
| 禁用界面文案扫描 | 云数据、云端、虚拟组织、Fixture、Mock、Journal、Adapter、内部契约等均为 0 命中 |

## 4. 浏览器关键路径

基线浏览器尺寸为 `1920x1080`。

| 验证路径 | 结果 |
| --- | --- |
| 素材单击持久置顶 | 单击 `a1` 即从 `z=1` 提升为唯一最高 `z=9`，无需双击；鼠标释放后仍保持 |
| 置顶刷新恢复 | 刷新后仍选中 `a1`、`z=9`、`maxZ=9`，未重复累加 |
| Shift 多选 | `a1`、`a2` 同时选中，主选择为 `a2`，页脚显示已选 2 项 |
| 多选右键移除 | 右键已选 `a1` 时保留双选集合，菜单显示“从当前画布移除 2 项”，执行后两项同时移除 |
| 项目树跨画布选择 | 点击不在当前画布的 `a14` 后，播放器与元数据切换到该素材，画布选区同步清空 |
| 画布重新接管选择 | 项目树跨画布选择后单击 `a1`，画布立即恢复单选、播放器同步并置顶 |
| 分画布选择恢复 | 画布 1 保存 `a1`，画布 2 保存 `a2`；来回切换及刷新后各自恢复 |
| 重复拖入 | 再次拖入已存在的 `a1` 后，素材仍为 7 项，当前 `a2` 选择保持不变 |
| 项目树文件拖入 | 画布从 7 项增加到 8 项，新增 `a14` |
| 项目树目录拖入 | 画布从 8 项增加到 10 项，新增 `a7`、`a8` |
| 播放器点击拨放 | 25% 位置落在 frame 188 |
| 播放器拖动 | 拖至约 80% 后落在 frame 602 |
| 播放器键盘 | ArrowRight 603；Shift+ArrowRight 628；Home 0；End 752 |
| 播放/暂停 | 180 ms 内 frame 0 增至 3，并出现暂停按钮 |
| 画布滚轮缩放 | 100% 放大至 124%；鼠标锚点坐标漂移小于 0.12 px |
| 画布按钮缩放 | 124% 放大至 143% 再缩回 124%；视口中心锚点漂移小于 0.003 px |
| 播放器控制布局 | 左、中、右区域互不重叠；8 个按钮两两重叠数为 0 |
| 素材右键菜单 | 打开、重新排列、从画布移除三项均出现 |
| 画布右键菜单 | 自动排列、适配全部、新增画布三项均出现 |
| Agent Tab | 会话、任务、对话历史可双向切换 |
| Agent Tab 键盘 | Tab 采用 roving focus；ArrowLeft/ArrowRight、Home/End 可切换并同步 `tab` / `tabpanel` ARIA 关系 |
| Agent 任务投影 | 生成层保留 15 场景；任务页显示 14 个本地入口，列表与详情无重叠 |
| Agent 任务选择 | 选择态使用 `aria-pressed=true`，部分成功与恢复任务同步更新进度、错误、权限与恢复摘要 |
| 状态栏任务入口 | 状态栏同步 14 项任务与当前状态；点击后打开 Agent 任务页，切页动画中的请求会排队并在稳定后生效 |
| Agent 任务回放 | 默认显示最终状态；回到起点、上一步、播放/暂停、下一步依次遍历既有事件序列，10 步任务可确定性完成 |
| Agent 审计同步 | 10 步任务在起点及第 2、5、7、10 步分别显示 `0/4`、`1/4`、`2/4`、`3/4`、`4/4` 已记录；当前项使用 `aria-current=step`，空审计任务显示“此任务没有审计记录” |
| Agent 异常说明 | 部分完成、取消恢复、工程漂移、撤销过期均同步显示中文权限、错误与撤销/恢复说明，不暴露内部错误码 |
| Agent 回放隔离 | 播放中切换任务会清理旧计时器，等待 1300 ms 后新任务标题、进度与审计状态均不受旧回放影响 |
| Agent 任务边界 | 不显示云入口、Fixture/Mock 或 Journal/Adapter 等内部实现词 |
| Agent Policy：执行前询问 | 删除类候选动作显示 `需要确认`，并明确 0 副作用 |
| Agent Policy：只读计划 | 本地元数据动作显示 `仅计划`；删除类动作显示 `已阻止` |
| Agent Policy：完全访问 | 本地元数据动作显示 `允许`；删除类动作仍显示 `需要确认` |
| Agent 会话隔离 | 发送后立即新建对话，等待 850 ms 后消息数仍为 0，无旧回复回流 |
| 对话历史 | 5 行均只包含自动标题，无时间和摘要附加字段；右键或 `Shift+F10` 打开“恢复对话 / 复制标题”菜单，Escape 和复制操作把焦点还给原行，恢复操作把焦点移到“会话”Tab |
| 分隔拖拽方向 | Agent、项目树、元数据、上下分区四项方向均正确 |
| 元数据面板 | 关闭后宽度为 0；可从“窗口”菜单恢复 |
| 多画布生命周期 | 新增、关闭、恢复、刷新后保留，活动标签保持 |
| 应用窗口生命周期 | 关闭后出现返回面板；重新打开后工作位置保留 |
| 用户布局 | 命名布局可保存、切换和恢复；当前布局名称刷新后保持 |
| 画布工作区 | 标签、关闭历史、位置、缩放、视图和 z 层级自动保存 |
| 本地产品边界 | 界面无云数据状态、云端入口或虚拟组织装饰文本；状态仅保存在浏览器本地 |

## 5. 桌面视觉检查

| 检查项 | 1920x1080 |
| --- | ---: |
| 页面滚动尺寸 | 1920x1080 |
| 非零圆角元素 | 0 |
| 损坏图片 | 0 |
| 播放器左/中/右区域重叠 | 0 |
| 播放器按钮两两重叠 | 0 |
| 页面级横向/纵向溢出 | 0 |

浏览器回归使用临时端口 `18768`，本轮 Vite / Chrome 进程
`3600`、`45400` 均已退出，端口已释放；既有预览
`127.0.0.1:18767`（PID `20200`）未受影响并继续运行。

截图：

- [1920x1080](../../output/playwright/shadowstudio-client-1920x1080.png)
  - SHA-256：`FD4913F9F5954CF876C5529854266190B74D361DE12C2BA453A0A1A4D3864C9C`

截图已单张目视复核，未见文本遮挡、面板交叠、页面级滚动、
闪烁残影或突然跳变。低饱和黑紫主题、全直角和 Adobe 工业工作区密度
保持一致。

## 6. 边界结论

CLIENT-UI-01 已达到可评审状态：

- React/MUI 结构、直接操控和本地 UI 状态可继续承接后续迭代。
- 高保真静态原型仍是当前布局与交互权威。
- 客户端不提供云端功能；当前界面状态和用户布局仅使用本地持久化。
- 当前仅证明 UI 行为，不证明真实媒体、模型、文件或 Adobe 能力。
- Policy 结果来自候选生成运行时，只作为决策预览；不创建 Grant、Task
  或任何外部副作用。
- Agent 任务来自候选 Fixture 投影，只展示只读状态，不启动执行、恢复
  或 Adobe 写入；事件回放仅使用 React 本地状态遍历不可变序列，审计轨迹
  只投影任务自带的精选审计事件，并按对应事件序号同步展示，不实例化
  Adapter，也不访问 IO、网络、数据库或模型。
- Tauri/Electron、IPC、SQLite、模型、网络和 Adapter 仍未启动。
