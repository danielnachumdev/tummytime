import { useId } from 'react'
import { Trans } from 'react-i18next'
import './TermsConsent.css'

type Props = {
  checked: boolean
  onChange: (checked: boolean) => void
}

/** Required, unticked-by-default terms checkbox. Links open in a new tab so the form keeps its values. */
export function TermsConsent({ checked, onChange }: Props) {
  const id = useId()
  const newTab = { target: '_blank', rel: 'noopener noreferrer' }
  return (
    <div className="terms-consent">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        required
        aria-required="true"
      />
      <label htmlFor={id}>
        <Trans
          i18nKey="termsConsent"
          components={{
            terms: <a href="/terms" {...newTab} />,
            privacy: <a href="/privacy" {...newTab} />,
          }}
        />
      </label>
    </div>
  )
}
