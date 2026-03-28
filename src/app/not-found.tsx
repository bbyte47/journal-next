import Link from "next/link";

export default function NotFound() {
  return (
    <main className="app-shell">
      <h1>Page not found</h1>
      <p>The requested page could not be found.</p>
      <p>
        <Link href="/">Return home</Link>
      </p>
    </main>
  );
}
