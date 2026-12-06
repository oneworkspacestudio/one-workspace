# My Wardrobe

My Wardrobe is the optional General app in Workspace preview.146 and is
packaged independently by oneworkspacestudio/my-wardrobe. The app is a mobile
web service supervised on loopback at base+61. The public mounted route is
`/wardrobe/` with an exact MyAccounts callback. Installer integration 25
gates the new app and owns the five wardrobe package paths together.

The workspace guard extends the existing scoped photo source integration.
My Drive's default source cannot overlap Wardrobe's private data. The
`My Wardrobe Photos` source grants view and download to the account's own
folder after its first upload. Database, API keys and per-account photo
folders belong to Private/wardrobe and to standard Workspace recovery.
No runtime sidecars are needed. App data is never used as release input.

The ordinary builder verifies the immutable preview.145 bundle and My
Wardrobe preview.1 archive before building preview.146. The app's source,
four release assets and anonymous archive are verified. The exact separate
app release passed native Chrome at 320–1280px, repeat capture, queue,
filters, persisted avatar, account isolation, CSRF and deletion. The
provider contract used a mocked response. Physical camera and credentialed
AI testing remain unverified.


The first synthetic installer rehearsal exposed an initialization ordering bug.
Drive created the photo subfolder before apphost created its ownership marker.
The manager now initializes apphost's empty Wardrobe data folder before
registering the photo source. The failed rehearsal used synthetic data only.
