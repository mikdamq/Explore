import type { ReactNode } from 'react'

/** The parts of the screen that must not mirror, and why. */
export interface Keeper {
  id: string
  /** What is drawn on the screen, identical in both languages. */
  content: ReactNode
  en: { name: string; why: string }
  ar: { name: string; why: string }
}

export const keepers: Keeper[] = [
  {
    id: 'card',
    content: '4582 •••• •••• 1290',
    en: {
      name: 'Card number',
      why: 'Digits read left to right in Arabic too. Swap the groups and it is a different card.',
    },
    ar: {
      name: 'رقم البطاقة',
      why: 'الأرقام تُقرأ من اليسار إلى اليمين في العربية أيضًا. لو بدّلت المجموعات لأصبحت بطاقة أخرى.',
    },
  },
  {
    id: 'play',
    content: (
      <svg viewBox="0 0 24 24">
        <path d="M8 5.2v13.6L19 12z" fill="currentColor" strokeLinejoin="round" />
      </svg>
    ),
    en: {
      name: 'Play button',
      why: 'It shows the way a tape runs, not the way text reads. It points right in every language.',
    },
    ar: {
      name: 'زر التشغيل',
      why: 'يدل على اتجاه دوران الشريط لا على اتجاه القراءة، فيبقى متجهًا إلى اليمين في كل اللغات.',
    },
  },
  {
    id: 'clock',
    content: (
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7v5l3.8 2.2" />
      </svg>
    ),
    en: {
      name: 'Clock',
      why: 'Clocks turn the same way everywhere. A mirrored clock tells the wrong time.',
    },
    ar: {
      name: 'الساعة',
      why: 'عقارب الساعة تدور في الاتجاه نفسه في كل مكان. الساعة المعكوسة تعطي وقتًا خاطئًا.',
    },
  },
  {
    id: 'phone',
    content: '+962 79 000 0000',
    en: {
      name: 'Phone number',
      why: 'The plus sign stays first, on the left. Leave it to chance and it jumps to the wrong end.',
    },
    ar: {
      name: 'رقم الهاتف',
      why: 'تبقى إشارة الزائد في البداية جهة اليسار. وإن أهملتها قفزت إلى الطرف الخطأ.',
    },
  },
  {
    id: 'check',
    content: (
      <svg viewBox="0 0 24 24">
        <path d="m5.5 12.5 4.3 4.3L18.5 7.5" />
      </svg>
    ),
    en: {
      name: 'Check mark',
      why: 'It is a symbol, not a direction. Turned around, it stops looking like a check mark.',
    },
    ar: {
      name: 'علامة الصح',
      why: 'هي رمز وليست اتجاهًا. إذا عُكست لم تعد تبدو علامة صح.',
    },
  },
]

export const KeeperMark = ({ keeper }: { keeper: Keeper }) => (
  <span className={`keep keep-${keeper.id}`} data-keep={keeper.id} dir="ltr">
    {keeper.content}
  </span>
)
