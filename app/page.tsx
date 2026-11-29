import type { Metadata } from "next";
import ToolLayout from "./components/tool-layout";
import ClickUpChatExporter from "./components/clickup-chat-exporter";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Export ClickUp Chat to PDF, Markdown & CSV",
  description:
    "Export ClickUp channel messages to a printable PDF, Markdown, or CSV transcript privately in your browser.",
  path: "/",
  keywords: [
    "export ClickUp chat",
    "ClickUp chat to PDF",
    "ClickUp chat export",
    "ClickUp messages to CSV",
    "ClickUp messages to Markdown",
  ],
});

export default function Home() {
  return (
    <ToolLayout active="clickup" compactFooter breadcrumbs={[{ name: "Home" }]}>
      <ClickUpChatExporter />
    </ToolLayout>
  );
}
