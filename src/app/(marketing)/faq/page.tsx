import type { Metadata } from "next";
import { Faq, generalFaq } from "@/components/marketing/faq";
import { pageMetadata } from "@/lib/site";
import "../../home.css";

export const metadata: Metadata = pageMetadata({
  title: "Veelgestelde vragen over Mafix",
  description: "Antwoorden op veelgestelde vragen over Mafix: wat het is, voor wie, koppelingen, AI-content, abonnementen, opzeggen en veiligheid.",
  path: "/faq",
});

// All questions; the homepage shows a short selection (homeFaq).
export default function FaqPage() {
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: generalFaq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <main className="home">
      <script
        type="application/ld+json"
        // Static, server-generated JSON (no user input); "<" is escaped.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
      />
      <Faq layout="split" items={generalFaq} heading="Veelgestelde vragen" />
    </main>
  );
}
