# DCS Olympus 网页端简体中文翻译审阅表

本表列出游戏管理员网页中已审阅的简体中文术语和代表性文案。网页默认显示简体中文，可在登录页或个人偏好中切换到英文。浏览器在本地保存选择，再次访问时沿用已保存的语言。后端、Manager、外部文档和语音内容不在范围内。

译文存放在[简体中文词典](../frontend/react/src/ui/zh-CN.json)。任务、速度等同名选项按用途区分。网页保留英文原值用于登录、筛选和保存。未收录的文字沿用英文。

### 单独更新网页

1. 在已安装前端依赖的开发机上，进入 `frontend/react`，运行 `npm run build-web`。输出位于仓库的 `build/website/frontend/public`。
2. 确认服务器上的 Olympus 版本与构建版本一致。备份安装目录下的 `frontend/public/index.html` 和 `assets`。
3. 将新文件合并到已有的 `frontend/public/assets`，再替换 `frontend/public/index.html`。保留原有资源文件、图片和数据库。
4. 刷新浏览器。若要回退，恢复原来的 `index.html` 和对应资源文件后再次刷新。

## 优先审阅

| 英文及位置 | 建议显示 | 选择依据 |
| --- | --- | --- |
| Game master · 登录与顶栏 | 游戏管理员 | Admin 统一译为“系统管理员”。 |
| Spawn · 单位面板 | 部署 | 涵盖空中、地面和机场。特效面板同一按钮用“生成”。 |
| Blue spawn points · GM 设置 | 蓝方部署点数 | 购买单位时扣减的额度。“出生点”容易被理解成地图位置。 |
| Bullseye position · 单位标牌 | 相对靶眼位置 | 代码显示从靶眼到单位的方位和距离。玩家用语也有“牛眼点”。若习惯英文，可保留 Bullseye。 |
| Show racetracks · 地图 | 显示跑马场航线 | 指地图上绘制的长圆形盘旋航线。备选“显示跑道形盘旋航线”。 |
| Group ground units · 右键菜单 | 将地面单位编为一组 | 会创建 DCS 单位组。快捷编组只用于选择，“队形”描述单位之间的相对位置。 |
| Stop unit · 右键菜单 | 停止前进 | 飞机会盘旋，地面单位会停车。避免暗示空中单位会停在原地。 |
| Scenic modes · 单位控制 | 场景氛围模式 | 用于营造场景效果。“表演模式”容易让人想到飞行表演。 |
| Role · 登录 | 角色 | 选择 GM 或指挥官。 |
| Role · 部署单位 | 任务 | 来自挂载可用的任务列表。保留 CAP、CAS 等原始选项。 |
| Airspeed type · 单位控制 | 速度类型 | CAS 显示为“表速”，GS 显示为“地速”。任务列表中的 CAS 保留原文。 |

