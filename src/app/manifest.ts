import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kitro Nail Salon",
    short_name: "Kitro",
    description: "美甲预约、顾客生日提醒、收银",
    start_url: "/",
    display: "standalone",
    background_color: "#f3ece4",
    theme_color: "#b76e79",
    icons: [{ src: "/kitro-logo.jpg", sizes: "960x958", type: "image/jpeg" }],
    lang: "zh-CN",
  };
}
