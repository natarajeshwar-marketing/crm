import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { Plus } from "lucide-react"
import { PageHeader } from "@/components/common/page-header"
import { FilterBar } from "@/components/common/filter-bar"
import { LeadsTable } from "@/components/leads/leads-table"
import { LeadDetailSheet } from "@/components/leads/lead-detail-sheet"
import { LeadFormDialog } from "@/components/leads/lead-form-dialog"
import { Button } from "@/components/ui/button"
import { useCurrentUser } from "@/data/store"
import { defaultFilters, useScopedData, type Filters } from "@/data/selectors"
import { num } from "@/lib/format"

export default function AllLeadsPage() {
  const me = useCurrentUser()
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState<Filters>(defaultFilters)
  const [openLead, setOpenLead] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const { leads } = useScopedData(filters)
  const [filteredCount, setFilteredCount] = useState<number>(leads.length)

  useEffect(() => {
    const id = params.get("lead")
    if (id) {
      setOpenLead(id)
      params.delete("lead")
      setParams(params, { replace: true })
    }
  }, [params, setParams])

  const readOnly = me.role === "marketing"

  return (
    <div className="space-y-5">
      <PageHeader
        title={`All Leads - Total ${num(filteredCount)} Leads`}
        actions={
          !readOnly && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" /> Add lead
            </Button>
          )
        }
      />

      <FilterBar
        value={filters}
        onChange={setFilters}
        show={["date", "agent", "service", "source"]}
      />

      <LeadsTable
        leads={leads}
        onOpenLead={setOpenLead}
        showServiceFilter={false}
        showEntryFilter={false}
        onFilteredCountChange={setFilteredCount}
      />

      <LeadDetailSheet leadId={openLead} onOpenChange={(v) => !v && setOpenLead(null)} />
      <LeadFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  )
}
