//! Where people meet. An invitation is a stranger's text, so "Join" opens nothing but a service known here, or a
//! firm's own server, whose name then stands on the button.

/// The end of a host's name, what the service is called, and what a path begins with where it is a meeting:
/// help pages of the same host are in every invitation.
const PLACES: &[(&str, &str, &[&str])] = &[
    ("zoom.us", "Zoom", &["/j/", "/my/", "/w/", "/s/", "/wc/"]),
    ("zoom.com", "Zoom", &["/j/", "/my/", "/w/", "/wc/"]),
    ("zoomgov.com", "Zoom", &["/j/", "/my/", "/w/"]),
    ("meet.google.com", "Google Meet", &["/"]),
    ("teams.microsoft.com", "Teams", &["/l/meetup-join/", "/meet/"]),
    ("teams.microsoft.us", "Teams", &["/l/meetup-join/", "/meet/"]),
    ("teams.cloud.microsoft", "Teams", &["/l/meetup-join/", "/meet/"]),
    ("teams.live.com", "Teams", &["/meet/"]),
    // A firm's name may stand before these: "/firm/j.php".
    ("webex.com", "Webex", &["/meet/", "/join/", "/j.php", "/wbxmjs/", "/webappng/"]),
    ("meet.jit.si", "Jitsi", &["/"]),
    ("8x8.vc", "8x8", &["/"]),
    ("whereby.com", "Whereby", &["/"]),
    ("gotomeeting.com", "GoTo", &["/join/"]),
    ("meet.goto.com", "GoTo", &["/"]),
    ("discord.gg", "Discord", &["/"]),
    ("discord.com", "Discord", &["/channels/", "/invite/", "/events/"]),
    ("app.slack.com", "Slack", &["/huddle/"]),
    ("facetime.apple.com", "FaceTime", &["/join"]),
    ("meet.proton.me", "Proton Meet", &["/"]),
    ("telemost.yandex.ru", "Telemost", &["/j/"]),
    ("vc.feishu.cn", "Feishu", &["/j/"]),
    ("vc.larksuite.com", "Lark", &["/j/"]),
    ("meeting.tencent.com", "Tencent Meeting", &["/dm/", "/p/"]),
    ("voovmeeting.com", "VooV Meeting", &["/dm/", "/p/"]),
    ("v.ringcentral.com", "RingCentral", &["/join/"]),
    ("app.gather.town", "Gather", &["/app/"]),
];

/// What `url` is a meeting of: a service by its name, a firm's own server by its host. None: no meeting.
pub fn place(url: &str) -> Option<String> {
    let rest = url.strip_prefix("https://")?;
    let (host, path) = rest.split_at(rest.find('/')?);
    let host = host.to_ascii_lowercase();
    // Nothing but a host's name: "zoom.us@evil.example" and "evil.example?.zoom.us" are read otherwise by a browser.
    if path.len() < 2 || !host.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-') {
        return None;
    }
    let known = PLACES.iter().find(|(end, _, begins)| {
        (host == *end || host.strip_suffix(end).is_some_and(|before| before.ends_with('.')))
            && begins.iter().any(|b| path.starts_with(b) || (*end == "webex.com" && path.contains(b)))
    });
    if let Some((_, name, _)) = known {
        return Some((*name).to_string());
    }
    // A Jitsi or BigBlueButton of somebody's own, unless it only wants to be taken for one of the others.
    let own = host.starts_with("meet.") || host.starts_with("jitsi.") || path.contains("/bigbluebutton/");
    let poses = PLACES.iter().any(|(end, ..)| host.contains(end));
    (own && !poses).then_some(host)
}

/// The first meeting in a text, letter for letter: Teams looks whether a link has been changed.
pub fn find(text: &str) -> Option<String> {
    text.match_indices("https://").find_map(|(at, _)| {
        let end = text[at..].find(|c: char| c.is_whitespace() || c.is_control() || "<>\"'`{}|\\^".contains(c));
        let link = &text[at..end.map_or(text.len(), |n| at + n)];
        // Google sends a link in a description round by its own address, and writes it as a web page would.
        let link = if text[..at].ends_with("google.com/url?q=") {
            unescaped(link.split('&').next().unwrap_or(link))
        } else {
            link.trim_end_matches(['.', ',', ';', ')', ']', '!', '?']).replace("&amp;", "&")
        };
        (link.len() <= 2_000 && place(&link).is_some()).then_some(link)
    })
}

