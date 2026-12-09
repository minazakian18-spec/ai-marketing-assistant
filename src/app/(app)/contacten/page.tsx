import { PageLayout } from "@/components/page-layout";
import { ContactsManager } from "@/components/contacts/contacts-manager";
export default function ContactsPage() {
  return (
    <PageLayout title="Contacten" subtitle="Je klanten en e-mailcontacten, in groepen voor gerichte campagnes.">
      <ContactsManager />
    </PageLayout>
  );
}
