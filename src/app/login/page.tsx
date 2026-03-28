import { redirectAuthenticatedUserFromLogin } from "../../lib/session";

type LoginPageProps = {
  searchParams?: Promise<{
    error?: string | string[];
  }>;
};

function hasLoginError(errorParam: string | string[] | undefined): boolean {
  if (Array.isArray(errorParam)) {
    return errorParam.includes("1");
  }

  return errorParam === "1";
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  await redirectAuthenticatedUserFromLogin();

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const showError = hasLoginError(resolvedSearchParams?.error);

  return (
    <main className="journal-page">
      <section className="journal-shell login-shell">
        <h1 className="journal-title">Login</h1>
        <form method="post" action="/auth/login" className="login-form" noValidate>
          <label htmlFor="email" className="login-label">
            Email
          </label>
          <input id="email" name="email" type="email" className="login-input" autoComplete="email" required />

          <label htmlFor="password" className="login-label">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            className="login-input"
            autoComplete="current-password"
            required
          />

          {showError ? (
            <p className="login-error" role="alert">
              Invalid email or password.
            </p>
          ) : null}

          <button type="submit" className="journal-button login-submit">
            Sign In
          </button>
        </form>
      </section>
    </main>
  );
}
