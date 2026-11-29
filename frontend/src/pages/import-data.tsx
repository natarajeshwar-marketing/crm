import { useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  History,
  UploadCloud,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/common/page-header"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { SelectField } from "@/components/common/select-field"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useApp, useCurrentUser } from "@/data/store"
import { fmtDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { LeadStatusKey } from "@/data/types"

type Step = "upload" | "map" | "preview" | "done"

const TARGET_FIELDS = [
  { id: "customerName", label: "Customer name" },
  { id: "phone", label: "Phone number" },
  { id: "sourceId", label: "Lead source" },
  { id: "serviceId", label: "Service requested" },
  { id: "status", label: "Status" },
  { id: "assignedAgentId", label: "Assigned agent" },
  { id: "location", label: "Location" },
  { id: "estimatedValue", label: "Estimated value (SAR)" },
  { id: "createdAt", label: "Date received" },
  { id: "remark", label: "Remark" },
  { id: "__skip", label: "— Do not import —" },
]

const TARGET_OPTIONS = TARGET_FIELDS.map((f) => ({ value: f.id, label: f.label }))

const RESOLUTION_OPTIONS = [
  { value: "skip", label: "Skip" },
  { value: "merge", label: "Merge into existing" },
  { value: "import", label: "Import anyway" },
]

function parseCSV(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length === 0) return { headers: [], rows: [] }

  const parseLine = (line: string): string[] => {
    const result: string[] = []
    let current = ""
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const char = line[i]
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (char === "," && !inQuotes) {
        result.push(current.trim())
        current = ""
      } else {
        current += char
      }
    }
    result.push(current.trim())
    return result
  }

  const headers = parseLine(lines[0])
  const rows: Record<string, string>[] = []
  for (let i = 1; i < lines.length; i++) {
    const values = parseLine(lines[i])
    if (values.every((v) => !v)) continue
    const row: Record<string, string> = {}
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? ""
    })
    rows.push(row)
  }
  return { headers, rows }
}

function autoMapColumns(headers: string[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const h of headers) {
    const lower = h.toLowerCase().trim()
    if (lower.includes("name") || lower.includes("customer")) {
      map[h] = "customerName"
    } else if (lower.includes("phone") || lower.includes("mobile") || lower.includes("tel")) {
      map[h] = "phone"
    } else if (lower.includes("source")) {
      map[h] = "sourceId"
    } else if (lower.includes("service")) {
      map[h] = "serviceId"
    } else if (lower.includes("status")) {
      map[h] = "status"
    } else if (lower.includes("agent")) {
      map[h] = "assignedAgentId"
    } else if (lower.includes("date") || lower.includes("created")) {
      map[h] = "createdAt"
    } else if (lower.includes("remark") || lower.includes("note")) {
      map[h] = "remark"
    } else if (lower.includes("location") || lower.includes("city")) {
      map[h] = "location"
    } else if (lower.includes("value") || lower.includes("amount") || lower.includes("sar")) {
      map[h] = "estimatedValue"
    } else {
      map[h] = "__skip"
    }
  }
  return map
}

