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

网站放在你自己的 Vercel 账号，数据库用你自己的 Postgres（Neon 或 Vercel 里接上的 Postgres）。不要把连接字符串或店里密码发到聊天里，只填在 Vercel 的环境变量。

需要两个变量：

| 变量 | 填什么 |
| --- | --- |
| `DATABASE_URL` | 带连接池的地址。Neon 叫 pooled。Vercel Postgres 会写成 `POSTGRES_URL`，甲记也会认。 |
| `SALON_PASSWORD` | 店里打开这本账的密码。知道密码的人能看见顾客电话和收款。 |

建表用直连地址，不经过连接池。有的话再加 `DATABASE_URL_UNPOOLED`，或 Vercel 的 `POSTGRES_URL_NON_POOLING`。每次部署都会跑迁移。正式库第一次打开时只有美甲师 Yuki，没有预览用的顾客。

Vercel 的预览部署和正式部署数据分开。

这家店在收钱，属于商业用途。Vercel 的免费个人方案通常不包含商业网站，可能会要求付费方案。Neon 有适合一家店用量的免费额度，超出才计费。两个账号都要你自己注册，我登不进去。

这本账的代码在 Cursor 里，不在 GitHub，所以 Vercel 网页上的 “Import Git” 导不进来。在你自己的电脑上部署：

```bash
npm install
npx vercel login
npx vercel
```

在 Vercel 项目的 Settings → Environment Variables 填上上面的变量，Production 和 Preview 都要有，然后再：

```bash
npx vercel --prod
```

打开正式网址，输入店里密码。手机可以加到主屏幕。用完点「锁上」。

本地 `npm run dev` 不会连你的线上数据库，数据只在这台电脑的 `.data/` 里，也不需要密码。
