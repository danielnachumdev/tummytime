import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import './Select.css'

type OptionItem = {
  value: string
  label: ReactNode
  text: string
  disabled: boolean
}

type MenuBox = {
  top: number
  left: number
  width: number
  maxHeight: number
}

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'multiple'> & {
  variant?: 'field' | 'bare'
  triggerRole?: 'combobox' | 'button'
  /** Filter the open list from a search field inside the menu. */
  searchable?: boolean
  searchLabel?: string
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children)
  return ''
}

function collectOptions(children: ReactNode, out: OptionItem[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>(child)) {
      return
    }
    if (child.type === Fragment) {
      collectOptions(child.props.children, out)
      return
    }
    if (child.type !== 'option') return
    const text = textOf(child.props.children)
    const value = child.props.value != null ? String(child.props.value) : text
    out.push({
      value,
      label: child.props.children ?? value,
      text,
      disabled: Boolean(child.props.disabled),
    })
  })
}

function changeEvent(value: string): ChangeEvent<HTMLSelectElement> {
  return {
    target: { value },
    currentTarget: { value },
  } as ChangeEvent<HTMLSelectElement>
}

function enabledIndex(options: OptionItem[], start: number, step: number): number {
  if (options.length === 0) return -1
  let index = start
  for (let n = 0; n < options.length; n += 1) {
    index = (index + step + options.length) % options.length
    if (!options[index]?.disabled) return index
  }
  return -1
}

function sameBox(current: MenuBox | null, next: MenuBox): boolean {
  return (
    current != null &&
    current.top === next.top &&
    current.left === next.left &&
    current.width === next.width &&
    current.maxHeight === next.maxHeight
  )
}

function placeMenu(trigger: HTMLElement, menuHeight = 0, minWidth = 0): MenuBox {
  const rect = trigger.getBoundingClientRect()
  const gap = 6
  const pad = 8
  const width = Math.min(Math.max(rect.width, minWidth, 10), window.innerWidth - pad * 2)
  const spaceBelow = window.innerHeight - rect.bottom - pad
  const spaceAbove = rect.top - pad
  const openUp = spaceBelow < 168 && spaceAbove > spaceBelow
  const maxHeight = Math.max(120, Math.min(280, (openUp ? spaceAbove : spaceBelow) - gap))
  const height = Math.min(menuHeight || maxHeight, maxHeight)
  const top = openUp ? Math.max(pad, rect.top - gap - height) : rect.bottom + gap
  const left = Math.min(Math.max(pad, rect.left), window.innerWidth - width - pad)
  return { top, left, width, maxHeight }
}

