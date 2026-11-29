import { toast } from "sonner"

export interface XlsSheet {
  name: string
  rows: Record<string, unknown>[]
  footerRow?: Record<string, unknown>
}

/** Client-side CSV export — stands in for the backend's xlsx/PDF generation. */
export function exportCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) {
    toast.error("Nothing to export", { description: "The current filter returned no rows." })
    return
  }
  const headers = Object.keys(rows[0])
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n")

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  toast.success("Export ready", { description: `${rows.length} rows written to ${filename}` })
}

const escapeXml = (v: unknown) =>
  (v === null || v === undefined ? "" : String(v))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")

const sanitizeSheetName = (name: string) =>
  name.replace(/[:\\/?*\[\]]/g, "").slice(0, 31) || "Sheet"

/** Client-side Microsoft Excel multi-sheet (.xls) SpreadsheetML export. */
export function exportMultiSheetXls(filename: string, sheets: XlsSheet[]) {
  const validSheets = sheets.filter((s) => s.rows && s.rows.length > 0)
  if (!validSheets.length) {
    toast.error("Nothing to export", { description: "The current filter returned no rows." })
    return
  }

  const xlsFilename = filename.replace(/\.(csv|xlsx?)$/i, "") + ".xls"

  const worksheetsXml = validSheets
    .map((s) => {
      const headers = Object.keys(s.rows[0])
      const headerXml = `<Row ss:StyleID="Header">${headers
        .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
        .join("")}</Row>`

      const rowsXml = s.rows
        .map(
          (r) =>
            `<Row>${headers
              .map((h) => {
                const val = r[h]
                const isNum = typeof val === "number" && Number.isFinite(val)
                const type = isNum ? "Number" : "String"
                return `<Cell><Data ss:Type="${type}">${escapeXml(val)}</Data></Cell>`
              })
              .join("")}</Row>`,
        )
        .join("\n")

      const footerXml = s.footerRow
        ? `\n<Row ss:StyleID="Total">${headers
            .map((h) => {
              const val = s.footerRow![h]
              const isNum = typeof val === "number" && Number.isFinite(val)
              const type = isNum ? "Number" : "String"
              return `<Cell><Data ss:Type="${type}">${escapeXml(val)}</Data></Cell>`
            })
            .join("")}</Row>`
        : ""

      return ` <Worksheet ss:Name="${escapeXml(sanitizeSheetName(s.name))}">
  <Table>
   ${headerXml}
   ${rowsXml}${footerXml}
  </Table>
 </Worksheet>`
    })
    .join("\n")

  const totalRowCount = validSheets.reduce((sum, s) => sum + s.rows.length, 0)

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="11"/>
  </Style>
  <Style ss:ID="Header">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#001E60" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Total">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1"/>
   <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
  </Style>
 </Styles>
${worksheetsXml}
</Workbook>`

  const blob = new Blob(["\uFEFF" + xml], {
    type: "application/vnd.ms-excel;charset=utf-8",
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = xlsFilename
  a.click()
  URL.revokeObjectURL(url)
  toast.success("Export ready", {
    description: `${totalRowCount} rows across ${validSheets.length} sheet${validSheets.length > 1 ? "s" : ""} written to ${xlsFilename}`,
  })
}

/** Client-side Microsoft Excel (.xls) SpreadsheetML export for a single sheet. */
export function exportXls(
  filename: string,
  rows: Record<string, unknown>[],
  sheetName = "Leads",
  footerRow?: Record<string, unknown>,
) {
  exportMultiSheetXls(filename, [{ name: sheetName, rows, footerRow }])
}
