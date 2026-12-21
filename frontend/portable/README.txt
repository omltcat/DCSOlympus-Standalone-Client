Olympus portable client   |   {{OLYMPUS_VERSION_NUMBER}}   |   Windows x64

客户端放在独立文件夹。服务器需安装配套 TCP 补丁。编辑 config.json，使用
tls://域名或IP:端口，并填入管理员提供的 accessToken。双击 StartOlympus.bat，保持控制台
开启。按 Ctrl+C 停止。修改配置后请重启并刷新浏览器。

Use the complete client folder on the player's PC. In config.json set server
to the patched Olympus TCP service, for example tls://dcs.example.org:4513,
and set accessToken to the token provided by your server administrator.
Only the local browser uses HTTP. Stock HTTP and HTTPS servers are unsupported.

StartOlympus.bat opens the default browser. Keep its console open.
If the browser does not open, use the loopback URL printed there.
Change localPort if 3200 is busy. Stop with Ctrl+C before changing servers.
Reload the browser after restarting.

accessToken    Required Layer-1 server access token (from your server admin).
defaultRole    Game master (default), Blue commander, Red commander
password       Optional role password. Leave "" for manual entry.
browser        default, chrome, chromium, edge, firefox, disabled
showSrsUI      false (default), true — show or hide built-in SRS audio UI
fiddle         Optional local DCS Fiddle proxy (enabled, missionPort, guiPort).
               Incoming Authorization headers are stripped; Fiddle credentials
               are configured on the server side only. Requires a --fiddle
               server accessToken.

Both accessToken and password are stored as plain text in config.json. Keep
your personal copy private and clear them before sharing this folder. The
browser fills the password only for the selected default role. Click Login to
connect. Use disabled to open the printed local address yourself.

accessToken 为必填的服务器接入令牌（向管理员获取）。defaultRole 选择默认角色。
password 留空则手动输入。填写后会自动填入该角色的密码，仍需点击登录。接入令牌和角色
密码均以明文保存，分享客户端前请清空。browser 设为 default 时使用系统默认浏览器，
设为 disabled 时请手动打开控制台中显示的本地地址。
showSrsUI 控制是否显示内置 SRS 音频界面（默认为 false，隐藏）。
fiddle 为可选的本地 DCS Fiddle 代理配置（enabled、missionPort、guiPort）。
代理会移除传入请求自带的 Authorization 头，Fiddle 凭据仅在服务器端配置，
且需要服务器签发带 --fiddle 权限的 accessToken。

请保留随客户端提供的 server-public-key.pem，用于验证服务器身份。
Keep server-public-key.pem beside config.json. It authenticates the server
before login. Obtain a replacement only from your server administrator.

Optional terrain packs
Click the download icon beside the map picker for links and the maps folder path. Download
the desired .pmtiles files into that folder without changing their names.
Restart the client and reload the browser. Installed theatres automatically
use DCS Map (Local) for both maps. DCS Map (PMTiles) streams online imagery.
Theatres without an installed archive use the usual online sources.

可选地形包
点击地图选择框右侧的下载图标，查看下载链接及 maps 文件夹路径。将需要的 .pmtiles 文件保存到该目录，
保留原文件名，重启客户端并刷新浏览器。已安装的地形会自动使用本地主图和小地图，
覆盖范围外留空。未安装地形包时，使用原有的在线图源。

The UI, Inter font
and four stock {{OLYMPUS_VERSION_NUMBER}} unit catalogs are local. mods.json and live data come
from the Olympus server. Edits to the server's stock catalogs are not synced.
Unit previews use Wikipedia. The client shows its installed version without checking GitHub.
This release omits built-in SRS audio.
The separate SRS client is unaffected.
