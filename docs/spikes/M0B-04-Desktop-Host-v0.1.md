# M0B-04 Desktop Host Spike v0.1

> Evidence ID: `SPK-M0B-04-001`
> Date: 2026-08-23
> Status: `SPIKE_PASSED / NOT_PRODUCTION`
> Platform: Windows 11 x64

## Goal

验证一个最小 Windows 桌面宿主能否复用现有 React 客户端和 Rust Core，
贯通授权素材刷新、SQLite Projection 回读、Pi Agent 虚拟整理提案和显式批准，
同时保留浏览器 fixture 与冻结 Gate D 边界。

## Candidate Versions

- Tauri CLI: `2.11.4`
- Tauri JavaScript API registry version: `2.11.1`
- Tauri Rust crate: `2.11.5`
- Electron comparison version: `43.4.1`

版本取自 2026-08-23 的 npm registry 和锁定的 Spike Cargo manifest。正式
React 客户端不安装 `@tauri-apps/api`；Spike 使用
`app.withGlobalTauri=true` 和 `window.__TAURI__.core.invoke` 安装既有
`window.shadowStudio` facade。

## Implemented Slice

独立目录 `spikes/desktop-host-tauri` 不属于正式 Cargo workspace。它：

- 复用 `apps/client/dist` 和现有七个 Rust workspace crates。
- 从宿主环境绑定任务自有 SQLite 路径、授权素材根和 Pi service 路径。
- 暴露 `projection_read`、`asset_source_refresh`、
  `asset_organization_propose`、`asset_organization_confirm`。
- 将 SQLite Projection 映射为现有 `AssetProjectionSnapshot`。
- 只把 bounded query、limit、proposal ID 和批准证据传入命令。
- 保持 `physicalFileChanges=false`、`requiresApproval=true`。
- 在普通浏览器中不安装宿主 facade，继续使用 deterministic fixture。

React 的文件导入入口在宿主存在时刷新授权源；Agent 输入先请求虚拟整理提案，
只有用户点击“批准虚拟整理”后才调用确认命令。确认只记录 ShadowStudio 内部
虚拟组织和审计修订，不移动、重命名或改写源素材。

## Tauri and Electron Comparison

| Dimension | Tauri 2 result | Electron 43.x fallback |
| --- | --- | --- |
| Rust Core assembly | Direct Rust crate assembly in the host | Requires a Node main/preload layer plus Rust Sidecar or native bridge |
| Frontend bridge | Four typed commands through the existing facade | Secure preload and `contextBridge` IPC surface required |
| Runtime ownership | Rust remains the only Domain/Journal/Projection/Agent owner | Must prevent Electron main from becoming a second business owner |
| Security baseline | CSP, Tauri capability file and bounded commands | Context isolation, sandboxing, sender validation and restricted navigation are mandatory |
| Build evidence | Release executable built: 10,846,720 bytes | No local executable built; comparison is architecture and maintenance evidence only |
| Maintenance | One Rust host and one React facade | Additional Chromium/Node lifecycle, preload API and Sidecar supervision |
| Decision | Current baseline | Retained only if later Tauri gates fail |

Official references:

- https://v2.tauri.app/concept/architecture/
- https://v2.tauri.app/develop/calling-rust/
- https://v2.tauri.app/security/capabilities/
- https://www.electronjs.org/docs/latest/tutorial/process-model
- https://www.electronjs.org/docs/latest/tutorial/security

## Executable Evidence

The focused Rust test creates a task-owned media directory and SQLite database,
then proves:

```text
authorized scan -> Journal/Projection -> Asset Context -> Pi proposal
-> Rust validation -> explicit approval -> Journal revision 3
```

It passes with two indexed assets, one virtual collection, one active owned Pi
process before teardown, three Journal entries and no surviving temporary data.

The release executable stayed alive and responsive during a 2.364 second launch
observation. Root PID `28160` owned seven observed WebView2 descendants; all
eight processes were gone after exact tree cleanup. The task-owned SQLite,
WAL/SHM files, media probe and directory were removed. This is a bounded launch
probe, not a cold-start benchmark or proof of production-ready crash recovery.

Playwright passes eight browser tests. The Tauri-global bridge test invokes
`projection_read` and `asset_source_refresh` through
`window.__TAURI__.core.invoke`. The Agent approval test observes
`{ propose: 1, confirm: 0 }` before approval and
`{ propose: 1, confirm: 1 }` after approval.

## Boundaries

This Spike does not provide:

- a production desktop package, signing, updater or rollback channel;
- Named Pipe ACL, Sidecar session isolation or a formal P1-P2 protocol;
- GPU Worker ownership or release performance thresholds;
- Adobe debugging, observation or mutation;
- a real model Provider, credentials or network access;
- physical source-file mutation;
- automated real-WebView command round-trip and forced-crash recovery coverage.

## Conclusion

Tauri 2 is accepted as the current desktop-host baseline because it preserves
the Rust ownership model and reaches the first Asset Agent interaction with the
smallest additional runtime surface. Electron remains a documented fallback,
not a second maintained shell. Production migration waits for the remaining
ADR-008 gates.
