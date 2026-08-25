import type { SupportedLanguage } from "../../i18n";

export function formatCompletedTourDate(
  isoDate: string,
  language: SupportedLanguage
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match || language !== "de") return isoDate;
  return `${match[3]}.${match[2]}.${match[1]}`;
}
