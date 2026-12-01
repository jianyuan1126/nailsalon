import { connection } from "next/server";
import { json } from "@/lib/guard";
import { salonPassword } from "@/lib/salon-access";

export async function GET() {
  await connection();
  const mode = process.env.CURSOR_APP_ID ? "cursor" : salonPassword() !== "" ? "password" : "open";
  return json({ mode });
}
