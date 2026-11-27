import type { Metadata } from "next";
import ToolLayout from "../components/tool-layout";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms of Use",
  description:
    "Terms for Filekind browser-based image, PDF, and ClickUp Chat export tools.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <ToolLayout
      active="info"
      breadcrumbs={[{ name: "Home", href: "/" }, { name: "Terms" }]}
    >
      <article className="article">
        <header className="article-header">
          <p className="eyebrow">Legal</p>
          <h1>Terms of use</h1>
          <p className="intro-copy">
            By using Filekind, you agree to use the tools lawfully and only with files, accounts, and data you are
            authorized to access.
          </p>
        </header>
        <div className="article-body">
          <section className="article-section">
            <h2>Browser-based tools</h2>
            <p>
              Image and PDF files are processed in your browser. The ClickUp Chat exporter fetches messages from
              ClickUp and formats them locally; Filekind does not store those messages. Your ClickUp token remains in
              the current page and is sent to ClickUp, or to a custom proxy if you choose one. You are responsible
              for reviewing the permissions and privacy practices of any third-party service or proxy you use.
            </p>
          </section>
          <section className="article-section">
            <h2>Third-party services and licenses</h2>
            <p>
              ClickUp API use is subject to ClickUp&apos;s terms. Optional Pro license validation is handled by Polar,
              and checkout terms are shown by the checkout provider. A license key is stored in this browser&apos;s
              local storage after successful validation so the local feature unlock can be remembered.
            </p>
          </section>
          <section className="article-section">
            <h2>Availability and responsibility</h2>
            <p>
              Filekind is provided as available, without a guarantee that every browser or third-party API will
              support every feature. Keep your own copies of important data and verify exported files before relying
              on them.
            </p>
          </section>
          <section className="article-section">
            <h2>Contact</h2>
            <p>
              Questions about these terms? Contact{" "}
              <a href="mailto:support@filekind.tech">support@filekind.tech</a>.
            </p>
          </section>
        </div>
      </article>
    </ToolLayout>
  );
}
