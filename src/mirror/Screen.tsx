import { memo, type ReactNode } from 'react'
import { KeeperMark, keepers } from './keepers'

const copy = {
  en: {
    hello: 'Good morning, Lina',
    account: 'Everyday account',
    balance: <><small>JOD</small> 1,284.500</>,
    actions: ['Send', 'Request', 'Bills', 'More'],
    goal: 'New laptop',
    saved: '650 of 1,000 JOD',
    video: 'How to split a bill',
    length: '1 minute video',
    rent: 'Rent',
    paid: 'Paid today',
    internet: 'Internet',
    due: 'Due in 5 days',
    contact: 'Omar',
    currency: 'JOD',
    tabs: ['Home', 'Cards', 'Payments', 'Profile'],
  },
  ar: {
    hello: 'صباح الخير، لينا',
    account: 'الحساب الجاري',
    balance: <>1,284.500 <small>د.أ</small></>,
    actions: ['إرسال', 'طلب', 'الفواتير', 'المزيد'],
    goal: 'حاسوب جديد',
    saved: '650 من 1,000 د.أ',
    video: 'كيف تقسّم الفاتورة',
    length: 'فيديو من دقيقة واحدة',
    rent: 'الإيجار',
    paid: 'دُفع اليوم',
    internet: 'الإنترنت',
    due: 'يُستحق بعد 5 أيام',
    contact: 'عمر',
    currency: 'د.أ',
    tabs: ['الرئيسية', 'البطاقات', 'المدفوعات', 'حسابي'],
  },
}

const Icon = ({ children, flip }: { children: ReactNode; flip?: boolean }) => (
  <svg viewBox="0 0 24 24" className={flip ? 'flip' : undefined}>
    {children}
  </svg>
)

const actionIcons = [
  <Icon flip><path d="M6 18 18 6M9 6h9v9" /></Icon>,
  <Icon flip><path d="M18 6 6 18M15 18H6V9" /></Icon>,
  <Icon><path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9.5 8.5h5M9.5 12.5h5" /></Icon>,
  <Icon><path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3" /></Icon>,
]
const tabIcons = [
  <Icon><path d="m4 11 8-7 8 7v9h-5.5v-6h-5v6H4z" /></Icon>,
  <Icon><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18" /></Icon>,
  <Icon><path d="M4 8.5h15l-3.5-3.5M20 15.5H5L8.5 19" /></Icon>,
  <Icon><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20c.8-4 3.8-5.5 7.5-5.5s6.7 1.5 7.5 5.5" /></Icon>,
]

const keep = Object.fromEntries(keepers.map((k) => [k.id, <KeeperMark key={k.id} keeper={k} />]))

/** One face of the bank app. Both languages share this markup; `dir` does the mirroring. */
export const Screen = memo(function Screen({ lang }: { lang: 'en' | 'ar' }) {
  const t = copy[lang]
  const amount = (n: string) => (
    <b className="amount">
      <bdi dir="ltr">{n}</bdi> <small>{t.currency}</small>
    </b>
  )
  return (
    <div className="screen" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="status">
        <span dir="ltr">9:41</span>
        <i />
      </div>
      <div className="top">
        <Icon flip><path d="M19 12H5M11 6l-6 6 6 6" /></Icon>
        <b>{t.hello}</b>
        <Icon><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 21h4" /></Icon>
      </div>
      <div className="card">
        <span>{t.account}</span>
        <strong>{t.balance}</strong>
        {keep.card}
      </div>
      <div className="actions">
        {t.actions.map((a, i) => (
          <span key={a}>
            <i>{actionIcons[i]}</i>
            {a}
          </span>
        ))}
      </div>
      <div className="goal">
        <b>{t.goal}</b>
        <span>{t.saved}</span>
        <i />
      </div>
      <div className="row video">
        <span>
          <b>{t.video}</b>
          <small>{t.length}</small>
        </span>
        {keep.play}
      </div>
      <div className="row">
        <em>{lang === 'ar' ? 'إ' : 'R'}</em>
        <span>
          <b>{t.rent}</b>
          <small>{t.paid}</small>
        </span>
        {amount('-350.000')}
        {keep.check}
      </div>
      <div className="row">
        {keep.clock}
        <span>
          <b>{t.internet}</b>
          <small>{t.due}</small>
        </span>
        {amount('-24.500')}
      </div>
      <div className="row">
        <em>{lang === 'ar' ? 'ع' : 'O'}</em>
        <span>
          <b>{t.contact}</b>
          {keep.phone}
        </span>
        <Icon flip><path d="m9 5.5 6.5 6.5L9 18.5" /></Icon>
      </div>
      <div className="tabs">
        {t.tabs.map((a, i) => (
          <span key={a} className={i ? undefined : 'on'}>
            {tabIcons[i]}
            {a}
          </span>
        ))}
      </div>
    </div>
  )
})
