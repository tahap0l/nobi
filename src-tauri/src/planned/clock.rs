//! The clock on the wall, and the one that counts. "Every weekday at 9" is a place on the first, in whatever zone the
//! computer is by then; how late it is for that the second one knows, which no summer time puts forward.

use jiff::civil::{Date, DateTime, Time};
use jiff::tz::TimeZone;
use jiff::Timestamp;

/// What time it is, and where. A test has one of its own.
#[derive(Clone, Debug)]
pub struct Clock {
    /// In milliseconds since 1970.
    pub now: u64,
    pub zone: TimeZone,
}

impl Clock {
    pub fn here() -> Clock {
        Clock { now: crate::audit::now_ms(), zone: TimeZone::system() }
    }

    /// The day on the wall, "YYYY-MM-DD".
    pub fn today(&self) -> String {
        let now = Timestamp::from_millisecond(i64::try_from(self.now).unwrap_or_default()).unwrap_or_default();
        self.zone.to_datetime(now).date().to_string()
    }

    /// When the wall shows `time` on `day`. In the hour that is left out as summer time begins it is an hour later; of
    /// one that comes twice as it ends, the first counts.
    pub fn moment(&self, day: &str, time: &str) -> Option<u64> {
        let (day, time): (Date, Time) = (day.parse().ok()?, time.parse().ok()?);
        let at = self.zone.to_ambiguous_timestamp(DateTime::from_parts(day, time)).compatible().ok()?;
        u64::try_from(at.as_millisecond()).ok()
    }
}
