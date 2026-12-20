"""Album share rows now live on the generalized ``share_links`` table."""

from .share import ShareLink

# Existing imports and tests still refer to album share rows by this name.
AlbumShareLink = ShareLink
