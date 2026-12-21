import { afterEach } from 'vitest'
import { installFetchBackedXhr } from './helpers/fetchBackedXhr'

installFetchBackedXhr()

afterEach(() => {
  installFetchBackedXhr()
})
