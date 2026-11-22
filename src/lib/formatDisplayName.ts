/**
 * Anzeigename für Listen/Akten.
 * Vor- und Nachname IMMER ausgeschrieben — keine „Vorname N.“-Kürzung.
 * display_alias nur wenn er nicht selbst gekürzt wirkt (kein einzelner Buchstabe + Punkt).
 */
export function resolvePersonLabel(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  email?: string | null,
  displayAlias?: string | null
): string {
  const alias = displayAlias?.trim();
  // Ignore privacy-style aliases like "Lilli R." — full name wins.
  if (alias && !/^[A-Za-zÄÖÜäöüß]+\s+[A-Za-zÄÖÜäöüß]\.$/.test(alias)) {
    return alias;
  }
  return formatDisplayName(firstName, lastName, email);
}

/** Full name: "Andreas Gretzinger" (never abbreviated). */
export function formatDisplayName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  email?: string | null
): string {
  const first = firstName?.trim();
  const last = lastName?.trim();
  if (first && last) return `${first} ${last}`;
  if (first) return first;
  if (last) return last;
  if (email) {
    const local = email.split("@")[0];
    return local.charAt(0).toUpperCase() + local.slice(1);
  }
  return "Nutzer";
}

export function formatInitials(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  email?: string | null
): string {
  const first = firstName?.trim();
  const last = lastName?.trim();
  if (first && last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }
  if (first) return first.charAt(0).toUpperCase();
  if (email) return email.charAt(0).toUpperCase();
  return "?";
}
