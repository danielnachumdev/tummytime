"""Passwords embedded in lupa.exe for ZipCrypto members and the EOCD comment."""

# cp1252 / Latin-1 bytes as stored in lupa.exe (len 0x16)
DEFAULT_PASSWORD = b"lk233\xf60,.lop2es3334k\xfc\xdf"

# ZIP EOCD comment cipher (a-p nibble encoding + password stream). Password in lupa.exe.
COMMENT_PASSWORD = b"kl198ee3ewe"
