import { I18nProvider } from "./i18n";
import Explorer from "./explorer/Explorer";
export default function App() {
  return (
    <I18nProvider>
      <Explorer />
    </I18nProvider>
  );
}