export function Select({
  id,
  variant = 'field',
  triggerRole = 'combobox',
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  name,
  autoFocus,
  className,
  children,
  searchable = false,
  searchLabel,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: SelectProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const listId = `${selectId}-list`
  const options = useMemo(() => {
    const next: OptionItem[] = []
    collectOptions(children, next)
    return next
  }, [children])
  const firstValue = options.find((option) => !option.disabled)?.value ?? ''
  const [inner, setInner] = useState(() =>
    defaultValue != null ? String(defaultValue) : firstValue,
  )
  const current = value != null ? String(value) : inner
  const selectedIndex = options.findIndex((option) => option.value === current)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(selectedIndex)
  const [query, setQuery] = useState('')
  const [box, setBox] = useState<MenuBox | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const typeahead = useRef({ text: '', at: 0 })
  const revealKey = useRef('')
  const needle = query.trim().toLowerCase()
  const visible = useMemo(() => {
    if (!searchable || !needle) return options
    return options.filter((option) => option.text.toLowerCase().includes(needle))
  }, [needle, options, searchable])
  const activeOption = visible[active]

  function updateBox(next: MenuBox) {
    setBox((current) => (sameBox(current, next) ? current : next))
  }

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    updateBox(
      placeMenu(
        triggerRef.current,
        menuRef.current?.offsetHeight ?? 0,
        variant === 'bare' ? 176 : 0,
      ),
    )
  }, [open, current, options.length, query, variant, visible.length])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    if (searchable) searchRef.current?.focus()
  }, [open, searchable])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onReposition = (event: Event) => {
      const target = event.target
      if (target instanceof Node && menuRef.current?.contains(target)) return
      if (triggerRef.current) {
        updateBox(
          placeMenu(
            triggerRef.current,
            menuRef.current?.offsetHeight ?? 0,
            variant === 'bare' ? 176 : 0,
          ),
        )
      }
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onReposition)
    window.addEventListener('scroll', onReposition, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onReposition)
      window.removeEventListener('scroll', onReposition, true)
    }
  }, [open, variant])

  useLayoutEffect(() => {
    if (!open) {
      revealKey.current = ''
      return
    }
    if (!box) return
    const key = `${active}:${needle}:${visible.length}`
    if (revealKey.current === key) return
    const menu = menuRef.current
    const node = menu?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (!menu || active < 0 || !node) return
    revealKey.current = key
    const top = node.offsetTop
    const bottom = top + node.offsetHeight
    if (top < menu.scrollTop) menu.scrollTop = top
    else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight
  }, [active, box, needle, open, visible.length])

  function commit(next: string) {
    const option = options.find((item) => item.value === next)
    if (!option || option.disabled || disabled) return
    if (value == null) setInner(next)
    onChange?.(changeEvent(next))
    setOpen(false)
    triggerRef.current?.focus()
  }

  function openMenu(nextActive = selectedIndex >= 0 ? selectedIndex : enabledIndex(options, -1, 1)) {
    if (disabled) return
    setActive(nextActive)
    setOpen(true)
  }

  function move(step: number) {
    const from = active >= 0 ? active : visible.findIndex((option) => option.value === current)
    const next = enabledIndex(visible, from, step)
    if (next >= 0) setActive(next)
  }

  function onTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) openMenu()
      else move(event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (event.key === 'Home' && open) {
      event.preventDefault()
      setActive(enabledIndex(visible, -1, 1))
      return
    }
    if (event.key === 'End' && open) {
      event.preventDefault()
      setActive(enabledIndex(visible, 0, -1))
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) openMenu()
      else if (active >= 0) commit(visible[active]?.value ?? current)
      return
    }
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now()
      const nextText =
        now - typeahead.current.at > 500 ? event.key : `${typeahead.current.text}${event.key}`
      typeahead.current = { text: nextText.toLowerCase(), at: now }
      const match = visible.findIndex(
        (option) => !option.disabled && option.text.toLowerCase().startsWith(typeahead.current.text),
      )
      if (match >= 0) {
        if (!open) openMenu(match)
        else setActive(match)
      }
    }
  }

  const activeId = open && activeOption ? `${listId}-opt-${active}` : undefined

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (active >= 0) commit(visible[active]?.value ?? current)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
  }
  const triggerClass = [
    'select-trigger',
    variant === 'field' ? 'input' : 'select-trigger-bare',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const menuStyle: CSSProperties | undefined = box
    ? { top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }
    : { visibility: 'hidden' }

  return (
    <span className={variant === 'bare' ? 'select select-bare' : 'select'}>
      <select
        className="select-native"
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        required={required}
        disabled={disabled}
        value={current}
        onChange={() => {}}
        onInvalid={(event) => {
          event.preventDefault()
          triggerRef.current?.focus()
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled} />
        ))}
      </select>
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        className={triggerClass}
        role={triggerRole}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-activedescendant={triggerRole === 'combobox' ? activeId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-required={required || undefined}
        aria-autocomplete={triggerRole === 'combobox' ? 'none' : undefined}
        disabled={disabled}
        autoFocus={autoFocus}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onTriggerKey}
      >
        <span className="select-value">{selected?.label ?? ''}</span>
        <Icon name="chevronDown" size={16} className="select-chevron" />
      </button>
      {open &&
        createPortal(
          <div ref={menuRef} className="select-menu" style={menuStyle}>
            {searchable && (
              <input
                ref={searchRef}
                className="input select-search"
                type="search"
                value={query}
                placeholder={searchLabel}
                aria-label={searchLabel}
                autoComplete="off"
                onChange={(event) => {
                  const next = event.target.value
                  setQuery(next)
                  const nextNeedle = next.trim().toLowerCase()
                  const nextVisible = nextNeedle
                    ? options.filter((option) => option.text.toLowerCase().includes(nextNeedle))
                    : options
                  setActive(enabledIndex(nextVisible, -1, 1))
                }}
                onKeyDown={onSearchKey}
              />
            )}
            <div id={listId} className="select-options" role="listbox">
            {visible.map((option, index) => (
              <div
                key={`${option.value}-${index}`}
                id={`${listId}-opt-${index}`}
                role="option"
                data-index={index}
                aria-selected={option.value === current}
                aria-disabled={option.disabled || undefined}
                className={[
                  'select-option',
                  option.value === current && 'is-selected',
                  index === active && 'is-active',
                  option.disabled && 'is-disabled',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => {
                  if (!option.disabled) setActive(index)
                }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => commit(option.value)}
              >
                <span>{option.label}</span>
                {option.value === current && <Icon name="check" size={16} className="select-check" />}
              </div>
            ))}
            </div>
          </div>,
          document.body,
        )}
    </span>
  )
}
