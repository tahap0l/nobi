# The cask for a tap (a repository named homebrew-nobi). Each release sets
# `version` and `sha256` from its SHA256SUMS.txt. Nobi has updated itself with
# one click since 4.4.0, so `brew upgrade` leaves it to that (auto_updates).
cask "nobi" do
  version "4.4.0"
  sha256 "e26f6a5cea29060316ce36c5334c5ea388f8cb4069a6f70f45bb24d9d9a613f4"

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
