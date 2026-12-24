//! What the mascot knits while the user focuses (src/core/pastime.ts): a hat a run. It wears the last one
//! until midnight, or until the user chooses other clothes. How many it made is counted by the month.

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::sys::{local_time, LocalTime};

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Knitted {
    /// So many hats …
    pub hats: u32,
    /// … in this month (202612).
    pub month: u32,
    /// The yarn of the last one (src/baykus/pastimes.ts `YARNS`).
    pub yarn: u32,
    /// The day it is worn (20261223); 0 once it is taken off.
    pub day: u32,
}

impl Knitted {
    fn another(self, yarn: u32, now: &LocalTime) -> Self {
        let month = now.year * 100 + now.month;
        let hats = if self.month == month { self.hats.saturating_add(1) } else { 1 };
        Self { hats, month, yarn, day: month * 100 + now.day }
    }

    pub fn taken_off(self) -> Self {
        Self { day: 0, ..self }
    }
}

/// A focus run is over, and a hat is done.
#[tauri::command(async)]
pub fn hat_done(app: AppHandle, yarn: u32) {
    crate::presence::keep(&app, |s| s.knitted = s.knitted.another(yarn, &local_time()));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on(year: u32, month: u32, day: u32) -> LocalTime {
        LocalTime { year, month, day, hour: 11, minute: 30, second: 0 }
    }

    #[test]
    fn hats_are_counted_by_the_month_and_worn_for_the_day() {
        let first = Knitted::default().another(1, &on(2026, 12, 30));
        assert_eq!(first, Knitted { hats: 1, month: 202_612, yarn: 1, day: 20_261_230 });
        let second = first.another(2, &on(2026, 12, 31));
        assert_eq!(second, Knitted { hats: 2, month: 202_612, yarn: 2, day: 20_261_231 });
        assert_eq!(second.another(3, &on(2027, 1, 1)), Knitted { hats: 1, month: 202_701, yarn: 3, day: 20_270_101 });
    }

    #[test]
    fn taken_off_it_is_still_counted() {
        let hat = Knitted::default().another(1, &on(2026, 12, 30));
        assert_eq!(hat.taken_off(), Knitted { day: 0, ..hat });
    }
}