“靶眼”见 [DCS F-16C 中文指南](https://www.digitalcombatsimulator.com/upload/iblock/d0b/9qsgymugtvx7uz53iq717h82uddn8c5b/DCS_F-16C_Early_Access_Guide_CN.pdf#page=75)。“牛眼点”和“锚点”见[社区中文指南](https://developer.cloud.tencent.com/news/740749)。本表优先采用与 DCS 中文界面和玩家习惯相符的表达，Olympus 特有概念为拟译。

## GM 对局设置

[面板原文](../frontend/react/src/ui/panels/gamemastermenu.tsx) · [单位筛选逻辑](../frontend/react/src/unit/databases/unitdatabase.ts)

| 英文 | 建议显示 | 说明 |
| --- | --- | --- |
| Game Master options | 游戏管理员设置 |  |
| Game Master menu | 游戏管理员菜单 |  |
| Options: | 选项 |  |
| Restrict unit spawns | 限制单位部署 |  |
| Restrict spawns to coalition | 按阵营限制可部署的单位 | 筛选单位所属阵营。未指定阵营的单位仍可选。 |
| SETUP ends in {time} | 部署阶段剩余时间 {time} | 保留原倒计时格式。 |
| SETUP ended, restrictions active | 部署阶段已结束，部署限制已生效 |  |
| Allow {era} units | 允许部署{era}单位 | 例如“允许部署冷战中期单位”。 |
| WW2 | 二战 |  |
| Early Cold War | 冷战早期 |  |
| Mid Cold War | 冷战中期 |  |
| Late Cold War | 冷战后期 |  |
| Modern | 现代 |  |
| Red spawn points | 红方部署点数 |  |
| Apply | 应用 |  |
| Unit spawns are restricted. During the SETUP phase, commanders can spawn units according to the settings below. After the SETUP phase ends, ground/navy units and air spawns are disabled, and commanders can spawn aircraft/helicopters only from airfields. | 已启用部署限制。部署阶段内，指挥官可按以下设置部署单位。阶段结束后，指挥官不能再部署地面单位和舰艇，也不能直接在空中生成飞机。固定翼和直升机只能从机场出发。 | “air spawns”特指直接在空中生成。 |
| Unit spawns are NOT restricted, therefore no setup time is enforced and commanders can spawn units as desired. Only unit detection is enforced. | 部署不受限制。指挥官可以随时自由部署单位，但仍然只能看到已发现的敌方单位。 | 原文中的 setup time 指部署阶段的时限。 |

## 登录、导航与运行状态

[登录](../frontend/react/src/ui/modals/loginmodal.tsx) · [顶栏](../frontend/react/src/ui/panels/header.tsx) · [主菜单](../frontend/react/src/ui/panels/mainmenu.tsx) · [连接状态](../frontend/react/src/ui/ui.tsx)

| 英文 | 建议显示 | 说明 |
| --- | --- | --- |
| Login by role | 按角色登录 |  |
| Login by name | 按用户名登录 |  |
| Choose your role | 选择角色 |  |
| Blue commander | 蓝方指挥官 |  |
| Red commander | 红方指挥官 |  |
| Username | 用户名 |  |
| Password | 密码 |  |
| Enter username | 请输入用户名 |  |
| Enter password | 请输入密码 |  |
| Login | 登录 |  |
| Continue | 继续 |  |
| Back | 返回 |  |
| Establishing connection | 正在连接 |  |
| Connection lost | 连接已断开 |  |
| Trying to connect to the server, please wait... | 正在连接服务器，请稍候…… |  |
| Loading... | 正在加载…… |  |
| Server disconnected | 与服务器的连接已断开 |  |
| Server paused | 服务器已暂停 |  |
| View paused | 画面更新已暂停 | 与服务器暂停区分。 |
| View unpaused | 画面已恢复更新 |  |
| Elapsed time: | 已运行时间 |  |
| Mission local time: | 任务当地时间 |  |
| Framerate | 帧率 |  |
| Main Menu | 主菜单 |  |
| View User Guide | 查看用户指南 |  |
| Open Quick Start Guide | 打开快速入门指南 |  |
| Export to file | 导出到文件 |  |
| Import from file | 从文件导入 |  |
| Import image overlay | 导入地图叠加图像 |  |
| Lock/unlock protected units | 锁定或解锁受保护的单位 |  |
| Enable/disable audio | 开启或关闭音频 |  |
| Hide/Show mission drawings | 显示或隐藏任务绘图 |  |
| Hide/Show mission Navpoints | 显示或隐藏任务导航点 |  |
| Activate/deactivate camera plugin | 启用或停用视角插件 |  |
| Hide/show Game Master menu | 隐藏/显示游戏管理员菜单 |  |

## 部署、机场与挂载

[部署菜单](../frontend/react/src/ui/panels/spawnmenu.tsx) · [单位设置](../frontend/react/src/ui/panels/unitspawnmenu.tsx) · [机场](../frontend/react/src/ui/panels/airbasemenu.tsx) · [挂载向导](../frontend/react/src/ui/panels/components/weaponswizard.tsx)

| 英文 | 建议显示 | 说明 |
| --- | --- | --- |
| Spawn menu | 单位部署 |  |
| Search unit | 搜索单位 |  |
| Aircraft | 固定翼 | 单位部署和机场菜单。 |
| Show aircraft units | 显示固定翼 | 此处直升机单列。 |
| Show helicopter units | 显示直升机 |  |
| Show air defence units | 显示防空单位 |  |
| SAM Site | 防空导弹阵地 | 部署菜单标题和单位筛选项使用同一译名。 |
| SAM Site Parts | 防空阵地组件 |  |
| Radar (EWR) | 预警雷达 |  |
| Show ground units | 显示地面单位 |  |
| Show navy units | 显示舰艇 |  |
| Atconveyor | 运送者号 | 仅用于舰艇类型筛选和标签，保留完整舰名。 |
| CHAP_Project22160_TorM2KM | 22160 道尔 | 保留项目编号，区分未搭载道尔的型号。 |
| Essex | 埃塞克斯 | 仅用于舰艇类型筛选和标签，保留完整舰名。 |
| Show starred spanws | 显示收藏的部署 | 原文拼写为 spanws。 |
| No results | 无匹配结果 |  |
| Not available in this mode | 当前模式下不可用 |  |
| Unit name and short description | 单位名称和简介 | 名称原样显示。 |
| Quick access | 快捷栏 |  |
| Quick access name | 快捷栏显示名称 |  |
| Add this spawn to quick access | 将此部署方案添加到快捷栏 |  |
| Spawn properties | 部署参数 |  |
| Coalition: | 阵营 |  |
| BLUE | 蓝方 |  |
| NEUTRAL | 中立 |  |
| RED | 红方 |  |
| Units: | 单位数量 |  |
| Spawn heading | 初始朝向 | 也用于地面单位。 |
| Drag to change | 拖动调整 |  |
| Altitude | 高度 |  |
| Altitude type | 高度类型 | ASL 显示为“海拔”，AGL 显示为“离地”。 |
| Speed | 速度 |  |
| Skill | 技术水平 |  |
| Livery | 涂装 | 具体涂装名称保留原文。 |
| Loadout | 挂载 |  |
| Loadout description | 挂载说明 |  |
| Loadout wizard | 挂载向导 |  |
| Loadout Name | 挂载方案 |  |
| Loadout Role | 适用任务 |  |
| Reset selection | 重置选择 |  |
| Only fill empty pylons | 仅填充空挂点 |  |
| No pylons selected | 未选择挂点 |  |
| Advanced options | 高级选项 |  |
| Unit summary | 单位概览 |  |
| Airbase menu | 机场菜单 |  |
| ICAO name | ICAO 代码 |  |
| Elevation | 海拔 |  |
| Spawn units at airbase | 在机场部署单位 |  |
| Smoke color | 烟雾颜色 |  |
| Spawn | 生成 | 仅用于特效面板。 |

## 任务类型（Role）

[部署菜单](../frontend/react/src/ui/panels/unitspawnmenu.tsx)按所选机型的挂载筛选任务。下表汇总了[固定翼](../databases/units/aircraftdatabase.json)和[直升机](../databases/units/helicopterdatabase.json)数据库中的 13 个任务选项，以及[挂载向导](../frontend/react/src/ui/modals/loadoutwizardmodal.tsx)默认填写的 `Custom`。具体机型只显示其中一部分。

| 英文原值 | 建议显示 | 中文含义或审阅说明 |
| --- | --- | --- |
| AWACS | 预警机 | 空中预警与指挥 |
| CAP | CAP | 战斗空中巡逻 |
| CAS | CAS | 近距空中支援。此处为任务缩写，与速度选项中的 CAS 含义不同。 |
| FAC-A | FAC-A | 前进空中管制员（机载） |
| SEAD | SEAD | 压制敌方防空 |
| Antiship Strike | 反舰 |  |
| Escort | 护航 |  |
| Reconnaissance | 侦察 |  |
| Runway Attack | 攻击跑道 |  |
| Strike | 对地打击 | 与单列的反舰攻击、攻击跑道区分。 |
| Tanker | 加油机 | 指担任加油机的角色，区别于前往加油机受油的指令。 |
| Transport | 运输 |  |
| No task | 无任务 | 在任务下拉列表中保留此选项。 |
| Custom | 自定义 | 玩家自行填写的其他任务名原样显示。 |

建议仅翻译界面显示文字。挂载筛选和保存仍使用英文原值，避免影响已有挂载。缩写的中文含义仅供审阅，术语可参考 [DCS 中文更新日志](https://www.digitalcombatsimulator.com/cn/news/changelog/release/?PAGEN_1=3&PAGEN_2=3)。

## 单位选择、控制与右键菜单

[单位控制面板](../frontend/react/src/ui/panels/unitcontrolmenu.tsx) · [右键操作与提示](../frontend/react/src/constants/constants.ts) · [队形](../frontend/react/src/ui/panels/formationmenu.tsx)

| 英文 | 建议显示 | 说明 |
| --- | --- | --- |
| Unit selection tool | 单位选择工具 |  |
| Unit control tool | 单位控制工具 |  |
| Control mode | 控制方式 |  |
| Human | 玩家操控 |  |
| Olympus controlled | 由 Olympus 控制 |  |
| From DCS mission | 来自 DCS 任务 | 强调来源。 |
| Under DCS control | 由 DCS 控制 | 强调当前控制权。 |
| Types and coalitions | 类型与阵营 |  |
| Select units | 选择单位 |  |
| Click: keep as only selection | 单击仅选择此单位 |  |
| Set destination | 设置目的地 | 替换当前指令。 |
| Create route | 规划路线 | 逐点追加。 |
| Center map | 居中并跟随 | 地图视角跟随单位。 |
| Follow unit | 跟随单位 | 单位跟随另一单位。 |
| Clone unit | 复制单位 |  |
| Delete unit | 删除单位 | 直接移除。 |
| Explode unit | 引爆单位 | 与删除分开，保留原有警告。 |
| Land | 机场降落 |  |
| Land at location | 定点降落 |  |
| Refuel at tanker | 空中加油 |  |
| Set AWACS reference | 设为预警机参考 |  |
| Rules of engagement | 交战规则 | 若原文只写 ROE，保留 ROE。 |
| Hold fire | 禁止开火 |  |
| Return fire | 仅还击 |  |
| Return fire: The unit will not fire unless fired upon | 仅还击，遭到攻击后才开火 | 交战规则提示。 |
| Fire on target: The unit will not fire unless fired upon or ordered to do so | 指令开火，仅在遭到攻击或收到命令时开火 | 交战规则提示。 |
| Alarm State | 警戒状态 |  |
| Threat reaction | 威胁反应 |  |
| Reaction to threat | 威胁反应 |  |
| Radar and ECM | 雷达与 ECM |  |
| Scenic AAA mode | 高射炮气氛组模式 |  |
| Miss on purpose mode | 故意打偏模式 |  |
| Operate as | 扮演阵营 | 中立单位在场景演出中扮演的阵营。 |
| Follow roads | 沿道路行驶 |  |
| Unit active | 单位已激活 |  |
| Radio settings | 无线电设置 |  |
| Callsign | 呼号 | 保留呼号本身。 |
| Radio frequency | 无线电频率 |  |
| Formation menu | 编队设置 |  |
| Formation type presets | 预设队形 |  |
| Loose | 松散 |  |
| Tight | 密集 |  |
| Show units vertical offset | 显示单位高度差 |  |
| Select units of this hotgroup | 选中此快捷编组中的单位 |  |
| Groups can only be created from units of the same category | 只有同类单位才能编为一组 |  |
| {count} units copied | 已复制 {count} 个单位 |  |

## 地图、绘图与偏好设置

[地图工具](../frontend/react/src/ui/panels/maptoolbar.tsx) · [绘图](../frontend/react/src/ui/panels/drawingmenu.tsx) · [设置](../frontend/react/src/ui/panels/optionsmenu.tsx) · [标牌数据](../frontend/react/src/unit/unit.ts)

| 英文 | 建议显示 | 说明 |
| --- | --- | --- |
| Zoom map in | 放大地图 |  |
| Zoom map out | 缩小地图 |  |
| Box selection | 框选 |  |
| Copy selected units | 复制所选单位 |  |
| Paste copied units | 粘贴单位 |  |
| Enter measure mode | 进入测量模式 |  |
| Clear all measures | 清除所有测量标记 |  |
| Copy last click | 复制上次点击 | 右下角坐标面板按钮。 |
| Mission drawings | 任务绘图 |  |
| Draw | 绘图 |  |
| Add polygon | 添加多边形 |  |
| Add circle | 添加圆形 |  |
| Navpoints | 导航点 | 与单位路线上的航路点区分。 |
| Area label | 区域标签 |  |
| Automatic IADS generation | 自动生成 IADS |  |
| User preferences | 用户偏好 |  |
| Key bindings | 按键绑定 |  |
| Map options | 地图设置 |  |
| Show unit labels | 显示单位标签 |  |
| Show unit Mission Editor callsigns | 显示任务编辑器中设置的呼号 |  |
| Show threat rings | 显示威胁范围 |  |
| Show detection rings | 显示探测范围 |  |
| Show temporary engagement rings | 显示临时交战范围 |  |
| Show detection lines | 显示探测连线 |  |
| Show unit targets | 显示单位目标 |  |
| Hide short range rings | 隐藏短程范围 |  |
| Hide group members | 隐藏组内成员 |  |
| Show minimap | 显示小地图 |  |
| Coalition of unit bullseye info | 单位信息靶眼阵营 | 选择参考点所属阵营。 |
| Flight level | 飞行高度层 |  |
| Ground speed (knots) | 地速（节） |  |
| Fuel state (% of internal) | 剩余燃油（内油容量百分比） |  |
| Reset all settings | 重置所有设置 |  |
| Admin password | 系统管理员密码 | 与游戏管理员（GM）区分。 |
| Open advanced settings menu | 打开高级设置 |  |

## 音频与通用操作

[音频](../frontend/react/src/ui/panels/audiomenu.tsx) · [电台](../frontend/react/src/ui/panels/radiossummarypanel.tsx) · [网页内帮助](../frontend/react/src/ui/modals/trainingmodal.tsx)

| 英文 | 建议显示 | 说明 |
| --- | --- | --- |
| Audio menu | 音频设置 |  |
| Connected clients | 已连接的客户端 |  |
| Radio coalition | 电台所属阵营 |  |
| Input | 输入 |  |
| Output | 输出 |  |
| Audio sources | 音源 |  |
| Add audio source | 添加音源 |  |
| Radios | 电台 |  |
| Add radio | 添加电台 |  |
| Unit loudspeakers | 单位扬声器 |  |
| Click to talk | 点击通话 |  |
| Click to talk, lights up when receiving | 点击通话，收到信号时亮起 |  |
| Play file / Text to speech | 播放文件 / 文字转语音 |  |
| Loop | 循环播放 |  |
| Save | 保存 |  |
| Load | 载入 | 服务器性能面板中的 Load 译为“负载”。 |
| Cancel | 取消 |  |
| Warning | 警告 |  |
| Don't show this warning again | 不再显示此警告 |  |
| Previous | 上一页 |  |
| Next | 下一页 |  |
| Finish | 完成 |  |

## 缩写与保留原文的内容

- 界面中 AWACS 译为“预警机”，AAA 译为“高射炮”。高度选项用“海拔 / 离地”，速度选项用“表速 / 地速”。单位与模板名称、地图简称和搜索方式保持原样。[单位与编组模板译名](zh-CN-unit-names-review.md)单独存档，暂不启用。
- 保留 CAP、CAS（任务）、FAC-A、SEAD、JTAC、AAR、RTB、BRAA、ROE、SAM、IADS、ECM、TACAN、ILS、MGRS 等缩写。Fox 1/2/3 等通话用语保留原样。
- 呼号、机场名、任务作者命名的绘图和导航点，以及玩家输入的文本保持不变。
- 保留 ft、NM、AM、FM，以及 Ctrl、Alt、Shift 等实际键名。
- DCS、Olympus、DCS-SRS 等产品名保持原样。登录角色值、地图选项键名、任务数据和导入导出字段也保持不变。
