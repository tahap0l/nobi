# The cask for a tap (a repository named homebrew-nobi). Each release sets
# `version` and `sha256` from its SHA256SUMS.txt; nothing else changes.
cask "nobi" do
  version "4.1.2"
  sha256 "65e881d20bbafe8ff2412e4b3164e62b1711e1e8dbb8b180fb1a4118a8c23fff"

  url "https://github.com/tahap0l/nobi/releases/download/v#{version}/Nobi-#{version}-macos-universal.dmg"
  name "Nobi"
  desc "Island showing coding agent sessions and their permission requests"
  homepage "https://github.com/tahap0l/nobi"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on :macos

  app "Nobi.app"

  zap trash: "~/Library/Application Support/Nobi"

  caveats <<~EOS
    Nobi is not notarized by Apple yet: the first time, open it through
    System Settings > Privacy & Security > Open Anyway.

    Before uninstalling, disconnect your agents in Nobi's Settings, so no
    hook entry is left pointing at a relay that is gone.
  EOS
end
