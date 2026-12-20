/** Album page model: templates, layout pick, spreads. */

export {
  ALBUM_MAX_SLOTS,
  ALBUM_PAGE_ASPECT,
  albumMediaKind,
  type AlbumBaby,
  type AlbumCoverPage,
  type AlbumEmptySlot,
  type AlbumGalleryItem,
  type AlbumLayout,
  type AlbumLayoutId,
  type AlbumMediaKind,
  type AlbumMediaSlot,
  type AlbumMilestonePage,
  type AlbumPage,
  type AlbumSlot,
  type AlbumSlotRole,
  type AlbumSpread,
  type AlbumTemplate,
} from './types'
export { ALBUM_TEMPLATES, albumTemplate, templatesForSlotCount } from './templates'
export {
  layoutForCount,
  pickAlbumLayout,
  scoreAlbumTemplate,
  type PickAlbumLayoutInput,
} from './pick'
export {
  albumGallery,
  buildAlbumPages,
  buildAlbumSpreads,
  chronologicalMilestones,
  firstPageOfSpread,
  spreadIndexForPage,
} from './pages'
