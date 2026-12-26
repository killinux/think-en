#!/usr/bin/env node
// install.js - 把 think-en（技能 + 钩子）装进本机的 Claude Code，或者卸载。
//
// 用法（在仓库目录里运行）：
//   node install.js              安装 / 更新（可以重复运行，没变化就什么都不改）
//   node install.js --uninstall  卸载
//
// 安装做三件事：
//   1. 复制 skills/think-en/SKILL.md -> <配置目录>/skills/think-en/SKILL.md
//   2. 复制 hooks/zh_think_en.js     -> <配置目录>/hooks/zh_think_en.js
//   3. 在 <配置目录>/settings.json 的 hooks.UserPromptSubmit 里加（或更新）一条钩子：
//        { "type": "command", "command": "<运行本脚本的 node 的绝对路径>",
//          "args": ["<钩子脚本的绝对路径>"], "timeout": 10 }
//      settings.json 里的其他内容原样保留；要改动时先备份成 settings.json.think-en.bak。
// 配置目录 = 环境变量 CLAUDE_CONFIG_DIR；没设就是 ~/.claude（Windows：%USERPROFILE%\.claude）。

"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const REPO = __dirname;
const CONFIG = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const SKILL_SRC = path.join(REPO, "skills", "think-en", "SKILL.md");
const HOOK_SRC = path.join(REPO, "hooks", "zh_think_en.js");
const SKILL_DIR = path.join(CONFIG, "skills", "think-en");
const SKILL_DST = path.join(SKILL_DIR, "SKILL.md");
const HOOK_DIR = path.join(CONFIG, "hooks");
const HOOK_DST = path.join(HOOK_DIR, "zh_think_en.js");
const OFF_FLAG = path.join(HOOK_DIR, "zh_think_en.off");
const SETTINGS = path.join(CONFIG, "settings.json");
const HOOK_NAME = "zh_think_en.js";

function fail(msg) {
  console.error("出错：" + msg);
  process.exit(1);
}

// Windows 上统一写正斜杠：settings.json 里好读，和手写的写法一致，Claude Code 也认
const slash = (p) => (process.platform === "win32" ? p.replace(/\\/g, "/") : p);

// settings.json 里属于本工具的那条钩子：command 或 args 里提到 zh_think_en.js
function isOurHook(h) {
  if (!h || typeof h !== "object") return false;
  const parts = [h.command].concat(Array.isArray(h.args) ? h.args : []);
  return parts.some((s) => typeof s === "string" && s.includes(HOOK_NAME));
}

function readSettings() {
  if (!fs.existsSync(SETTINGS)) return {};
  const text = fs.readFileSync(SETTINGS, "utf8");
  if (!text.trim()) return {};
  try {
    const obj = JSON.parse(text);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("最外层不是一个对象");
    return obj;
  } catch (e) {
    fail(`${SETTINGS} 不是有效的 JSON，没有改动它。请先修好这个文件（${e.message}）。`);
  }
}

function saveSettings(obj) {
  if (fs.existsSync(SETTINGS)) fs.copyFileSync(SETTINGS, SETTINGS + ".think-en.bak");
  fs.mkdirSync(CONFIG, { recursive: true });
  fs.writeFileSync(SETTINGS, JSON.stringify(obj, null, 2) + "\n");
}

function copy(src, dst) {
  const data = fs.readFileSync(src);
  const same = fs.existsSync(dst) && Buffer.compare(fs.readFileSync(dst), data) === 0;
  if (!same) fs.writeFileSync(dst, data);
  console.log(`  ${same ? "不变  " : "已写入"} ${dst}`);
}

// 去掉 UserPromptSubmit 里空掉的组、空掉的列表和空的 hooks 对象（只清理我们弄空的）
function tidy(settings) {
  const list = settings.hooks && settings.hooks.UserPromptSubmit;
  if (!Array.isArray(list)) return;
  settings.hooks.UserPromptSubmit = list.filter((g) => !g || !Array.isArray(g.hooks) || g.hooks.length > 0);
  if (settings.hooks.UserPromptSubmit.length === 0) delete settings.hooks.UserPromptSubmit;
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
}

