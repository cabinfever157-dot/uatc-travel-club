import Link from "next/link";
import type { ReactNode } from "react";

export default function PolicyLayout({ children }: { children: ReactNode }) {
  return <main className="min-h-screen bg-cream px-5 py-12 text-ink">
    <article className="mx-auto max-w-2xl space-y-5 leading-relaxed [&_a]:underline [&_h1]:font-display [&_h1]:text-5xl [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold">
      <Link href="/#join-club">← University Alumni Travel Club</Link>
      {children}
      <p>Questions or requests? Email <a href="mailto:info@ideservepage1.com">info@ideservepage1.com</a>.</p>
    </article>
  </main>;
}
