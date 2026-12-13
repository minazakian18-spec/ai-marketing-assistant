"use client";
import { ErrorScreen } from "@/components/error-screen";

// Errors inside a page: Mafix-styled instead of the default English screen.
export default function Error({ error }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} />;
}