/// "%3D" → "=", for the three signs that part an address.
fn unescaped(link: &str) -> String {
    [("%3F", "?"), ("%3D", "="), ("%26", "&")].iter().fold(link.to_string(), |s, (from, to)| s.replace(from, to))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_a_meeting_and_what_only_looks_like_one() {
        for (url, name) in [
            ("https://us02web.zoom.us/j/1234567890?pwd=abc", "Zoom"),
            ("https://zoom.us/my/someone", "Zoom"),
            ("https://meet.google.com/abc-defg-hij", "Google Meet"),
            ("https://teams.microsoft.com/l/meetup-join/19%3ameeting_x%40thread.v2/0", "Teams"),
            ("https://teams.microsoft.com/meet/2345678901234?p=x", "Teams"),
            ("https://teams.cloud.microsoft/meet/2345678901234?p=x", "Teams"),
            ("https://firm.webex.com/meet/someone", "Webex"),
            ("https://firm.webex.com/firm/j.php?MTID=m0123", "Webex"),
            ("https://meet.jit.si/Room", "Jitsi"),
            ("https://jitsi.example.org/Room", "jitsi.example.org"),
            ("https://Meet.Example.org/Room", "meet.example.org"),
            ("https://bbb.example.edu/bigbluebutton/join?x=1", "bbb.example.edu"),
        ] {
            assert_eq!(place(url).as_deref(), Some(name), "{url}");
        }
        for url in [
            "https://support.google.com/a/users/answer/9282720",
            "https://zoom.us/pricing",
            "https://us02web.zoom.us/u/kdXyz",
            "https://evilzoom.us/j/1",
            "https://zoom.us.evil.example/j/1",
            "https://meet.google.com.evil.example/abc-defg-hij",
            "https://meet.zoom.us.evil.example/j/1",
            "https://zoom.us@evil.example/j/1",
            "https://evil.example?.zoom.us/j/1",
            "https://evil.example#.zoom.us/j/1",
            "https://evil.example\\.zoom.us/j/1",
            "https://zoom.us:8443/j/1",
            "http://zoom.us/j/1",
            "https://teams.microsoft.com/",
            "https://dialin.teams.microsoft.com/1234?id=5",
            "https://firm.webex.com/",
            "https://aka.ms/JoinTeamsMeeting",
            "https://meet.google.com/",
            "https://meet.google.com",
            "javascript:alert(1)",
            "",
        ] {
            assert_eq!(place(url), None, "{url}");
        }
    }

    #[test]
    fn it_is_found_in_what_people_write_around_it() {
        let found = |text: &str| find(text).unwrap_or_default();
        assert_eq!(
            found("Learn more: https://support.google.com/x\nJoin (https://meet.google.com/abc-defg-hij)."),
            "https://meet.google.com/abc-defg-hij"
        );
        assert_eq!(
            found("System reference<https://teams.microsoft.com/l/meetup-join/19%3ameeting_Z%40thread.v2/0?context=%7b%22Tid%22%7d>"),
            "https://teams.microsoft.com/l/meetup-join/19%3ameeting_Z%40thread.v2/0?context=%7b%22Tid%22%7d",
            "letter for letter"
        );
        let page = "<a href=\"https://us02web.zoom.us/j/12?pwd=ab&amp;uname=x\">Zoom</a>";
        assert_eq!(found(page), "https://us02web.zoom.us/j/12?pwd=ab&uname=x");
        let round = "https://www.google.com/url?q=https://us02web.zoom.us/j/12?pwd%3Dab.1&amp;sa=D&amp;source=calendar";
        assert_eq!(found(round), "https://us02web.zoom.us/j/12?pwd=ab.1");
        assert_eq!(find("Kadıköy, 3. kat"), None);
    }
}
