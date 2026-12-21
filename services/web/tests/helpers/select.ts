import { fireEvent, screen, within } from '@testing-library/react'

type LabelRoot = {
  getByLabelText: (label: string) => HTMLElement
}

/** Opens an app select and chooses the option with the given visible name. */
export function chooseSelectOption(label: string, option: string, root: LabelRoot = screen) {
  fireEvent.click(root.getByLabelText(label))
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }))
}
