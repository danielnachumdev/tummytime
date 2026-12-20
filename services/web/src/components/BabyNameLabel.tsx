import { hebrewBabyNameClass } from '../lib/babyName'

/** Renders a baby name, using the Hebrew display font when the name is Hebrew. */
export function BabyNameLabel({ name }: { name: string }) {
  const hebrew = hebrewBabyNameClass(name)
  return (
    <span className={hebrew} lang={hebrew ? 'he' : undefined} dir={hebrew ? 'rtl' : undefined}>
      {name}
    </span>
  )
}
