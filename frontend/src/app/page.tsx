import { IdentityExperience } from "@/features/identity/components/identity-experience";
import { AppPreferencesProvider } from "@/features/preferences/preferences-provider";

export default function Home() {
  return (
    <AppPreferencesProvider>
      <IdentityExperience />
    </AppPreferencesProvider>
  );
}
