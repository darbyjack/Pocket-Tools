export interface LicenseNoticeSection {
  readonly title: string;
  readonly text: string;
}

const NOTICE_HEADINGS = [
  "QuickJS-NG",
  "quickjs-emscripten and synchronized QuickJS-NG WASM packages",
  "React Native Vector Icons",
  "Lucide icons and font material",
  "Feather-derived Lucide glyphs",
  "caniuse-lite and Can I Use data",
  "glob and Blue Oak licensed packages",
  "Lightning CSS",
  "node-forge",
  "Bolts Tasks",
  "Generated dependency notices",
] as const;

export function parseLicenseNoticeSections(notices: string): readonly LicenseNoticeSection[] {
  const lines = notices.split("\n");
  const sections: LicenseNoticeSection[] = [];
  let title = "Third-party notices";
  let body: string[] = [];

  for (const line of lines) {
    const heading = /^## (.+)$/u.exec(line)?.[1];
    if (
      heading !== undefined &&
      NOTICE_HEADINGS.includes(heading as (typeof NOTICE_HEADINGS)[number])
    ) {
      const text = body.join("\n").trim();
      if (text.length > 0) sections.push({ title, text });
      title = heading;
      body = [];
      continue;
    }
    body.push(line);
  }

  const finalText = body.join("\n").trim();
  if (finalText.length > 0) sections.push({ title, text: finalText });
  return sections;
}

export function matchesLicenseSearch(section: LicenseNoticeSection, query: string): boolean {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return (
    normalizedQuery.length === 0 ||
    section.title.toLocaleLowerCase().includes(normalizedQuery) ||
    section.text.toLocaleLowerCase().includes(normalizedQuery)
  );
}
