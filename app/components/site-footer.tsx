import Link from "next/link";
import { footerColumns } from "@/lib/content/links";

export default function SiteFooter({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer className="site-footer site-footer-compact">
        <nav className="compact-footer-nav" aria-label="Essential site links">
          <Link href="/">Home</Link>
          <Link href="/image-tools">Image tools</Link>
          <Link href="/pdf-tools">PDF tools</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/refund">Refunds</Link>
          <a href="mailto:support@filekind.tech">Support</a>
        </nav>
        <div className="compact-footer-bottom">
          <p>ClickUp messages are processed in your browser and are not stored by Filekind.</p>
          <span>© 2026 Filekind</span>
        </div>
      </footer>
    );
  }

  return (
    <footer className="site-footer">
      <div className="footer-grid">
        {footerColumns.map((column) => (
          <nav className="footer-column" key={column.heading} aria-label={`${column.heading} links`}>
            <h2 className="footer-heading">{column.heading}</h2>
            <ul>
              {column.links.map((link) => (
                <li key={`${link.href}-${link.label}`}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="footer-bottom">
        <p>
          Image and PDF tools process files in your browser. ClickUp Chat exports are also formatted locally; chat data
          is fetched from ClickUp and is not stored by Filekind.
        </p>
        <p className="footer-meta">
          <span>© 2026 Filekind</span>
          <Link href="/about">About</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/refund">Refunds</Link>
          <a href="mailto:support@filekind.tech">Support</a>
          <Link href="/analytics">Analytics</Link>
          <Link href="/directory">Site directory</Link>
          <Link href="/glossary">Glossary</Link>
          <Link href="/compare">Comparisons</Link>
          <a href="/feed.xml">RSS</a>
        </p>
      </div>
    </footer>
  );
}
