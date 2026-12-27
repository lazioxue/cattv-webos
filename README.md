# CatTV for webOS

把 [CatTV](https://github.com/haser5250/CatTV)（Android 播放器）的界面与数据格式思路，用 HTML5 重写成 **LG webOS 电视**可安装的 web 应用（IPK）。纯前端、无后端、不内置任何内容，直播源与点播源全部由你自己填。

> 目标平台：**webOS TV 3.0（Chromium 38）及以上**，1920×1080 设计空间。
> 当前发布版本：**1.1.0**（`release/com.cattv.webos_1.1.0_all.ipk`）

---

## 一、它能干什么

| 功能 | 说明 |
| --- | --- |
| 直播 | 读 M3U/M3U8 播放列表（`http://` 地址或直接粘贴文本），按 `group-title` 自动分组，支持频道号跳转 |
| 直播节目单 | 自动从 M3U 表头的 `x-tvg-url` / `url-tvg` 找 XMLTV，找不到就猜同目录 `epg.xml`、`xmltv.xml`；拿到后频道卡、播放器副标题、单独节目单面板都显示在播节目 |
| 点播 | 苹果 CMS V10 接口（JSON/XML 都行）+ TVBox 配置 JSON（`sites[]` 展开，能跑的站点自动列出） |
| 搜索 | 真实输入框，聚焦即唤 **系统输入法**（可打中文），停手 0.8 秒自动搜，多源结果流式出现 |
| 历史 / 收藏 | 本地保存，`historyLimit` 可调 |
| 遥控器 | 五向键几何就近导航 + 焦点范围（弹层/播放器面板），频道列表与直播页都是 **每页 20 台、左右键到行尾自动翻页** |
| 播放器 | 频道列表 / 本台节目单 / 选集三种面板，面板打开时不会被 10 秒自动隐藏收走；起播只设一次 `src`，不做多余 `load` |

**不做的**：不做 Alist/小雅目录浏览；不内置任何影视、频道、接口；不代理任何流量（跨域转发只对公网接口生效，内网地址一律直连）。

---

## 二、支持的电视型号

判定标准只有一个：**系统是 webOS 3.0 或更高**（Chromium 38+）。查看方法：电视 `设置 → 全部设置 → 常规 → 关于本机 → 电视信息`，看 "webOS TV 版本"。

| 系统版本 | 年份 | 状态 | 说明 |
| --- | --- | --- | --- |
| webOS 3.0 | 2016 | ✅ 完全支持（**主要适配目标**） | 例：OLED55C6P-C / OLED65C6P / OLED65E6P / OLED55B6P、49/55/65UH8500、55UH7700、65UH9500、UF8500 系列 |
| webOS 3.5 / 4.0 / 4.5 | 2017–2018 | ✅ 完全支持 | 例：OLED B7/C7/E7、SK9500、UK 系列 |
| webOS 5.0 / 6.0 | 2020–2021 | ✅ 可用 | 更高版本的 Chromium 向后兼容本应用用到的全部 API |
| webOS 2.x | 2014–2015 | ⚠️ 未测试 | Chromium 34，`Promise`、`classList` 部分缺失，不保证能用 |
| 其他品牌 webOS 机型 | — | ⚠️ 可自行尝试 | 少数海外机型（部分 Hisense/TCL/Philips 海外版）也用 webOS，能用即能用 |

**解码能力提醒**（跟电视硬件有关，不是 App 的问题）：

- 内置 `<video>` 只能直接解 **MP4 / HLS(m3u8)**；
- `rtp://` `udp://` 组播地址、裸 MPEG-TS 必须先经 rtp2httpd / udpxy / ffmpeg 转成 HTTP 单播或 HLS；
- 4K/HEVC 频道能不能放，取决于这台电视的硬解能力（2016 年后的 4K 机型一般支持 HEVC，但裸 TS 会被浏览器渐进式缓冲拖住，建议上游转 HLS）。

---

## 三、安装（必须先开电视开发者模式）

> 完整图文步骤见 **[docs/开发者模式与安装.md](docs/开发者模式与安装.md)**，小红书式简版在这里。

1. **注册 LG 开发者账号**：<https://developer.lge.com/>（免费，注册后邮箱激活）。
2. **电视装开发者模式 App**：电视打开 `LG Content Store`（内容商店）→ 搜索 **Developer Mode** → 安装 → 启动。
3. **登录并开启**：App 内 `Sign In` 用第 1 步的账号登录 → 接受条款 → 把 **Developer Mode Status** 开关打到 **ON** → 电视会**自动重启**。
4. **查看连接信息**：重启后再打开 Developer Mode App，首页显示：
   - `IP address`：电视的局域网 IP（例 192.168.31.120）
   - `Port`：`9922`
   - `Passphrase`：一串口令（**这就是 SSH 私钥的密码**）
   - `Time remaining`：会话剩余时间（**50 小时，到期要重新打开这个 App 续期**）
5. **电脑侧准备**（任选一种安装方式）：

### 方式 A：webOS TV CLI（官方，推荐）

```bash
# 需要 Node.js 10+ 
npm install -g @webos-tools/cli

# 生成并通过 passphrase 得到私钥
ares-setup-device
# 交互里选 "add"，依次填：
#   name        = tv
#   host        = 192.168.31.120      ← 第 4 步的 IP
#   port        = 9922
#   username    = prism
#   privatekey  = ~/.ssh/tv_webos     ← passphrase 会写进这个私钥

# 装包（IPK 在本仓库 release/ 里）
ares-install -d tv com.cattv.webos_1.1.0_all.ipk

# 启动（装完电视应用列表里会出现 CatTV，也可以手动点开）
ares-launch -d tv com.cattv.webos
```

常用排错：

```bash
ares-setup-device -l          # 列出已配置设备
ares-device-info -d tv        # 测试连通（能返回型号/版本就说明密钥 OK）
ares-install -d tv --remove com.cattv.webos   # 卸载
```

### 方式 B：Homebrew Channel（电视已 root 时）

1. 电视已在 Homebrew Channel 的 `Installed` 页；
2. 把 IPK 拷到 U 盘或用 `ssh` 推到电视 `/media/developer/temp/`；
3. Homebrew Channel 里选 IPK 安装。

> ⚠️ 之前很多人（包括我自己第一版）手工用 `ar rc` 拼 IPK，真机会报
> **`-5: Failed to extract package`**。原因见 FAQ 第 1 条。本仓库的 release 包是用 LG 官方 `ares-package` 打的，不会出这个错。

---

## 四、首次使用

1. 打开 CatTV，默认进入 **直播** 页，默认直播源是 `http://192.168.31.1:5140/playlist.m3u`（rtp2httpd 的播放列表导出）。
2. 改源：`设置 → 直播源管理`，添加 M3U 地址或直接粘文本，点一下切换使用。
3. 组播地址要能播，必须设置前缀：`设置 → 播放与网络 → RTP → HTTP 前缀`，填 `http://192.168.31.1:5140/rtp`
   （作用：把 `rtp://232.0.0.1:1234` 改写成 `http://192.168.31.1:5140/rtp/232.0.0.1:1234`）。
4. 点播源：`设置 → 点播源管理`，内置 5 个公共苹果 CMS 接口 + 1 个 TVBox 配置 JSON（默认指向
   `http://lazioxuenas.mycloudnas.com:5678/tvbox/my.json`，换成你自己的即可）。「一键添加推荐接口」可再塞 16 个。
5. 节目单：默认自动；M3U 里没有 `x-tvg-url` 时才需要去 `设置 → 节目单地址` 手填 XMLTV 链接。

---

## 五、遥控器按键

| 按键 | 行为 |
| --- | --- |
| 上 / 下 / 左 / 右 | 焦点移动；**频道网格/频道列表到行尾继续按左右 = 翻页（每页 20 台）** |
| 确定（OK） | 选中 / 确认；直播页顶栏「节目单」按钮聚焦时 = 看当前分组总览 |
| 返回（Back） | 关面板 → 退播放器 → 退页面，逐层返回 |
| 数字键 | 播放中直接输入频道号跳台（例如 `0 0 5`） |
| 播放 / 暂停 | 暂停 / 继续（点播） |
| 快进 / 快退 | 点播 ±10 秒 |
| 信息（Info） | 播放中呼出 / 收起浮层（含频道列表、本台节目单、选集） |
| 鼠标 | 指针悬停即聚焦（webOS 支持指针遥控器/Magic Remote 时可用） |

**输入中文**：进搜索页 → 焦点落在输入框（会用蓝框标出）→ 按确定唤出电视系统输入法 → 用遥控器选字。输入框获得焦点时，本应用**不拦截任何按键**，全部交给系统键盘。

---

## 六、源的格式

### 直播源（M3U）

```m3u
#EXTM3U x-tvg-url="http://192.168.31.1:5140/epg.xml"
#EXTINF:-1 tvg-id="cctv1" tvg-name="CCTV1" group-title="央视",CCTV-1 综合
rtp://232.0.0.1:1234
#EXTINF:-1 tvg-id="cctv2" group-title="央视",CCTV-2 财经
http://192.168.31.1:5140/rtp/232.0.0.2:1234
```

- `group-title` 决定分组；`tvg-id` 优先用于匹配节目单（没有就用频道名模糊匹配，会自动忽略「高清/超清/4K/HD」等后缀）；
- 地址可以混着写 `rtp://`/`udp://`/`http://`；
- 支持 `type: text` 的文本源（直接把上面的内容粘进去，不联网）。

### 点播源

**① 苹果 CMS V10 接口**：`https://某站点/api.php/provide/vod/`（返回 JSON 或 XML 都识别）。
参数：`?ac=flitter&pg=1`（分类）、`?ac=detail&ids=xxx`（详情）、`?wd=关键词`（搜索）。

**② TVBox 配置 JSON**：`http://你的地址/tvbox/my.json`。
应用只解析 `sites[]` 里 **`type` 为 0（XML）/1（JSON）且 `api` 是 http 地址**的站点；`csp_xxx`/`drpy` 这类需要安卓端 jar/爬虫引擎的站点会**灰显并注明原因**（浏览器里跑不了，不是 bug）。`lives[]` 里的 M3U 也可以直接用。

**跨域**：公共接口大多不发 `Access-Control-Allow-Origin`，应用内置了转发链（`allorigins/raw` → `corsproxy.io` → `codetabs`），也可以在 `设置 → 播放与网络 → 代理前缀` 填你自建的 `http://host/proxy?url=`。**内网地址（192.168./10./127./.local）永不转发**，避免自家 NAS 被送出国。

---

## 七、构建自己的 IPK

```bash
# 只需 Node.js + LG 官方 webOS TV CLI
npm install -g @webos-tools/cli

./package.sh          # 等价于下一行
ares-package . -o dist --no-minify
# 产物：dist/com.cattv.webos_<version>_all.ipk
```

**不要**用 `ar rc` 手工拼包——真机会报 `-5: Failed to extract package`。原因：webOS 安装器要求包内必须有
`usr/palm/packages/com.cattv.webos/packageinfo.json` 且 `ar` 成员顺序/格式符合 `ar` 规范，手工拼的常见结果是缺 `packageinfo.json` 或成员名带路径。

校验自己的包：

```bash
dpkg-deb -c dist/com.cattv.webos_1.1.0_all.ipk | grep packageinfo   # 必须有一行
dpkg-deb -x dist/com.cattv.webos_1.1.0_all.ipk /tmp/chk && ls /tmp/chk/usr/palm/applications/com.cattv.webos
```

---

## 八、代码结构

```
.
├── index.html          单页骨架（顶栏 / 各页面 / 播放器 / 弹层 / 键盘）
├── appinfo.json        webOS 应用清单（id=com.cattv.webos, type=web）
├── css/app.css         全部样式（1920×1080 设计空间，带 -webkit- 前缀）
├── js/
│   ├── util.js         XHR 封装、转义、toast、时间格式化
│   ├── nav.js          遥控器焦点导航（几何就近 + 滚动 + 焦点范围 + 指针 hover）
│   ├── store.js        localStorage（设置 / 源 / 历史 / 收藏）
│   ├── api.js          M3U 解析、XMLTV 解析与匹配、苹果 CMS、TVBox 展开、跨域转发链
│   ├── alist.js        历史遗留模块（无 UI 入口，默认不启用）
│   └── app.js          路由、各页面渲染、播放器、设置面板、软键盘
├── images/             图标
└── release/            打好的 IPK
```

兼容性约束（webOS 3.0 = Chromium 38）：**不用 ES6**（无箭头函数、模板字符串、`let`、`class`），
CSS 双写 `-webkit-` 前缀，全部 `var` + 函数式写法。

---

## 九、FAQ

**1. 装的时候报 `-5: Failed to extract package`？**
包不是用 `ares-package` 打的。用本仓库 `release/` 里的包，或按第七节自己打。

**2. 点开频道先出第一帧，然后画面冻住/一直缓冲？**
裸 MPEG-TS 走 `<video src>` 是渐进式下载，老 Chromium 会先攒一大段数据再放，直播流永远攒不够 → 冻在首帧。
可行方案：① 上游用 ffmpeg 转 HLS（`-c copy` 只转封装，几乎不吃 CPU）：`ffmpeg -i http://192.168.31.1:5140/rtp/232.0.0.1:1234 -c copy -f hls -hls_time 2 -hls_list_size 6 out.m3u8`；
② 升级到本仓库后续版本（1.2.x 起内置 MSE 引擎，可边收边播）。

**3. 节目单不显示？**
先看 `设置 → 节目单` 的诊断面板：它会显示 M3U 表头原文、试过的每个候选地址与错误、以及"X / Y 个频道有节目单"。
常见原因：M3U 里没有 `x-tvg-url`；XMLTV 里的 `tvg-id` 和 M3U 对不上（应用会退化为按名字匹配，但「CCTV1」和「CCTV-1 综合」这种要能对上）。

**4. 点 TVBox JSON 里的站点提示"展开失败/不可用"？**
那些站点是 `csp_xxx` 爬虫型，靠安卓端 jar（甚至加固过的 dex + .so）跑，浏览器/电视端无法执行。灰显的就是跑不了的，属正常。

**5. 搜索打不出中文？**
焦点要先落在输入框上（蓝框）再按确定；输入框聚焦时应用不拦按键，如果还唤不出键盘，试试 `设置 → 恢复默认设置` 后重启应用（个别固件的输入法服务会挂）。

**6. 频道列表自己消失了？**
1.0.8 起面板已豁免 10 秒自动隐藏；若仍消失，确认装的是 ≥1.0.8 的包（`设置 → 关于` 看版本）。

---

## 十、免责声明与许可

- 本项目**不提供、不内置、不分发任何影视内容、直播频道或接口地址**；所有源由使用者自行添加，内容合法性由源提供方与使用者负责。
- 本项目仅实现播放界面与源配置能力，界面与数据格式参考了 CatTV / AVBox / TVBox / FongMi 等开源项目。
- 许可证：**AGPL-3.0**（见 [LICENSE](LICENSE)）。因为上游 CatTV 为 AGPL-3.0，本重写版本沿用同一许可证；如需商用请自行评估合规。
