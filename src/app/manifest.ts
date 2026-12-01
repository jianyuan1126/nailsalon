import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "甲记",
    short_name: "甲记",
    description: "美甲预约、顾客生日提醒、收银",
    start_url: "/",
    display: "standalone",
    background_color: "#f3ece4",
    theme_color: "#8e2a38",
    lang: "zh-CN",
  };
}
