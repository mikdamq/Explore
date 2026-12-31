export interface Method {
  name: string
  note: string
}

export interface Phase {
  name: string
  /** What the phase asks for, short enough for the disc. */
  move: string
  aim: string
  methods: Method[]
}

const m = (name: string, note: string): Method => ({ name, note })

/** The four phases of the Design Council's Double Diamond, with common methods for each. */
export const phases: Phase[] = [
  {
    name: 'Discover',
    move: 'go wide',
    aim: 'Go wide and learn what the problem really is.',
    methods: [
      m('Interviews', 'hear it first hand'),
      m('Shadowing', 'watch, do not ask'),
      m('Surveys', 'count the pattern'),
      m('Diary study', 'follow it for days'),
      m('Desk research', 'see what is known'),
    ],
  },
  {
    name: 'Define',
    move: 'narrow down',
    aim: 'Narrow down to the one problem worth solving.',
    methods: [
      m('Personas', 'one face for many'),
      m('Journey map', 'find the worst part'),
      m('Affinity map', 'let themes appear'),
      m('How might we', 'frame the question'),
      m('Problem brief', 'say it in one line'),
    ],
  },
  {
    name: 'Develop',
    move: 'go wide again',
    aim: 'Go wide again, this time with ideas.',
    methods: [
      m('Sketching', 'bad ideas first'),
      m('Crazy 8s', 'eight in 8 minutes'),
      m('Co-design', 'make it with users'),
      m('Storyboard', 'see it in context'),
      m('Prototype', 'make it touchable'),
    ],
  },
  {
    name: 'Deliver',
    move: 'choose one',
    aim: 'Choose what works, and ship it.',
    methods: [
      m('Usability test', 'watch five people'),
      m('A/B test', 'let numbers choose'),
      m('Pilot', 'ship it small'),
      m('Handoff', 'leave no guesswork'),
      m('Measure', 'ask if it worked'),
    ],
  },
]
