# ChatPilot

**AI Chat Outline & Clean Exporter** — 一个极简的 Chrome Manifest V3 扩展 demo。

在 ChatGPT、Claude、Gemini、DeepSeek、Kimi、豆包等对话页右侧挂一个小目录，并把对话导出成干净的 Markdown / PDF / Word。

> 个人周末 demo，已停止维护。DOM 选择器会随各站改版失效，欢迎 fork 自用。

<p align="center">
  <img src="docs/preview.png" alt="ChatPilot preview" width="720" />
</p>

## 功能

- **右侧 Outline**：列出本轮对话的所有用户提问，搜索、点击跳转并短暂高亮
- **干净导出**
  - Free：整篇 Markdown（保留代码块语言与表格）
  - Pro（本地密钥桩）：勾选问答对 · Clean PDF 打印视图 · Word 兼容 `.doc`
- **虚拟列表补全**：打开导出时自动滚动扫描，尽量收齐被虚拟化掉的历史轮次
- **样式隔离**：UI 全部在 Shadow DOM 内，不污染宿主站 CSS
- **最小权限**：仅 `storage` + 白名单域名（无 `<all_urls>`）

## 支持的站点

| 国际 | 国内 |
| --- | --- |
| ChatGPT · Claude · Gemini · Perplexity · Copilot · Grok · Poe · Mistral | DeepSeek · Kimi · 豆包 · 通义千问 · 智谱清言 · 腾讯元宝 · 文心一言 |

## 快速开始

```bash
npm install
npm run build
```

1. 打开 `chrome://extensions`
2. 开启「开发者模式」
3. 「加载已解压的扩展程序」→ 选择本仓库的 `dist/`
4. 打开任意已支持的 AI 对话页，右侧会出现 Outline 胶囊

### Pro 本地解锁（仅测试）

点扩展图标，在 License Key 填入：

```text
DEV-PRO-2026
```

这是本地 `chrome.storage` 桩，**没有**真实支付或远端校验。

## 开发

```bash
npm run build      # TypeScript 检查 + Vite 多入口打包 → dist/
npm run typecheck  # 仅类型检查
npm run dev        # 简易 watch 重建
```

构建产物：

```text
dist/
  manifest.json
  content.js       # IIFE content script
  background.js    # service worker
  popup.html / popup.js
  icons/
```

## 架构速览

```text
src/
  adapters/          # PlatformAdapter：chatgpt / claude / 其余站点工厂配置
  content/           # Shadow DOM Outline + 导出面板
  utils/             # license · harvest（滚动收割）· 干净 MD/PDF/Word
  popup/             # 本地授权设置页
  background/        # 预留的 service worker
```

- 多站点用 **适配器模式**，选择器带多级降级
- SPA 监听挂在 `document.body`：`MutationObserver` + `history` + URL 轮询
- 导出前走统一清洗流水线，去掉「ChatGPT said」、引用徽章、操作按钮等宿主杂质

## 说明与限制

- 各站 DOM 经常改版，适配器可能突然失效
- 虚拟列表很长时，滚动扫描会花几秒，且极端长度仍可能漏轮次
- PDF 本质是打开干净打印页并调用 `window.print()`；弹窗被拦时会退化为下载打印版 HTML
- 本仓库**故意不包含** `*.pem` / 打包私钥

## License

[MIT](./LICENSE) © crestalee
