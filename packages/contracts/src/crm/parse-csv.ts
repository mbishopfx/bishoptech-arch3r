export type CrmCsvRow = {
  name: string;
  company: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  sourceUrl: string | null;
  stage: string | null;
  tags: string[];
  summary: string | null;
};

const HEADER: Record<string, keyof CrmCsvRow | "tags"> = {
  name: "name",
  fullname: "name",
  contact: "name",
  company: "company",
  organization: "company",
  org: "company",
  title: "title",
  role: "title",
  email: "email",
  phone: "phone",
  telephone: "phone",
  website: "website",
  url: "website",
  source: "sourceUrl",
  sourceurl: "sourceUrl",
  link: "sourceUrl",
  stage: "stage",
  status: "stage",
  tags: "tags",
  tag: "tags",
  notes: "summary",
  note: "summary",
  summary: "summary",
};

function unescapeCell(value: string): string {
  return value.replaceAll('""', '"').trim();
}

/** Splits one CSV line, including quoted commas. */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else quoted = !quoted;
      continue;
    }
    if (char === "," && !quoted) {
      cells.push(unescapeCell(current));
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(unescapeCell(current));
  return cells;
}

function headerKey(cell: string): keyof CrmCsvRow | "tags" | null {
  const key = cell.toLowerCase().replace(/[^a-z]/g, "");
  return HEADER[key] ?? null;
}

/** Reads a headered CSV into lead rows. Rows with no name and no email are skipped by the caller. */
export function parseCrmCsv(text: string): CrmCsvRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0] ?? "").map(headerKey);
  const rows: CrmCsvRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const row: CrmCsvRow = {
      name: "",
      company: null,
      title: null,
      email: null,
      phone: null,
      website: null,
      sourceUrl: null,
      stage: null,
      tags: [],
      summary: null,
    };
    headers.forEach((field, index) => {
      const value = cells[index]?.trim() ?? "";
      if (!field || !value) return;
      if (field === "tags") {
        row.tags = value
          .split(/[|;]/)
          .map((tag) => tag.trim())
          .filter(Boolean);
        return;
      }
      if (field === "name") row.name = value;
      else row[field] = value;
    });
    if (!row.name && row.email) row.name = row.email;
    if (row.name) rows.push(row);
  }
  return rows;
}

/** A Google Sheet link becomes its CSV export. Other links are returned unchanged. */
export function sheetExportUrl(sourceUrl: string): string {
  const match = sourceUrl.match(/docs\.google\.com\/spreadsheets\/d\/([^/]+)/);
  if (!match?.[1]) return sourceUrl;
  return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
}
