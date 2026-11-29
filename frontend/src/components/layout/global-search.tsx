import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { navForRole } from "./nav-config"
import { useApp, useCurrentUser } from "@/data/store"
import { useVisibleLeads } from "@/data/selectors"
import { Button } from "@/components/ui/button"
import { Search } from "lucide-react"

export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const me = useCurrentUser()
  const roles = useApp((s) => s.roles)
  const leads = useVisibleLeads()

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  }, [])

  const go = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="text-muted-foreground w-full justify-start gap-2 px-2.5 font-normal sm:w-64"
      >
        <Search className="size-4" />
        <span className="truncate">Search leads…</span>
        <kbd className="bg-muted text-muted-foreground ml-auto hidden rounded border px-1.5 text-[10px] font-medium sm:inline-block">
          ⌘K
        </kbd>
      </Button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search leads, customers, phone numbers or pages…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Leads">
            {leads.slice(0, 80).map((l) => (
              <CommandItem
                key={l.id}
                value={`${l.ref} ${l.customerName} ${l.phone}`}
                onSelect={() => go(`${me.role === "agent" ? "/my-leads" : "/leads"}?lead=${l.id}`)}
              >
                <span className="text-muted-foreground w-16 shrink-0 text-xs tabular-nums">
                  {l.ref}
                </span>
                <span className="truncate">{l.customerName}</span>
                <span className="text-muted-foreground ml-auto text-xs">{l.phone}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Pages">
            {navForRole(me.role, roles).map((n) => (
              <CommandItem key={n.to} value={n.label} onSelect={() => go(n.to)}>
                <n.icon className="size-4" />
                {n.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  )
}
