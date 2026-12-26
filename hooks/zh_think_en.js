// zh_think_en.js - Claude Code 的 UserPromptSubmit 钩子（用户级，所有项目生效）
//
// 作用：你发的消息里有汉字时，往 Claude 的上下文里加一段提示：
//   先在思考里把要求转成英文、逐条列出条件，用英文推理，最后用中文回答；
//   角色名、服装名、文件名、路径、命令、代码保持原样，不来回翻译。
// 没有汉字时什么都不做。
//
// 由仓库里的 install.js 装到 ~/.claude/hooks/（Windows：%USERPROFILE%\.claude\hooks\），
// 并在 ~/.claude/settings.json 的 "hooks" -> "UserPromptSubmit" 里登记。
// 开关：在 Claude Code 里输入 /think-en off（关）、/think-en on（开）、/think-en status（查看），大小写都行。
//   这三条由本钩子自己处理（在消息到达 Claude 之前），不经过 Claude 的权限确认：
//   off = 在本目录建空文件 zh_think_en.off；on = 删掉它；status = 只查看。
//   每条消息都重新检查这个文件，所以从下一条消息起生效，所有窗口一起，不用重启。
// 彻底去掉：在仓库目录运行 node install.js --uninstall。
// 难题的完整流程是技能 /think-en（~/.claude/skills/think-en/SKILL.md），不受这个开关影响。
//
// 输入：stdin 上的 JSON（Claude Code 传入，用户的消息在 "prompt" 字段）。
// 输出：stdout 上的 JSON，hookSpecificOutput.additionalContext = 要加进上下文的提示。
// 出任何错都静默退出（退出码 0），绝不挡住你的消息。
// 排查用：设环境变量 ZH_THINK_EN_DEBUG=<日志文件的绝对路径>（Windows 写 C:/... 这种），
//   每次收到的原始输入会追加到那个文件。

const fs = require("fs");
const path = require("path");

const OFF_FLAG = path.join(__dirname, "zh_think_en.off"); // 这个文件存在 = 关闭
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/; // 汉字（不含标点）

// 开关命令：/think-en on | off | status（大小写都行，末尾可带一个句号或感叹号）
const SWITCH = /^\s*\/think-en\s+(on|off|status)\s*[。.!！]?\s*$/i;

// 注入给 Claude 的提示：用英文写，短，每条消息都会加一次（约 70 个 token）。
const NOTE =
  "[zh-think-en] The user wrote in Chinese. In your thinking, restate the request in " +
  "English and list every condition, constraint and named item (drop nothing), then " +
  "reason in English. Reply to the user in natural Chinese from the first word - " +
  "progress lines and tool descriptions too. Keep proper nouns exactly as written: " +
  "character/outfit names, file names, paths, commands, code, quoted text.";

function emit(text) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: text },
    })
  );
}

function handleSwitch(word) {
  const w = word.toLowerCase();
  if (w === "on") fs.rmSync(OFF_FLAG, { force: true });
  else if (w === "off") fs.writeFileSync(OFF_FLAG, "");
  const on = !fs.existsSync(OFF_FLAG);
  emit(
    `[zh-think-en switch] This hook already handled "/think-en ${w}" before the message reached you. ` +
      `The automatic English-thinking reminder is now ${on ? "on" : "off"} ` +
      `(marker file ${OFF_FLAG} is ${on ? "absent" : "present"}). Do not run any command. ` +
      `Tell the user in one or two Chinese sentences: it is now ${on ? "on (开)" : "off (关)"}; a change applies ` +
      `from the next message, in every window, no restart; to switch, type "/think-en ${on ? "off" : "on"}"; ` +
      `"/think-en <问题>" (hard-problem mode) works either way.`
  );
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  try {
    if (process.env.ZH_THINK_EN_DEBUG) {
      try {
        fs.appendFileSync(process.env.ZH_THINK_EN_DEBUG, raw + "\n");
      } catch (_) {
        // 日志写不进去也不能影响正常功能
      }
    }
    let prompt;
    try {
      const input = JSON.parse(raw);
      prompt = typeof input.prompt === "string" ? input.prompt : "";
    } catch (_) {
      prompt = raw; // 不是 JSON（不该发生）：直接检测原文
    }
    const m = SWITCH.exec(prompt);
    if (m) return handleSwitch(m[1]); // 开关命令先处理（关闭状态下也要能打开）
    if (fs.existsSync(OFF_FLAG)) return; // 已关闭：什么都不做
    if (!HAN.test(prompt)) return; // 没有汉字：不加提示
    emit(NOTE);
  } catch (_) {
    // 静默：钩子失败也不能影响正常对话
  }
});
