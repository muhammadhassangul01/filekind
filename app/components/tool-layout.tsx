"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import JsonLd from "./json-ld";
import SiteFooter from "./site-footer";
import { breadcrumbSchema, type Crumb } from "@/lib/seo";

export type NavKey =
  | "home"
  | "clickup"
  | "compressor"
  | "resize"
  | "converter"
  | "images-pdf"
  | "pdf-images"
  | "pdf-tools"
  | "merge-pdf"
  | "split-pdf"
  | "compress-pdf"
  | "rotate-pdf"
  | "guides"
  | "glossary"
  | "compare"
  | "directory"
  | "info";

const navItems = [
  { href: "/", label: "ClickUp Chat", key: "clickup" as const, match: ["clickup", "home"] },
  { href: "/image-tools", label: "Image tools", key: "info" as const, match: ["info", "compressor", "resize", "converter", "images-pdf", "pdf-images"] },
  { href: "/pdf-tools", label: "PDF tools", key: "pdf-tools" as const, match: ["pdf-tools", "merge-pdf", "split-pdf", "compress-pdf", "rotate-pdf"] },
  { href: "/guides", label: "Guides", key: "guides" as const, match: ["guides"] },
  { href: "/about", label: "About", key: "info" as const, match: [] },
];

const homeCrumb: Crumb = { name: "Home", href: "/" };

const defaultCrumbs: Partial<Record<NavKey, Crumb[]>> = {
  clickup: [homeCrumb],
  compressor: [homeCrumb, { name: "Compress image" }],
  resize: [homeCrumb, { name: "Resize image" }],
  converter: [homeCrumb, { name: "Convert image" }],
  "images-pdf": [homeCrumb, { name: "Images to PDF" }],
  "pdf-images": [homeCrumb, { name: "PDF to images" }],
  "pdf-tools": [homeCrumb, { name: "PDF tools" }],
  "merge-pdf": [homeCrumb, { name: "PDF tools", href: "/pdf-tools" }, { name: "Merge PDF" }],
  "split-pdf": [homeCrumb, { name: "PDF tools", href: "/pdf-tools" }, { name: "Split PDF" }],
  "compress-pdf": [homeCrumb, { name: "PDF tools", href: "/pdf-tools" }, { name: "Compress PDF" }],
  "rotate-pdf": [homeCrumb, { name: "PDF tools", href: "/pdf-tools" }, { name: "Rotate PDF" }],
  guides: [homeCrumb, { name: "Guides" }],
  glossary: [homeCrumb, { name: "Glossary" }],
  compare: [homeCrumb, { name: "Comparisons" }],
  directory: [homeCrumb, { name: "Site directory" }],
  info: [homeCrumb],
};

function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length < 2) return null;
  return (
    <>
      <JsonLd data={breadcrumbSchema(items)} />
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          {items.map((item, index) => {
            const isLast = index === items.length - 1;
            return (
              <li key={`${item.name}-${index}`}>
                {item.href && !isLast ? (
                  <Link href={item.href}>{item.name}</Link>
                ) : (
                  <span aria-current="page">{item.name}</span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}

export default function ToolLayout({
  children,
  active,
  breadcrumbs,
  compactFooter = false,
}: {
  children: React.ReactNode;
  active: NavKey;
  breadcrumbs?: Crumb[];
  compactFooter?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const crumbs = breadcrumbs ?? defaultCrumbs[active] ?? [homeCrumb];
  useEffect(() => {
    if (!menuOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    document.body.classList.add("menu-is-open");
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.classList.remove("menu-is-open");
    };
  }, [menuOpen]);
  return (
    <>
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Filekind home"><span className="brand-mark" aria-hidden="true"><span className="brand-mark-fold" /></span>Filekind</Link>
        <button className="menu-button" type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} aria-controls="image-tools-nav" onClick={() => setMenuOpen((open) => !open)}>
          <span className="menu-icon" aria-hidden="true"><span /><span /><span /></span>
        </button>
        {menuOpen && <button className="menu-backdrop" type="button" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />}
        <nav className={`nav-links ${menuOpen ? "open" : ""}`} id="image-tools-nav" aria-label="Image tools">
          {navItems.map((item) => (
            <Link key={item.href} onClick={() => setMenuOpen(false)} href={item.href} aria-current={item.match.includes(active) ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="page">
        <Breadcrumbs items={crumbs} />
        {children}
      </main>
      <SiteFooter compact={compactFooter} />
    </>
  );
}

export function FileDrop({ accept, onFile, busy, inputId, selectImageLabel }: { accept: string; onFile: (file: File) => void; busy: boolean; inputId: string; selectImageLabel?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onFile(file);
    event.target.value = "";
  }

  function handleDrop(event: React.DragEvent<HTMLLabelElement | HTMLDivElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  }

  const prompt = <>
    <span className="upload-icon" aria-hidden="true">+</span>
    <strong>{busy ? "Working on your image..." : "Choose an image or drop it here"}</strong>
    <span>JPEG, PNG, or static WebP · up to 2,000,000 px per side</span>
  </>;

  if (selectImageLabel) {
    return (
      <div className="dropzone" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
        {prompt}
        <button className="primary-button dropzone-cta" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
          {selectImageLabel}
        </button>
        <input ref={inputRef} className="file-input" id={inputId} type="file" accept={accept} onChange={handleChange} disabled={busy} aria-label={selectImageLabel} />
      </div>
    );
  }

  return (
    <label className="dropzone" htmlFor={inputId} onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
      {prompt}
      <input ref={inputRef} className="file-input" id={inputId} type="file" accept={accept} onChange={handleChange} disabled={busy} />
    </label>
  );
}
