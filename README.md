# Kitro Nail Salon

美甲店用的一本账：预约、顾客、收银。

手机浏览器打开就能用，也可以加到主屏幕，看起来像一个 App。柜台电脑用同一个网址。Android 和 iPhone 都能开，不用上架应用商店。

## 能做什么

- 美甲师：一开始有 Yvonne 和 Yuki。管理员可以再加人，每人有自己的登录，也能改上班时间、休息和请假。
- 预约：日、周、月三种看法。选顾客或现场来的客人、美甲师和项目，结束时间按项目时长相加。同一位美甲师的时间不能重叠。
- 顾客：名字、手机号、生日、备注，也可以存以前的甲片照片。同一个手机号不能登记两次。生日前 30 天会出现在「今日」和「生日」。
- 价目：在「价目」里改名字、价格和时长。Nail art 设计、CNY surcharge、Other charges 的价格自己填。
- 收银：选顾客和预约，或直接记一笔现场的。现金或 TnG。记错了可以撤销，原来的记录还留着。
- 报表：今天、昨天、本周、本月或自选日期，可以导出 CSV。

价目：

| 项目 | 价格 |
| --- | --- |
| Mani | RM48 |
| Man Mani | RM58 |
| Pedi | RM58 |
| Man Pedi | RM68 |
| Gel Mani | RM88 |
| Gel Pedi | RM98 |
| Spa Gel Pedi | RM168 |
| Remove Gel | RM20 |
| Remove Extension | RM50 |
| Tips Extension | RM188 |
| Overlay | RM50 |
| Cateye | RM20 |
| 墨镜粉 / 月光粉 | RM58 |
| Nail art 设计 | 自己填 |
| CNY surcharge | 自己填 |

时间按马来西亚（UTC+8）计算。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3847 。这台电脑上的数据存在本地，不会写进发布后的数据库。

```bash
npm test
npm run lint
```

## 放到 Vercel

数据库用 **Neon**。它是 Postgres，在 Vercel 网站里添加，不用在店里的电脑上安装。不要把数据库地址或店里密码发到聊天里。

收银只是店里自己记的一笔账。金额来自价目，Nail art 和 CNY surcharge 由你们自己填。网站不会向顾客扣款，也不连接银行或 TnG。

把代码放到 GitHub 仓库 [jianyuan1126/nailsalon](https://github.com/jianyuan1126/nailsalon)，Vercel 才能导入。不要把 GitHub 或 Vercel 的密码发到聊天里。

然后在已经登录的 Vercel 网页上：

1. Add New → Project，导入 `jianyuan1126/nailsalon`。框架认成 Next.js 就不用改。Deploy。
2. 打开这个项目的 Storage，安装 Marketplace 里的 **Neon**。选 Create New Neon Account。地区选 Singapore。把 Auth 关掉，Realtime 不要开。不要填 Custom Prefix。方案选免费档。
3. Connect to Project，选刚建的项目，Production 和 Preview 都连上。Neon 会自己写入 `DATABASE_URL` 和 `DATABASE_URL_UNPOOLED`。
4. 回到 Deployments，对最新的正式部署点 Redeploy。这一步才会建表。正式库里一开始有美甲师 Yvonne 和 Yuki，以及价目。
5. 如果要每天早上自动检查生日，在项目的环境变量里加上 `CRON_SECRET`（一串只有你知道的字）。Vercel 会在每天 08:00（马来西亚时间）自己打开生日检查。不填也能用：有人打开「今日」或「生日」时也会检查。
6. 打开网站。Yvonne 和 Yuki 各自登录。Yvonne 是管理员。密码在「设置」里改：填现用密码，新密码输入两次。手机可以加到主屏幕。用完点「锁上」。

预览部署和正式部署的数据是分开的。

可以先用 Vercel 和 Neon 的免费档。这本账不是收款服务。如果 Vercel 认为店里的网站要换付费方案，部署页面会自己提示。Neon 的免费额度够一家店记账。

本地 `npm run dev` 不会连线上数据库，数据只在这台电脑的 `.data/` 里。本地也要用 Yvonne 或 Yuki 的账号进入。
