import type { Metadata } from "next";
import ToolLayout from "../components/tool-layout";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Refund Policy",
  description:
    "Refund and purchase support for Filekind Pro passes, with client-side processing details.",
  path: "/refund",
});

export default function RefundPage() {
  return (
    <ToolLayout
      active="info"
      breadcrumbs={[{ name: "Home", href: "/" }, { name: "Refunds" }]}
    >
      <article className="article">
        <header className="article-header">
          <p className="eyebrow">Support</p>
          <h1>Refund policy</h1>
          <p className="intro-copy">
            Need help with a Filekind Pro Pass purchase? Contact us and include the email or order reference used at
            checkout.
          </p>
        </header>
        <div className="article-body">
          <section className="article-section">
            <h2>Purchase and refund requests</h2>
            <p>
              Pro Pass purchases are handled by the checkout provider. For a refund or billing question, email{" "}
              <a href="mailto:support@filekind.tech">support@filekind.tech</a> with your order details. We will
              review the request under the terms shown at checkout and applicable consumer-protection rules. Do not
              send your ClickUp API token or chat content in a support email.
            </p>
          </section>
          <section className="article-section">
            <h2>How the tools process your data</h2>
            <p>
              Image and PDF processing happens in your browser. ClickUp Chat messages are fetched from ClickUp and
              formatted locally; Filekind does not store them. Refund requests and license validation do not require
              uploading chat transcripts.
            </p>
          </section>
        </div>
      </article>
    </ToolLayout>
  );
}
