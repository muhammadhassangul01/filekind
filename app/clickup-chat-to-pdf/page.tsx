import type { Metadata } from "next";
import ToolLayout from "../components/tool-layout";
import ClickUpChatExporter from "../components/clickup-chat-exporter";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Export ClickUp Chat to PDF, Markdown & CSV",
  description:
    "Export ClickUp Chat channels and messages to printable PDF, Markdown, or CSV in your browser. Preview 25 messages free, or unlock full exports with Pro.",
  path: "/clickup-chat-to-pdf",
  keywords: [
    "export ClickUp chat",
    "ClickUp chat to PDF",
    "ClickUp chat export",
    "ClickUp messages to CSV",
    "ClickUp messages to Markdown",
  ],
});

export default function ClickUpChatToPdfPage() {
  return (
    <ToolLayout
      active="info"
      compactFooter
      breadcrumbs={[
        { name: "Home", href: "/" },
        { name: "ClickUp Chat to PDF" },
      ]}
    >
      <ClickUpChatExporter />
    </ToolLayout>
  );
}
