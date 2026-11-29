import { useRef, useState } from "react"
import { Eye, EyeOff, KeyRound, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { DatePickerInput } from "@/components/common/date-picker-input"
import { SelectField } from "@/components/common/select-field"
import { BRAND_OPTIONS, useRoleOptions } from "@/data/options"
import { useApp } from "@/data/store"
import { initials } from "@/lib/format"
import type { Brand, Role, User } from "@/data/types"

const MAX_PHOTO_BYTES = 2 * 1024 * 1024 // 2 MB
const PALETTE = ["#001E60", "#EF8421", "#16A34A", "#2563EB", "#7C3AED", "#0891B2", "#DC2626"]

export function AgentDetailDialog() {
  const agentId = useApp((s) => s.selectedAgentId)
  const setSelectedAgentId = useApp((s) => s.setSelectedAgentId)
  const users = useApp((s) => s.users)

  const agent = users.find((u) => u.id === agentId) ?? null

  return (
    <Dialog open={Boolean(agent)} onOpenChange={(open) => !open && setSelectedAgentId(null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {agent && (
          <AgentDetailForm
            key={agent.id}
            agent={agent}
            onClose={() => setSelectedAgentId(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AgentDetailForm({
  agent,
  onClose,
}: {
  agent: User
  onClose: () => void
}) {
  const upsertUser = useApp((s) => s.upsertUser)
  const resetUserPassword = useApp((s) => s.resetUserPassword)
  const deleteUser = useApp((s) => s.deleteUser)
  const roleOptions = useRoleOptions()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [form, setForm] = useState({
    name: agent.name,
    email: agent.email,
    phone: agent.phone,
    role: agent.role as Role,
    brand: agent.brand as Brand,
    joinedAt: (agent.joinedAt || new Date().toISOString()).slice(0, 10),
    active: agent.active,
    avatarColor: agent.avatarColor || "#001E60",
    avatarUrl: agent.avatarUrl ?? null,
  })
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [showResetPassword, setShowResetPassword] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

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

  const handleResetPasswordOnly = () => {
    if (newPassword.trim().length < 6) {
      setPasswordError("Password must be at least 6 characters.")
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.")
      return
    }
    setPasswordError(null)
    resetUserPassword(agent.id, newPassword)
    toast.success(`Password reset for ${agent.name}`)
    setNewPassword("")
    setConfirmPassword("")
    setShowResetPassword(false)
  }

  const handleSave = () => {
    if (!form.name.trim()) {
      setFormError("Full name is required.")
      return
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError("A valid email address is required.")
      return
    }
    setFormError(null)

    if (showResetPassword && (newPassword || confirmPassword)) {
      if (newPassword.trim().length < 6) {
        setPasswordError("Password must be at least 6 characters.")
        return
      }
      if (newPassword !== confirmPassword) {
        setPasswordError("Passwords do not match.")
        return
      }
    }

    upsertUser({
      id: agent.id,
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role: form.role,
      brand: form.brand,
      joinedAt: form.joinedAt || agent.joinedAt,
      active: form.active,
      avatarColor: form.avatarColor,
      avatarUrl: form.avatarUrl,
      password:
        showResetPassword && newPassword.trim()
          ? newPassword.trim()
          : undefined,
    })
    toast.success(`${form.name.trim()} updated`)
    onClose()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit user details</DialogTitle>
        <DialogDescription>
          Update profile information, role, brand assignment, profile picture and login
          credentials.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {/* Profile Picture Upload */}
        <div className="flex items-center gap-4 rounded-lg border p-3">
          <Avatar className="size-16 text-base">
            {form.avatarUrl && <AvatarImage src={form.avatarUrl} alt={form.name} />}
            <AvatarFallback
              className="font-semibold text-white"
              style={{ backgroundColor: form.avatarColor }}
            >
              {initials(form.name || agent.name)}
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

        {/* Form Fields */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="edit-agent-name">Full name</Label>
            <Input
              id="edit-agent-name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-agent-email">Email (Login ID)</Label>
            <Input
              id="edit-agent-email"
              type="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-agent-phone">Phone</Label>
            <Input
              id="edit-agent-phone"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </div>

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

          <div className="space-y-1.5">
            <Label htmlFor="edit-agent-joined">Joined date</Label>
            <DatePickerInput
              id="edit-agent-joined"
              value={form.joinedAt}
              onChange={(v) => set("joinedAt", v)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Avatar fallback color</Label>
            <div className="flex items-center gap-1.5 pt-1">
              {PALETTE.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => set("avatarColor", color)}
                  className={`size-6 rounded-full border transition-transform ${
                    form.avatarColor === color
                      ? "ring-primary scale-110 ring-2 ring-offset-2"
                      : "opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="edit-agent-current-password">Password</Label>
            <div className="flex items-center gap-2">
              <div className="relative flex flex-1 items-center">
                <Input
                  id="edit-agent-current-password"
                  type="password"
                  value="••••••••••••"
                  readOnly
                  disabled
                  className="bg-muted/50 cursor-not-allowed font-mono text-xs"
                />
              </div>
              <Button
                type="button"
                variant={showResetPassword ? "secondary" : "outline"}
                size="sm"
                className="h-8 shrink-0"
                onClick={() => {
                  setShowResetPassword((v) => !v)
                  setPasswordError(null)
                  setNewPassword("")
                  setConfirmPassword("")
                }}
              >
                <KeyRound className="size-3.5" />
                {showResetPassword ? "Cancel reset" : "Reset password"}
              </Button>
            </div>
          </div>
        </div>

        {formError && <p className="text-destructive text-xs font-medium">{formError}</p>}

        {showResetPassword && (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reset-new-password">New password</Label>
                <div className="relative flex items-center">
                  <Input
                    id="reset-new-password"
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value)
                      setPasswordError(null)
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
                    {showPassword ? (
                      <EyeOff className="size-3.5" />
                    ) : (
                      <Eye className="size-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm-password">Confirm password</Label>
                <Input
                  id="reset-confirm-password"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value)
                    setPasswordError(null)
                  }}
                  placeholder="Repeat password"
                />
              </div>
            </div>

            {passwordError && (
              <p className="text-destructive text-xs font-medium">{passwordError}</p>
            )}

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={!newPassword || !confirmPassword}
                onClick={handleResetPasswordOnly}
              >
                Update password
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
          <div>
            <p className="text-sm font-medium">Active account</p>
            <p className="text-muted-foreground text-xs">
              Inactive users cannot log in or be assigned new leads.
            </p>
          </div>
          <Switch checked={form.active} onCheckedChange={(v) => set("active", v)} />
        </div>
      </div>

      <DialogFooter className="sm:justify-between">
        <Button
          type="button"
          variant="destructive"
          onClick={() => {
            const deletedName = agent.name
            deleteUser(agent.id)
            toast.success(`${deletedName} deleted`)
          }}
        >
          <Trash2 className="size-3.5" /> Delete
        </Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!form.name.trim() || !form.email.trim()} onClick={handleSave}>
            Save changes
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}
