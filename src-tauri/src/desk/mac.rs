//! macOS' windows (`desk.rs`), out of the list the system keeps of them. Their places and processes
//! need no permission; only titles and pictures do.

use std::ptr::null_mut;
use std::time::Duration;

use objc2::msg_send;
use objc2::runtime::{AnyClass, AnyObject};
use objc2_foundation::NSString;
use tauri::AppHandle;

use super::Pane;

/// The ordinary windows on this Space, the front one first; none of ours.
pub fn panes() -> Vec<Pane> {
    crate::mac_fullscreen::windows()
        .into_iter()
        .map(|(pid, at)| Pane { owner: pid as u32, at, maximised: false })
        .collect()
}

/// A program that fills the screen by itself, without a Space of its own, tells nobody: a look this
/// often, while there is a mascot it matters to.
const EVERY: Duration = Duration::from_secs(4);

/// Another Space, or another program in front, is told by the system. On the main thread.
pub fn watch(app: AppHandle) {
    let told = app.clone();
    let heard = block2::RcBlock::new(move |_: *mut AnyObject| super::changed(&told));
    if let Some(class) = AnyClass::get(c"NSWorkspace") {
        // SAFETY: the shared workspace and its notification centre live as long as the program. The centre
        // keeps the observer and a copy of the block, which takes the notification and gives nothing back.
        unsafe {
            let workspace: *mut AnyObject = msg_send![class, sharedWorkspace];
            let centre: *mut AnyObject = msg_send![workspace, notificationCenter];
            for name in ["NSWorkspaceActiveSpaceDidChangeNotification", "NSWorkspaceDidActivateApplicationNotification"]
            {
                let name = NSString::from_str(name);
                let nobody: *mut AnyObject = null_mut();
                let _: *mut AnyObject =
                    msg_send![centre, addObserverForName: &*name, object: nobody, queue: nobody, usingBlock: &*heard];
            }
        }
    }
    let _ = std::thread::Builder::new().name("desk".into()).spawn(move || loop {
        std::thread::sleep(EVERY);
        if crate::presence::would_be_out(&app) {
            super::look(&app);
        }
    });
}
