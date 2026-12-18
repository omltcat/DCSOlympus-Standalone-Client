# DCS Olympus 单位与编组模板译名（暂不启用）

此表仅供后续审阅。[网页汉化](zh-CN-frontend-review.md)保留原有名称、简称和搜索方式。

## 单位与编组模板名称

| 名称 | 示例 | 翻译时如何处理 |
| --- | --- | --- |
| 单位类型或模板键名（`name`） | `A-10C_2`、`Hawk SAM Battery` | 保留原值。[部署菜单](../frontend/react/src/ui/panels/unitspawnmenu.tsx#L126)将它作为 `unitType` 发送。[生成脚本](../scripts/lua/backend/OlympusCommand.lua#L844)按原名查找编组模板，并用模板中各成员的型号生成单位。 |
| 单位与模板的显示名称（`label`）和简称（`shortLabel`） | `A-10C Warthog 2`、`A10` | 网页按数据库键名查找下表译名，地图简称保持原样。建议[部署搜索](../frontend/react/src/ui/panels/spawnmenu.tsx#L108)同时匹配原显示名和译名。 |
| DCS 编组名和单位名 | `Olympus-42`、`Olympus-42-1` | 保留原文。新部署的编组和单位由[生成脚本](../scripts/lua/backend/OlympusCommand.lua#L724)单独命名。已有任务中的名称也保持不变。 |

## 单位显示名称审阅表

共 572 条单位记录，其中 385 条已启用，187 条未启用。另列 8 个仅见于 Lua 的编组模板。各分类按数据库顺序列出，启用状态取自本仓库的 `enabled` 字段。实际菜单还会按阵营、年代和部署点数筛选。

- 左侧保留型号、北约代号或英文名称，右侧优先采用中文玩家熟悉的名称。没有固定绰号的车辆、设施和人员使用中文类别或用途。原名相同的记录按键名区分。
- “待核”表示原始字段有冲突，或中文名称、具体型号仍需对照游戏确认。审阅备注不显示在菜单中。以下是拟译，未逐条与游戏内简体中文资源比对。
- [固定翼](#固定翼) · [直升机](#直升机) · [地面单位](#地面单位) · [舰船](#舰船) · [其他编组模板](#其他编组模板)

### 固定翼

[固定翼数据库](../databases/units/aircraftdatabase.json)共 140 条。译名参考 DCS 中文版的[疣猪与黑鲨](https://www.digitalcombatsimulator.com/cn/shop/modules/?PAGEN_1=7)、[雷](https://www.digitalcombatsimulator.com/cn/products/planes/viggen/)、[C-101](https://www.digitalcombatsimulator.com/cn/products/planes/aviojet/?PAGEN_1=2)、[海盗](https://www.digitalcombatsimulator.com/cn/shop/modules/corsair/)和[超级大力神](https://www.digitalcombatsimulator.com/cn/products/helicopters/c-130j/)。

| 数据库键名 | 原显示名 | 建议显示 | 启用 | 审阅备注 |
| --- | --- | --- | --- | --- |
| `A-10C_2` | A-10C Warthog 2 | A-10C 疣猪2 | 是 |  |
| `A-20G` | A-20G Havoc | A-20G  | 是 |  |
| `A-50` | A-50 Mainstay | A-50 | 是 |  |
| `KJ-2000` | KJ-2000 | 空警-2000 | 是 |  |
| `AJS37` | AJS37 Viggen | AJS-37 雷 | 是 |  |
| `AV8BNA` | AV8BNA Harrier | AV-8B NA 鹞式 | 是 |  |
| `An-26B` | An-26B Curl | An-26B | 是 |  |
| `An-30M` | An-30M Clank | An-30M | 是 |  |
| `B-1B` | B-1B Lancer | B-1B 枪骑兵 | 是 |  |
| `B-52H` | B-52H Stratofortress | B-52H 同温层堡垒 | 是 |  |
| `Bf-109K-4` | Bf-109K-4 | Bf 109 K-4 | 是 |  |
| `C-101CC` | C-101CC | C-101CC | 是 |  |
| `C-130` | C-130 Hercules | C-130 大力神 | 否 |  |
| `C-17A` | C-17A Globemaster | C-17A 环球霸王 | 是 |  |
| `E-2C` | E-2D Hawkeye | E-2D 鹰眼 | 是 | 待核，键名为 E-2C，暂按原显示名保留 E-2D。 |
| `E-3A` | E-3A Sentry | E-3A 望楼 | 是 |  |
| `F-117A` | F-117A Nighthawk | F-117A 夜鹰 | 是 |  |
| `F-14A-135-GR` | F-14A-135-GR Tomcat | F-14A-135-GR 雄猫 | 是 |  |
| `F-14B` | F-14B Tomcat | F-14B 雄猫 | 是 |  |
| `F-15C` | F-15C Eagle | F-15C 鹰 | 是 |  |
| `F-16C_50` | F-16C Viper | F-16C 蝰蛇 | 是 |  |
| `F-4E` | F-4E Phantom II | F-4E 鬼怪II | 否 |  |
| `F-5E-3` | F-5E Tiger | F-5E-3 虎II | 是 |  |
| `F-86F Sabre` | F-86F Sabre | F-86F 佩刀 | 是 |  |
| `FA-18C_hornet` | F/A-18C | F/A-18C 大黄蜂 | 是 |  |
| `FW-190A8` | FW-190A8 Würger | Fw 190 A-8 伯劳鸟 | 是 |  |
| `FW-190D9` | FW-190D9 Dora | Fw 190 D-9 多拉 | 是 |  |
| `H-6J` | H-6 J Badger | 轰-6J | 是 |  |
| `I-16` | I-16 | I-16 | 是 |  |
| `IL-76MD` | IL-76MD Candid | Il-76MD | 是 |  |
| `IL-78M` | IL-78M Midas | Il-78M 加油机 | 是 |  |
| `J-11A` | J-11A Flaming Dragon | 歼-11A | 是 |  |
| `JF-17` | JF-17 Thunder | JF-17 枭龙 | 是 |  |
| `KC-135` | KC-135 Stratotanker | KC-135 硬管加油机 | 是 |  |
| `KC135MPRS` | KC-135 MPRS Stratotanker | KC-135 MPRS 软管加油机 | 是 |  |
| `L-39ZA` | L-39ZA | L-39ZA  | 是 |  |
| `M-2000C` | M-2000C Mirage | 幻影2000C  | 是 |  |
| `MB-339A` | MB-339A | MB-339A  | 是 |  |
| `MQ-9 Reaper` | MQ-9 Reaper | MQ-9 死神 | 是 |  |
| `MiG-15bis` | MiG-15 Fagot | MiG-15 | 是 |  |
| `MiG-19P` | MiG-19 Farmer | MiG-19P | 是 |  |
| `MiG-21Bis` | MiG-21 Fishbed | MiG-21 | 是 |  |
| `MiG-23MLD` | MiG-23 Flogger | MiG-23 | 是 |  |
| `MiG-25PD` | MiG-25PD Foxbat | MiG-25PD | 是 |  |
| `MiG-25RBT` | MiG-25RBT Foxbat | MiG-25RBT  | 是 |  |
| `MiG-27K` | MiG-27K Flogger-D | MiG-27K  | 是 |  |
| `MiG-29A` | MiG-29A Fulcrum | MiG-29A  | 否 |  |
| `MiG-29S` | MiG-29S Fulcrum | MiG-29S | 是 |  |
| `MiG-31` | MiG-31 Foxhound | MiG-31  | 是 |  |
| `Mirage-F1EE` | Mirage-F1EE | Mirage-F1EE | 是 |  |
| `MosquitoFBMkVI` | Mosquito FB MkVI | Mosquito FB MkVI 蚊式 | 是 |  |
| `P-47D-40` | P-47D Thunderbolt | P-47D 雷电 | 是 |  |
| `P-51D-30-NA` | P-51D Mustang | P-51D 野马 | 是 |  |
| `S-3B Tanker` | S-3B Tanker | S-3B 加油机 | 是 |  |
| `Su-17M4` | Su-17M4 Fitter | Su-17M4 | 是 |  |
| `Su-24M` | Su-24M Fencer | Su-24M  | 是 |  |
| `Su-25` | Su-25T Frogfoot | Su-25  | 否 | 待核，原显示名与 Su-25T 重复，按键名区分。 |
| `Su-25T` | Su-25T Frogfoot | Su-25T  | 是 |  |
| `Su-27` | Su-27 Flanker | Su-27  | 是 |  |
| `Su-30` | Su-30 Super Flanker | Su-30  | 是 |  |
| `Su-33` | Su-33 Navy Flanker | Su-33  | 是 |  |
| `Su-34` | Su-34 Hellduck | Su-34  | 是 |  |
| `Tornado GR4` | Tornado GR4 | Tornado GR4 狂风 | 是 |  |
| `Tornado IDS` | Tornado IDS | Tornado IDS 狂风 | 是 |  |
| `Tu-142` | Tu-142 Bear | Tu-142  | 是 |  |
| `Tu-160` | Tu-160 Blackjack | Tu-160  | 是 |  |
| `Tu-22M3` | Tu-22M3 Backfire | Tu-22M3  | 是 |  |
| `Tu-95MS` | Tu-95MS Bear | Tu-95MS  | 是 |  |
| `F-15ESE` | F-15E Strike Eagle | F-15ESE 攻击鹰 | 是 | 与下方 F-15E 共用原显示名。 |
| `F-14A` | F-14A Tomcat | F-14A 雄猫 | 否 |  |
| `Su-25TM` | SU-25TM | Su-25TM  | 否 |  |
| `Su-24MR` | Su-24MR Fencer | Su-24MR  | 否 |  |
| `S-3B` | S-3B | S-3B  | 否 |  |
| `Mirage 2000-5` | MIRAGE 2000-5 | 幻影2000-5 | 否 |  |
| `F-15E` | F-15E Strike Eagle | F-15E 攻击鹰 | 否 | 待核，“旧版”暂用于区分同名条目。 |
| `MiG-29G` | MiG-29G Fulcrum | MiG-29G 支点 | 否 |  |
| `F-16C bl.50` | F-16C Viper Block 50 | F-16C Block 50 战隼 | 否 |  |
| `F-16C bl.52d` | F-16C BL.52D | F-16C Block 52D 战隼 | 否 |  |
| `F-16A` | F-16A Viper | F-16A 战隼 | 否 |  |
| `F-16A MLU` | F-16A Viper MLU | F-16A MLU 战隼 | 否 |  |
| `RQ-1A Predator` | RQ-1A PREDATOR | RQ-1A 捕食者 | 否 |  |
| `Yak-40` | YAK-40 | Yak-40 雅克-40客机 | 否 |  |
| `SpitfireLFMkIX` | Spitfire Mk 9 | Spitfire LF Mk IX 喷火 | 是 |  |
| `SpitfireLFMkIXCW` | Spitfire Mk 9 CW | Spitfire LF Mk IX CW 截翼喷火 | 是 |  |
| `P-51D` | P-51D Mustang | P-51D 野马 | 否 |  |
| `P-47D-30` | P-47D-30 | P-47D-30 雷电 | 否 |  |
| `P-47D-30bl1` | P-47D-30 | P-47D-30 雷电（批次1） | 否 |  |
| `A-10A` | A-10A Warthog | A-10A 疣猪 | 否 |  |
| `A-10C` | A-10C Warthog | A-10C 疣猪 | 否 |  |
| `KC130` | KC-130 | KC-130 大力神加油机 | 是 |  |
| `C-101EB` | C-101EB | C-101EB 喷气教练机 | 否 |  |
| `WingLoong-I` | MQ-9 Reaper | Wing Loong I 翼龙一号 | 否 | 待核，原显示名和简称均指向 MQ-9，暂按键名译。 |
| `Christen Eagle II` | CHRISTEN EAGLE II | Christen Eagle II 克里斯滕鹰II | 否 |  |
| `F-5E` | F-5E | F-5E 虎II | 否 |  |
| `F/A-18A` | F/A-18A | F/A-18A 大黄蜂 | 否 |  |
| `F/A-18C` | F/A-18C | F/A-18C 大黄蜂（旧版） | 否 | 待核，“旧版”暂用于区分同名条目。 |
| `Hawk` | Hawk | Hawk 鹰式教练机 | 否 |  |
| `L-39C` | L-39C | L-39C 信天翁教练型 | 否 |  |
| `MB-339APAN` | MB-339APAN | MB-339A PAN 三色箭表演机 | 否 |  |
| `Mirage-F1C` | MIRAGE-F1C | Mirage F1C 幻影F1C | 否 |  |
| `Mirage-F1CE` | MIRAGE-F1CE | Mirage F1CE 幻影F1CE | 否 |  |
| `Mirage-F1M-EE` | MIRAGE-F1M-EE | Mirage F1M-EE 幻影F1M-EE | 否 |  |
| `Mirage-F1M-CE` | MIRAGE-F1M-CE | Mirage F1M-CE 幻影F1M-CE | 否 |  |
| `Mirage-F1C-200` | MIRAGE-F1C-200 | Mirage F1C-200 幻影F1C-200 | 否 |  |
| `Mirage-F1EH` | MIRAGE-F1EH | Mirage F1EH 幻影F1EH | 否 |  |
| `Mirage-F1CH` | MIRAGE-F1CH | Mirage F1CH 幻影F1CH | 否 |  |
| `Mirage-F1JA` | MIRAGE-F1JA | Mirage F1JA 幻影F1JA | 否 |  |
| `Mirage-F1CG` | MIRAGE-F1CG | Mirage F1CG 幻影F1CG | 否 |  |
| `Mirage-F1CZ` | MIRAGE-F1CZ | Mirage F1CZ 幻影F1CZ | 否 |  |
| `Mirage-F1CJ` | MIRAGE-F1CJ | Mirage F1CJ 幻影F1CJ | 否 |  |
| `Mirage-F1CK` | MIRAGE-F1CK | Mirage F1CK 幻影F1CK | 否 |  |
| `Mirage-F1EQ` | MIRAGE-F1EQ | Mirage F1EQ 幻影F1EQ | 否 |  |
| `Mirage-F1ED` | MIRAGE-F1ED | Mirage F1ED 幻影F1ED | 否 |  |
| `Mirage-F1EDA` | MIRAGE-F1EDA | Mirage F1EDA 幻影F1EDA | 否 |  |
| `Mirage-F1CR` | MIRAGE-F1CR | Mirage F1CR 幻影F1CR | 否 |  |
| `Mirage-F1CT` | MIRAGE-F1CT | Mirage F1CT 幻影F1CT | 否 |  |
| `Mirage-F1B` | MIRAGE-F1B | Mirage F1B 幻影F1B | 否 |  |
| `Mirage-F1BE` | MIRAGE-F1BE | Mirage F1BE 幻影F1BE | 否 |  |
| `Mirage-F1BQ` | MIRAGE-F1BQ | Mirage F1BQ 幻影F1BQ | 否 |  |
| `Mirage-F1BD` | MIRAGE-F1BD | Mirage F1BD 幻影F1BD | 否 |  |
| `Mirage-F1DDA` | MIRAGE-F1DDA | Mirage F1DDA 幻影F1DDA | 否 |  |
| `Yak-52` | YAK-52 | Yak-52 雅克-52教练机 | 否 |  |
| `B-17G` | B-17G Flying Fortress | B-17G 空中堡垒 | 否 |  |
| `Ju-88A4` | JU-88 A4 | Ju 88 A-4 容克轰炸机 | 否 |  |
| `C-47` | C-47 Dakota | C-47 达科他 | 否 |  |
| `TF-51D` | TF-51D | TF-51D 野马教练型 | 否 |  |
| `F-4E-45MC` | F-4E-45MC | F-4E-45MC 鬼怪II | 是 |  |
| `Falcon_Gyrocopter` | FALCON_GYROCOPTER | Falcon 猎鹰旋翼机 | 否 |  |
| `F-5E-3_FC` | F-5E-3 | F-5E-3 虎II（FC） | 否 |  |
| `F-86F_FC` | F-86F SABRE | F-86F 佩刀（FC） | 否 |  |
| `MiG-15bis_FC` | MIG-15BIS | MiG-15bis 米格-15比斯（FC） | 否 |  |
| `Mirage-F1AD` | MIRAGE-F1AD | Mirage F1AD 幻影F1AD | 否 |  |
| `Mirage-F1AZ` | MIRAGE-F1AZ | Mirage F1AZ 幻影F1AZ | 否 |  |
| `F4U-1D` | F4U-1D | F4U-1D 海盗 | 否 |  |
| `F4U-1D_CW` | F4U-1D_CW | F4U-1D CW 截翼海盗 | 否 | 待核，CW 暂按截翼型理解。 |
| `MiG-29 Fulcrum` | MiG-29 | MiG-29 支点 | 是 |  |
| `C-130J-30` | C-130J-30 | C-130J-30 超级大力神 | 是 |  |
| `QF-4E` | QF-4E | QF-4E 鬼怪靶机 | 是 |  |
| `F-14A-135-GR-Early` | F-14A-135-GR Early | F-14A-135-GR 雄猫早期型 | 是 |  |
| `A6E` | A-6E | A-6E 入侵者 | 是 |  |

### 直升机

[直升机数据库](../databases/units/helicopterdatabase.json)共 25 条。

| 数据库键名 | 原显示名 | 建议显示 | 启用 | 审阅备注 |
| --- | --- | --- | --- | --- |
| `AH-1W` | AH-1W Cobra | AH-1W 超级眼镜蛇 | 是 |  |
| `AH-64D_BLK_II` | AH-64D Apache | AH-64D 阿帕奇 Block II | 是 |  |
| `Ka-50_3` | Ka-50 Hokum A | Ka-50 黑鲨3 | 是 |  |
| `Mi-24P` | Mi-24P Hind | Mi-24P 雌鹿 | 是 |  |
| `Mi-26` | Mi-26 Halo | Mi-26 光环 | 是 |  |
| `Mi-28N` | Mi-28N Havoc | Mi-28N 暗夜猎手 | 是 |  |
| `Mi-8MT` | Mi-8MT Hip | Mi-8MT 河马 | 是 |  |
| `SA342L` | SA342L Gazelle | SA342L 小羚羊 | 是 |  |
| `SA342M` | SA342M Gazelle | SA342M 小羚羊 | 是 |  |
| `SA342Mistral` | SA342 Mistral Gazelle | SA342 小羚羊（西北风） | 是 |  |
| `SH-60B` | SH-60B Seahawk | SH-60B 海鹰 | 是 |  |
| `UH-1H` | UH-1H Huey | UH-1H 休伊 | 是 |  |
| `UH-60A` | UH-60A Blackhawk | UH-60A 黑鹰 | 是 |  |
| `Mi-24V` | MI-24V | Mi-24V 雌鹿 | 否 |  |
| `Ka-27` | KA-27 | Ka-27 卡-27反潜直升机 | 否 |  |
| `CH-53E` | CH-53E | CH-53E 超级种马 | 是 |  |
| `CH-47D` | CH-47D Chinook | CH-47D 支奴干 | 是 |  |
| `SH-3W` | SH-3W Sea King | SH-3W 海王 | 是 |  |
| `AH-64A` | AH-64A | AH-64A 阿帕奇 | 否 |  |
| `AH-64D` | AH-64D | AH-64D 阿帕奇 | 否 |  |
| `OH-58D` | OH-58D | OH-58D 基奥瓦勇士 | 是 |  |
| `Ka-50` | KA-50 | Ka-50 黑鲨 | 否 |  |
| `SA342Minigun` | SA342 Minigun Gazelle | SA342 小羚羊（迷你炮） | 否 |  |
| `OH58D` | OH58D | OH58D 基奥瓦勇士 | 否 | 与 OH-58D 键名不同，保留原拼写。 |
| `CH-47Fbl1` | CH-47F | CH-47F 支奴干 Block I | 否 |  |

### 地面单位

[地面单位数据库](../databases/units/groundunitdatabase.json)共 351 条，含 8 个编组模板。整套防空系统用“阵地”，单独部件标明设备名称。参考《战争雷霆》中文资料中的[通古斯卡、道尔与铠甲](https://warthunder.com/zh/news/918-%E5%BC%80%E5%8F%91-%E6%9D%A5%E8%87%AA%E5%BC%80%E5%8F%91%E8%80%85%E7%9A%84%E5%9B%9E%E5%A4%8D-%E5%A4%A9%E7%A9%BA%E5%8D%AB%E5%A3%AB-%E9%87%8D%E5%A4%A7%E6%9B%B4%E6%96%B0%E7%8E%A9%E5%AE%B6%E9%97%AE%E9%A2%98%E8%A7%A3%E7%AD%94-zh)、[谢尔曼与萤火虫](https://warthunder.com/zh/news/2726-te-shu-shang-dian-bo-lan-wu-zhuang-bu-dui-ji-nian-ri-er-zhan-bo-lan-meng-jun-zai-ju-xian-shi-fan-shou-zh)和[T-90M](https://warthunder.com/zh/devblog/current/1312)。

| 数据库键名 | 原显示名 | 建议显示 | 启用 | 审阅备注 |
| --- | --- | --- | --- | --- |
| `1L13 EWR` | Box Spring 1L13 EWR | 1L13 远程预警雷达 | 是 |  |
| `2B11 mortar` | 2B11 mortar | 2B11 迫击炮 | 是 |  |
| `2S6 Tunguska` | SA-19 Tunguska | SA-19 通古斯卡 | 是 |  |
| `55G6 EWR` | Tall Rack 55G6 EWR | 55G6 天空预警雷达 | 是 |  |
| `5p73 s-125 ln` | SA-3 Launcher | SA-3 S-125发射架 | 是 |  |
| `AAV7` | AAV7 | AAV7 两栖突击车 | 是 |  |
| `ATMZ-5` | ATMZ-5 | ATMZ-5 加油车 | 是 |  |
| `ATZ-10` | ATZ-10 | ATZ-10 加油车 | 是 |  |
| `BMD-1` | BMD-1 | BMD-1 空降战车 | 是 |  |
| `BMP-1` | BMP-1 | BMP-1 步兵战车 | 是 |  |
| `BMP-2` | BMP-2 | BMP-2 步兵战车 | 是 |  |
| `BMP-3` | BMP-3 | BMP-3 步兵战车 | 是 |  |
| `BRDM-2` | BRDM-2 | BRDM-2 装甲侦察车 | 是 |  |
| `BTR-80` | BTR-80 | BTR-80 装甲输送车 | 是 |  |
| `BTR_D` | BTR_D | BTR-D 空降装甲输送车 | 是 |  |
| `Bunker` | Bunker | Bunker 碉堡 | 否 |  |
| `Challenger2` | Challenger 2 | Challenger 2 挑战者2 | 是 |  |
| `Cobra` | Otokar Cobra | Otokar Cobra 眼镜蛇装甲车 | 是 |  |
| `Dog Ear radar` | SA-13 Dog Ear | SA-13 犬耳雷达 | 是 |  |
| `GAZ-3307` | GAZ-3307 | GAZ-3307 嘎斯卡车 | 是 |  |
| `GAZ-3308` | GAZ-3308 | GAZ-3308 嘎斯卡车 | 是 |  |
| `GAZ-66` | GAZ-66 | GAZ-66 嘎斯卡车 | 是 |  |
| `Gepard` | Gepard | Gepard 猎豹自行高射炮 | 是 |  |
| `Grad-URAL` | BM-21 Grad | BM-21 冰雹火箭炮 | 是 |  |
| `HEMTT TFFT` | HEMTT TFFT | HEMTT TFFT 消防车 | 是 |  |
| `Hawk SAM Battery` | Hawk SAM Battery | Hawk 霍克阵地 | 是 |  |
| `Hawk cwar` | Hawk Continous Wave Acquisition Radar | Hawk 霍克连续波搜索雷达 | 是 |  |
| `Hawk ln` | Hawk Launcher | Hawk 霍克发射架 | 是 |  |
| `Hawk pcp` | Hawk Platoon Command Post | Hawk 霍克排指挥所 | 是 |  |
| `Hawk sr` | Hawk Search Radar | Hawk 霍克搜索雷达 | 是 |  |
| `Hawk tr` | Hawk Track Radar | Hawk 霍克跟踪雷达 | 是 |  |
| `Hummer` | HMMWV Unarmed | HMMWV 悍马（无武装） | 是 |  |
| `IKARUS Bus` | IKARUS Bus | Ikarus 伊卡洛斯客车 | 是 |  |
| `Igla manpad INS` | SA-18 Igla | SA-18 针式射手（非正规军） | 是 |  |
| `Infantry AK` | AK-74 (Type 1) | AK-74 步兵（1型） | 是 |  |
| `KAMAZ Truck` | KAMAZ Truck | KamAZ 卡玛兹卡车 | 是 |  |
| `Kub 1S91 str` | SA-6 Straight flush | SA-6 立方搜索跟踪雷达 | 是 |  |
| `Kub 2P25 ln` | SA-6 Launcher | SA-6 立方发射车 | 是 |  |
| `LAV-25` | LAV-25 IFV | LAV-25 轻型装甲车 | 是 |  |
| `LAZ Bus` | LAZ Bus | LAZ 利沃夫客车 | 是 |  |
| `Leclerc` | Leclerc | Leclerc 勒克莱尔 | 是 |  |
| `Leopard-2` | Leopard-2 | Leopard 2 豹2 | 是 |  |
| `Leopard1A3` | Leopard1A3 | Leopard 1A3 豹1A3 | 是 |  |
| `M 818` | M 818 | M818 牵引车 | 是 |  |
| `M-1 Abrams` | M-1 Abrams | M1 艾布拉姆斯 | 是 |  |
| `M-109` | M-109 Paladin | M109 帕拉丁自行榴弹炮 | 是 |  |
| `M-113` | M-113 | M113 装甲输送车 | 是 |  |
| `M-2 Bradley` | M-2A2 Bradley IFV | M2A2 布雷德利步兵战车 | 是 |  |
| `M-60` | M-60 | M60 巴顿 | 是 |  |
| `M1043 HMMWV Armament` | HMMWV .50 cal | HMMWV 悍马（12.7毫米机枪） | 是 |  |
| `M1045 HMMWV TOW` | HMMWV TOW | HMMWV 悍马（陶式） | 是 |  |
| `M1097 Avenger` | M1097 Avenger | M1097 复仇者 | 是 |  |
| `M1126 Stryker ICV` | Stryker MG | M1126 斯特赖克机枪车 | 是 |  |
| `M1128 Stryker MGS` | M1128 Stryker MGS | M1128 斯特赖克机动火炮车 | 是 |  |
| `M1134 Stryker ATGM` | Stryker ATGM | M1134 斯特赖克反坦克导弹车 | 是 |  |
| `M48 Chaparral` | M48 Chaparral | M48 小槲树 | 是 |  |
| `M6 Linebacker` | M6 Linebacker | M6 后卫 | 是 |  |
| `M978 HEMTT Tanker` | M978 HEMTT Tanker | M978 HEMTT 加油车 | 是 |  |
| `MAZ-6303` | MAZ-6303 | MAZ-6303 玛兹卡车 | 是 |  |
| `MCV-80` | Warrior IFV MCV-80 | MCV-80 武士步兵战车 | 是 |  |
| `MLRS` | M270 | M270 多管火箭炮 | 是 |  |
| `MTLB` | MT-LB | MT-LB 履带式装甲输送车 | 是 |  |
| `Marder` | Marder IFV | Marder 黄鼠狼步兵战车 | 是 |  |
| `Osa 9A33 ln` | SA-8 Launcher | SA-8 黄蜂发射车 | 是 |  |
| `Paratrooper AKS-74` | AKS-74 | AKS-74 伞兵 | 是 |  |
| `Paratrooper RPG-16` | RPG-16 | RPG-16 伞兵 | 是 |  |
| `Patriot AMG` | Patriot Antenna Mast Group | Patriot 爱国者天线桅杆组 | 是 |  |
| `Patriot ECS` | Patriot Engagement Control Station | Patriot 爱国者交战控制站 | 是 |  |
| `Patriot EPP` | Patriot Electric Power Plant | Patriot 爱国者电源车 | 是 |  |
| `Patriot cp` | Patriot Command Post | Patriot 爱国者指挥所 | 是 |  |
| `Patriot ln` | Patriot Launcher | Patriot 爱国者发射车 | 是 |  |
| `Patriot site` | Patriot SAM Battery | Patriot 爱国者阵地 | 是 |  |
| `Patriot str` | Patriot Search/Track Radar | Patriot 爱国者搜索跟踪雷达 | 是 |  |
| `Predator GCS` | Predator GCS | Predator 捕食者地面控制站 | 是 |  |
| `Predator TrojanSpirit` | Predator TrojanSpirit | Predator 捕食者卫星通信站 | 是 |  |
| `RLS_19J6` | SA-5 Thin Shield | SA-5 S-200搜索雷达（19J6） | 是 | 原文为 Thin Shield，按键名标注型号。 |
| `RPC_5N62V` | SA-5 Square Pair | SA-5 S-200照射雷达（5N62V） | 是 |  |
| `Roland ADS` | Roland ADS | Roland 罗兰防空系统 | 是 |  |
| `Roland Radar` | Roland Search Radar | Roland 罗兰搜索雷达 | 是 |  |
| `S-200_Launcher` | SA-5 Launcher | SA-5 S-200发射架 | 是 |  |
| `S-300PS 40B6M tr` | SA-10 Tin Shield | SA-10 S-300跟踪雷达（40B6M） | 是 | 待核，原标签为 Tin Shield，键名标记为跟踪雷达。 |
| `S-300PS 40B6MD sr` | SA-10 Clam Shell | SA-10 S-300低空搜索雷达（40B6MD） | 是 |  |
| `S-300PS 54K6 cp` | SA-10 Command Post | SA-10 S-300指挥所（54K6） | 是 |  |
| `S-300PS 5P85C ln` | SA-10 Launcher | SA-10 S-300发射车（5P85C） | 是 |  |
| `S-300PS 5P85D ln` | SA-10 Launcher | SA-10 S-300发射车（5P85D） | 是 |  |
| `S-300PS 64H6E sr` | SA-10 Big Bird | SA-10 S-300大鸟雷达（64H6E） | 是 |  |
| `SA-10 SAM Battery` | SA-10 SAM Battery | SA-10 S-300阵地 | 是 |  |
| `SA-11 Buk CC 9S470M1` | SA-11 Command Post | SA-11 山毛榉指挥车 | 是 |  |
| `SA-11 Buk LN 9A310M1` | SA-11 Launcher | SA-11 山毛榉发射车 | 是 |  |
| `SA-11 Buk SR 9S18M1` | SA-11 Snown Drift | SA-11 山毛榉搜索雷达 | 是 |  |
| `SA-11 SAM Battery` | SA-11 SAM Battery | SA-11 山毛榉阵地 | 是 |  |
| `SA-18 Igla manpad` | SA-18 Igla "Grouse" C2 | SA-18 针式射手 | 否 | 原名与指挥员重复，按 manpad 区分。 |
| `SA-18 Igla-S manpad` | SA-18 Igla "Grouse" C2 | SA-18 针式S射手 | 否 | 待核，沿用原标签的 SA-18，键名为 Igla-S。 |
| `SA-2 SAM Battery` | SA-2 SAM Battery | SA-2 S-75阵地 | 是 |  |
| `SA-3 SAM Battery` | SA-3 SAM Battery | SA-3 S-125阵地 | 是 |  |
| `SA-5 SAM Battery` | SA-5 SAM Battery | SA-5 S-200阵地 | 是 |  |
| `SA-6 SAM Battery` | SA-6 SAM Battery | SA-6 立方阵地 | 是 |  |
| `SAU 2-C9` | SAU Nona | 2S9 诺娜自行迫榴炮 | 是 |  |
| `SAU Akatsia` | SAU Akatsiya | 2S3 金合欢自行榴弹炮 | 是 |  |
| `SAU Gvozdika` | SAU Gvozdika | 2S1 康乃馨自行榴弹炮 | 是 |  |
| `SAU Msta` | SAU Msta | 2S19 姆斯塔自行榴弹炮 | 是 |  |
| `SKP-11` | SKP-11 | SKP-11 移动塔台 | 是 |  |
| `SNR_75V` | SA-2 Fan Song | SA-2 S-75扇歌雷达 | 是 |  |
| `S_75M_Volhov` | SA-2 Launcher | SA-2 S-75发射架 | 是 |  |
| `Sandbox` | Sandbox | Sandbox 沙袋工事 | 否 | 待核，原记录未提供工事说明。 |
| `Smerch` | BM-30 Smerch (Cluster) | BM-30 龙卷风火箭炮（子母弹） | 是 |  |
| `Soldier AK` | AK-74 (Type 4) | AK-74 步兵（4型） | 是 |  |
| `Soldier M249` | M249 | M249 机枪手 | 是 |  |
| `Soldier M4 GRG` | M4 GRG | M4 掷弹兵 | 是 |  |
| `Soldier M4` | M4 | M4 步兵 | 是 |  |
| `Soldier RPG` | RPG | RPG 火箭筒射手 | 是 |  |
| `Stinger comm dsr` | Stinger | Stinger 毒刺指挥员（DSR） | 否 |  |
| `Stinger comm` | Stinger | Stinger 毒刺指挥员 | 否 |  |
| `Strela-1 9P31` | SA-9 Gaskin | SA-9 箭-1 | 是 |  |
| `Strela-10M3` | SA-13  Gopher | SA-13 箭-10M3 | 是 |  |
| `Suidae` | Suidae | Suidae 猪 | 是 | 待核，数据库描述为玩笑文字。 |
| `T-55` | T-55 | T-55 主战坦克 | 是 |  |
| `T-72B` | T-72B | T-72B 主战坦克 | 是 |  |
| `T-80UD` | T-80UD | T-80UD 主战坦克 | 是 |  |
| `T-90` | T-90 | T-90 主战坦克 | 是 |  |
| `TPZ` | TPz Fuchs | TPz Fuchs 狐式装甲输送车 | 是 |  |
| `Tigr_233036` | LUV Tigr | Tigr 猛虎装甲车 | 是 |  |
| `Tor 9A331` | SA-15 Gauntlet | SA-15 道尔 | 是 |  |
| `Trolley bus` | Trolley bus | Trolleybus 无轨电车 | 是 |  |
| `UAZ-469` | UAZ-469 | UAZ-469 乌阿兹越野车 | 是 |  |
| `Uragan_BM-27` | Bm-27 Uragan | BM-27 飓风火箭炮 | 是 |  |
| `Ural ATsP-6` | Ural ATsP-6 | Ural ATsP-6 乌拉尔罐车 | 是 |  |
| `Ural-375 PBU` | Ural-375 PBU | Ural-375 PBU 乌拉尔指挥车 | 是 |  |
| `Ural-375 ZU-23 Insurgent` | Ural-375 with ZU-23 Insurgent | Ural-375 乌拉尔车载ZU-23（非正规军） | 是 |  |
| `Ural-375 ZU-23` | Ural-375 with ZU-23 | Ural-375 乌拉尔车载ZU-23 | 是 |  |
| `Ural-375` | Ural-375 | Ural-375 乌拉尔卡车 | 是 |  |
| `Ural-4320 APA-5D` | Ural-4320 APA-5D | Ural-4320 APA-5D 乌拉尔电源车 | 是 |  |
| `Ural-4320-31` | Ural-4320-31 | Ural-4320-31 乌拉尔卡车 | 是 |  |
| `Ural-4320T` | Ural-4320T | Ural-4320T 乌拉尔卡车 | 是 |  |
| `VAZ Car` | VAZ Car | VAZ 拉达轿车 | 是 |  |
| `Vulcan` | Vulcan | Vulcan 火神自行高射炮 | 是 |  |
| `ZIL-131 KUNG` | ZIL-131 KUNG | ZiL-131 KUNG 吉尔方舱车 | 是 |  |
| `ZIL-4331` | ZIL-4331 | ZiL-4331 吉尔卡车 | 是 |  |
| `ZSU-23-4 Shilka` | ZSU-23-4 Shilka | ZSU-23-4 石勒喀自行高射炮 | 是 |  |
| `ZU-23 Closed Insurgent` | ZU-23 Closed Insurgent | ZU-23 高射炮（设防，非正规军） | 是 |  |
| `ZU-23 Emplacement Closed` | ZU-23 Emplacement Closed | ZU-23 高射炮（设防） | 是 |  |
| `ZU-23 Emplacement` | ZU-23 Emplacement | ZU-23 高射炮阵地 | 是 |  |
| `ZU-23 Insurgent` | ZU-23 Insurgent | ZU-23 高射炮（非正规军） | 是 |  |
| `ZiL-131 APA-80` | ZiL-131 APA-80 | ZiL-131 APA-80 吉尔电源车 | 是 |  |
| `house1arm` | house1arm | House 1 武装建筑1 | 否 | 待核，按建筑键名暂译。 |
| `house2arm` | house2arm | House 2 武装建筑2 | 否 | 待核，按建筑键名暂译。 |
| `houseA_arm` | houseA_arm | House A 武装建筑A | 否 | 待核，按建筑键名暂译。 |
| `outpost` | outpost | Outpost 哨所 | 否 |  |
| `outpost_road` | outpost_road | Road Outpost 公路哨所 | 否 |  |
| `p-19 s-125 sr` | SA-3 Flat Face B | SA-3 S-125搜索雷达（P-19） | 是 |  |
| `snr s-125 tr` | SA-3 Low Blow | SA-3 S-125跟踪雷达（SNR-125） | 是 |  |
| `SpGH_Dana` | SpGH Dana 152mm | Dana 达娜152毫米自行榴弹炮 | 是 |  |
| `Grad_FDDM` | MT-LBu ACRV | MT-LBu 炮兵指挥车 | 是 |  |
| `Infantry AK Ins` | AK-74 (Insurgent) | AK-74 非正规军步兵 | 是 |  |
| `MLRS FDDM` | HMMWV MLRS ACRV | HMMWV 悍马火箭炮指挥车 | 是 |  |
| `Infantry AK ver2` | AK-74 (Type 2) | AK-74 步兵（2型） | 是 |  |
| `Infantry AK ver3` | AK-74 (Type 3) | AK-74 步兵（3型） | 是 |  |
| `Smerch_HE` | BM-30 Smerch (HE) | BM-30 龙卷风火箭炮（高爆弹） | 是 |  |
| `Soldier stinger` | FIM-92 Stinger | FIM-92 毒刺射手 | 是 |  |
| `SA-18 Igla-S comm` | SA-18 Igla "Grouse" C2 | SA-18 针式S指挥员 | 否 | 待核，沿用原标签的 SA-18，键名为 Igla-S。 |
| `TACAN_beacon` | Beacon TACAN Portable TTS 3030 | TTS 3030 便携式TACAN信标 | 否 |  |
| `Merkava_Mk4` | Merkava IV | Merkava Mk 4 梅卡瓦4 | 是 |  |
| `LiAZ Bus` | Bus LiAZ-677 | LiAZ-677 利亚兹客车 | 是 |  |
| `KrAZ6322` | Truck KrAZ-6322 6x6 | KrAZ-6322 克拉兹六轮驱动卡车 | 是 |  |
| `JTAC` | JTAC | JTAC 联合终端攻击控制员 | 否 |  |
| `Electric locomotive` | VL80 Electric | VL80 电力机车 | 否 |  |
| `Locomotive` | CHME3T | ChME3T 柴油机车 | 否 |  |
| `Coach cargo` | Freight Van | Freight Van 铁路棚车 | 否 |  |
| `Coach cargo open` | Open Wagon | Open Wagon 铁路敞车 | 否 |  |
| `Coach a tank blue` | Car blue | Tank Car 蓝色铁路罐车 | 否 |  |
| `Coach a tank yellow` | Car yellow | Tank Car 黄色铁路罐车 | 否 |  |
| `Coach a passenger` | Passenger Car | Passenger Car 铁路客车 | 否 |  |
| `Coach a platform` | Coach Platform | Flatcar 铁路平车 | 否 |  |
| `tacr2a` | RAF Rescue | RAF TACR2A 机场消防车 | 是 |  |
| `LARC-V` | LARC-V | LARC-V 两栖运输车 | 是 |  |
| `KS-19` | KS-19 100mm | KS-19 100毫米高射炮 | 是 |  |
| `SON_9` | Fire Can SON-9 | SON-9 高射炮火控雷达 | 是 |  |
| `Scud_B` | SS-1C Scud-B | SS-1C 飞毛腿B | 是 |  |
| `HL_DSHK` | Technical DSHK 12.7mm | Technical 德什卡机枪车（12.7毫米） | 是 |  |
| `HL_KORD` | Technical KORD 12.7mm | Technical 科德机枪车（12.7毫米） | 是 |  |
| `tt_DSHK` | Pickup DSHK 12.7mm | Pickup 德什卡机枪皮卡（12.7毫米） | 是 |  |
| `tt_KORD` | Pickup KORD 12.7mm | Pickup 科德机枪皮卡（12.7毫米） | 是 |  |
| `HL_ZU-23` | Technical with ZU-23 | Technical ZU-23高射炮车 | 是 |  |
| `tt_ZU-23` | Pickup with ZU-23 | Pickup ZU-23高射炮皮卡 | 是 |  |
| `HL_B8M1` | Technical B8M1 | Technical B-8M1火箭弹车 | 是 |  |
| `tt_B8M1` | Pickup B8M1 | Pickup B-8M1火箭弹皮卡 | 是 |  |
| `NASAMS_Radar_MPQ64F1` | NASAMS SR MPQ64F1 | NASAMS 哨兵搜索雷达（MPQ-64F1） | 是 |  |
| `NASAMS_Command_Post` | NASAMS C2 | NASAMS 指挥所 | 是 |  |
| `NASAMS_LN_B` | NASAMS LN AIM-120B | NASAMS 发射架（AIM-120B） | 是 |  |
| `NASAMS_LN_C` | NASAMS LN AIM-120C | NASAMS 发射架（AIM-120C） | 是 |  |
| `M4_Sherman` | Tk M4 Sherman | M4 谢尔曼 | 是 |  |
| `M2A1_halftrack` | M2A1 Halftrack | M2A1 半履带车 | 是 |  |
| `FPS-117 Dome` | AN/FPS-117 EWR | AN/FPS-117 预警雷达（带罩） | 是 |  |
| `FPS-117 ECS` | AN/FPS-117 ECS | AN/FPS-117 控制站 | 是 |  |
| `FPS-117` | AN/FPS-117 EWR | AN/FPS-117 预警雷达（露天） | 是 |  |
| `RD_75` | SA-2 S-75 RD-75 Amazonka RF | SA-2 S-75测距仪（RD-75） | 是 |  |
| `ZSU_57_2` | ZSU-57-2 | ZSU-57-2 双管自行高射炮 | 是 |  |
| `S-60_Type59_Artillery` | S-60 57mm | S-60 57毫米高射炮 | 是 |  |
| `generator_5i57` | Diesel Power Station 5I57A | 5I57A 柴油发电站 | 是 |  |
| `T-72B3` | T-72B3 | T-72B3 主战坦克 | 是 |  |
| `PT_76` | LT PT-76 | PT-76 水陆两栖坦克 | 是 |  |
| `BTR-82A` | BTR-82A | BTR-82A 装甲输送车 | 是 |  |
| `ATZ-5` | ATZ-5 | ATZ-5 加油车 | 是 |  |
| `AA8` | Fire truck AA-7 | AA-7 消防车 | 是 | 待核，键名 AA8 与标签 AA-7 不同。 |
| `TZ-22_KrAZ` | Refueler TZ-22 Tractor | TZ-22 克拉兹加油车 | 是 |  |
| `ATZ-60_Maz` | ATZ-60 Maz | ATZ-60 玛兹加油车 | 是 |  |
| `ZIL-135` | Truck ZIL-135 | ZiL-135 吉尔卡车 | 否 |  |
| `S_75_ZIL` | S-75 Tractor | S-75 吉尔牵引车 | 是 |  |
| `rapier_fsa_launcher` | Rapier LN | Rapier 轻剑发射架 | 是 |  |
| `rapier_fsa_optical_tracker_unit` | Rapier Tracker | Rapier 轻剑光学跟踪仪 | 是 |  |
| `rapier_fsa_blindfire_radar` | Rapier Blindfire TR | Rapier 轻剑盲射跟踪雷达 | 是 |  |
| `bofors40` | Bofors 40mm | Bofors 博福斯40毫米高射炮 | 是 |  |
| `Chieftain_mk3` | Chieftain Mk.3 | Chieftain Mk 3 酋长 | 是 |  |
| `Bedford_MWD` | Truck Bedford | Bedford MWD 贝德福德卡车 | 是 |  |
| `Land_Rover_101_FC` | Truck Land Rover 101 FC | Land Rover 101 FC 路虎卡车 | 是 |  |
| `Land_Rover_109_S3` | LUV Land Rover 109 | Land Rover 109 路虎越野车 | 是 |  |
| `hy_launcher` | SS-N 2 Silkworm | Silkworm 蚕式发射架 | 是 |  |
| `Silkworm_SR` | SS-N 2 Silkworm Radar | Silkworm 蚕式搜索雷达 | 是 |  |
| `ES44AH` | ES44AH | ES44AH 柴油机车 | 否 |  |
| `Boxcartrinity` | Flatcar | Trinity 集装箱平车 | 否 | 待核，按原标签和描述暂译。 |
| `Tankcartrinity` | Cartrinity | Trinity 铁路罐车 | 否 |  |
| `Wellcarnsc` | Well Car | Well Car 井式集装箱车 | 否 |  |
| `flak18` | 8.8cm Flak 18 | Flak 18 88毫米高射炮 | 是 |  |
| `Pz_IV_H` | Tk PzIV H | Pz IV H 四号坦克H型 | 是 |  |
| `Leopard-2A5` | Leopard-2A5 | Leopard 2A5 豹2A5 | 是 |  |
| `leopard-2A4` | Leopard-2A4 | Leopard 2A4 豹2A4 | 是 |  |
| `leopard-2A4_trs` | Leopard-2A4 Trs | Leopard 2A4 豹2A4（Trs） | 是 | 待核，保留原后缀 Trs。 |
| `Sd_Kfz_251` | Sd.Kfz.251 Halftrack | Sd.Kfz.251 半履带装甲车 | 是 |  |
| `Blitz_36-6700A` | Truck Opel Blitz | Opel Blitz 欧宝闪电卡车 | 是 |  |
| `T155_Firtina` | SPH T155 Firtina | T-155 风暴自行榴弹炮 | 是 |  |
| `VAB_Mephisto` | VAB Mephisto | VAB Mephisto 梅菲斯托反坦克导弹车 | 是 |  |
| `ZTZ96B` | Type 96B | ZTZ-96B 96B式主战坦克 | 是 |  |
| `ZBD04A` | ZBD-04A IFV | ZBD-04A 04A式步兵战车 | 是 |  |
| `HQ-7_LN_SP` | HQ-7 Self-Propelled LN | HQ-7 红旗-7自行发射车 | 是 |  |
| `HQ-7_STR_SP` | HQ-7 Self-Propelled STR | HQ-7 红旗-7自行搜索跟踪雷达 | 是 |  |
| `PLZ05` | PLZ-05 | PLZ-05 05式自行榴弹炮 | 是 |  |
| `TYPE-59` | Type 59 | Type 59 59式坦克 | 是 |  |
| `Kubelwagen_82` | LUV Kubelwagen Jeep | Kübelwagen 82型桶车 | 是 |  |
| `Sd_Kfz_2` | LUV Kettenrad | Sd.Kfz.2 半履带摩托车 | 是 |  |
| `Sd_Kfz_7` | Tractor Sd.Kfz.7 Art'y Tractor | Sd.Kfz.7 半履带牵引车 | 是 |  |
| `Horch_901_typ_40_kfz_21` | LUV Horch 901 Staff Car | Horch 901 霍希指挥车 | 是 |  |
| `Tiger_I` | Tk Tiger 1 | Tiger I 虎式 | 否 |  |
| `Tiger_II_H` | Tk Tiger II | Tiger II H 虎王（亨舍尔炮塔） | 否 |  |
| `Pz_V_Panther_G` | Tk Panther G | Panther G 黑豹G型 | 否 |  |
| `Jagdpanther_G1` | Self Propelled Gun Jagdpanther TD | Jagdpanther 猎豹坦克歼击车 | 否 |  |
| `JagdPz_IV` | Self Propelled Gun Jagdpanzer IV TD | Jagdpanzer IV 四号坦克歼击车 | 否 |  |
| `Stug_IV` | Self Propelled Gun StuG IV AG | StuG IV 四号突击炮 | 否 |  |
| `SturmPzIV` | Self Propelled Gun Brummbaer AG | Brummbär 灰熊突击炮 | 否 |  |
| `Wespe124` | SPH Sd.Kfz.124 Wespe 105mm | Sd.Kfz.124 黄蜂自行榴弹炮 | 否 |  |
| `Sd_Kfz_234_2_Puma` | Scout Puma AC | Sd.Kfz.234/2 美洲狮装甲车 | 否 |  |
| `KDO_Mod40` | AAA Kdo.G.40 | Kdo.G.40 高射炮指挥仪 | 否 |  |
| `Flakscheinwerfer_37` | SL Flakscheinwerfer 37 | Flakscheinwerfer 37 防空探照灯 | 否 |  |
| `Maschinensatz_33` | Maschinensatz 33 Gen | Maschinensatz 33 发电机组 | 否 |  |
| `soldier_mauser98` | Infantry Mauser 98 | Mauser 98 毛瑟步枪兵 | 否 |  |
| `SK_C_28_naval_gun` | Gun 15cm SK C/28 Naval in Bunker | SK C/28 150毫米舰炮碉堡 | 否 |  |
| `fire_control` | Bunker with Fire Control Center | Fire Control 火控中心碉堡 | 否 |  |
| `Stug_III` | Self Propelled Gun StuG III G AG | StuG III G 三号突击炮G型 | 否 |  |
| `Elefant_SdKfz_184` | Self Propelled Gun Elefant TD | Elefant 象式坦克歼击车 | 否 |  |
| `v1_launcher` | V-1 Launch Ramp | V-1 飞弹发射架 | 否 |  |
| `FuMG-401` | FuMG-401 Freya LZ | FuMG 401 弗雷亚雷达 | 否 |  |
| `FuSe-65` | FuSe-65 WÃƒÆ’Ã‚Â¼rzburg-Riese | FuSe 65 巨型维尔茨堡雷达 | 否 | 原标签有乱码，按 FuSe 65 识别。 |
| `Pak40` | FH Pak 40 75mm | PaK 40 75毫米反坦克炮 | 否 |  |
| `LeFH_18-40-105` | FH LeFH-18 105mm | leFH 18 105毫米榴弹炮 | 否 |  |
| `Cromwell_IV` | Tk Cromwell IV | Cromwell IV 克伦威尔IV | 否 |  |
| `M4A4_Sherman_FF` | Tk M4A4 Sherman Firefly | M4A4 谢尔曼萤火虫 | 否 |  |
| `soldier_wwii_br_01` | Infantry SMLE No.4 Mk-1 | No.4 Mk I 李恩菲尔德步枪兵 | 否 |  |
| `Centaur_IV` | Tk Centaur IV CS | Centaur IV 半人马近支型 | 否 |  |
| `Churchill_VII` | Churchill VII | Churchill VII 丘吉尔VII | 否 |  |
| `Daimler_AC` | Car Daimler Armored | Daimler 戴姆勒装甲车 | 否 |  |
| `Tetrarch` | Tk Tetrach | Tetrarch 四人共主轻型坦克 | 否 |  |
| `QF_37_AA` | AAA QF 3.7" | QF 3.7英寸高射炮 | 否 |  |
| `Allies_Director` | Allies Rangefinder | Allies Rangefinder 盟军测距仪 | 否 |  |
| `CCKW_353` | GMC 6x6 'Jimmy' | GMC CCKW 吉米卡车 | 否 |  |
| `Willys_MB` | Car Willys Jeep | Willys MB 威利斯吉普 | 否 |  |
| `M12_GMC` | SPH M12 GMC 155mm | M12 GMC 155毫米自行火炮 | 否 |  |
| `M30_CC` | Ammo M30 Cargo Carrier | M30 弹药运输车 | 否 |  |
| `soldier_wwii_us` | Infantry M1 Garand | M1 加兰德步枪兵 | 否 |  |
| `M10_GMC` | Self Propelled Gun M10 GMC TD | M10 狼獾坦克歼击车 | 否 |  |
| `M8_Greyhound` | Scout M8 Greyhound AC | M8 灰狗装甲车 | 否 |  |
| `M2A1-105` | FH M2A1 105mm | M2A1 105毫米榴弹炮 | 否 |  |
| `M4_Tractor` | Tractor M4 High Speed | M4 高速牵引车 | 否 |  |
| `M45_Quadmount` | AAA M45 Quadmount HB 12.7mm | M45 四联装12.7毫米高射机枪 | 否 |  |
| `M1_37mm` | AAA M1 37mm | M1 37毫米高射炮 | 否 |  |
| `DR_50Ton_Flat_Wagon` | DR 50-ton flat wagon | DR 德国铁路50吨平车 | 否 |  |
| `DRG_Class_86` | DRG Class 86 | DRG 86型蒸汽机车 | 否 |  |
| `German_covered_wagon_G10` | Wagon G10 | G10 德国铁路棚车 | 否 |  |
| `German_tank_wagon` | Tank Car | Tank Car 德国铁路罐车 | 否 |  |
| `SA-18 Igla comm` | MANPADS SA-18 Igla "Grouse" C2 | SA-18 针式指挥员 | 否 |  |
| `flak30` | AAA Flak 38 20mm | Flak 38 20毫米高射炮 | 否 | 待核，键名 flak30 与标签 Flak 38 不同。 |
| `flak36` | AAA 8,8cm Flak 36 | Flak 36 88毫米高射炮 | 否 |  |
| `flak37` | AAA 8,8cm Flak 37 | Flak 37 88毫米高射炮 | 否 |  |
| `flak38` | AAA Flak-Vierling 38 Quad 20mm | Flakvierling 38 四联装20毫米高射炮 | 否 |  |
| `flak41` | AAA 8,8cm Flak 41 | Flak 41 88毫米高射炮 | 否 |  |
| `HEMTT_C-RAM_Phalanx` | LPWS C-RAM | LPWS 密集阵陆基版 | 否 |  |
| `S-300PS 40B6MD sr_19J6` | SA-10 S-300 "Grumble" Tin Shield SR | SA-10 S-300锡盾搜索雷达（19J6） | 否 |  |
| `S-300PS 5H63C 30H6_tr` | SA-10 S-300 "Grumble" Flap Lid-B TR | SA-10 S-300跟踪雷达（30H6） | 否 |  |
| `TugHarlan_drivable` | M92 Tug Harlan drivable | Harlan 飞机牵引车（可驾驶） | 否 |  |
| `B600_drivable` | M92 B600 drivable | B600 牵引车（可驾驶） | 否 |  |
| `MJ-1_drivable` | M92 MJ-1 drivable | MJ-1 挂弹车（可驾驶） | 否 |  |
| `P20_drivable` | M92 P20 drivable | P20 机场保障车（可驾驶） | 否 | 待核，暂用通用类别。 |
| `r11_volvo_drivable` | M92 R11 Volvo drivable | Volvo R11 沃尔沃加油车（可驾驶） | 否 |  |
| `L118_Unit` | L118 Light Artillery Gun | L118 轻型榴弹炮 | 否 |  |
| `HQ-7_LN_P` | HQ-7 LN (Player) | HQ-7 红旗-7发射车（玩家） | 否 |  |
| `outpost_road_l` | Road outpost_L | Road Outpost 公路哨所（左） | 否 |  |
| `outpost_road_r` | Road outpost-R | Road Outpost 公路哨所（右） | 否 |  |
| `M1A2C_SEP_V3` | MBT M1A2C SEP v3 Abrams | M1A2C SEP v3 艾布拉姆斯 | 否 |  |
| `MaxxPro_MRAP` | APC MRAP MaxxPro | MaxxPro 防地雷反伏击车 | 否 |  |
| `Type_3_80mm_AA` | AAA 80mm Type 3 Flak | Type 3 三年式80毫米高射炮 | 否 |  |
| `Type_88_75mm_AA` | AAA 75mm Type 88 Flak | Type 88 八八式75毫米高射炮 | 否 |  |
| `Type_94_Truck` | Truck Type 94 | Type 94 九四式卡车 | 否 |  |
| `Type_96_25mm_AA` | AAA 25mm x 2 Type 96 | Type 96 九六式双联装25毫米高射炮 | 否 |  |
| `Type_94_25mm_AA_Truck` | AAA 25mm x 2 Type 94 Truck | Type 94 九四式卡车（双联装25毫米高射炮） | 否 |  |
| `Type_98_Ke_Ni` | Tk Type 98 Ke Ni | Type 98 Ke-Ni 九八式轻战车 | 否 |  |
| `Type_98_So_Da` | APC Type 98 So Da | Type 98 So-Da 九八式装甲输送车 | 否 |  |
| `Type_89_I_Go` | Tk Type 89 I Go | Type 89 I-Go 八九式中战车 | 否 |  |
| `GD-20` | GD-20 Lift Truck | GD-20 叉车 | 否 |  |
| `SD10 Loadout` | Payload SD-10 | SD-10 闪电-10挂载 | 否 |  |
| `PL5EII Loadout` | Payload PL-5EII | PL-5EII 霹雳-5EII挂载 | 否 |  |
| `PL8 Loadout` | Payload PL-8 | PL-8 霹雳-8挂载 | 否 |  |
| `CHAP_FV107` | Scout FV107 Scimitar | FV107 弯刀侦察车 | 是 |  |
| `CHAP_FV101` | LT FV101 Scorpion | FV101 蝎式轻型坦克 | 是 |  |
| `CHAP_T90M` | MBT T-90M | T-90M 突破 | 是 |  |
| `CHAP_M1083` | Truck M1083 A1P2 MTV | M1083 A1P2 中型战术卡车 | 是 |  |
| `CHAP_MATV` | APC MRAP M-ATV | M-ATV 防地雷全地形车 | 是 |  |
| `CHAP_TOS1A` | MLRS TOS-1A Solntsepyok | TOS-1A 日炙 | 是 | “日炙”译法见[透视俄罗斯](https://tsrus.cn/junshi/2026/12/17/688583)。 |
| `CHAP_PantsirS1` | SA-22 Pantsir-S1 "Greyhound" | SA-22 铠甲S1 | 是 |  |
| `CHAP_T84OplotM` | MBT T-84 Oplot-M | T-84 堡垒M | 是 |  |
| `CHAP_T64BV` | MBT T-64BV Type 2017 | T-64BV 主战坦克（2017型） | 是 |  |
| `CHAP_M1130` | IFV M1130 Stryker CV | M1130 斯特赖克指挥车 | 是 |  |
| `CHAP_IRISTSLM_STR` | IRIS-T SLM STR | IRIS-T SLM 搜索跟踪雷达 | 是 |  |
| `CHAP_IRISTSLM_LN` | IRIS-T SLM LN | IRIS-T SLM 发射车 | 是 |  |
| `CHAP_IRISTSLM_CP` | IRIS-T SLM C2 | IRIS-T SLM 指挥所 | 是 |  |
| `CHAP_TorM2` | SA-15 Tor M2 "Gauntlet" | SA-15 道尔M2 | 是 |  |
| `CHAP_M142_GMLRS_M30` | MLRS M142 HIMARS GMLRS CM | M142 海马斯 GMLRS（子母弹） | 是 |  |
| `CHAP_M142_GMLRS_M31` | MLRS M142 HIMARS GMLRS HE | M142 海马斯 GMLRS（高爆弹） | 是 |  |
| `CHAP_M142_ATACMS_M39A1` | MLRS M142 HIMARS ATACMS CM | M142 海马斯 ATACMS（子母弹） | 是 |  |
| `CHAP_M142_ATACMS_M48` | MLRS M142 HIMARS ATACMS HE | M142 海马斯 ATACMS（高爆弹） | 是 |  |
| `CHAP_9K720_HE` | SRBM 9K720 Iskander HE | 9K720 伊斯坎德尔（高爆弹） | 是 |  |
| `CHAP_9K720_Cluster` | SRBM 9K720 Iskander CM | 9K720 伊斯坎德尔（子母弹） | 是 |  |
| `CHAP_BMPT` | IFV BMPT Terminator | BMPT 终结者 | 是 |  |
| `GPS_Spoofer_Blue` | GPS Spoofer NATO | GPS 诱骗设备（北约） | 是 |  |
| `GPS_Spoofer_Red` | GPS Spoofer RF | GPS 诱骗设备（俄方） | 是 |  |
| `rsbn_beacon` | RSBN car | RSBN 近程导航信标车 | 是 |  |
| `prmg_gp_beacon` | PRMG Glidepath car | PRMG 下滑道信标车 | 是 |  |
| `prmg_loc_beacon` | PRMG Localizer car | PRMG 航向信标车 | 是 |  |
| `kamaz_tent_civil` | Truck KAMAZ-43101 civil | KamAZ-43101 卡玛兹民用卡车 | 否 |  |
| `ural_atz5_civil` | Refueler ATZ-5 civil | ATZ-5 民用加油车 | 否 |  |
| `ural_4230_civil_b` | Truck Ural-4320 civil | Ural-4320 乌拉尔民用卡车 | 否 |  |
| `ural_4230_civil_t` | Truck Ural-4320T civil | Ural-4320T 乌拉尔民用卡车 | 否 |  |
| `zil-131_civil` | Truck ZiL-131 civil | ZiL-131 吉尔民用卡车 | 否 |  |
| `gaz-66_civil` | Truck GAZ-66 civil | GAZ-66 嘎斯民用卡车 | 否 |  |

### 舰船

[舰船数据库](../databases/units/navyunitdatabase.json)共 56 条。航母及护航舰译名参考 [DCS 超级航母中文版](https://www.digitalcombatsimulator.com/cn/shop/modules/supercarrier/)。

| 数据库键名 | 原显示名 | 建议显示 | 启用 | 审阅备注 |
| --- | --- | --- | --- | --- |
| `CVN_71` | CVN-71 Theodore Roosevelt | CVN-71 西奥多·罗斯福号 | 是 |  |
| `CVN_72` | CVN-72 Abraham Lincoln | CVN-72 亚伯拉罕·林肯号 | 是 |  |
| `CVN_73` | CVN-73 George Washington | CVN-73 乔治·华盛顿号 | 是 |  |
| `CVN_75` | CVN-75 Harry S. Truman | CVN-75 哈里·杜鲁门号 | 是 |  |
| `CV_1143_5` | Admiral Kuznetsov (2017) | Kuznetsov 库兹涅佐夫号（2017） | 是 |  |
| `CastleClass_01` | HMS Leeds Castle (P-258) | HMS Leeds Castle 利兹城堡号（P258） | 是 |  |
| `HandyWind` | Bulker Handy Wind | Handy Wind 散货船 | 是 |  |
| `HarborTug` | Harbor Tug | Harbor Tug 港口拖船 | 是 |  |
| `LHA_Tarawa` | LHA-1 Tarawa | LHA-1 塔拉瓦号 | 是 |  |
| `La_Combattante_II` | FAC La Combattante lla | La Combattante II 战斗者II型导弹艇 | 是 |  |
| `Seawise_Giant` | Seawise Giant (Tanker) | Seawise Giant 海上巨人号油轮 | 是 |  |
| `Ship_Tilde_Supply` | Supply Ship MV Tilde | MV Tilde 蒂尔德号补给船 | 是 |  |
| `Stennis` | CVN-74 John C. Stennis | CVN-74 约翰·C·斯坦尼斯号 | 是 |  |
| `TICONDEROG` | Ticonderoga Class (Cruiser) | Ticonderoga 提康德罗加级巡洋舰 | 是 |  |
| `Type_052B` | Type 52B Guangzhou | Type 052B 广州号驱逐舰 | 是 |  |
| `Type_052C` | Type 52C Haikou (Destroyer) | Type 052C 海口号驱逐舰 | 是 |  |
| `Type_054A` | Type 54A Yantai (Frigate) | Type 054A 烟台号护卫舰 | 是 |  |
| `Type_071` | Type 071 (Transport dock) | Type 071 昆仑山级船坞登陆舰 | 是 |  |
| `Type_093` | Type 093 (Shang) | Type 093 商级核潜艇 | 是 |  |
| `USS_Arleigh_Burke_IIa` | Arleigh Burke Class (Destroyer) | Arleigh Burke 阿利·伯克级驱逐舰 | 是 |  |
| `ara_vdm` | ARA Vienticinco de Mayo | ARA Veinticinco de Mayo 五月二十五日号 | 是 |  |
| `hms_invincible` | HMS Invincible | HMS Invincible 无敌号 | 是 |  |
| `leander-gun-achilles` | HMS Achilles (F12) | HMS Achilles 阿基里斯号（F12） | 是 |  |
| `leander-gun-andromeda` | HMS Andromeda (F57) | HMS Andromeda 仙女座号（F57） | 是 |  |
| `leander-gun-ariadne` | HMS Ariadne (F72) | HMS Ariadne 阿里阿德涅号（F72） | 是 |  |
| `leander-gun-condell` | Almirante Condell PFG-06 | PFG-06 康德尔海军上将号 | 是 |  |
| `leander-gun-lynch` | CNS Almirante Lynch (PFG-07) | PFG-07 林奇海军上将号 | 是 |  |
| `santafe` | ARA Santa Fe S-21 | S-21 圣菲号潜艇 | 是 |  |
| `speedboat` | Boat Armed Hi-speed | Speedboat 武装快艇 | 是 |  |
| `PERRY` | Oliver H. Perry | Oliver Hazard Perry 佩里级护卫舰 | 是 |  |
| `ALBATROS` | Albatros (Grisha-5) | Grisha V 格里沙V级反潜舰 | 是 |  |
| `KUZNECOW` | Admiral Kuznetsov | Kuznetsov 库兹涅佐夫号 | 是 |  |
| `MOLNIYA` | Molniya (Tarantul-3) | Tarantul III 毒蜘蛛III级导弹艇 | 是 |  |
| `MOSCOW` | Moscow | Moskva 莫斯科号巡洋舰 | 是 |  |
| `NEUSTRASH` | Neustrashimy | Neustrashimy 不惧级护卫舰 | 是 |  |
| `PIOTR` | Pyotr Velikiy (Battlecruiser) | Pyotr Velikiy 彼得大帝号战列巡洋舰 | 是 |  |
| `REZKY` | Rezky (Krivak-2) | Krivak II 克里瓦克II级护卫舰 | 是 |  |
| `ELNYA` | Elnya tanker | Elnya 叶利尼亚号油船 | 是 |  |
| `Dry-cargo ship-2` | Cargo Ivanov | Ivanov 伊万诺夫号货船 | 是 |  |
| `Dry-cargo ship-1` | Bulker Yakushev | Yakushev 雅库舍夫号散货船 | 是 |  |
| `ZWEZDNY` | Zwezdny | Zwezdny 运输船 | 是 | 待核，暂按数据库类别译。 |
| `KILO` | Project 636 Varshavyanka Basic | Kilo 基洛级潜艇（基础型） | 是 |  |
| `IMPROVED_KILO` | SSK 636 Improved Kilo | Improved Kilo 改进型基洛级潜艇 | 是 |  |
| `SOM` | SSK 641B Tango | Tango 探戈级潜艇（641B型） | 是 |  |
| `Forrestal` | CV-59 Forrestal | CV-59 福莱斯特号 | 是 |  |
| `LST_Mk2` | LST Mk.II | LST Mk II 坦克登陆舰 | 是 |  |
| `USS_Samuel_Chase` | LS Samuel Chase | USS Samuel Chase 塞缪尔·蔡斯号运输舰 | 是 |  |
| `Higgins_boat` | Boat LCVP Higgins | LCVP 希金斯登陆艇 | 是 |  |
| `Uboat_VIIC` | U-boat VIIC | U-boat VIIC 德国VII C型潜艇 | 是 |  |
| `Schnellboot_type_S130` | Boat Schnellboot type S130 | S-130 德国鱼雷快艇 | 是 |  |
| `BDK-775` | LS Ropucha | Ropucha 蟾蜍级登陆舰 | 是 |  |
| `VINSON` | Do not enable - CVN-70 Carl Vinson - Very legacy, invisible unit | CVN-70 卡尔·文森号（旧版不可见，请勿启用） | 否 | 原文明确警告该单位不可见，请勿启用。 |
| `CHAP_Project22160` | Project 22160 Patrol Ship | Project 22160 俄制巡逻舰 | 否 |  |
| `CHAP_Project22160_TorM2KM` | Project 22160 Patrol Ship with Tor M2KM | Project 22160 俄制巡逻舰（道尔M2KM） | 是 |  |
| `Essex` | Essex Class Carrier 1944 | Essex 埃塞克斯级航母（1944） | 是 |  |
| `atconveyor` | SS Atlantic Conveyor | Atlantic Conveyor 大西洋运送者号 | 是 |  |

### 其他编组模板

[Lua 模板表](../scripts/lua/backend/templates.lua)中另有 8 个键名未出现在当前单位数据库中。此处仅登记拟译，不向部署菜单添加选项。

| Lua 模板键名 | 建议显示 |
| --- | --- |
| `NASAMS Bty CJTF Blue` | NASAMS 防空阵地（CJTF蓝方） |
| `NASAMS Bty CJTF Red` | NASAMS 防空阵地（CJTF红方） |
| `NASAMS Bty USA` | NASAMS 防空阵地（美军） |
| `BRITISH BOFORS AA BATTERY` | Bofors 博福斯高射炮阵地（英军） |
| `Rapier SAM Battery Oman` | Rapier 轻剑阵地（阿曼） |
| `Insurgents mortar crew with car` | Mortar Crew 非正规军迫击炮组（带车） |
| `FLAK18 BATTERY` | Flak 18 88毫米高射炮阵地 |
| `Rapier SAM Battery UAE` | Rapier 轻剑阵地（阿联酋） |
