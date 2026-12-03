// CSV files for spreadsheet programs: quoted where needed, with a byte order mark so Excel reads the text as UTF-8.

// quote when needed, and keep spreadsheet programs from running cell text as a formula
export const csvCell = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    const safe = /^[\t\r]|^\s*[=+\-@|]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const toCsv = (rows: (string | number | null | undefined)[][]) => rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";

// a download response; the file name gets today's date
export const csvResponse = (body: string, name: string) => new Response("﻿" + body, {
    headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
    },
});
