import { headers } from "next/headers";
import { auth, ensureAdminUser } from "./auth";
import { redirect } from "next/navigation";
import { todayDateParam } from "./journal-date";

export async function getServerSession() {
  await ensureAdminUser();

  return auth.api.getSession({
    headers: await headers()
  });
}

export async function requireServerSession() {
  const session = await getServerSession();

  if (!session) {
    redirect("/login");
  }

  return session;
}

export async function redirectAuthenticatedUserFromLogin() {
  const session = await getServerSession();
  if (session) {
    redirect(`/journal/${todayDateParam()}`);
  }
}
