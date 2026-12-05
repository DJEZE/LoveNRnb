'use client'

import { useRef, type DragEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'

function moveItem<T>(items: readonly T[], from: number, to: number): T[] | null {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return null
  const next = items.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function ReorderableGroupList<T extends { id: string }>({
  groups,
  label,
  disabled,
  onReorder,
  renderGroup,
}: {
  groups: T[]
  label: (group: T) => string
  disabled?: boolean
  onReorder: (next: T[], persist: boolean) => void
  renderGroup: (group: T) => ReactNode
}) {
  const dragIndex = useRef<number | null>(null)
  const startKey = useRef<string | null>(null)
  const groupsRef = useRef(groups)
  groupsRef.current = groups

  function commit(next: T[], persist: boolean) {
    groupsRef.current = next
    onReorder(next, persist)
  }

  function finishDrag() {
    if (startKey.current == null) return
    const current = groupsRef.current
    const changed = current.map((group) => group.id).join('\0') !== startKey.current
    dragIndex.current = null
    startKey.current = null
    if (changed) onReorder(current, true)
  }

  function onDragStart(event: DragEvent<HTMLButtonElement>, index: number) {
    if (disabled) {
      event.preventDefault()
      return
    }
    dragIndex.current = index
    startKey.current = groupsRef.current.map((group) => group.id).join('\0')
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', groupsRef.current[index]?.id ?? '')
  }

  function onDragOver(event: DragEvent<HTMLLIElement>, index: number) {
    if (dragIndex.current == null) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const from = dragIndex.current
    if (from === index) return
    const next = moveItem(groupsRef.current, from, index)
    if (!next) return
    dragIndex.current = index
    commit(next, false)
  }

  if (groups.length === 0) return null

  return (
    <ul className="space-y-3">
      {groups.map((group, index) => {
        const name = label(group)
        return (
          <li
            key={group.id}
            onDragOver={(event) => onDragOver(event, index)}
            onDrop={(event) => {
              event.preventDefault()
              finishDrag()
            }}
            className="border border-zinc-800 bg-zinc-900 px-3 py-3"
          >
            <div className="flex items-start gap-2">
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  draggable={!disabled}
                  tabIndex={-1}
                  aria-label={`Drag ${name} to reorder`}
                  onDragStart={(event) => onDragStart(event, index)}
                  onDragEnd={finishDrag}
                  className="hidden h-11 w-11 cursor-grab items-center justify-center border border-zinc-700 text-zinc-300 active:cursor-grabbing md:inline-flex"
                >
                  <GripVertical size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${name} up`}
                  disabled={disabled || index === 0}
                  onClick={() => {
                    const next = moveItem(groups, index, index - 1)
                    if (next) commit(next, true)
                  }}
                  className="inline-flex h-11 w-11 items-center justify-center border border-zinc-700 text-white disabled:opacity-30"
                >
                  <ArrowUp size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${name} down`}
                  disabled={disabled || index === groups.length - 1}
                  onClick={() => {
                    const next = moveItem(groups, index, index + 1)
                    if (next) commit(next, true)
                  }}
                  className="inline-flex h-11 w-11 items-center justify-center border border-zinc-700 text-white disabled:opacity-30"
                >
                  <ArrowDown size={18} aria-hidden />
                </button>
              </div>
              <div className="min-w-0 flex-1">{renderGroup(group)}</div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
