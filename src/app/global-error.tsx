"use client";
import { ErrorScreen } from "@/components/error-screen";

// Errors in the root layout: replaces the whole document, so it brings its
// own <html> and <body>.
export default function GlobalError({ error }: { error: unknown; retry: () => void }) {
  return (
    <html lang="nl">
      <body style={{ margin: 0 }}>
        <title>Er ging iets mis · Mafix</title>
        <ErrorScreen error={error} />
      </body>
    </html>
  );
}
