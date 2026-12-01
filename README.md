# 甲记

美甲店用的一本账：预约、顾客、收银。

手机浏览器打开就能用，也可以加到主屏幕，看起来像一个 App。柜台电脑用同一个网址。Android 和 iPhone 都能开，不用上架应用商店。

## 能做什么

- 美甲师：一开始有 Yuki，可以再加人、改名，或者让某人先休息。
- 预约：顾客、美甲师、开始和结束时间。
- 顾客：名字、手机号、生日。生日前 30 天会出现在「今日」。
- 收银：选顾客和项目，现金或 TnG。Nail art 设计和 CNY surcharge 的价格自己填。
- 账本：看今天、本月或全部收款，记错了可以撤销。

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

1. Add New → Project，导入刚才的 GitHub 仓库。框架认成 Next.js 就不用改。
2. 展开 Environment Variables，加上 `SALON_PASSWORD`。值是店里打开这本账的密码。Production 和 Preview 都勾上。Deploy。
3. 打开这个项目的 Storage，安装 Marketplace 里的 **Neon**。选 Create New Neon Account。地区选 Singapore。把 Auth 关掉，Realtime 不要开。不要填 Custom Prefix。方案选免费档。
4. Connect to Project，选刚建的项目，Production 和 Preview 都连上。Neon 会自己写入 `DATABASE_URL` 和 `DATABASE_URL_UNPOOLED`。
5. 回到 Deployments，对最新的正式部署点 Redeploy。这一步才会建表。正式库里一开始只有美甲师 Yuki。
6. 打开网站，输入店里密码。手机可以加到主屏幕。用完点「锁上」。

预览部署和正式部署的数据是分开的。

可以先用 Vercel 和 Neon 的免费档。这本账不是收款服务。如果 Vercel 认为店里的网站要换付费方案，部署页面会自己提示。Neon 的免费额度够一家店记账。

本地 `npm run dev` 不会连线上数据库，数据只在这台电脑的 `.data/` 里，也不需要密码。
