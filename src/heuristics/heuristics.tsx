import type { ReactNode } from 'react'
import type { DialTool } from '../radial-dial'

/** Jakob Nielsen's severity scale for usability problems. */
export const severities = [
  { value: 'None', name: 'Not a problem', advice: 'Nothing to fix here.' },
  { value: 'Cosmetic', name: 'Cosmetic', advice: 'Fix it if there is time to spare.' },
  { value: 'Minor', name: 'Minor problem', advice: 'Fix it, at low priority.' },
  { value: 'Major', name: 'Major problem', advice: 'Fix it soon, at high priority.' },
  { value: 'Catastrophe', name: 'Catastrophe', advice: 'Fix it before release.' },
]

export interface Heuristic {
  id: string
  short: string
  name: string
  voice: string
  rule: string
  check: string
  icon: ReactNode
}

export const heuristics: Heuristic[] = [
  {
    id: 'status',
    short: 'Status',
    name: 'Visibility of system status',
    voice: 'keep me informed',
    rule: 'People should always know what is going on, through clear feedback given in good time.',
    check: 'After every action, can you tell that it worked?',
    icon: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  },
  {
    id: 'world',
    short: 'Real world',
    name: 'Match between system and the real world',
    voice: 'speak my language',
    rule: 'Use words, concepts and an order that people already know from everyday life.',
    check: 'Would a first-time user understand every label?',
    icon: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18" /></>,
  },
  {
    id: 'control',
    short: 'Control',
    name: 'User control and freedom',
    voice: 'let me undo that',
    rule: 'People act by mistake. Give them a clearly marked way out, with undo and cancel.',
    check: 'Can you back out of any step without losing work?',
    icon: <><path d="M8 4 3.5 8.5 8 13" /><path d="M3.5 8.5H15a5.5 5.5 0 0 1 0 11H8" /></>,
  },
  {
    id: 'consistency',
    short: 'Consistency',
    name: 'Consistency and standards',
    voice: 'same means same',
    rule: 'The same word or control should always do the same thing, and follow platform habits.',
    check: 'Does each element look and act alike on every screen?',
    icon: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  },
  {
    id: 'prevention',
    short: 'Prevention',
    name: 'Error prevention',
    voice: 'stop me slipping',
    rule: 'Better than a good error message is a design that stops the problem from happening.',
    check: 'Are risky actions constrained or confirmed?',
    icon: <><path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6z" /><path d="m9 12 2.2 2.2L15.2 10" /></>,
  },
  {
    id: 'recognition',
    short: 'Recognition',
    name: 'Recognition rather than recall',
    voice: 'remind me',
    rule: 'Keep options and information in view, so nobody has to remember them between screens.',
    check: 'Can you finish the task without memorising anything?',
    icon: <><path d="M9 18h6M10 21h4" /><path d="M8.5 15c-.3-1.5-3-3-3-6.5a6.5 6.5 0 0 1 13 0c0 3.5-2.7 5-3 6.5z" /></>,
  },
  {
    id: 'efficiency',
    short: 'Efficiency',
    name: 'Flexibility and efficiency of use',
    voice: 'let me go faster',
    rule: 'Offer shortcuts that speed up experts and stay out of the way of beginners.',
    check: 'Is there a quicker path for something you do daily?',
    icon: <path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z" />,
  },
  {
    id: 'minimalism',
    short: 'Minimalism',
    name: 'Aesthetic and minimalist design',
    voice: 'less, but clearer',
    rule: 'Every extra element competes with the ones that matter. Keep only what helps.',
    check: 'What could you remove without anyone missing it?',
    icon: <><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></>,
  },
  {
    id: 'recovery',
    short: 'Recovery',
    name: 'Help users recognize, diagnose, and recover from errors',
    voice: 'help me fix it',
    rule: 'Error messages should say what went wrong in plain words, and suggest a way forward.',
    check: 'Does each error tell you what to do next?',
    icon: <><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.2v.1" /></>,
  },
  {
    id: 'help',
    short: 'Help',
    name: 'Help and documentation',
    voice: 'answer me here',
    rule: 'Ideally no manual is needed. When it is, make it easy to search and tied to the task.',
    check: 'Is help one step away from where people get stuck?',
    icon: <><circle cx="12" cy="12" r="9" /><path d="M9.3 9.3a2.8 2.8 0 1 1 4 2.6c-.9.4-1.3 1-1.3 1.9M12 16.8v.1" /></>,
  },
]

export const tools: DialTool[] = heuristics.map((h, i) => ({
  id: h.id,
  label: h.short,
  icon: h.icon,
  description: `${i + 1}. ${h.name}. ${h.rule} ${h.check}`,
  readout: { value: String(i + 1), label: h.voice },
  actions: severities.map((s, level) => ({
    id: String(level),
    label: String(level),
    readout: { value: s.value, label: `severity ${level}` },
  })),
}))
