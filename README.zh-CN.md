<div align="center">

# Unyra Mobile

**Unyra 桌面端的局域网移动伴侣**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=111)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[English](README.md) · [Unyra 桌面端](https://github.com/maplexrain/unyra) · [问题反馈](https://github.com/maplexrain/unyra-mobile/issues)

</div>

---

## 简介

**Unyra Mobile** 是本地优先 AI 学习桌面应用 [Unyra](https://github.com/maplexrain/unyra) 的官方移动端伴侣，用来在手机上跟进电脑端智能体的对话，并通过局域网与桌面端实时同步。

手机端是一个**轻量客户端**：模型、智能体、目标、文档和会话都保留在电脑上；移动端只同步当前所选目标的聊天、发送消息与附件，并把交互式回答回传给电脑端。使用前需要电脑端正在运行，且手机与电脑处在同一局域网。

## 功能特性

### 局域网连接与配对

- **自动发现**：扫描局域网内的 Unyra 电脑端，并向发现的电脑端暴露本机；也支持手动输入 `host:port`。
- **电脑端发起配对**：电脑端发起连接后会显示 4 位数字验证码，手机弹出验证页面，输入验证码即可完成配对。
- **扫码快速连接**：点击首页右上角的扫码入口，扫描电脑端展示的二维码即可连接，无需手动输入地址。
- **安全保存会话**：配对完成后电脑端下发登录 token，原生端保存在 `expo-secure-store`（Keychain / Android Keystore）中。
- **自动重连**：会记住已配对的电脑，并通过 WebSocket presence 通道维护在线状态。

### 聊天与消息

- **私聊与群聊**：支持与单个智能体私聊、按目标同步群聊，展示头像、发送者、运行状态、未读数和置顶标记。
- **增量同步与分页加载**：只同步当前选择的目标；消息缓存在本地，按 40 条一页在滚动到顶部或点击“加载更早消息”时动态加载。
- **富消息渲染**：支持 Markdown 文本、堆叠卡牌、图片附件、文件卡片、交付建议，以及可交互的 **Ask** 表单，提交后会立即回执给电脑端 agent。
- **消息列表操作**：长按会话可置顶该聊天或标为未读。
- **页面过渡**：子页面与底部 Tab 切换带有水平平移动画，首页与“我的”页面使用 keep-alive 避免重复渲染。

### 输入栏

- 微信风格输入栏：有内容时显示发送按钮，无内容时显示加号按钮；左侧为表情按钮。
- **表情面板**：从底部弹出并把输入栏顶起，在任意光标位置插入表情；面板展开期间会收起并屏蔽输入法键盘。
- **加号菜单**：两行布局，提供相册、拍摄、文件三个入口；单条消息最多 6 个附件，单文件 6 MB，总计 10 MB。
- 附件上传到电脑端后会保存到目标的临时目录，由 agent 按需调用工具读取。

### 目标、用户与设置

- **目标管理**：点击首页标题 “Unyra” 后面的当前目标名称，可进入目标管理页面切换、创建、重命名或删除目标；同步与聊天列表会跟随所选目标变化。
- **“我的”页面**：查看电脑端用户画像，编辑资料或切换用户。
- **设置页面**：查看连接与设备状态、管理已配对电脑、查看消息缓存占用并清理缓存。
- **扫码连接**：调用摄像头扫描电脑端二维码快速配对。

## 连接流程

1. 启动 Unyra 桌面端，并让手机和电脑连接到**同一个局域网**。
2. 手机在 `/24` 网段内探测默认端口 `51910` 的 `GET /api/link/info`，并通过 presence WebSocket 向发现的电脑端暴露本机；也可以手动添加 `host:port`。
3. 任选一种方式配对：
   - **验证码配对**：电脑端发起连接后，手机弹出 4 位验证码页面，填入电脑端显示的数字验证码并确认。
   - **扫码配对**：在首页右上角打开扫码，扫描电脑端配对二维码（`unyra://pair?...`）。
4. 配对成功后电脑端下发登录 token，手机保存该 token，并在后续 HTTP 请求和 WebSocket presence 中携带它完成鉴权。

## 环境要求

- 同一局域网内的 **Unyra 桌面端**，且移动链接服务可访问（默认端口 `51910`）。
- 本地开发需要 **Node.js 20+** 与 npm。
- 真机可安装兼容 Expo SDK 58 的 **Expo Go**，或使用 Expo development build；项目也支持 Web 预览用于界面开发和手动地址测试。

## 快速开始

```bash
git clone git@github.com:maplexrain/unyra-mobile.git
cd unyra-mobile
npm install
npm start
```

随后用设备扫描 Expo 二维码，或运行指定平台：

| 命令 | 说明 |
| --- | --- |
| `npm start` | 启动 Expo 开发服务器 |
| `npm run android` | 在 Android 上打开 |
| `npm run ios` | 在 iOS 上打开 |
| `npm run web` | 在浏览器中预览 |
| `npm run lint` | 运行 Expo ESLint 检查 |
| `npx tsc --noEmit` | 运行 TypeScript 类型检查 |
| `npx expo export --platform web --output-dir dist` | 构建 Web 产物 |

## 项目结构

| 路径 | 职责 |
| --- | --- |
| `App.tsx` | 应用外壳：底部 Tab、子页面栈、keep-alive 页面、配对弹窗与页面切换动画 |
| `src/link/` | 连接协议、局域网发现与暴露、二维码解析、安全存储、HTTP 聊天客户端与连接状态 hook |
| `src/chat/` | 会话列表、目标、用户画像 hook，消息缓存、显示辅助与附件选择 |
| `src/profile/` | 电脑端用户画像加载、编辑与账号切换 |
| `src/components/` | 设备暴露页、配对弹窗、扫码页 |
| `src/components/chat/` | 会话列表、聊天页、消息气泡、卡牌、输入栏面板、目标管理、我的、资料编辑、设置页 |
| `assets/` | 应用图标与智能体头像 |
| `app.json` | Expo 应用配置、权限与插件 |

## 协议与安全说明

- 移动端通过 HTTP 与 WebSocket（`/ws/presence`）和电脑端链接服务通信，协议标识为 `unyra-link/1`。
- 配对使用电脑端发起的短时效 4 位验证码会话，或携带一次性 token 的配对二维码。
- 配对成功后下发的会话 token 在 iOS / Android 上保存到 `expo-secure-store`；Web 预览回退到 `localStorage`。
- 当前手机与电脑之间的流量走局域网明文 HTTP / WebSocket（Android 配置了允许局域网明文流量）。**请只在可信局域网中使用，不要把链接端口暴露到公网。**

## 已知限制

- 移动端本身不运行智能体或模型；聊天、提交 Ask 回答时电脑端需要保持在线。
- 同一时间只同步当前所选目标下的会话。
- Web 预览无法获取原生局域网 IP，也不会自动扫描网段，需要手动填写电脑地址。
- 附件限制：每条消息最多 6 个文件，单文件 6 MB，单条消息总计 10 MB。

## 参与贡献

欢迎在 [maplexrain/unyra-mobile](https://github.com/maplexrain/unyra-mobile) 提交 Issue 或 Pull Request。提交前请先运行 `npm run lint` 和 `npx tsc --noEmit`。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。

Copyright © 2026 maplexrain