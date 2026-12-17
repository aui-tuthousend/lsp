import { Link, useRouterState } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import type { Role } from '@/lib/auth/types'
import { cn } from '@/lib/utils'
import { navFor, type NavItem } from './nav'

type SidebarProps = {
  role: Role
  collapsed?: boolean
  onNavigate?: () => void
  className?: string
}

export function Sidebar({ role, collapsed = false, onNavigate, className }: SidebarProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const sections = navFor(role)
  // Kelompok yang tertutup; kelompok tanpa entri di sini dianggap terbuka.
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({})

  function isItemActive(item: NavItem) {
    if (item.to === '/') return pathname === '/'
    // Cocokkan tepat atau sebagai segmen path, agar '/manager' tidak ikut aktif
    // saat berada di '/manager/asesor'.
    return pathname === item.to || pathname.startsWith(`${item.to}/`)
  }

  function renderItem(item: NavItem) {
    const Icon = item.icon
    const active = isItemActive(item)
    return (
      <Link
        key={item.to}
        to={item.to}
        title={collapsed ? item.label : undefined}
        onClick={onNavigate}
        className={cn(
          'flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 my-1 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100',
          collapsed && 'justify-center px-0',
          active && 'bg-slate-100 font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200',
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed ? <span className="truncate">{item.label}</span> : null}
      </Link>
    )
  }

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200',
        collapsed ? 'w-20' : 'w-72',
        className,
      )}
    >
      <div className={cn('flex h-16 items-center border-b border-slate-200 px-4', collapsed && 'justify-center px-0')}>
        {collapsed ? (
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-sm font-semibold text-white">L</div>
        ) : (
          <div>
            <div className="font-semibold">LSP</div>
            <div className="text-xs text-slate-500">Management System</div>
          </div>
        )}
      </div>
      <nav className={cn('flex-1 space-y-6 overflow-y-auto p-4', collapsed && 'px-3')}>
        {sections.map((section) => (
          <div key={section.title ?? 'section'}>
            {section.title && !collapsed ? (
              <div className="mb-2 px-3 text-xs font-medium uppercase tracking-wide text-slate-500">{section.title}</div>
            ) : null}

            <div className="space-y-1">{section.items.map(renderItem)}</div>

            {section.groups?.map((group) => {
              const open = collapsed || !closedGroups[group.title]
              const GroupIcon = group.icon
              return (
                <div key={group.title} className="mt-0.5">
                  {!collapsed ? (
                    <button
                      type="button"
                      onClick={() => setClosedGroups((prev) => ({ ...prev, [group.title]: !prev[group.title] }))}
                      aria-expanded={open}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                    >
                      {GroupIcon ? <GroupIcon className="h-4 w-4 shrink-0 text-slate-500" /> : null}
                      <span className="flex-1 truncate text-left">{group.title}</span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200',
                          open ? '' : '-rotate-90',
                        )}
                      />
                    </button>
                  ) : null}
                  <div
                    className={cn(
                      'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
                      open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                    )}
                  >
                    <div className="overflow-hidden">
                      <div className={cn('space-y-0.5', !collapsed && 'ml-5 border-l border-slate-200 pl-3')}>
                        {group.items.map(renderItem)}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </nav>
    </aside>
  )
}
