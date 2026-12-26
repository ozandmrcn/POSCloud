import { Building2, CircleCheck, ListChecks, LogIn } from 'lucide-react'
import { useState } from 'react'
import { translate, type Language } from '../../../shared/i18n'
import { Button } from '../components/Button'

const STEPS = [
  { Icon: LogIn, text: 'tutorialSignIn' },
  { Icon: Building2, text: 'tutorialBusiness' },
  { Icon: ListChecks, text: 'tutorialChoose' },
  { Icon: CircleCheck, text: 'tutorialDone' },
] as const

export function Tutorial({ language, onDone }: { language: Language; onDone: () => void }) {
  const [index, setIndex] = useState(0)
  const step = STEPS[index] ?? STEPS[0]
  const last = index === STEPS.length - 1

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <step.Icon aria-hidden="true" className="text-primary size-24" strokeWidth={1.25} />
      <h1 className="text-2xl">{translate(language, step.text)}</h1>
      <p className="text-muted text-sm">
        {index + 1} / {STEPS.length}
      </p>
      <div className="flex w-full flex-col gap-2">
        <Button onClick={() => (last ? onDone() : setIndex(index + 1))}>
          {translate(language, last ? 'tutorialStart' : 'tutorialNext')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {translate(language, 'tutorialSkip')}
        </Button>
      </div>
    </div>
  )
}
