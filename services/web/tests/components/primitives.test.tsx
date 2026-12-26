import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { Badge } from '../../src/components/Badge'
import { Button, ButtonLink } from '../../src/components/Button'
import { FieldRow, SelectField, TextAreaField, TextField } from '../../src/components/Field'
import { Icon } from '../../src/components/Icon'
import { List, ListRow } from '../../src/components/List'
import { Section } from '../../src/components/Section'
import { SegmentedControl } from '../../src/components/SegmentedControl'
import { SettingList, SettingRow } from '../../src/components/SettingRow'
import { StatGrid, StatTile } from '../../src/components/StatTile'
import { LabeledSwitch, Switch } from '../../src/components/Switch'
import { TipCard } from '../../src/components/TipCard'
import { demoTip } from '../helpers/fixtures'

describe('shared primitives', () => {
  it('renders button variants, busy state, and a link button', () => {
    const onClick = vi.fn()
    render(
      <MemoryRouter>
        <Button variant="primary" size="lg" icon="plus" iconEnd="chevronRight" block onClick={onClick}>
          Save demo
        </Button>
        <Button iconOnly icon="x" aria-label="Close" busy />
        <ButtonLink to="/settings" variant="ghost" size="sm">
          Settings
        </ButtonLink>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save demo' }))
    expect(onClick).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings')
  })

  it('labels fields and associates hints', () => {
    render(
      <FieldRow>
        <TextField label="Email" hint="Use a fictional address" defaultValue="parent@example.com" />
        <SelectField label="Sex" defaultValue="">
          <option value="">Other</option>
        </SelectField>
        <TextAreaField label="Notes" defaultValue="Demo note" />
      </FieldRow>,
    )
    expect(screen.getByLabelText('Email')).toHaveProperty('value', 'parent@example.com')
    expect(screen.getByText('Use a fictional address')).toBeTruthy()
    expect(screen.getByLabelText('Sex')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Sex'))
    expect(screen.getByRole('listbox')).toBeTruthy()
    fireEvent.click(screen.getByRole('option', { name: 'Other' }))
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByLabelText('Notes')).toHaveProperty('value', 'Demo note')
  })

  it('renders list rows as links or static rows', () => {
    render(
      <MemoryRouter>
        <List label="Demo babies">
          <ListRow title="Demo Baby" meta="40 days" icon="baby" to="/babies/7" />
          <ListRow
            title="Sibling"
            leading={<span>S</span>}
            trailing={<button type="button">Log</button>}
            below={<p>Inline editor</p>}
          >
            <span>extra</span>
          </ListRow>
        </List>
      </MemoryRouter>,
    )
    expect(screen.getByRole('list', { name: 'Demo babies' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Demo Baby/ })).toBeTruthy()
    expect(screen.getByText('Inline editor')).toBeTruthy()
  })

  it('toggles switches and segmented controls', () => {
    const onSwitch = vi.fn()
    const onSegment = vi.fn()
    render(
      <>
        <Switch checked={false} onChange={onSwitch} label="Nudges" />
        <LabeledSwitch checked onChange={onSwitch} label="In app" />
        <SegmentedControl
          label="Theme"
          value="light"
          onChange={onSegment}
          stretch
          options={[
            { value: 'light', label: 'Light', icon: 'sun' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </>,
    )
    fireEvent.click(screen.getByRole('switch', { name: 'Nudges' }))
    expect(onSwitch).toHaveBeenCalledWith(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(onSegment).toHaveBeenCalledWith('dark')
  })

  it('renders section, badge, stats, settings, icons, and tips', () => {
    render(
      <>
        <Section title="Growth" icon="sprout" description="Demo growth" action={<button type="button">Add</button>} id="growth" variant="raised">
          <p>History</p>
        </Section>
        <Badge>3</Badge>
        <Badge variant="tag" tone="brand" decorative>
          Parent
        </Badge>
        <StatGrid compact>
          <StatTile label="Feeds" value="4" meta="today" icon="bottle" tone="feed-bottle" emphasis />
        </StatGrid>
        <SettingList>
          <SettingRow title="Theme" hint="Follows the device">
            <span>Light</span>
          </SettingRow>
        </SettingList>
        <Icon name="breastLeft" />
        <Icon name="arrowLeft" className="demo" />
        <TipCard tip={demoTip} label="Today" />
      </>,
    )
    expect(screen.getByRole('heading', { name: /Growth/ })).toBeTruthy()
    expect(screen.getByText('Demo tummy tip')).toBeTruthy()
    expect(document.querySelector('.carousel-card-tip')).toBeTruthy()
    expect(screen.getByText('Follows the device')).toBeTruthy()
  })
})