function install() {
  for (const f of [SKILL_SRC, HOOK_SRC]) {
    if (!fs.existsSync(f)) fail(`找不到 ${f}。请在仓库目录里运行 node install.js。`);
  }
  console.log(`配置目录：${CONFIG}`);
  const settings = readSettings(); // 先读设置：坏文件直接报错，什么都还没动
  const before = JSON.stringify(settings);
  fs.mkdirSync(SKILL_DIR, { recursive: true });
  fs.mkdirSync(HOOK_DIR, { recursive: true });
  copy(SKILL_SRC, SKILL_DST);
  copy(HOOK_SRC, HOOK_DST);

  const ours = { type: "command", command: slash(process.execPath), args: [slash(HOOK_DST)], timeout: 10 };
  if (!settings.hooks || typeof settings.hooks !== "object" || Array.isArray(settings.hooks)) settings.hooks = {};
  if (!Array.isArray(settings.hooks.UserPromptSubmit)) settings.hooks.UserPromptSubmit = [];
  let found = false;
  for (const group of settings.hooks.UserPromptSubmit) {
    if (!group || !Array.isArray(group.hooks)) continue;
    group.hooks = group.hooks
      .map((h) => {
        if (!isOurHook(h)) return h;
        if (found) return null; // 重复的旧条目：去掉
        found = true;
        return ours; // 已有：换成最新写法（比如 node 换了位置）
      })
      .filter(Boolean);
  }
  if (!found) settings.hooks.UserPromptSubmit.push({ hooks: [ours] });
  tidy(settings);
  if (JSON.stringify(settings) !== before) {
    const existed = fs.existsSync(SETTINGS);
    saveSettings(settings);
    console.log(
      existed ? `  已更新 ${SETTINGS}（原文件备份为 settings.json.think-en.bak）` : `  已新建 ${SETTINGS}`
    );
  } else {
    console.log(`  不变   ${SETTINGS}`);
  }

  console.log("");
  console.log("装好了。新开一个 Claude Code 窗口后生效（已经开着的窗口可能要重开）。");
  console.log("  查看开关：/think-en status    关：/think-en off    开：/think-en on");
  console.log("  难题模式：/think-en <问题>");
  console.log("  卸载：node install.js --uninstall");
}

function uninstall() {
  console.log(`配置目录：${CONFIG}`);
  if (fs.existsSync(SETTINGS)) {
    const settings = readSettings();
    const before = JSON.stringify(settings);
    const list = settings.hooks && settings.hooks.UserPromptSubmit;
    if (Array.isArray(list)) {
      for (const g of list) if (g && Array.isArray(g.hooks)) g.hooks = g.hooks.filter((h) => !isOurHook(h));
      tidy(settings);
    }
    if (JSON.stringify(settings) !== before) {
      saveSettings(settings);
      console.log(`  已从 ${SETTINGS} 去掉钩子（原文件备份为 settings.json.think-en.bak）`);
    } else {
      console.log(`  ${SETTINGS} 里没有这个钩子`);
    }
  }
  for (const f of [HOOK_DST, OFF_FLAG, SKILL_DST]) {
    if (fs.existsSync(f)) {
      fs.rmSync(f, { force: true });
      console.log(`  已删除 ${f}`);
    }
  }
  try {
    fs.rmdirSync(SKILL_DIR); // 只在空的时候能删掉；里面有别的文件就留着
  } catch (_) {}
  console.log("");
  console.log("卸载完了。已经开着的 Claude Code 窗口重开后就不再有这个钩子和 /think-en。");
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 16) fail(`需要 Node.js 16 或更新的版本，现在是 ${process.versions.node}。`);

const args = process.argv.slice(2);
if (args.length === 0) install();
else if (args.length === 1 && ["--uninstall", "uninstall"].includes(args[0])) uninstall();
else {
  console.log("用法：node install.js              安装 / 更新");
  console.log("      node install.js --uninstall  卸载");
  process.exit(args.includes("--help") || args.includes("-h") ? 0 : 1);
}
