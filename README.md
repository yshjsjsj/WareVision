# WareVision · 三维仓储管理系统

在浏览器中观察 FL-02 将一托伺服电机送到指定库位，再从库位、任务历史和报表核对同一笔变动。教学仿真项目，四区、192 个库位、单车整托作业，无现场设备连接。

## 1.1.0 版下载与演示

想先看效果，可以看 [19 秒入库演示](https://github.com/yshjsjsj/WareVision/raw/refs/heads/main/downloads/WareVision-Quick-Demo.mp4) 或 [59 秒完整演示](https://github.com/yshjsjsj/WareVision/raw/refs/heads/main/downloads/WareVision-Full-Demo.mp4)。两段视频均为静音录屏。

| 用途 | 文件 | 使用方式 |
| --- | --- | --- |
| 本机登录、操作和保存数据 | [Windows x64 运行包（7z）](https://github.com/yshjsjsj/WareVision/raw/refs/heads/main/downloads/WareVision-1.1.0-Windows-x64.7z) · [使用说明](downloads/Windows-Guide.txt) | 完整解压到新的可写目录，双击「启动仓境.cmd」。首次启动会在本机生成账号和随机密码，双击「查看初始账号.cmd」查看。 |
| 无需安装，直接操作三维场景 | [离线网页](https://github.com/yshjsjsj/WareVision/raw/refs/heads/main/downloads/WareVision-1.1.0-Offline.html) · [答辩练习版](https://github.com/yshjsjsj/WareVision/raw/refs/heads/main/downloads/WareVision-1.1.0-Practice.html) | 下载 HTML 后用桌面浏览器打开。练习版刷新后复原，不会写入业务数据库。 |
| 阅读设计与实验过程 | [论文 PDF](downloads/WareVision-Thesis.pdf) · [论文 Word](https://github.com/yshjsjsj/WareVision/raw/refs/heads/main/downloads/WareVision-Thesis.docx) | 公开修订稿已去除个人信息，排版以 PDF 为准。 |

Windows 运行包已包含 Python 环境。若系统无法解压 7z，可用 7-Zip 打开。请勿分享首次启动后生成的 `data` 目录。需要验证下载文件时，可对照 [SHA-256 校验值](downloads/SHA256SUMS.txt)。

## 启动源码

需要带 sqlite3 的 Python 3.10 或更高版本。在仓库根目录运行

```sh
python -B -X utf8 backend/server.py --open
```

浏览器打开 http://127.0.0.1:8765/ 。端口冲突时在命令末尾加 --port 8766。无需安装 npm 包。前端依赖及许可在 vendor。按 Ctrl+C 停止服务。

1. 未登录时先进入体验模式。选择「体验入库」和「跟随」，完成后库存由 2,131 件变成 2,143 件，刷新页面可复原。
2. 右上角「登录」进入认证窗口。全新源码第一次需要自己创建管理员，密码 10 至 128 位。有效会话可直接进入数据库。代码仓库不提供预设密码。
3. 在个人账号内打开「账号与日志」创建操作员或访客。多个账号共用一座仓库。仅在本人电脑保留快捷登录，退出会话后记录仍可能保留，可在登录窗口管理。
4. 在库存管理选择空位入库、已有货物的库位出库或移库。观察任务调度、商品预警与统计分析。数据保存在 data/warehouse.sqlite3，首次初始化为 2,082 件。

直接打开 index.html 使用浏览器本地仿真，无法验证账号和数据库。node build-offline.cjs 可在上级目录生成便携静态页面。运行程序时不依赖构建步骤。

## 设计与验证

- [数据关系、业务流程和备份恢复](docs/设计与运维.md)
- [接口、版本和增量同步](docs/API.md)
- [测试结果与复查步骤](docs/测试报告.md)
- [部署样例](deploy/) 仅供另行配置，项目默认监听本机。
- src/scene.js 负责三维坐标与运动，src/app.js 管理交互，src/sync.js 连接服务端。backend/schema.sql 初始化数据库，backend/warehouse.py 负责结算，backend/access.py 实现角色检查。
