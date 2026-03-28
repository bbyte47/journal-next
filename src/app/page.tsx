import { redirect } from "next/navigation";
import { todayDateParam } from "../lib/journal-date";
import { getServerSession } from "../lib/session";

export default async function HomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  redirect(`/journal/${todayDateParam()}`);
}
