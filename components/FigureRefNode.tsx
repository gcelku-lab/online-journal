'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useRef, useState } from 'react'

function FigureRefView({ node, updateAttributes, selected }: NodeViewProps) {
  const label = node.attrs.label as string
  const url = node.attrs.url as string
  const width = node.attrs.width as number
  const wrapperRef = useRef<HTMLElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(label)

  function beginEdit() {
    setDraft(label)
    setEditing(true)
    setTimeout(() => inputRef.current?.select(), 0)
  }

  function commitEdit() {
    const next = draft.trim()
    if (next && next !== label) updateAttributes({ label: next })
    setEditing(false)
  }

  function startResize(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()

    const wrapper = wrapperRef.current
    const parent = wrapper?.parentElement
    if (!wrapper || !parent) return

    const parentWidth = parent.getBoundingClientRect().width
    const startX = e.clientX
    const startWidth = wrapper.getBoundingClientRect().width

    setDragging(true)

    function onMove(ev: MouseEvent) {
      const nextPx = startWidth + (ev.clientX - startX)
      const pct = Math.round((nextPx / parentWidth) * 100)
      updateAttributes({ width: Math.min(100, Math.max(10, pct)) })
    }

    function onUp() {
      setDragging(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <NodeViewWrapper
      as="span"
      ref={wrapperRef as never}
      className="figure-node"
      style={{ width: `${width}%` }}
      data-selected={selected ? 'true' : undefined}
    >
      {url ? (
        <img src={url} alt={label} draggable={false} />
      ) : (
        <span className="figure-missing">[{label} — 이미지 없음]</span>
      )}

      {editing ? (
        <input
          ref={inputRef}
          className="figure-node-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitEdit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setEditing(false)
            }
            e.stopPropagation()
          }}
          autoFocus
        />
      ) : (
        <span className="figure-node-caption" onClick={beginEdit} title="클릭해서 설명 수정">
          {label}
          <span className="figure-node-pct">{width}%</span>
        </span>
      )}

      <span
        className="figure-node-handle"
        onMouseDown={startResize}
        data-dragging={dragging ? 'true' : undefined}
        title="드래그해서 크기 조절"
      />
    </NodeViewWrapper>
  )
}

export const FigureRef = Node.create({
  name: 'figureRef',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      label: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-label') ?? '',
        renderHTML: (attrs) => ({ 'data-label': attrs.label }),
      },
      url: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-url') ?? '',
        renderHTML: (attrs) => ({ 'data-url': attrs.url }),
      },
      width: {
        default: 100,
        parseHTML: (el) => parseInt(el.getAttribute('data-width') ?? '100', 10) || 100,
        renderHTML: (attrs) => ({ 'data-width': String(attrs.width) }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-figure-ref]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-figure-ref': '' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(FigureRefView)
  },
})