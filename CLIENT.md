# Olympus standalone client

The `client` branch contains the bilingual React frontend in `frontend/react`
and the Windows launcher, shared transport and server patch in `frontend/portable`.
Build both from the same commit. The build reads the four stock unit catalogs
from `databases/units` and uses the version in `version.json`.

## First build

Use Windows x64 with PowerShell, Node.js 24 and npm. Run these commands
from the repository root. Repeat the installs when the lockfiles change.

```powershell
npm ci --prefix frontend/react
npm ci --prefix frontend/portable/runtime --ignore-scripts
```

For an existing deployment, restore the matching `server.key` and `server.crt`
to `build/Olympus-TCP-Server-<version>/frontend/cert/` from your private backup
(where `<version>` matches `version.json`). Keep this backup outside the build
directory. Each deployed client trusts the public key derived from this pair and
presents a Layer-1 `accessToken` configured on the server.

Only for a new deployment, install OpenSSL and create the identity once.

```powershell
node frontend/portable/prepare-server.mjs --initialize
```

Layer-1 client access tokens (`frontend/cert/clients.json`) are created and
managed directly on the server with `frontend/build/manage-clients.cjs` (see
`SERVER.txt`). `clients.json` is intentionally not included in the packaged
server patch so upgrades never overwrite live tokens.

## Build and run

```powershell
.\frontend\portable\package.ps1
```

* `build/Olympus Client` is your local client. Its config and maps survive rebuilds.
  Edit its `config.json` and run `StartOlympus.bat`.
* `build/Olympus-Players-<version>/Olympus Client` is the player distribution.
  The optional `-Zip` switch packages a fresh copy.
* `build/Olympus-TCP-Server-<version>` is the private server patch.
  Follow `SERVER.txt` there. It contains the server key and must stay private.

Switch branches in this directory with `git switch release-candidate` and
`git switch client`. Save edits first. The ignored `build` directory is shared
across branches, so back up the server identity, personal config and maps
before cleaning build outputs.
