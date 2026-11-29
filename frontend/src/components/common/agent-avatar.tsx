import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { initials } from "@/lib/format"
import { useApp } from "@/data/store"

export function AgentAvatar({
  agentId,
  size = "sm",
  className,
}: {
  agentId: string | null
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
}) {
  const user = useApp((s) => s.users.find((u) => u.id === agentId))
  const sizes = {
    xs: "size-6 text-[10px]",
    sm: "size-7 text-[11px]",
    md: "size-9 text-xs",
    lg: "size-12 text-sm",
  }
  return (
    <Avatar className={cn(sizes[size], className)}>
      {user?.avatarUrl && <AvatarImage src={user.avatarUrl} alt={user.name} />}
      <AvatarFallback
        className="font-semibold text-white"
        style={{ backgroundColor: user?.avatarColor ?? "#94a3b8" }}
      >
        {user ? initials(user.name) : "?"}
      </AvatarFallback>
    </Avatar>
  )
}

export function AgentCell({ agentId }: { agentId: string | null }) {
  const user = useApp((s) => s.users.find((u) => u.id === agentId))
  const setSelectedAgentId = useApp((s) => s.setSelectedAgentId)
  if (!user) return <span className="text-muted-foreground text-sm">Unassigned</span>
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        setSelectedAgentId(agentId)
      }}
      className="group flex cursor-pointer items-center gap-2 text-left"
    >
      <AgentAvatar agentId={agentId} size="xs" />
      <span className="truncate text-sm transition-colors group-hover:text-[#EF8421]">
        {user.name}
      </span>
    </button>
  )
}
