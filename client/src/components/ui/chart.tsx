import * as React from "react"
import { ResponsiveContainer, Tooltip } from "recharts"

import { cn } from "@/lib/utils"

/** Gives a Recharts graph its size and our colours. A shorter version of shadcn's chart component. */
function ChartContainer({ className, children }: { className?: string; children: React.ReactElement }) {
  return (
    <div
      data-slot="chart"
      className={cn(
        "[&_.recharts-cartesian-grid_line]:stroke-border [&_.recharts-surface:focus-visible]:outline-ring w-full text-xs tabular-nums [&_.recharts-layer]:outline-none [&_.recharts-surface]:rounded-sm [&_.recharts-surface]:outline-none [&_.recharts-surface:focus-visible]:outline-2",
        className
      )}
    >
      {/* The first size is only a guess until the browser has measured the box. */}
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 200 }}>
        {children}
      </ResponsiveContainer>
    </div>
  )
}

interface TooltipText {
  title: string
  value: string
  note?: string
}

/** The box with the exact numbers, next to the pointer. `describe` turns one row of the data into words. */
function ChartTooltip<Row>({ describe, cursor }: { describe: (row: Row) => TooltipText; cursor?: React.ComponentProps<typeof Tooltip>["cursor"] }) {
  return (
    <Tooltip
      cursor={cursor}
      isAnimationActive={false}
      wrapperStyle={{ zIndex: 10 }}
      content={({ active, payload }) => {
        const row = payload?.[0]?.payload as Row | undefined
        if (!active || !row) return null
        const { title, value, note } = describe(row)
        return (
          <div className="bg-popover text-popover-foreground rounded-lg border px-3 py-2 text-xs shadow-lg">
            <p className="text-muted-foreground">{title}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
            {note && <p className="mt-0.5">{note}</p>}
          </div>
        )
      }}
    />
  )
}

/** The same numbers as a table, for screen readers. In a div, because a hidden table would still take up its full width. */
function ChartTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, column) => (
                <td key={head[column]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export { ChartContainer, ChartTable, ChartTooltip }
