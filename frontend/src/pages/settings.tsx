import { useRef, useState } from "react"
import { Eye, EyeOff, GripVertical, Plus, Trash2, Upload, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/common/page-header"
import { AgentAvatar } from "@/components/common/agent-avatar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SelectField } from "@/components/common/select-field"
import { DatePickerInput } from "@/components/common/date-picker-input"
import { NAV } from "@/components/layout/nav-config"
import { BRAND_OPTIONS, useRoleOptions } from "@/data/options"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useApp } from "@/data/store"
import { fmtDate, initials } from "@/lib/format"
import type { Brand, Role, TaxonomyItem } from "@/data/types"

export default function SettingsPage() {
  const users = useApp((s) => s.users)
  const statuses = useApp((s) => s.statuses)
  const services = useApp((s) => s.services)
  const sources = useApp((s) => s.sources)
  const roles = useApp((s) => s.roles)
  const channels = useApp((s) => s.channels)
  const zones = useApp((s) => s.zones)
  const toggleUserActive = useApp((s) => s.toggleUserActive)
  const upsertUser = useApp((s) => s.upsertUser)
  const setSelectedAgentId = useApp((s) => s.setSelectedAgentId)
  const upsertTaxonomy = useApp((s) => s.upsertTaxonomy)
  const toggleTaxonomy = useApp((s) => s.toggleTaxonomy)
  const deleteTaxonomy = useApp((s) => s.deleteTaxonomy)
  const updateStatusColor = useApp((s) => s.updateStatusColor)

  const [userOpen, setUserOpen] = useState(false)
  const [roleDialogState, setRoleDialogState] = useState<{
    open: boolean
    initialName: string
    editingRole: TaxonomyItem | null
  }>({
    open: false,
    initialName: "",
    editingRole: null,
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="General taxonomy, users, roles and lead statuses."
      />

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="statuses">Lead Status</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-4 grid gap-4 lg:grid-cols-3">
          <TaxonomyCard
            title="Service types"
            description="What MServe sells. Retiring a service hides it from new leads but keeps history."
            items={services}
            onAdd={(name) => {
              upsertTaxonomy("services", {
                id: name.toLowerCase().replace(/\s+/g, "_"),
                name,
                active: true,
              })
              toast.success(`Service "${name}" added`)
            }}
            onToggle={(id) => toggleTaxonomy("services", id)}
            onDelete={(id, name) => {
              deleteTaxonomy("services", id)
              toast.success(`Service "${name}" deleted`)
            }}
          />
          <TaxonomyCard
            title="Lead Source"
            description="Where leads come from. Marketing campaigns attribute spend to these values."
            items={sources}
            onAdd={(name) => {
              upsertTaxonomy("sources", {
                id: name.toLowerCase().replace(/\s+/g, "_"),
                name,
                active: true,
              })
              toast.success(`Source "${name}" added`)
            }}
            onToggle={(id) => toggleTaxonomy("sources", id)}
            onDelete={(id, name) => {
              deleteTaxonomy("sources", id)
              toast.success(`Source "${name}" deleted`)
            }}
          />
          <TaxonomyCard
            title="Ad Channels"
            description="Advertising platforms and marketing channels used when logging campaign spend."
            items={channels}
            onAdd={(name) => {
              upsertTaxonomy("channels", {
                id: name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""),
                name,
                active: true,
              })
              toast.success(`Ad channel "${name}" added`)
            }}
            onToggle={(id) => toggleTaxonomy("channels", id)}
            onDelete={(id, name) => {
              deleteTaxonomy("channels", id)
              toast.success(`Ad channel "${name}" deleted`)
            }}
          />
          <TaxonomyCard
            title="Zones"
            description="Service zones and cities available when creating leads and bookings."
            items={zones}
            onAdd={(name) => {
              upsertTaxonomy("zones", {
                id: name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""),
                name,
                active: true,
              })
              toast.success(`Zone "${name}" added`)
            }}
            onToggle={(id) => toggleTaxonomy("zones", id)}
            onDelete={(id, name) => {
              deleteTaxonomy("zones", id)
              toast.success(`Zone "${name}" deleted`)
            }}
          />
          <RoleTaxonomyCard
            items={roles}
            onStartAdd={(name) =>
              setRoleDialogState({
                open: true,
                initialName: name,
                editingRole: null,
              })
            }
            onEditRole={(roleItem) =>
              setRoleDialogState({
                open: true,
                initialName: roleItem.name,
                editingRole: roleItem,
              })
            }
            onToggle={(id) => toggleTaxonomy("roles", id)}
            onDelete={(id, name) => {
              deleteTaxonomy("roles", id)
              toast.success(`Role "${name}" deleted`)
            }}
          />
        </TabsContent>

        <TabsContent value="users" className="mt-4">
          <Card className="overflow-hidden p-0">
            <CardHeader className="border-b py-3">
              <CardTitle className="text-sm font-semibold">Users</CardTitle>
              <CardDescription className="text-xs">
                Agents, managers and marketing accounts. Deactivating keeps history intact.
              </CardDescription>
              <CardAction>
                <Button size="sm" onClick={() => setUserOpen(true)}>
                  <UserPlus className="size-4" /> Add user
                </Button>
              </CardAction>
            </CardHeader>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="min-w-[200px]">Name</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="text-right">Active</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setSelectedAgentId(u.id)}
                          className="group flex cursor-pointer items-center gap-2.5 text-left"
                        >
                          <AgentAvatar agentId={u.id} size="sm" />
                          <div className="min-w-0">
                            <p className=" truncate font-medium transition-colors group-hover:text-[#EF8421]">
                              {u.name}
                            </p>
                            <p className="text-muted-foreground truncate text-xs">{u.email}</p>
                          </div>
                        </button>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.role === "admin" ? "default" : "secondary"}>
                          {roles.find((r) => r.id === u.role)?.name ??
                            (u.role === "admin"
                              ? "Manager / Admin"
                              : u.role === "agent"
                                ? "Agent"
                                : u.role === "marketing"
                                  ? "Marketing"
                                  : u.role)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">{u.brand}</TableCell>
                      <TableCell className="font-mono text-xs">{u.phone}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {fmtDate(u.joinedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Switch
                          checked={u.active}
                          onCheckedChange={() => {
                            toggleUserActive(u.id)
                            toast.success(`${u.name} ${u.active ? "deactivated" : "activated"}`)
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="statuses" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Lead statuses</CardTitle>
              <CardDescription className="text-xs">
                Rename a status or change its colour — the change applies everywhere the status is
                shown.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {statuses.map((s) => (
                <div key={s.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
                  <GripVertical className="text-muted-foreground size-4 shrink-0 cursor-grab" />
                  <span
                    className="size-4 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <Input
                    value={s.name}
                    onChange={(e) => updateStatusColor(s.id, { name: e.target.value })}
                    className="h-8 max-w-48"
                  />
                  <input
                    type="color"
                    value={s.color}
                    onChange={(e) => updateStatusColor(s.id, { color: e.target.value })}
                    className="h-8 w-12 cursor-pointer rounded border bg-transparent"
                    aria-label={`${s.name} colour`}
                  />
                  <span className="text-muted-foreground ml-auto text-xs">Order {s.order}</span>
                  <Switch
                    checked={s.active}
                    onCheckedChange={(v) => updateStatusColor(s.id, { active: v })}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AddUserDialog
        open={userOpen}
        onOpenChange={setUserOpen}
        onSave={(u) => {
          upsertUser(u)
          toast.success(`${u.name} added`)
        }}
      />

      {roleDialogState.open && (
        <RoleAccessDialog
          key={roleDialogState.editingRole?.id ?? `new-${roleDialogState.initialName}`}
          open={roleDialogState.open}
          initialName={roleDialogState.initialName}
          editingRole={roleDialogState.editingRole}
          onOpenChange={(open) =>
            !open && setRoleDialogState({ open: false, initialName: "", editingRole: null })
          }
          onSave={(roleItem, isEdit) => {
            upsertTaxonomy("roles", roleItem)
            toast.success(
              isEdit ? `Role "${roleItem.name}" updated` : `Role "${roleItem.name}" added`,
            )
            setRoleDialogState({ open: false, initialName: "", editingRole: null })
          }}
        />
      )}
    </div>
  )
}

function TaxonomyCard({
  title,
  description,
  items,
  onAdd,
  onToggle,
  onDelete,
}: {
  title: string
  description: string
  items: Array<{ id: string; name: string; active: boolean }>
  onAdd: (name: string) => void
  onToggle: (id: string) => void
  onDelete: (id: string, name: string) => void
}) {
  const [value, setValue] = useState("")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={`Add a new ${title.toLowerCase().replace(/s$/, "")}…`}
            onKeyDown={(e) => {
              if (e.key === "Enter" && value.trim()) {
                onAdd(value.trim())
                setValue("")
              }
            }}
          />
          <Button
            disabled={!value.trim()}
            onClick={() => {
              onAdd(value.trim())
              setValue("")
            }}
          >
            <Plus className="size-4" />
          </Button>
        </div>
        <div className="space-y-1.5">
          {items.map((i) => (
            <div key={i.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
              <span className={i.active ? "text-sm" : "text-muted-foreground text-sm line-through"}>
                {i.name}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <Switch
                  checked={i.active}
                  onCheckedChange={() => onToggle(i.id)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:text-destructive size-7"
                  aria-label={`Delete ${i.name}`}
                  onClick={() => onDelete(i.id, i.name)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

const PALETTE = ["#001E60", "#EF8421", "#16A34A", "#2563EB", "#7C3AED", "#0891B2", "#DC2626"]
const MAX_PHOTO_BYTES = 2 * 1024 * 1024 // 2 MB

function RoleTaxonomyCard({
  items,
  onStartAdd,
  onEditRole,
  onToggle,
  onDelete,
}: {
  items: TaxonomyItem[]
  onStartAdd: (name: string) => void
  onEditRole: (role: TaxonomyItem) => void
  onToggle: (id: string) => void
  onDelete: (id: string, name: string) => void
}) {
  const [value, setValue] = useState("")
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold">User Role</CardTitle>
        <CardDescription className="text-xs">
          Roles available when assigning access to team members. Click a role to configure its
          module access.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Add a new user role…"
            onKeyDown={(e) => {
              if (e.key === "Enter" && value.trim()) {
                onStartAdd(value.trim())
                setValue("")
              }
            }}
          />
          <Button
            disabled={!value.trim()}
            onClick={() => {
              onStartAdd(value.trim())
              setValue("")
            }}
          >
            <Plus className="size-4" />
          </Button>
        </div>
        <div className="space-y-1.5">
          {items.map((i) => {
            const count = i.modules?.length ?? NAV.filter((n) => n.roles.includes(i.id)).length
            return (
              <div key={i.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
                <button
                  type="button"
                  onClick={() => onEditRole(i)}
                  className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                >
                  <span
                    className={
                      i.active
                        ? "truncate text-sm font-medium transition-colors group-hover:text-[#EF8421]"
                        : "text-muted-foreground truncate text-sm line-through transition-colors group-hover:text-[#EF8421]"
                    }
                  >
                    {i.name}
                  </span>
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    {count} {count === 1 ? "module" : "modules"}
                  </Badge>
                </button>
                <div className="ml-auto flex items-center gap-2">
                  <Switch checked={i.active} onCheckedChange={() => onToggle(i.id)} />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-destructive size-7"
                    aria-label={`Delete ${i.name}`}
                    onClick={() => onDelete(i.id, i.name)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

const MODULE_GROUPS = ["Workspace", "Management", "System"] as const

function RoleAccessDialog({
  open,
  initialName,
  editingRole,
  onOpenChange,
  onSave,
}: {
  open: boolean
  initialName: string
  editingRole: TaxonomyItem | null
  onOpenChange: (open: boolean) => void
  onSave: (roleItem: TaxonomyItem, isEdit: boolean) => void
}) {
  const [name, setName] = useState(editingRole?.name ?? initialName)
  const [selectedModules, setSelectedModules] = useState<string[]>(() => {
    if (editingRole?.modules && editingRole.modules.length > 0) {
      return editingRole.modules
    }
    if (editingRole) {
      return NAV.filter((n) => n.roles.includes(editingRole.id)).map((n) => n.to)
    }
    return ["/"]
  })

  const toggleModule = (path: string, checked: boolean) => {
    setSelectedModules((prev) =>
      checked ? (prev.includes(path) ? prev : [...prev, path]) : prev.filter((p) => p !== path),
    )
  }

  const handleSave = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    const id = editingRole?.id ?? trimmed.toLowerCase().replace(/\s+/g, "_")
    onSave(
      {
        id,
        name: trimmed,
        active: editingRole ? editingRole.active : true,
        modules: selectedModules,
      },
      Boolean(editingRole),
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editingRole ? "Edit role & module access" : "Add new user role"}</DialogTitle>
          <DialogDescription>
            Choose which modules and pages this role is allowed to access.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="role-name-input">Role name *</Label>
            <Input
              id="role-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Supervisor, Coordinator…"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Module access ({selectedModules.length} of {NAV.length} enabled)</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setSelectedModules(NAV.map((n) => n.to))}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setSelectedModules([])}
                >
                  Clear all
                </Button>
              </div>
            </div>

            {MODULE_GROUPS.map((group) => {
              const groupModules = NAV.filter((n) => n.group === group)
              return (
                <div key={group} className="space-y-1.5">
                  <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                    {group}
                  </p>
                  <div className="space-y-1.5">
                    {groupModules.map((mod) => {
                      const enabled = selectedModules.includes(mod.to)
                      const Icon = mod.icon
                      return (
                        <div
                          key={mod.to}
                          className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <Icon className="text-muted-foreground size-4 shrink-0" />
                            <div>
                              <p className="text-sm font-medium">{mod.label}</p>
                              <p className="text-muted-foreground font-mono text-[11px]">
                                {mod.to}
                              </p>
                            </div>
                          </div>
                          <Switch
                            checked={enabled}
                            onCheckedChange={(v) => toggleModule(mod.to, v)}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || selectedModules.length === 0} onClick={handleSave}>
            {editingRole ? "Save changes" : "Add role"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AddUserDialog({
  open,
  onOpenChange,
  onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSave: (u: {
    name: string
    email: string
    phone: string
    password: string
    role: Role
    active: boolean
    joinedAt: string
    avatarColor: string
    avatarUrl?: string | null
    brand: Brand
  }) => void
}) {
  const roleOptions = useRoleOptions()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    role: "agent" as Role,
    brand: "MServe" as Brand,
    joinedAt: new Date().toISOString().slice(0, 10),
    avatarUrl: null as string | null,
  })
  const [showPassword, setShowPassword] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select a valid image file (JPG, PNG, WEBP).")
      toast.error("Please select a valid image file")
      return
    }

    if (file.size > MAX_PHOTO_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2)
      setPhotoError(`Photo size (${sizeMb} MB) exceeds the 2 MB maximum limit.`)
      toast.error("Photo must not exceed 2 MB")
      return
    }

    setPhotoError(null)
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        set("avatarUrl", reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = () => {
    if (!form.name.trim()) {
      setFormError("Full name is required.")
      return
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError("A valid email address is required.")
      return
    }
    if (!form.password.trim()) {
      setFormError("Password is required.")
      return
    }
    if (form.password.trim().length < 6) {
      setFormError("Password must be at least 6 characters.")
      return
    }
    if (!form.confirmPassword.trim() || form.password !== form.confirmPassword) {
      setFormError("Passwords do not match.")
      return
    }

    setFormError(null)
    onSave({
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      password: form.password,
      role: form.role,
      brand: form.brand,
      joinedAt: form.joinedAt.trim() || new Date().toISOString().slice(0, 10),
      active: true,
      avatarColor: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      avatarUrl: form.avatarUrl,
    })
    setForm({
      name: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
      role: "agent",
      brand: "MServe",
      joinedAt: new Date().toISOString().slice(0, 10),
      avatarUrl: null,
    })
    setPhotoError(null)
    setFormError(null)
    setShowPassword(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
          <DialogDescription>
            Set the profile details and login credentials for this user.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-4 rounded-lg border p-3">
            <Avatar className="size-14 text-sm">
              {form.avatarUrl && <AvatarImage src={form.avatarUrl} alt={form.name || "Avatar"} />}
              <AvatarFallback
                className="font-semibold text-white"
                style={{ backgroundColor: PALETTE[0] }}
              >
                {form.name ? initials(form.name) : "?"}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="size-3.5" /> Upload picture
                </Button>
                {form.avatarUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      set("avatarUrl", null)
                      setPhotoError(null)
                    }}
                  >
                    <Trash2 className="size-3.5" /> Remove
                  </Button>
                )}
              </div>
              <p className="text-muted-foreground text-xs">
                JPG, PNG or WEBP. Maximum file size: 2 MB.
              </p>
              {photoError && <p className="text-destructive text-xs font-medium">{photoError}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="uname">Full name *</Label>
              <Input
                id="uname"
                required
                value={form.name}
                onChange={(e) => {
                  set("name", e.target.value)
                  setFormError(null)
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="uemail">Email (Login ID) *</Label>
              <Input
                id="uemail"
                type="email"
                required
                value={form.email}
                onChange={(e) => {
                  set("email", e.target.value)
                  setFormError(null)
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="uphone">Phone</Label>
              <Input id="uphone" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="upassword">Password *</Label>
              <div className="relative flex items-center">
                <Input
                  id="upassword"
                  type={showPassword ? "text" : "password"}
                  required
                  value={form.password}
                  onChange={(e) => {
                    set("password", e.target.value)
                    setFormError(null)
                  }}
                  placeholder="Min. 6 characters"
                  className="pr-8"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-muted-foreground hover:text-foreground absolute right-2"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="uconfirmpassword">Confirm password *</Label>
              <Input
                id="uconfirmpassword"
                type={showPassword ? "text" : "password"}
                required
                value={form.confirmPassword}
                onChange={(e) => {
                  set("confirmPassword", e.target.value)
                  setFormError(null)
                }}
                placeholder="Repeat password"
              />
            </div>
            {formError && (
              <p className="text-destructive text-xs font-medium sm:col-span-2">{formError}</p>
            )}
            <div className="space-y-1.5">
              <Label>Role</Label>
              <SelectField
                value={form.role}
                onValueChange={(v) => set("role", v as Role)}
                options={roleOptions}
                className="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Brand</Label>
              <SelectField
                value={form.brand}
                onValueChange={(v) => set("brand", v as Brand)}
                options={BRAND_OPTIONS}
                className="w-full"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="ujoined">Joined date</Label>
              <DatePickerInput
                id="ujoined"
                value={form.joinedAt}
                onChange={(v) => set("joinedAt", v)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={
              !form.name.trim() ||
              !form.email.trim() ||
              !form.password.trim() ||
              !form.confirmPassword.trim()
            }
            onClick={handleSubmit}
          >
            Add user
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
