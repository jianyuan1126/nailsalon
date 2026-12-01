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

## 资料放在哪里

顾客电话、生日和收款存在这个应用自己的数据库里。发布时请选 **仅自己**（如果没有团队选项，就选 private）。不要选公开，否则不该看到这些资料的人也能打开。

选团队的话，同一个 Cursor 团队里的人都能看见这本账。预览环境和正式环境的数据是分开的。