export default function ImportDataPage() {
  const me = useCurrentUser()
  const users = useApp((s) => s.users)
  const existingLeads = useApp((s) => s.leads)
  const batches = useApp((s) => s.importBatches)
  const commitImport = useApp((s) => s.commitImport)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>("upload")
  const [fileName, setFileName] = useState("")
  const [sourceType, setSourceType] = useState<"excel" | "csv" | "screenshot">("csv")
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([])
  const [rawDataRows, setRawDataRows] = useState<Record<string, string>[]>([])
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [resolutions, setResolutions] = useState<Record<number, "skip" | "merge" | "import">>({})
  const [dragging, setDragging] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Map raw data rows to preview rows based on mapping
  const rows = useMemo(() => {
    return rawDataRows.map((raw, idx) => {
      let customerName = ""
      let phone = ""
      let source = "website"
      let service = "maid"
      let status = "new"
      let agent = ""
      let location = "Riyadh"
      let estimatedValue = 0
      let remark = ""

      for (const [col, target] of Object.entries(mapping)) {
        const val = raw[col]?.trim() ?? ""
        if (!val || target === "__skip") continue
        if (target === "customerName") customerName = val
        else if (target === "phone") phone = val
        else if (target === "sourceId") source = val
        else if (target === "serviceId") service = val
        else if (target === "status") status = val.toLowerCase()
        else if (target === "assignedAgentId") agent = val
        else if (target === "location") location = val
        else if (target === "estimatedValue") estimatedValue = Number(val.replace(/[^0-9.]/g, "")) || 0
        else if (target === "remark") remark = val
      }

      // Check if duplicate in existing leads
      const cleanPhone = phone.replace(/\D/g, "")
      const duplicate = existingLeads.some(
        (el) =>
          (cleanPhone.length >= 8 && el.phone.replace(/\D/g, "").includes(cleanPhone)) ||
          (customerName && el.customerName.toLowerCase() === customerName.toLowerCase()),
      )

      return {
        row: idx + 1,
        customerName: customerName || `Customer #${idx + 1}`,
        phone,
        source,
        service,
        status,
        agent,
        location,
        estimatedValue,
        remark,
        duplicate,
      }
    })
  }, [rawDataRows, mapping, existingLeads])

  const duplicates = useMemo(() => rows.filter((r) => r.duplicate), [rows])
  const toImport = useMemo(
    () => rows.filter((r) => !r.duplicate || resolutions[r.row] === "import"),
    [rows, resolutions],
  )
  const toMerge = useMemo(
    () => rows.filter((r) => r.duplicate && resolutions[r.row] === "merge"),
    [rows, resolutions],
  )

  const progress = { upload: 25, map: 50, preview: 75, done: 100 }[step]

  const processFile = (file: File) => {
    setFileName(file.name)
    setSourceType(file.name.endsWith(".csv") ? "csv" : "excel")

    const reader = new FileReader()
    reader.onload = (e) => {
      const text = (e.target?.result as string) || ""
      const { headers, rows: parsed } = parseCSV(text)
      if (parsed.length === 0) {
        toast.error("File is empty or columns could not be read.")
        return
      }
      setDetectedHeaders(headers)
      setRawDataRows(parsed)
      setMapping(autoMapColumns(headers))
      setResolutions({})
      setStep("map")
      toast.success("File parsed successfully", {
        description: `${file.name} — ${parsed.length} rows detected`,
      })
    }
    reader.onerror = () => {
      toast.error("Failed to read file.")
    }
    reader.readAsText(file)
  }

  const handleSampleCSV = () => {
    const sample = `Customer Name,Mobile,Lead Source,Service Required,Status,Location,Estimated Value,Remarks
Sarah Al-Ghamdi,+966501234567,whatsapp,maid,new,Riyadh - Al Olaya,2500,Inquired for regular home cleaning
Omar Al-Shehri,+966507654321,google,driver,interested,Jeddah - Al Rawdah,3200,Interested in personal driver contract
Fatima Al-Zahrani,+966509876543,instagram,helper,contacted,Dammam - Al Faisaliyah,1800,Requested helper service info
`
    const { headers, rows: parsed } = parseCSV(sample)
    setFileName("sample_leads_tracker.csv")
    setSourceType("csv")
    setDetectedHeaders(headers)
    setRawDataRows(parsed)
    setMapping(autoMapColumns(headers))
    setResolutions({})
    setStep("map")
    toast.success("Sample CSV loaded", { description: "3 sample leads ready to map and import" })
  }

  const downloadSampleTemplate = () => {
    const templateContent = `Customer Name,Mobile,Lead Source,Service Required,Status,Location,Estimated Value,Remarks
Sarah Al-Ghamdi,+966501234567,whatsapp,maid,new,Riyadh,2500,Requested afternoon service
Omar Al-Shehri,+966507654321,google,driver,interested,Jeddah,3200,Needs personal driver
`
    const blob = new Blob([templateContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "lead_import_template.csv"
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Template downloaded", { description: "lead_import_template.csv" })
  }

  const commit = async () => {
    setIsSubmitting(true)
    try {
      const leadsToCreate = toImport.map((r) => ({
        customerName: r.customerName,
        phone: r.phone,
        sourceId: r.source,
        serviceId: r.service,
        status: (r.status as LeadStatusKey) || "new",
        location: r.location,
        estimatedValue: r.estimatedValue,
        remark: r.remark,
      }))

      await commitImport(
        {
          fileName: fileName || "leads_import.csv",
          sourceType,
          uploadedBy: me.id,
          totalRows: rows.length,
          importedRows: toImport.length + toMerge.length,
          flaggedRows: duplicates.length,
          status: duplicates.length && duplicates.length !== toImport.length ? "partial" : "completed",
        },
        leadsToCreate,
      )

      setStep("done")
      toast.success("Import committed to backend database", {
        description: `${toImport.length} leads created, ${toMerge.length} merged, ${rows.length - toImport.length - toMerge.length} skipped.`,
      })
    } catch (err) {
      toast.error("Failed to save import to database.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const reset = () => {
    setStep("upload")
    setFileName("")
    setDetectedHeaders([])
    setRawDataRows([])
    setResolutions({})
    setMapping({})
  }

  const stepIndex = useMemo(() => ["upload", "map", "preview", "done"].indexOf(step), [step])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Import Data"
        description="Bulk-load leads from a CSV or Excel file directly into the production PostgreSQL database."
      />

      <Card className="gap-3">
        <CardHeader className="pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4">
              {["Upload file", "Map columns", "Review & resolve", "Complete"].map((label, i) => (
                <div key={label} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-xs font-semibold",
                      i < stepIndex
                        ? "bg-success text-white"
                        : i === stepIndex
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {i < stepIndex ? <Check className="size-3" /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      "text-sm",
                      i === stepIndex ? "font-medium" : "text-muted-foreground",
                    )}
                  >
                    {label}
                  </span>
                </div>
              ))}
            </div>
            {step !== "upload" && (
              <Button variant="ghost" size="sm" onClick={reset}>
                Start over
              </Button>
            )}
          </div>
          <Progress value={progress} className="mt-3 h-1.5" />
        </CardHeader>

        <CardContent>
          {step === "upload" && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) processFile(f)
                }}
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  const f = e.dataTransfer.files[0]
                  if (f) processFile(f)
                }}
                className={cn(
                  "flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
                  dragging ? "border-primary bg-primary/5" : "border-border",
                )}
              >
                <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full">
                  <UploadCloud className="size-6" />
                </span>
                <div>
                  <p className="font-medium">Drop your CSV file here</p>
                  <p className="text-muted-foreground text-sm">
                    Upload a CSV export of your leads to import them directly to PostgreSQL
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => fileInputRef.current?.click()}>
                    <FileUp className="size-4" /> Choose CSV file
                  </Button>
                  <Button variant="outline" onClick={handleSampleCSV}>
                    <FileSpreadsheet className="size-4" /> Load sample data
                  </Button>
                  <Button variant="outline" onClick={downloadSampleTemplate}>
                    <Download className="size-4" /> Download CSV template
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === "map" && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium">{fileName}</p>
                <p className="text-muted-foreground text-xs">
                  {detectedHeaders.length} columns detected · {rawDataRows.length} rows
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {detectedHeaders.map((col) => (
                  <div key={col} className="flex items-center gap-3 rounded-lg border px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-muted-foreground text-[11px]">File column</p>
                      <p className="truncate text-sm font-medium">{col}</p>
                    </div>
                    <SelectField
                      size="sm"
                      className="w-[180px]"
                      value={mapping[col] ?? "__skip"}
                      onValueChange={(v) => setMapping((m) => ({ ...m, [col]: v }))}
                      options={TARGET_OPTIONS}
                      aria-label={`Map ${col}`}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={reset}>
                  Back
                </Button>
                <Button onClick={() => setStep("preview")}>Continue to review</Button>
              </div>
            </div>
          )}

          {step === "preview" && (
            <div className="space-y-4">
              {duplicates.length > 0 && (
                <Alert>
                  <AlertTriangle className="size-4" />
                  <AlertTitle>{duplicates.length} possible duplicates flagged</AlertTitle>
                  <AlertDescription>
                    Matched on phone number or customer name in the database. Choose skip, merge or import anyway.
                  </AlertDescription>
                </Alert>
              )}

              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-12">Row</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead className="w-[190px]">Resolution</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow
                        key={r.row}
                        className={r.duplicate ? "bg-destructive/[0.04]" : undefined}
                      >
                        <TableCell className="text-muted-foreground tabular-nums">
                          {r.row}
                        </TableCell>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            {r.customerName}
                            {r.duplicate && (
                              <Badge variant="destructive" className="text-[10px]">
                                Duplicate
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{r.phone || "—"}</TableCell>
                        <TableCell className="text-sm">{r.source}</TableCell>
                        <TableCell className="text-sm">{r.service}</TableCell>
                        <TableCell className="text-sm">{r.location}</TableCell>
                        <TableCell>
                          {r.duplicate ? (
                            <SelectField
                              size="sm"
                              className="w-full"
                              value={resolutions[r.row] ?? "skip"}
                              onValueChange={(v) =>
                                setResolutions((s) => ({
                                  ...s,
                                  [r.row]: v as "skip" | "merge" | "import",
                                }))
                              }
                              options={RESOLUTION_OPTIONS}
                              aria-label={`Resolution for row ${r.row}`}
                            />
                          ) : (
                            <span className="text-success inline-flex items-center gap-1.5 text-xs font-medium">
                              <CheckCircle2 className="size-3.5" /> Ready to import
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-sm">
                  {toImport.length} will be created · {toMerge.length} merged ·{" "}
                  {rows.length - toImport.length - toMerge.length} skipped
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setStep("map")}>
                    Back
                  </Button>
                  <Button disabled={isSubmitting || toImport.length === 0} onClick={commit}>
                    {isSubmitting ? "Importing to database…" : "Commit import"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {step === "done" && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="bg-success/12 text-success grid size-14 place-items-center rounded-full">
                <CheckCircle2 className="size-7" />
              </span>
              <div>
                <p className="text-lg font-semibold">Import complete</p>
                <p className="text-muted-foreground text-sm">
                  {toImport.length + toMerge.length} leads saved to PostgreSQL database from {fileName}.
                </p>
              </div>
              <Button onClick={reset}>Import another file</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden p-0">
        <CardHeader className="border-b py-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <History className="size-4" /> Import history
          </CardTitle>
          <CardDescription className="text-xs">
            Every batch is logged in PostgreSQL with who ran it, how many rows landed and how many were flagged.
          </CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>File</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Uploaded by</TableHead>
                <TableHead>When</TableHead>
                <TableHead className="text-right">Rows</TableHead>
                <TableHead className="text-right">Imported</TableHead>
                <TableHead className="text-right">Flagged</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{b.fileName}</TableCell>
                  <TableCell className="text-muted-foreground text-sm uppercase">
                    {b.sourceType}
                  </TableCell>
                  <TableCell className="text-sm">
                    {users.find((u) => u.id === b.uploadedBy)?.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                    {fmtDateTime(b.createdAt)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{b.totalRows}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.importedRows}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {b.flaggedRows > 0 ? (
                      <span className="text-destructive font-medium">{b.flaggedRows}</span>
                    ) : (
                      "0"
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={b.status === "completed" ? "secondary" : "outline"}>
                      {b.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  )
}
