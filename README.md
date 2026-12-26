# think-en：用英文思考、用中文回答

给 [Claude Code](https://code.claude.com/docs) 用的一个技能加一个钩子：你用中文提问时，让 Claude 先在思考里把要求转成英文、逐条列出条件、用英文推理，最后用中文回答你。

- **自动提醒（钩子）**：每条带汉字的消息，都会自动给 Claude 加一段很短的英文提示（约 70 个 token）：先用英文复述要求、列出每个条件，用英文推理，再用自然的中文回答；角色名、服装名、文件名、路径、命令、代码保持原样，不来回翻译。没有汉字的消息不受影响。
- **难题模式（技能）**：`/think-en <问题>` 走完整的五步：转成英文 → 逐条列条件 → 用英文求解 → 对照中文原文检查 → 用中文回答（先给结论）。只有你输入这个命令时才会加载。
- **开关**：`/think-en off` 关闭自动提醒，`/think-en on` 打开，`/think-en status` 查看。

## 在另一台机器上安装

需要：

- Claude Code。钩子用的是 `"args"` 写法（直接启动程序，不经过命令行外壳），需要较新的版本；在 2.1.358 上验证过。
- Node.js 16 或更新的版本。用 `npm` 装的 Claude Code 已经带了；用原生安装包装的，要先装一个 Node.js LTS。
- git。

```bash
git clone git@github.com:killinux/think-en.git
cd think-en
node install.js
```

没配 SSH 密钥的话，用 HTTPS 地址：`git clone https://github.com/killinux/think-en.git`。

装完新开一个 Claude Code 窗口，输入 `/think-en status`，看到"现在是 on（开）"就好了。

也可以让那台机器上的 Claude 自己装：把仓库地址发给它，说"按 README 安装 think-en"。

### 装到了哪里

| 内容 | 位置 |
|---|---|
| 技能 | `~/.claude/skills/think-en/SKILL.md` |
| 钩子 | `~/.claude/hooks/zh_think_en.js` |
| 设置 | `~/.claude/settings.json` 的 `hooks.UserPromptSubmit` 里加一条，别的内容不动；改之前把原文件备份成 `settings.json.think-en.bak` |

Windows 上 `~` 就是 `%USERPROFILE%`（比如 `C:\Users\<用户名>`）。设了环境变量 `CLAUDE_CONFIG_DIR` 的话，就装到那个目录里。

`settings.json` 里加的那条长这样（两个路径换成你机器上的实际路径）：

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "<node 的绝对路径>",
            "args": ["<~/.claude/hooks/zh_think_en.js 的绝对路径>"],
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

## 用法

| 输入 | 作用 |
|---|---|
| 平时用中文发消息 | 自动提醒生效（开着的时候） |
| `/think-en <问题>` | 难题模式 |
| `/think-en`（不带参数） | 对上一条消息用难题模式 |
| `/think-en off` | 关闭自动提醒 |
| `/think-en on` | 打开自动提醒 |
| `/think-en status` | 查看现在是开还是关 |

- 开关大小写都行，末尾多一个句号也没关系。
- 开关由钩子在消息到达 Claude 之前自己处理：关 = 建一个空的标记文件 `~/.claude/hooks/zh_think_en.off`，开 = 删掉它。不经过 Claude 的权限确认；钩子每条消息都重新看一次这个文件，所以从下一条消息起生效，所有窗口一起，不用重启。
- 难题模式不受开关影响，随时可用。

## 更新和卸载

- **更新**：在仓库目录 `git pull`，再运行一次 `node install.js`。可以重复运行，没变化就什么都不改。
- **换了 Node.js 的位置**（重装、换版本管理器）：再运行一次 `node install.js`。`settings.json` 里记的是 node 的绝对路径。
- **卸载**：`node install.js --uninstall`。去掉 `settings.json` 里的那条钩子，删掉技能和钩子文件，别的不动。

## 效果（实话）

- Anthropic 官方的多语言测试里，简体中文得分约为英文的 99%（Opus 5.6 是 99.2%），官方说差距在 1% 以内算误差。所以大部分任务用不用它，看不出区别。
- 真正可能有用的是第一步：先把要求用英文逐条复述、列出每个条件，免得漏掉条件。
- 2026 年 12 月网上流传的"摸糖果"题（报道说 Opus 5.5 在 Claude 桌面 App 里用中文问，4 次全错），在 Claude Code 里没有复现：Opus 5.5 中档，开着钩子 2 次都对，关掉钩子 2 次也都对。
- 代价：每条中文消息多一小段英文提示，思考会稍长一点，额度用得略多。
- 只对 Claude Code 生效；claude.ai 网页版和 App 里的普通聊天不受影响。

## 检查和排查

- 单独测钩子（在 Git Bash、macOS 或 Linux 的终端里运行；Windows PowerShell 5.1 管道传中文会变成问号，测不准）：

  ```bash
  echo '{"prompt":"测试一下"}' | node ~/.claude/hooks/zh_think_en.js   # 开着时：输出一段 JSON
  echo '{"prompt":"hello"}'   | node ~/.claude/hooks/zh_think_en.js   # 没有汉字：什么都不输出
  ```

- 想看钩子每次收到了什么：启动 Claude Code 之前设环境变量 `ZH_THINK_EN_DEBUG=<日志文件的绝对路径>`（Windows 写成 `C:/...` 这种），每次的原始输入都会追加到这个文件里。
- 钩子出任何错都直接放行，不会挡住你的消息。
- 不要用 `"disableAllHooks": true` 来关它：那会把所有钩子和状态栏一起关掉。用 `/think-en off`。
- 在 Git Bash 里用 `claude -p "/think-en status"` 测试时，前面要加 `MSYS_NO_PATHCONV=1`，否则 `/think-en` 会被 Git Bash 改写成 Windows 路径（变成 `C:/Program Files/Git/think-en`），技能就不会加载。

## 文件

| 文件 | 说明 |
|---|---|
| `skills/think-en/SKILL.md` | 技能：难题模式和开关说明，只在输入 `/think-en` 时加载 |
| `hooks/zh_think_en.js` | 钩子：检测汉字、加提示、处理开关 |
| `install.js` | 安装、更新、卸载 |
