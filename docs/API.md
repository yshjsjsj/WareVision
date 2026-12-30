## 接口与同步原理

业务接口要求请求头 `X-WareVision: 1`，POST 使用 application/json。页面不接受跨站的写入请求。使用会话 Cookie 识别身份。请在可信任的单机教学环境中使用。这个请求头不具备身份认证能力。

| 方法与路径 | 行为 |
| --- | --- |
| GET /api/status | 是否还需创建首个管理员 |
| POST /api/setup、/api/login、/api/logout | 初始化、登录、退出 |
| GET 或 POST /api/accounts | 管理员读取用户与日志、维护其他账号 |
| POST /api/password | 验证旧密码并修改个人密码 |
| GET /api/state | 返回版本、全部库位、活动任务、计时和历史。since 相同时仅传计时、版本和登录信息，after 是客户端已保存的最后一个完工任务号 |
| POST /api/command | 接受 start、pause、resume、speed 和管理员专用 product 指令。每次必须附带刚读到的 version，控制已有任务还必须附带任务 id |
| GET /api/backup | 使用 SQLite 的在线备份接口返回独立的数据库文件 |

浏览器在执行任务时约每 0.6 秒查询一次状态，空闲时约每 1.5 秒查询一次。两次查询之间根据后台给出的时间进度绘制动画。即使页面渲染慢，服务端仍以自己的时钟结算。当版本已变化时，旧提交会收到 HTTP 409，需核对刷新后的状态。任务中途不会直接修改库存。服务器端对出库只使用库中已有的数量。

