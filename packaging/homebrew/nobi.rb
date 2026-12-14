# The cask for a tap (a repository named homebrew-nobi). Each release sets
# `version` and `sha256` from its SHA256SUMS.txt; nothing else changes.
cask "nobi" do
  version "4.0.0"
  sha256 "287e6a0a14b679bf993cdc136a06c9774226d79fe1692fcfae1acabdfb0e566a"

  url "https://github.com/tahap0l/nobi/releases/download/v#{version}/Nobi-#{version}-macos-universal.dmg"
  name "Nobi"
  desc "Island showing coding agent sessions and their permission requests"
  homepage "https://github.com/tahap0l/nobi"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on macos: ">= :big_sur"

  app "Nobi.app"

  zap trash: "~/Library/Application Support/Nobi"

  caveats <<~EOS
    Nobi is not notarized by Apple yet: the first time, open it through
    System Settings > Privacy & Security > Open Anyway.

    Before uninstalling, disconnect your agents in Nobi's Settings, so no
    hook entry is left pointing at a relay that is gone.
  EOS
end
