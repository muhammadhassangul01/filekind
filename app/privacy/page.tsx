import type { Metadata } from "next";
import Link from "next/link";
import ToolLayout from "../components/tool-layout";
import JsonLd from "../components/json-ld";
import { pageMetadata, webpageSchema } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy Policy: Your Files Never Leave Your Device",
  description:
    "Filekind processes files in your browser and stores only limited anonymous page and click counts. Read what is and is not collected.",
  path: "/privacy",
  keywords: ["filekind privacy", "image tool privacy", "no upload image converter", "data policy"],
});

export default function PrivacyPage() {
  const path = "/privacy";
  const updated = "2026-10-08";
  return (
    <ToolLayout active="info" breadcrumbs={[{ name: "Home", href: "/" }, { name: "Privacy" }]}>
      <JsonLd
        data={[
          webpageSchema({
            title: "Privacy policy",
            description: "How Filekind handles files and limited anonymous analytics.",
            path,
            updated,
          }),
        ]}
      />
      <article className="article">
        <header className="article-header">
          <p className="eyebrow">Privacy</p>
          <h1>Privacy policy</h1>
          <p className="intro-copy">
            Your image and PDF files are processed in your browser and are never uploaded to Filekind. ClickUp Chat
            data is fetched from ClickUp and formatted locally; this page explains those requests and the limited
            anonymous usage counts Filekind records.
          </p>
          <p className="article-meta">
            Last updated <time dateTime={updated}>{updated}</time>
          </p>
        </header>

        <div className="article-body">
          <section className="article-section" aria-labelledby="files">
            <h2 id="files">Your files stay on your device</h2>
            <p>
              Images and PDFs you choose are read directly in your browser tab. Decoding, resizing, compressing,
              converting, and PDF assembly all happen locally, and the result is offered as a download. No image, PDF,
              filename, or file content is transmitted to Filekind, because there is no upload endpoint for them.
            </p>
            <p>
              When you close or reload the tab, the working copies held in memory are discarded. Filekind has no
              accounts, no cloud storage, and no file history.
            </p>
          </section>

          <section className="article-section" aria-labelledby="analytics">
            <h2 id="analytics">Limited anonymous analytics</h2>
            <p>
              To understand which tools are useful, Filekind sends aggregate page-view and interaction counts for
              public pages. The event includes a normalised page path and a generic interaction type such as a
              button click, file selection, form-control change, or internal link. It never includes the text you
              enter, a file name, or the URL query string. Counts are grouped by UTC day and country.
            </p>
            <ul>
              <li>No cookies are set and no advertising or tracking scripts are loaded.</li>
              <li>The analytics Worker does not store raw IP addresses, filenames, file contents, query strings, or fingerprints.</li>
              <li>No persistent visitor identifiers are created, so these are event counts rather than unique-person counts.</li>
              <li>Aggregate rows are retained for up to 90 days and then automatically deleted.</li>
            </ul>
            <p>
              The in-app analytics dashboard displays only these aggregate counts. They are never sold or shared with
              advertisers.
            </p>
          </section>

          <section className="article-section" aria-labelledby="clickup-chat">
            <h2 id="clickup-chat">ClickUp Chat data and license validation</h2>
            <p>
              The ClickUp Chat exporter sends your API token and requested workspace or channel API calls from your
              browser to ClickUp. Returned messages are held in the page while you preview or export them; Filekind
              does not upload or store chat content or your ClickUp token. If you enter a custom proxy URL, that
              proxy receives your token and API responses and its own privacy practices apply.
            </p>
            <p>
              If you validate a Pro license, the license key and organization ID are sent to Polar for validation.
              After Polar grants the key, the key is saved in this browser&apos;s local storage to remember the unlock.
              Remove it using the tool&apos;s license control or clear this browser&apos;s site data.
            </p>
          </section>

          <section className="article-section" aria-labelledby="hosting">
            <h2 id="hosting">Hosting and delivery</h2>
            <p>
              The site is delivered as static files through Cloudflare Pages, and usage events are handled by a
              Cloudflare Worker. Like any host, Cloudflare processes standard request data to deliver and secure the
              site under its own terms. That data never includes your image or PDF files, which are never requested by
              the server.
            </p>
          </section>

          <section className="article-section" aria-labelledby="third-parties">
            <h2 id="third-parties">Third parties</h2>
            <p>
              Filekind loads no third-party ads, social widgets, or external fonts. In addition to its own pages and
              optional anonymous usage events, the ClickUp Chat exporter contacts ClickUp and, when you validate a
              license, Polar. These requests are initiated only when you use those features.
            </p>
          </section>

          <section className="article-section" aria-labelledby="choices">
            <h2 id="choices">Your choices</h2>
            <p>
              You can avoid the optional usage endpoint by blocking it in your browser. Image and PDF processing
              works locally, but the ClickUp Chat exporter needs network access to ClickUp, and optional Pro
              validation needs access to Polar.
            </p>
            <p className="tool-links">
              <Link href="/about">About Filekind</Link> · <Link href="/directory">Site directory</Link> ·{" "}
              <a href="mailto:support@filekind.tech">support@filekind.tech</a> ·{" "}
              <a href="https://github.com/muhammadhassangul01/filekind/issues">Questions or feedback</a>
            </p>
          </section>

          <section className="article-section" aria-labelledby="changes">
            <h2 id="changes">Changes to this policy</h2>
            <p>
              If the measurement practice changes, this page will be updated with a new date at the top. Continued use
              of the site after an update means you accept the revised policy.
            </p>
          </section>
        </div>
      </article>
    </ToolLayout>
  );
}
