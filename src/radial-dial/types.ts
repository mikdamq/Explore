import type { ReactNode } from 'react'

export interface Readout {
  /** Large text in the centre of the dial. Keep it to one short word or number. */
  value: string
  label?: string
}

export interface DialAction {
  id: string
  label: string
  readout?: Readout
}

export interface DialTool {
  id: string
  label: string
  /** SVG content drawn on a 24 × 24 grid; it inherits stroke colour. */
  icon: ReactNode
  readout: Readout
  actions?: DialAction[]
  /** Read by screen readers in place of the label and readout. */
  description?: string
}

export interface DialMark {
  action?: string
  /** Any CSS colour, including a variable. */
  colour: string
}

export interface DialTrigger {
  label: string
  detail?: string
  icon?: ReactNode
}

export interface DialSelection {
  tool: string
  action?: string
}
