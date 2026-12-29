import type { DialTool } from '../radial-dial'

export const tools: DialTool[] = [
  {
    id: 'mail',
    label: 'Mail',
    icon: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7.5 8.5 6 8.5-6" /></>,
    readout: { value: '3', label: 'unread messages' },
    actions: [
      { id: 'inbox', label: 'Inbox', readout: { value: '3', label: 'waiting for you' } },
      { id: 'compose', label: 'Write', readout: { value: 'New', label: 'blank message' } },
      { id: 'sent', label: 'Sent', readout: { value: '12', label: 'sent today' } },
    ],
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    readout: { value: '17', label: 'events this week' },
    actions: [
      { id: 'today', label: 'Today', readout: { value: '4', label: 'blocks remaining' } },
      { id: 'week', label: 'Week', readout: { value: '17', label: 'events this week' } },
      { id: 'book', label: 'Book', readout: { value: '30', label: 'minute slots' } },
    ],
  },
  {
    id: 'tasks',
    label: 'Tasks',
    icon: <><rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="m9 12 2.2 2.2L15.2 10" /></>,
    readout: { value: '8', label: 'tasks open' },
    actions: [
      { id: 'add', label: 'Add', readout: { value: 'New', label: 'quick task' } },
      { id: 'due', label: 'Due', readout: { value: '2', label: 'due today' } },
      { id: 'done', label: 'Done', readout: { value: '21', label: 'this week' } },
    ],
  },
  {
    id: 'notes',
    label: 'Notes',
    icon: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
    readout: { value: '42', label: 'notes saved' },
    actions: [
      { id: 'new', label: 'New', readout: { value: 'Jot', label: 'something down' } },
      { id: 'recent', label: 'Recent', readout: { value: '5', label: 'edited today' } },
      { id: 'pinned', label: 'Pinned', readout: { value: '3', label: 'kept on top' } },
    ],
  },
  {
    id: 'files',
    label: 'Files',
    icon: <path d="M3 7a2 2 0 0 1 2-2h4l2.5 3H19a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
    readout: { value: '128', label: 'files in library' },
    actions: [
      { id: 'recent', label: 'Recent', readout: { value: '9', label: 'opened today' } },
      { id: 'shared', label: 'Shared', readout: { value: '14', label: 'with your team' } },
      { id: 'upload', label: 'Upload', readout: { value: 'Drop', label: 'files here' } },
    ],
  },
  {
    id: 'people',
    label: 'People',
    icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20v-1.5a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4V20M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8a4 4 0 0 1 3 3.7V20" /></>,
    readout: { value: '6', label: 'people online' },
    actions: [
      { id: 'call', label: 'Call', readout: { value: 'Ring', label: 'someone now' } },
      { id: 'chat', label: 'Chat', readout: { value: '2', label: 'new replies' } },
      { id: 'invite', label: 'Invite', readout: { value: 'Add', label: 'a teammate' } },
    ],
  },
  {
    id: 'focus',
    label: 'Focus',
    icon: <><circle cx="12" cy="14" r="7.5" /><path d="M9.5 2.5h5M12 14l2.8-2.8" /></>,
    readout: { value: '25', label: 'minutes ready' },
    actions: [
      { id: 'short', label: 'Short', readout: { value: '15', label: 'minute sprint' } },
      { id: 'deep', label: 'Deep', readout: { value: '50', label: 'minute session' } },
      { id: 'break', label: 'Break', readout: { value: '5', label: 'minutes off' } },
    ],
  },
  {
    id: 'search',
    label: 'Search',
    icon: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>,
    readout: { value: 'Find', label: 'anything, anywhere' },
    actions: [
      { id: 'files', label: 'Files', readout: { value: 'Scan', label: 'local library' } },
      { id: 'people', label: 'People', readout: { value: 'Lookup', label: 'your contacts' } },
      { id: 'web', label: 'Web', readout: { value: 'Out', label: 'to the internet' } },
    ],
  },
]
