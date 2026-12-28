import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <h1 className="title">That recipe isn&apos;t here</h1>
      <p className="lead">It may have been removed.</p>
      <Link className="btn btn-main" href="/recipes">All recipes</Link>
    </main>
  );
}
